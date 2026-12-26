/**
 * Performance Monitoring and Error Tracking
 * Authority: ADR-025 (Project Salvage Architecture)
 * 
 * This module provides comprehensive performance monitoring, error tracking,
 * and system health monitoring for the booking system.
 */

import { logger } from '@/lib/logger';

// Performance metrics interface
export interface PerformanceMetrics {
  timestamp: number;
  operation: string;
  duration: number;
  memoryUsage?: NodeJS.MemoryUsage;
  success: boolean;
  error?: string;
}

// System health interface
export interface SystemHealth {
  timestamp: number;
  databaseStatus: 'healthy' | 'degraded' | 'unhealthy';
  syncStatus: 'idle' | 'uploading' | 'downloading' | 'conflict' | 'error';
  memoryUsage: NodeJS.MemoryUsage;
  activeConnections: number;
  lastSyncTime?: number;
  errorCount: number;
  slowQueryCount: number;
}

// Error tracking interface
export interface ErrorReport {
  id: string;
  timestamp: number;
  error: string;
  stack?: string;
  context: string;
  userId?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  resolved: boolean;
}

/**
 * Performance Monitor Singleton
 */
export class PerformanceMonitor {
  private static instance: PerformanceMonitor;
  private metrics: PerformanceMetrics[] = [];
  private errors: ErrorReport[] = [];
  private health: SystemHealth[] = [];
  private maxMetrics = 1000;
  private maxErrors = 500;
  private maxHealth = 100;

  private constructor() {}

  static getInstance(): PerformanceMonitor {
    if (!PerformanceMonitor.instance) {
      PerformanceMonitor.instance = new PerformanceMonitor();
    }
    return PerformanceMonitor.instance;
  }

  /**
   * Record a performance metric
   */
  recordMetric(operation: string, duration: number, success: boolean = true, error?: string): void {
    const metric: PerformanceMetrics = {
      timestamp: Date.now(),
      operation,
      duration,
      memoryUsage: this.getMemoryUsage(),
      success,
      error
    };

    this.metrics.push(metric);

    // Keep only recent metrics
    if (this.metrics.length > this.maxMetrics) {
      this.metrics = this.metrics.slice(-this.maxMetrics);
    }

    // Log slow operations
    if (duration > 1000) {
      logger.warn(`[PerfMon] Slow operation: ${operation} took ${duration}ms`);
    }

    // Log failed operations
    if (!success) {
      logger.error(`[PerfMon] Failed operation: ${operation} - ${error || 'Unknown error'}`);
    }
  }

  /**
   * Record an error
   */
  recordError(error: Error, context: string, severity: 'low' | 'medium' | 'high' | 'critical' = 'medium', userId?: string): string {
    const errorReport: ErrorReport = {
      id: this.generateId(),
      timestamp: Date.now(),
      error: error.message,
      stack: error.stack,
      context,
      userId,
      severity,
      resolved: false
    };

    this.errors.push(errorReport);

    // Keep only recent errors
    if (this.errors.length > this.maxErrors) {
      this.errors = this.errors.slice(-this.maxErrors);
    }

    // Log error based on severity
    switch (severity) {
      case 'critical':
        logger.error(`[PerfMon] CRITICAL ERROR in ${context}: ${error.message}`, error);
        break;
      case 'high':
        logger.error(`[PerfMon] HIGH ERROR in ${context}: ${error.message}`, error);
        break;
      case 'medium':
        logger.warn(`[PerfMon] MEDIUM ERROR in ${context}: ${error.message}`, error);
        break;
      case 'low':
        logger.info(`[PerfMon] LOW ERROR in ${context}: ${error.message}`);
        break;
    }

    return errorReport.id;
  }

  /**
   * Update system health
   */
  updateHealth(health: Partial<SystemHealth>): void {
    const currentHealth: SystemHealth = {
      timestamp: Date.now(),
      databaseStatus: 'healthy',
      syncStatus: 'idle',
      memoryUsage: this.getMemoryUsage(),
      activeConnections: 0,
      errorCount: this.errors.filter(e => !e.resolved).length,
      slowQueryCount: this.metrics.filter(m => m.duration > 1000).length,
      ...health
    };

    this.health.push(currentHealth);

    // Keep only recent health records
    if (this.health.length > this.maxHealth) {
      this.health = this.health.slice(-this.maxHealth);
    }

    // Log health warnings
    if (currentHealth.databaseStatus === 'unhealthy') {
      logger.error('[PerfMon] Database status: UNHEALTHY');
    } else if (currentHealth.databaseStatus === 'degraded') {
      logger.warn('[PerfMon] Database status: DEGRADED');
    }

    if (currentHealth.syncStatus === 'error') {
      logger.error('[PerfMon] Sync status: ERROR');
    }
  }

