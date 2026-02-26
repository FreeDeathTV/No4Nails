import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * TAILWIND CLASS MERGER
 * Ensures proper merging of Tailwind classes without conflicts.
 * Follows purpose-utils.ts naming pattern.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}