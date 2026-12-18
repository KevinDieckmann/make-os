// ─── Ablauf-Art „Wochen-Rückblick Privat“ (18.12., Vision Control, Paket A7 „Privat komplett“) — Bereich Privat ─────────────────────────────
// Einmal die Woche zurückschauen, in fünf Schritten — je Schritt die passende Seite auf der Bühne:
//   routinen   wie oft die eigenen Privat-Routinen in den letzten 7 Tagen abgehakt wurden (nur mit Einwilligung (b), sonst ohne Zahl)
//   familie    offene Vereinbarungen, Dates der letzten und der nächsten 7 Tage (Sicht der Person über `familieFuerPerson`, „nur ich“ der anderen nie,
//              Archiviertes nie) — nur Zahlen, nur mit KI-Bereich „Familie“ der Person (`wrFamilieZahlen`)
//   finanzen   nur mit Zugang zu den Privat-Finanzen (`privatFinanzZugangFuer`), sonst gibt es den Schritt nicht — ein Blick, keine Zahl
//   gut        was gut lief (ein Satz in eigenen Worten) → beim Abschluss ins eigene Journal (Feld `gut`)
//   vorsatz    ein Vorsatz für die nächste Woche (ein Satz) → beim Abschluss eine private Aufgabe „nur ich“, fällig in 7 Tagen (POST /api/tasks/create)
// Gespeichert werden nur Zahlen und die zwei kurzen eigenen Sätze. Wirkungen nur über die Routen (`innen()`); nach fremdem Text im Gespräch als Karte.

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufStart, AblaufZug } from '../typen';

export const WOCHEN_RUECKBLICK_PRIVAT_ART = 'wochen-rueckblick-privat';
export const WR = { satzZeichen: 300, tage: 7 } as const;
export const WR_ABSCHLUSS = 'abschluss';

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

export interface WrZahlen { haken: number | null; routinen: number | null; vereinbarungen: number | null; datesWar: number | null; datesKommt: number | null; finanzen: boolean }
export interface WrDaten { tag: string; gut?: string; vorsatz?: string }

/** Rein (getestet): die Schritte aus den Zahlen — der Finanz-Schritt nur mit Zugang. */
export function wrSchritte(z: WrZahlen): AblaufAnfang['schritte'] {
  return [
    { id: 'routinen', titel: 'Routinen der Woche', zusatz: z.haken === null ? 'Zahl nur mit Einwilligung „An die KI geben“' : z.routinen ? `${z.haken} Haken über ${z.routinen} Routinen in ${WR.tage} Tagen` : 'keine Privat-Routinen', ziel: { seite: 'routinen' } },
    { id: 'familie', titel: 'Familie & Partnerschaft', zusatz: z.vereinbarungen === null ? 'Zahl nur mit KI-Bereich „Familie“ — auf der Seite ansehen' : `${z.vereinbarungen} offene Vereinbarungen · ${z.datesWar} Dates zuletzt · ${z.datesKommt} geplant`, ziel: { seite: 'familie' } },
    ...(z.finanzen ? [{ id: 'finanzen', titel: 'Haushalt & Konten', zusatz: 'Ausgaben und Konten der Woche ansehen', ziel: { seite: 'konten-privat' } }] : []),
    { id: 'gut', titel: 'Was lief gut?', zusatz: 'ein Satz — geht ins Journal', ziel: { seite: 'journal' } },
    { id: 'vorsatz', titel: 'Vorsatz für nächste Woche', zusatz: 'ein Satz — wird eine private Aufgabe' },
    { id: WR_ABSCHLUSS, titel: 'Abschluss', zusatz: 'Journal und Vorsatz festhalten' },
  ];
}

