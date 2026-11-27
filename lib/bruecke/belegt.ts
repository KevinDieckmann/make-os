// ─── Brücke „Belegt“ — reine Logik (27.11., Private App Etappe 4; Plan PRIVAT_APP_PLAN.md › Brücke „Belegt“) ──────────────────────────
// Die private Instanz zeigt der Business-Instanz NUR, WANN eine Person belegt ist — nie Titel, Ort, Art, Kalender, Notiz, UID.
// Diese Datei ist rein (Server UND Browser-sicher, keine Abhängigkeit außer der Datumsrechnung) und kennt drei Dinge:
//   · den Zeitraum prüfen (höchstens 62 Tage, Kalendertage, bis ist EXKLUSIV wie bei `verfuegbarkeitFuer`),
//   · aus einer Verfügbarkeit (private Instanz) die Fenster bauen und zusammenfassen,
//   · eine FREMDE Antwort säubern (Business-Instanz): nur von/bis/ganztags gültiger Form, alles andere wird verworfen; Grenzen → Fehler, nie kürzen.
// Zeiten sind Berliner Wandzeit `YYYY-MM-DDTHH:mm:ss`.

import { istKalendertag, tagePlus } from '@/lib/zeit';

export const BRUECKE_MAX_TAGE = 62;
/** Mehr Fenster als das lehnt der Leser ab (nie still kürzen). 62 Tage × viele Termine, überlappende sind schon zusammengefasst. */
export const BRUECKE_FENSTER_MAX = 4000;

const WAND = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
const PERSON = /^[a-z0-9-]{1,40}$/;

export interface BelegtFenster { von: string; bis: string; ganztags?: true }

const wandOk = (s: unknown): s is string => typeof s === 'string' && WAND.test(s) && istKalendertag(s.slice(0, 10)) && Number(s.slice(11, 13)) < 24 && Number(s.slice(14, 16)) < 60 && Number(s.slice(17, 19)) < 60;
const tageZwischen = (von: string, bis: string): number => Math.round((Date.parse(`${bis}T12:00:00Z`) - Date.parse(`${von}T12:00:00Z`)) / 864e5);

/** Person, von und bis prüfen: gültige Kalendertage, bis > von, höchstens 62 Tage. */
export function zeitraumPruefen(person: unknown, von: unknown, bis: unknown): { ok: true; person: string; von: string; bis: string; tage: number } | { ok: false; fehler: string } {
  if (typeof person !== 'string' || !PERSON.test(person)) return { ok: false, fehler: 'person ungültig' };
  if (!istKalendertag(von) || !istKalendertag(bis)) return { ok: false, fehler: 'von/bis müssen Kalendertage (JJJJ-MM-TT) sein' };
  const tage = tageZwischen(von, bis);
  if (tage < 1) return { ok: false, fehler: 'bis muss nach von liegen' };
  if (tage > BRUECKE_MAX_TAGE) return { ok: false, fehler: `höchstens ${BRUECKE_MAX_TAGE} Tage` };
  return { ok: true, person, von, bis, tage };
}

/** Ein Fenster gilt als „ganztags“, wenn es um Mitternacht beginnt und endet. */
const ganzeTage = (von: string, bis: string): boolean => von.endsWith('T00:00:00') && bis.endsWith('T00:00:00');

/** Fenster sortieren und zusammenfassen (Überlappung UND Berührung). Ungültige/leere fallen weg. Nur von/bis/ganztags bleiben. */
export function zusammenfassen(roh: readonly { von: string; bis: string }[]): BelegtFenster[] {
  const liste = roh.filter(f => wandOk(f.von) && wandOk(f.bis) && f.von < f.bis).map(f => ({ von: f.von, bis: f.bis })).sort((a, b) => (a.von < b.von ? -1 : a.von > b.von ? 1 : a.bis < b.bis ? -1 : 1));
  const raus: { von: string; bis: string }[] = [];
  for (const f of liste) {
    const letzte = raus[raus.length - 1];
    if (letzte && f.von <= letzte.bis) { if (f.bis > letzte.bis) letzte.bis = f.bis; } else raus.push({ ...f });
  }
  return raus.map(f => ({ von: f.von, bis: f.bis, ...(ganzeTage(f.von, f.bis) ? { ganztags: true as const } : {}) }));
}

