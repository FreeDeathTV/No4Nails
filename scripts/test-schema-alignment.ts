
import { PGlite } from '@electric-sql/pglite';
import { SCHEMA_SQL } from '../src/db/schema-sql';
import { MIGRATION_SQL } from '../src/db/local-migration';

async function runTest() {
  console.log('Starting Schema Alignment Test...');

  // 1. Initialize In-Memory PGlite
  const db = new PGlite();
  await db.waitReady;
  console.log('PGlite (Memory) initialized.');

  // 2. Apply Base Schema
  try {
    await db.exec(SCHEMA_SQL);
    console.log('✅ SCHEMA_SQL applied.');
  } catch (e) {
    console.error('❌ SCHEMA_SQL failed:', e);
    process.exit(1);
  }

  // 3. Apply Migration
  try {
    await db.exec(MIGRATION_SQL);
    console.log('✅ MIGRATION_SQL applied.');
  } catch (e) {
    console.error('❌ MIGRATION_SQL failed:', e);
    process.exit(1);
  }

  // 4. Verify 'appointments' table structure
  console.log('\nVerifying appointments table...');
  const appointmentsCols = await db.query(`
    SELECT column_name, data_type, udt_name
    FROM information_schema.columns 
    WHERE table_name = 'appointments'
  `);
  
  const expectedAppointmentsCols = [
    'id', 'client_id', 'treatment_id', 'start_time', 'booking_status', 
    'buffer_duration_minutes', 'is_personal', 'personal_title', 'notes', 
    'stripe_payment_intent_id', 'medical_notes_acknowledged_at', 
    'created_at', 'updated_at'
  ];
  
  const foundAppointmentsCols = appointmentsCols.rows.map((r: any) => r.column_name);
  const missingAppointmentsCols = expectedAppointmentsCols.filter(c => !foundAppointmentsCols.includes(c));
  
  // Check for forbidden fields
  const forbiddenFields = ['end_time', 'service_duration_minutes', 'total_duration_minutes', 'total_price', 'colour_id', 'status'];
  const foundForbidden = foundAppointmentsCols.filter(c => forbiddenFields.includes(c));

  if (missingAppointmentsCols.length === 0 && foundForbidden.length === 0) {
    console.log('✅ appointments table structure is correct.');
  } else {
    if (missingAppointmentsCols.length > 0) console.error('❌ Missing columns in appointments:', missingAppointmentsCols);
    if (foundForbidden.length > 0) console.error('❌ Forbidden columns found in appointments:', foundForbidden);
  }

  // 5. Verify 'treatments' table structure
  console.log('\nVerifying treatments table...');
  const treatmentsCols = await db.query(`
    SELECT column_name
    FROM information_schema.columns 
    WHERE table_name = 'treatments'
  `);
  const foundTreatmentsCols = treatmentsCols.rows.map((r: any) => r.column_name);
  if (foundTreatmentsCols.includes('shorthand') && foundTreatmentsCols.includes('category') && foundTreatmentsCols.includes('colour_ids') && foundTreatmentsCols.includes('code')) {
    console.log('✅ treatments table has required fields (shorthand, category, colour_ids, code).');
  } else {
    console.error('❌ treatments table missing new fields.');
  }

  // 6. Verify 'sync_state' table
  console.log('\nVerifying sync_state table...');
  const syncStateCheck = await db.query(`
    SELECT table_name FROM information_schema.tables WHERE table_name = 'sync_state'
  `);
  if (syncStateCheck.rows.length > 0) {
    console.log('✅ sync_state table exists.');
  } else {
    console.error('❌ sync_state table missing.');
  }

  console.log('\nTest Completed.');
}

runTest().catch(e => {
  console.error(e);
  process.exit(1);
});
