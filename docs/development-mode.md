# Development Mode Configuration

## Overview

This development mode toggle allows you to switch between different database configurations during development to solve the issue where localhost and electron show different data.

## Problem Solved

**Before**:

- Localhost (browser) uses Supabase cloud database
- Electron shell uses local PGLite database
- Result: Different data visible on each platform

**After**:

- Unified Database Mode: Both localhost and electron use Supabase (same data)
- Separate Database Mode: Each platform uses its own database (original behavior)

## How to Use

### Option 1: Environment Variable (Recommended)

1. Edit `.env.development` file in project root
2. Set `NEXT_PUBLIC_USE_CLOUD_DB=true` for unified database mode
3. Set `NEXT_PUBLIC_USE_CLOUD_DB=false` for separate database mode
4. Restart your development server

```bash
# For unified database (same data on localhost and electron)
NEXT_PUBLIC_USE_CLOUD_DB=true

# For separate databases (original behavior)
NEXT_PUBLIC_USE_CLOUD_DB=false
```

### Option 2: Toggle Component (Visual)

1. Run the development server: `npm run dev`
2. Look for the "Development Mode" card in the bottom-left corner
3. Toggle the switch to enable/disable unified database mode
4. Click "Refresh App" to apply changes

## Use Cases

### Unified Database Mode (NEXT_PUBLIC_USE_CLOUD_DB=true)

- **When to use**: During development when you want to see the same data on both localhost and electron
- **Benefits**:
  - Consistent data across platforms
  - Easier testing of multi-device scenarios
  - Simulates real-world cloud-first architecture
- **Trade-offs**: Requires internet connection, no offline capability during development

### Separate Database Mode (NEXT_PUBLIC_USE_CLOUD_DB=false)

- **When to use**: When testing offline functionality or local database features
- **Benefits**:
  - Tests offline capability
  - Validates local database operations
  - No internet dependency
- **Trade-offs**: Different data on each platform

## Testing Multi-Device Sync

To test the real multi-device sync functionality:

1. Set `NEXT_PUBLIC_USE_CLOUD_DB=false` (separate databases)
2. Run both localhost and electron
3. Make changes on one platform
4. Use the sync functionality to verify changes appear on the other platform

## Troubleshooting

### Data Not Syncing

- Check internet connection
- Verify Supabase credentials in `.env.local`
- Check browser console for sync errors

### Toggle Not Appearing

- Ensure you're in development mode (`npm run dev`)
- Check that the component is imported in `src/app/layout.tsx`

### Environment Variable Not Working

- Restart development server after changing `.env.development`
- Verify the file is in the project root (not in a subdirectory)
- Check that the variable name is exactly `NEXT_PUBLIC_USE_CLOUD_DB`

## Production Behavior

In production, the application will always use local PGLite database with automatic sync to Supabase cloud. The development mode toggle only affects development environments.
