/**
 * Authority: CONTRIBUTING.docx (Section 5: No Console Policy)
 * Standardized logging utility for the TNR system.
 * Prevents direct console.log usage and provides structured output.
 */

type LogLevel = 'info' | 'warn' | 'error';

const log = (level: LogLevel, message: string, data?: any) => {
  const timestamp = new Date().toISOString();
  const prefix = `[TNR-${level.toUpperCase()}] [${timestamp}]`;

  // Using specific console methods to maintain browser-level filtering
  switch (level) {
    case 'info':
      console.info(prefix, message, data ?? '');
      break;
    case 'warn':
      console.warn(prefix, message, data ?? '');
      break;
    case 'error':
      console.error(prefix, message, data ?? '');
      break;
  }
};

/**
 * Named Export: logger
 * Zero Tolerance: No default exports allowed.
 */
export const logger = {
  info: (message: string, data?: any) => log('info', message, data),
  warn: (message: string, data?: any) => log('warn', message, data),
  error: (message: string, data?: any) => log('error', message, data),
};