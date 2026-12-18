// ─── Traktions-Index (rein, getestet) — der Traktions-Score auf dem Kern ────
// Kevin (26.09.): „auf denselben Kern heben wie Business und Privat“. Die
// Kennzahlen bleiben die der drei Welten (lib/crm/kennzahlen, marketing,
// traktion), die Punkte-Logik ist die eine (lib/kennzahlen/kern), das Gesamt
// bleibt das gewichtete geometrische Mittel des KEMARIS-Konzepts:
//   Sales 50 · Marketing 40 · Event 10 — dazu „Grundlage“ (Gewicht 0, zählt nicht).
// Hinter jeder Kennzahl die Punkte: die Personen, Deals, Beiträge, Events —
// jeder mit Weg dorthin, wo man handelt.

import { tagVon } from '@/lib/zeit';
import type { Kontakt } from '@/lib/make-one/crm';
import { anzeigename } from '@/lib/make-one/crm';
import type { CrmBestand, Chance, Mandat } from './typen';
import { nurBusinessGezaehlt } from './zaehlung-business';
import { monatswertVon } from './monatswert';
import { kennzahlen, messlatte, type Kpi } from './kennzahlen';
import { marketingKennzahlen, dealAusMarketing, marketingDealKontext, abmeldequote, abmeldungenUeberLink, abmeldungenWirksam, marketingTrichter, veroeffentlichungen, veroeffentlichungenKpi } from './marketing';
import { eventKennzahlen, WELTEN, IM_SCORE, GRUNDLAGE, type Welt, type Traktion } from './traktion';
import { OFFENE_STUFEN, gesundheit, gesamtwert, echtesGespraech, WIN_RATE, WIN_RATE_TEXT } from './pipeline';
import { verweildauer } from './deal-auswertung';
import { faellige } from './followup';
import { eventZahlen, followUpBis } from './events';
import { istNetzwerkenEvent } from './marke';
import { art14, ampel as kanalAmpel } from './recht';
import { berechneModell, type KennzahlDefBasis, type SaeuleDef, type Messung, type Detail, type Ampel, type Schwelle, type IndexErgebnis } from '@/lib/kennzahlen/kern';
import { WEG } from '@/lib/wege';
import { markttraktion } from './adresse';
import { ausgenommen } from '@/lib/crm/einschraenkung';
import { nameVon } from './team';
import { webseiteKennzahlen, webseiteDetails, type WebseiteStand } from './webseite-zahlen';
import { motorKennzahlen, motorDetails, motorAktiv, motorImBestand, type SocialStand, type MotorStand } from './traktion-quellen';
import { brevoAnwenden, istBrevoKennzahl, faelltUnterBrevoWeg, type BrevoQuelle } from '@/lib/brevo/traktion';

export type TraktionsIndex = IndexErgebnis;

export const TRAKTION_SAEULEN: SaeuleDef[] = [
  ...WELTEN.map(w => ({ id: w.id as string, label: w.label, gewicht: w.gewicht / 100, satz: `${w.head} · ${w.saeulen}` })),
  { id: 'grundlage', label: 'Grundlage', gewicht: 0, satz: 'Pflicht, keine Traktion: Ansprechbarkeit, Datenreife, Art. 14 — zählt nicht in den Score' },
];

type Def = Omit<KennzahlDefBasis, 'saeule' | 'gruppe' | 'quelle' | 'luecke'> & { saeule: Welt | 'grundlage'; gruppe: string; quelle: string; luecke: string; /** Kpi-Wert × skala = Wert im Index (Quoten 0–1 → Prozent). */ skala?: number };