const tagMinus = (tag: string, n: number): string => { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

/**
 * Rein (getestet; Gegenprüfung 18.12., Punkt 2): die Familien-Zahlen NUR aus der Sicht der auslösenden Person — über die EINE Filterstelle
 * `familieFuerPerson` (lib/familie/logik.ts: „nur ich“-Einträge der anderen Person fallen weg, Reveal der Paar-Listen). Archiviertes zählt nie.
 * Gezählt wird nie roh über den Bestand.
 */
export function wrFamilieZahlen(roh: import('@/lib/familie/typen').Familie, person: string, heute: string,
  sicht: (f: import('@/lib/familie/typen').Familie, p: string) => import('@/lib/familie/typen').Familie): Pick<WrZahlen, 'vereinbarungen' | 'datesWar' | 'datesKommt'> {
  const s = sicht(roh, person);
  const von = tagMinus(heute, WR.tage - 1);
  const bis = tagMinus(heute, -WR.tage);
  const dates = (s.dates ?? []).filter(d => !d.archiviertAm);
  return {
    vereinbarungen: (s.vereinbarungen ?? []).filter(v => !v.archiviertAm && v.status === 'offen').length,
    datesWar: dates.filter(d => d.status === 'stattgefunden' && d.datum >= von && d.datum <= heute).length,
    datesKommt: dates.filter(d => d.status === 'geplant' && d.datum >= heute && d.datum <= bis).length,
  };
}

async function zahlen(person: string, heute: string): Promise<WrZahlen> {
  const z: WrZahlen = { haken: null, routinen: null, vereinbarungen: null, datesWar: null, datesKommt: null, finanzen: false };
  const von = tagMinus(heute, WR.tage - 1);
  try {
    const { gesundheitAnKi } = await import('@/lib/datenschutz/gesundheit-einwilligung');
    if (await gesundheitAnKi(person)) {
      const [{ loadJson }, { speicherFuer }, { routinenSichtbarFuer }, { spaceVonRoutine, erledigtTage }] = await Promise.all([
        import('@/lib/store/local-db'), import('@/lib/manni/raum'), import('@/lib/planung/bereich-sicht-server'), import('@/lib/planung/routinen'),
      ]);
      type R = import('@/lib/planung/typen').Routine;
      const r = (await routinenSichtbarFuer(((await loadJson<{ routinen?: R[] }>('routinen'))?.routinen ?? []).filter(x => x && x.aktiv), person)).filter(x => spaceVonRoutine(x) === 'privat');
      const log = (await loadJson<Record<string, string[]>>(speicherFuer('health-log', person))) ?? {};
      z.routinen = r.length;
      z.haken = r.reduce((n, x) => n + erledigtTage(log, x.id).filter(t => t >= von && t <= heute).length, 0);
    }
  } catch { z.haken = null; z.routinen = null; }
  try {
    // Gegenprüfung 18.12. (Punkt 2): die Zahlen stehen am Schritt und gehen über `lage` an Manni — darum nur mit eingeschaltetem KI-Bereich
    // „Familie“ der Person (die Art prüft den Schalter ihrer Kategorie selbst), nur im Haushalt der Person, nur aus ihrer Sicht.
    const [{ haushaltFuer }, { loadJson }, { familieName }, { familieFuerPerson }, { kiSchalterFuer }] = await Promise.all([
      import('@/lib/finanzen/haushalt/zugriff'), import('@/lib/store/local-db'), import('@/lib/familie/speicher'), import('@/lib/familie/logik'),
      import('@/lib/datenschutz/ki-einstellungen'),
    ]);
    const h = (await kiSchalterFuer(person)).bereiche.familie ? await haushaltFuer(person) : null;
    if (h) {
      const roh = await loadJson<import('@/lib/familie/typen').Familie>(familieName(h.haushalt));
      if (roh) Object.assign(z, wrFamilieZahlen(roh, person, heute, familieFuerPerson));
      else { z.vereinbarungen = 0; z.datesWar = 0; z.datesKommt = 0; }
    }
  } catch { z.vereinbarungen = null; z.datesWar = null; z.datesKommt = null; }
  try {
    const { privatFinanzZugangFuer } = await import('@/lib/finanzen/haushalt/zugriff');
    z.finanzen = !!(await privatFinanzZugangFuer(person));
  } catch { z.finanzen = false; }
  return z;
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const z = await zahlen(start.person, start.heute);
  return { ok: true, titel: `Wochen-Rückblick ${start.heute}`, schritte: wrSchritte(z), daten: { tag: start.heute } satisfies WrDaten };
}

export function wrDaten(a: Pick<Ablauf, 'daten'>): WrDaten {
  const d = a.daten as Partial<WrDaten>;
  return { tag: typeof d.tag === 'string' ? d.tag : '', ...(typeof d.gut === 'string' && d.gut ? { gut: d.gut } : {}), ...(typeof d.vorsatz === 'string' && d.vorsatz ? { vorsatz: d.vorsatz } : {}) };
}

const direkt = (k: AblaufKontext) => !!k.freigegebenVon || !!k.sitzung || !k.fremdGelesen;

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = wrDaten(a);
  if (e.aktion === 'abschliessen') {
    if (!d.gut && !d.vorsatz) return { ok: true, fertig: true, abschlussSchritt: WR_ABSCHLUSS, meldung: 'Wochen-Rückblick abgeschlossen — nichts festzuhalten.' };
    if (!direkt(k)) {
      const { lege } = await import('@/lib/manni/stapel');
      const v = await lege({
        werkzeug: 'ablauf_weiter', gruppe: 'gesundheit', titel: 'Prüfen · Wochen-Rückblick festhalten',
        nachher: `${d.gut ? 'Ein Satz ins Journal' : ''}${d.gut && d.vorsatz ? ' · ' : ''}${d.vorsatz ? 'Vorsatz als private Aufgabe' : ''}.`,
        eingabe: { ablauf: a.id, ...(k.schritt ? { schritt: k.schritt } : {}), aktion: 'abschliessen' }, person: k.person, quelle: 'gespraech', rechte: 'intern', fremdGelesen: true,
      }, { gespraech: 'privat' });
      return { ok: true, schritt: 'wartet_ja', vorschlagId: v.id, zusatz: 'wartet auf dein Ja', meldung: `VORGESCHLAGEN, NICHT FESTGEHALTEN — der Abschluss liegt als Karte ${v.id} im Freigabe-Stapel. Behaupte NICHT, es sei festgehalten.` };
    }
    const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
    const teile: string[] = [];
    if (d.vorsatz) {
      // Wiederholbar: die Aufgaben-Route legt eine offene Aufgabe gleichen Titels nicht doppelt an.
      const r = await innen('/api/tasks/create', 'POST', { title: d.vorsatz, description: 'Vorsatz aus dem Wochen-Rückblick.', space: 'privat', owner: k.person, sichtbarkeit: 'nur-ich', dueDate: tagMinus(k.heute, -WR.tage), priority: 'medium' }, k.person);
      if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Vorsatz nicht angelegt: ${innenFehler(r)}`);
      teile.push(`Vorsatz als private Aufgabe ${String(r.json.id ?? '')}${r.json.duplikat ? ' (gab es schon)' : ''}`);
    }
    if (d.gut) {
      const r = await innen('/api/state/journal', 'PATCH', { datum: d.tag, eintrag: { gut: d.gut } }, k.person);
      if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht ins Journal geschrieben: ${innenFehler(r)}${teile.length ? ` (schon erledigt: ${teile.join(', ')})` : ''}`);
      teile.push(`Journal vom ${d.tag} ergänzt (gut)`);
    }
    return { ok: true, fertig: true, abschlussSchritt: WR_ABSCHLUSS, meldung: `Wochen-Rückblick abgeschlossen: ${teile.join(' · ')}.` };
  }
  const s = a.schritte[a.stelle];
  if (!s || s.id === WR_ABSCHLUSS) return nein(409, 'Alle Schritte sind durch — jetzt nur noch „abschliessen“.');
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'später', meldung: `„${s.titel}“ übersprungen.` };
  if (s.id === 'gut' || s.id === 'vorsatz') {
    if (e.aktion !== 'ergebnis') return nein(400, 'Hier: „ergebnis“ mit notiz (ein Satz der Person) oder „ueberspringen“.');
    const t = text(e.notiz);
    if (!t) return nein(400, 'notiz: ein Satz in den Worten der Person — frag nach, erfinde nichts.');
    if (t.length > WR.satzZeichen) return nein(413, `Höchstens ${WR.satzZeichen} Zeichen (${t.length}) — nichts gekürzt, bitte kürzer.`);
    return { ok: true, schritt: 'fertig', zusatz: 'festgehalten', daten: { ...d, [s.id]: t }, meldung: `„${s.titel}“ festgehalten — geht beim Abschluss ${s.id === 'gut' ? 'ins Journal' : 'als private Aufgabe'} ein.` };
  }
  if (e.aktion !== 'erledigt') return nein(400, 'Hier: „erledigt“ (angesehen) oder „ueberspringen“.');
  return { ok: true, schritt: 'fertig', zusatz: 'angesehen', meldung: `„${s.titel}“ angesehen.` };
}

