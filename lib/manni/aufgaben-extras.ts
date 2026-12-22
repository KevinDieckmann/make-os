// ─── Manni: Wiederholung, „wartet auf“ und CRM-Bezug an einer Aufgabe (22.12., Abdeckung) — rein, getestet ─────────────────────────────
// Die Oberfläche der Aufgaben kann eine Serie setzen/beenden, Abhängigkeiten („wartet auf“) und den Bezug zur Markttraktion (Kontakt, Firma,
// Mandat, Deal) pflegen. `aufgabe_aendern` und `create_task` nehmen dieselben Felder jetzt mit — geschrieben über DENSELBEN Schreibweg
// (`aufgabeManniAendern` → `aufgabenAendern`: Kreise in „wartet auf“ → 409, `abhaengigAngleichen` zieht `dependencies` nach, Serien über die Regeln
// in lib/aufgaben/serie.ts). Gültige Werte NUR aus den Säuberern der Aufgaben (`wiederholungSauber`, `abhaengigSauber`, `bezugSauber`).
// Die Regel „eigene frei, fremde als Karte“ bleibt unverändert (aufgabe_aendern `fremd`).
import type { Task, Wiederholung, AufgabeBezug } from '@/types/tasks';
import { wiederholungSauber, abhaengigSauber, bezugSauber } from '@/lib/aufgaben/saeubern';
import { wiederholungSetzen } from '@/lib/aufgaben/serie';
import { wiederholungText } from '@/lib/aufgaben/wiederholung';

export const WIEDERHOLUNG_REGELN = ['taeglich', 'werktage', 'woechentlich', 'monatlich', 'jaehrlich'] as const;
export const WARTET_AUF_MAX = 20;

/** Die Eingabe der Extras (aus dem Modell): `wiederholung` = Objekt oder `false` (Serie beenden) · `wartet_auf` = Kennungen ([] leert) · `bezug` = Kennungen ({} bzw. null leert). */
export interface AufgabeExtras { wiederholung?: Wiederholung | null; wartetAuf?: string[]; bezug?: AufgabeBezug | null }

/** Sind Extras angegeben? (`null` beim Modell heißt „nicht angegeben“ — beenden/leeren nur ausdrücklich: false, [], {}.) */
export const hatExtras = (i: Record<string, unknown>): boolean =>
  (i.wiederholung !== undefined && i.wiederholung !== null) || Array.isArray(i.wartet_auf) || (i.bezug !== undefined && i.bezug !== null && typeof i.bezug === 'object');

/** Eingabe prüfen (rein): Werte nur, wie die Säuberer der Aufgaben sie nehmen — sonst ein Satz, nie still verworfen. */
export function extrasLesen(i: Record<string, unknown>, selbst = ''): { ok: true; extras: AufgabeExtras } | { ok: false; fehler: string } {
  const extras: AufgabeExtras = {};
  if (i.wiederholung === false || i.wiederholung === '') extras.wiederholung = null;
  else if (i.wiederholung && typeof i.wiederholung === 'object') {
    let w: Wiederholung | undefined;
    try { w = wiederholungSauber(i.wiederholung); } catch (e) { return { ok: false, fehler: e instanceof Error ? e.message : 'Wiederholung ungültig.' }; }
    if (!w) return { ok: false, fehler: `wiederholung.regel muss eine von ${WIEDERHOLUNG_REGELN.join(', ')} sein (optional intervall 1–365, wochentage 0–6 mit 0 = Sonntag, monatstag 1–31, bis JJJJ-MM-TT).` };
    extras.wiederholung = w;
  } else if (i.wiederholung !== undefined && i.wiederholung !== null) return { ok: false, fehler: 'wiederholung als Objekt { regel, … } oder false (Serie beenden).' };
  if (Array.isArray(i.wartet_auf)) {
    if (i.wartet_auf.length > WARTET_AUF_MAX) return { ok: false, fehler: `wartet_auf: höchstens ${WARTET_AUF_MAX} Aufgaben je Aufruf.` };
    if (i.wartet_auf.some(x => typeof x !== 'string' || !x.trim())) return { ok: false, fehler: 'wartet_auf: nur Kennungen von Aufgaben (aus aufgaben_lage).' };
    if (selbst && i.wartet_auf.includes(selbst)) return { ok: false, fehler: 'Eine Aufgabe kann nicht auf sich selbst warten.' };
    extras.wartetAuf = abhaengigSauber(i.wartet_auf.map(x => String(x).trim()), selbst || ' ') ?? [];
  }
  if (i.bezug !== undefined && i.bezug !== null) {
    if (typeof i.bezug !== 'object' || Array.isArray(i.bezug)) return { ok: false, fehler: 'bezug als Objekt { kontaktId?, firmaId?, mandatId?, dealId? } — {} entfernt ihn.' };
    const roh = i.bezug as Record<string, unknown>;
    const genannt = ['kontaktId', 'firmaId', 'mandatId', 'dealId'].filter(k => typeof roh[k] === 'string' && (roh[k] as string).trim());
    const b = bezugSauber(roh);
    if (genannt.length && (!b || Object.keys(b).length !== genannt.length)) return { ok: false, fehler: 'bezug: Kontakt als Kennung c-…, Firma als f-…, Mandat und Deal als ihre Kennung — nie ein Name (Kennungen über crm_suche, mandate_lage, pipeline).' };
    extras.bezug = b ?? null;
  }
  return { ok: true, extras };
}

