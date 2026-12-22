// ─── Ablauf-Art „Wiedervorlagen durchgehen“ (22.12., Vertrieb geschärft; Logik der Prozess-Vorlagen V08 + V13) — Bereich Business ─────────────────
// Geparkte Leads, deren Wiedervorlage fällig ist (Status „ruht“, `wiedervorlage` ≤ heute — V08), darunter die aus einem verlorenen Deal (V13,
// `ausVerlorenWiederDran`) zuerst. Dieselbe Rechnung wie die Seite (`leads`), gelesen NUR über `crmSicht`; zuständig ist der Besitzer des Leads
// (ohne bzw. „beide“: jede Person). In `daten` nur Lead-Kennung, Art, Herkunft (verloren/geparkt) und Tage über Fälligkeit.
//   setze        reaktivieren → POST /api/crm/lead `setze` { status: 'kontaktiert' } (der Lead ist wieder in der Runde).
//   entwurf      Nachfass-Mail an den Hauptansprechpartner als Karte (crm_vorschlag `nachricht_entwurf`, nur Text zum Kopieren); der Schritt läuft weiter.
//   parken       weiter parken (neue `wiedervorlage`, optional Grund) — auf der Seite nur von Hand (`VON_HAND`) → hier IMMER Karte, beim Ja `leadParkenOderRaus`.
//   ueberspringen · abschliessen (schreibt nichts).

import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import type { LeadZeile } from '@/lib/crm/leads';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';

export const WIEDERVORLAGE_RUNDE_ART = 'wiedervorlage-runde';
export const WV = { anzahl: 15, anzahlMin: 1, anzahlMax: 40, grundZeichen: 300, entwurfZeichen: 3000, betreffZeichen: 160, abschluss: 'abschluss' } as const;
export const WIEDERVORLAGE_RUNDE_AKTIONEN = ['setze', 'entwurf', 'parken', 'ueberspringen', 'abschliessen'] as const;
const TAG = /^\d{4}-\d{2}-\d{2}$/;

