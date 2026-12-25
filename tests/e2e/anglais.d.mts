import type { Page } from '@playwright/test';
export function controlerAnglais(etats: Record<string, { url: string; faire?: (page: Page) => Promise<unknown>; sansAnglais?: boolean; saisi?: string[]; sansRetour?: boolean }>): void;
export const FRANCAIS: RegExp;