/**
 * Extras auf die Aufgabe anwenden (rein). `vorhanden` = Kennungen der Aufgaben, die die Person sehen darf — „wartet auf“ nur auf diese.
 * Kreise prüft der Schreibweg (409). Antwortet mit Sätzen ohne Namen Dritter.
 */
export function extrasAnwenden(t: Task, e: AufgabeExtras, vorhanden: ReadonlySet<string>, heute: string): { task: Task; saetze: string[] } | { fehler: string } {
  let neu: Task = t;
  const saetze: string[] = [];
  if (e.wiederholung !== undefined) {
    if (e.wiederholung === null) {
      if (!t.wiederholung) return { fehler: 'die Aufgabe wiederholt sich nicht — keine Serie zu beenden.' };
      neu = { ...neu, ...wiederholungSetzen(neu, undefined, heute) };
      if (!neu.wiederholung) delete neu.wiederholung;
      saetze.push('Wiederholung beendet (bestehende Termine bleiben)');
    } else {
      neu = { ...neu, ...wiederholungSetzen(neu, e.wiederholung, heute) };
      saetze.push(`wiederholt sich ${wiederholungText(e.wiederholung)}${!t.dueDate && neu.dueDate ? ` · erster Termin ${neu.dueDate.slice(0, 10)}` : ''}`);
    }
  }
  if (e.wartetAuf !== undefined) {
    const fehlt = e.wartetAuf.filter(id => !vorhanden.has(id));
    if (fehlt.length) return { fehler: `wartet_auf: ${fehlt.length} Kennung(en) nicht gefunden (${fehlt.slice(0, 3).join(', ')}) — Kennungen aus aufgaben_lage.` };
    neu = { ...neu };
    if (e.wartetAuf.length) neu.abhaengigVon = e.wartetAuf; else delete neu.abhaengigVon;
    saetze.push(e.wartetAuf.length ? `wartet auf ${e.wartetAuf.length} Aufgabe(n)` : '„wartet auf“ entfernt');
  }
  if (e.bezug !== undefined) {
    neu = { ...neu };
    if (e.bezug) { neu.bezug = e.bezug; saetze.push(`Bezug zur Markttraktion: ${Object.keys(e.bezug).map(k => ({ kontaktId: 'Kontakt', firmaId: 'Firma', mandatId: 'Mandat', dealId: 'Deal' } as Record<string, string>)[k]).join(', ')}`); }
    else { if (!t.bezug) return { fehler: 'die Aufgabe hat keinen Bezug zur Markttraktion — nichts zu entfernen.' }; delete neu.bezug; saetze.push('Bezug zur Markttraktion entfernt'); }
  }
  return { task: neu, saetze };
}

/** Vorschau-Teile für den Stapel. */
export function extrasVorschau(i: Record<string, unknown>): string[] {
  const t: string[] = [];
  if (i.wiederholung === false || i.wiederholung === '') t.push('Wiederholung beenden');
  else if (i.wiederholung && typeof i.wiederholung === 'object') { const w = (() => { try { return wiederholungSauber(i.wiederholung); } catch { return undefined; } })(); t.push(w ? `wiederholt sich ${wiederholungText(w)}` : 'Wiederholung setzen'); }
  if (Array.isArray(i.wartet_auf)) t.push(i.wartet_auf.length ? `wartet auf ${i.wartet_auf.length} Aufgabe(n)` : '„wartet auf“ entfernen');
  if (i.bezug && typeof i.bezug === 'object') t.push(Object.keys(i.bezug as object).length ? 'Bezug zur Markttraktion setzen' : 'Bezug zur Markttraktion entfernen');
  return t;
}

/** Schema-Teile für aufgabe_aendern und create_task. */
export const EXTRAS_SCHEMA = {
  wiederholung: {
    type: ['object', 'boolean'],
    description: 'Wiederholung setzen: { regel: taeglich|werktage|woechentlich|monatlich|jaehrlich, intervall?: 1–365, wochentage?: [0–6, 0 = Sonntag], monatstag?: 1–31, bis?: JJJJ-MM-TT } — oder false, um die Serie zu beenden (bestehende Termine bleiben). Ohne Fälligkeit bekommt die Aufgabe den ersten Termin.',
  },
  wartet_auf: { type: 'array', maxItems: WARTET_AUF_MAX, items: { type: 'string', maxLength: 80 }, description: 'Kennungen der Aufgaben (aus aufgaben_lage), die vorher fertig sein müssen — ersetzt die bisherige Liste; [] entfernt sie. Kreise lehnt der Server ab.' },
  bezug: {
    type: 'object', description: 'Bezug zur Markttraktion (nur Business): { kontaktId: c-…, firmaId: f-…, mandatId, dealId } — nur Kennungen (crm_suche, mandate_lage, pipeline); {} entfernt ihn. Ersetzt den bisherigen Bezug.',
    properties: { kontaktId: { type: 'string', maxLength: 80 }, firmaId: { type: 'string', maxLength: 80 }, mandatId: { type: 'string', maxLength: 80 }, dealId: { type: 'string', maxLength: 80 } },
  },
} as const;
