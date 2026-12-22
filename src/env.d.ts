/// <reference path="../.astro/types.d.ts" />

/** Browser hints that are not in TypeScript's DOM library yet. All are optional at runtime. */
interface NetworkInformation { readonly saveData?: boolean; readonly effectiveType?: string }
interface Navigator {
  readonly connection?: NetworkInformation;
}
