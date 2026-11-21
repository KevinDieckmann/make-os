// ─── Brevo — Kennzahlen aus den Rohdaten (rein, 13.11.2026, Paket A) ─────────────────────────────────────────────────────
// Kevin 13.11. (BREVO_PLAN.md, Abschnitt 2): dieselben Kennzahlen wie bisher, nur aus Brevo gerechnet — gleiche Kennung, gleiche
// Bedeutung, gleiches Fenster, gleiche Einheit wie in lib/crm/kennzahlen.ts und lib/crm/marketing.ts, damit der Traktions-Index (Paket B)
// sie ohne Umrechnung nimmt. Was Brevo nicht sauber trägt, bleibt `null` MIT Grund — nie geschätzt.
//
// Datenschutz: hier kommen nur SCHLANKE Formen an (`DealKurz`, `TaskKurz`, `KampagneKurz`) — Kennungen, Zahlen, Tage. Keine Namen, keine
// Adressen, keine Deal-Namen; die Abbildung aus der Brevo-Antwort macht abgleich.ts und verwirft alles andere sofort.
//
// Belegt (abgerufen 13.11.2026):
//   Deals  https://developers.brevo.com/reference/get-all-deals — Attribute u. a. amount, created_at, deal_stage, pipeline,
//          stage_updated_at, last_activity_date; KEIN Feld „gewonnen/verloren“ (→ Stufen-Zuordnung in den Einstellungen)
//   Tasks  https://developers.brevo.com/reference/get-all-tasks — date, done, dealsIds, taskTypeId, createdAt, updatedAt; KEIN
//          Erledigt-Zeitpunkt
//   Typen  https://developers.brevo.com/reference/get-all-task-types — { id, title } (Email, Call, Meeting, Todo, Lunch, Deadline, LinkedIn)
//   Kampagnen https://developers.brevo.com/reference/get-email-campaigns — sentDate, statistics.globalStats.{sent, unsubscriptions}
//   Liste  https://developers.brevo.com/reference/get-list — Abonnenten-Zähler (Stand jetzt, keine Zeitreihe); Annahme: `totalSubscribers`
//          = aktive Abonnenten (abgleich.ts)
// Annahmen (im Code an der Stelle genannt): Abschlusstag eines Deals = `stage_updated_at`; Erledigt-Tag eines Tasks = `updatedAt`;
// `amount` = Gesamtwert des Deals; Gesprächstag = `date` des erledigten Tasks.

import type { Kpi, KpiAmpel } from '@/lib/crm/kennzahlen';
import { messlatte } from '@/lib/crm/kennzahlen';
import { WIN_RATE, WIN_RATE_TEXT } from '@/lib/crm/pipeline';
import type { Wertelisten } from '@/lib/crm/typen';
import { tagVon } from '@/lib/zeit';
import { quoteVon, hatKategorie, type BrevoEinstellungen, type StufenKategorie } from './einstellungen';

/** Mindestmenge für Quoten (wie lib/crm/deal-auswertung.ts und lib/crm/marketing.ts). */
export const MINDESTMENGE = 5;
/** „Hängt“: ohne Bewegung länger als so viele Tage (wie die Deal-Ampel in pipeline.ts). */
export const HAENGT_TAGE = 30;

export const SALES_KENNZAHLEN = ['sql_30', 'erstgespraeche', 'pipeline', 'umsatz_ziel', 'zyklus', 'haengt_wert', 'ohne_schritt', 'win_rate', 'followup_puenktlich', 'ueberfaellig', 'gespraeche', 'power_hours'] as const;
export const MARKETING_KENNZAHLEN = ['anfragen_90', 'newsletter_netto', 'abmeldequote', 'marketing_anteil'] as const;
export const MOTOR_KENNZAHLEN_BREVO = ['motor_gesendet', 'motor_antworten'] as const;
export const BREVO_KENNZAHLEN = [...SALES_KENNZAHLEN, ...MARKETING_KENNZAHLEN, ...MOTOR_KENNZAHLEN_BREVO] as const;
export type BrevoKennung = typeof BREVO_KENNZAHLEN[number];