const D = (d: Def): KennzahlDefBasis => d;
export const TRAKTION_KENNZAHLEN: KennzahlDefBasis[] = [
  // ── Sales
  D({ id: 'power_hours', label: 'Power Hours · 7 Tage', saeule: 'sales', gruppe: 'Vertrieb', gewicht: 1.25, einheit: 'anzahl', richtung: 'hoch', gruen: 4, rot: 2, formel: 'Power-Hour-Sitzungen der letzten 7 Tage', quelle: 'Power Hour', luecke: 'Noch keine Power Hour', pflegen: { text: 'Power Hour starten', href: WEG.powerHour() } }),
  D({ id: 'gespraeche', label: 'Echte Gespräche · 7 Tage', saeule: 'sales', gruppe: 'Vertrieb', gewicht: 1.25, einheit: 'anzahl', richtung: 'hoch', gruen: 8, rot: 4, formel: 'Gespräche und Termine im Verlauf der letzten 7 Tage', quelle: 'Aktivitäten der Kartei', luecke: 'Noch kein Gespräch festgehalten', pflegen: { text: 'Aktivität hinzufügen', href: WEG.powerHour() } }),
  D({ id: 'erstgespraeche', label: 'Neue Erstgespräche · 30 Tage', saeule: 'sales', gruppe: 'Vertrieb', einheit: 'anzahl', richtung: 'hoch', gruen: 4, rot: 2, formel: 'Personen, deren erstes echtes Gespräch in den letzten 30 Tagen lag', quelle: 'Aktivitäten der Kartei', luecke: 'Noch kein Gespräch festgehalten', pflegen: { text: 'Leads qualifizieren', href: WEG.leads() } }),
  D({ id: 'sql_30', label: 'Neue SQL · 30 Tage', saeule: 'sales', gruppe: 'Conversions', einheit: 'anzahl', richtung: 'hoch', gruen: 2, rot: 1, formel: 'In 30 Tagen angelegte Deals (Ebene 1 → 2)', quelle: 'Deals', luecke: 'Noch kein Deal angelegt', pflegen: { text: 'Deals öffnen', href: WEG.deals() } }),
  D({ id: 'ohne_schritt', label: 'Deals ohne nächsten Schritt', saeule: 'sales', gruppe: 'Conversions', einheit: 'anzahl', richtung: 'niedrig', gruen: 0, rot: 2, formel: 'Offene Deals ohne festgehaltenen nächsten Schritt', quelle: 'Deals', luecke: 'Kein offener Deal', pflegen: { text: 'Deals öffnen', href: WEG.deals() } }),
  D({ id: 'mrr', label: 'Größter Kunde am MRR', saeule: 'sales', gruppe: 'Conversions', einheit: 'prozent', richtung: 'niedrig', gruen: 50, rot: 70, formel: 'Anteil des größten Kunden am wiederkehrenden Monatsumsatz', quelle: 'Aktive Mandate mit Monatshonorar', luecke: 'Keine aktiven Monatsmandate', pflegen: { text: 'Mandate pflegen', href: WEG.mandat() } }),
  // ── Deal- und Follow-up-Ebene (27.09.)
  D({ id: 'win_rate', label: WIN_RATE_TEXT.label, saeule: 'sales', gruppe: 'Deals', gewicht: 1.25, einheit: 'prozent', richtung: 'hoch', gruen: WIN_RATE.gruen, rot: WIN_RATE.rot, formel: WIN_RATE_TEXT.formel, quelle: 'Deals mit Stufe gewonnen/verloren', luecke: WIN_RATE_TEXT.luecke, pflegen: { text: 'Deals öffnen', href: markttraktion('deals', 'auswertung') } }),
  D({ id: 'zyklus', label: 'Sales-Zyklus · Median', saeule: 'sales', gruppe: 'Deals', einheit: 'tage', richtung: 'niedrig', gruen: 60, rot: 120, formel: 'Median der Tage von Anlage bis gewonnen, erst ab 5 gewonnenen', quelle: 'Historie der gewonnenen Deals', luecke: 'Noch keine 5 gewonnenen Deals', pflegen: { text: 'Auswertung öffnen', href: markttraktion('deals', 'auswertung') } }),
  D({ id: 'haengt_wert', label: 'Hängt · nach Wert', saeule: 'sales', gruppe: 'Deals', einheit: 'prozent', richtung: 'niedrig', gruen: 15, rot: 40, formel: 'Wert der roten Deals ÷ Wert aller offenen Deals', quelle: 'Ampel je Deal (überfällig oder > 30 Tage still)', luecke: 'Keine offenen Deals mit Wert', pflegen: { text: 'Board öffnen', href: markttraktion('deals') } }),
  D({ id: 'followup_puenktlich', label: 'Follow-ups pünktlich · 30 Tage', saeule: 'sales', gruppe: 'Follow-up', einheit: 'prozent', richtung: 'hoch', gruen: 80, rot: 60, formel: 'erledigt am oder vor dem Termin ÷ (erledigt + verpasst), erst ab 5', quelle: 'Follow-up-Ebene', luecke: 'Noch keine 5 erledigten Follow-ups', pflegen: { text: 'Follow-up öffnen', href: markttraktion('followup') } }),
  D({ id: 'ueberfaellig', label: 'Überfällige Follow-ups', saeule: 'sales', gruppe: 'Follow-up', einheit: 'anzahl', richtung: 'niedrig', gruen: 0, rot: 5, formel: 'Offene Follow-ups mit Termin vor heute (Zusagen, Wiedervorlagen, Deal-Schritte, Nachfassen, Kadenz)', quelle: 'Follow-up-Ebene', luecke: 'Noch keine Zusagen oder Wiedervorlagen', pflegen: { text: 'Fällige öffnen', href: markttraktion('followup') } }),
  D({ id: 'umsatz_ziel', label: 'Neuumsatz gegen Ziel · Monat', saeule: 'sales', gruppe: 'Deals', einheit: 'prozent', richtung: 'hoch', gruen: 100, rot: 50, formel: 'Gesamtwert der im Monat gewonnenen Deals ÷ Monatsziel', quelle: 'Ziel aus Stammdaten › Wertelisten', luecke: 'Monatsziel fehlt — Stammdaten › Wertelisten › Ziele', pflegen: { text: 'Ziel eintragen', href: markttraktion('stammdaten', 'wertelisten') } }),
  // ── Marketing
  D({ id: 'veroeffentlichungen', label: 'Veröffentlichungen · 7 Tage', saeule: 'marketing', gruppe: 'Sichtbarkeit', gewicht: 1.25, einheit: 'anzahl', richtung: 'hoch', gruen: 2, rot: 1, formel: 'Veröffentlichte Beiträge, versendete Newsletter-Ausgaben und Social-Folgen der letzten 7 Tage — jedes Ding einmal', quelle: 'Redaktionsplan, Newsletter, Social', luecke: 'Noch kein Beitrag im Redaktionsplan', pflegen: { text: 'Redaktionsplan', href: WEG.marketing('redaktion') } }),
  D({ id: 'content_gespraeche', label: 'Gespräche aus Content · 30 Tage', saeule: 'marketing', gruppe: 'Marketing', gewicht: 1.25, einheit: 'anzahl', richtung: 'hoch', gruen: 2, rot: 1, formel: 'Wirkung „Gespräch“ oder „Anfrage“ an Beiträgen, je Person und Beitrag einmal', quelle: 'Redaktionsplan · Wirkung', luecke: 'Noch kein veröffentlichter Beitrag', pflegen: { text: 'Wirkung festhalten', href: WEG.marketing('redaktion') } }),
  D({ id: 'marketing_anteil', label: 'Neue Deals aus Marketing · 90 Tage', saeule: 'marketing', gruppe: 'Marketing', einheit: 'prozent', richtung: 'hoch', gruen: 25, rot: 10, skala: 100, formel: 'Deals aus Marketing (Quelle Content/Anfrage/Marketing-Kampagne oder Gespräch bzw. Anfrage über Marketing vor Anlage) ÷ neue Deals', quelle: 'Deals + Redaktionsplan', luecke: 'Kein neuer Deal in 90 Tagen', pflegen: { text: 'Deals öffnen', href: WEG.deals() } }),
  D({ id: 'abmeldequote', label: 'Abmeldequote letzte Ausgabe', saeule: 'marketing', gruppe: 'Sichtbarkeit', einheit: 'prozent', richtung: 'niedrig', gruen: 0.5, rot: 1, skala: 100, formel: 'Abmeldungen ÷ Empfänger der letzten versendeten Ausgabe', quelle: 'Newsletter', luecke: 'Noch keine versendete Ausgabe mit Zahlen', pflegen: { text: 'Newsletter', href: WEG.marketing('newsletter') } }),
  D({ id: 'newsletter_netto', label: 'Newsletter netto · 30 Tage', saeule: 'marketing', gruppe: 'Sichtbarkeit', einheit: 'anzahl', richtung: 'hoch', gruen: 1, rot: 0, formel: 'Neue Double-Opt-ins minus Widerrufe und Sperren in 30 Tagen', quelle: 'Einwilligungen der Kartei', luecke: 'Noch keine Newsletter-Einwilligung', pflegen: { text: 'Kartei', href: WEG.kontakt() } }),
  D({ id: 'anfragen_90', label: 'Anfragen · 90 Tage', saeule: 'marketing', gruppe: 'Marketing', einheit: 'anzahl', richtung: 'hoch', gruen: 6, rot: 2, formel: 'Anfragen über den Eingang + Wirkung „Anfrage“ an Beiträgen, je Person und Tag einmal, 90 Tage — läuft die Website, ohne ihre Anfragen (eigene Kennzahl)', quelle: 'Marketing › Anfragen', luecke: 'Noch keine Beiträge oder Anfragen', pflegen: { text: 'Anfrage erfassen', href: markttraktion('marketing', 'anfragen') } }),
  D({ id: 'kosten_je_anfrage', label: 'Kosten je Anfrage · 90 Tage', saeule: 'marketing', gruppe: 'Marketing', einheit: 'eur', richtung: 'niedrig', gruen: 100, rot: 300, formel: 'Kosten an Beiträgen und Kampagnen ÷ Anfragen, erst ab 5 Anfragen', quelle: 'Kosten (€) am Beitrag und an der Kampagne', luecke: 'Kosten oder Anfragen fehlen', pflegen: { text: 'Kosten eintragen', href: markttraktion('marketing', 'kampagnen') } }),
  // ── Event
  D({ id: 'events_90', label: 'Events · 90 Tage', saeule: 'event', gruppe: 'Events', gewicht: 1.25, einheit: 'anzahl', richtung: 'hoch', gruen: 1, rot: 0, formel: 'Stattgefundene Events der letzten 90 Tage (geplantes Event = gelb)', quelle: 'Events', luecke: 'Noch kein Event angelegt', pflegen: { text: 'Event anlegen', href: WEG.event() } }),
  D({ id: 'nachfassen_48h', label: 'Nachgefasst binnen 48 h', saeule: 'event', gruppe: 'Events', einheit: 'prozent', richtung: 'hoch', gruen: 90, rot: 60, skala: 100, formel: 'Gäste, die binnen 48 h nachgefasst wurden ÷ Gäste mit abgelaufener Frist (90 Tage)', quelle: 'Teilnahmen', luecke: 'Noch kein Gast mit abgelaufener Frist', pflegen: { text: 'Nachfassen', href: WEG.event() } }),
  D({ id: 'folgegespraeche', label: 'Folgegespräche je Event · 30 Tage', saeule: 'event', gruppe: 'Events', einheit: 'anzahl', richtung: 'hoch', gruen: 3, rot: 1, formel: 'Ø Gespräche mit Gästen in den 30 Tagen nach dem Event (120 Tage)', quelle: 'Teilnahmen + Aktivitäten', luecke: 'Noch kein vergangenes Event', pflegen: { text: 'Events', href: WEG.event() } }),
  D({ id: 'erscheinen', label: 'Erscheinensquote', saeule: 'event', gruppe: 'Events', einheit: 'prozent', richtung: 'hoch', gruen: 70, rot: 50, skala: 100, formel: 'Erschienene ÷ Zusagen über 180 Tage (ab 5 Zusagen)', quelle: 'Teilnahmen', luecke: 'Weniger als 5 Zusagen in 180 Tagen', pflegen: { text: 'Gäste pflegen', href: WEG.event() } }),
  D({ id: 'mischung', label: 'Gästemischung nächstes Event', saeule: 'event', gruppe: 'Events', einheit: 'prozent', richtung: 'hoch', gruen: 70, rot: 40, direkt: true, formel: 'Soll-Mischung des nächsten Events (Zielkunden, Kunden/Multiplikatoren) — Ampel des Events', quelle: 'Nächstes Event', luecke: 'Kein Event geplant', pflegen: { text: 'Event planen', href: WEG.event() } }),
  // ── Grundlage (zählt nicht)
  D({ id: 'ansprechbar', label: 'Ansprechbar', saeule: 'grundlage', gruppe: 'Grundlage', einheit: 'prozent', richtung: 'hoch', gruen: 30, rot: 15, skala: 100, formel: 'Personen mit zulässigem Kanal (Ampel grün/gelb, ohne Vernetzen) ÷ Personen ohne Sperre', quelle: 'Kanal-Ampel der Kartei', luecke: 'Noch keine Person in der Kartei', pflegen: { text: 'Kartei', href: WEG.kontakt() } }),
  D({ id: 'reife', label: 'Datenreife', saeule: 'grundlage', gruppe: 'Grundlage', einheit: 'prozent', richtung: 'hoch', gruen: 70, rot: 40, formel: 'Mail oder Telefon + Firma + Position ÷ alle Personen', quelle: 'Kartei', luecke: 'Noch keine Person in der Kartei', pflegen: { text: 'Anreichern', href: markttraktion('kontakte', 'anreichern') } }),
  D({ id: 'art14', label: 'Art. 14 überfällig', saeule: 'grundlage', gruppe: 'Grundlage', einheit: 'anzahl', richtung: 'niedrig', gruen: 0, rot: 1, formel: 'Personen, deren Informationsfrist nach Art. 14 DSGVO abgelaufen ist', quelle: 'Kartei', luecke: 'Noch keine Person in der Kartei', pflegen: { text: 'Art. 14 erledigen', href: markttraktion('kontakte', 'art14') } }),
];

