// ─── Team-Freigaben (13.11., Kevin: „Teammitglieder dürfen NUR auf Freigegebenes zugreifen“) — EINE reine Regel-Datei ───────────────
// Gilt NUR für Konten „operativ“ (finanzRecht `business` + `operativ: true`, EINE Konto-Sicht lib/zugang/konto-sicht.ts). Für alle anderen
// (Inhaber, Partner „nur Business“, volle Mitglieder) ändert diese Datei nichts — sie werden nie gefragt.
//
// Regel „Standard = verboten“ (Whitelist): ein operatives Konto erreicht NUR die API-Routen in `OPERATIV_ROUTEN` (je Route Methoden + Modul
// bzw. `immer`) und nur die Seiten in `OPERATIV_SEITEN`. Eine NEUE Route steht hier nicht → für operative Konten automatisch gesperrt (403).
// Durchgesetzt wird zentral in middleware.ts (fail-closed: ist die Freigabe nicht lesbar, gilt nur `immer`); die erlaubten Routen filtern
// ihre Daten zusätzlich selbst (lib/zugang/freigabe-server.ts → Aufgaben, Planung, Fulfillment, Website).
//
// Datenmodell (additiv, optional):
//   · Konto.freigabe = { gesellschaften: Gesellschaftskennung[]; module: FreigabeModul[] } — setzt nur der Inhaber (PUT /api/konto/haushalt).
//     Fehlt sie an einem operativen Konto, gilt „nichts freigegeben“ (nur Konto, Anmelden, Glocke, Neuigkeiten).
//   · Project.freigabe = Konto-Speichernamen — welches operative Konto dieses Projekt sieht (Aufgaben-Schreibweg; ändern nur Inhaber/volles Mitglied).
// Diese Datei importiert nichts Laufzeitliches (Edge: die Middleware liest sie).

/**
 * Die Module, die ein Inhaber einem operativen Konto freigeben kann. Formulare, Checks und Eingänge gehören zu `websites`.
 * `crm` (13.11. spät, Kevin: „Das CRM bleibt in MAKE OS … dürfen nur auf die Sachen zugreifen, die ihnen freigegeben sind“) = Kontakte & Deals
 * der freigegebenen Gesellschaften — EINE Sicht lib/crm/team-sicht.ts, EINE Route /api/team/crm. Die übrigen CRM-/Kartei-Routen bleiben gesperrt.
 */
export type FreigabeModul = 'aufgaben' | 'planung' | 'fulfillment' | 'websites' | 'crm';
export const FREIGABE_MODULE: readonly FreigabeModul[] = ['aufgaben', 'planung', 'fulfillment', 'websites', 'crm'];
export const MODUL_NAME: Record<FreigabeModul, string> = { aufgaben: 'Aufgaben', planung: 'Planung & Ziele', fulfillment: 'Fulfillment', websites: 'Websites & Formulare', crm: 'Kontakte & Deals' };

/** Freigegebene Gesellschaften (feste Kennungen, die rechnen und Spaces tragen — kdc · kdv · ug). */
export type FreigabeGesellschaft = 'kdc' | 'kdv' | 'ug';
const GESELLSCHAFT_KENNUNG = /^(kdc|kdv|ug)$/;

export interface Freigabe {
  gesellschaften: FreigabeGesellschaft[];
  module: FreigabeModul[];
  /**
   * Mandanten-Spaces `m-<firma>`, deren Mandat zu einer freigegebenen Gesellschaft gehört (14.11., Prüfung) — rechnet NUR der Server
   * (`freigabeFuer`, aus dem CRM), nie gespeichert und nie aus dem Konto gelesen. Fehlt es, zählt kein Mandanten-Space (fail-closed).
   */
  mandanten?: readonly string[];
}
export const KEINE_FREIGABE: Freigabe = Object.freeze({ gesellschaften: [], module: [] }) as Freigabe;

