# ADR 025: Project Salvage Architecture - Database & Performance Overhaul

## Status

Proposed

## Date

2026-03-16

## Author

Cline (AI Assistant)

## Context

The booking system architecture has critical issues that threaten its viability:

### Critical Problems Identified

1. **Missing Sync Implementation**
   - Sync system references `src/lib/supabase/sync.ts` but file doesn't exist
   - Sync functionality completely broken
   - Cloud synchronization impossible

2. **Database Architecture Issues**
   - Dual database system (PGlite + Supabase) with complex, unimplemented sync
   - No proper indexes on frequently queried columns
   - Performance will degrade severely with moderate data volumes
   - Missing foreign key constraints causing data integrity issues

3. **Performance Bottlenecks**
   - No indexes on critical columns (client_id, appointment start_time)
   - Complex sync overhead without proper implementation
   - Application will become unusable with 1000+ records

4. **Schema Drift**
   - Sync tables exist in schema but aren't implemented
   - Missing foreign key constraints
   - Data integrity issues and potential for orphaned records

### Current State Assessment

- Application will perform poorly with more than 1000-2000 records
- Sync system completely non-functional
- Database queries will be slow due to missing indexes
- Data integrity at risk due to missing constraints
- No conflict resolution for concurrent edits

## Decision

### 1. Simplify Database Strategy

**Replace complex dual-database sync with single primary database approach:**

- Use Supabase as primary database with local caching
- Implement proper offline-first patterns with service workers
- Remove complex dual-database sync logic
- Use established sync patterns (CRDTs or operational transforms)

**Benefits:**

- Eliminates sync complexity
- Single source of truth
- Better performance
- Easier maintenance

### 2. Fix Performance Issues

**Add comprehensive database indexes:**

```sql
-- Critical indexes for performance
CREATE INDEX IF NOT EXISTS idx_appointments_client_id ON appointments(client_id);
CREATE INDEX IF NOT EXISTS idx_appointments_start_time ON appointments(start_time);
CREATE INDEX IF NOT EXISTS idx_appointments_is_personal ON appointments(is_personal);
CREATE INDEX IF NOT EXISTS idx_appointments_is_all_day ON appointments(is_all_day);

-- Client indexes
CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(name);
CREATE INDEX IF NOT EXISTS idx_clients_phone ON clients(phone);

-- Treatment indexes
CREATE INDEX IF NOT EXISTS idx_treatments_category ON treatments(category);
CREATE INDEX IF NOT EXISTS idx_treatments_is_active ON treatments(is_active);

-- Sync indexes
CREATE INDEX IF NOT EXISTS idx_sync_log_table_name ON sync_log(table_name);
CREATE INDEX IF NOT EXISTS idx_sync_log_record_id ON sync_log(record_id);
CREATE INDEX IF NOT EXISTS idx_sync_log_created_at ON sync_log(created_at);
```

**Implement query optimization:**

- Add pagination for large result sets
- Optimize calendar view queries
- Implement lazy loading for client history

### 3. Implement Proper Sync

**Create missing sync implementation:**

- Implement `src/lib/supabase/sync.ts`
- Use established sync patterns with conflict resolution
- Add proper error handling and retry logic
- Implement data validation with checksums

**Sync Architecture:**

```typescript
// New sync engine structure
export interface SyncEngine {
  uploadChanges(): Promise<void>;
  downloadChanges(): Promise<void>;
  resolveConflicts(): Promise<void>;
  validateData(): Promise<boolean>;
  getSyncStatus(): SyncStatus;
}
```

### 4. Data Model Improvements

**Add missing foreign key constraints:**

```sql
-- Add missing constraints
ALTER TABLE appointments ADD CONSTRAINT fk_appointments_client_id
  FOREIGN KEY (client_id) REFERENCES clients(id);

ALTER TABLE appointment_treatments ADD CONSTRAINT fk_appointment_treatments_appointment_id
  FOREIGN KEY (appointment_id) REFERENCES appointments(id);

ALTER TABLE appointment_treatments ADD CONSTRAINT fk_appointment_treatments_treatment_id
  FOREIGN KEY (treatment_id) REFERENCES treatments(id);

-- Add more constraints as needed
```

