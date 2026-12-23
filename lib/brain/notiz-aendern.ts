// ─── Brain: eine bestehende Notiz ändern — die reine Rechnung (23.12.) ───────────────────────────────────────────────────────────────
// Inhaber 23.12.: „… Manni wirklich darauf zugreifen lassen, er dann auch Sachen ändern kann, wenn etwas wichtig ist.“
// Diese Datei rechnet NUR (kein Dateizugriff, kein Modell): aus dem Inhalt EINER Notiz und einem Wunsch wird der neue Inhalt — oder ein Grund,
// warum nicht. Gelesen, geprüft und geschrieben wird in lib/manni/vault.ts (`aenderungVorbereiten`, `aenderungAnwenden`), die Karte legt
// lib/manni/notiz-aendern-werkzeug.ts. Regeln:
//   • Geändert wird NUR der Rumpf — der Kopf (YAML zwischen `---`) bleibt Byte für Byte, damit `scope`/`owner` nie über eine Änderung kippen.
//   • `abschnitt`: der Text unter GENAU EINER Überschrift (bis zur nächsten Überschrift gleicher oder höherer Ebene) wird ersetzt; die Überschrift bleibt.
//   • `stelle`: eine wörtliche Textstelle, die GENAU EINMAL im Rumpf vorkommt, wird ersetzt — sonst Rückfrage (nie die erste nehmen).
//   • `verknuepfen`: ein Wikilink `[[Ziel]]` kommt als Listenpunkt in den Abschnitt „Verknüpft“ (fehlt er, entsteht er am Ende).
//   • Nie löschen: ein leerer neuer Text wird abgelehnt; Überschriften gleicher oder höherer Ebene im neuen Text eines Abschnitts auch (sie
//     würden den Abschnitt still zerteilen). Nie still kürzen: Grenzen → Ablehnung mit Satz.
// Wächter: tests/manni-brain-wege.test.ts.

import { createHash } from 'node:crypto';

export const AENDERN_GRENZEN = { neu: 8000, stelle: 2000, abschnitt: 200, ziel: 200, zeigen: 600, umfeld: 80 } as const;

export type AenderungWunsch =
  | { art: 'abschnitt'; abschnitt: string; neu: string }
  | { art: 'stelle'; stelle: string; neu: string }
  | { art: 'verknuepfen'; ziel: string };

export type AenderungGrund = 'eingabe' | 'kopf' | 'nicht_gefunden' | 'mehrdeutig' | 'unveraendert' | 'schon_da';

export type AenderungPlan =
  | { ok: true; text: string; vorher: string; nachher: string }
  | { ok: false; grund: AenderungGrund; satz: string };

/** Fingerabdruck des ganzen Datei-Inhalts — der Stand, an dem eine Karte hängt (geändert seit dem Vorschlag → veraltet). */
export const notizStand = (inhalt: string): string => createHash('sha256').update(inhalt, 'utf8').digest('hex');

/** Kopf (inkl. der beiden `---`-Zeilen und des Zeilenendes) und Rumpf trennen. Ein Kopf, der nicht schließt → null (nie raten). */
export function kopfTrennen(inhalt: string): { kopf: string; rumpf: string } | null {
  if (!/^---[ \t]*\r?\n/.test(inhalt)) return { kopf: '', rumpf: inhalt };
  const m = inhalt.match(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!m) return null;
  return { kopf: m[0], rumpf: inhalt.slice(m[0].length) };
}

