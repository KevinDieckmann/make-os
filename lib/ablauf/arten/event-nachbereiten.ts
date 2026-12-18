// ─── Ablauf-Art „Event nachbereiten“ (18.12., Vision Control, Paket A3 „Marketing, Netzwerken, Events“) — Bereich Business ─────────────────
// „Lass uns das Event nachbereiten“: ein vergangenes Event (Kennung `event` beim Start, sonst das jüngste der letzten 30 Tage mit Gästen, die da waren und
// noch nicht nachgefasst sind). Gelesen NUR über `crmSicht` (Gäste mit eingeschränktem Kontakt fehlen ganz). Start friert je Gast nur Teilnahme- und
// Kontakt-Kennung ein; je Gast ein Schritt mit `ziel { seite: 'kontakt', kennung }`, am Ende „Abschluss“.
//   ergebnis     Gast nachgefasst: POST /api/crm/events `nachfassen` über `innen()` (dieselbe Regel wie der Knopf der Event-Seite: nachgefasst am Gast, offene
//                Event-Follow-ups erledigt, bei Gespräch/Termin Lead-Hebung). ergebnis gespraech · termin · kein_bedarf (= erledigt) bzw. ohne Angabe erledigt.
//                Mit `naechster` legt die Art danach ein Follow-up am Kontakt an (Quelle `event`, Bezug Event) — die Follow-ups des Events.
//   verschieben  später nachfassen: Follow-up am Gast (Quelle `event`) am Tag `faellig`, der Gast bleibt „nicht nachgefasst“.
//   entwurf      Danke-Nachricht als Text zum Kopieren (crm_vorschlag `danke_entwurf`) — nur als Karte, nichts wird versendet; der Schritt läuft weiter.
//   ueberspringen · abschliessen (optional `gelernt`: eigene Notiz „Nachbereitung …“ an das Event über PATCH /api/crm/bestand, mit Stand).
// Neue Kontakte vom Abend erfasst die Person auf der Event-Seite (Erfassen) — die Art legt keine Kontakte an. Nach fremdem Text wird jede Wirkung Karte.

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import type { Event, Teilnahme } from '@/lib/crm/typen';
import { anzeigename } from '@/lib/make-one/crm';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';

export const EVENT_NACHBEREITEN_ART = 'event-nachbereiten';
export const EN = { abschluss: 'abschluss', tageZurueck: 30, gaesteMax: 40, naechsterZeichen: 300, entwurfZeichen: 3000, betreffZeichen: 160, gelerntZeichen: 600, notizGesamt: 3000 } as const;
export const EVENT_NACHBEREITEN_AKTIONEN = ['ergebnis', 'verschieben', 'entwurf', 'ueberspringen', 'abschliessen'] as const;
const KENNUNG = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,79}$/;
const TAG = /^\d{4}-\d{2}-\d{2}$/;

