// ─── Prozesse — Auslöser (Etappe B1, 21.10.; ANALYSE_100.md Punkte 31, 32; Entscheidung 21.10.: Webhook „Ja, abgesichert“) ──────────────────────────────
// Ein Prozess startet über einen Auslöser-Knoten (Form `ausloeser`, im ersten Teil der ersten Phase):
//   ereignis   eine Ereignis-Art (= `SkillEreignis`, lib/agenten/typen.ts — keine zweite Liste) + „nur wenn …“ über Felder (lib/prozesse/bedingung.ts).
//              Nur angebundene Arten (lib/ereignisse/arten.ts); Business-Prozesse hören nie auf Privates (`ausloeserPasst`).
//   zeitplan   Rhythmus + Uhrzeit (dieselbe Prüfung wie die Skills, lib/agenten/zeitplan.ts `wiederkehrendPruefen`).
//   datum      „n Tage (bzw. Werktage) vor/nach einem Datum am Fall“ + „nur wenn …“ über die Felder des Falls — Regeln in lib/prozesse/datum-start.ts, gestartet im
//              Takt (lib/prozesse/lauf-server.ts `datumStarten`, Fristen über `fristenLesen`; Punkt 34).
//   hand       von Hand.
//   webhook    eigene Adresse mit eigenem Schlüssel (lib/prozesse/webhook*.ts); das Schema hier sagt, welche Felder angenommen werden — der Rest wird
//              verworfen; alles Eingehende ist fremder Text.
//   loop       nach einem der vorhandenen Loops (app/api/loop/route.ts: morgen · woche · rueckblick) — „nach dem Morgen-Loop“ (Entscheidung 21.10.).
// Rein und client-sicher; Tests: tests/prozesse-ausloeser.test.ts.

import { EREIGNISSE_ANGEBUNDEN, EREIGNISSE_INTERN, EREIGNIS_NAME, istEreignisArt } from '@/lib/ereignisse/arten';
import type { Ereignis } from '@/lib/ereignisse/typen';
import { wiederkehrendPruefen } from '@/lib/agenten/zeitplan-regeln';
import {
  FALL_ARTEN, FELD_KENNUNG, LOOP_ARTEN, PERSON_TAGE, PROZESS_GRENZEN, PROZESS_TEXT, WEBHOOK_FELD_ARTEN,
  type Ausloeser, type AusloeserArt, type Befund, type DatumsFeld, type FallArt, type LoopArt, type PersonTage, type SkillEreignis, type WebhookFeld, type WebhookFeldArt,
} from './definition';
import { wertDef } from './stellschrauben-werte';
import { bedingungenAus, bedingungenTreffen, verknuepfungAus } from './bedingung';
import { KG_FALL_FELDER } from './kundengewinnung/felder';
import { landKurzname } from '@/lib/aufgaben/feiertage';

type O = Record<string, unknown>;
const istObj = (v: unknown): v is O => !!v && typeof v === 'object' && !Array.isArray(v);

/** Wie die Auslöser-Arten heißen. */
export const AUSLOESER_NAME: Readonly<Record<AusloeserArt, string>> = {
  ereignis: 'Ereignis', zeitplan: 'Zeitplan', datum: 'Datum am Fall', hand: 'von Hand', webhook: 'Webhook von außen', loop: 'nach einem Loop', person: 'je Person ab Uhrzeit',
};
/** Wie die Tage des Auslösers „je Person“ heißen. */
export const PERSON_TAGE_NAME: Readonly<Record<PersonTage, string>> = { 'mo-fr': 'Mo–Fr (Feiertage zählen mit)', werktage: `Werktage (Mo–Fr ohne Feiertage ${landKurzname()})`, taeglich: 'täglich' };
/** Wie die Loops heißen. */
export const LOOP_NAME: Readonly<Record<LoopArt, string>> = { morgen: 'Morgen-Loop', woche: 'Wochen-Loop', rueckblick: 'Rückblick' };

/** Ereignis-Arten, die einen Prozess starten dürfen: angebunden (eine Quelle speist sie) und nicht intern. `webhook` startet nur über den Webhook-Auslöser. */
export const PROZESS_EREIGNISSE: readonly SkillEreignis[] = EREIGNISSE_ANGEBUNDEN.filter(a => !EREIGNISSE_INTERN.includes(a));
export const ereignisStartetProzess = (a: SkillEreignis): boolean => PROZESS_EREIGNISSE.includes(a);