/**
 * Website (31.10., Website-Anbau, lib/crm/webseite-zahlen.ts): ohne Tracker, aus eigenen Beständen. Sie gehören NUR ins Modell, wenn die Website läuft
 * (`TraktionBestand.webseite.aktiv`) — sonst wären es drei Lücken, die die Abdeckung von Marketing drücken: ohne Website bleibt der Index genau der bisherige.
 */
const GEWICHT_WEB = 0.5;
export const WEBSEITE_KENNZAHLEN: KennzahlDefBasis[] = [
  D({ id: 'web_anfragen', label: 'Anfragen über die Website · 30 Tage', saeule: 'marketing', gruppe: 'Website', einheit: 'anzahl', richtung: 'hoch', gruen: 4, rot: 1, formel: 'Anfragen „über Website“ (Check, Kontaktformular, von Hand) — je Person und Tag einmal, ohne Terminbuchungen und ohne „Adresse unbestätigt“', quelle: 'Kartei', luecke: 'Website nicht eingeschaltet (Check oder Kontaktformular)', pflegen: { text: 'Check oder Kontaktformular einschalten', href: WEG.marketing('anfragen') } }),
  D({ id: 'web_checks', label: 'Abgeschlossene Checks · 30 Tage', saeule: 'marketing', gruppe: 'Website', gewicht: GEWICHT_WEB, einheit: 'anzahl', richtung: 'hoch', gruen: 4, rot: 1, formel: 'Check-Sitzungen, die ihr Ergebnis gesehen haben', quelle: 'Checks der Website', luecke: 'Website nicht eingeschaltet (Check oder Kontaktformular)', pflegen: { text: 'Check einschalten', href: WEG.website('checks') } }),
  D({ id: 'web_termine', label: 'Termine aus der Website · 30 Tage', saeule: 'marketing', gruppe: 'Website', gewicht: GEWICHT_WEB, einheit: 'anzahl', richtung: 'hoch', gruen: 2, rot: 1, formel: 'Freigegebene Buchungen der Buchungsseite (Erstgespräch) — je Person und Tag einmal', quelle: 'Buchungsseite', luecke: 'Website nicht eingeschaltet (Check oder Kontaktformular)', pflegen: { text: 'Buchungsseite fürs Erstgespräch wählen', href: WEG.website('formulare') } }),
];

/**
 * Kampagnen-Motor (02.11., M3, lib/crm/traktion-quellen.ts): gesendete Mails des Mail-Stapels und die Antworten darauf — nur im Modell, wenn der
 * Motor schon einmal gesendet hat (`TraktionBestand.motor`), sonst bleibt der Index genau der bisherige.
 */