export interface EnGast { teilnahmeId: string; kontaktId: string; ergebnis?: string; spaeter?: string; entwurf?: number }
export interface EnDaten { datum: string; eventId: string; eventDatum: string; gaeste: EnGast[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const da = (x: object) => !(x as { geloeschtAm?: string }).geloeschtAm;

export function enDaten(a: Pick<Ablauf, 'daten'>): EnDaten {
  const d = a.daten as Partial<EnDaten>;
  return {
    datum: typeof d.datum === 'string' ? d.datum : '', eventId: typeof d.eventId === 'string' ? d.eventId : '', eventDatum: typeof d.eventDatum === 'string' ? d.eventDatum : '',
    gaeste: Array.isArray(d.gaeste) ? (d.gaeste as EnGast[]).filter(x => x && typeof x.teilnahmeId === 'string' && typeof x.kontaktId === 'string') : [],
  };
}

/** Rein (getestet): die nachzufassenden Gäste eines Events — da gewesen, nicht nachgefasst, nicht bewusst ausgelassen, nicht eingeschränkt. */
export function nachzufassendeGaeste(eventId: string, teilnahmen: readonly Teilnahme[], eingeschraenkt: ReadonlySet<string>): EnGast[] {
  return teilnahmen
    .filter(t => t.eventId === eventId && da(t) && t.status === 'da' && !t.followUpAm && !t.nachfassenVerzichtet && !eingeschraenkt.has(t.kontaktId))
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, EN.gaesteMax)
    .map(t => ({ teilnahmeId: t.id, kontaktId: t.kontaktId }));
}

/** Rein (getestet): welches Event — die genannte Kennung (schon vorbei) oder das jüngste der letzten 30 Tage mit Nachzufassenden. */
export function eventZumNachbereiten(events: readonly Event[], teilnahmen: readonly Teilnahme[], heute: string, wunsch: string | undefined, eingeschraenkt: ReadonlySet<string>): Event | { fehler: string } {
  if (wunsch) {
    const e = events.find(x => x.id === wunsch && da(x));
    if (!e) return { fehler: `Event ${wunsch} gibt es nicht.` };
    if (e.datum > heute || e.status === 'abgesagt') return { fehler: `Event ${wunsch} liegt noch vor uns oder ist abgesagt — für die Vorbereitung gibt es „event-vorbereiten“.` };
    return e;
  }
  const ab = new Date(Date.parse(`${heute}T12:00:00Z`) - EN.tageZurueck * 864e5).toISOString().slice(0, 10);
  const e = events.filter(x => da(x) && x.status !== 'abgesagt' && x.datum <= heute && x.datum >= ab && nachzufassendeGaeste(x.id, teilnahmen, eingeschraenkt).length)
    .sort((a, b) => b.datum.localeCompare(a.datum) || a.id.localeCompare(b.id))[0];
  return e ?? { fehler: `In den letzten ${EN.tageZurueck} Tagen ist bei keinem Event jemand nachzufassen — nichts gestartet. Mit „event“ lässt sich ein bestimmtes wählen.` };
}

async function sicht(person: string) {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  return crmSicht(person);
}
const KEIN_CRM = 'Event nachbereiten gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.';

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const wunsch = start.eingabe.event;
  if (wunsch !== undefined && wunsch !== null && (typeof wunsch !== 'string' || !KENNUNG.test(wunsch))) return nein(400, 'event ist die Kennung eines Events (event=… aus netzwerk_lage).');
  const s = await sicht(start.person);
  if (!s) return nein(403, KEIN_CRM);
  const e = eventZumNachbereiten(s.crm.events, s.crm.teilnahmen, s.heute, typeof wunsch === 'string' ? wunsch : undefined, s.eingeschraenkt);
  if ('fehler' in e) return nein(409, e.fehler);
  const gaeste = nachzufassendeGaeste(e.id, s.crm.teilnahmen, s.eingeschraenkt);
  if (!gaeste.length) return nein(409, `Bei event=${e.id} ist niemand nachzufassen (alle nachgefasst oder niemand als „da“ vermerkt) — nichts gestartet.`);
  return {
    ok: true,
    schritte: [
      ...gaeste.map((g, i) => ({ id: `g${i + 1}`, titel: `Gast ${i + 1}`, zusatz: 'nachfassen', ziel: { seite: 'kontakt', kennung: g.kontaktId } })),
      { id: EN.abschluss, titel: 'Abschluss', zusatz: 'Nachbereitung abschließen', ziel: { seite: 'event', kennung: e.id } },
    ],
    daten: { datum: start.heute, eventId: e.id, eventDatum: e.datum, gaeste } as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const s = await sicht(k.person);
  if (!s) return a.schritte;
  const d = enDaten(a);
  const e = s.crm.events.find(x => x.id === d.eventId);
  return a.schritte.map((x, i) => {
    if (x.id === EN.abschluss) return e ? { ...x, titel: `Abschluss · ${e.titel}`.slice(0, 120) } : x;
    const g = d.gaeste[i];
    if (!g) return x;
    if (s.eingeschraenkt.has(g.kontaktId)) return { ...x, titel: 'Eingeschränkter Kontakt' };
    const kt = s.kontakt(g.kontaktId);
    return { ...x, titel: (kt ? anzeigename(kt) : x.titel).slice(0, 120), zusatz: [e?.titel, kt?.firma].filter(Boolean).join(' · ').slice(0, 200) || x.zusatz };
  });
}

const mitGast = (d: EnDaten, i: number, x: Partial<EnGast>) => ({ ...d, gaeste: d.gaeste.map((y, j) => (j === i ? { ...y, ...x } : y)) }) as unknown as Record<string, unknown>;

async function followupAnlegen(k: AblaufKontext, kontaktId: string, eventId: string, t: string, faellig: string, offene: readonly { status: string; kontaktId?: string; faellig: string; bezug: { art: string; id: string } }[]): Promise<string | null> {
  if (offene.some(f => f.status === 'offen' && f.kontaktId === kontaktId && f.faellig === faellig && f.bezug.art === 'event' && f.bezug.id === eventId)) return null;
  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
  const r = await innen('/api/crm/followup', 'POST', { aktion: 'anlegen', kontaktId, bezug: { art: 'event', id: eventId }, text: t, faellig, quelle: 'event' }, k.person);
  return innenNein(r) ? innenFehler(r) : null;
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = enDaten(a);
  const i = a.stelle;
  const g = d.gaeste[i];
  const rest = Math.max(0, d.gaeste.length - i - 1);

  if (e.aktion === 'abschliessen') {
    const gelernt = text(e.gelernt);
    if (gelernt.length > EN.gelerntZeichen) return nein(413, `„gelernt“ ist zu lang (höchstens ${EN.gelerntZeichen} Zeichen) — nichts abgeschlossen.`);
    let notiz = '';
    if (gelernt) {
      const s = await sicht(k.person);
      if (!s) return nein(403, KEIN_CRM);
      const ev = s.crm.events.find(x => x.id === d.eventId && da(x));
      if (ev) {
        const zeile = `${k.heute} · Nachbereitung: ${gelernt}`;
        const alt = ev.notiz ?? '';
        if (!alt.split('\n').includes(zeile)) {
          const neu = alt ? `${alt}\n${zeile}` : zeile;
          if (neu.length > EN.notizGesamt) return nein(413, `Die Notiz des Events wäre zu lang (${neu.length} von höchstens ${EN.notizGesamt} Zeichen) — nichts abgeschlossen. Kürzer fassen oder ohne „gelernt“ abschließen.`);
          if (brauchtKarte(k)) return zugAlsKarte(k, {
            ablaufId: a.id, titel: 'Event nachbereiten · abschließen', nachher: `Nachbereitung als Notiz an event=${ev.id}; der Ablauf endet.`, eingabe: { aktion: 'abschliessen', gelernt },
            zusatz: 'Abschluss wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT GESPEICHERT — Abschluss mit Notiz an event=${ev.id} liegt als Karte ${v} im Freigabe-Stapel.`,
          });
          const { standVon } = await import('@/lib/crm/crm-stand');
          const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
          const r = await innen('/api/crm/bestand', 'PATCH', { ops: [{ liste: 'events', op: 'teil', id: ev.id, felder: { notiz: neu }, stand: standVon(ev) }] }, k.person);
          if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Notiz nicht gespeichert: ${innenFehler(r)}`);
        }
        notiz = ' Die Nachbereitung steht als Notiz am Event.';
      }
    }
    const n = (x: string) => d.gaeste.filter(y => y.ergebnis === x).length;
    const nachgefasst = d.gaeste.filter(y => y.ergebnis).length;
    return { ok: true, fertig: true, abschlussSchritt: EN.abschluss, meldung: `Nachbereitung von event=${d.eventId} abgeschlossen: ${d.gaeste.length} Gäste — ${nachgefasst} nachgefasst (${n('gespraech')} Gespräche, ${n('termin')} Termine), ${d.gaeste.filter(y => y.spaeter).length} für später vorgemerkt.${notiz}` };
  }
  if (!g) return nein(409, 'Alle Gäste sind durch — jetzt nur noch „abschliessen“ (optional mit „gelernt“).');
  if (e.kontakt !== undefined && e.kontakt !== null && e.kontakt !== g.kontaktId) return nein(409, `Der aktuelle Gast ist ${g.kontaktId} (Schritt ${i + 1}) — nichts geändert.`);
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Gast ${i + 1} übersprungen — noch ${rest} offen.` };

  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  if (!s.kontakt(g.kontaktId)) {
    const grund = s.eingeschraenkt.has(g.kontaktId) ? 'Verarbeitung eingeschränkt (Art. 18)' : 'Kontakt gibt es nicht mehr';
    return { ok: true, schritt: 'uebersprungen', zusatz: grund, meldung: `Gast ${i + 1} übersprungen: ${grund} — nichts geändert.` };
  }
  const t = s.crm.teilnahmen.find(x => x.id === g.teilnahmeId);

  if (e.aktion === 'entwurf') {
    const inhalt = typeof e.text === 'string' ? e.text.trim() : '';
    if (!inhalt) return nein(400, 'entwurf braucht „text“ (die Danke-Nachricht in den Worten, die die Person freigeben soll).');
    if (inhalt.length > EN.entwurfZeichen) return nein(413, `Der Entwurf ist zu lang (höchstens ${EN.entwurfZeichen} Zeichen) — nichts vorbereitet.`);
    const betreff = text(e.betreff);
    if (betreff.length > EN.betreffZeichen) return nein(413, `Der Betreff ist zu lang (höchstens ${EN.betreffZeichen} Zeichen) — nichts vorbereitet.`);
    const { crmVorschlag } = await import('@/lib/manni/crm-vorschlag');
    const { istWerkzeugErgebnis } = await import('@/lib/werkzeuge/vertrag');
    const r = await crmVorschlag({ art: 'danke_entwurf', kontakt: g.kontaktId, kanal: e.kanal === 'linkedin' ? 'linkedin' : 'mail', event: d.eventId, text: inhalt, ...(betreff ? { betreff } : {}) }, '', k.person, { sicht: 'business', zoe: { fremdGelesen: !!k.fremdGelesen } });
    const id = istWerkzeugErgebnis(r) ? r.vorschlagId : undefined;
    if (!id) return nein(409, `Kein Entwurf vorbereitet (Werbesperre, Kanal-Ampel rot oder Angabe fehlt — ${istWerkzeugErgebnis(r) ? r.klasse ?? 'eingabe' : 'eingabe'}).`);
    return { ok: true, zusatz: 'Danke liegt als Karte', daten: mitGast(d, i, { entwurf: (g.entwurf ?? 0) + 1 }), vorschlagId: id, meldung: `VORGESCHLAGEN, NICHT VERSENDET — Danke an ${g.kontaktId} liegt als Karte ${id} im Freigabe-Stapel (nur Text zum Kopieren). Der Gast ist damit noch nicht nachgefasst.` };
  }

  if (e.aktion === 'verschieben') {
    const auf = String(e.faellig ?? '');
    if (!TAG.test(auf)) return nein(400, 'verschieben braucht „faellig“ (JJJJ-MM-TT).');
    if (auf < k.heute) return nein(400, 'Nicht in die Vergangenheit.');
    if (brauchtKarte(k)) return zugAlsKarte(k, {
      ablaufId: a.id, titel: 'Event nachbereiten · später nachfassen', nachher: `Follow-up an ${g.kontaktId} am ${auf} (Bezug event=${d.eventId}).`, eingabe: { aktion: 'verschieben', kontakt: g.kontaktId, faellig: auf },
      zusatz: 'Follow-up wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT ANGELEGT — Follow-up an ${g.kontaktId} am ${auf} liegt als Karte ${v} im Freigabe-Stapel.`,
    });
    const fehler = await followupAnlegen(k, g.kontaktId, d.eventId, 'Nach dem Event nachfassen', auf, s.crm.followups ?? []);
    if (fehler) return nein(400, `Nicht angelegt: ${fehler}`);
    return { ok: true, schritt: 'fertig', zusatz: `später am ${auf}`, daten: mitGast(d, i, { spaeter: auf }), meldung: `Follow-up angelegt — ${g.kontaktId} am ${auf}. Noch ${rest} offen.` };
  }

  if (e.aktion !== 'ergebnis') return nein(400, 'Aktion unbekannt.');
  const roh = e.ergebnis;
  const ergebnis = roh === undefined || roh === null || roh === 'kein_bedarf' ? 'erledigt' : roh === 'gespraech' || roh === 'termin' ? roh : null;
  if (!ergebnis) return nein(400, 'Nachfassen kennt nur gespraech · termin · kein_bedarf (ohne Angabe: erledigt). Nicht erreicht? Dann „verschieben“ mit einem Tag. Eine Werbesperre setzt die Person in der Akte.');
  const nRoh = (e.naechster && typeof e.naechster === 'object' ? e.naechster : null) as { text?: unknown; datum?: unknown } | null;
  const naechster = nRoh ? { text: text(nRoh.text), datum: String(nRoh.datum ?? '') } : null;
  if (naechster && (!naechster.text || !TAG.test(naechster.datum))) return nein(400, 'naechster braucht text und datum (JJJJ-MM-TT).');
  if (naechster && naechster.text.length > EN.naechsterZeichen) return nein(413, `Der nächste Schritt ist zu lang (höchstens ${EN.naechsterZeichen} Zeichen) — nichts festgehalten.`);
  if (naechster && naechster.datum < k.heute) return nein(400, 'Der nächste Schritt liegt in der Vergangenheit.');
  if (brauchtKarte(k)) return zugAlsKarte(k, {
    ablaufId: a.id, titel: 'Event nachbereiten · nachgefasst', nachher: `${g.kontaktId}: nachgefasst (${ergebnis})${naechster ? ` · Follow-up am ${naechster.datum}` : ''}.`,
    eingabe: { aktion: 'ergebnis', kontakt: g.kontaktId, ...(ergebnis !== 'erledigt' ? { ergebnis } : {}), ...(naechster ? { naechster } : {}) },
    zusatz: 'Nachfassen wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT FESTGEHALTEN — ${g.kontaktId} nachgefasst liegt als Karte ${v} im Freigabe-Stapel.`,
  });
  // Schon nachgefasst (Wiederholung nach einem Abbruch oder inzwischen von Hand)? Dann nicht noch einmal.
  if (!t?.followUpAm) {
    const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
    const r = await innen('/api/crm/events', 'POST', { aktion: 'nachfassen', eventId: d.eventId, teilnahmeId: g.teilnahmeId, ergebnis }, k.person);
    if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht festgehalten: ${innenFehler(r)}`);
  }
  if (naechster) {
    const fehler = await followupAnlegen(k, g.kontaktId, d.eventId, naechster.text, naechster.datum, s.crm.followups ?? []);
    if (fehler) return { ok: true, schritt: 'fertig', zusatz: ergebnis, daten: mitGast(d, i, { ergebnis }), meldung: `Nachgefasst — ${g.kontaktId}: ${ergebnis}. Das Follow-up am ${naechster.datum} wurde NICHT angelegt (${fehler}). Noch ${rest} offen.` };
  }
  return { ok: true, schritt: 'fertig', zusatz: ergebnis, daten: mitGast(d, i, { ergebnis }), meldung: `Nachgefasst — ${g.kontaktId}: ${ergebnis}${naechster ? `, Follow-up am ${naechster.datum}` : ''}. Noch ${rest} offen.` };
}

/** Lage für Manni — Kennungen und Zähler; kein Name, kein Titel. */
async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = enDaten(a);
  const kopf = `event=${d.eventId} am ${d.eventDatum} · ${d.gaeste.filter(y => y.ergebnis).length} von ${d.gaeste.length} Gästen nachgefasst · ${d.gaeste.filter(y => y.spaeter).length} für später`;
  const g = d.gaeste[a.stelle];
  if (!g) return { ok: true, text: `${kopf}\nAlle Gäste sind durch — es fehlt nur noch „abschliessen“ (optional „gelernt“: eine eigene Notiz an das Event).` };
  return { ok: true, text: `${kopf}\nAktuell Gast ${a.stelle + 1} von ${d.gaeste.length} · kontakt=${g.kontaktId} · teilnahme=${g.teilnahmeId}. Name und Akte sieht die Person auf der Bühne. Aktionen: ergebnis (gespraech · termin · kein_bedarf; optional naechster mit text und datum → Follow-up) · verschieben (faellig) · entwurf (Danke als Karte: text, kanal, betreff) · ueberspringen.` };
}

export const EVENT_NACHBEREITEN: AblaufArt = {
  art: EVENT_NACHBEREITEN_ART, bereich: 'business', titel: 'Event nachbereiten',
  beschreibung: 'Die Gäste eines vergangenen Events (Kennung „event“, sonst das jüngste mit Offenem), die da waren und noch nicht nachgefasst sind: nachfassen (mit Follow-up als nächstem Schritt), für später vormerken oder ein Danke als Karte vorbereiten; zum Schluss optional eine eigene Notiz an das Event.',
  aktionen: EVENT_NACHBEREITEN_AKTIONEN, kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
