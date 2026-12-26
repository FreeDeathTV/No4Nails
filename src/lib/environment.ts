/**
 * Environment Detection Utility
 * 
 * Provides consistent environment detection for cloud-first architecture
 * with local caching for offline support.
 */

/**
 * Check if we're in Electron environment (has dbBridge)
 */
export function isElectronEnvironment(): boolean {
  return typeof window !== 'undefined' && (window as any).dbBridge;
}

/**
 * Check if we're in localhost development environment (browser)
 */
export function isDevelopmentEnvironment(): boolean {
  return typeof window !== 'undefined' && 
         window.location.hostname === 'localhost' &&
         !isElectronEnvironment();
}

/**
 * Get the current environment type
 */
export function getEnvironmentType(): 'electron' | 'localhost' | 'unknown' {
  if (isElectronEnvironment()) return 'electron';
  if (isDevelopmentEnvironment()) return 'localhost';
  return 'unknown';
}

/**
 * Check if we should use Supabase as primary database
 * (Always true in cloud-first architecture)
 */
export function shouldUseSupabase(): boolean {
  return true;
}

/**
 * Check if we have local database available for caching
 */
export function hasLocalDatabase(): boolean {
  return isElectronEnvironment();
}

/**
 * Check if we should use cloud database for development testing
 * This allows both localhost and electron to use the same Supabase database
 */
export function shouldUseCloudDatabaseForDevelopment(): boolean {
  // Check for environment variable that forces cloud database usage
  return typeof window !== 'undefined' && 
         (window as any).location?.hostname === 'localhost' &&
         process.env.NEXT_PUBLIC_USE_CLOUD_DB === 'true';
}

/**
 * Check if we're online and can connect to Supabase
 */
export function isOnline(): boolean {
  return navigator.onLine;
}

/**
 * Get the appropriate database type for the current environment
 */
export function getDatabaseType(): 'pglite' | 'supabase' {
  // In Electron environment, use PGLite for local database
  if (isElectronEnvironment()) {
    return 'pglite';
  }
  
  // In localhost development (browser), use Supabase
  if (isDevelopmentEnvironment()) {
    return 'supabase';
  }
  
  // Default to Supabase for other environments
  return 'supabase';
}