// ── Felder für „nur wenn …“ ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface FeldDef { id: string; titel: string; art: 'text' | 'zahl' | 'datum' | 'kennung' | 'ja-nein' }
/** Felder jedes Ereignisses (aus dem Ereignis selbst — nur Kennungen, Art, Quelle, Bereich, Stufe). */
export const EREIGNIS_FELDER: readonly FeldDef[] = [
  { id: 'ereignis.quelle', titel: 'Quelle', art: 'text' },
  { id: 'ereignis.stufe', titel: 'Stufe bzw. Art (Deal, Phase, Hänger, Geliefertes)', art: 'text' },
  { id: 'bezug.kontaktid', titel: 'Kontakt', art: 'kennung' },
  { id: 'bezug.firmaid', titel: 'Firma', art: 'kennung' },
  { id: 'bezug.dealid', titel: 'Deal', art: 'kennung' },
  { id: 'bezug.mandatid', titel: 'Mandat', art: 'kennung' },
  { id: 'bezug.rechnungid', titel: 'Rechnung', art: 'kennung' },
  { id: 'bezug.aufgabeid', titel: 'Aufgabe', art: 'kennung' },
  // C1 (21.10., M3): der Termin als Feld (Termin vorbei, Termin abgesagt) und der Schritt eines Fulfillment-Falls (Fall-Schritt erledigt).
  { id: 'bezug.terminuid', titel: 'Termin', art: 'kennung' },
  { id: 'bezug.knotenid', titel: 'Schritt (Fall)', art: 'kennung' },
  // Kundengewinnung (22.10.): Ereignisse zu Events, Kampagnen, Angeboten und Buchungsseiten (lib/ereignisse/quellen-kundengewinnung.ts).
  { id: 'bezug.eventid', titel: 'Event', art: 'kennung' },
  { id: 'bezug.kampagneid', titel: 'Kampagne', art: 'kennung' },
  { id: 'bezug.angebotid', titel: 'Angebot', art: 'kennung' },
  { id: 'bezug.terminbuchungid', titel: 'Buchung (Buchungsseite)', art: 'kennung' },
  // Prozesse × Fulfillment (22.10.): das Produkt eines gebuchten Zusatzmoduls.
  { id: 'bezug.leistungid', titel: 'Produkt (Zusatzmodul)', art: 'kennung' },
  // Begleit-Prozesse am Fall (22.10., B1): das Paket des Falls und die Bestätigung (F0 …) — „nur für Paket X“ bzw. „nur Bestätigung Y“.
  { id: 'bezug.vorlageid', titel: 'Paket (Fulfillment)', art: 'kennung' },
  { id: 'bezug.freigabeid', titel: 'Bestätigung (Fall)', art: 'kennung' },
];
/** Felder des Falls (der Motor lädt den Fall über die vorhandenen Lesewege, Etappe C) — je Fall-Art. Nie Namen oder Freitext Dritter. */
export const FALL_FELDER: Readonly<Record<FallArt, readonly FeldDef[]>> = {
  lead: [
    { id: 'lead.status', titel: 'Lead-Status', art: 'text' }, { id: 'lead.temperatur', titel: 'Temperatur', art: 'text' },
    { id: 'lead.score', titel: 'Score', art: 'zahl' }, { id: 'lead.bean', titel: 'Kundengruppe (BEAN)', art: 'text' },
    { id: 'lead.herkunft', titel: 'Herkunft', art: 'text' }, { id: 'lead.zustaendig', titel: 'Zuständig', art: 'kennung' },
    { id: 'lead.lifecycle', titel: 'Lifecycle', art: 'text' }, { id: 'lead.sql-bereit', titel: 'SQL-bereit', art: 'ja-nein' },
    { id: 'lead.mql', titel: 'MQL erreicht', art: 'ja-nein' }, { id: 'lead.tage-ohne-kontakt', titel: 'Tage ohne Kontakt', art: 'zahl' },
    // Kundengewinnung (22.10.): Felder der 18 Vorlagen — ein Block in ./kundengewinnung/felder.ts (mit dem Leser, aus dem der Motor den Wert holt).
    ...KG_FALL_FELDER.lead,
  ],
  deal: [
    { id: 'deal.stufe', titel: 'Stufe', art: 'text' }, { id: 'deal.wert', titel: 'Wert', art: 'zahl' },
    { id: 'deal.gesellschaft', titel: 'Gesellschaft', art: 'kennung' }, { id: 'deal.zustaendig', titel: 'Zuständig', art: 'kennung' },
    { id: 'deal.entscheidung', titel: 'Entscheidung bis', art: 'datum' },
    ...KG_FALL_FELDER.deal,
  ],
  mandat: [
    { id: 'mandat.status', titel: 'Status', art: 'text' }, { id: 'mandat.gesellschaft', titel: 'Gesellschaft', art: 'kennung' },
    { id: 'mandat.produkt', titel: 'Produkt', art: 'kennung' }, { id: 'mandat.zustaendig', titel: 'Zuständig', art: 'kennung' },
    // Begleit-Prozesse am Fall (22.10., B1): das Paket und der Status des Fulfillment-Falls (lib/fulfillment/prozesse/server.ts `faelleFuerProzesse`) — ohne Fall fehlen sie.
    { id: 'fall.paket', titel: 'Paket des Falls', art: 'kennung' }, { id: 'fall.status', titel: 'Status des Falls', art: 'text' },
    // Kunden-Begleitung (22.10., B2): die Lage des Falls für die Begleit-Vorlagen — aus derselben Cockpit-Zeile (`faelleFuerProzesse`), ohne Fall fehlen sie.
    { id: 'fall.phase', titel: 'Aktuelle Etappe des Falls (fehlt: keine mehr offen)', art: 'text' }, { id: 'fall.wartet-kunde', titel: 'Punkte, die auf den Kunden warten', art: 'zahl' },
    { id: 'fall.bestaetigung-offen', titel: 'Bestätigung überfällig', art: 'ja-nein' }, { id: 'fall.willkommen-offen', titel: 'Willkommensmail überfällig', art: 'ja-nein' },
    { id: 'fall.report-faellig', titel: 'Report fällig', art: 'ja-nein' }, { id: 'fall.puls-kritisch', titel: 'Kunden-Puls kritisch', art: 'ja-nein' },
    { id: 'fall.puls-gespraech-offen', titel: 'Puls-Gespräch des Fulfillments noch im Stapel', art: 'ja-nein' },
    ...KG_FALL_FELDER.mandat,
  ],
  event: [
    { id: 'event.reihe', titel: 'Reihe', art: 'text' }, { id: 'event.marke', titel: 'Marke', art: 'text' },
    { id: 'event.anmeldung', titel: 'Anmeldung', art: 'text' }, { id: 'event.datum', titel: 'Datum', art: 'datum' },
    ...KG_FALL_FELDER.event,
  ],
  firma: [
    { id: 'firma.bean', titel: 'Kundengruppe (BEAN)', art: 'text' }, { id: 'firma.lead-status', titel: 'Lead-Status', art: 'text' },
    ...KG_FALL_FELDER.firma,
  ],
  // C1 (21.10., M3): Kampagnen-Playbooks als Prozesse.
  kampagne: [
    { id: 'kampagne.status', titel: 'Status', art: 'text' }, { id: 'kampagne.playbook', titel: 'Playbook', art: 'text' }, { id: 'kampagne.kanal', titel: 'Kanal', art: 'text' },
    ...KG_FALL_FELDER.kampagne,
  ],
  keiner: [...KG_FALL_FELDER.keiner],
};
/** Wie ein Feld für Rauten heißt (rein; Ereignis, Fall, Webhook, Agenten-Ausgabe) — Werkstatt und „Schritt testen“ nennen es gleich. */
const FELD_TITEL_ALLE: ReadonlyMap<string, string> = new Map([...EREIGNIS_FELDER, ...Object.values(FALL_FELDER).flat()].map(f => [f.id, f.titel]));
export const feldTitelVon = (id: string): string => FELD_TITEL_ALLE.get(id) ?? (id.startsWith('webhook.') ? `Webhook: ${id.slice(8)}` : id.startsWith('agent.') ? `Agent-Ausgabe: ${id.slice(6)}` : id);