const GEWICHT_MOTOR = 0.5;
export const MOTOR_KENNZAHLEN: KennzahlDefBasis[] = [
  D({ id: 'motor_gesendet', label: 'Kampagnen-Mails gesendet · 30 Tage', saeule: 'marketing', gruppe: 'Kampagnen', gewicht: GEWICHT_MOTOR, einheit: 'anzahl', richtung: 'hoch', gruen: 20, rot: 5, formel: 'Mails aus dem Mail-Stapel des Kampagnen-Motors, die nach Freigabe gesendet wurden (Kampagnen im Papierkorb zählen nicht)', quelle: 'Mail-Stapel', luecke: 'Der Mail-Stapel hat noch nichts gesendet', pflegen: { text: 'Kampagnen öffnen', href: WEG.kampagne() } }),
  D({ id: 'motor_antworten', label: 'Antwortquote Kampagnen-Mails · 30 Tage', saeule: 'marketing', gruppe: 'Kampagnen', gewicht: GEWICHT_MOTOR, einheit: 'prozent', richtung: 'hoch', gruen: 5, rot: 2, formel: 'Gesendete Mails mit Antwort ÷ gesendete Mails (30 Tage), erst ab 5 gesendeten', quelle: 'Mail-Stapel · Rückfluss', luecke: 'Der Mail-Stapel hat noch nichts gesendet', pflegen: { text: 'Antworten bearbeiten', href: WEG.kampagne() } }),
];

export interface TraktionBestand { kontakte: Kontakt[]; crm: CrmBestand; heute: string; schwellen?: Record<string, Schwelle>; /** Schon gerechnete Kennzahlen der Welten — spart die zweite Runde (Prüfbericht 27.09., Punkt 18). */ kpis?: Kpi[];
  /** Erster Tag mit einem Schnappschuss des Index (`ersterLauf(datei)`) — die ersten `ANLAUF_TAGE` danach ist er „vorläufig“ (7.1). */
  ersterLauf?: string;
  /** Website-Anbau (31.10.): Schalter und abgeschlossene Checks (`webseiteStandLaden`) — fehlt es, sind die Website-Kennzahlen Lücken. */
  webseite?: WebseiteStand;
  /** Social (02.11., M3): veröffentlichte Folgen — fehlt es, zählen in „Veröffentlichungen“ nur Redaktionsplan und Newsletter. */
  social?: SocialStand;
  /** Kampagnen-Motor (02.11., M3): gesendete Mails + Antworten — fehlt es, sind die Motor-Kennzahlen nicht im Modell. */
  motor?: MotorStand;
  /** Brevo (13.11., Paket B): NUR gesetzt, wenn der Schalter `crmQuelle` auf `brevo` steht (lib/brevo/quelle-server.ts) — dann kommen die
   *  Kennzahlen aus Brevo, Kartei-Kennzahlen fallen aus dem Modell. Fehlt es, ist der Index genau der bisherige. */
  brevo?: BrevoQuelle }

/** So lange ist der Traktions-Index nach seinem ersten Lauf „vorläufig“ (08.10., Woche 1 · 7.1: er startete rot, die Kartei lief erst an). */
export const ANLAUF_TAGE = 28;
/** Der erste Schnappschuss-Tag einer Index-Datei — ohne einen ist heute der erste Lauf. */
export const ersterLauf = (d: { tage?: Record<string, unknown> } | null | undefined, heute: string): string => Object.keys(d?.tage ?? {}).sort()[0] ?? heute;
/** Die Schwellen aus den Zielen der Wertelisten (7.2) — nur, wo ein Ziel steht; sie gelten vor eigenen Index-Schwellen (EINE Messlatte). */
export function zielSchwellen(crm: Pick<CrmBestand, 'wertelisten'>): Record<string, Schwelle> {
  const m = messlatte(crm.wertelisten);
  return { ...(m.ausZiel.gespraeche ? { gespraeche: m.gespraeche } : {}), ...(m.ausZiel.sql ? { sql_30: m.sql30 } : {}) };
}

/** Der Marketing-Trichter je Bestand nur einmal — die Details fragten ihn bis zu viermal je Aufruf. */
const TRICHTER = new WeakMap<TraktionBestand, ReturnType<typeof marketingTrichter>>();
function trichter(b: TraktionBestand) { let t = TRICHTER.get(b); if (!t) { t = marketingTrichter(b.kontakte, b.crm, b.heute); TRICHTER.set(b, t); } return t; }

/**
 * Die Quellen außerhalb von Kartei und CRM in die Kennzahlen (in `kpis`, rein): Website-Kennzahlen (immer gerechnet — das Modell nimmt sie nur, wenn
 * die Website läuft), „Veröffentlichungen“ mit Social, „Anfragen · 90 Tage“ ohne die Website-Anfragen, die Kennzahlen des Kampagnen-Motors.
 */
function quellenAnwenden(b: TraktionBestand, kpis: Record<string, Kpi>): { mitMotor: boolean } {
  // Website (31.10.): immer hier gerechnet (auch wenn `kpis` mitkommen) — dieselbe Zahl überall.
  for (const k of webseiteKennzahlen(b.kontakte, b.webseite, b.heute)) kpis[k.id] = k;
  // Social (02.11., M3): veröffentlichte Folgen zählen in „Veröffentlichungen“ — EINE Zählung mit Redaktionsplan und Newsletter.
  if (b.social) kpis.veroeffentlichungen = veroeffentlichungenKpi(b.crm, b.heute, b.social.posts);
  // Website nicht doppelt (02.11., M3): läuft sie, stehen ihre Anfragen in „Anfragen über die Website“ — „Anfragen · 90 Tage“ zählt dann den Rest.
  if (b.webseite?.aktiv && kpis.anfragen_90 && kpis.anfragen_90.ampel !== 'grau') {
    const a = trichter(b).anfragen;
    const n = a.ohneWebseite;
    kpis.anfragen_90 = { ...kpis.anfragen_90, wert: n, anzeige: String(n), ampel: n >= 6 ? 'gruen' : n >= 2 ? 'gelb' : 'rot', quelle: `${n} ohne Website (die ${a.gesamt - n} über die Website zählen in ihrer eigenen Kennzahl) · ${a.offen} offen` };
  }
  // Kampagnen-Motor (02.11., M3): nur Kampagnen, die es noch gibt (ohne Papierkorb).
  const motor = motorImBestand(b.motor, b.crm.kampagnen ?? []);
  for (const k of motorKennzahlen(motor, b.heute)) kpis[k.id] = k;
  return { mitMotor: motorAktiv(motor) };
}

/**
 * Die Marketing-Kennzahlen MIT ihren Quellen (02.11., Prüfung D) — EINE Rechnung für Marketing › Übersicht, das Datenpaket des Head of Marketing und
 * den Traktions-Index (`quellenAnwenden`): vorher rechneten Übersicht und Head nur `marketingKennzahlen` — ohne Social in „Veröffentlichungen“, mit den
 * Website-Anfragen doppelt und ohne den Kampagnen-Motor. Website-Kennzahlen nur, wenn die Website läuft; Motor-Kennzahlen nur, wenn er gesendet hat.
 * Quellen über lib/crm/traktion-quellen-server.ts `traktionQuellenLaden`; ohne Quellen = `marketingKennzahlen`. Nur Business (wie der Index).
 */
