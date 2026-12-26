/**
 * Database Adapter
 * 
 * Provides a unified interface for database operations that can switch between
 * local PGLite (Electron) and Supabase (localhost development) based on the environment.
 */

import { supabase } from './supabase/client';
import { isElectronEnvironment, isDevelopmentEnvironment, shouldUseCloudDatabaseForDevelopment } from './environment';

/**
 * Database adapter interface
 */
interface DatabaseAdapter {
  query(sql: string): Promise<any>;
  exec(sql: string): Promise<void>;
}

/**
 * Local PGLite adapter for Electron environment
 */
class LocalAdapter implements DatabaseAdapter {
  async query(sql: string): Promise<any> {
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      throw new Error('Database bridge not available');
    }
    return bridge.query(sql);
  }

  async exec(sql: string): Promise<void> {
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      throw new Error('Database bridge not available');
    }
    return bridge.exec(sql);
  }
}

/**
 * Supabase adapter for cloud operations
 */
class SupabaseAdapter implements DatabaseAdapter {
  async query(sql: string): Promise<any> {
    // For Supabase, we need to use the Supabase client with RPC calls
    // This is a simplified implementation - in reality, you'd need to
    // convert SQL to Supabase queries or use stored procedures
    console.log('[DB-ADAPTER] Supabase query:', sql.substring(0, 100));
    throw new Error('Direct SQL queries not supported in Supabase adapter - use Supabase client directly');
  }

  async exec(sql: string): Promise<void> {
    // For Supabase, we need to use the Supabase client with RPC calls
    console.log('[DB-ADAPTER] Supabase exec:', sql.substring(0, 100));
    throw new Error('Direct SQL execution not supported in Supabase adapter - use Supabase client directly');
  }
}

/**
 * Get the appropriate database adapter based on environment
 */
export function getDatabaseAdapter(): DatabaseAdapter {
  // In Electron environment, use PGLite for local database
  if (isElectronEnvironment()) {
    return new LocalAdapter();
  }
  
  // In localhost development (browser), check if we should use cloud database for testing
  if (isDevelopmentEnvironment()) {
    if (shouldUseCloudDatabaseForDevelopment()) {
      console.log('[DB-ADAPTER] Development mode with cloud database enabled, using Supabase');
      return new SupabaseAdapter();
    }
    // For regular development, still use Supabase but with different behavior
    console.log('[DB-ADAPTER] Development mode with local database (Supabase cloud)');
    return new SupabaseAdapter();
  }
  
  // Default to Supabase for other environments
  return new SupabaseAdapter();
}
