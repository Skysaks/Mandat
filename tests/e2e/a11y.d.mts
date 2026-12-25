import type { Page } from "@playwright/test";
export function controlerPages(etats: Record<string, { url: string; faire?: (page: Page) => Promise<unknown>; sansAnglais?: boolean; saisi?: string[]; sansRetour?: boolean }>): void;
export function parcourirAuClavier(page: Page, max?: number): Promise<{ nom: string; visible: boolean; repere: boolean }[]>;