/** Datumsfelder am Fall (Auslöser „Datum“, Warten bis Datum) — je Fall-Art. */
/** `auch` (29.10., Kreislauf): weitere Fall-Arten — eine Rechnung ohne Mandat (Kunde aus der Kartei) läuft als Fall ihrer Firma bzw. ihres Leads. */
export const DATUMS_FELDER: readonly { id: DatumsFeld; titel: string; fall: FallArt; auch?: readonly FallArt[] }[] = [
  { id: 'mandat.kuendigungsfrist', titel: 'Kündigungsfrist des Mandats', fall: 'mandat' },
  { id: 'mandat.review', titel: 'Nächstes Review', fall: 'mandat' },
  { id: 'mandat.start', titel: 'Start des Mandats', fall: 'mandat' },
  { id: 'mandat.ende', titel: 'Ende des Mandats', fall: 'mandat' },
  { id: 'deal.entscheidung', titel: 'Entscheidung bis', fall: 'deal' },
  { id: 'angebot.gueltig-bis', titel: 'Angebot gültig bis', fall: 'deal' },
  { id: 'rechnung.faellig', titel: 'Rechnung fällig', fall: 'mandat', auch: ['firma', 'lead'] },
  { id: 'event.datum', titel: 'Tag des Events', fall: 'event' },
  { id: 'lead.wiedervorlage', titel: 'Wiedervorlage des Leads', fall: 'lead' },
  // Begleit-Prozesse am Fall (22.10., B1): Termin-Vorbereitung n Werktage vorher.
  { id: 'fall.termin', titel: 'Nächster Termin mit dem Kunden (Fulfillment-Fall)', fall: 'mandat' },
];
export const datumsFelderFuer = (fall: FallArt): readonly DatumsFeld[] => DATUMS_FELDER.filter(d => d.fall === fall || d.auch?.includes(fall)).map(d => d.id);