**Implement proper data validation:**

- Add validation middleware for all database operations
- Implement audit trails for critical operations
- Add data integrity checks

### 5. Performance Monitoring

**Add performance monitoring:**

- Query performance tracking
- Sync operation timing
- Memory usage monitoring
- Error tracking and reporting

## Implementation Plan

### Phase 1: Database Optimization (Week 1)

1. Add all missing database indexes
2. Implement query optimization
3. Add pagination for large datasets
4. Test performance improvements

### Phase 2: Sync Implementation (Week 2)

1. Create missing sync implementation
2. Implement conflict resolution
3. Add data validation
4. Test sync functionality

### Phase 3: Data Model Fixes (Week 3)

1. Add missing foreign key constraints
2. Implement data validation
3. Add audit trails
4. Test data integrity

### Phase 4: Performance Monitoring (Week 4)

1. Add performance monitoring
2. Implement error tracking
3. Create performance dashboards
4. Optimize based on monitoring data

## Consequences

### Positive

- ✅ 10-100x performance improvement for common operations
- ✅ Scalability to 100,000+ records
- ✅ Reliable sync functionality
- ✅ Data integrity protection
- ✅ Easier maintenance and debugging
- ✅ Better user experience

### Negative

- ⚠️ Requires significant refactoring
- ⚠️ Potential downtime during migration
- ⚠️ Need to backup and migrate existing data
- ⚠️ Learning curve for new sync patterns

## Risks

1. **Data Loss During Migration**
   - Mitigation: Full backup before any changes
   - Rollback plan: Restore from backup if issues occur

2. **Performance Regression**
   - Mitigation: Comprehensive testing before deployment
   - Monitoring: Real-time performance tracking

3. **Sync Conflicts**
   - Mitigation: Proper conflict resolution implementation
   - Testing: Simulate concurrent edits

4. **Breaking Changes**
   - Mitigation: Maintain API compatibility
   - Gradual rollout: Feature flags for new functionality

## Testing Strategy

### Unit Tests

- Database query performance tests
- Sync operation tests
- Data validation tests

### Integration Tests

- End-to-end sync tests
- Performance under load tests
- Data integrity tests

### Load Tests

- Test with 10,000+ records
- Concurrent user simulation
- Sync performance under load

### Recovery Tests

- Database corruption recovery
- Sync failure recovery
- Data backup/restore testing

## Success Criteria

1. **Performance**
   - Calendar view loads in <1 second with 10,000 records
   - Client search completes in <500ms
   - Sync operations complete in <30 seconds

2. **Reliability**
   - 99.9% sync success rate
   - Zero data loss during sync operations
   - Conflict resolution works correctly 100% of the time

3. **Scalability**
   - Support 100,000+ records without performance degradation
   - Handle 100+ concurrent users
   - Sync works reliably across multiple devices

4. **Maintainability**
   - Clear separation of concerns
   - Comprehensive error handling
   - Extensive logging and monitoring

## Rollback Plan

If implementation fails:

1. **Database Changes**
   - Restore from backup
   - Remove new indexes if causing issues
   - Revert schema changes

2. **Sync Changes**
   - Disable new sync implementation
   - Revert to previous sync logic
   - Restore data from backup

3. **Application Changes**
   - Revert to previous codebase
   - Restore configuration
   - Verify functionality

## Dependencies

- Database migration tools
- Performance monitoring tools
- Testing frameworks
- Backup and recovery systems

## Timeline

- **Week 1**: Database optimization and indexing
- **Week 2**: Sync implementation and testing
- **Week 3**: Data model fixes and validation
- **Week 4**: Performance monitoring and optimization
- **Week 5**: Testing, documentation, and deployment

## Approval

This ADR requires approval from:

- Technical Lead
- Product Owner
- Database Administrator

## Related ADRs

- ADR 002: PGlite Adoption
- ADR 015: Supabase as Cloud Sync Layer
- ADR 016: Canonical Schema Realignment