async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const s = a.schritte[a.stelle];
  if (!s || s.id === WR_ABSCHLUSS) return { ok: true, text: 'Wochen-Rückblick: alle Schritte durch — es fehlt nur noch „abschliessen“ (Journal und Vorsatz).' };
  const wie = s.id === 'gut' || s.id === 'vorsatz' ? 'aktion ergebnis mit notiz (ein Satz der Person)' : 'erledigt, wenn angesehen';
  return { ok: true, text: `Wochen-Rückblick — Schritt ${a.stelle + 1} von ${a.schritte.length}: ${s.titel}${s.zusatz ? ` (${s.zusatz})` : ''}. Möglich: ${wie} · ueberspringen · abschliessen. Kein Rat, keine Deutung.` };
}

export const WOCHEN_RUECKBLICK_PRIVAT_AKTIONEN = ['erledigt', 'ergebnis', 'ueberspringen', 'abschliessen'] as const;

export const WOCHEN_RUECKBLICK_PRIVAT: AblaufArt = {
  art: WOCHEN_RUECKBLICK_PRIVAT_ART,
  bereich: 'privat',
  titel: 'Wochen-Rückblick Privat',
  beschreibung: 'Einmal die Woche: Routinen, Familie, Haushalt ansehen, was gut lief ins Journal, ein Vorsatz als private Aufgabe.',
  aktionen: WOCHEN_RUECKBLICK_PRIVAT_AKTIONEN,
  kategorien: ['gesundheit', 'familie'],
  schritteFuer, weiter, lage,
};
