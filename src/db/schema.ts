import {
  pgTable,
  text,
  timestamp,
  uuid,
  integer,
  boolean,
  numeric,
  pgEnum,
  bigint,
  uniqueIndex,
  index,
  jsonb,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { relations } from 'drizzle-orm';

/**
 * DATABASE SCHEMA v2.4
 * Authority: Data-Model.md v2.5 · ADR-05 · ADR-07 · ADR-08 · ADR-018 · ADR-022 · ADR-023
 *
 * Change log vs v2.3:
 *  - treatments.code: added .unique() constraint + uniqueIndex (ADR-07/08)
 *  - appointments.treatment_id: marked @deprecated (replaced by appointment_treatments)
 *  - appointmentTreatments.status: replaced bookingStatusEnum with dedicated
 *    appointmentTreatmentStatusEnum ('scheduled' | 'in_progress' | 'completed' | 'cancelled')
 *  - appointments.is_all_day: added clash-detection contract comment (ADR-022)
 *  - appointments.start_time: added business-hours validation contract comment
 *  - syncState: added ADR-05 fail-fast conflict-resolution contract comment
 *  - personal events: clarified that ADR-018/022 store personal events in appointments
 *    (is_personal = true), NOT in a separate table — no personal_events table required
 */

// ---------------------------------------------------------------------------
// ENUMS
// ---------------------------------------------------------------------------

/**
 * Booking lifecycle states (ADR-016 / Data-Model.md §3).
 * No new states may be added without a superseding ADR.
 */
export const bookingStatusEnum = pgEnum('booking_status', [
  'draft',
  'deposit_paid',
  'confirmed',
  'rejected',
  'cancelled',
]);

/**
 * Per-treatment-line status within an appointment_treatments row.
 *
 * Deliberately separate from bookingStatusEnum:
 *  - bookingStatusEnum tracks the appointment-level lifecycle (payment, approval).
 *  - appointmentTreatmentStatusEnum tracks the service-delivery state of each
 *    individual treatment line (was it performed? pending? cancelled mid-visit?).
 *
 * Using bookingStatusEnum here was incorrect because 'draft' / 'deposit_paid' /
 * 'rejected' have no meaning at the treatment-line level.
 */
export const appointmentTreatmentStatusEnum = pgEnum('appointment_treatment_status', [
  'scheduled',
  'in_progress',
  'completed',
  'cancelled',
]);

export const colourTypeEnum = pgEnum('colour_type', ['gel', 'builder', 'polish', 'other']);
export const usedAsEnum = pgEnum('used_as', ['main', 'accent', 'builder']);

// ---------------------------------------------------------------------------
// TABLES
// ---------------------------------------------------------------------------

// 1. CLIENTS
export const clients = pgTable('clients', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  initials: text('initials').notNull(),
  phone: text('phone'),
  notes: text('notes'),
  visit_count: integer('visit_count').default(0).notNull(),
  preferred_rebooking_interval_weeks: integer('preferred_rebooking_interval_weeks'),
  portal_enabled: boolean('portal_enabled').default(false).notNull(),
  login_passcode_hash: text('login_passcode_hash'),
  login_token: text('login_token'),
  last_login_at: timestamp('last_login_at', { withTimezone: true }),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 2. TREATMENTS
export const treatments = pgTable(
  'treatments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    shorthand: text('shorthand').notNull(),
    category: text('category').notNull(),
    service_duration_minutes: integer('service_duration_minutes').notNull(),
    price_default: numeric('price_default').notNull(),
    default_rebooking_interval_weeks: integer('default_rebooking_interval_weeks'),
    colour_ids: text('colour_ids').array(),
    is_active: boolean('is_active').default(true).notNull(),
    created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),

    /**
     * Stable, canonical treatment identifier (ADR-07 / ADR-08).
     *
     * Contract:
     *  - TEXT NOT NULL UNIQUE — enforced at DB level via uniqueIndex below.
     *  - Write-once: assigned at creation, must never change for an existing row.
     *  - Used as the conflict target for all upsert / seed operations.
     *  - Sync and cross-system matching must key on code, not name or shorthand.
     *  - Indexed for O(log n) lookup performance (see uniqueIndex below).
     */
    code: text('code').notNull().unique(),
  },
  (table) => ({
    /**
     * Unique index on treatments.code (ADR-07/08).
     * Provides both the UNIQUE constraint and an efficient B-tree index for:
     *  - Seed upserts: .onConflictDoNothing({ target: treatments.code })
     *  - Sync matching: WHERE code = $1
     *  - Duplicate-guard lookups (ADR-019)
     */
    codeUniqueIdx: uniqueIndex('treatments_code_unique_idx').on(table.code),
  }),
);

