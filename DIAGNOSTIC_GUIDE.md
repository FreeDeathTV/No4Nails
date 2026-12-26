# Database Diagnostic Guide

This guide helps you diagnose and fix the database synchronization issues you're experiencing.

## Problem Summary

The error you're seeing:

```
Error: PGlite client not found
Error: null value in column "id" of relation "sync_audit" violates not-null constraint
```

This indicates that your local PGlite database is missing the `sync_audit` table or has schema issues that prevent the sync process from working correctly.

## Diagnostic Tools Created

I've created several diagnostic tools to help you identify and fix the issue:

### 1. Console Diagnostic (Easiest to use)

Open your browser's developer console and run:

```javascript
// Run diagnostic
runConsoleDiagnostic();

// If issues are found, repair the schema
repairConsoleSchema();
```

This will:

- Check which tables exist in your database
- Identify missing tables
- Check if the `sync_audit` table has the correct structure
- Provide a repair option if issues are found

### 2. Diagnostic Page

Navigate to `/diagnostic` in your app (e.g., `http://localhost:3000/diagnostic`) to access a web interface for:

- Running diagnostics
- Viewing detailed results
- Repairing the schema
- Testing database operations

### 3. Schema Diagnostic Component

A component embedded in your main layout that provides:

- Real-time schema status
- Table-by-table analysis
- One-click repair functionality

## Step-by-Step Fix

### Step 1: Run Diagnostic

1. Open your app in the browser
2. Open developer console (F12)
3. Run: `runConsoleDiagnostic()`

### Step 2: Analyze Results

The diagnostic will show:

- ✅ Which tables are present
- ❌ Which tables are missing
- 🔄 Whether sync tables are OK
- 📊 Structure of the `sync_audit` table

### Step 3: Repair if Needed

If the diagnostic shows missing tables or schema issues:

1. **For sync_audit table issues specifically** (most common): Run `immediateFix()`
2. **Alternative for sync_audit issues**: Run `fixSyncAuditTable()`
3. **For general schema issues**: Run `repairConsoleSchema()`
4. Wait for completion message
5. Refresh your browser page

### Step 4: Test Sync

After repair:

1. Try creating a new client or appointment
2. Check if the sync process works without errors
3. Monitor the console for any remaining issues

## Expected Results

After successful repair, you should see:

- All 14 expected tables present
- `sync_audit` table with proper `id`, `operation`, and `status` columns
- No constraint violations
- Successful sync operations

## If Problems Persist

If you still see issues after running the repair:

1. **Check Console Errors**: Look for any remaining error messages
2. **Verify Supabase Connection**: Ensure your Supabase environment variables are correct
3. **Clear Browser Data**: Try clearing local storage and refreshing
4. **Check Logs**: Look for additional error details in the browser console

## Technical Details

The diagnostic tools check for these specific issues:

### Missing Tables

- `sync_audit` - Tracks sync operations for debugging
- `sync_log` - Logs local mutations for sync
- `sync_state` - Stores sync timestamps
- `sync_log_cloud` - Mirror of sync_log in Supabase

### Schema Issues

- `sync_audit.id` column missing or nullable
- Missing required columns (`operation`, `status`)
- Constraint violations
- Missing `gen_random_uuid()` function for auto-generating UUIDs

### Repair Process

#### Immediate Fix (Recommended for sync_audit issues)

1. Checks if `gen_random_uuid()` function exists and creates it with multiple fallbacks
2. Drops existing sync_audit table if needed
3. Creates sync_audit table with proper `DEFAULT gen_random_uuid()` constraint
4. Adds necessary indexes
5. Tests the fix with a sample record
6. Provides comprehensive error handling and fallback UUID generation

#### Targeted Fix (Alternative for sync_audit issues)

1. Checks if `gen_random_uuid()` function exists
2. Creates function if missing
3. Verifies sync_audit table structure
4. Recreates table with proper constraints if needed
5. Tests the fix with a sample record

#### Full Repair (For general schema issues)

1. Drops all existing tables
2. Creates fresh schema from `src/db/schema-sql.ts`
3. Seeds default treatments
4. Restores proper constraints and indexes

## Files Created

- `src/components/db-schema-diagnostic.tsx` - Main diagnostic component
- `src/scripts/console-diagnostic.ts` - Console-based diagnostic
- `src/scripts/run-database-diagnostic.ts` - Programmatic diagnostic API
- `src/scripts/fix-sync-audit-table.ts` - Targeted fix for sync_audit table issues
- `src/scripts/immediate-fix.ts` - Immediate fix with comprehensive fallbacks for sync_audit issues
- `src/app/diagnostic/page.tsx` - Web interface for diagnostics
- `DIAGNOSTIC_GUIDE.md` - This guide

## Next Steps

Once the database schema is fixed:

1. **Test Core Functionality**: Create clients, appointments, and settings
2. **Verify Sync**: Check that changes sync to Supabase properly
3. **Monitor Logs**: Keep an eye on console for any remaining issues
4. **Backup Data**: Consider backing up your data before making further changes

## Specific Fix for Your Issue

Based on your error logs, the issue is that the `sync_audit` table exists but the `id` column is not auto-generating UUIDs properly. This is likely because:

1. The `gen_random_uuid()` function is missing
2. The `id` column doesn't have the proper `DEFAULT gen_random_uuid()` constraint

**Immediate Fix**: Run `immediateFix()` in your browser console. This will:

- Check if `gen_random_uuid()` function exists and create it with multiple fallbacks
- Drop existing sync_audit table if needed
- Create sync_audit table with proper `DEFAULT gen_random_uuid()` constraint
- Add necessary indexes
- Test the fix with a sample record
- Provide comprehensive error handling

**Alternative Fix**: Run `fixSyncAuditTable()` in your browser console. This will:

- Check if `gen_random_uuid()` function exists and create it if needed
- Verify the sync_audit table structure
- Recreate the table with proper constraints if necessary
- Test the fix with a sample record

The diagnostic tools will help ensure your database schema is properly aligned with the expected v2.4 schema and that all sync functionality works correctly.