  /**
   * Get performance statistics
   */
  getPerformanceStats(): {
    totalOperations: number;
    avgDuration: number;
    successRate: number;
    slowOperations: number;
    topSlowOperations: Array<{ operation: string; avgDuration: number }>;
  } {
    const totalOperations = this.metrics.length;
    if (totalOperations === 0) {
      return {
        totalOperations: 0,
        avgDuration: 0,
        successRate: 100,
        slowOperations: 0,
        topSlowOperations: []
      };
    }

    const successfulOperations = this.metrics.filter(m => m.success);
    const avgDuration = successfulOperations.reduce((sum, m) => sum + m.duration, 0) / successfulOperations.length;
    const successRate = (successfulOperations.length / totalOperations) * 100;
    const slowOperations = this.metrics.filter(m => m.duration > 1000).length;

    // Get top slow operations
    const operationStats = new Map<string, { totalDuration: number; count: number }>();
    this.metrics.forEach(m => {
      if (!operationStats.has(m.operation)) {
        operationStats.set(m.operation, { totalDuration: 0, count: 0 });
      }
      const stats = operationStats.get(m.operation)!;
      stats.totalDuration += m.duration;
      stats.count++;
    });

    const topSlowOperations = Array.from(operationStats.entries())
      .map(([operation, stats]) => ({
        operation,
        avgDuration: Math.round(stats.totalDuration / stats.count)
      }))
      .sort((a, b) => b.avgDuration - a.avgDuration)
      .slice(0, 10);

    return {
      totalOperations,
      avgDuration: Math.round(avgDuration),
      successRate: Math.round(successRate * 100) / 100,
      slowOperations,
      topSlowOperations
    };
  }