const nfc = (s: string) => s.normalize('NFC');
/** Überschrift vergleichbar machen: NFC, ohne führende `#`, ohne Wikilink-Klammern, Leerraum zusammen, klein. */
export const ueberschriftSchluessel = (s: string) => nfc(s).replace(/^\s*#+\s*/, '').replace(/\[\[|\]\]/g, '').replace(/\s+#+\s*$/, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('de-DE');

interface Kopfzeile { zeile: number; ebene: number; schluessel: string }

/** Überschriften des Rumpfs (Zeilennummer, Ebene) — ohne Zeilen in Code-Blöcken. Rein. */
export function ueberschriften(zeilen: readonly string[]): Kopfzeile[] {
  const aus: Kopfzeile[] = [];
  let zaun: string | null = null;
  zeilen.forEach((z, i) => {
    const f = z.match(/^\s{0,3}(```+|~~~+)/);
    if (f) { if (zaun === null) zaun = f[1][0]; else if (f[1][0] === zaun) zaun = null; return; }
    if (zaun !== null) return;
    const m = z.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*$/);
    if (m) aus.push({ zeile: i, ebene: m[1].length, schluessel: ueberschriftSchluessel(m[2]) });
  });
  return aus;
}

/** Wie oft kommt `nadel` im Text vor (nicht überlappend)? Rein. */
export function vorkommen(text: string, nadel: string): number {
  if (!nadel) return 0;
  let n = 0;
  for (let i = text.indexOf(nadel); i >= 0; i = text.indexOf(nadel, i + nadel.length)) n++;
  return n;
}

/** Für die Karte: höchstens `max` Zeichen, sichtbar gekürzt. Nur Anzeige — gespeichert wird nie gekürzt. */
export const zeigen = (t: string, max: number = AENDERN_GRENZEN.zeigen) => {
  const s = t.trim();
  return s.length <= max ? s : `${s.slice(0, max)} … [+${s.length - max} Zeichen]`;
};

/** Wikilink-Ziel säubern: ohne Klammern, ohne `|Anzeige`/`#Abschnitt`; nie `[`, `]`, `|`, `#` oder Zeilenumbruch. Leer = ungültig. */
export function zielSaeubern(roh: string): string {
  const s = nfc(String(roh ?? '')).replace(/^\s*\[\[/, '').replace(/\]\]\s*$/, '').split('|')[0].split('#')[0].replace(/\.md$/i, '').trim();
  if (!s || s.length > AENDERN_GRENZEN.ziel || /[[\]|#\r\n]/.test(s)) return '';
  return s;
}

const VERKNUEPFT = ['verknüpft', 'verknuepft'];

/**
 * Den Wunsch auf den Inhalt anwenden. Rein. `inhalt` = die ganze Datei (mit Kopf); das Ergebnis `text` ebenso. `vorher`/`nachher` sind die
 * Ausschnitte für die Karte (gekürzt nur zur Anzeige).
 */
export function aenderungPlanen(inhalt: string, w: AenderungWunsch): AenderungPlan {
  const teile = kopfTrennen(inhalt);
  if (!teile) return { ok: false, grund: 'kopf', satz: 'Der Kopf der Notiz (YAML zwischen ---) schließt nicht — so wird nichts geändert. Bitte in Obsidian prüfen.' };
  const { kopf, rumpf } = teile;
  const nl = rumpf.includes('\r\n') ? '\r\n' : '\n';

  if (w.art === 'stelle') {
    const stelle = w.stelle;
    const neu = w.neu.trim();
    if (!stelle.trim()) return { ok: false, grund: 'eingabe', satz: 'Welche Textstelle? Nenne sie wörtlich (stelle).' };
    if (stelle.length > AENDERN_GRENZEN.stelle) return { ok: false, grund: 'eingabe', satz: `Die Textstelle ist länger als ${AENDERN_GRENZEN.stelle} Zeichen — nimm einen Abschnitt (abschnitt) statt der Stelle.` };
    if (!neu) return { ok: false, grund: 'eingabe', satz: 'Der neue Text ist leer — gelöscht wird im Brain nichts.' };
    if (neu.length > AENDERN_GRENZEN.neu) return { ok: false, grund: 'eingabe', satz: `Der neue Text ist länger als ${AENDERN_GRENZEN.neu} Zeichen — nichts gekürzt, nichts vorbereitet.` };
    const n = vorkommen(rumpf, stelle);
    if (n === 0) return { ok: false, grund: 'nicht_gefunden', satz: 'Die Textstelle steht so nicht in der Notiz (wörtlich, mit Satzzeichen). Lies die Notiz und nenne die Stelle genau.' };
    if (n > 1) return { ok: false, grund: 'mehrdeutig', satz: `Die Textstelle kommt ${n}-mal vor — nenne mehr Text drumherum, damit sie genau einmal passt.` };
    const i = rumpf.indexOf(stelle);
    const ersatz = stelle === stelle.trim() ? neu : w.neu;
    if (ersatz === stelle) return { ok: false, grund: 'unveraendert', satz: 'Der neue Text ist derselbe wie der alte — nichts zu ändern.' };
    const davor = rumpf.slice(Math.max(0, i - AENDERN_GRENZEN.umfeld), i);
    const danach = rumpf.slice(i + stelle.length, i + stelle.length + AENDERN_GRENZEN.umfeld);
    const neuRumpf = rumpf.slice(0, i) + ersatz + rumpf.slice(i + stelle.length);
    return { ok: true, text: kopf + neuRumpf, vorher: zeigen(`${davor ? '…' : ''}${davor}${stelle}${danach}${danach ? '…' : ''}`), nachher: zeigen(`${davor ? '…' : ''}${davor}${ersatz}${danach}${danach ? '…' : ''}`) };
  }

  const zeilen = rumpf.split(/\r?\n/);
  const kopfzeilen = ueberschriften(zeilen);
  /** Ende eines Abschnitts: Zeile der nächsten Überschrift gleicher oder höherer Ebene (sonst Ende). */
  const ende = (k: Kopfzeile) => kopfzeilen.find(x => x.zeile > k.zeile && x.ebene <= k.ebene)?.zeile ?? zeilen.length;

  if (w.art === 'abschnitt') {
    const schluessel = ueberschriftSchluessel(w.abschnitt);
    const neu = w.neu.trim();
    if (!schluessel) return { ok: false, grund: 'eingabe', satz: 'Welcher Abschnitt? Nenne die Überschrift (abschnitt).' };
    if (w.abschnitt.length > AENDERN_GRENZEN.abschnitt) return { ok: false, grund: 'eingabe', satz: `Die Überschrift ist länger als ${AENDERN_GRENZEN.abschnitt} Zeichen.` };
    if (!neu) return { ok: false, grund: 'eingabe', satz: 'Der neue Text ist leer — gelöscht wird im Brain nichts.' };
    if (neu.length > AENDERN_GRENZEN.neu) return { ok: false, grund: 'eingabe', satz: `Der neue Text ist länger als ${AENDERN_GRENZEN.neu} Zeichen — nichts gekürzt, nichts vorbereitet.` };
    const treffer = kopfzeilen.filter(k => k.schluessel === schluessel);
    if (!treffer.length) return { ok: false, grund: 'nicht_gefunden', satz: `Eine Überschrift „${zeigen(w.abschnitt, 80)}“ gibt es in der Notiz nicht. Lies die Notiz und nenne die Überschrift genau.` };
    if (treffer.length > 1) return { ok: false, grund: 'mehrdeutig', satz: `Die Überschrift kommt ${treffer.length}-mal vor — nenne stattdessen eine genaue Textstelle (stelle).` };
    const k = treffer[0];
    const neuZeilen = neu.split(/\r?\n/);
    if (ueberschriften(neuZeilen).some(x => x.ebene <= k.ebene)) return { ok: false, grund: 'eingabe', satz: 'Der neue Text enthält eine Überschrift derselben oder einer höheren Ebene — das würde den Abschnitt zerteilen. Nimm tiefere Überschriften oder ändere zwei Abschnitte einzeln.' };
    const e = ende(k);
    const alt = zeilen.slice(k.zeile + 1, e).join(nl).trim();
    if (alt === neu) return { ok: false, grund: 'unveraendert', satz: 'Der Abschnitt steht schon so da — nichts zu ändern.' };
    const neuRumpf = [...zeilen.slice(0, k.zeile + 1), '', ...neuZeilen, ...(e < zeilen.length ? ['', ...zeilen.slice(e)] : [''])].join(nl);
    return { ok: true, text: kopf + neuRumpf, vorher: zeigen(alt || '(leer)'), nachher: zeigen(neu) };
  }

  // verknuepfen
  const ziel = zielSaeubern(w.ziel);
  if (!ziel) return { ok: false, grund: 'eingabe', satz: 'Das Ziel der Verknüpfung ist leer oder enthält [, ], |, # bzw. einen Zeilenumbruch.' };
  const klein = ziel.toLocaleLowerCase('de-DE');
  const da = [...rumpf.matchAll(/\[\[([^\]|#\r\n]+)(?:[#|][^\]\r\n]*)?\]\]/g)].some(m => nfc(m[1]).trim().replace(/\.md$/i, '').toLocaleLowerCase('de-DE') === klein);
  if (da) return { ok: false, grund: 'schon_da', satz: `Die Notiz verlinkt „${ziel}“ schon — nichts zu ändern.` };
  const zeile = `- [[${ziel}]]`;
  const verk = kopfzeilen.filter(k => VERKNUEPFT.includes(k.schluessel));
  if (verk.length > 1) return { ok: false, grund: 'mehrdeutig', satz: 'Die Notiz hat mehr als einen Abschnitt „Verknüpft“ — bitte erst in Obsidian zusammenführen.' };
  if (verk.length === 1) {
    const k = verk[0];
    const e = ende(k);
    let letzte = e - 1;
    while (letzte > k.zeile && !zeilen[letzte].trim()) letzte--;
    const neuZeilen = [...zeilen.slice(0, letzte + 1), ...(letzte === k.zeile ? [''] : []), zeile, ...zeilen.slice(letzte + 1)];
    const alt = zeilen.slice(k.zeile + 1, e).join(nl).trim();
    return { ok: true, text: kopf + neuZeilen.join(nl), vorher: zeigen(alt || '(leer)'), nachher: zeigen(alt ? `${alt}${nl}${zeile}` : zeile) };
  }
  const basis = rumpf.replace(/\s+$/, '');
  return { ok: true, text: `${kopf}${basis}${basis ? `${nl}${nl}` : ''}## Verknüpft${nl}${nl}${zeile}${nl}`, vorher: '(kein Abschnitt „Verknüpft“)', nachher: `## Verknüpft${nl}${zeile}` };
}