// 3. APPOINTMENTS
export const appointments = pgTable('appointments', {
  id: uuid('id').primaryKey().defaultRandom(),
  client_id: uuid('client_id').references(() => clients.id),

  /**
   * @deprecated Replaced by the appointment_treatments join table for
   * multi-treatment support. Retained for backward compatibility with
   * existing data and legacy query paths. Must not be used in new code.
   * Scheduled for removal in schema v3.0.
   */
  treatment_id: uuid('treatment_id').references(() => treatments.id),

  /**
   * Required for professional appointments and timed personal events.
   * NULL for untimed personal notes and all-day personal events (ADR-022).
   *
   * Business-hours validation contract (enforced in application layer):
   *  - When is_personal = false, start_time MUST fall within
   *    settings.opening_time … settings.closing_time on a working day.
   *  - Validation must be performed in features/bookings/utils/generate-slots.ts
   *    and features/calendar/utils/clash-detection-utils.ts before persisting.
   *  - DB layer does not enforce this constraint; it is a business-logic rule.
   */
  start_time: timestamp('start_time', { withTimezone: true }),

  /**
   * Appointment lifecycle state (ADR-016 / Data-Model.md §3).
   * Column name is 'booking_status' in the DB to match the enum type name.
   */
  status: bookingStatusEnum('booking_status').default('draft').notNull(),

  /**
   * Buffer appended after the service block for cleanup / transition.
   * Defaults to 15 min (matches settings.default_buffer).
   * Untimed and all-day personal events must set this to 0 (ADR-022).
   */
  buffer_duration_minutes: integer('buffer_duration_minutes').default(15).notNull(),

  is_personal: boolean('is_personal').default(false).notNull(),

  /**
   * All-day personal event flag (ADR-022).
   *
   * Clash-detection contract:
   *  - When is_all_day = true OR start_time IS NULL:
   *      → event does NOT participate in clash detection.
   *      → buffer_duration_minutes MUST be 0.
   *      → event appears as a badge at the top of the day cell in Month View.
   *  - When is_all_day = false AND start_time IS NOT NULL:
   *      → event participates in clash detection using the full block:
   *        start_time … start_time + service_duration + buffer_duration.
   *  - Enforcement: features/calendar/utils/clash-detection-utils.ts
   */
  is_all_day: boolean('is_all_day').default(false).notNull(),

  /**
   * Display title for personal events.
   * Shown in full in Personal Mode; masked as "PA" in Professional Mode (ADR-018).
   */
  personal_title: text('personal_title'),

  notes: text('notes'),
  stripe_payment_intent_id: text('stripe_payment_intent_id'),
  medical_notes_acknowledged_at: timestamp('medical_notes_acknowledged_at', {
    withTimezone: true,
  }),

  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 3a. APPOINTMENT_TREATMENTS
export const appointmentTreatments = pgTable('appointment_treatments', {
  id: uuid('id').primaryKey().defaultRandom(),
  appointment_id: uuid('appointment_id')
    .references(() => appointments.id, { onDelete: 'cascade' })
    .notNull(),
  treatment_id: uuid('treatment_id').references(() => treatments.id),
  name: text('name').notNull(),
  price: numeric('price').notNull(),
  duration_minutes: integer('duration_minutes').notNull(),

  /**
   * Service-delivery state for this individual treatment line.
   *
   * Uses appointmentTreatmentStatusEnum, NOT bookingStatusEnum.
   * Rationale: 'draft' / 'deposit_paid' / 'rejected' are appointment-level
   * payment/approval states and have no meaning at the treatment-line level.
   * This enum tracks whether the service was performed during the visit.
   */
  status: appointmentTreatmentStatusEnum('status').default('scheduled').notNull(),

  added_at: timestamp('added_at', { withTimezone: true }).defaultNow().notNull(),
});

// 3b. APPOINTMENT_NOTES
export const appointmentNotes = pgTable('appointment_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  appointment_id: uuid('appointment_id').references(() => appointments.id).notNull(),
  tag: text('tag').notNull(),
  note: text('note').notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 3c. CLIENT_NOTES
export const clientNotes = pgTable('client_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  client_id: uuid('client_id').references(() => clients.id).notNull(),
  appointment_id: uuid('appointment_id').references(() => appointments.id),
  tag: text('tag').notNull(),
  note: text('note').notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 4. COLOURS
export const colours = pgTable('colours', {
  id: uuid('id').primaryKey().defaultRandom(),
  brand: text('brand').notNull(),
  code: text('code').notNull(),
  name: text('name'),
  type: colourTypeEnum('type').default('gel').notNull(),
  hex_value: text('hex_value'),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 5. APPOINTMENT_COLOURS
export const appointmentColours = pgTable('appointment_colours', {
  id: uuid('id').primaryKey().defaultRandom(),
  appointment_id: uuid('appointment_id').references(() => appointments.id).notNull(),
  colour_id: uuid('colour_id').references(() => colours.id).notNull(),
  used_as: usedAsEnum('used_as').default('main').notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 6. SETTINGS
export const settings = pgTable('settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  opening_time: text('opening_time').notNull(),
  closing_time: text('closing_time').notNull(),
  working_days: text('working_days').array().notNull(),
  default_buffer: integer('default_buffer').notNull(),
  note_tags: text('note_tags').array(),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 7. DB_VERSION
export const dbVersion = pgTable('db_version', {
  version: integer('version').notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 8. SYNC_STATE
/**
 * Sync conflict-resolution contract (ADR-05).
 *
 * local_timestamp and cloud_timestamp are Unix epoch milliseconds (bigint).
 *
 * Conflict resolution rules:
 *  1. Before any sync operation, read both timestamps from this row.
 *  2. If |local_timestamp - cloud_timestamp| > SYNC_DRIFT_THRESHOLD_MS (defined
 *     in src/lib/supabase/sync.ts), the sync engine MUST throw a hard error and
 *     abort — it must NOT attempt a partial upload or download (ADR-05 fail-fast).
 *  3. After a successful full sync, update both timestamps to Date.now().
 *  4. The Supabase client must be non-nullable and fully initialised before any
 *     sync attempt (ADR-05: deterministic, non-nullable client).
 *  5. There is exactly one row in this table (singleton pattern).
 *
 * Enforcement: src/lib/supabase/sync.ts
 */
export const syncState = pgTable('sync_state', {
  id: uuid('id').defaultRandom().primaryKey(),
  /** Unix epoch ms — last successful local write flushed to sync engine. */
  local_timestamp: bigint('local_timestamp', { mode: 'number' }),
  /** Unix epoch ms — last successful cloud sync timestamp. */
  cloud_timestamp: bigint('cloud_timestamp', { mode: 'number' }),
});

// 9. SYNC_LOG (ADR-024: Change Log Based Sync)
/**
 * Tracks all local mutations for transaction-safe sync.
 * Authority: ADR-024 (Robust Sync Architecture)
 *
 * Every insert, update, delete operation is recorded here before being synced to cloud.
 * This enables:
 *  - Complete audit trail of all changes
 *  - Transaction-safe sync (all-or-nothing)
 *  - Conflict detection and resolution
 *  - Data validation with checksums
 *  - Rollback capability
 */
export const syncLog = pgTable('sync_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  
  // What changed
  operation: text('operation').notNull(), // 'insert' | 'update' | 'delete'
  table_name: text('table_name').notNull(), // 'appointments', 'clients', etc.
  record_id: uuid('record_id').notNull(), // The ID of the changed record
  
  // The data
  old_values: jsonb('old_values'), // null for inserts
  new_values: jsonb('new_values'), // null for deletes
  
  // Metadata
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  synced_at: timestamp('synced_at', { withTimezone: true }), // null until synced to cloud
  sync_batch_id: uuid('sync_batch_id'), // groups multiple mutations
  checksum: text('checksum'), // SHA-256 of new_values for validation
  
  // Indexes for performance
  // Note: Drizzle doesn't support index definitions in schema, handled in SQL
}, (table) => ({
  // Constraint: Ensure data integrity based on operation type
  dataIntegrityCheck: check(
    'data_integrity_check',
    sql`(operation = 'insert' AND old_values IS NULL) OR
        (operation = 'update' AND old_values IS NOT NULL AND new_values IS NOT NULL) OR
        (operation = 'delete' AND new_values IS NULL)`
  ),
}));

// 10. SYNC_AUDIT (ADR-024: Audit Trail)
/**
 * Tracks all sync operations for debugging and rollback.
 * Authority: ADR-024 (Robust Sync Architecture)
 *
 * Every sync operation (upload, download, conflict, validation error) is logged here.
 * This enables:
 *  - Understanding what synced and when
 *  - Debugging sync failures
 *  - Rollback if needed
 *  - Performance monitoring
 */
export const syncAudit = pgTable('sync_audit', {
  id: uuid('id').primaryKey().defaultRandom(),
  
  // Operation
  operation: text('operation').notNull(), // 'upload' | 'download' | 'conflict' | 'validation_error'
  status: text('status').notNull(), // 'success' | 'failed' | 'partial'
  
  // Details
  records_affected: integer('records_affected'),
  error_message: text('error_message'),
  
  // Metadata
  started_at: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  completed_at: timestamp('completed_at', { withTimezone: true }),
  duration_ms: integer('duration_ms'),
  
  // For rollback
  batch_id: uuid('batch_id'),
  
  // Indexes for performance (handled in SQL)
});

// 11. SYNC_LOG_CLOUD (ADR-024: Cloud Mirror)
/**
 * Mirror of sync_log in Supabase for replication tracking.
 * Authority: ADR-024 (Robust Sync Architecture)
 *
 * This table exists in Supabase and tracks what changes have been uploaded from local.
 * It allows the cloud to understand the state of local changes and enables:
 *  - Conflict detection from cloud side
 *  - Understanding sync progress
 *  - Debugging replication issues
 */
export const syncLogCloud = pgTable('sync_log_cloud', {
  id: uuid('id').primaryKey().defaultRandom(),
  operation: text('operation').notNull(), // 'insert' | 'update' | 'delete'
  table_name: text('table_name').notNull(), // 'appointments', 'clients', etc.
  record_id: uuid('record_id').notNull(), // The ID of the changed record
  old_values: jsonb('old_values'), // null for inserts
  new_values: jsonb('new_values'), // null for deletes
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  checksum: text('checksum'), // SHA-256 of new_values for validation
  
  // Indexes for performance (handled in SQL)
});

// ---------------------------------------------------------------------------
// NOTE: Personal Events (ADR-018 / ADR-022)
// ---------------------------------------------------------------------------
// Personal events are NOT stored in a separate table.
// They are stored in the appointments table with:
//   is_personal = true
//   client_id   = null
//   treatment_id = null
//
// Three sub-types (ADR-022):
//   Timed personal event:   start_time IS NOT NULL, is_all_day = false, buffer > 0
//   Untimed personal note:  start_time IS NULL,     is_all_day = false, buffer = 0
//   All-day personal event: start_time IS NULL,     is_all_day = true,  buffer = 0
//
// This keeps personal events unified with the sync engine and avoids a
// separate replication surface. No personal_events table is required or
// permitted by the current ADR set.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// RELATIONS
// ---------------------------------------------------------------------------

export const clientsRelations = relations(clients, ({ many }) => ({
  appointments: many(appointments),
  clientNotes: many(clientNotes),
}));

export const treatmentsRelations = relations(treatments, ({ many }) => ({
  appointmentTreatments: many(appointmentTreatments),
}));

export const appointmentsRelations = relations(appointments, ({ one, many }) => ({
  client: one(clients, {
    fields: [appointments.client_id],
    references: [clients.id],
  }),
  /**
   * @deprecated Legacy single-treatment relation. Use appointmentTreatments instead.
   */
  legacyTreatment: one(treatments, {
    fields: [appointments.treatment_id],
    references: [treatments.id],
  }),
  appointmentTreatments: many(appointmentTreatments),
  appointmentNotes: many(appointmentNotes),
  appointmentColours: many(appointmentColours),
  clientNotes: many(clientNotes),
}));

export const appointmentTreatmentsRelations = relations(appointmentTreatments, ({ one }) => ({
  appointment: one(appointments, {
    fields: [appointmentTreatments.appointment_id],
    references: [appointments.id],
  }),
  treatment: one(treatments, {
    fields: [appointmentTreatments.treatment_id],
    references: [treatments.id],
  }),
}));

export const appointmentNotesRelations = relations(appointmentNotes, ({ one }) => ({
  appointment: one(appointments, {
    fields: [appointmentNotes.appointment_id],
    references: [appointments.id],
  }),
}));

export const clientNotesRelations = relations(clientNotes, ({ one }) => ({
  client: one(clients, {
    fields: [clientNotes.client_id],
    references: [clients.id],
  }),
  appointment: one(appointments, {
    fields: [clientNotes.appointment_id],
    references: [appointments.id],
  }),
}));

export const coloursRelations = relations(colours, ({ many }) => ({
  appointmentColours: many(appointmentColours),
}));

export const appointmentColoursRelations = relations(appointmentColours, ({ one }) => ({
  appointment: one(appointments, {
    fields: [appointmentColours.appointment_id],
    references: [appointments.id],
  }),
  colour: one(colours, {
    fields: [appointmentColours.colour_id],
    references: [colours.id],
  }),
}));
