// ─── Freier Zeitraum für Mail-Fragen (22.12., MANNI_5X_PLAN A1 „Mail ganz“) — rein, client-sicher ───────────────────────────────────────
// „Welche Mails kamen seit Montag / letzte Woche / gestern / diese Woche?“ → { von, bis } als Berliner Tage (JJJJ-MM-TT, beide einschließlich).
// `heute` kommt IMMER von außen (`localDay()` im Werkzeug) — hier wird nur Kalender gerechnet (`tagePlus`, UTC-Mittag), nie `toISOString().slice`
// über einen Zeitpunkt. Was nicht sicher erkannt wird, ergibt `null` (lieber nachfragen als falsch filtern).
// Erkannt: heute · gestern · vorgestern · diese/letzte/vorige Woche · diesen/letzten/vorigen Monat · seit/ab <Wochentag> · <Wochentag> (genau der Tag)
// · seit/ab <TT.MM.(JJJJ)> bzw. <JJJJ-MM-TT> · seit/in den letzten <n> Tagen/Wochen · letzte <n> Tage. Spanne höchstens `ZEITRAUM_MAX_TAGE`.

import { istKalendertag, tagePlus } from '@/lib/zeit';

export const ZEITRAUM_MAX_TAGE = 366;

export interface MailTage {
  /** Erster Tag (einschließlich). */
  von: string;
  /** Letzter Tag (einschließlich). */
  bis: string;
  /** Der erkannte Ausdruck in festen Worten (für die Kopfzeile des Werkzeugs — nie der Text der Person). */
  wort: string;
}

const WOCHENTAGE: Readonly<Record<string, number>> = {
  sonntag: 0, so: 0, montag: 1, mo: 1, dienstag: 2, di: 2, mittwoch: 3, mi: 3, donnerstag: 4, do: 4, freitag: 5, fr: 5, samstag: 6, sa: 6, sonnabend: 6,
};
const WT_NAME = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const ZAHLWORT: Readonly<Record<string, number>> = { ein: 1, einem: 1, einer: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fuenf: 5, 'fünf': 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, vierzehn: 14 };

const wochentag = (tag: string) => new Date(`${tag}T12:00:00Z`).getUTCDay();
/** Montag der Woche von `tag` (ISO-Woche: Montag zuerst). */
const montagVon = (tag: string) => tagePlus(tag, -((wochentag(tag) + 6) % 7));
/** Der jüngste Tag ≤ heute mit diesem Wochentag (heute selbst, wenn es passt). */
const letzterWochentag = (heute: string, wt: number) => tagePlus(heute, -((wochentag(heute) - wt + 7) % 7));
const monatsErster = (tag: string) => `${tag.slice(0, 7)}-01`;

function datumAus(roh: string, heute: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(roh);
  if (iso) return istKalendertag(roh) ? roh : null;
  const de = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})?$/.exec(roh);
  if (!de) return null;
  const t = de[1].padStart(2, '0'), m = de[2].padStart(2, '0');
  let j = de[3] ? (de[3].length === 2 ? `20${de[3]}` : de[3]) : heute.slice(0, 4);
  let tag = `${j}-${m}-${t}`;
  // Ohne Jahr: ein Tag „in der Zukunft“ meint das Vorjahr (am 05.01. heißt „seit 20.12.“ der Dezember davor).
  if (!de[3] && tag > heute) { j = String(Number(j) - 1); tag = `${j}-${m}-${t}`; }
  return istKalendertag(tag) ? tag : null;
}

const zahlAus = (roh: string): number | null => {
  if (/^\d{1,3}$/.test(roh)) return Number(roh);
  return ZAHLWORT[roh] ?? null;
};

const ergebnis = (von: string, bis: string, wort: string): MailTage | null => {
  if (von > bis) return null;
  if (tagePlus(von, ZEITRAUM_MAX_TAGE) < bis) return null;
  return { von, bis, wort };
};

/**
 * Rein (getestet): einen Zeitausdruck der Person in Berliner Tage übersetzen. `heute` = `localDay()`. Liefert `null`, wenn nichts sicher erkannt
 * wird. Der Ausdruck darf in einem Satz stehen („Welche Mails kamen seit Montag rein?“) — erkannt wird der erste passende.
 */
