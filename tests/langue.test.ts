// Le moteur de traduction, seul : trous, accords, nombres, guillemets. Identique dans les quatre dépôts.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

const racine = { lang: "fr" }, rien = () => undefined;
Object.assign(globalThis, {
  document: { documentElement: racine, querySelectorAll: () => [], createTreeWalker: () => ({ nextNode: () => null }) },
  MutationObserver: class { observe = rien; disconnect = rien; }, dispatchEvent: rien,
});
const ici = ["../src/ui/langue.ts", "../src/app/langue.ts"].find((f) => existsSync(new URL(f, import.meta.url)))!;
const L = await import(new URL(ici, import.meta.url).href) as { charger(d: Record<string, string>): void; parler(l: "fr" | "en"): void; traduire(s: string): string; traduireTableau(s: string): string; traduireNom(s: string): string; lireChamp(s: string): number; ecrireChamp(n: number): string };
L.charger({
  "{} cédés, dont {} sans rien en retour.": "{} conceded, of which {} with nothing in return.",
  "{} mois": "{1} {1|month|months}", "{} concession{} sur {} échangée{}.": "{1} of {3} {3|concession|concessions} traded.",
  "Prix annuel": "Annual price", "Durée": "Length", "Mensuel": "Monthly", "Enjeu": "Issue", "MARQUE": "",
  "Si {}, alors {}.": "If {}, then {}.", "{} d'au moins {}": "{} of at least {}", "Bonjour": "Hello", "Tour {}": "Turn {}", "échec": "failure",
});
L.parler("en");
const cas: [string, string][] = [
  ["12 480 € cédés, dont 9 600 € sans rien en retour.", "€12,480 conceded, of which €9,600 with nothing in return."],
  ["1 mois", "1 month"], ["24 mois", "24 months"], ["2 concessions sur 3 échangées.", "2 of 3 concessions traded."],
  ["prix annuel 82 000 €, durée 24 mois", "annual price €82,000, length 24 months"],
  ["Si durée d'au moins 24 mois, alors mensuel.", "If length of at least 24 months, then monthly."],
  ["« Prix annuel »", "“Annual price”"], ["36 mois → 12 mois", "36 months → 12 months"], ["12,5 %", "12.5%"], ["MARQUE", "MARQUE"], [" Bonjour ", " Hello "],
  ["Une phrase inconnue sur le prix.", "Une phrase inconnue sur le prix."],
];
for (const [fr, en] of cas) test(`${fr} → ${en}`, () => assert.equal(L.traduire(fr), en));
test("tableau, nom de fichier, champ de saisie", () => {
  assert.equal(L.traduireTableau('\uFEFFEnjeu;Durée\r\n"Prix annuel";12,5\r\n'), "\uFEFFIssue,Length\r\nAnnual price,12.5\r\n");
  assert.equal(L.traduireNom("orvane-confidentiel.nego.json"), "orvane-confidential.nego.json");
  assert.equal(L.lireChamp("12,000"), 12000); assert.equal(L.lireChamp("1.5"), 1.5); assert.equal(L.ecrireChamp(1.5), "1.5");
});
test("en français, rien ne change", () => {
  L.parler("fr");
  assert.equal(L.traduire("24 mois"), "24 mois"); assert.equal(L.lireChamp("1,5"), 1.5); assert.equal(L.ecrireChamp(1.5), "1,5");
});
