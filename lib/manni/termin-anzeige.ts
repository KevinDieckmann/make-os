// ─── Manni · Termin-Karte: Art, Serie, Erinnerung, Sichtbarkeit, Farbe (24.12., Ausbau Kalender & Planung) ─────────────────────────────
// Rein und client-sicher: `termin_vorbereiten` prüft hier die Zusätze eines neuen Termins (dieselben Werte wie die Termin-Route —
// lib/kalender/eingabe.ts `anlegenPruefen`) und die Karte im Stapel zeigt sie lesbar (`terminZusatzZeilen`). Nie still klemmen oder kürzen:
// ein ungültiger Wert lehnt mit einem Satz ab. Keine Namen, keine Beträge.

import { ART_INFO, ARBEITSORTE, BLOCK_ARTEN, ERINNERUNG_MAX, SICHTBARKEIT_LABEL, TERMIN_FARBEN, arbeitsortSauber, arbeitsortTitel, erinnerungText, istBlockArt, istSichtbarkeit, type Arbeitsort, type BlockArt, type IcsArt, type Sichtbarkeit } from '@/lib/kalender/arten';
import { spaceVonKalender } from '@/lib/kalender/space';
import { wiederholungBeschreiben, wiederholungSauber, type Wiederholung } from '@/lib/kalender/wiederholung';

/** Die Arten, die Manni anlegen darf — wie die Reiter des Anlege-Dialogs plus „Block“ (Planen). */
export const MANNI_TERMIN_ARTEN = ['termin', 'fokus', 'abwesend', 'arbeitsort', 'block'] as const satisfies readonly IcsArt[];
export type ManniTerminArt = typeof MANNI_TERMIN_ARTEN[number];
export const ERINNERUNG_HOECHSTENS = 4 * 10080;
/** Ganztägig höchstens so viele Tage am Stück (Urlaub, Abwesenheit). */
export const GANZTAGS_TAGE_MAX = 60;
const BLOCK_LABEL: Record<BlockArt, string> = { reha: 'Erholung', erholung: 'Erholung', routine: 'Routine', pause: 'Pause', aufgabe: 'Aufgabe' };

export interface TerminZusatz {
  art: ManniTerminArt;
  blockArt?: BlockArt;
  arbeitsort?: Arbeitsort;
  sichtbarkeit?: Sichtbarkeit;
  /** Nur, wenn die Person es ausdrücklich sagt — Abwesend und Fokus sind immer beschäftigt (die Route erzwingt das). */
  beschaeftigt?: boolean;
  farbe?: string;
  wiederholung?: Wiederholung;
  erinnerungenMin?: number[];
}

type Ergebnis = { ok: true; zusatz: TerminZusatz; annahmen: string[] } | { ok: false; fehler: string };

