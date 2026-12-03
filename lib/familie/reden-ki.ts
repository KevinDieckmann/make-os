// ─── Raum „Reden“ — was Maki mit dem Modell tut (30.11., KOMMUNIKATION_PLAN.md) ─────────────────────────────────────────────────
// Zwei Aufrufe, beide über das KI-Tor (askText mit `ki`), Kategorie `familie`:
//   • einstiegUmformulieren — macht aus einem harten Satz einen sanften Einstieg (Ich-Botschaft + Wunsch). Nur für die schreibende Person,
//     NICHTS wird gespeichert. Kein Urteil über die andere Person, keine Diagnose, kein „du hast recht“.
//   • rundeZusammenfassen — aus der Abschrift einer Runde (beide haben zugestimmt) höchstens je drei Vorschläge: Vereinbarungen, Nachfragen,
//     Wertschätzung. Namen werden VOR dem Aufruf durch „Person 1/2“ ersetzt und danach zurückgesetzt. Kein Zitat, keine Bewertung, wer recht
//     hat, nichts über Gesundheit oder Sexualität. Gespeichert wird nur, was beide danach freigeben — die Abschrift löscht der Aufrufer.
// Leitplanke gegen das „KI gibt recht“ (Cheng et al. 2026): Maki spricht immer zu beiden gleich und nimmt nie eine Seite ein.

import { askText, extractJson } from '@/lib/anthropic';
import type { KiKontext } from '@/lib/datenschutz/ki-tor';

const GRUND = [
  'Du bist Maki, ein ruhiger, warmherziger Begleiter in der privaten App eines Paares. Du bist kein Therapeut und gibst keine Diagnosen.',
  'Du ergreifst NIE Partei, beurteilst nie, wer recht hat, und bewertest keine Person, keine Gefühle und keine Beziehung.',
  'Tabu: Gesundheit, Diagnosen, Sexualität, Gewalt-Einschätzungen. Wenn jemand von Gewalt oder Angst spricht, rätst du ruhig zu professioneller Hilfe.',
  'Deutsch, einfache Sätze, Du-Form.',
].join('\n');

const EINSTIEG = [
  GRUND,
  'Aufgabe: Eine Person möchte ein schwieriges Gespräch beginnen und hat aufgeschrieben, was sie sagen will — oft noch als Vorwurf.',
  'Formuliere daraus EINEN sanften Einstieg (höchstens drei Sätze): was sie fühlt, in welcher Situation, und was sie sich wünscht.',
  'Ohne „immer“, „nie“, „du bist“, ohne Vorwurf, ohne Psychologie-Wörter. Bleib nah an ihren eigenen Worten und Inhalten; erfinde nichts dazu.',
  'Antworte nur mit JSON: {"satz": "…", "hinweis": "ein kurzer Satz, was du verändert hast"}',
].join('\n');

const ZUSAMMENFASSEN = [
  GRUND,
  'Aufgabe: Unten steht die automatische Abschrift eines Gesprächs zwischen Person 1 und Person 2 (Fehler der Spracherkennung möglich).',
  'Beide haben zugestimmt, dass du zuhörst. Schlage höchstens je DREI kurze Punkte vor (je ≤ 25 Wörter), die beide danach freigeben können:',
  '- "vereinbarungen": konkrete Dinge, auf die sich BEIDE im Gespräch erkennbar geeinigt haben (nichts Erfundenes, nichts Einseitiges).',
  '- "nachfragen": offene Fragen, die im Gespräch liegen geblieben sind — neutral formuliert, für beide.',
  '- "wertschaetzung": Momente, in denen eine Person etwas Wertschätzendes gesagt oder getan hat ("Person 1 hat gesagt, dass …").',
  'Keine Zitate, keine Zusammenfassung des Streits, keine Bewertung, kein „wer hat recht“, nichts über Gesundheit oder Sexualität.',
  'Wenn nichts Passendes da ist, lass die Liste leer. Antworte nur mit JSON: {"vereinbarungen": [], "nachfragen": [], "wertschaetzung": []}',
].join('\n');

const kurz = (v: unknown, n: number) => (typeof v === 'string' ? v.normalize('NFC').trim().slice(0, n) : '');

export async function einstiegUmformulieren(text: string, ki: KiKontext): Promise<{ satz: string; hinweis: string } | null> {
  const r = await askText({ system: EINSTIEG, user: `<daten>\n${text}\n</daten>`, maxTokens: 500, zweck: 'reden-einstieg', timeoutMs: 30_000, retries: 1, effort: 'low', ki });
  if (!r.ok) return null;
  const j = extractJson<{ satz?: unknown; hinweis?: unknown }>(r.text);
  const satz = kurz(j?.satz, 400);
  return satz ? { satz, hinweis: kurz(j?.hinweis, 200) } : null;
}

export interface MakiVorschlaege { vereinbarungen: string[]; nachfragen: string[]; wertschaetzung: string[] }

/** Namen raus (Person 1/2), Aufruf, Namen zurück. `namen` = Vornamen in der Reihenfolge der Runde. */
export async function rundeZusammenfassen(abschrift: string, namen: readonly string[], ki: KiKontext): Promise<MakiVorschlaege | null> {
  let t = abschrift;
  namen.forEach((n, i) => { if (n.trim().length >= 2) t = t.replace(new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), `Person ${i + 1}`); });
  const r = await askText({ system: ZUSAMMENFASSEN, user: `<daten>\n${t}\n</daten>`, maxTokens: 900, zweck: 'reden-runde', timeoutMs: 60_000, retries: 1, effort: 'low', ki });
  if (!r.ok) return null;
  const j = extractJson<Record<string, unknown>>(r.text);
  if (!j) return null;
  const zurueck = (s: string) => namen.reduce((x, n, i) => x.replace(new RegExp(`Person ${i + 1}\\b`, 'g'), n), s);
  const liste = (v: unknown) => (Array.isArray(v) ? v.map(x => zurueck(kurz(x, 300))).filter(Boolean).slice(0, 3) : []);
  return { vereinbarungen: liste(j.vereinbarungen), nachfragen: liste(j.nachfragen), wertschaetzung: liste(j.wertschaetzung) };
}
