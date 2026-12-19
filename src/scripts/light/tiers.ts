/**
 * Quality tiers for the name made of light, and the cheap hints used to pick a starting tier.
 * The frame-time governor (governor.ts) moves between tiers once real frames are measured.
 */
export const TIER_ORDER = ['static', 'low', 'medium', 'high', 'ultra'] as const;
export type TierName = (typeof TIER_ORDER)[number];
export type LiveTierName = Exclude<TierName, 'static'>;

export interface Tier {
  /** Points of light. Fewer points means a coarser grid of larger dots, not thinner letters. */
  particles: number;
  /** Upper limit for the canvas pixel ratio. */
  maxDpr: number;
  /** Upper limit for the canvas's total pixels; lowers the pixel ratio further on large screens. */
  maxPixels: number;
  /** The soft glow around the letters and their spill on the floor (the most fill-heavy passes). */
  bloom: boolean;
  /** The letters mirrored in the floor. */
  reflection: boolean;
  /** Share of the ambient dust that is shown, 0 to 1. */
  dust: number;
  /** Radius of the pointer's push, in design units. 0 turns pointer interaction off. */
  pointerRadius: number;
  /** Frames per second for the idle shimmer. 0 draws nothing between sweeps. */
  idleFps: number;
}

/** `static` has no entry: it means no WebGL at all, and the server-rendered text title stays. */
export const TIERS: Record<LiveTierName, Tier> = {
  ultra:  { particles: 14000, maxDpr: 2,    maxPixels: 9.0e6, bloom: true,  reflection: true,  dust: 1,   pointerRadius: 124, idleFps: 24 },
  high:   { particles: 10000, maxDpr: 2,    maxPixels: 5.0e6, bloom: true,  reflection: true,  dust: 1,   pointerRadius: 124, idleFps: 20 },
  medium: { particles: 6500,  maxDpr: 1.5,  maxPixels: 2.6e6, bloom: false, reflection: true,  dust: 0.5, pointerRadius: 104, idleFps: 12 },
  low:    { particles: 3600,  maxDpr: 1.5,  maxPixels: 1.2e6, bloom: false, reflection: false, dust: 0,   pointerRadius: 84,  idleFps: 0 },
};

export const isTierName = (value: unknown): value is TierName => TIER_ORDER.includes(value as TierName);
export const tierRank = (tier: TierName): number => TIER_ORDER.indexOf(tier);
export const lowerTier = (tier: TierName): TierName => TIER_ORDER[Math.max(0, tierRank(tier) - 1)];
export const higherTier = (tier: TierName): TierName => TIER_ORDER[Math.min(TIER_ORDER.length - 1, tierRank(tier) + 1)];
const minTier = (a: TierName, b: TierName): TierName => (tierRank(a) <= tierRank(b) ? a : b);

/** `?tier=low` (or ultra, high, medium, static) forces a tier and switches the governor off. */
export function forcedTier(): TierName | null {
  const value = new URLSearchParams(location.search).get('tier');
  return isTierName(value) ? value : null;
}

export function webglAvailable(): boolean {
  try {
    const probe = document.createElement('canvas');
    return !!probe.getContext('webgl');
  } catch {
    return false;
  }
}

/**
 * A starting tier from what the browser will say up front. Deliberately conservative: it is
 * cheaper to step up after a few smooth seconds than to open with dropped frames. No device
 * names are sniffed; only capabilities and preferences are read.
 */
export function initialTier(softwareRendering: boolean): TierName {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'static';
  let tier: TierName = 'high';
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory ?? 8;            // GB, where reported (capped at 8 by browsers)
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixels = window.innerWidth * window.innerHeight * dpr * dpr;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;

  if (cores >= 8 && memory >= 8 && !coarse && pixels <= 9e6) tier = 'ultra';
  if (cores <= 4 || memory <= 4) tier = minTier(tier, 'medium');
  if (cores <= 2 || memory <= 2) tier = minTier(tier, 'low');
  if (coarse || small) tier = minTier(tier, 'medium');     // phones and tablets start lower
  if (coarse && small) tier = minTier(tier, 'low');
  if (navigator.connection?.saveData) tier = minTier(tier, 'low');
  if (softwareRendering) tier = minTier(tier, 'low');      // WebGL without a GPU behind it
  return tier;
}

/* ---------- remembering what the governor settled on, for the rest of the session ---------- */
const STORAGE_KEY = 'houston:light-tier';
export type RememberedTier = { tier: TierName; ceiling: TierName };

export function recallTier(): RememberedTier | null {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    if (stored && typeof stored === 'object' && 'tier' in stored && 'ceiling' in stored && isTierName(stored.tier) && isTierName(stored.ceiling)) {
      return { tier: stored.tier, ceiling: stored.ceiling };
    }
  } catch { /* storage can be blocked; measuring again is fine */ }
  return null;
}
export function rememberTier(value: RememberedTier): void {
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch { /* see above */ }
}