export type TraktionQuellen = Pick<TraktionBestand, 'webseite' | 'social' | 'motor' | 'brevo'>;
export function marketingKennzahlenMitQuellen(b0: Pick<TraktionBestand, 'kontakte' | 'crm' | 'heute'> & TraktionQuellen): Kpi[] {
  const crm = nurBusinessGezaehlt(b0.crm);
  const b: TraktionBestand = { ...b0, crm };
  const basis = marketingKennzahlen(b.kontakte, b.crm, b.heute);
  const kpis: Record<string, Kpi> = Object.fromEntries(basis.map(k => [k.id, k]));
  const { mitMotor } = quellenAnwenden(b, kpis);
  const extra = [...(b.webseite?.aktiv ? webseiteKennzahlen(b.kontakte, b.webseite, b.heute) : []), ...(mitMotor ? motorKennzahlen(motorImBestand(b.motor, b.crm.kampagnen ?? []), b.heute) : [])];
  const liste = [...basis.map(k => kpis[k.id]), ...extra.map(k => kpis[k.id] ?? k).filter(k => !basis.some(x => x.id === k.id))];
  if (!b.brevo) return liste;
  // Brevo (13.11., Paket B): dieselben Zeilen wie im Index — Brevo-Werte, Kartei-Kennzahlen fallen weg.
  brevoAnwenden(kpis, b.brevo, b.crm.wertelisten);
  return liste.filter(k => !faelltUnterBrevoWeg(k.id)).map(k => kpis[k.id] ?? k);
}

