/// <reference path="../.astro/types.d.ts" />

/** Browser hints that are not in TypeScript's DOM library yet. All are optional at runtime. */
interface NetworkInformation { readonly saveData?: boolean; readonly effectiveType?: string }
interface Navigator {
  readonly connection?: NetworkInformation;
  readonly deviceMemory?: number;
}

/** Test hooks for real-device checks. They exist only when the address contains `?perf`. */
interface Window {
  __houstonStage?: { select(index: number, direction?: number): void; replay(): void; state(): Record<string, unknown> };
  __houstonLight?: { stats(): Record<string, unknown>; setTier(tier: string): void };
}
