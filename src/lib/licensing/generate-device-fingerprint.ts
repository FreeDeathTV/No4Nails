/**
 * Simple browser-based fingerprinting.
 * In a real app, this would be more robust, but for a local PGlite 
 * setup, this identifies the browser instance.
 */
export function generateDeviceFingerprint(): string {
  if (typeof window === 'undefined') return 'server-side';
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl');
  return btoa(`${navigator.userAgent}-${gl?.getParameter(gl.RENDERER) || 'no-gpu'}`);
}