export interface WvEintrag { id: string; art: 'firma' | 'person'; aus: 'verloren' | 'geparkt'; tageUeber: number; kontaktId?: string; ergebnis?: 'reaktiviert' | 'geparkt'; entwurf?: number; entfallen?: boolean }
export interface WvDaten { datum: string; eintraege: WvEintrag[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const tage = (von: string, bis: string) => Math.round((Date.parse(`${bis}T12:00:00Z`) - Date.parse(`${von}T12:00:00Z`)) / 86_400_000);

export function wvDaten(a: Pick<Ablauf, 'daten'>): WvDaten {
  const d = a.daten as Partial<WvDaten>;
  return { datum: typeof d.datum === 'string' ? d.datum : '', eintraege: Array.isArray(d.eintraege) ? (d.eintraege as WvEintrag[]).filter(x => x && typeof x.id === 'string') : [] };
}

/** Ist dieser Lead jetzt eine fällige Wiedervorlage (rein)? Geparkt, Wiedervorlage erreicht, kein offener Deal. */
export const wvFaellig = (z: Pick<LeadZeile, 'status' | 'deal'> & { wiedervorlage?: string }, heute: string) =>
  z.status === 'ruht' && !!z.wiedervorlage && TAG.test(z.wiedervorlage) && z.wiedervorlage <= heute && !z.deal?.offen;

/** Die Runde (rein): fällige Wiedervorlagen der Person, aus verlorenen Deals zuerst, dann die am längsten fälligen; nie eingeschränkte Personen-Leads. */
export function wvRunde(zeilen: readonly LeadZeile[], person: string, eingeschraenkt: ReadonlySet<string>, heute: string, n: number): WvEintrag[] {
  return zeilen
    .filter(z => wvFaellig(z, heute))
    .filter(z => !z.besitzer || z.besitzer === person || z.besitzer === 'beide')
    .filter(z => !(z.art === 'person' && eingeschraenkt.has(z.id)))
    .map(z => {
      const kontaktId = [z.hauptKontaktId, ...z.personen.map(p => p.id)].find(id => !!id && !eingeschraenkt.has(id));
      return { id: z.id, art: z.art === 'firma' ? 'firma' as const : 'person' as const, aus: z.deal?.stufe === 'verloren' ? 'verloren' as const : 'geparkt' as const, tageUeber: Math.max(0, tage(z.wiedervorlage!, heute)), ...(kontaktId ? { kontaktId } : {}) };
    })
    .sort((a, b) => Number(a.aus !== 'verloren') - Number(b.aus !== 'verloren') || b.tageUeber - a.tageUeber || a.id.localeCompare(b.id))
    .slice(0, n);
}

export function wvBilanz(d: Pick<WvDaten, 'eintraege'>) {
  const n = (x: string) => d.eintraege.filter(y => y.ergebnis === x).length;
  return { leads: d.eintraege.length, reaktiviert: n('reaktiviert'), geparkt: n('geparkt'), entwuerfe: d.eintraege.reduce((s, y) => s + (y.entwurf ?? 0), 0), offen: d.eintraege.filter(y => !y.ergebnis && !y.entfallen).length };
}

async function sicht(person: string) {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  return crmSicht(person);
}
const KEIN_CRM = 'Wiedervorlagen durchgehen gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.';
const zielVon = (e: WvEintrag): AblaufSchritt['ziel'] => (e.art === 'firma' ? { seite: 'firma', kennung: e.id } : { seite: 'kontakt', kennung: e.id });

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const roh = start.eingabe.anzahl;
  if (roh !== undefined && roh !== null && (!Number.isInteger(roh) || Number(roh) < WV.anzahlMin || Number(roh) > WV.anzahlMax)) return nein(400, `anzahl ist eine ganze Zahl von ${WV.anzahlMin} bis ${WV.anzahlMax}.`);
  const s = await sicht(start.person);
  if (!s) return nein(403, KEIN_CRM);
  const { leads } = await import('@/lib/crm/leads');
  const eintraege = wvRunde(leads(s.kontakte, s.crm, s.heute), start.person, s.eingeschraenkt, s.heute, typeof roh === 'number' ? roh : WV.anzahl);
  if (!eintraege.length) return nichtsZuTun('Keine Wiedervorlage ist fällig — nichts gestartet.');
  return {
    ok: true,
    schritte: [
      ...eintraege.map((e, i) => ({ id: `w${i + 1}`, titel: `Wiedervorlage ${i + 1}`, zusatz: `${e.aus === 'verloren' ? 'aus verlorenem Deal' : 'geparkt'} · seit ${e.tageUeber} T. fällig`, ziel: zielVon(e) })),
      { id: WV.abschluss, titel: 'Abschluss', zusatz: 'Wiedervorlagen abschließen' },
    ],
    daten: { datum: start.heute, eintraege } as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const s = await sicht(k.person);
  if (!s) return a.schritte;
  const { leads } = await import('@/lib/crm/leads');
  const je = new Map(leads(s.kontakte, s.crm, s.heute).map(z => [z.id, z]));
  const d = wvDaten(a);
  return a.schritte.map((x, i) => {
    const e = d.eintraege[i];
    if (!e || x.id === WV.abschluss) return x;
    if (e.art === 'person' && s.eingeschraenkt.has(e.id)) return { ...x, titel: 'Eingeschränkter Kontakt' };
    const z = je.get(e.id);
    return z ? { ...x, titel: z.name.slice(0, 120) } : x;
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = wvDaten(a);
  const i = a.stelle;
  const x = d.eintraege[i];
  const rest = Math.max(0, d.eintraege.length - i - 1);
  const mit = (patch: Partial<WvEintrag>) => ({ ...d, eintraege: d.eintraege.map((y, j) => (j === i ? { ...y, ...patch } : y)) }) as unknown as Record<string, unknown>;

  if (e.aktion === 'abschliessen') {
    const b = wvBilanz(d);
    return { ok: true, fertig: true, abschlussSchritt: WV.abschluss, daten: { ...a.daten, bilanz: b } as Record<string, unknown>,
      meldung: `Wiedervorlagen abgeschlossen. Bilanz: ${b.leads} Leads — ${b.reaktiviert} reaktiviert, ${b.geparkt} weiter geparkt, ${b.offen} offen geblieben; ${b.entwuerfe} Entwürfe als Karte.` };
  }
  if (!x) return nein(409, 'Alle Wiedervorlagen sind durch — jetzt nur noch „abschliessen“.');
  if (e.lead !== undefined && e.lead !== null && e.lead !== x.id) return nein(409, `Der aktuelle Schritt gehört zu Lead ${x.id} (Schritt ${i + 1}) — nichts geändert.`);
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Wiedervorlage ${i + 1} übersprungen — noch ${rest} offen.` };

  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  const { leads } = await import('@/lib/crm/leads');
  const z = x.art === 'person' && s.eingeschraenkt.has(x.id) ? undefined : leads(s.kontakte, s.crm, s.heute).find(y => y.id === x.id);
  if (!z) return { ok: true, schritt: 'uebersprungen', zusatz: 'Lead nicht mehr da', daten: mit({ entfallen: true }), meldung: `Wiedervorlage ${i + 1} übersprungen: den Lead gibt es so nicht mehr — nichts geändert. Noch ${rest} offen.` };

  if (e.aktion === 'entwurf') {
    const kontakt = x.kontaktId && !s.eingeschraenkt.has(x.kontaktId) ? x.kontaktId : undefined;
    if (!kontakt) return nein(409, 'An diesem Lead hängt keine ansprechbare Person — ein Entwurf braucht eine Person.');
    const t = typeof e.text === 'string' ? e.text.trim() : '';
    if (!t) return nein(400, 'entwurf braucht „text“ (die Nachricht in den Worten, die die Person freigeben soll).');
    if (t.length > WV.entwurfZeichen) return nein(413, `Der Entwurf ist zu lang (höchstens ${WV.entwurfZeichen} Zeichen) — nichts vorbereitet.`);
    const betreff = text(e.betreff);
    if (betreff.length > WV.betreffZeichen) return nein(413, `Der Betreff ist zu lang (höchstens ${WV.betreffZeichen} Zeichen) — nichts vorbereitet.`);
    const { crmVorschlag } = await import('@/lib/manni/crm-vorschlag');
    const { istWerkzeugErgebnis } = await import('@/lib/werkzeuge/vertrag');
    const r = await crmVorschlag({ art: 'nachricht_entwurf', kontakt, kanal: e.kanal === 'linkedin' ? 'linkedin' : 'mail', text: t, ...(betreff ? { betreff } : {}) }, '', k.person, { sicht: 'business', zoe: { fremdGelesen: !!k.fremdGelesen } });
    const id = istWerkzeugErgebnis(r) ? r.vorschlagId : undefined;
    if (!id) return nein(409, `Kein Entwurf vorbereitet (Werbesperre, Kanal-Ampel rot oder Angabe fehlt — ${istWerkzeugErgebnis(r) ? r.klasse ?? 'eingabe' : 'eingabe'}).`);
    return { ok: true, zusatz: 'Entwurf liegt als Karte', daten: mit({ entwurf: (x.entwurf ?? 0) + 1 }), vorschlagId: id,
      meldung: `VORGESCHLAGEN, NICHT VERSENDET — Entwurf zu Lead ${x.id} liegt als Karte ${id} im Freigabe-Stapel. Danach: „setze“ (reaktivieren) oder „parken“.` };
  }

  if (e.aktion === 'parken') {
    const bis = String(e.wiedervorlage ?? '');
    if (!TAG.test(bis) || bis <= k.heute) return nein(400, 'Weiter parken braucht „wiedervorlage“ (JJJJ-MM-TT, nach heute).');
    const grund = text(e.grund);
    if (grund.length > WV.grundZeichen) return nein(413, `Der Grund ist zu lang (höchstens ${WV.grundZeichen} Zeichen) — nichts geändert.`);
    if (brauchtKarte(k, true)) return zugAlsKarte(k, {
      ablaufId: a.id, titel: 'Wiedervorlagen · weiter parken', nachher: `Lead ${x.id}: ruht weiter bis ${bis}.`,
      eingabe: { aktion: 'parken', lead: x.id, wiedervorlage: bis, ...(grund ? { grund } : {}) },
      zusatz: 'Parken wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT GEÄNDERT — Lead ${x.id} weiter parken liegt als Karte ${v} im Freigabe-Stapel.`,
    });
    const { leadParkenOderRaus } = await import('@/lib/crm/lead-parken-server');
    const r = await leadParkenOderRaus({ aktion: 'parken', id: x.id, bis, ...(grund ? { grund } : {}) }, k.person, { art: 'zoe', person: k.person });
    if (!r.ok) return nein(r.status, `Nicht geparkt: ${r.fehler}`);
    return { ok: true, schritt: 'fertig', zusatz: `ruht bis ${bis}`, wirkt: true, daten: mit({ ergebnis: 'geparkt' }), meldung: `Weiter geparkt bis ${bis} — Lead ${x.id}. Noch ${rest} offen.` };
  }

  if (e.aktion !== 'setze') return nein(400, 'Aktion unbekannt.');
  if (z.status !== 'ruht') return { ok: true, schritt: 'fertig', zusatz: 'schon aktiv', daten: mit({ ergebnis: 'reaktiviert' }), meldung: `Lead ${x.id} ist schon wieder aktiv — nichts doppelt. Noch ${rest} offen.` };
  if (brauchtKarte(k)) return zugAlsKarte(k, {
    ablaufId: a.id, titel: 'Wiedervorlagen · reaktivieren', nachher: `Lead ${x.id}: Status „kontaktiert“ — wieder in der Runde.`,
    eingabe: { aktion: 'setze', lead: x.id }, zusatz: 'Reaktivieren wartet auf dein Ja',
    meldung: v => `VORGESCHLAGEN, NICHT GEÄNDERT — Lead ${x.id} reaktivieren liegt als Karte ${v} im Freigabe-Stapel.`,
  });
  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
  const r = await innen('/api/crm/lead', 'POST', { aktion: 'setze', id: x.id, felder: { status: 'kontaktiert' } }, k.person);
  if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht reaktiviert: ${innenFehler(r)}`);
  return { ok: true, schritt: 'fertig', zusatz: 'reaktiviert', wirkt: true, daten: mit({ ergebnis: 'reaktiviert' }), meldung: `Reaktiviert — Lead ${x.id} ist wieder in der Runde. Noch ${rest} offen.` };
}

async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = wvDaten(a);
  const b = wvBilanz(d);
  const stand = `Zähler: ${b.reaktiviert} reaktiviert · ${b.geparkt} weiter geparkt · ${d.eintraege.length} in der Runde`;
  const x = d.eintraege[a.stelle];
  if (!x) return { ok: true, text: `Alle Wiedervorlagen sind durch — es fehlt nur noch „abschliessen“. ${stand}` };
  return { ok: true, text: [
    `Aktuell Wiedervorlage ${a.stelle + 1} von ${d.eintraege.length} · Lead ${x.id} (${x.art}) · ${x.aus === 'verloren' ? 'aus verlorenem Deal' : 'geparkt'} · seit ${x.tageUeber} Tagen fällig${x.kontaktId ? ` · Ansprechpartner ${x.kontaktId}` : ''}`,
    stand,
    'Namen und frühere Gründe sieht die Person auf der Bühne. Aktionen: setze (reaktivieren) · entwurf (text, kanal, betreff — nur Karte) · parken (wiedervorlage, grund — als Karte) · ueberspringen.',
  ].join('\n') };
}

export const WIEDERVORLAGE_RUNDE: AblaufArt = {
  art: WIEDERVORLAGE_RUNDE_ART, bereich: 'business', titel: 'Wiedervorlagen durchgehen',
  beschreibung: 'Die fälligen Wiedervorlagen — geparkte Leads und Leads aus verlorenen Deals — nacheinander: reaktivieren, eine Nachricht als Karte vorbereiten oder weiter parken.',
  aktionen: WIEDERVORLAGE_RUNDE_AKTIONEN, kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