/** Das, was die Verfügbarkeit einer Person hergibt (nur diese drei Felder werden gelesen — Titel/Art/Ort nie). */
interface VerfuegbarkeitKurz { tage: { tag: string; ganzAbwesend: boolean; beschaeftigt: { start: string; ende: string }[]; abwesend: { start: string; ende: string }[] }[] }

/**
 * Aus der Verfügbarkeit der privaten Instanz die Belegt-Fenster: „beschäftigt“ (TRANSP:OPAQUE, abgesagte und freie fehlen dort schon),
 * Abwesenheiten mit Zeit, ganz abwesende Tage = ganzer Tag. Zusammengefasst; nichts anderes verlässt die Instanz.
 */
export function fensterAusVerfuegbarkeit(v: VerfuegbarkeitKurz): BelegtFenster[] {
  const roh: { von: string; bis: string }[] = [];
  for (const t of v.tage) {
    if (t.ganzAbwesend) roh.push({ von: `${t.tag}T00:00:00`, bis: `${tagePlus(t.tag, 1)}T00:00:00` });
    for (const b of t.beschaeftigt) roh.push({ von: b.start, bis: b.ende });
    for (const a of t.abwesend) roh.push({ von: a.start, bis: a.ende });
  }
  return zusammenfassen(roh);
}

/** Die Antwort der Route (nur diese Felder). */
export interface BelegtAntwort { person: string; von: string; bis: string; belegt: BelegtFenster[]; stand: string }

export function antwortBauen(zr: { person: string; von: string; bis: string }, belegt: BelegtFenster[], jetzt: Date): BelegtAntwort {
  return { person: zr.person, von: zr.von, bis: zr.bis, belegt, stand: jetzt.toISOString() };
}

/**
 * Eine FREMDE Antwort säubern (Business-Instanz). Nur `belegt[].von/bis/ganztags` gültiger Form bleiben — jedes andere Feld (Titel, Ort …)
 * wird nicht gelesen und nie weitergegeben. Person/Zeitraum müssen zur Anfrage passen, jedes Fenster im Zeitraum liegen, nicht mehr als
 * `BRUECKE_FENSTER_MAX`. Alles andere → `{ ok: false }` (der Aufrufer behandelt das wie einen Ausfall, nie als „frei“).
 */
export function belegtSaeubern(roh: unknown, erwartet: { person: string; von: string; bis: string }): { ok: true; fenster: BelegtFenster[] } | { ok: false; grund: string } {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return { ok: false, grund: 'keine Antwort' };
  const a = roh as Record<string, unknown>;
  if (a.person !== erwartet.person || a.von !== erwartet.von || a.bis !== erwartet.bis) return { ok: false, grund: 'Antwort passt nicht zur Anfrage' };
  if (!Array.isArray(a.belegt)) return { ok: false, grund: 'belegt fehlt' };
  if (a.belegt.length > BRUECKE_FENSTER_MAX) return { ok: false, grund: 'zu viele Fenster' };
  const untergrenze = `${erwartet.von}T00:00:00`, obergrenze = `${erwartet.bis}T00:00:00`;
  const raus: { von: string; bis: string }[] = [];
  for (const f of a.belegt) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) return { ok: false, grund: 'Fenster ungültig' };
    const { von, bis } = f as { von?: unknown; bis?: unknown };
    if (!wandOk(von) || !wandOk(bis) || von >= bis) return { ok: false, grund: 'Fenster ungültig' };
    if (von < untergrenze || bis > obergrenze) return { ok: false, grund: 'Fenster außerhalb des Zeitraums' };
    raus.push({ von, bis });
  }
  return { ok: true, fenster: zusammenfassen(raus) };
}
