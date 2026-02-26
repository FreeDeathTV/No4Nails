'use client';

import { format, parse, parseISO, isValid } from 'date-fns';

/**
 * Standard UI Time Format: "1:45 PM"
 * Authority: ADR-013 (AI-CONTRACT Compliance)
 */
const UI_TIME_FORMAT = 'h:mm a'; 

/**
 * HTML5 Input Format: "2026-02-01T13:45" 
 * Mandatory for <input type="datetime-local">
 */
const HTML_DATETIME_FORMAT = "yyyy-MM-dd'T'HH:mm";

/**
 * Standard Storage Time Format (24h): "13:45"
 * Mandatory for <input type="time">
 */
const HTML_TIME_FORMAT = 'HH:mm';

/**
 * Formats any Date or ISO string into the mandatory 12-hour UI format.
 * Primary export used across the system.
 * Returns: "1:45 PM"
 */
export function formatTime(date: Date | string): string {
  if (!date) return '';
  const dateObj = typeof date === 'string' ? parseISO(date) : date;
  return isValid(dateObj) ? format(dateObj, UI_TIME_FORMAT) : '';
}

/**
 * ALIAS: Formats any Date or ISO string into the mandatory 12-hour UI format.
 * Includes .toUpperCase() for brand consistency (e.g., "1:45 PM").
 */
export function formatTimeForUI(date: Date | string): string {
  if (!date) return '';
  const dateObj = typeof date === 'string' ? parseISO(date) : date;
  return isValid(dateObj) ? format(dateObj, UI_TIME_FORMAT).toUpperCase() : '';
}

/**
 * Formats a date for the "Client Card" or headers.
 * Example: "Monday, June 12th"
 */
export function formatLongDate(date: Date | string): string {
  if (!date) return '';
  const dateObj = typeof date === 'string' ? parseISO(date) : date;
  return isValid(dateObj) ? format(dateObj, 'EEEE, MMMM do') : '';
}

/**
 * ALIASES: Satisfies imports for AppointmentCard, BookingCard, and legacy components.
 */
export const formatDisplayTime = formatTimeForUI;
export const formatDisplayDate = formatLongDate;

/**
 * Formats for HTML5 inputs to fix the "does not conform" error.
 * Use for <input type="datetime-local">
 */
export function formatTimeForInput(date: Date | string): string {
  if (!date) return '';
  const dateObj = typeof date === 'string' ? parseISO(date) : date;
  return isValid(dateObj) ? format(dateObj, HTML_DATETIME_FORMAT) : '';
}

/**
 * Converts a 12-hour UI string back into a 24-hour format for DB operations.
 * Example: "02:30 PM" -> "14:30"
 */
export function convertUITimeToStorage(timeStr: string): string {
  if (!timeStr) return '';
  const parsed = parse(timeStr.toUpperCase(), UI_TIME_FORMAT, new Date());
  return isValid(parsed) ? format(parsed, HTML_TIME_FORMAT) : '';
}

/**
 * Formats a Date into a standard 12-hour time for calendar grid labels.
 * Returns: "11am", "2pm", etc.
 */
export function formatCalendarHour(hour: number): string {
  const date = new Date();
  date.setHours(hour, 0, 0, 0);
  return format(date, 'ha').toLowerCase();
}