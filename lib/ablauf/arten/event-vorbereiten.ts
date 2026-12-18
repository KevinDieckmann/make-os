// ─── Ablauf-Art „Event vorbereiten“ (18.12., Vision Control, Paket A3 „Marketing, Netzwerken, Events“) — Bereich Business ─────────────────
// „Lass uns das Event vorbereiten“: ein eigenes, anstehendes Event (Kennung `event` beim Start, sonst das nächste eigene, nicht abgesagte ab heute).
// Gelesen NUR über `crmSicht`. Start friert die OFFENEN Checklisten-Punkte (nur Kennung + Vorlauf) ein — nach Vorlauf geordnet, fällige zuerst — und
// hängt den Schritt „Gäste & Einladung“ an; jeder Schritt öffnet das Event auf der Bühne (`ziel { seite: 'event', kennung }`), am Ende „Abschluss“.
//   erledigt     Checklisten-Punkt abhaken: POST /api/crm/events `punkt` (op `aendern`, erledigt) über `innen()` — dieselbe Regel wie der Haken der Seite
//                (eine Aufgabe zum Punkt zieht die Route mit). Steht er schon erledigt, nichts doppelt. Im Schritt „Gäste & Einladung“: nur weiter.
//   entwurf      Einladung als Text zum Kopieren für EINE Person (crm_vorschlag `einladung_entwurf` mit Kanal-Prüfung „Einladung“) — nur als Karte, nichts wird
//                versendet; der Schritt läuft weiter. Eine Gästeliste schlägt Manni über crm_vorschlag `gaesteliste` vor (ebenfalls Karte).
//   ueberspringen · abschliessen (schreibt nichts).
// Antworten an Manni: nur Kennungen, Vorlauf, Zahlen — kein Punkt-Text, kein Titel, kein Name.

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import type { Event } from '@/lib/crm/typen';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';

export const EVENT_VORBEREITEN_ART = 'event-vorbereiten';
export const EV = { gaeste: 'gaeste', abschluss: 'abschluss', entwurfZeichen: 3000, betreffZeichen: 160, punkteMax: 40 } as const;
export const EVENT_VORBEREITEN_AKTIONEN = ['erledigt', 'entwurf', 'ueberspringen', 'abschliessen'] as const;
const KENNUNG = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,79}$/;

export interface EvPunkt { punktId: string; tageVorher: number; erledigt?: true; entwurf?: number }
export interface EvDaten { datum: string; eventId: string; eventDatum: string; punkte: EvPunkt[]; gaesteEntwurf?: number }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const da = (x: object) => !(x as { geloeschtAm?: string }).geloeschtAm;

export function evDaten(a: Pick<Ablauf, 'daten'>): EvDaten {
  const d = a.daten as Partial<EvDaten>;
  return {
    datum: typeof d.datum === 'string' ? d.datum : '', eventId: typeof d.eventId === 'string' ? d.eventId : '', eventDatum: typeof d.eventDatum === 'string' ? d.eventDatum : '',
    punkte: Array.isArray(d.punkte) ? (d.punkte as EvPunkt[]).filter(x => x && typeof x.punktId === 'string') : [],
    ...(typeof d.gaesteEntwurf === 'number' ? { gaesteEntwurf: d.gaesteEntwurf } : {}),
  };
}

/** Rein (getestet): welches Event — die genannte Kennung (eigen, nicht abgesagt/durchgeführt, ab heute) oder das nächste eigene ab heute. */
export function eventZumVorbereiten(events: readonly Event[], heute: string, wunsch: string | undefined, istBesuch: (e: Event) => boolean): Event | { fehler: string } {
  const passend = (e: Event) => da(e) && e.status !== 'abgesagt' && e.status !== 'durchgefuehrt' && e.datum >= heute;
  if (wunsch) {
    const e = events.find(x => x.id === wunsch && da(x));
    if (!e) return { fehler: `Event ${wunsch} gibt es nicht.` };
    if (!passend(e)) return { fehler: `Event ${wunsch} liegt nicht vor uns (abgesagt, durchgeführt oder vorbei) — für die Nachbereitung gibt es „event-nachbereiten“.` };
    return e;
  }
  const naechstes = events.filter(e => passend(e) && !istBesuch(e)).sort((a, b) => a.datum.localeCompare(b.datum) || a.id.localeCompare(b.id))[0];
  return naechstes ?? { fehler: 'Kein eigenes Event steht an — nichts gestartet. Mit „event“ lässt sich ein bestimmtes wählen (Kennung aus netzwerk_lage).' };
}

