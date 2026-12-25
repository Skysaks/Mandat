/** Rappel d'agenda (.ics) : jours ouvrés, 9 h, heure de la personne. Aucun terme n'y figure : un agenda se partage. */
export function dansJoursOuvres(de: Date, n: number): Date {
  const d = new Date(de);
  for (let k = 0; k < n;) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) k++; }
  d.setHours(9, 0, 0, 0);
  return d;
}
const p2 = (n: number) => String(n).padStart(2, '0');
const locale = (d: Date) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}00`;
const texte = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
/** Une ligne fait 75 octets au plus : la suite commence par une espace. */
function plier(l: string): string {
  const r: string[] = []; let s = '', n = 0;
  for (const c of l) { const t = new TextEncoder().encode(c).length; if (n + t > 74) { r.push(s); s = ' '; n = 1; } s += c; n += t; }
  return [...r, s].join('\r\n');
}
export function rappel(titre: string, quand: Date, id: string, maintenant = new Date(), dire: (s: string) => string = (s) => s): string {
  const fin = new Date(quand.getTime() + 15 * 60_000);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Florian Iglesias//MANDAT//FR', 'BEGIN:VEVENT', `UID:${id}-${quand.getTime()}@mandat`,
    `DTSTAMP:${maintenant.toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${locale(quand)}`, `DTEND:${locale(fin)}`, `SUMMARY:${texte(dire(`Relancer : ${titre}`))}`,
    `DESCRIPTION:${texte(dire('Sans réponse d’ici là, la relance est prête dans le copilote.'))}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${texte(dire(`Relancer : ${titre}`))}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].map(plier).join('\r\n') + '\r\n';
}
