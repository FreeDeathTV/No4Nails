/**
 * Query Optimization Utilities
 * Authority: ADR-025 (Project Salvage Architecture)
 * 
 * This module provides optimized query patterns and pagination utilities
 * to handle large datasets efficiently and prevent performance issues.
 */

import { logger } from '@/lib/logger';

// Pagination configuration
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 500;

// Query result interface
export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * Optimized client search with pagination
 */
export async function searchClients(
  searchTerm: string, 
  page: number = 1, 
  pageSize: number = DEFAULT_PAGE_SIZE
): Promise<PaginatedResult<any>> {
  const offset = (page - 1) * Math.min(pageSize, MAX_PAGE_SIZE);
  const limit = Math.min(pageSize, MAX_PAGE_SIZE);

  try {
    // Use full-text search for better performance
    const searchPattern = `%${searchTerm.toLowerCase()}%`;
    
    // Use bridge for database operations
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      throw new Error('Database bridge not available');
    }

    // Count total records
    const countQuery = await bridge.query(`
      SELECT COUNT(*) as total 
      FROM clients 
      WHERE LOWER(name) LIKE '${searchPattern}' 
         OR LOWER(phone) LIKE '${searchPattern}'
         OR LOWER(initials) LIKE '${searchPattern}'
    `);
    
    const total = Number(countQuery.rows[0]?.total || 0);
    const totalPages = Math.ceil(total / limit);

    // Get paginated results with optimized query
    const results = await bridge.query(`
      SELECT 
        id,
        name,
        initials,
        phone,
        visit_count,
        preferred_rebooking_interval_weeks,
        portal_enabled,
        created_at,
        updated_at
      FROM clients 
      WHERE LOWER(name) LIKE '${searchPattern}' 
         OR LOWER(phone) LIKE '${searchPattern}'
         OR LOWER(initials) LIKE '${searchPattern}'
      ORDER BY 
        CASE WHEN name ILIKE '${searchTerm}%' THEN 1 ELSE 2 END,
        name,
        created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `);

    return {
      data: results.rows,
      total,
      page,
      pageSize: limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1
    };
  } catch (error) {
    logger.error('[QueryOpt] Client search failed:', error);
    throw new Error(`Client search failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Optimized appointment calendar view with pagination
 */
export async function getCalendarAppointments(
  startDate: Date,
  endDate: Date,
  isPersonal: boolean | null = null,
  page: number = 1,
  pageSize: number = DEFAULT_PAGE_SIZE
): Promise<PaginatedResult<any>> {
  const offset = (page - 1) * Math.min(pageSize, MAX_PAGE_SIZE);
  const limit = Math.min(pageSize, MAX_PAGE_SIZE);

  try {
    // Build WHERE clause string (handled below)

    // Use bridge for database operations
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      throw new Error('Database bridge not available');
    }

    // Build WHERE clause string
    let whereClauseStr = `start_time >= '${startDate.toISOString()}' AND start_time < '${endDate.toISOString()}'`;
    if (isPersonal !== null) {
      whereClauseStr += ` AND is_personal = ${isPersonal}`;
    }

    // Count total records
    const countQuery = await bridge.query(`
      SELECT COUNT(*) as total 
      FROM appointments 
      WHERE ${whereClauseStr}
    `);
    
    const total = Number(countQuery.rows[0]?.total || 0);
    const totalPages = Math.ceil(total / limit);

    // Get paginated results with optimized query
    const results = await bridge.query(`
      SELECT 
        a.id,
        a.client_id,
        a.start_time,
        a.booking_status,
        a.is_personal,
        a.is_all_day,
        a.personal_title,
        a.buffer_duration_minutes,
        a.notes,
        a.created_at,
        a.updated_at,
        c.name as client_name,
        c.initials as client_initials,
        c.phone as client_phone
      FROM appointments a
      LEFT JOIN clients c ON a.client_id = c.id
      WHERE ${whereClauseStr}
      ORDER BY a.start_time, a.created_at
      LIMIT ${limit} OFFSET ${offset}
    `);

    return {
      data: results.rows,
      total,
      page,
      pageSize: limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1
    };
  } catch (error) {
    logger.error('[QueryOpt] Calendar appointments query failed:', error);
    throw new Error(`Calendar appointments query failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Optimized client history with pagination
 */
export async function getClientHistory(
  clientId: string,
  page: number = 1,
  pageSize: number = DEFAULT_PAGE_SIZE
): Promise<PaginatedResult<any>> {
  const offset = (page - 1) * Math.min(pageSize, MAX_PAGE_SIZE);
  const limit = Math.min(pageSize, MAX_PAGE_SIZE);

  try {
    // Use bridge for database operations
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      throw new Error('Database bridge not available');
    }

    // Count total records
    const countQuery = await bridge.query(`
      SELECT COUNT(*) as total 
      FROM appointments 
      WHERE client_id = '${clientId}'
    `);
    
    const total = Number(countQuery.rows[0]?.total || 0);
    const totalPages = Math.ceil(total / limit);

    // Get paginated results with optimized query including treatment details
    const results = await bridge.query(`
      SELECT 
        a.id,
        a.start_time,
        a.booking_status,
        a.is_personal,
        a.is_all_day,
        a.personal_title,
        a.buffer_duration_minutes,
        a.notes,
        a.created_at,
        a.updated_at,
        -- Get treatment details
        json_agg(
          json_build_object(
            'id', t.id,
            'name', t.name,
            'category', t.category,
            'price', at.price,
            'duration_minutes', at.duration_minutes,
            'status', at.status
          )
        ) FILTER (WHERE t.id IS NOT NULL) as treatments,
        -- Get note details
        json_agg(
          json_build_object(
            'id', an.id,
            'tag', an.tag,
            'note', an.note,
            'created_at', an.created_at
          )
        ) FILTER (WHERE an.id IS NOT NULL) as appointment_notes,
        -- Get client notes
        json_agg(
          json_build_object(
            'id', cn.id,
            'tag', cn.tag,
            'note', cn.note,
            'created_at', cn.created_at
          )
        ) FILTER (WHERE cn.id IS NOT NULL) as client_notes
      FROM appointments a
      LEFT JOIN appointment_treatments at ON a.id = at.appointment_id
      LEFT JOIN treatments t ON at.treatment_id = t.id
      LEFT JOIN appointment_notes an ON a.id = an.appointment_id
      LEFT JOIN client_notes cn ON a.id = cn.appointment_id
      WHERE a.client_id = '${clientId}'
      GROUP BY a.id, a.start_time, a.booking_status, a.is_personal, 
               a.is_all_day, a.personal_title, a.buffer_duration_minutes,
               a.notes, a.created_at, a.updated_at
      ORDER BY a.start_time DESC, a.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `);

    return {
      data: results.rows,
      total,
      page,
      pageSize: limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1
    };
  } catch (error) {
    logger.error('[QueryOpt] Client history query failed:', error);
    throw new Error(`Client history query failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Optimized treatment usage statistics
 */
export async function getTreatmentUsageStats(
  startDate?: Date,
  endDate?: Date,
  category?: string
): Promise<any[]> {
  try {
    // Build WHERE clause string (handled below)

    // Use bridge for database operations
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      throw new Error('Database bridge not available');
    }

    // Build WHERE clause string
    let whereClauseStr = '1=1';
    
    if (startDate) {
      whereClauseStr += ` AND a.start_time >= '${startDate.toISOString()}'`;
    }
    
    if (endDate) {
      whereClauseStr += ` AND a.start_time < '${endDate.toISOString()}'`;
    }
    
    if (category) {
      whereClauseStr += ` AND t.category = '${category}'`;
    }

    const results = await bridge.query(`
      SELECT 
        t.id,
        t.name,
        t.category,
        t.service_duration_minutes,
        t.price_default,
        COUNT(at.id) as usage_count,
        COUNT(DISTINCT at.appointment_id) as unique_appointments,
        AVG(t.price_default) as avg_price,
        SUM(t.service_duration_minutes) as total_duration_minutes,
        SUM(t.price_default) as total_revenue
      FROM treatments t
      LEFT JOIN appointment_treatments at ON t.id = at.treatment_id
      LEFT JOIN appointments a ON at.appointment_id = a.id
      WHERE ${whereClauseStr}
      GROUP BY t.id, t.name, t.category, t.service_duration_minutes, t.price_default
      ORDER BY usage_count DESC, t.name
    `);

    return results.rows;
  } catch (error) {
    logger.error('[QueryOpt] Treatment usage stats query failed:', error);
    throw new Error(`Treatment usage stats query failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Optimized client statistics
 */
export async function getClientStats(
  clientId: string
): Promise<any> {
  try {
    // Use bridge for database operations
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      throw new Error('Database bridge not available');
    }

    const results = await bridge.query(`
      SELECT 
        c.id,
        c.name,
        c.initials,
        c.phone,
        c.visit_count,
        c.preferred_rebooking_interval_weeks,
        c.portal_enabled,
        COUNT(a.id) as total_appointments,
        COUNT(CASE WHEN a.booking_status = 'confirmed' THEN 1 END) as confirmed_appointments,
        COUNT(CASE WHEN a.booking_status = 'completed' THEN 1 END) as completed_appointments,
        COUNT(CASE WHEN a.booking_status = 'cancelled' THEN 1 END) as cancelled_appointments,
        MAX(a.start_time) as last_appointment_date,
        MIN(a.start_time) as first_appointment_date,
        AVG(EXTRACT(EPOCH FROM (a.start_time + INTERVAL '1 hour')) - EXTRACT(EPOCH FROM a.start_time)) as avg_appointment_duration
      FROM clients c
      LEFT JOIN appointments a ON c.id = a.client_id
      WHERE c.id = '${clientId}'
      GROUP BY c.id, c.name, c.initials, c.phone, c.visit_count, 
               c.preferred_rebooking_interval_weeks, c.portal_enabled
    `);

    return results.rows[0] || null;
  } catch (error) {
    logger.error('[QueryOpt] Client stats query failed:', error);
    throw new Error(`Client stats query failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Lazy loading utility for large datasets
 */
export class LazyLoader<T> {
  private loadedCount = 0;
  private pageSize: number;
  private loadFunction: (offset: number, limit: number) => Promise<T[]>;

  constructor(loadFunction: (offset: number, limit: number) => Promise<T[]>, pageSize: number = DEFAULT_PAGE_SIZE) {
    this.loadFunction = loadFunction;
    this.pageSize = Math.min(pageSize, MAX_PAGE_SIZE);
  }

  async loadNext(): Promise<T[]> {
    try {
      const data = await this.loadFunction(this.loadedCount, this.pageSize);
      this.loadedCount += data.length;
      return data;
    } catch (error) {
      logger.error('[QueryOpt] Lazy loader failed:', error);
      throw error;
    }
  }

  reset(): void {
    this.loadedCount = 0;
  }

  getLoadedCount(): number {
    return this.loadedCount;
  }
}

/**
 * Query performance monitoring
 */
export class QueryProfiler {
  private static queries: Array<{ query: string; duration: number; timestamp: Date }> = [];

  static async profile<T>(queryName: string, queryFn: () => Promise<T>): Promise<T> {
    const startTime = Date.now();
    
    try {
      const result = await queryFn();
      const duration = Date.now() - startTime;
      
      this.queries.push({
        query: queryName,
        duration,
        timestamp: new Date()
      });

      // Log slow queries
      if (duration > 1000) { // Log queries taking more than 1 second
        logger.warn(`[QueryOpt] Slow query detected: ${queryName} took ${duration}ms`);
      }

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(`[QueryOpt] Query failed: ${queryName} took ${duration}ms`, error);
      throw error;
    }
  }

  static getSlowQueries(threshold: number = 1000): Array<{ query: string; duration: number; timestamp: Date }> {
    return this.queries.filter(q => q.duration > threshold);
  }

  static getQueryStats(): { totalQueries: number; avgDuration: number; maxDuration: number; slowQueries: number } {
    if (this.queries.length === 0) {
      return { totalQueries: 0, avgDuration: 0, maxDuration: 0, slowQueries: 0 };
    }

    const totalDuration = this.queries.reduce((sum, q) => sum + q.duration, 0);
    const maxDuration = Math.max(...this.queries.map(q => q.duration));
    const slowQueries = this.queries.filter(q => q.duration > 1000).length;

    return {
      totalQueries: this.queries.length,
      avgDuration: Math.round(totalDuration / this.queries.length),
      maxDuration,
      slowQueries
    };
  }

  static clear(): void {
    this.queries = [];
  }
}

/**
 * Cache utility for expensive queries
 */
export class QueryCache {
  private static cache = new Map<string, { data: any; timestamp: number; ttl: number }>();
  private static defaultTTL = 5 * 60 * 1000; // 5 minutes

  static async getOrSet<T>(
    key: string, 
    queryFn: () => Promise<T>, 
    ttl: number = this.defaultTTL
  ): Promise<T> {
    const cached = this.cache.get(key);
    
    if (cached && Date.now() - cached.timestamp < cached.ttl) {
      return cached.data;
    }

    try {
      const data = await queryFn();
      this.cache.set(key, { data, timestamp: Date.now(), ttl });
      return data;
    } catch (error) {
      logger.error(`[QueryOpt] Cache query failed for key ${key}:`, error);
      throw error;
    }
  }

  static set(key: string, data: any, ttl: number = this.defaultTTL): void {
    this.cache.set(key, { data, timestamp: Date.now(), ttl });
  }

  static get<T>(key: string): T | null {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < cached.ttl) {
      return cached.data;
    }
    return null;
  }

  static clear(): void {
    this.cache.clear();
  }

  static clearPattern(pattern: RegExp): void {
    for (const key of this.cache.keys()) {
      if (pattern.test(key)) {
        this.cache.delete(key);
      }
    }
  }
}

// Export optimized query functions with profiling
export const optimizedQueries = {
  searchClients: (searchTerm: string, page?: number, pageSize?: number) =>
    QueryProfiler.profile('searchClients', () => searchClients(searchTerm, page, pageSize)),
  
  getCalendarAppointments: (startDate: Date, endDate: Date, isPersonal?: boolean | null, page?: number, pageSize?: number) =>
    QueryProfiler.profile('getCalendarAppointments', () => getCalendarAppointments(startDate, endDate, isPersonal, page, pageSize)),
  
  getClientHistory: (clientId: string, page?: number, pageSize?: number) =>
    QueryProfiler.profile('getClientHistory', () => getClientHistory(clientId, page, pageSize)),
  
  getTreatmentUsageStats: (startDate?: Date, endDate?: Date, category?: string) =>
    QueryProfiler.profile('getTreatmentUsageStats', () => getTreatmentUsageStats(startDate, endDate, category)),
  
  getClientStats: (clientId: string) =>
    QueryProfiler.profile('getClientStats', () => getClientStats(clientId))
};