/** Zusätze eines neuen Termins prüfen (rein). Ohne Titel geht nur ein Arbeitsort (der Titel kommt aus dem Ort). */
export function terminZusatzPruefen(i: Readonly<Record<string, unknown>>): Ergebnis {
  const annahmen: string[] = [];
  const art = i.art === undefined || i.art === null || i.art === '' ? 'termin' : i.art;
  if (!(MANNI_TERMIN_ARTEN as readonly unknown[]).includes(art)) return { ok: false, fehler: `art ist eine von ${MANNI_TERMIN_ARTEN.join(', ')}.` };
  const z: TerminZusatz = { art: art as ManniTerminArt };
  if (i.blockArt !== undefined && i.blockArt !== null && i.blockArt !== '') {
    if (z.art !== 'block') return { ok: false, fehler: 'blockArt gibt es nur bei art „block“.' };
    if (!istBlockArt(i.blockArt)) return { ok: false, fehler: `blockArt ist eine von ${BLOCK_ARTEN.join(', ')}.` };
    z.blockArt = i.blockArt;
  }
  if (z.art === 'arbeitsort') {
    // Karte (beim Ja): `arbeitsort` ist schon das gesäuberte Objekt; aus dem Gespräch: Kennung + optional arbeitsort_text.
    const ort = arbeitsortSauber(i.arbeitsort && typeof i.arbeitsort === 'object' ? i.arbeitsort : { art: i.arbeitsort, text: i.arbeitsort_text });
    if (!ort) return { ok: false, fehler: `arbeitsort fehlt: ${ARBEITSORTE.map(a => a.id).join(', ')} (bei „frei“ dazu arbeitsort_text).` };
    if (ort.art === 'frei' && !ort.text) return { ok: false, fehler: 'arbeitsort „frei“ braucht arbeitsort_text (höchstens 60 Zeichen).' };
    if (typeof i.arbeitsort_text === 'string' && i.arbeitsort_text.trim().length > 60) return { ok: false, fehler: 'arbeitsort_text ist länger als 60 Zeichen.' };
    z.arbeitsort = ort;
  } else if (i.arbeitsort !== undefined && i.arbeitsort !== null && i.arbeitsort !== '') return { ok: false, fehler: 'arbeitsort gibt es nur bei art „arbeitsort“.' };
  if (i.sichtbarkeit !== undefined && i.sichtbarkeit !== null && i.sichtbarkeit !== '') {
    if (!istSichtbarkeit(i.sichtbarkeit)) return { ok: false, fehler: 'sichtbarkeit ist standard, oeffentlich oder privat.' };
    z.sichtbarkeit = i.sichtbarkeit;
  }
  if (i.beschaeftigt !== undefined && i.beschaeftigt !== null) {
    if (typeof i.beschaeftigt !== 'boolean') return { ok: false, fehler: 'beschaeftigt ist true (belegt) oder false (frei).' };
    if ((z.art === 'abwesend' || z.art === 'fokus') && !i.beschaeftigt) return { ok: false, fehler: `${ART_INFO[z.art].label} zählt immer als belegt — „frei“ gibt es dafür nicht.` };
    z.beschaeftigt = i.beschaeftigt;
  }
  if (i.farbe !== undefined && i.farbe !== null && i.farbe !== '') {
    const roh = typeof i.farbe === 'string' ? i.farbe.trim().toLowerCase() : '';
    const f = roh ? TERMIN_FARBEN.find(x => x.id === roh || x.label.toLowerCase() === roh) : undefined;
    if (!f) return { ok: false, fehler: `farbe ist eine von ${TERMIN_FARBEN.map(x => `${x.id} (${x.label})`).join(', ')}.` };
    z.farbe = f.id;
  }
  if (i.wiederholung !== undefined && i.wiederholung !== null) {
    const w = wiederholungSauber(i.wiederholung);
    if (!w) return { ok: false, fehler: 'wiederholung unvollständig: freq DAILY · WEEKLY · MONTHLY · YEARLY, optional intervall, tage (MO…SU), anzahl oder bis (JJJJ-MM-TT).' };
    const roh = i.wiederholung as Record<string, unknown>;
    if (Array.isArray(roh.tage) && (!w.tage || w.tage.length !== new Set(roh.tage).size)) return { ok: false, fehler: 'wiederholung.tage: nur MO, TU, WE, TH, FR, SA, SU (und nur bei WEEKLY).' };
    if (roh.anzahl !== undefined && roh.bis !== undefined) return { ok: false, fehler: 'wiederholung: entweder anzahl oder bis — nicht beides.' };
    if (!w.anzahl && !w.bis) annahmen.push('die Serie läuft ohne Ende');
    z.wiederholung = w;
  }
  if (i.erinnerungenMin !== undefined && i.erinnerungenMin !== null) {
    const roh = Array.isArray(i.erinnerungenMin) ? i.erinnerungenMin : [i.erinnerungenMin];
    if (roh.some(n => !Number.isInteger(n) || (n as number) < 0 || (n as number) > ERINNERUNG_HOECHSTENS)) return { ok: false, fehler: 'erinnerungenMin: ganze Minuten vor Beginn, 0 bis 40320 (vier Wochen).' };
    const liste = Array.from(new Set(roh as number[])).sort((a, b) => a - b);
    if (liste.length > ERINNERUNG_MAX) return { ok: false, fehler: `Höchstens ${ERINNERUNG_MAX} Erinnerungen je Termin — nichts vorbereitet.` };
    z.erinnerungenMin = liste;
  }
  return { ok: true, zusatz: z, annahmen };
}