/** Webhook-Felder heißen im Lauf `webhook.<id>`. */
export const webhookFeldSchluessel = (id: string): string => `webhook.${id}`;

/** Welche Felder ein Auslöser in „nur wenn …“ nennen darf (rein). */
export function ausloeserFelder(a: Ausloeser | { art: AusloeserArt; felder?: readonly WebhookFeld[] }, fall: FallArt): string[] {
  if (a.art === 'webhook') return (a.felder ?? []).map(f => webhookFeldSchluessel(f.id));
  if (a.art === 'ereignis') return [...EREIGNIS_FELDER, ...FALL_FELDER[fall]].map(f => f.id);
  // Datum am Fall (22.10.): „nur wenn …“ über die Felder des Falls (z. B. nur besuchte Events, nur ruhende Leads).
  if (a.art === 'datum') return FALL_FELDER[fall].map(f => f.id);
  return [];
}

// ── Prüfen (Eingaben aus der Werkstatt) ────────────────────────────────────────────────────────────────────────────────────────────────────────────

const UHRZEIT = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Das Schema eines Webhooks säubern und prüfen (rein): eindeutige Feld-Kennungen, bekannte Arten, Auswahl mit Optionen, Textlänge, Anzahl. */
export function webhookFelderAus(roh: unknown): { felder: WebhookFeld[]; befunde: Befund[] } {
  const befunde: Befund[] = [];
  if (roh === undefined || roh === null) return { felder: [], befunde };
  if (!Array.isArray(roh)) return { felder: [], befunde: [{ stufe: 'fehler', text: 'Webhook-Felder: als Liste.' }] };
  if (roh.length > PROZESS_GRENZEN.webhookFelder) befunde.push({ stufe: 'fehler', text: `Webhook: höchstens ${PROZESS_GRENZEN.webhookFelder} Felder (jetzt ${roh.length}).` });
  const felder: WebhookFeld[] = [];
  const ids = new Set<string>();
  roh.forEach((x, i) => {
    const nr = `Webhook-Feld ${i + 1}`;
    if (!istObj(x)) { befunde.push({ stufe: 'fehler', text: `${nr}: unlesbar.` }); return; }
    const id = typeof x.id === 'string' ? x.id.trim() : '';
    if (!FELD_KENNUNG.test(id)) { befunde.push({ stufe: 'fehler', text: `${nr}: Kennung aus a–z, 0–9, Punkt, Bindestrich oder Unterstrich.` }); return; }
    if (ids.has(id)) { befunde.push({ stufe: 'fehler', text: `${nr}: „${id}“ gibt es schon.` }); return; }
    const art = (WEBHOOK_FELD_ARTEN as readonly string[]).includes(x.art as string) ? x.art as WebhookFeldArt : null;
    if (!art) { befunde.push({ stufe: 'fehler', text: `${nr}: Art ${WEBHOOK_FELD_ARTEN.join(', ')}.` }); return; }
    ids.add(id);
    const f: WebhookFeld = { id, art };
    if (x.pflicht === true) f.pflicht = true;
    if (art === 'auswahl') {
      const o = Array.isArray(x.optionen) ? Array.from(new Set(x.optionen.filter((y): y is string => typeof y === 'string' && !!y.trim()).map(y => y.trim()))) : [];
      if (!o.length) { befunde.push({ stufe: 'fehler', text: `${nr}: eine Auswahl braucht Optionen.` }); return; }
      if (o.length > PROZESS_GRENZEN.optionen || o.some(y => y.length > PROZESS_TEXT.feldText)) { befunde.push({ stufe: 'fehler', text: `${nr}: höchstens ${PROZESS_GRENZEN.optionen} kurze Optionen.` }); return; }
      f.optionen = o;
    }
    if (art === 'text' && x.max !== undefined) {
      const m = x.max;
      if (typeof m !== 'number' || !Number.isInteger(m) || m < 1 || m > PROZESS_TEXT.webhookText) { befunde.push({ stufe: 'fehler', text: `${nr}: Länge 1 bis ${PROZESS_TEXT.webhookText} Zeichen.` }); return; }
      f.max = m;
    }
    felder.push(f);
  });
  return { felder, befunde };
}