export function zeitraumAusText(text: string, heute: string): MailTage | null {
  if (!istKalendertag(heute) || typeof text !== 'string') return null;
  const s = ` ${text.toLowerCase().replace(/[„“"'!?,;:()]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const gestern = tagePlus(heute, -1);

  // Mit Zahl: „seit 3 Tagen“, „in den letzten 7 Tagen“, „letzte 2 Wochen“, „seit einer Woche“.
  const n = /\b(?:seit|in den letzten|die letzten|letzten|letzte|vergangenen|vergangene)\s+(\d{1,3}|ein|einem|einer|eine|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn|vierzehn)\s+(tag|tagen|tage|woche|wochen)\b/.exec(s);
  if (n) {
    const z = zahlAus(n[1]);
    if (z && z > 0) {
      const tage = n[2].startsWith('woche') ? z * 7 : z;
      return ergebnis(tagePlus(heute, -tage), heute, `letzte ${tage} Tage`);
    }
  }
  // Datum: „seit 15.12.“, „ab dem 2026-12-01“, „seit dem 1.12.2026“.
  const d = /\b(?:seit|ab|nach)\s+(?:dem\s+)?(\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.(?:\d{4}|\d{2})?)(?=\s)/.exec(s);
  if (d) {
    const von = datumAus(d[1], heute);
    return von ? ergebnis(von, heute, `seit ${von}`) : null;
  }
  // Wochentag: „seit Montag“ (bis heute) oder „am Montag“/„Montag“ (genau der Tag).
  const w = /\b(seit|ab|am|vom|von)?\s*(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)\b/.exec(s);
  if (w) {
    const wt = WOCHENTAGE[w[2]];
    const tag = letzterWochentag(heute, wt);
    if (w[1] === 'seit' || w[1] === 'ab') return ergebnis(tag, heute, `seit ${WT_NAME[wt]}`);
    return ergebnis(tag, tag, WT_NAME[wt]);
  }
  if (/\bvorgestern\b/.test(s)) { const t = tagePlus(heute, -2); return ergebnis(t, t, 'vorgestern'); }
  if (/\bseit gestern\b/.test(s)) return ergebnis(gestern, heute, 'seit gestern');
  if (/\bgestern\b/.test(s)) return ergebnis(gestern, gestern, 'gestern');
  if (/\b(?:letzte|letzten|letzter|vorige|vorigen|voriger|vergangene|vergangenen|vergangener)\s+woche\b/.test(s)) {
    const mo = tagePlus(montagVon(heute), -7);
    return ergebnis(mo, tagePlus(mo, 6), 'letzte Woche');
  }
  if (/\b(?:diese|dieser|diesen)\s+woche\b|\bseit wochenbeginn\b|\bseit beginn der woche\b/.test(s)) return ergebnis(montagVon(heute), heute, 'diese Woche');
  if (/\b(?:letzte|letzten|letzter|vorige|vorigen|voriger|vergangene|vergangenen|vergangener)\s+monat\b/.test(s)) {
    const ende = tagePlus(monatsErster(heute), -1);
    return ergebnis(monatsErster(ende), ende, 'letzter Monat');
  }
  if (/\b(?:diese|dieser|diesen|im)\s+monat\b|\bseit monatsbeginn\b|\bseit (?:dem )?monatsanfang\b/.test(s)) return ergebnis(monatsErster(heute), heute, 'dieser Monat');
  if (/\bheute\b/.test(s)) return ergebnis(heute, heute, 'heute');
  return null;
}

/**
 * Rein: einen Zeitausdruck aus einem Suchtext lösen („Rechnung seit Montag“ → Suchwort „Rechnung“ + Zeitraum). Bleibt nach dem Herauslösen
 * nur Füllwort übrig, ist das Suchwort leer. Ohne Zeitausdruck kommt der Text unverändert zurück.
 */
export function zeitraumAusSuche(suche: string, heute: string): { suche: string; tage: MailTage | null } {
  const tage = zeitraumAusText(suche, heute);
  if (!tage) return { suche, tage: null };
  const rest = suche
    .replace(/\b(?:seit|ab|nach|am|vom|von|in den|die)?\s*(?:letzten|letzter|letzte|vergangenen|vergangene|vorigen|vorige|diesen|dieser|diese|im)?\s*(?:\d{1,3}|ein|einem|einer|eine|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn|vierzehn)?\s*(?:tagen|tage|tag|wochen|woche|monat|wochenbeginn|monatsbeginn|monatsanfang|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|vorgestern|gestern|heute|\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.(?:\d{4}|\d{2})?)\b\.?/gi, ' ')
    .replace(/\b(?:mails?|e-mails?|nachrichten|kamen|kam|rein|herein|welche|was|alle|seit|ab)\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
  return { suche: rest, tage };
}