// ── Schlanke Formen (ohne Personenbezug) ──
export interface DealKurz { id: string; stufe: string; betrag: number; angelegt: string | null; stufeSeit: string | null; letzteAktivitaet: string | null; /** Herkunft zählt als Marketing (nur Ja/Nein, kein Wert). */ marketing: boolean }
export interface TaskKurz { id: string; typ: string | null; faellig: string | null; erledigt: boolean; geaendert: string | null; deals: string[] }
export interface KampagneKurz { gesendetAm: string | null; gesendet: number; abmeldungen: number }

export interface BrevoRoh {
  /** null = nicht abgefragt (keine Pipeline eingestellt); `vollstaendig: false` = mehr Seiten als erlaubt. */
  deals: { liste: DealKurz[]; vollstaendig: boolean } | null;
  tasksOffen: { liste: TaskKurz[]; vollstaendig: boolean } | null;
  /** Erledigte Tasks mit Fälligkeit in den letzten 90 Tagen. */
  tasksErledigt: { liste: TaskKurz[]; vollstaendig: boolean } | null;
  taskTypen: { id: string; titel: string }[] | null;
  kampagnen: KampagneKurz[] | null;
  /** Abonnenten der Newsletter-Liste heute (null = keine Liste eingestellt bzw. nicht gefunden). */
  abonnenten: number | null;
  /** Gespeicherter Abonnenten-Stand vom Tag vor 30 Tagen (aus `brevo-kennzahlen`), null = noch nicht vorhanden. */
  abonnentenVor30: number | null;
  /** Kontakte in der Anfragen-Liste, die in 90 Tagen angelegt wurden (null = keine Liste eingestellt). */
  anfragen90: number | null;
}

export interface BrevoWerte {
  werte: Record<string, number | null>;
  /** Warum eine Zahl fehlt (nur bei `null`). */
  gruende: Record<string, string>;
  /** Kurze Herkunft der Zahl (nur Zahlen, nie Namen). */
  quellen: Record<string, string>;
  /** Nebenwerte für spätere Tage (z. B. Abonnenten für „Newsletter netto“). */
  roh: { abonnenten?: number };
}