/** Säubert eine Freigabe (Schreibweg + Lesen): nur bekannte Kennungen, ohne Doppelte, sortiert. Unsinn → null. */
export function freigabeSaeubern(v: unknown): Freigabe | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as { gesellschaften?: unknown; module?: unknown };
  if (!Array.isArray(o.gesellschaften) || !Array.isArray(o.module)) return null;
  if (o.gesellschaften.length > 10 || o.module.length > 10) return null;
  if (o.gesellschaften.some(g => typeof g !== 'string' || !GESELLSCHAFT_KENNUNG.test(g))) return null;
  if (o.module.some(m => !FREIGABE_MODULE.includes(m as FreigabeModul))) return null;
  return {
    gesellschaften: Array.from(new Set(o.gesellschaften as FreigabeGesellschaft[])).sort(),
    module: FREIGABE_MODULE.filter(m => (o.module as string[]).includes(m)),
  };
}

/** Die Freigabe eines Kontos — fehlt sie oder ist sie kaputt: nichts freigegeben (fail-closed). Nur für operative Konten zu fragen. */
export const freigabeVon = (konto: { freigabe?: unknown } | null | undefined): Freigabe => freigabeSaeubern(konto?.freigabe) ?? KEINE_FREIGABE;
export const modulFrei = (f: Pick<Freigabe, 'module'>, m: FreigabeModul): boolean => f.module.includes(m);
export const gesellschaftFrei = (f: Pick<Freigabe, 'gesellschaften'>, g: unknown): boolean => typeof g === 'string' && (f.gesellschaften as string[]).includes(g);
/** Gleich (für das Änderungsprotokoll der Konten): dieselben Kennungen. */
export const freigabeText = (v: unknown): string => { const f = freigabeSaeubern(v); return f ? `${f.gesellschaften.join(',')}|${f.module.join(',')}` : ''; };

/**
 * Ein Projekt ist für ein operatives Konto freigegeben, wenn
 *   (1) das Modul `aufgaben` frei ist,
 *   (2) das Projekt das Konto in `freigabe` nennt (ausdrücklich, je Projekt — Kevins Wahl 13.11.) und
 *   (3) sein Space eine freigegebene Gesellschaft ist — oder ein Mandanten-Space `m-<firma>`, dessen Mandat zu einer freigegebenen Gesellschaft
 *       gehört (`mandanten`, vom Server aus dem CRM gerechnet — dieselbe Regel wie im Fulfillment: Gesellschaft des Mandats ∈ Freigabe).
 * Privat, Papierkorb/Archiv entscheidet die vorhandene Aufgaben-Sicht davor.
 */
export function projektFrei(p: { spaceId?: string; freigabe?: unknown } | null | undefined, person: string, f: Freigabe): boolean {
  if (!p || !modulFrei(f, 'aufgaben')) return false;
  if (!Array.isArray(p.freigabe) || !p.freigabe.includes(person)) return false;
  const s = p.spaceId ?? '';
  return gesellschaftFrei(f, s) || (/^m-[A-Za-z0-9_-]{1,80}$/.test(s) && !!f.mandanten?.includes(s));
}

/**
 * Websites & Formulare (Inhalte, Eingänge, Checks) gehören der Website DER INSTANZ — nicht einer einzelnen Gesellschaft. Ein operatives Konto
 * bekommt sie, wenn das Modul `websites` UND mindestens eine Gesellschaft freigegeben ist. Ohne CRM-Übernahme, ohne Einstellungen, ohne Löschen,
 * ohne Startwerte und ohne Preise aus dem Produktkatalog (die Routen filtern selbst).
 */
export const websitesFrei = (f: Freigabe): boolean => modulFrei(f, 'websites') && f.gesellschaften.length > 0;
/** Aktionen der Website-/Check-Routen, die ein Team-Konto nie auslöst (CRM, Einstellungen, endgültig löschen — auch `verwerfen` eines Eingangs). */
export const TEAM_WEBSITE_GESPERRT: readonly string[] = ['uebernehmen', 'crm', 'einstellungen', 'loeschen', 'verwerfen', 'startwerte'];