/**
 * Welche Fälle ein Ereignis tragen kann (rein; R2-2 Fund 2) — nur für Arten, deren Bezug fest ist. Ein Auslöser „Ereignis“, dessen Fall-Art hier nicht
 * steht, startet nie: die Werkstatt meldet es (`ausloeserAus`). „ohne Fall“ passt immer.
 */
export const EREIGNIS_FAELLE: Partial<Record<SkillEreignis, readonly FallArt[]>> = {
  'kampagne-aktiv': ['kampagne'], 'kampagnen-ergebnis': ['kampagne', 'lead', 'firma'],
  'event-vorbei': ['event'], 'event-status': ['event'],
  'buchung-angefragt': ['lead'], 'buchung-bestaetigt': ['lead', 'firma'],
};
export const ereignisTraegtFall = (e: SkillEreignis, fall: FallArt): boolean => fall === 'keiner' || !EREIGNIS_FAELLE[e] || EREIGNIS_FAELLE[e]!.includes(fall);

/**
 * Einen Auslöser säubern und prüfen (rein). `fehler` = unlesbar (nicht speicherbar), `offen` = unvollständig (Entwurf ja, Veröffentlichen nein).
 * Ohne brauchbare Art: kein Auslöser (null) und ein Befund.
 */
export function ausloeserAus(roh: unknown, fall: FallArt, knotenId?: string): { ausloeser: Ausloeser | null; befunde: Befund[] } {
  const b = (stufe: Befund['stufe'], text: string): Befund => ({ stufe, text, ...(knotenId ? { knotenId } : {}) });
  if (!istObj(roh)) return { ausloeser: null, befunde: [b('offen', 'Auslöser: wähle Ereignis, Zeitplan, Datum, von Hand, Webhook, Loop oder je Person.')] };
  switch (roh.art) {
    case 'hand': return { ausloeser: { art: 'hand' }, befunde: [] };
    case 'zeitplan': {
      const w = wiederkehrendPruefen(roh);
      return w.ok ? { ausloeser: { art: 'zeitplan', ...w.wert }, befunde: [] } : { ausloeser: null, befunde: [b(w.status === 413 ? 'fehler' : 'offen', `Zeitplan: ${w.fehler}`)] };
    }
    case 'ereignis': {
      if (!istEreignisArt(roh.ereignis)) return { ausloeser: null, befunde: [b('offen', 'Ereignis: welches?')] };
      const e = roh.ereignis as SkillEreignis;
      const { bedingungen, befunde } = bedingungenAus(roh.bedingungen, ausloeserFelder({ art: 'ereignis' }, fall), 'Nur wenn');
      const v = verknuepfungAus(roh.verknuepfung);
      const raus: Befund[] = befunde.map(x => ({ ...x, feld: 'bedingungen', ...(knotenId ? { knotenId } : {}) }));
      if (!ereignisStartetProzess(e)) raus.push(b('offen', `„${EREIGNIS_NAME[e]}“ startet keinen Prozess${EREIGNISSE_INTERN.includes(e) ? '' : ' — noch nicht angebunden'}.`));
      // R2-2 Fund 2: Ereignis und Fall-Art passen nie zusammen → der Prozess startet nie (vorher still).
      else if (!ereignisTraegtFall(e, fall)) raus.push(b('offen', `„${EREIGNIS_NAME[e]}“ trägt keinen Fall der Art „${FALL_ARTEN.find(x => x.id === fall)?.titel ?? fall}“ — so startet der Prozess nie. Fall-Art ändern oder ein anderes Ereignis wählen.`));
      return { ausloeser: { art: 'ereignis', ereignis: e, ...(bedingungen.length ? { bedingungen } : {}), ...(v && bedingungen.length > 1 ? { verknuepfung: v } : {}) }, befunde: raus };
    }
    case 'datum': {
      const erlaubt = datumsFelderFuer(fall);
      const feld = roh.feld as DatumsFeld;
      const raus: Befund[] = [];
      if (!erlaubt.includes(feld)) raus.push(b('offen', erlaubt.length ? `Datum: eines von ${DATUMS_FELDER.filter(d => erlaubt.includes(d.id)).map(d => d.titel).join(', ')}.` : 'Datum am Fall gibt es nur mit einem Fall (Lead, Deal, Mandat, Event).'));
      const vt = roh.versatzTage;
      const versatz = typeof vt === 'number' && Number.isInteger(vt) && Math.abs(vt) <= 365 ? vt : null;
      if (versatz === null) raus.push(b('offen', 'Datum: Versatz in ganzen Tagen (−365 bis 365).'));
      const uhr = typeof roh.uhrzeit === 'string' && UHRZEIT.test(roh.uhrzeit) ? roh.uhrzeit : undefined;
      if (roh.uhrzeit !== undefined && roh.uhrzeit !== null && !uhr) raus.push({ ...b('fehler', 'Datum: Uhrzeit als „HH:MM“.'), feld: 'uhrzeit', nurWert: true });
      if (raus.length) return { ausloeser: null, befunde: raus };
      const { bedingungen, befunde } = bedingungenAus(roh.bedingungen, ausloeserFelder({ art: 'datum' }, fall), 'Nur wenn');
      const v = verknuepfungAus(roh.verknuepfung);
      return {
        ausloeser: { art: 'datum', feld, versatzTage: versatz!, ...(roh.werktage === true ? { werktage: true } : {}), ...(uhr ? { uhrzeit: uhr } : {}), ...(bedingungen.length ? { bedingungen } : {}), ...(v && bedingungen.length > 1 ? { verknuepfung: v } : {}) },
        befunde: befunde.map(x => ({ ...x, feld: 'bedingungen', ...(knotenId ? { knotenId } : {}) })),
      };
    }
    case 'webhook': {
      const { felder, befunde } = webhookFelderAus(roh.felder);
      const bed = bedingungenAus(roh.bedingungen, felder.map(f => webhookFeldSchluessel(f.id)), 'Nur wenn');
      const v = verknuepfungAus(roh.verknuepfung);
      const raus = [...befunde, ...bed.befunde].map(x => ({ ...x, ...(knotenId ? { knotenId } : {}) }));
      return {
        ausloeser: { art: 'webhook', felder, ...(bed.bedingungen.length ? { bedingungen: bed.bedingungen } : {}), ...(v && bed.bedingungen.length > 1 ? { verknuepfung: v } : {}) },
        befunde: raus,
      };
    }
    case 'loop': {
      const l = (LOOP_ARTEN as readonly string[]).includes(roh.loop as string) ? roh.loop as LoopArt : null;
      return l ? { ausloeser: { art: 'loop', loop: l }, befunde: [] } : { ausloeser: null, befunde: [b('offen', `Loop: ${LOOP_ARTEN.map(x => LOOP_NAME[x]).join(', ')}.`)] };
    }
    case 'person': {
      const raus: Befund[] = [];
      const uhr = typeof roh.uhrzeit === 'string' && UHRZEIT.test(roh.uhrzeit) ? roh.uhrzeit : null;
      if (!uhr) raus.push(b('offen', 'Je Person: ab welcher Uhrzeit („HH:MM“)?'));
      const bis = typeof roh.bis === 'string' && UHRZEIT.test(roh.bis) ? roh.bis : undefined;
      if (roh.bis !== undefined && roh.bis !== null && roh.bis !== '' && !bis) raus.push(b('fehler', 'Je Person: „bis“ als „HH:MM“.'));
      if (uhr && bis && bis <= uhr) raus.push(b('offen', 'Je Person: „bis“ muss nach „ab“ liegen.'));
      const tage = (PERSON_TAGE as readonly string[]).includes(roh.tage as string) ? roh.tage as PersonTage : roh.tage === undefined ? 'mo-fr' : null;
      if (!tage) raus.push(b('offen', `Je Person: Tage ${PERSON_TAGE.map(t => PERSON_TAGE_NAME[t]).join(', ')}.`));
      const sa = typeof roh.stundeAus === 'string' && roh.stundeAus ? roh.stundeAus : undefined;
      if (sa && wertDef(sa)?.art !== 'stunde') raus.push(b('fehler', 'Je Person: die Uhrzeit kann nur aus einer Stellschraube „ab Uhrzeit“ kommen.'));
      if (raus.length) return { ausloeser: null, befunde: raus };
      return { ausloeser: { art: 'person', uhrzeit: uhr!, ...(bis ? { bis } : {}), tage: tage!, ...(roh.nachMorgenlauf === true ? { nachMorgenlauf: true as const } : {}), ...(sa ? { stundeAus: sa } : {}) }, befunde: [] };
    }
    default: return { ausloeser: null, befunde: [b('offen', 'Auslöser: wähle Ereignis, Zeitplan, Datum, von Hand, Webhook, Loop oder je Person.')] };
  }
}