const tagMinus = (heute: string, n: number) => { const d = new Date(`${heute}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const tag = (iso: string | null): string | null => (iso ? tagVon(iso) : null);
const tageZwischen = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
/** Gesprächs-Typen ohne Einstellung: nach dem Titel (Anruf/Call, Meeting, Lunch, Termin). */
const GESPRAECH_TITEL = /\b(call|anruf|telefon|meeting|lunch|termin|gespräch)\b/i;

/** Die Kategorie einer Brevo-Stufe — ohne Zuordnung null. */
const kat = (e: BrevoEinstellungen, stufe: string): StufenKategorie | null => e.stufen[stufe]?.kategorie ?? null;
const OFFEN: readonly StufenKategorie[] = ['offen', 'erstgespraech', 'sql', 'angebot'];

/**
 * Alle Kennzahlen eines Tages aus den Rohdaten. `heute` = Berliner Tag. `ziele` = Stammdaten › Wertelisten › Ziele (für Neuumsatz).
 */
export function brevoKennzahlen(roh: BrevoRoh, e: BrevoEinstellungen, heute: string, ziele?: Wertelisten['ziele'] | null): BrevoWerte {
  const werte: Record<string, number | null> = {};
  const gruende: Record<string, string> = {};
  const quellen: Record<string, string> = {};
  const setze = (id: BrevoKennung, wert: number | null, text: string) => { werte[id] = wert; if (wert === null) gruende[id] = text; else quellen[id] = text; };
  const vor7 = tagMinus(heute, 6), vor30 = tagMinus(heute, 29), vor90 = tagMinus(heute, 89);

  // ── Deals ──
  const deals = roh.deals;
  const zuordnung = Object.keys(e.stufen).length > 0;
  const dealGrund = !e.pipelineId ? 'keine Pipeline eingestellt (Markttraktion › Brevo)' : !deals ? 'Deals nicht gelesen' : !zuordnung ? 'Stufen noch nicht zugeordnet' : null;
  const unvollst = deals && !deals.vollstaendig ? ' (mehr Deals als ein Lauf liest — Zahl unvollständig)' : '';
  if (dealGrund || !deals) {
    for (const id of ['sql_30', 'erstgespraeche', 'pipeline', 'umsatz_ziel', 'zyklus', 'haengt_wert', 'ohne_schritt', 'win_rate', 'marketing_anteil'] as const) setze(id, null, dealGrund ?? 'Deals nicht gelesen');
  } else {
    const ds = deals.liste;
    const mitKat = ds.map(d => ({ d, k: kat(e, d.stufe) }));
    const ohneZuordnung = mitKat.filter(x => !x.k).length;
    const hinweisZ = ohneZuordnung ? ` · ${ohneZuordnung} Deals in nicht zugeordneten Stufen zählen nicht` : '';
    const angelegtIn = (ab: string) => mitKat.filter(x => { const t = tag(x.d.angelegt); return !!t && t >= ab && t <= heute; });

    // sql_30 — Annahme: SQL = in 30 Tagen angelegt UND heute in SQL, Angebot oder gewonnen (verloren zählt nicht; Brevo hat keine Historie).
    if (!hatKategorie(e, 'sql')) setze('sql_30', null, 'keine Stufe als „SQL“ zugeordnet');
    else { const n = angelegtIn(vor30).filter(x => x.k === 'sql' || x.k === 'angebot' || x.k === 'gewonnen').length; setze('sql_30', n, `in 30 Tagen angelegte Deals, heute ab SQL${hinweisZ}${unvollst}`); }

    // erstgespraeche — Annahme: Deals, die in 30 Tagen angelegt wurden und das Erstgespräch erreicht haben (Stufe Erstgespräch oder später).
    if (!hatKategorie(e, 'erstgespraech')) setze('erstgespraeche', null, 'keine Stufe als „Erstgespräch“ zugeordnet — Brevo zählt Gespräche je Person sonst nicht');
    else { const n = angelegtIn(vor30).filter(x => x.k === 'erstgespraech' || x.k === 'sql' || x.k === 'angebot' || x.k === 'gewonnen').length; setze('erstgespraeche', n, `in 30 Tagen angelegte Deals ab Erstgespräch${hinweisZ}${unvollst}`); }

    const offen = mitKat.filter(x => x.k && OFFEN.includes(x.k));
    // pipeline — Σ Betrag × Quote der Stufe (Zuordnung, sonst Vorgabe der Kategorie), in Euro.
    if (!offen.length) setze('pipeline', null, 'keine offenen Deals');
    else { const g = offen.reduce((a, x) => a + x.d.betrag * ((quoteVon(e, x.d.stufe) ?? 0) / 100), 0); const o = offen.reduce((a, x) => a + x.d.betrag, 0); setze('pipeline', Math.round(g * 100) / 100, `offen ${Math.round(o / 1000)} T€ in ${offen.length} Deals, gewichtet mit der Quote je Stufe${unvollst}`); }

    // Abschlusstag — Annahme: `stage_updated_at` (letzter Stufenwechsel; Brevo liefert keine Historie).
    const abschluss = (d: DealKurz) => tag(d.stufeSeit) ?? tag(d.angelegt);
    const gewonnen = mitKat.filter(x => x.k === 'gewonnen'), verloren = mitKat.filter(x => x.k === 'verloren');

    // umsatz_ziel — Neuumsatz des laufenden Monats in % des Ziels (ganze Prozent).
    const monat = heute.slice(0, 7);
    const imMonat = gewonnen.filter(x => abschluss(x.d)?.slice(0, 7) === monat);
    const neuumsatz = imMonat.reduce((a, x) => a + x.d.betrag, 0);
    const zielU = ziele?.umsatzNeuMonat ?? 0;
    if (!(zielU > 0)) setze('umsatz_ziel', null, 'Ziel fehlt — Stammdaten › Wertelisten › Ziele');
    else setze('umsatz_ziel', Math.round((neuumsatz / zielU) * 100), `${Math.round(neuumsatz)} € gewonnen im ${monat} (${imMonat.length} Deals)${unvollst}`);

    // zyklus — Median der Tage von Anlage bis gewonnen, ab 5 gewonnenen Deals (Median wie dealZyklus: Element n/2 abgerundet).
    const laengen = gewonnen.map(x => { const a = tag(x.d.angelegt), b = abschluss(x.d); return a && b ? tageZwischen(a, b) : null; }).filter((n): n is number => n !== null && n >= 0).sort((a, b) => a - b);
    if (laengen.length < MINDESTMENGE) setze('zyklus', null, `erst ab ${MINDESTMENGE} gewonnenen Deals (${laengen.length})`);
    else setze('zyklus', laengen[Math.floor(laengen.length / 2)], `${laengen.length} gewonnene Deals, Anlage bis gewonnen`);

    // win_rate — gewonnen ÷ entschieden in 180 Tagen, ab 10 Entscheidungen (WIN_RATE, dieselbe Regel).
    const ab = tagMinus(heute, WIN_RATE.tage);
    const gF = gewonnen.filter(x => (abschluss(x.d) ?? '') >= ab).length, vF = verloren.filter(x => (abschluss(x.d) ?? '') >= ab).length;
    if (!hatKategorie(e, 'gewonnen') || !hatKategorie(e, 'verloren')) setze('win_rate', null, 'Stufen „gewonnen“ und „verloren“ nicht zugeordnet');
    else if (gF + vF < WIN_RATE.mindestens) setze('win_rate', null, WIN_RATE_TEXT.erstAb(gF, vF));
    else setze('win_rate', Math.round((gF / (gF + vF)) * 100), `${gF} gewonnen, ${vF} verloren`);

    // Tasks je Deal (für „hängt“ und „ohne Schritt“).
    const tOffen = roh.tasksOffen?.liste ?? null;
    const offeneJeDeal = new Map<string, TaskKurz[]>();
    for (const t of tOffen ?? []) for (const id of t.deals) offeneJeDeal.set(id, [...(offeneJeDeal.get(id) ?? []), t]);

    // haengt_wert — Anteil des offenen Werts (ganze %), dessen Deal hängt: nächster Schritt überfällig oder > 30 Tage ohne Bewegung
    // (Bewegung = last_activity_date, sonst stage_updated_at, sonst created_at — wie die Deal-Ampel).
    const gesamt = offen.reduce((a, x) => a + x.d.betrag, 0);
    if (!(gesamt > 0)) setze('haengt_wert', null, 'keine offenen Deals mit Wert');
    else {
      const rot = offen.filter(x => {
        const ueber = (offeneJeDeal.get(x.d.id) ?? []).some(t => { const f = tag(t.faellig); return !!f && f < heute; });
        const bewegt = tag(x.d.letzteAktivitaet) ?? tag(x.d.stufeSeit) ?? tag(x.d.angelegt);
        return ueber || (!!bewegt && tageZwischen(bewegt, heute) > HAENGT_TAGE);
      }).reduce((a, x) => a + x.d.betrag, 0);
      setze('haengt_wert', Math.round((rot / gesamt) * 100), `${Math.round(rot / 1000)} T€ von ${Math.round(gesamt / 1000)} T€ ohne Bewegung oder überfällig${unvollst}`);
    }

    // ohne_schritt — offene Deals ohne offenen Task (der nächste Schritt ist in Brevo ein Task am Deal).
    if (!offen.length) setze('ohne_schritt', null, 'keine offenen Deals');
    else if (!tOffen) setze('ohne_schritt', null, 'Tasks nicht gelesen');
    else setze('ohne_schritt', offen.filter(x => !offeneJeDeal.has(x.d.id)).length, `${offen.length} offene Deals · nächster Schritt = offener Task am Deal`);

    // marketing_anteil — neue Deals (90 Tage) mit Marketing-Herkunft ÷ neue Deals, ab 5 (Bruch 0–1 wie marketing.ts).
    const neu = angelegtIn(vor90);
    if (!e.herkunftFeld || !e.marketingWerte.length) setze('marketing_anteil', null, 'Herkunfts-Feld und Marketing-Werte nicht eingestellt');
    else if (neu.length < MINDESTMENGE) setze('marketing_anteil', null, neu.length ? `Quote erst ab ${MINDESTMENGE} Deals (${neu.length})` : 'kein neuer Deal in 90 Tagen');
    else { const mk = neu.filter(x => x.d.marketing).length; setze('marketing_anteil', mk / neu.length, `${mk} von ${neu.length} neuen Deals mit Marketing-Herkunft${unvollst}`); }
  }

  // ── Tasks: Follow-ups und Gespräche ──
  const tOffen = roh.tasksOffen, tErl = roh.tasksErledigt;
  const tUnvollst = (tOffen && !tOffen.vollstaendig) || (tErl && !tErl.vollstaendig) ? ' (mehr Tasks als ein Lauf liest — Zahl unvollständig)' : '';
  if (!tOffen || !tErl) {
    for (const id of ['followup_puenktlich', 'ueberfaellig', 'gespraeche'] as const) setze(id, null, 'Tasks nicht gelesen');
  } else {
    const alle = tOffen.liste.length + tErl.liste.length;
    // ueberfaellig — offene Tasks mit Fälligkeit vor heute.
    if (!alle) setze('ueberfaellig', null, 'noch keine Tasks in Brevo');
    else setze('ueberfaellig', tOffen.liste.filter(t => { const f = tag(t.faellig); return !!f && f < heute; }).length, `offene Tasks mit Fälligkeit vor heute${tUnvollst}`);

    // followup_puenktlich — erledigt in 30 Tagen (Erledigt-Tag = updatedAt, Annahme), pünktlich wenn ≤ fällig; verpasst = offen und in den
    // 30 Tagen fällig geworden (Annahme: Brevo kennt kein „verpasst“). Quote ab 5.
    const erl = tErl.liste.filter(t => { const g = tag(t.geaendert); return !!g && g >= vor30 && g <= heute; });
    const puenktlich = erl.filter(t => { const g = tag(t.geaendert), f = tag(t.faellig); return !!g && !!f && g <= f; }).length;
    const verpasst = tOffen.liste.filter(t => { const f = tag(t.faellig); return !!f && f >= vor30 && f < heute; }).length;
    const n = erl.length + verpasst;
    if (n < MINDESTMENGE) setze('followup_puenktlich', null, `erst ab ${MINDESTMENGE} erledigten oder verpassten Tasks (${n})`);
    else setze('followup_puenktlich', Math.round((puenktlich / n) * 100), `${puenktlich} von ${n} am Tag oder davor erledigt${tUnvollst}`);

    // gespraeche — erledigte Tasks eines Gesprächs-Typs mit Termin in den letzten 7 Tagen.
    const typen = roh.taskTypen;
    const gTypen = new Set(e.gespraechTypen.length ? e.gespraechTypen : (typen ?? []).filter(t => GESPRAECH_TITEL.test(t.titel)).map(t => t.id));
    if (!gTypen.size) setze('gespraeche', null, e.gespraechTypen.length ? 'Gesprächs-Typen unbekannt' : 'keine Task-Typen für Gespräche gefunden — in den Einstellungen wählen');
    else setze('gespraeche', tErl.liste.filter(t => { const d = tag(t.faellig); return !!t.typ && gTypen.has(t.typ) && !!d && d >= vor7 && d <= heute; }).length, `erledigte Anrufe, Meetings und Termine in 7 Tagen${tUnvollst}`);
  }
  setze('power_hours', null, 'Power Hours gibt es in Brevo nicht');

  // ── Marketing ──
  // abmeldequote — letzte versendete Kampagne: Abmeldungen ÷ gesendet (Bruch 0–1 wie marketing.ts).
  const k = (roh.kampagnen ?? []).filter(c => c.gesendet > 0 && c.gesendetAm).sort((a, b) => (a.gesendetAm! < b.gesendetAm! ? 1 : -1))[0];
  if (!roh.kampagnen) setze('abmeldequote', null, 'Kampagnen nicht gelesen');
  else if (!k) setze('abmeldequote', null, 'noch keine versendete Kampagne mit Zahlen');
  else setze('abmeldequote', k.abmeldungen / k.gesendet, `${k.abmeldungen} von ${k.gesendet} · letzte Kampagne am ${tag(k.gesendetAm)}`);

  // newsletter_netto — Abonnenten heute minus vor 30 Tagen (Brevo liefert nur den Stand; die Zeitreihe bauen wir selbst je Tag).
  if (roh.abonnenten === null) setze('newsletter_netto', null, e.newsletterListe ? 'Newsletter-Liste nicht gefunden' : 'keine Newsletter-Liste eingestellt');
  else if (roh.abonnentenVor30 === null) setze('newsletter_netto', null, `Vergleich erst nach 30 Tagen Messung (heute ${roh.abonnenten} Abonnenten)`);
  else { const d = roh.abonnenten - roh.abonnentenVor30; setze('newsletter_netto', d, `${roh.abonnenten} Abonnenten heute, ${roh.abonnentenVor30} vor 30 Tagen`); }

  // anfragen_90 — Kontakte der Anfragen-Liste, angelegt in 90 Tagen (Annahme: Anlage = Anfrage).
  if (roh.anfragen90 === null) setze('anfragen_90', null, e.anfragenListe ? 'Anfragen-Liste nicht gefunden' : 'keine Anfragen-Liste eingestellt');
  else setze('anfragen_90', roh.anfragen90, 'in 90 Tagen neu in der Anfragen-Liste');

  // Kampagnen-Motor (1:1-Mails mit Antworten) — Brevo-Kampagnen sind Massenmails, die Statistik kennt keine Antworten.
  setze('motor_gesendet', null, 'Brevo-Kampagnen sind keine 1:1-Mails des Kampagnen-Motors');
  setze('motor_antworten', null, 'Brevo meldet keine Antworten auf Kampagnen');

  return { werte, gruende, quellen, roh: roh.abonnenten !== null ? { abonnenten: roh.abonnenten } : {} };
}

// ── Anzeige als Kpi (dieselbe Form wie lib/crm/kennzahlen.ts; Ampel nach denselben Schwellen) ──
const stufe = (v: number, gruen: number, gelb: number, hoeherBesser = true): KpiAmpel => (hoeherBesser ? (v >= gruen ? 'gruen' : v >= gelb ? 'gelb' : 'rot') : (v <= gruen ? 'gruen' : v <= gelb ? 'gelb' : 'rot'));
const prozent = (q: number) => `${(q * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`;

interface Def { label: string; ziel: (w?: Pick<Wertelisten, 'ziele'> | null) => string; anzeige: (v: number) => string; ampel: (v: number, w?: Pick<Wertelisten, 'ziele'> | null) => KpiAmpel }
const zahl = (v: number) => String(v);
const DEFS: Record<BrevoKennung, Def> = {
  sql_30: { label: 'Neue SQL · 30 Tage', ziel: w => `≥ ${messlatte(w).sql30.gruen} je Monat`, anzeige: zahl, ampel: (v, w) => { const m = messlatte(w); return stufe(v, m.sql30.gruen, m.sql30.rot); } },
  erstgespraeche: { label: 'Neue Erstgespräche · 30 Tage', ziel: () => '≥ 4 je Monat', anzeige: zahl, ampel: v => stufe(v, 4, 2) },
  pipeline: { label: 'Pipeline gewichtet', ziel: () => '≥ 3 × Umsatzlücke 90 Tage', anzeige: v => `${Math.round(v / 1000)} T€`, ampel: () => 'grau' },
  umsatz_ziel: { label: 'Neuumsatz gegen Ziel · Monat', ziel: w => (w?.ziele?.umsatzNeuMonat ? `${Math.round(w.ziele.umsatzNeuMonat / 1000)} T€ je Monat` : 'Ziel eintragen'), anzeige: v => `${v} %`, ampel: v => stufe(v, 100, 50) },
  zyklus: { label: 'Sales-Zyklus · Median', ziel: () => '≤ 60 Tage', anzeige: v => `${v} Tage`, ampel: v => stufe(v, 60, 120, false) },
  haengt_wert: { label: 'Hängt · nach Wert', ziel: () => '≤ 15 %', anzeige: v => `${v} %`, ampel: v => stufe(v, 15, 40, false) },
  ohne_schritt: { label: 'Deals ohne nächsten Schritt', ziel: () => '0', anzeige: zahl, ampel: v => stufe(v, 0, 2, false) },
  win_rate: { label: WIN_RATE_TEXT.label, ziel: () => WIN_RATE_TEXT.ziel, anzeige: v => `${v} %`, ampel: v => stufe(v, WIN_RATE.gruen, WIN_RATE.rot) },
  followup_puenktlich: { label: 'Follow-ups pünktlich · 30 Tage', ziel: () => '≥ 80 %', anzeige: v => `${v} %`, ampel: v => stufe(v, 80, 60) },
  ueberfaellig: { label: 'Überfällige Follow-ups', ziel: () => '0', anzeige: zahl, ampel: v => stufe(v, 0, 5, false) },
  gespraeche: { label: 'Echte Gespräche · 7 Tage', ziel: w => `≥ ${messlatte(w).gespraeche.gruen} je Woche`, anzeige: zahl, ampel: (v, w) => { const m = messlatte(w); return stufe(v, m.gespraeche.gruen, m.gespraeche.rot); } },
  power_hours: { label: 'Power Hours · 7 Tage', ziel: () => '≥ 4 je Woche', anzeige: zahl, ampel: v => stufe(v, 4, 2) },
  anfragen_90: { label: 'Anfragen · 90 Tage', ziel: () => '≥ 6 je Quartal', anzeige: zahl, ampel: v => stufe(v, 6, 2) },
  newsletter_netto: { label: 'Newsletter netto · 30 Tage', ziel: () => '> 0 je Monat', anzeige: v => (v > 0 ? `+${v}` : String(v)), ampel: v => (v > 0 ? 'gruen' : v === 0 ? 'gelb' : 'rot') },
  abmeldequote: { label: 'Abmeldequote letzte Ausgabe', ziel: () => '< 0,5 %', anzeige: prozent, ampel: v => (v < 0.005 ? 'gruen' : v <= 0.01 ? 'gelb' : 'rot') },
  marketing_anteil: { label: 'Neue Deals aus Marketing · 90 Tage', ziel: () => '≥ 25 %', anzeige: v => `${Math.round(v * 100)} %`, ampel: v => stufe(v, 0.25, 0.1) },
  motor_gesendet: { label: 'Kampagnen-Mails gesendet · 30 Tage', ziel: () => '≥ 20', anzeige: zahl, ampel: v => stufe(v, 20, 5) },
  motor_antworten: { label: 'Antwortquote Kampagnen-Mails · 30 Tage', ziel: () => '≥ 5 %', anzeige: v => `${v} %`, ampel: v => stufe(v, 5, 2) },
};

/** Die gespeicherten Werte eines Tages als Kpi-Zeilen (für Anzeige und den Traktions-Index in Paket B). */
export function alsKpis(t: Pick<BrevoWerte, 'werte' | 'gruende' | 'quellen'>, w?: Pick<Wertelisten, 'ziele'> | null): Kpi[] {
  return BREVO_KENNZAHLEN.map(id => {
    const d = DEFS[id];
    const v = t.werte[id];
    const hat = typeof v === 'number' && Number.isFinite(v);
    return { id, label: d.label, wert: hat ? v : null, anzeige: hat ? d.anzeige(v) : '—', ampel: hat ? d.ampel(v, w) : 'grau', ziel: d.ziel(w), quelle: `Brevo · ${(hat ? t.quellen[id] : t.gruende[id]) ?? 'keine Angabe'}` };
  });
}