// ── Hilfen ──────────────────────────────────────────────────────────────────
const tagMinus = (heute: string, n: number) => { const d = new Date(`${heute}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const tagKurz = (t: string) => `${t.slice(8, 10)}.${t.slice(5, 7)}.`;
const euro = (n: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Math.round(n));
// 7.2 (08.10.): die Ampeln der Details messen an derselben Messlatte wie die Kennzahl (Ziel der Wertelisten vor eigener Schwelle).
const grenzen = (b: TraktionBestand, id: string) => zielSchwellen(b.crm)[id] ?? b.schwellen?.[id] ?? (() => { const k = TRAKTION_KENNZAHLEN.find(x => x.id === id)!; return { gruen: k.gruen, rot: k.rot }; })();
function ampelVon(w: number, g: Schwelle): Ampel {
  const hoch = g.gruen >= g.rot;
  return hoch ? (w >= g.gruen ? 'gruen' : w < g.rot ? 'rot' : 'gelb') : (w <= g.gruen ? 'gruen' : w > g.rot ? 'rot' : 'gelb');
}
const person = (b: TraktionBestand, id: string) => b.kontakte.find(k => k.id === id);
const personDetail = (b: TraktionBestand, id: string, wert?: string, unter?: string, ampel?: Ampel): Detail | null => {
  const k = person(b, id);
  return k ? { titel: anzeigename(k), ...(wert ? { wert } : {}), ...(unter ? { unter } : {}), href: WEG.akte(k.id), ...(ampel ? { ampel } : {}) } : null;
};
const dealDetail = (c: Chance, wert: string, unter?: string, ampel?: Ampel): Detail => ({ titel: c.titel, wert, ...(unter ? { unter } : {}), href: WEG.deal(c.id), ...(ampel ? { ampel } : {}) });
const eventDetail = (e: { id: string; titel: string; datum: string }, wert: string, unter?: string, ampel?: Ampel): Detail => ({ titel: e.titel, wert, unter: unter ?? tagKurz(e.datum), href: WEG.event(e.id), ...(ampel ? { ampel } : {}) });

// ── Die Punkte hinter den Kennzahlen ───────────────────────────────────────
const DETAILS: Record<string, (b: TraktionBestand) => Detail[]> = {
  web_anfragen: b => webseiteDetails('web_anfragen', b.kontakte, b.webseite, b.heute),
  web_checks: b => webseiteDetails('web_checks', b.kontakte, b.webseite, b.heute),
  web_termine: b => webseiteDetails('web_termine', b.kontakte, b.webseite, b.heute),
  motor_gesendet: b => motorDetails(motorImBestand(b.motor, b.crm.kampagnen ?? []), b.heute, b.crm.kampagnen ?? []),
  motor_antworten: b => motorDetails(motorImBestand(b.motor, b.crm.kampagnen ?? []), b.heute, b.crm.kampagnen ?? []),
  power_hours(b) {
    return (b.crm.sitzungen ?? []).slice().sort((x, y) => y.datum.localeCompare(x.datum)).slice(0, 3)
      .map(s => ({ titel: `Power Hour ${tagKurz(s.datum)}`, wert: `${s.karten.length} Karten`, unter: `${nameVon(s.person)}${s.gelernt ? ` · ${s.gelernt.slice(0, 60)}` : ''}`, href: WEG.powerHour() }));
  },
  gespraeche(b) {
    const vor7 = tagMinus(b.heute, 6);
    return b.kontakte.flatMap(k => (k.aktivitaeten ?? []).filter(a => a.am.slice(0, 10) >= vor7 && echtesGespraech(a)).map(a => ({ k, a })))
      .sort((x, y) => y.a.am.localeCompare(x.a.am)).slice(0, 4)
      .map(({ k, a }) => ({ titel: anzeigename(k), wert: tagKurz(a.am.slice(0, 10)), unter: (a.text ?? a.art).slice(0, 70), href: WEG.akte(k.id) }));
  },
  erstgespraeche(b) {
    const vor30 = tagMinus(b.heute, 29);
    return b.kontakte.map(k => ({ k, erstes: (k.aktivitaeten ?? []).filter(echtesGespraech).map(a => a.am.slice(0, 10)).sort()[0] }))
      .filter(x => x.erstes && x.erstes >= vor30).sort((x, y) => y.erstes!.localeCompare(x.erstes!)).slice(0, 4)
      .map(({ k, erstes }) => ({ titel: anzeigename(k), wert: tagKurz(erstes!), unter: k.firma ?? undefined, href: WEG.akte(k.id) }));
  },
  sql_30(b) {
    const vor30 = tagMinus(b.heute, 29);
    return b.crm.chancen.filter(c => c.angelegt.slice(0, 10) >= vor30 && c.angelegt.slice(0, 10) <= b.heute).sort((x, y) => y.angelegt.localeCompare(x.angelegt)).slice(0, 4)
      .map(c => dealDetail(c, tagKurz(c.angelegt.slice(0, 10)), c.firma ?? c.stufe));
  },
  ohne_schritt(b) {
    return b.crm.chancen.filter(c => OFFENE_STUFEN.includes(c.stufe) && !c.naechsterSchritt).slice(0, 4)
      .map(c => dealDetail(c, c.stufe, 'nächsten Schritt festhalten', 'rot'));
  },
  mrr(b) {
    const je = new Map<string, { mrr: number; m: Mandat }>();
    for (const m of b.crm.mandate.filter(m => m.status === 'aktiv' && monatswertVon(m) > 0)) je.set(m.kunde, { mrr: (je.get(m.kunde)?.mrr ?? 0) + monatswertVon(m), m });
    const gesamt = Array.from(je.values()).reduce((a, x) => a + x.mrr, 0) || 1;
    const g = grenzen(b, 'mrr');
    return Array.from(je.entries()).sort((x, y) => y[1].mrr - x[1].mrr).slice(0, 3)
      .map(([kunde, x]) => ({ titel: kunde, wert: `${Math.round((x.mrr / gesamt) * 100)} %`, unter: `${euro(x.mrr)}/Monat`, href: WEG.mandat(x.m.id), ampel: ampelVon((x.mrr / gesamt) * 100, g) }));
  },
  win_rate(b) {
    const entschieden = (c: Chance) => { const am = c.historie.filter(h => h.stufe === 'gewonnen' || h.stufe === 'verloren').pop()?.am; return am ? tagVon(am) : undefined; };
    return b.crm.chancen.filter(c => (c.stufe === 'gewonnen' || c.stufe === 'verloren') && (entschieden(c) ?? '') >= tagMinus(b.heute, 179)).sort((x, y) => (entschieden(y) ?? '').localeCompare(entschieden(x) ?? '')).slice(0, 6)
      .map(c => dealDetail(c, c.stufe === 'gewonnen' ? 'gewonnen' : 'verloren', `${tagKurz(entschieden(c) ?? b.heute)}${c.grund ? ` · ${c.grund}` : ''}`, c.stufe === 'gewonnen' ? 'gruen' : 'rot'));
  },
  zyklus(b) {
    return b.crm.chancen.filter(c => c.stufe === 'gewonnen').map(c => ({ c, v: verweildauer(c, b.heute) })).sort((x, y) => y.c.geaendert.localeCompare(x.c.geaendert)).slice(0, 4)
      .map(({ c, v }) => dealDetail(c, `${v.slice(0, -1).reduce((a, s) => a + s.tage, 0)} Tage`, c.firma ?? undefined));
  },
  haengt_wert(b) {
    return b.crm.chancen.filter(c => OFFENE_STUFEN.includes(c.stufe) && gesundheit(c, b.heute).ampel === 'rot').sort((x, y) => gesamtwert(y) - gesamtwert(x)).slice(0, 4)
      .map(c => dealDetail(c, euro(gesamtwert(c)), gesundheit(c, b.heute).gruende[0], 'rot'));
  },
  followup_puenktlich(b) {
    return (b.crm.followups ?? []).filter(f => f.status === 'erledigt' || f.status === 'verpasst').sort((x, y) => (y.erledigtAm ?? y.geaendert).localeCompare(x.erledigtAm ?? x.geaendert)).slice(0, 4)
      .map(f => { const p = f.status === 'erledigt' && (f.erledigtAm ?? '').slice(0, 10) <= f.faellig; const k = f.kontaktId ? person(b, f.kontaktId) : undefined; return { titel: k ? anzeigename(k) : f.text, wert: p ? 'pünktlich' : f.status === 'verpasst' ? 'verpasst' : 'verspätet', unter: `${f.text.slice(0, 50)} · fällig ${tagKurz(f.faellig)}`, href: k ? WEG.akte(k.id) : WEG.followup(), ampel: (p ? 'gruen' : 'rot') as Ampel }; });
  },
  ueberfaellig(b) {
    return faellige(b.kontakte, b.crm, b.heute, { wertelisten: b.crm.wertelisten }).filter(f => f.gruppe === 'ueberfaellig').slice(0, 4)
      .map(f => ({ titel: f.name, wert: `${f.tageUeber} Tage`, unter: f.text.slice(0, 60), href: f.bezug.art === 'chance' ? WEG.deal(f.bezug.id) : f.kontaktId ? WEG.akte(f.kontaktId) : WEG.followup(), ampel: 'rot' as Ampel }));
  },
  umsatz_ziel(b) {
    const monat = b.heute.slice(0, 7);
    return b.crm.chancen.filter(c => c.stufe === 'gewonnen' && tagVon(c.historie.filter(h => h.stufe === 'gewonnen').pop()?.am ?? c.geaendert).slice(0, 7) === monat).slice(0, 4)
      .map(c => dealDetail(c, euro(gesamtwert(c)), c.firma ?? undefined, 'gruen'));
  },
  anfragen_90(b) {
    const t = trichter(b);
    // Läuft die Website, stehen ihre Anfragen in der eigenen Kennzahl (02.11., M3) — hier nicht noch einmal.
    return (b.webseite?.aktiv ? t.anfragen.personenOhneWebseite : t.anfragen.personen).slice(0, 4).map(id => personDetail(b, id, 'Anfrage', undefined)).filter((d): d is Detail => !!d);
  },
  kosten_je_anfrage(b) {
    const t = trichter(b);
    return [
      { titel: 'Kosten Beiträge', wert: euro(t.kosten.beitraege), href: WEG.marketing('redaktion') },
      { titel: 'Kosten Kampagnen', wert: euro(t.kosten.kampagnen), href: WEG.kampagne() },
      { titel: 'Anfragen', wert: String(t.anfragen.gesamt), href: WEG.marketing('anfragen') },
    ];
  },
  veroeffentlichungen(b) {
    // EINE Zählung (02.11., M3): Redaktionsplan, Newsletter-Ausgaben und Social-Folgen — jedes Ding einmal.
    return veroeffentlichungen(b.crm, '0000-01-01', b.heute, b.social?.posts).slice(0, 3)
      .map(x => ({ titel: x.titel, wert: tagKurz(x.tag), unter: x.unter, href: x.art === 'beitrag' ? WEG.marketing('redaktion', x.id) : x.art === 'ausgabe' ? WEG.marketing('newsletter', x.id) : WEG.marketing('social') }));
  },
  content_gespraeche(b) {
    const vor30 = tagMinus(b.heute, 29);
    return (b.crm.beitraege ?? []).flatMap(x => (x.wirkung ?? []).filter(w => (w.art === 'gespraech' || w.art === 'anfrage') && w.am >= vor30 && w.am <= b.heute).map(w => ({ x, w })))
      .sort((p, q) => q.w.am.localeCompare(p.w.am)).slice(0, 4)
      .map(({ x, w }) => personDetail(b, w.kontaktId, w.art === 'anfrage' ? 'Anfrage' : 'Gespräch', `aus „${x.titel.slice(0, 50)}“ · ${tagKurz(w.am)}`))
      .filter((d): d is Detail => !!d);
  },
  marketing_anteil(b) {
    const vor90 = tagMinus(b.heute, 89);
    const neu = b.crm.chancen.filter(c => c.angelegt.slice(0, 10) >= vor90 && c.angelegt.slice(0, 10) <= b.heute);
    const kx = marketingDealKontext(b.kontakte, b.crm);
    return neu.sort((x, y) => y.angelegt.localeCompare(x.angelegt)).slice(0, 4).map(c => { const mk = dealAusMarketing(c, kx); return dealDetail(c, mk ? 'aus Marketing' : c.quelle ?? 'ohne Quelle', tagKurz(c.angelegt.slice(0, 10)), mk ? 'gruen' : undefined); });
  },
  abmeldequote(b) {
    const auto = abmeldungenUeberLink(b.crm.newsletter ?? [], b.kontakte);
    return (b.crm.newsletter ?? []).filter(a => abmeldequote(a, auto.get(a.id)) !== null).sort((x, y) => (y.datum ?? '').localeCompare(x.datum ?? '')).slice(0, 3)
      .map(a => ({ titel: a.titel, wert: `${(abmeldequote(a, auto.get(a.id))! * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} %`, unter: `${abmeldungenWirksam(a, auto.get(a.id))} von ${a.empfaenger}${a.datum ? ` · ${tagKurz(a.datum)}` : ''}`, href: WEG.marketing('newsletter', a.id) }));
  },
  newsletter_netto(b) {
    const vor30 = tagMinus(b.heute, 29);
    const l: Detail[] = [];
    for (const k of b.kontakte) for (const e of (k.einwilligungen ?? []).filter(e => e.kanal === 'newsletter')) {
      if (!ausgenommen(k) && !e.widerrufenAm && e.erteiltAm >= vor30) l.push({ titel: anzeigename(k), wert: 'neu', unter: `Double-Opt-in ${tagKurz(e.erteiltAm)}`, href: WEG.akte(k.id), ampel: 'gruen' });
      else if (e.widerrufenAm && e.widerrufenAm >= vor30) l.push({ titel: anzeigename(k), wert: 'weg', unter: `widerrufen ${tagKurz(e.widerrufenAm)}`, href: WEG.akte(k.id), ampel: 'rot' });
    }
    return l.slice(0, 4);
  },
  events_90(b) {
    const vor90 = tagMinus(b.heute, 89);
    const alle = b.crm.events.filter(e => e.status !== 'abgesagt' && !istNetzwerkenEvent(e));
    const vorbei = alle.filter(e => (e.status === 'durchgefuehrt' || e.datum < b.heute) && e.datum >= vor90).sort((x, y) => y.datum.localeCompare(x.datum));
    const kommend = alle.filter(e => e.datum >= b.heute && e.status !== 'durchgefuehrt').sort((x, y) => x.datum.localeCompare(y.datum));
    return [...vorbei.slice(0, 2).map(e => { const z = eventZahlen(e, b.crm.teilnahmen, b.kontakte, b.crm.chancen); return eventDetail(e, `${z.da} da`, `${tagKurz(e.datum)} · ${z.folgegespraeche} Folgegespräche`, 'gruen'); }),
      ...kommend.slice(0, 2).map(e => eventDetail(e, 'geplant', tagKurz(e.datum), 'gelb'))];
  },
  nachfassen_48h(b) {
    const vor90 = tagMinus(b.heute, 89);
    const nachEvent = new Map(b.crm.events.filter(e => !istNetzwerkenEvent(e)).map(e => [e.id, e]));
    return b.crm.teilnahmen.filter(t => t.status === 'da' && !t.followUpAm && nachEvent.has(t.eventId) && nachEvent.get(t.eventId)!.datum >= vor90 && followUpBis(nachEvent.get(t.eventId)!, b.crm.wertelisten) < b.heute).slice(0, 4)
      .map(t => personDetail(b, t.kontaktId, 'offen', `„${nachEvent.get(t.eventId)!.titel.slice(0, 40)}“ · Frist war ${tagKurz(followUpBis(nachEvent.get(t.eventId)!, b.crm.wertelisten))}`, 'rot')).filter((d): d is Detail => !!d);
  },
  folgegespraeche(b) {
    const g = grenzen(b, 'folgegespraeche');
    return b.crm.events.filter(e => e.status !== 'abgesagt' && !istNetzwerkenEvent(e) && (e.status === 'durchgefuehrt' || e.datum < b.heute) && e.datum >= tagMinus(b.heute, 119)).sort((x, y) => y.datum.localeCompare(x.datum)).slice(0, 3)
      .map(e => { const z = eventZahlen(e, b.crm.teilnahmen, b.kontakte, b.crm.chancen); return eventDetail(e, `${z.folgegespraeche} Gespräche`, `${tagKurz(e.datum)} · ${z.da} Gäste da`, ampelVon(z.folgegespraeche, g)); });
  },
  erscheinen(b) {
    return b.crm.events.filter(e => e.status !== 'abgesagt' && !istNetzwerkenEvent(e) && (e.status === 'durchgefuehrt' || e.datum < b.heute) && e.datum >= tagMinus(b.heute, 179)).sort((x, y) => y.datum.localeCompare(x.datum)).slice(0, 3)
      .map(e => { const z = eventZahlen(e, b.crm.teilnahmen, b.kontakte, b.crm.chancen); return eventDetail(e, z.zugesagt ? `${Math.round((z.da / z.zugesagt) * 100)} %` : '—', `${z.da} da von ${z.zugesagt} Zusagen${z.noShow ? ` · ${z.noShow} nicht gekommen` : ''}`); });
  },
  mischung(b) {
    const n = b.crm.events.filter(e => e.status !== 'abgesagt' && !istNetzwerkenEvent(e) && e.status !== 'durchgefuehrt' && e.datum >= b.heute).sort((x, y) => x.datum.localeCompare(y.datum))[0];
    return n ? [eventDetail(n, tagKurz(n.datum), 'Gäste und Mischung im Event')] : [];
  },
  ansprechbar(b) {
    const gesperrt = b.kontakte.filter(k => k.werbesperre).length;
    const ohneKanal = b.kontakte.filter(k => !ausgenommen(k) && !kanalAmpel(k).some(s => s.farbe !== 'rot' && s.kanal !== 'vernetzen')).length;
    return [
      { titel: 'Ohne zulässigen Kanal', wert: String(ohneKanal), unter: 'Einwilligung oder Bestandskunden-Bezug festhalten', href: WEG.kontakt(), ampel: ohneKanal ? 'gelb' : 'gruen' },
      { titel: 'Werbesperren', wert: String(gesperrt), href: markttraktion('kontakte', 'gesperrt') },
    ];
  },
  reife(b) {
    const fehlt = (f: (k: Kontakt) => unknown) => b.kontakte.filter(k => !f(k)).length;
    return [
      { titel: 'Ohne Mail und Telefon', wert: String(fehlt(k => k.email || k.telefon)), href: markttraktion('kontakte', 'anreichern') },
      { titel: 'Ohne Firma', wert: String(fehlt(k => k.firma || k.firmaId)), href: markttraktion('kontakte', 'anreichern') },
      { titel: 'Ohne Position', wert: String(fehlt(k => k.position || k.jobtitel)), href: markttraktion('kontakte', 'anreichern') },
    ];
  },
  art14(b) {
    return b.kontakte.map(k => ({ k, a: art14(k, b.heute) })).filter(x => x.a?.faellig).slice(0, 4)
      .map(({ k }) => ({ titel: anzeigename(k), wert: 'überfällig', unter: 'Information nach Art. 14 nachholen', href: WEG.akte(k.id), ampel: 'rot' as Ampel }));
  },
};

/** Aus einer Kennzahl der Welten (Kpi) die Messung für den Kern — mit den Punkten dahinter. */
function messung(b: TraktionBestand, def: KennzahlDefBasis, k: Kpi | undefined): Messung {
  // Brevo (13.11.): keine Punkte aus der Kartei hinter Brevo-Kennzahlen — die Personen und Deals liegen in Brevo.
  const details = b.brevo && istBrevoKennzahl(def.id) ? [] : DETAILS[def.id]?.(b) ?? [];
  if (!k || k.wert === null || k.ampel === 'grau') return { luecke: k?.quelle ?? def.luecke, details };
  const skala = (TRAKTION_KENNZAHLEN_SKALA[def.id] ?? 1);
  // Direkte Kennzahlen (Ampel des Events): grün 100 · gelb 60 · rot 20.
  const wert = def.direkt ? (k.ampel === 'gruen' ? 100 : k.ampel === 'gelb' ? 60 : 20) : k.wert * skala;
  return { wert, anzeige: k.anzeige, quelle: `${k.quelle} · Ziel ${k.ziel}`, details };
}
const TRAKTION_KENNZAHLEN_SKALA: Record<string, number> = { marketing_anteil: 100, abmeldequote: 100, nachfassen_48h: 100, erscheinen: 100, ansprechbar: 100 };

/** Der Traktions-Index — dieselbe Zahl im Überblick, im Business-Index und bei Manni. */
export function traktionsIndex(b0: TraktionBestand): TraktionsIndex {
  // Nur Business (17.10., L2 B2): EINMAL am Eingang — Kennzahlen, Details und der Marketing-Trichter sehen dann denselben Bestand. Der
  // Business-Index (`ladeRoh`) übergibt das volle CRM; ohne diese Zeile zählte seine Säule Markttraktion die Selbstständigkeit mit.
  const crm = nurBusinessGezaehlt(b0.crm);
  const b: TraktionBestand = crm === b0.crm ? b0 : { ...b0, crm };
  const kpis: Record<string, Kpi> = {};
  for (const k of b.kpis ?? [...kennzahlen(b.kontakte, b.crm, b.heute), ...marketingKennzahlen(b.kontakte, b.crm, b.heute), ...eventKennzahlen(b.kontakte, b.crm, b.heute)]) kpis[k.id] = k;
  // Website, Social, Kampagnen-Motor: EINE Stelle (02.11., Prüfung D) — dieselbe Rechnung wie Marketing › Übersicht und der Head of Marketing.
  const { mitMotor } = quellenAnwenden(b, kpis);
  // „Größter Kunde“: die Kpi mrr trägt die Konzentration nur in der Quelle — hier als Prozentwert.
  if (kpis.mrr) {
    const je = new Map<string, number>();
    for (const m of b.crm.mandate.filter(m => m.status === 'aktiv' && monatswertVon(m) > 0)) je.set(m.kunde, (je.get(m.kunde) ?? 0) + monatswertVon(m));
    const gesamt = Array.from(je.values()).reduce((a, x) => a + x, 0);
    const max = Math.max(0, ...Array.from(je.values()));
    kpis.mrr = gesamt ? { ...kpis.mrr, wert: (max / gesamt) * 100, anzeige: `${Math.round((max / gesamt) * 100)} % · ${kpis.mrr.anzeige}` } : { ...kpis.mrr, wert: null, ampel: 'grau' };
  }
  // Ansprechbar: Kpi liefert die Anzahl — hier der Anteil.
  if (kpis.ansprechbar) {
    const aktiv = b.kontakte.filter(k => !ausgenommen(k)).length;
    kpis.ansprechbar = aktiv ? { ...kpis.ansprechbar, wert: (kpis.ansprechbar.wert ?? 0) / aktiv } : { ...kpis.ansprechbar, wert: null, ampel: 'grau' };
  }
  // Brevo (13.11., Paket B): Brevo-Kennungen aus den Tageswerten — NACH den Quellen, damit nichts aus der Kartei sie überschreibt.
  if (b.brevo) brevoAnwenden(kpis, b.brevo, b.crm.wertelisten);
  const messen: Record<string, (x: TraktionBestand) => Messung> = {};
  for (const def of [...TRAKTION_KENNZAHLEN, ...WEBSEITE_KENNZAHLEN, ...MOTOR_KENNZAHLEN]) messen[def.id] = x => messung(x, def, kpis[def.id]);
  const schwellen = { ...(b.schwellen ?? {}), ...zielSchwellen(b.crm) };
  const anlaufBis = b.ersterLauf && /^\d{4}-\d{2}-\d{2}$/.test(b.ersterLauf) ? (() => { const d = new Date(`${b.ersterLauf}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + ANLAUF_TAGE); return d.toISOString().slice(0, 10); })() : undefined;
  const alle = [...TRAKTION_KENNZAHLEN, ...(b.webseite?.aktiv ? WEBSEITE_KENNZAHLEN : []), ...(mitMotor ? MOTOR_KENNZAHLEN : [])];
  // Unter Brevo: Kartei-Kennzahlen raus aus dem Modell (sonst drückten Lücken die Abdeckung), die leere Säule „Grundlage“ ebenso.
  const kennzahlenDefs = b.brevo ? alle.filter(k => !faelltUnterBrevoWeg(k.id)) : alle;
  const saeulen = b.brevo ? TRAKTION_SAEULEN.filter(s => kennzahlenDefs.some(k => k.saeule === s.id)) : TRAKTION_SAEULEN;
  return berechneModell({ saeulen, kennzahlen: kennzahlenDefs, messen, bestand: b, schwellen, stand: b.heute, scope: 'markttraktion', geometrisch: true, ...(anlaufBis ? { anlaufBis } : {}) });
}