// ── Auswerten (Motor, Etappe C — rein und schon hier getestet) ─────────────────────────────────────────────────────────────────────────────────────

/** Ein Ereignis als flache Felder für „nur wenn …“ (nur Kennungen, Art, Quelle, Bereich, Stufe — so steht es im Bestand). Schlüssel klein. */
export function ereignisDaten(e: Pick<Ereignis, 'art' | 'quelle' | 'bezug' | 'bereich' | 'stufe'>): Record<string, string> {
  const raus: Record<string, string> = { 'ereignis.art': e.art, 'ereignis.quelle': e.quelle };
  if (e.bereich) raus['ereignis.bereich'] = e.bereich;
  if (e.stufe) raus['ereignis.stufe'] = e.stufe;
  for (const [k, v] of Object.entries(e.bezug ?? {})) if (typeof v === 'string' && v) raus[`bezug.${k.toLowerCase()}`] = v;
  return raus;
}

/**
 * Passt ein Ereignis zu einem Auslöser? (rein) — Art gleich, NIE ein privates Ereignis (Prozesse sind Business, Punkt 38), Webhook nur für den eigenen
 * Prozess, dann „nur wenn …“ über `daten` (Ereignis-Felder, vom Motor um Fall-Felder bzw. die Felder des Webhook-Eingangs ergänzt).
 * Einzige Ausnahme (25.10., Fulfillment für die Selbstständigkeit): ein privates Ereignis mit Arbeits-Marke (`arbeit`, nur Mandate/Fälle der Privat-Arbeits-
 * Einheit — `ereignisArbeitPasst`), wenn der Motor für DIESEN Prozess `arbeitErlaubt` sagt (an das Produkt des Mandats gebunden bzw. Begleit-Prozess am Fall).
 */