/**
 * Vorbelegte Freigabe einer Team-Einladung (änderbar unter Haushalt): MAKE Innovation (`ug`) mit den Arbeits-Modulen — Kontakte & Deals (`crm`)
 * bewusst NICHT vorbelegt (13.11. spät): Personendaten gibt der Inhaber ausdrücklich je Konto frei.
 */
export const TEAM_EINLADUNG_VORGABE: Freigabe = { gesellschaften: ['ug'], module: FREIGABE_MODULE.filter(m => m !== 'crm') };

/** Karten der Startseite eines Team-Kontos: Widget-Art → Modul (nur diese; alles andere zeigt der Server gar nicht erst). */
export const TEAM_WIDGETS: Readonly<Record<string, FreigabeModul>> = { aufgaben: 'aufgaben', ziele: 'planung', fulfillment: 'fulfillment' };
export const teamWidgetFrei = (f: Freigabe, art: string): boolean => { const m = TEAM_WIDGETS[art]; return !!m && modulFrei(f, m); };
/** Flächen-Kennung der Startseite eines Team-Kontos (eigene Fläche — Layouts anderer Sichten gelten dort nicht). */
export const TEAM_FLAECHE = 'team-business';

// ── Whitelist der Routen ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type OperativZweck = FreigabeModul | 'immer';
export interface OperativRoute { methoden: readonly string[]; zweck: OperativZweck; warum: string }
const o = (methoden: string, zweck: OperativZweck, warum: string): OperativRoute => ({ methoden: methoden.split(','), zweck, warum });

/**
 * Pfad (wie im Routen-Register, ohne `/api/`) → erlaubte Methoden + Modul. NUR was hier steht, erreicht ein operatives Konto.
 * Jede Route hier filtert ihre Daten für operative Konten selbst (lib/zugang/freigabe-server.ts) — neue Einträge nur MIT diesem Filter
 * und einem Fall in tests/team-freigabe.test.ts.
 */