/** Die alte Form (Score, Welten) — für Scoreboard-Verlauf und Business-Index. */
export function alsTraktion(idx: TraktionsIndex): Traktion {
  const welten = WELTEN.map(w => {
    const s = idx.saeulen.find(x => x.id === w.id);
    return { ...w, score: s?.score != null && !s.zuDuenn ? s.score : null, gemessen: s?.kennzahlen.filter(k => k.gemessen).length ?? 0, von: s?.kennzahlen.length ?? 0, kpis: [] };
  });
  const ohne = welten.filter(w => w.score === null).map(w => w.label);
  const mit = welten.filter(w => w.score !== null);
  const anlauf = idx.vorlaeufig ? `Anlaufphase bis ${idx.vorlaeufig.bis.slice(8, 10)}.${idx.vorlaeufig.bis.slice(5, 7)}. — ` : '';
  return {
    score: idx.index, welten, vorlaeufig: (ohne.length > 0 && mit.length > 0) || !!idx.vorlaeufig,
    hinweis: !mit.length ? 'Noch nichts gemessen — der Score entsteht mit den ersten Power Hours, Beiträgen und Events.'
      : `${anlauf}${ohne.length ? `vorläufig — ${ohne.join(' und ')} noch ohne Messung, gerechnet über ${mit.map(w => w.label).join(' und ')}` : anlauf ? 'vorläufig, über alle drei Welten' : 'über alle drei Welten'}`,
  };
}

export { IM_SCORE, GRUNDLAGE };