export function ausloeserPasst(a: Ausloeser, prozessId: string, e: Pick<Ereignis, 'art' | 'bereich' | 'bezug'> & { arbeit?: true }, daten: Readonly<Record<string, unknown>>, arbeitErlaubt = false): boolean {
  if (e.bereich === 'privat' && !ereignisArbeitPasst(e, arbeitErlaubt)) return false;
  if (a.art === 'ereignis') return e.art === a.ereignis && ereignisStartetProzess(a.ereignis) && bedingungenTreffen(a.bedingungen, daten, a.verknuepfung);
  if (a.art === 'webhook') return e.art === 'webhook' && e.bezug?.prozessId === prozessId && bedingungenTreffen(a.bedingungen, daten, a.verknuepfung);
  return false;
}

/**
 * Darf ein PRIVATES Ereignis an einen Prozess (rein, EINE Regel — Start, Wecken, Zählen)? Nur mit Arbeits-Marke (Mandat/Fall der Privat-Arbeits-Einheit, nie
 * Gesundheit, Familie, Privat-Finanzen) UND wenn der Prozess dafür freigegeben ist (`arbeitErlaubt`). Business-Ereignisse fragen das nicht.
 */
export const ereignisArbeitPasst = (e: { bereich: Ereignis['bereich']; arbeit?: true }, arbeitErlaubt: boolean): boolean => e.bereich !== 'privat' || (e.arbeit === true && arbeitErlaubt);

/** Startet dieser Auslöser nach dem Loop `loop`? (rein — der Motor fragt nach jedem Loop-Lauf.) */
export const startetNachLoop = (a: Ausloeser, loop: LoopArt): boolean => a.art === 'loop' && a.loop === loop;

/** Der Auslöser als Satz (Steckbrief, Liste, Vorlesen). */
export function ausloeserText(a: Ausloeser): string {
  switch (a.art) {
    case 'hand': return 'von Hand';
    case 'zeitplan': return `${{ taeglich: 'täglich', werktags: 'werktags', woechentlich: 'wöchentlich', monatlich: 'monatlich' }[a.rhythmus]} um ${a.uhrzeit}`;
    case 'ereignis': return `bei: ${EREIGNIS_NAME[a.ereignis]}${a.bedingungen?.length ? ` (nur wenn ${a.bedingungen.length === 1 ? 'eine Bedingung' : `${a.bedingungen.length} Bedingungen`} erfüllt)` : ''}`;
    case 'datum': {
      const d = DATUMS_FELDER.find(x => x.id === a.feld)?.titel ?? a.feld;
      const t = Math.abs(a.versatzTage);
      const wann = a.versatzTage === 0 ? `am Tag: ${d}` : `${t} ${a.werktage ? 'Werktage' : 'Tage'} ${a.versatzTage < 0 ? 'vor' : 'nach'}: ${d}`;
      return `${wann}${a.uhrzeit ? `, ${a.uhrzeit}` : ''}${a.bedingungen?.length ? ` (nur wenn ${a.bedingungen.length === 1 ? 'eine Bedingung' : `${a.bedingungen.length} Bedingungen`} erfüllt)` : ''}`;
    }
    case 'webhook': return `Webhook von außen${a.felder.length ? ` (${a.felder.length} Felder)` : ''}`;
    case 'loop': return `nach dem ${LOOP_NAME[a.loop]}`;
    case 'person': return `je Person ${PERSON_TAGE_KURZ[a.tage]} ab ${a.stundeAus ? 'der Uhrzeit der Stellschraube' : a.uhrzeit}${a.bis ? ` bis ${a.bis}` : ''}${a.nachMorgenlauf ? ' nach dem Morgenlauf' : ''}, einmal am Tag (Business-frei ruht er)`;
  }
}
const PERSON_TAGE_KURZ: Readonly<Record<PersonTage, string>> = { 'mo-fr': 'Mo–Fr', werktage: 'werktags (ohne Feiertage)', taeglich: 'täglich' };