  /**
   * Get error statistics
   */
  getErrorStats(): {
    totalErrors: number;
    unresolvedErrors: number;
    errorRate: number;
    topErrorContexts: Array<{ context: string; count: number }>;
    criticalErrors: number;
  } {
    const totalErrors = this.errors.length;
    const unresolvedErrors = this.errors.filter(e => !e.resolved).length;
    const errorRate = totalErrors > 0 ? (unresolvedErrors / totalErrors) * 100 : 0;

    // Get top error contexts
    const contextStats = new Map<string, number>();
    this.errors.forEach(e => {
      const count = contextStats.get(e.context) || 0;
      contextStats.set(e.context, count + 1);
    });

    const topErrorContexts = Array.from(contextStats.entries())
      .map(([context, count]) => ({ context, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const criticalErrors = this.errors.filter(e => e.severity === 'critical').length;

    return {
      totalErrors,
      unresolvedErrors,
      errorRate: Math.round(errorRate * 100) / 100,
      topErrorContexts,
      criticalErrors
    };
  }

  /**
   * Get current system health
   */
  getCurrentHealth(): SystemHealth | null {
    return this.health.length > 0 ? this.health[this.health.length - 1] : null;
  }

  /**
   * Get memory usage
   */
  private getMemoryUsage(): NodeJS.MemoryUsage {
    if (typeof process !== 'undefined' && process.memoryUsage) {
      return process.memoryUsage();
    }
    // Fallback for browser environment
    return {
      rss: 0,
      heapTotal: 0,
      heapUsed: 0,
      external: 0,
      arrayBuffers: 0
    };
  }

  /**
   * Generate unique ID
   */
  private generateId(): string {
    return Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
  }

  /**
   * Resolve an error
   */
  resolveError(errorId: string): boolean {
    const error = this.errors.find(e => e.id === errorId);
    if (error) {
      error.resolved = true;
      logger.info(`[PerfMon] Error resolved: ${errorId}`);
      return true;
    }
    return false;
  }

  /**
   * Clear old metrics
   */
  clearOldMetrics(olderThanHours: number = 24): void {
    const cutoff = Date.now() - (olderThanHours * 60 * 60 * 1000);
    this.metrics = this.metrics.filter(m => m.timestamp > cutoff);
    this.errors = this.errors.filter(e => e.timestamp > cutoff);
    this.health = this.health.filter(h => h.timestamp > cutoff);
  }

  /**
   * Export metrics for analysis
   */
  exportMetrics(): { metrics: PerformanceMetrics[]; errors: ErrorReport[]; health: SystemHealth[] } {
    return {
      metrics: [...this.metrics],
      errors: [...this.errors],
      health: [...this.health]
    };
  }

  /**
   * Reset all data
   */
  reset(): void {
    this.metrics = [];
    this.errors = [];
    this.health = [];
    logger.info('[PerfMon] Performance monitor reset');
  }
}

/**
 * Performance monitoring decorator
 */
export function monitorPerformance(operationName?: string) {
  return function(target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;
    const opName = operationName || `${target.constructor.name}.${propertyKey}`;

    descriptor.value = async function(...args: any[]) {
      const monitor = PerformanceMonitor.getInstance();
      const startTime = Date.now();

      try {
        const result = await originalMethod.apply(this, args);
        const duration = Date.now() - startTime;
        monitor.recordMetric(opName, duration, true);
        return result;
      } catch (error) {
        const duration = Date.now() - startTime;
        monitor.recordMetric(opName, duration, false, error instanceof Error ? error.message : 'Unknown error');
        throw error;
      }
    };

    return descriptor;
  };
}

/**
 * Error tracking decorator
 */
export function trackErrors(context: string, severity: 'low' | 'medium' | 'high' | 'critical' = 'medium') {
  return function(target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = async function(...args: any[]) {
      const monitor = PerformanceMonitor.getInstance();

      try {
        return await originalMethod.apply(this, args);
      } catch (error) {
        if (error instanceof Error) {
          monitor.recordError(error, context, severity);
        }
        throw error;
      }
    };

    return descriptor;
  };
}

/**
 * Memory usage monitor
 */
export class MemoryMonitor {
  private static instance: MemoryMonitor;
  private memoryWarnings: number[] = [];
  private maxWarnings = 100;

  private constructor() {}

  static getInstance(): MemoryMonitor {
    if (!MemoryMonitor.instance) {
      MemoryMonitor.instance = new MemoryMonitor();
    }
    return MemoryMonitor.instance;
  }

  /**
   * Check memory usage and warn if high
   */
  checkMemoryUsage(): void {
    const usage = this.getMemoryUsage();
    const heapUsedMB = usage.heapUsed / 1024 / 1024;
    const heapTotalMB = usage.heapTotal / 1024 / 1024;

    // Warn if heap usage is high
    if (heapUsedMB > 500) { // 500MB threshold
      const warning = {
        timestamp: Date.now(),
        heapUsed: heapUsedMB,
        heapTotal: heapTotalMB,
        warning: `High memory usage detected: ${Math.round(heapUsedMB)}MB`
      };

      this.memoryWarnings.push(warning.timestamp);
      logger.warn(`[MemMon] ${warning.warning}`);

      // Keep only recent warnings
      if (this.memoryWarnings.length > this.maxWarnings) {
        this.memoryWarnings = this.memoryWarnings.slice(-this.maxWarnings);
      }
    }
  }

  /**
   * Get memory usage statistics
   */
  getMemoryStats(): {
    currentUsage: NodeJS.MemoryUsage;
    warningsCount: number;
    avgHeapUsage: number;
    maxHeapUsage: number;
  } {
    const usage = this.getMemoryUsage();
    const heapUsedMB = usage.heapUsed / 1024 / 1024;

    return {
      currentUsage: usage,
      warningsCount: this.memoryWarnings.length,
      avgHeapUsage: heapUsedMB,
      maxHeapUsage: Math.max(...this.memoryWarnings.map(w => w), 0)
    };
  }

  private getMemoryUsage(): NodeJS.MemoryUsage {
    if (typeof process !== 'undefined' && process.memoryUsage) {
      return process.memoryUsage();
    }
    return {
      rss: 0,
      heapTotal: 0,
      heapUsed: 0,
      external: 0,
      arrayBuffers: 0
    };
  }
}

/**
 * Database performance monitor
 */
export class DatabaseMonitor {
  private static instance: DatabaseMonitor;
  private queryTimes: number[] = [];
  private maxQueryTimes = 1000;

  private constructor() {}

  static getInstance(): DatabaseMonitor {
    if (!DatabaseMonitor.instance) {
      DatabaseMonitor.instance = new DatabaseMonitor();
    }
    return DatabaseMonitor.instance;
  }

  /**
   * Record query execution time
   */
  recordQueryTime(duration: number): void {
    this.queryTimes.push(duration);

    // Keep only recent query times
    if (this.queryTimes.length > this.maxQueryTimes) {
      this.queryTimes = this.queryTimes.slice(-this.maxQueryTimes);
    }

    // Warn about slow queries
    if (duration > 5000) { // 5 seconds
      logger.warn(`[DBMon] Very slow query detected: ${duration}ms`);
    } else if (duration > 1000) { // 1 second
      logger.warn(`[DBMon] Slow query detected: ${duration}ms`);
    }
  }

  /**
   * Get database performance statistics
   */
  getQueryStats(): {
    totalQueries: number;
    avgQueryTime: number;
    maxQueryTime: number;
    slowQueries: number;
    verySlowQueries: number;
  } {
    const totalQueries = this.queryTimes.length;
    if (totalQueries === 0) {
      return {
        totalQueries: 0,
        avgQueryTime: 0,
        maxQueryTime: 0,
        slowQueries: 0,
        verySlowQueries: 0
      };
    }

    const avgQueryTime = this.queryTimes.reduce((sum, time) => sum + time, 0) / totalQueries;
    const maxQueryTime = Math.max(...this.queryTimes);
    const slowQueries = this.queryTimes.filter(time => time > 1000).length;
    const verySlowQueries = this.queryTimes.filter(time => time > 5000).length;

    return {
      totalQueries,
      avgQueryTime: Math.round(avgQueryTime),
      maxQueryTime,
      slowQueries,
      verySlowQueries
    };
  }

  /**
   * Clear query history
   */
  clear(): void {
    this.queryTimes = [];
  }
}

// Export singleton instances
export const performanceMonitor = PerformanceMonitor.getInstance();
export const memoryMonitor = MemoryMonitor.getInstance();
export const databaseMonitor = DatabaseMonitor.getInstance();
