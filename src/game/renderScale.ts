/**
 * Shared high-DPI render scale for crisp Retina mobile & desktop rendering.
 * Capped at 2x to deliver 4x physical pixel clarity on iOS/Android flagships
 * without exhausting mobile GPU fillrate.
 */
export const RENDER_DPR: number =
  typeof window !== 'undefined' ? Math.min(2, Math.max(1, window.devicePixelRatio || 1)) : 1;