// ── Auslöser „je Person“ (24.10., Paket Ü 2) — die Regel des Takts, rein ────────────────────────────────────────────────────────────────────────────

/** Was der Takt für den Auslöser „je Person“ wissen muss (der Server liest es über die vorhandenen Lesewege). */
export interface PersonLage {
  /** Berliner Wandzeit `YYYY-MM-DDTHH:mm…`. */
  wand: string;
  /** Wochentag des Tages (1 = Montag … 7 = Sonntag) und ob er ein Feiertag NRW ist. */
  wochentag: number; feiertag: boolean;
  /** Ist der Morgenlauf des Tages durch (bzw. umgangen)? Nur gefragt mit `nachMorgenlauf`. */
  morgenlaufDurch: boolean;
  /** Ist der Haushalt jetzt Business-frei? Dann ruht der Auslöser für alle. */
  haushaltFrei: boolean;
  /** Personen, die jetzt Business-frei sind. */
  frei: ReadonlySet<string>;
  /** Die Stunde der Stellschraube `stundeAus` (fehlt = `uhrzeit`). */
  stunde?: number;
}
export interface PersonStand { seit: string; tage: Record<string, string> }
/** Der Fingerabdruck einer Person im Stand (nie der Speichername) — FNV-1a, 8 hex. */
export function personSchluessel(speicher: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < speicher.length; i++) h = Math.imul(h ^ speicher.charCodeAt(i), 16777619) >>> 0;
  return h.toString(16).padStart(8, '0');
}
/** Ab welcher Uhrzeit (rein): die Stunde der Stellschraube gewinnt. */
export const personAb = (a: Extract<Ausloeser, { art: 'person' }>, stunde?: number): string =>
  (a.stundeAus && typeof stunde === 'number' && Number.isInteger(stunde) && stunde >= 0 && stunde <= 23 ? `${String(stunde).padStart(2, '0')}:00` : a.uhrzeit);
/** Passt der Tag? (rein) */
export const personTagPasst = (tage: PersonTage, wochentag: number, feiertag: boolean): boolean =>
  tage === 'taeglich' || (wochentag >= 1 && wochentag <= 5 && (tage === 'mo-fr' || !feiertag));

/**
 * Wer startet jetzt? (rein) — ohne Stand: nur merken (`seit` = heute, niemand startet; ab dem Folgetag). Sonst je Person der Team-Liste höchstens EIN Lauf am Tag: Tag passt,
 * Uhrzeit erreicht und nicht über „bis“, ggf. nach dem Morgenlauf, der Haushalt nicht Business-frei, die Person nicht Business-frei (dann kommt sie später am Tag —
 * „Nachholen“, nie über den Tag hinaus), heute noch nicht gestartet. Höchstens `max` Personen; der Stand trägt nur Fingerabdrücke.
 */
export function personenFaellig(a: Extract<Ausloeser, { art: 'person' }>, personen: readonly string[], lage: PersonLage, stand: PersonStand | undefined, max = 20): { stand: PersonStand; starten: string[]; ueber: number } {
  const tag = lage.wand.slice(0, 10), uhr = lage.wand.slice(11, 16);
  if (!stand) return { stand: { seit: tag, tage: {} }, starten: [], ueber: 0 };
  const nichts = { stand, starten: [] as string[], ueber: 0 };
  if (tag <= stand.seit) return nichts;
  if (!personTagPasst(a.tage, lage.wochentag, lage.feiertag)) return nichts;
  if (uhr < personAb(a, lage.stunde) || (a.bis && uhr >= a.bis)) return nichts;
  if (a.nachMorgenlauf && !lage.morgenlaufDurch) return nichts;
  if (lage.haushaltFrei) return nichts;
  const dran = Array.from(new Set(personen)).filter(p => !lage.frei.has(p) && stand.tage[personSchluessel(p)] !== tag);
  return { stand, starten: dran.slice(0, max), ueber: Math.max(0, dran.length - max) };
}