export const OPERATIV_ROUTEN: Readonly<Record<string, OperativRoute>> = {
  // immer: das eigene Konto, Anmelden/Abmelden, zweiter Faktor, Glocke, Neuigkeiten, Update-Hinweis, eigenes Layout, Einrichtung
  'konto/ich': o('GET,PUT', 'immer', 'Eigenes Konto (Name, Passwort).'),
  'konto/abmelden': o('POST', 'immer', 'Abmelden.'),
  'konto/zwei-faktor': o('POST', 'immer', 'Zweiten Faktor einrichten (Pflicht für operative Konten).'),
  'konto/geraete': o('GET,POST', 'immer', 'Eigene gemerkte Geräte.'),
  'meldungen': o('GET,POST', 'immer', 'Glocke — nur Meldungen zu Freigegebenem (gefiltert in der Route).'),
  'neuigkeiten': o('GET,POST', 'immer', 'Was ist neu (Business-Punkte).'),
  'system/update': o('GET', 'immer', 'Update-Hinweis im Kopf (keine Inhalte).'),
  'state/flaeche': o('GET,PUT', 'immer', 'Eigenes Layout der Startseite.'),
  'state/anwesenheit': o('POST', 'immer', 'Eigener Anwesenheits-Ping (Zeit je Bereich) — lesen, wer wo ist, nicht.'),
  // aufgaben
  'state/tasks': o('GET,PATCH', 'aufgaben', 'Aufgaben nur freigegebener Projekte (lib/aufgaben/freigabe-sicht.ts).'),
  'aufgaben/dateien': o('GET,POST,PATCH,DELETE', 'aufgaben', 'Dateien nur an freigegebenen Projekten/Aufgaben.'),
  'team': o('GET', 'aufgaben', 'Namen und Rollen des Teams (Zuständig an Aufgaben).'),
  // planung
  'state/ziele': o('GET', 'planung', 'Ziele, auf die ein freigegebenes Projekt einzahlt — nur lesen.'),
  'state/meilensteine': o('GET,PATCH', 'planung', 'Meilensteine dieser Ziele — schreiben nur Fortschritt/Erledigt.'),
  // fulfillment
  'fulfillment': o('GET', 'fulfillment', 'Fulfillment-Übersicht der freigegebenen Gesellschaften, ohne Kennzahlen/Beträge.'),
  'fulfillment/cockpit': o('GET', 'fulfillment', 'Mandats-Cockpit der freigegebenen Gesellschaften, ohne Kapazität.'),
  'fulfillment/fall': o('GET,POST,PATCH', 'fulfillment', 'Fall je Mandat der freigegebenen Gesellschaften.'),
  'brevo/gewonnen': o('GET,POST', 'fulfillment', 'Neuer Kunde: Projekt starten — gehört zum Fulfillment (Karten der eigenen Brevo-Zuordnung).'),
  // websites
  'website/intern': o('GET,PATCH', 'websites', 'Website-Inhalte der Instanz pflegen (ohne Startwerte).'),
  'website/eingang': o('GET,POST', 'websites', 'Website-Eingänge, die nicht ankamen.'),
  'check/intern': o('GET,POST', 'websites', 'Eingegangene Checks (ohne Einstellungen und ohne CRM-Übernahme).'),
  // crm — Kontakte & Deals der freigegebenen Gesellschaften (EINE Route; Filter lib/crm/team-sicht.ts). Kartei, Bestand, Import, Export,
  // Stammdaten, Datenschutz, Dubletten, Kennungs-Umzug und Manni-CRM bleiben gesperrt (stehen hier nicht).
  'team/crm': o('GET,POST', 'crm', 'Kontakte, Firmen, Deals, Follow-ups der freigegebenen Gesellschaften — gefiltert, ohne Löschen.'),
  // 14.11. (Kevin: „Stellen + senden, Rabatt braucht Freigabe.“): Angebote & Verträge der Sicht (lib/crm/team-angebot.ts) — Abweichung vom Katalog nur mit Freigabe.
  'team/angebot': o('GET,POST', 'crm', 'Angebote und Verträge der freigegebenen Gesellschaften: Katalog zum Listenpreis stellen und über Brevo senden, Abweichungen nur nach Freigabe.'),
  // 14.11. (Kevin): Vorlagen-Mails aus der Akte — die Route prüft die Team-CRM-Sicht (lib/brevo/team-senden.ts), fremder Kontakt → 403.
  'brevo/senden': o('POST', 'crm', 'EINE Vorlagen-Mail an einen Kontakt der Team-CRM-Sicht — fremde Kontakte 403, alle Versand-Prüfungen wie bei vollen Mitgliedern.'),
  'brevo/vorlagen': o('GET', 'crm', 'Liste der Vorlagen (Angaben, nie Text) für den Senden-Knopf — Abholen/Vorschau (POST) bleiben gesperrt.'),
};

/** Pfad `/api/a/b` gegen ein Register-Muster (`[id]` = ein Abschnitt). */
function passt(muster: string, teile: string[]): boolean {
  const m = muster.split('/');
  if (m.length !== teile.length) return false;
  return m.every((x, i) => (x.startsWith('[') && x.endsWith(']') ? !!teile[i] : x === teile[i]));
}

/** Der Whitelist-Eintrag zu einem API-Pfad (`/api/...`) — oder null. */
export function operativRoute(pfad: string): OperativRoute | null {
  if (!pfad.startsWith('/api/')) return null;
  const teile = pfad.slice(5).replace(/\/+$/, '').split('/');
  for (const [muster, e] of Object.entries(OPERATIV_ROUTEN)) if (passt(muster, teile)) return e;
  return null;
}

/** Darf ein operatives Konto mit diesen Modulen diesen API-Aufruf? (Middleware — fail-closed: unbekannt = nein.) */
export function operativApiErlaubt(pfad: string, methode: string, module: readonly string[]): boolean {
  const e = operativRoute(pfad);
  if (!e) return false;
  const m = methode.toUpperCase() === 'HEAD' ? 'GET' : methode.toUpperCase();
  if (!e.methoden.includes(m)) return false;
  return e.zweck === 'immer' || module.includes(e.zweck);
}