/** Titel eines Arbeitsorts (der Termin heißt wie der Ort). */
export const zusatzTitel = (z: TerminZusatz): string | null => (z.arbeitsort ? arbeitsortTitel(z.arbeitsort) : null);

/** Die Zusätze als lesbare Zeilen (rein) — Karte im Stapel und `nachher`. `starttag` = JJJJ-MM-TT des ersten Termins. */
export function terminZusatzZeilen(e: Readonly<Record<string, unknown>>, starttag: string): { name: string; wert: string }[] {
  const zeilen: { name: string; wert: string }[] = [];
  const art = typeof e.art === 'string' && e.art !== 'termin' && e.art in ART_INFO ? e.art as IcsArt : null;
  if (art) zeilen.push({ name: 'Art', wert: `${ART_INFO[art].label}${art === 'block' && istBlockArt(e.blockArt) ? ` · ${BLOCK_LABEL[e.blockArt]}` : ''}` });
  const w = wiederholungSauber(e.wiederholung);
  if (w) zeilen.push({ name: 'Serie', wert: wiederholungBeschreiben(w, starttag) });
  if (Array.isArray(e.erinnerungenMin) && e.erinnerungenMin.length) zeilen.push({ name: 'Erinnerung', wert: (e.erinnerungenMin as number[]).map(erinnerungText).join(' · ') });
  if (istSichtbarkeit(e.sichtbarkeit) && e.sichtbarkeit !== 'standard') zeilen.push({ name: 'Sichtbarkeit', wert: SICHTBARKEIT_LABEL[e.sichtbarkeit] });
  if (typeof e.beschaeftigt === 'boolean') zeilen.push({ name: 'Zeit', wert: e.beschaeftigt ? 'belegt' : 'frei (blockiert niemanden)' });
  if (e.farbe === null) zeilen.push({ name: 'Farbe', wert: 'Farbe des Kalenders' });
  else if (typeof e.farbe === 'string') { const f = TERMIN_FARBEN.find(x => x.id === e.farbe); if (f) zeilen.push({ name: 'Farbe', wert: f.label }); }
  return zeilen;
}

/** Hex-Wert einer Termin-Farbe für den Punkt an der Karte (nur Anzeige). */
export const terminFarbeHex = (id: unknown): string | undefined => TERMIN_FARBEN.find(x => x.id === id)?.hex;

export const terminZusatzText = (e: Readonly<Record<string, unknown>>, starttag: string): string =>
  terminZusatzZeilen(e, starttag).map(z => `${z.name}: ${z.wert}`).join(' · ');

export type KalenderBereich = 'privat' | 'business' | 'unklar';

/**
 * Bereich eines Kalenders für Manni (rein) — dieselbe Reihenfolge wie `spaceVonKalender` (lib/kalender/space.ts), aber ohne den stillen Rückfall:
 * fester Eintrag, Google-Kalender, weitere Google-Konten, eigene iCloud-Verbindung (privat) und die Namensregel für Arbeitskalender gelten als
 * bekannt; was nur über den Rückfall „sonst Privat“ zu Privat würde, ist `unklar`. Ohne lesbare Einstellungen ist alles unklar.
 */
export function bereichVonKalender(e: object | null | undefined, kalenderName: string): KalenderBereich {
  if (!e) return 'unklar';
  const n = kalenderName.trim();
  const x = e as { space?: Record<string, string>; google?: Record<string, string>; zusatz?: Record<string, string>; persoenlich?: Record<string, string> };
  const fest = x.space?.[n];
  if (fest === 'privat' || fest === 'business') return fest;
  if (x.google?.[n] || x.zusatz?.[n]) return 'business';
  if (x.persoenlich?.[n]) return 'privat';
  // Die Namensregel für Arbeitskalender bleibt an EINER Stelle (spaceVonKalender); nur ihr Rückfall „sonst Privat“ zählt hier als unklar.
  return spaceVonKalender(e, n) === 'business' ? 'business' : 'unklar';
}
