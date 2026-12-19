// ─── „Ja“ per Wort (13.12., MANNI_PLAN.md › 12, F2) — rein, client-sicher ───────────────────────────────────────────────
// Im Gespräch von Vision Control gibt ein kurzes Ja GENAU die Karten frei, die Manni in seiner letzten Antwort gezeigt hat — und zwar im
// Browser der Person (ihre Sitzung, `/api/manni/stapel`), nie über das Modell. Darum hier nur: ist das ein reines Ja/Nein/„alle“?
// Alles mit Inhalt („ja, aber den Termin auf Freitag“) ist KEIN Ja — das geht als normale Nachricht an Manni.

import { MANNI_AUFGABE_WERKZEUG, risikoarm, vorschlagSauber } from '@/lib/aufgaben/manni';
import { crmSammelTauglich } from '@/lib/manni/crm-felder-wahl';

export type JaNein = 'ja' | 'alle' | 'nein';

const norm = (t: string) => t.toLowerCase().normalize('NFC').replace(/[.!,;:…"'„“]/g, ' ').replace(/\s+/g, ' ').trim();

const JA = new Set(['ja', 'jo', 'jap', 'jep', 'yes', 'ok', 'okay', 'passt', 'mach', 'machen', 'mach das', 'mach es', 'machs', "mach's", 'los', 'go',
  'ja bitte', 'ja mach', 'ja mach das', 'ja mach es', 'ja los', 'ja gerne', 'gerne', 'freigeben', 'gib frei', 'ja freigeben', 'ja gib frei',
  'abschicken', 'schick ab', 'schicks ab', 'senden', 'ja senden', 'ja schick ab', 'ja abschicken', 'einverstanden', 'genau so', 'ja genau', 'jawohl', 'bestätigt']);
const ALLE = new Set(['alle', 'ja alle', 'alle freigeben', 'ja alle freigeben', 'beide', 'ja beide', 'alles', 'ja alles', 'alle ja']);
// Kein „stopp“/„stop“/„abbrechen“ (Prüfung 18.12.): das sagt man, um Manni beim Vorlesen zu unterbrechen — es lehnte sonst still eine Karte ab.
const NEIN = new Set(['nein', 'ne', 'nee', 'no', 'nicht', 'lass', 'lass es', 'lass das', 'nein danke', 'ablehnen', 'verwerfen', 'doch nicht']);

/** Ein reines Ja, „alle“ oder Nein — sonst null (dann ist es eine Nachricht an Manni). */
export function jaNein(text: string): JaNein | null {
  const t = norm(text);
  if (!t || t.length > 40) return null;
  if (ALLE.has(t)) return 'alle';
  if (JA.has(t)) return 'ja';
  if (NEIN.has(t)) return 'nein';
  return null;
}

/** Welche Karten ein Wort trifft: „ja“/„nein“ nur, wenn genau EINE offen ist (sonst muss die Person wählen); „alle“ = alle gezeigten freigeben. */
export function kartenFuer(wort: JaNein, offen: readonly string[]): { ids: string[]; nachfrage?: string } {
  if (!offen.length) return { ids: [] };
  if (wort !== 'alle' && offen.length > 1) return { ids: [], nachfrage: `Es warten ${offen.length} Karten. Sag „alle“ oder tipp „Ja“ bzw. „Nein“ an der Karte, die du meinst.` };
  return { ids: [...offen] };
}

/** Rechteklassen, die nach fremdem Text nur der Klick freigibt (Rule of Two, lib/werkzeuge/vertrag.ts). */
const NUR_KLICK_NACH_FREMD = new Set(['aussen', 'geld', 'loeschen']);

/**
 * Darf ein Wort („ja“, „alle“) diese Karte freigeben? Nicht, wenn Manni sie vorbereitet hat, nachdem im Gespräch Text Dritter stand, UND sie nach
 * außen geht, Geld betrifft oder löscht (Rechte-Prüfung 13.12.) — dann nur der Klick auf die Karte selbst.
 */
export function jaPerWort(eingabe: { fremd?: unknown; wirkung?: unknown } | null | undefined): boolean {
  return !(eingabe?.fremd === true && NUR_KLICK_NACH_FREMD.has(String(eingabe.wirkung)));
}

/**
 * Dasselbe für einen ganzen Vorschlag (Prüfung 18.12.; seit 19.12. strenger: nach fremdem Text nie per Wort): die Marke steht entweder in der Eingabe (aktion_vorbereiten) oder — für jeden Vorschlag, den
 * `fuehreAus` ablegt (auch erfasse_rechnung, erfasse_zahlung, setze_kontostand) — am Vorschlag selbst (`fremdGelesen`, `rechte` aus dem Vertrag).
 */
export function jaPerWortVorschlag(v: { eingabe?: { fremd?: unknown; wirkung?: unknown } | null; fremdGelesen?: unknown; rechte?: unknown } | null | undefined): boolean {
  // Sicherheitsprüfung 19.12. (M1): nach fremdem Text gibt JEDE Karte nur der Klick frei — auch interne (eine eingeschleuste Regel, eine Inbox-Aktion …),
  // denn ein Wort oder ein WhatsApp-„ja 3“ sieht den Inhalt nicht. Vorher galt das nur für außen/Geld/Löschen.
  if (v?.fremdGelesen === true || v?.eingabe?.fremd === true) return false;
  return jaPerWort(v?.eingabe) && jaPerWort({ fremd: v?.fremdGelesen, wirkung: v?.rechte });
}

/**
 * Darf ein Vorschlag in eine Sammelfreigabe („alle“, „Alle freigeben“)? Dieselbe Regel wie der Server (`/api/manni/stapel` `alle`): nur Manni-
 * Aufgaben-Vorschläge, die nichts überschreiben, und „Firma ergänzen“ mit Sammelfreigabe. Alles andere braucht je einen Blick. Rein, client-sicher.
 */
export function sammelTauglich(v: { werkzeug?: string; bezug?: { art: string; id: string } | null; eingabe?: Record<string, unknown> | null }): boolean {
  return (v.werkzeug === MANNI_AUFGABE_WERKZEUG && v.bezug?.art === 'aufgabe' && risikoarm(vorschlagSauber(v.eingabe, v.bezug.id))) || crmSammelTauglich(v);
}