// ── Whitelist der Seiten ────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Seiten unter /os (Pfad-Muster, `*` = beliebig tief darunter) → Modul. Alles andere leitet auf die Startseite des Kontos. */
export const OPERATIV_SEITEN: readonly { muster: string; zweck: OperativZweck; nurMit?: Record<string, string> }[] = [
  { muster: '/os', zweck: 'immer' },
  { muster: '/os/konto', zweck: 'immer' },
  { muster: '/os/neuigkeiten', zweck: 'immer' },
  { muster: '/os/aufgaben', zweck: 'aufgaben' },
  { muster: '/os/planung', zweck: 'planung' },
  { muster: '/os/planung/[horizont]', zweck: 'planung' },
  { muster: '/os/planung/ziel/[id]', zweck: 'planung' },
  { muster: '/os/planung/meilenstein/[id]', zweck: 'planung' },
  { muster: '/os/mandate/fulfillment', zweck: 'fulfillment' },
  { muster: '/os/markttraktion', zweck: 'websites', nurMit: { s: 'website' } },
  { muster: '/os/team/kontakte', zweck: 'crm' },
];
/** Unterseiten der Planung, die nie freigegeben sind (Kapazität, Routinen gehören zur Person bzw. zur Steuerung). */
const PLANUNG_NIE = new Set(['kapazitaet', 'routinen']);

export function operativSeiteErlaubt(pfad: string, suche: URLSearchParams, module: readonly string[]): boolean {
  const teile = pfad.replace(/\/+$/, '').split('/').slice(1);
  if (teile[0] === 'os' && teile[1] === 'planung' && teile.length === 3 && PLANUNG_NIE.has(teile[2])) return false;
  return OPERATIV_SEITEN.some(s => {
    if (!passt(s.muster.slice(1), teile)) return false;
    if (s.zweck !== 'immer' && !module.includes(s.zweck)) return false;
    return !s.nurMit || Object.entries(s.nurMit).every(([k, v]) => suche.get(k) === v);
  });
}

/** Startseite eines operativen Kontos: Heute in der Business-Sicht (die Widgets zeigen nur Freigegebenes). */
export const OPERATIV_START = '/os?space=business';

/** Wo eine nicht freigegebene Seite hinführt: die erste freigegebene Arbeitsfläche, sonst Heute. */
export function operativZiel(module: readonly string[]): string {
  if (module.includes('aufgaben')) return '/os/aufgaben?space=business';
  if (module.includes('fulfillment')) return '/os/mandate/fulfillment';
  if (module.includes('planung')) return '/os/planung?space=business';
  if (module.includes('websites')) return '/os/markttraktion?s=website';
  if (module.includes('crm')) return '/os/team/kontakte';
  return OPERATIV_START;
}

/** Satz der Sperre (ein Satz, überall gleich). */
export const NICHT_FREIGEGEBEN = 'Dieser Bereich ist für dein Konto nicht freigegeben.';

// ── Beträge entfernen (Fulfillment, Website) ─────────────────────────────────────────────────────────────────────────────────────────
/** Schlüssel mit Geld (Beträge, Rechnungen, Honorare, Liquiplan, Kennzahlen mit Kosten, Kapazität) — fallen für operative Konten tief weg. */
const GELD = /^(betrag|betragCent|betraege|honorar|honorarCent|honorarNetto|preis|preisCent|preisNetto|kostenCent|kosten|rechnung|rechnungen|rechnungId|liquiplan|planposten|umsatz|umsatzCent|mrr|wert|wertCent|kennzahlen|kapa|zahlung|zahlungen|budget)$/;
/** Tiefe Kopie ohne Geld-Schlüssel (rein). `behalten` nimmt Schlüssel aus (z. B. `wert` einer Messung im Wert-Konto). */
export function ohneBetraege<T>(v: T, behalten: ReadonlySet<string> = new Set()): T {
  if (Array.isArray(v)) return v.map(x => ohneBetraege(x, behalten)) as unknown as T;
  if (!v || typeof v !== 'object') return v;
  const aus: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (GELD.test(k) && !behalten.has(k)) continue;
    aus[k] = ohneBetraege(x, behalten);
  }
  return aus as T;
}