/** Rein (getestet): offene Punkte, fällige (Vorlauf erreicht) zuerst, dann nach Vorlauf absteigend. */
export function offenePunkte(e: Pick<Event, 'checkliste' | 'datum'>, heute: string): EvPunkt[] {
  const inTagen = Math.round((Date.parse(`${e.datum}T12:00:00Z`) - Date.parse(`${heute}T12:00:00Z`)) / 864e5);
  return (e.checkliste ?? []).filter(p => !p.erledigt)
    .sort((a, b) => Number(inTagen > a.tageVorher) - Number(inTagen > b.tageVorher) || b.tageVorher - a.tageVorher || a.id.localeCompare(b.id))
    .slice(0, EV.punkteMax)
    .map(p => ({ punktId: p.id, tageVorher: p.tageVorher }));
}

async function sicht(person: string) {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  return crmSicht(person);
}
const KEIN_CRM = 'Event vorbereiten gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.';

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const wunsch = start.eingabe.event;
  if (wunsch !== undefined && wunsch !== null && (typeof wunsch !== 'string' || !KENNUNG.test(wunsch))) return nein(400, 'event ist die Kennung eines Events (event=… aus netzwerk_lage).');
  const s = await sicht(start.person);
  if (!s) return nein(403, KEIN_CRM);
  const { istBesuch } = await import('@/lib/crm/besuche-form');
  const e = eventZumVorbereiten(s.crm.events, s.heute, typeof wunsch === 'string' ? wunsch : undefined, istBesuch);
  if ('fehler' in e) return nein(409, e.fehler);
  const punkte = offenePunkte(e, s.heute);
  const ziel = { seite: 'event', kennung: e.id };
  return {
    ok: true,
    schritte: [
      ...punkte.map((p, i) => ({ id: `p${i + 1}`, titel: `Punkt ${i + 1}`, zusatz: `${p.tageVorher} Tage vorher`, ziel })),
      { id: EV.gaeste, titel: 'Gäste & Einladung', zusatz: 'Anmeldestand prüfen, Einladungen als Entwurf', ziel },
      { id: EV.abschluss, titel: 'Abschluss', zusatz: 'Vorbereitung abschließen' },
    ],
    daten: { datum: start.heute, eventId: e.id, eventDatum: e.datum, punkte } as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const s = await sicht(k.person);
  if (!s) return a.schritte;
  const d = evDaten(a);
  const e = s.crm.events.find(x => x.id === d.eventId);
  if (!e) return a.schritte;
  const { gaesteZahlen } = await import('@/lib/manni/marketing-lage');
  return a.schritte.map((x, i) => {
    if (x.id === EV.abschluss) return { ...x, titel: `Abschluss · ${e.titel}`.slice(0, 120) };
    if (x.id === EV.gaeste) { const z = gaesteZahlen(e.id, s.crm.teilnahmen); return { ...x, zusatz: `zugesagt ${z.zugesagt} · eingeladen ${z.eingeladen} · vorgemerkt ${z.vorgemerkt}${e.kapazitaet ? ` · Plätze ${e.kapazitaet}` : ''}` }; }
    const p = d.punkte[i];
    const punkt = p ? (e.checkliste ?? []).find(y => y.id === p.punktId) : undefined;
    return punkt ? { ...x, titel: punkt.text.slice(0, 120), zusatz: `${e.titel} · ${punkt.tageVorher} Tage vorher`.slice(0, 200) } : x;
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = evDaten(a);
  const schritt = a.schritte[a.stelle];
  const rest = Math.max(0, a.schritte.length - a.stelle - 2);
  if (e.aktion === 'abschliessen') {
    const n = d.punkte.filter(p => p.erledigt).length;
    const entwuerfe = d.punkte.reduce((s, p) => s + (p.entwurf ?? 0), 0) + (d.gaesteEntwurf ?? 0);
    return { ok: true, fertig: true, abschlussSchritt: EV.abschluss, meldung: `Vorbereitung von event=${d.eventId} abgeschlossen: ${n} von ${d.punkte.length} Punkten abgehakt, ${entwuerfe} Einladungs-Entwürfe als Karte.` };
  }
  if (!schritt || schritt.id === EV.abschluss) return nein(409, 'Alle Schritte sind durch — jetzt nur noch „abschliessen“.');
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Schritt ${a.stelle + 1} übersprungen — noch ${rest} offen.` };
  const imGaeste = schritt.id === EV.gaeste;
  const p = imGaeste ? undefined : d.punkte[a.stelle];
  if (!imGaeste && !p) return nein(409, 'Dieser Schritt ist kein Punkt der Checkliste.');
  if (p && e.punkt !== undefined && e.punkt !== null && e.punkt !== p.punktId) return nein(409, `Der aktuelle Punkt ist ${p.punktId} (Schritt ${a.stelle + 1}) — nichts geändert.`);

  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  const ev = s.crm.events.find(x => x.id === d.eventId && da(x));
  if (!ev) return nein(404, `Event ${d.eventId} gibt es nicht mehr — „abbrechen“ beendet den Ablauf.`);

  if (e.aktion === 'entwurf') {
    const kid = typeof e.kontakt === 'string' ? e.kontakt : '';
    if (!KENNUNG.test(kid)) return nein(400, 'entwurf braucht „kontakt“ (Kennung der Person, die eingeladen werden soll) und „text“.');
    const t = typeof e.text === 'string' ? e.text.trim() : '';
    if (!t) return nein(400, 'entwurf braucht „text“ (die Einladung in den Worten, die die Person freigeben soll).');
    if (t.length > EV.entwurfZeichen) return nein(413, `Der Entwurf ist zu lang (höchstens ${EV.entwurfZeichen} Zeichen) — nichts vorbereitet.`);
    const betreff = text(e.betreff);
    if (betreff.length > EV.betreffZeichen) return nein(413, `Der Betreff ist zu lang (höchstens ${EV.betreffZeichen} Zeichen) — nichts vorbereitet.`);
    const { crmVorschlag } = await import('@/lib/manni/crm-vorschlag');
    const { istWerkzeugErgebnis } = await import('@/lib/werkzeuge/vertrag');
    const r = await crmVorschlag({ art: 'einladung_entwurf', kontakt: kid, event: ev.id, text: t, ...(betreff ? { betreff } : {}) }, '', k.person, { sicht: 'business', zoe: { fremdGelesen: !!k.fremdGelesen } });
    const id = istWerkzeugErgebnis(r) ? r.vorschlagId : undefined;
    if (!id) return nein(409, `Keine Einladung vorbereitet (Werbesperre, keine Grundlage für eine Einladung oder Angabe fehlt — ${istWerkzeugErgebnis(r) ? r.klasse ?? 'eingabe' : 'eingabe'}).`);
    const daten = imGaeste ? { ...d, gaesteEntwurf: (d.gaesteEntwurf ?? 0) + 1 } : { ...d, punkte: d.punkte.map((x, j) => (j === a.stelle ? { ...x, entwurf: (x.entwurf ?? 0) + 1 } : x)) };
    return { ok: true, zusatz: 'Einladung liegt als Karte', daten: daten as unknown as Record<string, unknown>, vorschlagId: id, meldung: `VORGESCHLAGEN, NICHT VERSENDET — Einladung an ${kid} zu event=${ev.id} liegt als Karte ${id} im Freigabe-Stapel (nur Text zum Kopieren). Der Schritt läuft weiter.` };
  }

  if (e.aktion !== 'erledigt') return nein(400, 'Aktion unbekannt.');
  if (imGaeste) return { ok: true, schritt: 'fertig', zusatz: 'Gäste geprüft', meldung: `Gäste & Einladung durch — es fehlt nur noch „abschliessen“.` };
  const punkt = (ev.checkliste ?? []).find(x => x.id === p!.punktId);
  if (!punkt) return { ok: true, schritt: 'uebersprungen', zusatz: 'Punkt gibt es nicht mehr', meldung: `Punkt ${p!.punktId} steht nicht mehr in der Checkliste — übersprungen.` };
  const nachher = { ...d, punkte: d.punkte.map((x, j) => (j === a.stelle ? { ...x, erledigt: true as const } : x)) } as unknown as Record<string, unknown>;
  if (punkt.erledigt) return { ok: true, schritt: 'fertig', zusatz: 'war schon erledigt', daten: nachher, meldung: `Punkt ${p!.punktId} war schon erledigt — nichts doppelt. Noch ${rest} offen.` };
  if (brauchtKarte(k)) return zugAlsKarte(k, {
    ablaufId: a.id, titel: 'Event vorbereiten · Punkt abhaken', nachher: `Checklisten-Punkt ${p!.punktId} an event=${ev.id} als erledigt.`, eingabe: { aktion: 'erledigt', punkt: p!.punktId },
    zusatz: 'Abhaken wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT ABGEHAKT — Punkt ${p!.punktId} liegt als Karte ${v} im Freigabe-Stapel.`,
  });
  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
  const r = await innen('/api/crm/events', 'POST', { aktion: 'punkt', eventId: ev.id, aenderung: { op: 'aendern', id: punkt.id, felder: { erledigt: true } } }, k.person);
  if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht abgehakt: ${innenFehler(r)}`);
  return { ok: true, schritt: 'fertig', zusatz: 'erledigt', daten: nachher, meldung: `Abgehakt — Punkt ${p!.punktId} an event=${ev.id}. Noch ${rest} offen.` };
}

/** Lage für Manni — Kennungen, Vorlauf, Zähler; kein Punkt-Text, kein Titel. */
async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = evDaten(a);
  const schritt = a.schritte[a.stelle];
  const inTagen = d.eventDatum && d.datum ? Math.round((Date.parse(`${d.eventDatum}T12:00:00Z`) - Date.parse(`${d.datum}T12:00:00Z`)) / 864e5) : null;
  const kopf = `event=${d.eventId} am ${d.eventDatum}${inTagen !== null ? ` (beim Start in ${inTagen} Tagen)` : ''} · ${d.punkte.filter(p => p.erledigt).length} von ${d.punkte.length} offenen Punkten abgehakt`;
  if (!schritt || schritt.id === EV.abschluss) return { ok: true, text: `${kopf}\nAlle Schritte sind durch — es fehlt nur noch „abschliessen“.` };
  if (schritt.id === EV.gaeste) return { ok: true, text: `${kopf}\nAktuell: Gäste & Einladung. Den Anmeldestand sieht die Person auf der Bühne (Zahlen auch in netzwerk_lage). Aktionen: entwurf (kontakt, text, betreff — Einladung nur als Karte) · erledigt (weiter) · ueberspringen. Eine Gästeliste schlägst du über crm_vorschlag gaesteliste vor.` };
  const p = d.punkte[a.stelle];
  return { ok: true, text: `${kopf}\nAktuell Punkt ${a.stelle + 1} von ${d.punkte.length} · punkt=${p?.punktId} · ${p?.tageVorher} Tage vorher. Den Text des Punkts sieht die Person auf der Bühne. Aktionen: erledigt (abhaken) · entwurf (kontakt, text — Einladung als Karte) · ueberspringen.` };
}

export const EVENT_VORBEREITEN: AblaufArt = {
  art: EVENT_VORBEREITEN_ART, bereich: 'business', titel: 'Event vorbereiten',
  beschreibung: 'Ein eigenes anstehendes Event (Kennung „event“, sonst das nächste) Schritt für Schritt: offene Checklisten-Punkte abhaken (fällige zuerst), dann Gäste & Einladung — Einladungen nur als Entwurf zum Kopieren (Karte), nichts wird versendet.',
  aktionen: EVENT_VORBEREITEN_AKTIONEN, kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
