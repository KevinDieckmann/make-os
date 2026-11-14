// ─── Kontakte & Deals für Team-Konten — EINE reine Filterstelle (13.11. spät, Kevin: „Das CRM bleibt in MAKE OS … Dabei dürfen sie nur auf
// die Sachen zugreifen, die ihnen freigegeben sind. Das ist ganz wichtig.“) ────────────────────────────────────────────────────────────────
// Gilt NUR für operative Konten mit dem Modul `crm` (lib/zugang/freigabe.ts). Inhaber und volle Mitglieder lesen das CRM wie bisher über ihre
// Routen — diese Datei wird für sie nie gefragt. Gelesen wird sie von EINER Route (app/api/team/crm), Wächter tests/team-crm.test.ts.
//
// Wer sieht was (G = freigegebene Gesellschaften, nur Business — Privat nie):
//   · Deals und Mandate mit Gesellschaft ∈ G (Mandate ohne Beträge, Deals ohne Wert/Historie/Qualifizierung).
//   · Kontakte an diesen Deals/Mandaten ODER mit `besitzer` = die Person (selbst angelegt bzw. zuständig) — nie Art. 18 (eingeschränkt),
//     nie archivierte; ohne Einwilligungen, Zahlungsdaten, Lead-/Anreicherungsfelder, fremde private Notiz.
//   · Firmen dieser Kontakte, Deals und Mandate — ohne Zahlungsdaten, Lead, Kundennummer, Analyse.
//   · Aktivitäten und Follow-ups nur mit Bezug auf Sichtbares: Bezug Deal/Mandat ∈ Sicht; ohne Bezug (bzw. Bezug Kontakt/Firma) nur an
//     EIGENEN Kontakten (besitzer = Person) oder von der Person selbst geschrieben/ihr zugewiesen — so landen allgemeine Notizen des Inhabers
//     zu einer Person, die er auch für eine andere Gesellschaft betreut, nicht beim Team.
// Prinzip Whitelist: jede Ansicht baut ein NEUES Objekt aus erlaubten Feldern — ein neues Feld im CRM erscheint hier erst, wenn es eingetragen wird.

import type { CrmBestand, Chance, Mandat, Firma, FollowUp } from './typen';
import type { Kontakt, Aktivitaet } from '@/lib/make-one/crm';
import type { Freigabe } from '@/lib/zugang/freigabe';
import { istBusinessGesellschaft, istRegisterKennung } from '@/lib/einheiten';
import { hauptUnzustellbar } from './ruecklaeufer';
import type { MailEreignis } from '@/lib/brevo/vorlagen';
import { OFFENE_STUFEN } from './pipeline';
import { dealZuFirma } from './firmen-bezug';

type MitStand<T> = T & { stand?: string };

export interface TeamDeal {
  id: string; titel: string; kontaktIds: string[]; firma?: string; firmaId?: string; personenRollen?: Record<string, string>; art: string;
  stufe: Chance['stufe']; naechsterSchritt?: Chance['naechsterSchritt']; grund?: string; wiedervorlage?: string; erwartetAm?: string;
  gesellschaft: string; besitzer: string; angelegt: string; geaendert: string; notiz?: string; startWunsch?: string; letzteAktivitaet?: string; stand?: string;
}
export interface TeamMandat { id: string; titel: string; kunde: string; firmaId?: string; kontaktIds: string[]; art: string; gesellschaft: string; status: Mandat['status']; start?: string; ende?: string }
export interface TeamFirma {
  id: string; name: string; domain?: string; webseite?: string; branche?: string; mitarbeiter?: string; stadt?: string; linkedin?: string; telefon?: string;
  email?: string; rechtsform?: string; rolle: string; werbesperre?: boolean; notiz?: string; stand?: string;
}
export interface TeamAktivitaet { am: string; art: string; text?: string; von: string; ergebnis?: string; bezug?: string; wann?: string; ort?: string; anlass?: string }
export interface TeamKontakt {
  id: string; vorname: string; nachname: string; anrede?: string; email?: string; telefon?: string; sms?: string; position?: string; linkedin?: string;
  firma?: string; firmaId?: string; besitzer?: string; phase?: string; stufe: string; naechsterSchritt?: { text: string; datum: string };
  wiedervorlage?: string; letzterKontakt?: string; notiz?: string; privatNotiz?: string; werbesperre?: boolean; eigen: boolean;
  /** Auch einer anderen, nicht freigegebenen Gesellschaft zugeordnet → Stammdaten nur lesen, Notizen/Aktivitäten ja (14.11.). */
  geteilt?: boolean;
  /** Die Hauptadresse kam als unzustellbar zurück (Brevo-Rückläufer, `Kontakt.mailUnzustellbar`) — nur der Tag, nie weitere Adressen (14.11.). */
  mailUnzustellbar?: string;
  /** Letzte Stufe der jüngsten Brevo-Mail unter den SICHTBAREN Aktivitäten (zugestellt · geöffnet · geklickt · nicht zustellbar · abgemeldet). */
  letzteMail?: { stufe: MailEreignis; am: string };
  aktivitaeten: TeamAktivitaet[]; stand?: string;
}
export interface TeamFollowUp {
  id: string; bezug: FollowUp['bezug']; kontaktId?: string; art: string; text: string; faellig: string; uhrzeit?: string; zustaendig: string;
  status: FollowUp['status']; ergebnis?: string; notiz?: string; erledigtAm?: string; angelegt: string; stand?: string;
}
export interface TeamCrmSicht {
  /** Die Gesellschaften, für die angelegt werden darf (Business ∩ Freigabe). */
  gesellschaften: string[];
  deals: TeamDeal[]; mandate: TeamMandat[]; kontakte: TeamKontakt[]; firmen: TeamFirma[]; followups: TeamFollowUp[];
}

/**
 * Die Gesellschaften der Freigabe, die zählen — Business-Einheiten und eigene Register-Gesellschaften (`g-…`, immer Business); Privat-Einheiten
 * (Selbstständigkeit), `privat` und „offen“ nie, auch wenn eingetragen.
 */
export const teamGesellschaften = (f: Pick<Freigabe, 'gesellschaften'> | null | undefined): string[] =>
  Array.from(new Set((f?.gesellschaften ?? []).filter(g => istBusinessGesellschaft(g) || istRegisterKennung(g)))).sort();

/** Aktivitäts-Arten, die das Team nie sieht und nie schreibt (Systemvermerke, Übergaben zwischen anderen Personen). */
const AKT_NIE = new Set(['system', 'uebergabe']);
/** Aktivitäts-Arten, die das Team schreiben darf (gleiche Regeln wie ein Klick in der Akte, über die vorhandene Route). */
export const TEAM_AKTIVITAET_ARTEN = ['notiz', 'anruf', 'mail', 'linkedin', 'termin', 'gespraech', 'antwort', 'whatsapp'] as const;

/** Welche Kennungen sichtbar sind — die EINE Rechnung, aus der Ansicht und Schreibregeln folgen. */
export interface TeamUmfang {
  gesellschaften: Set<string>; deals: Set<string>; mandate: Set<string>; kontakte: Set<string>; eigene: Set<string>; firmen: Set<string>;
  /**
   * Sichtbare Kontakte, die AUCH an einem Deal/Mandat einer nicht freigegebenen Gesellschaft hängen (14.11., Kevin: „Notiz ja, Stammdaten
   * nein“). Fail-closed: ein Deal/Mandat ohne Gesellschaft zählt als „andere“.
   */
  geteilt: Set<string>;
}

export function teamUmfang(bestand: Pick<CrmBestand, 'chancen' | 'mandate'>, kartei: readonly Kontakt[], freigabe: Pick<Freigabe, 'gesellschaften'> | null | undefined, person: string): TeamUmfang {
  const g = new Set(teamGesellschaften(freigabe));
  const deals = (bestand.chancen ?? []).filter(c => g.has(String(c.gesellschaft)));
  const mandate = (bestand.mandate ?? []).filter(m => g.has(String(m.gesellschaft)) && !m.geloeschtAm);
  const zulaessig = new Map(kartei.filter(k => !k.eingeschraenkt && !k.archiviertAm).map(k => [k.id, k]));
  const kontakte = new Set<string>();
  const eigene = new Set<string>();
  const nimm = (id: unknown) => { if (typeof id === 'string' && zulaessig.has(id)) kontakte.add(id); };
  for (const c of deals) { (c.kontaktIds ?? []).forEach(nimm); Object.keys(c.personenRollen ?? {}).forEach(nimm); }
  for (const m of mandate) (m.kontaktIds ?? []).forEach(nimm);
  if (person) for (const k of Array.from(zulaessig.values())) if (k.besitzer === person) { kontakte.add(k.id); eigene.add(k.id); }
  const firmen = new Set<string>();
  for (const c of deals) if (c.firmaId) firmen.add(c.firmaId);
  for (const m of mandate) if (m.firmaId) firmen.add(m.firmaId);
  for (const id of Array.from(kontakte)) { const f = zulaessig.get(id)?.firmaId; if (f) firmen.add(f); }
  const geteilt = new Set<string>();
  const teilt = (id: unknown) => { if (typeof id === 'string' && kontakte.has(id)) geteilt.add(id); };
  for (const c of bestand.chancen ?? []) if (!g.has(String(c.gesellschaft))) { (c.kontaktIds ?? []).forEach(teilt); Object.keys(c.personenRollen ?? {}).forEach(teilt); }
  for (const m of bestand.mandate ?? []) if (!m.geloeschtAm && !g.has(String(m.gesellschaft))) (m.kontaktIds ?? []).forEach(teilt);
  return { gesellschaften: g, deals: new Set(deals.map(c => c.id)), mandate: new Set(mandate.map(m => m.id)), kontakte, eigene, firmen, geteilt };
}

const mit = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;

/** Kontakt-Felder, die bei einem GETEILTEN Kontakt nie an das Team-Konto gehen (nächster Schritt, Wiedervorlage, Notiz — 14.11., Prüfung). */
export const GETEILT_OHNE = ['naechsterSchritt', 'wiedervorlage', 'notiz'] as const;
/** Die Felder aus `GETEILT_OHNE` — bei einem geteilten Kontakt leer, sonst wie gespeichert. */
export function ohneGeteiltes(k: Pick<Kontakt, 'id' | 'naechsterSchritt' | 'wiedervorlage' | 'notiz'>, u: Pick<TeamUmfang, 'geteilt'>): Pick<Kontakt, 'naechsterSchritt' | 'wiedervorlage' | 'notiz'> {
  return u.geteilt.has(k.id) ? {} : { naechsterSchritt: k.naechsterSchritt, wiedervorlage: k.wiedervorlage, notiz: k.notiz };
}

/** Jüngste Brevo-Mail (nach Versandzeit) und darin das letzte Ereignis — nur aus den übergebenen (sichtbaren) Aktivitäten. Rein. */
export function letzteMailStufe(akt: readonly Pick<Aktivitaet, 'am' | 'brevo'>[]): { stufe: MailEreignis; am: string } | undefined {
  const mails = akt.filter(a => a.brevo?.ereignisse?.length).sort((x, y) => (x.am < y.am ? 1 : x.am > y.am ? -1 : 0));
  const e = mails[0]?.brevo?.ereignisse;
  if (!e?.length) return undefined;
  const letzt = [...e].sort((x, y) => (x.am < y.am ? 1 : x.am > y.am ? -1 : 0))[0];
  return { stufe: letzt.art, am: letzt.am };
}

/** Darf das Team diese Aktivität sehen? Bezug Deal/Mandat sichtbar; sonst nur an eigenen Kontakten oder selbst geschrieben. */
export function aktivitaetSichtbar(a: Aktivitaet, kontaktId: string, u: TeamUmfang, person: string): boolean {
  if (AKT_NIE.has(a.art)) return false;
  if (a.firmaId && !u.firmen.has(a.firmaId)) return false;
  if (a.bezug) return u.deals.has(a.bezug) || u.mandate.has(a.bezug);
  return u.eigene.has(kontaktId) || a.von === person;
}

/** Darf das Team dieses Follow-up sehen? Dieselbe Regel wie bei Aktivitäten. */
export function followupSichtbar(f: FollowUp, u: TeamUmfang, person: string): boolean {
  if (f.kontaktId && !u.kontakte.has(f.kontaktId)) return false;
  switch (f.bezug?.art) {
    case 'chance': return u.deals.has(f.bezug.id);
    case 'mandat': return u.mandate.has(f.bezug.id);
    case 'kontakt': return u.kontakte.has(f.bezug.id) && (u.eigene.has(f.bezug.id) || f.zustaendig === person);
    case 'firma': return u.firmen.has(f.bezug.id) && (f.zustaendig === person || (!!f.kontaktId && u.eigene.has(f.kontaktId)));
    default: return false; // Events und Unbekanntes nie
  }
}

/**
 * Die Sicht eines Team-Kontos auf das CRM. `bestand`/`kartei` dürfen `stand` je Eintrag tragen (die Route rechnet ihn vorher) — er wird
 * durchgereicht, damit Änderungen mit Stand (409) laufen.
 */
export function crmFuerTeam(bestand: Pick<CrmBestand, 'chancen' | 'mandate' | 'firmen' | 'followups'>, kartei: readonly MitStand<Kontakt>[], freigabe: Pick<Freigabe, 'gesellschaften'> | null | undefined, person: string): TeamCrmSicht {
  const u = teamUmfang(bestand, kartei, freigabe, person);
  const sichtbarK = (ids: readonly string[] | undefined) => (ids ?? []).filter(id => u.kontakte.has(id));
  const deals: TeamDeal[] = (bestand.chancen as MitStand<Chance>[]).filter(c => u.deals.has(c.id)).map(c => mit({
    id: c.id, titel: c.titel, kontaktIds: sichtbarK(c.kontaktIds), firma: c.firmaId && !u.firmen.has(c.firmaId) ? undefined : c.firma,
    firmaId: c.firmaId && u.firmen.has(c.firmaId) ? c.firmaId : undefined,
    personenRollen: c.personenRollen ? Object.fromEntries(Object.entries(c.personenRollen).filter(([id]) => u.kontakte.has(id)).map(([id, r]) => [id, String(r)])) : undefined,
    art: c.art, stufe: c.stufe, naechsterSchritt: c.naechsterSchritt, grund: c.grund, wiedervorlage: c.wiedervorlage, erwartetAm: c.erwartetAm,
    gesellschaft: String(c.gesellschaft), besitzer: c.besitzer, angelegt: c.angelegt, geaendert: c.geaendert, notiz: c.notiz, startWunsch: c.startWunsch,
    letzteAktivitaet: c.letzteAktivitaet, stand: c.stand,
  }));
  const mandate: TeamMandat[] = (bestand.mandate ?? []).filter(m => u.mandate.has(m.id)).map(m => mit({
    id: m.id, titel: m.titel, kunde: m.kunde, firmaId: m.firmaId && u.firmen.has(m.firmaId) ? m.firmaId : undefined, kontaktIds: sichtbarK(m.kontaktIds),
    art: m.art, gesellschaft: String(m.gesellschaft), status: m.status, start: m.start, ende: m.ende,
  }));
  const firmen: TeamFirma[] = (bestand.firmen as MitStand<Firma>[]).filter(f => u.firmen.has(f.id) && !f.geloeschtAm).map(f => mit({
    id: f.id, name: f.name, domain: f.domain, webseite: f.webseite, branche: f.branche, mitarbeiter: f.mitarbeiter, stadt: f.stadt, linkedin: f.linkedin,
    telefon: f.telefon, email: f.email, rechtsform: f.rechtsform, rolle: f.rolle, werbesperre: f.werbesperre ? true : undefined, notiz: f.notiz, stand: f.stand,
  }));
  const kontakte: TeamKontakt[] = kartei.filter(k => u.kontakte.has(k.id)).map(k => { const sichtbareAkt = (k.aktivitaeten ?? []).filter(a => aktivitaetSichtbar(a, k.id, u, person)); return mit({
    id: k.id, vorname: k.vorname, nachname: k.nachname, anrede: k.anrede, email: k.email, telefon: k.telefon, sms: k.sms, position: k.position, linkedin: k.linkedin,
    firma: k.firmaId && !u.firmen.has(k.firmaId) ? undefined : k.firma, firmaId: k.firmaId && u.firmen.has(k.firmaId) ? k.firmaId : undefined,
    besitzer: k.besitzer, phase: k.phase, stufe: k.stufe, letzterKontakt: k.letzterKontakt,
    // Geteilter Kontakt (auch an einer nicht freigegebenen Gesellschaft, 14.11. Prüfung): nächster Schritt, Wiedervorlage und Notiz am Kontakt
    // gehören der ganzen Beziehung — sie können die andere Gesellschaft betreffen und gehen nie an das Team-Konto (`ohneGeteiltes`).
    ...ohneGeteiltes(k, u),
    // Private Notiz NUR, wenn ausdrücklich diese Person sie schrieb (Altbestand ohne Verfasser gehört nie dem Team).
    privatNotiz: k.privatNotiz && k.privatNotizVon === person ? k.privatNotiz : undefined,
    werbesperre: k.werbesperre ? true : undefined, eigen: u.eigene.has(k.id), geteilt: u.geteilt.has(k.id) ? true : undefined,
    mailUnzustellbar: hauptUnzustellbar(k)?.seit, letzteMail: letzteMailStufe(sichtbareAkt),
    aktivitaeten: sichtbareAkt.map(a => mit({
      am: a.am, art: a.art, text: a.text, von: a.von, ergebnis: a.ergebnis, bezug: a.bezug, wann: a.wann, ort: a.ort, anlass: a.anlass,
    })),
    stand: k.stand,
  }) as TeamKontakt; });
  const followups: TeamFollowUp[] = ((bestand.followups ?? []) as MitStand<FollowUp>[]).filter(f => followupSichtbar(f, u, person)).map(f => mit({
    id: f.id, bezug: f.bezug, kontaktId: f.kontaktId, art: f.art, text: f.text, faellig: f.faellig, uhrzeit: f.uhrzeit, zustaendig: f.zustaendig, status: f.status,
    ergebnis: f.ergebnis, notiz: f.notiz, erledigtAm: f.erledigtAm, angelegt: f.angelegt, stand: f.stand,
  }));
  return { gesellschaften: Array.from(u.gesellschaften).sort(), deals, mandate, kontakte, firmen, followups };
}

// ── Schreibregeln (rein) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Felder eines Kontakts, die das Team ändern darf — alles andere (Firma, Einwilligung, Zahlung, Einschränkung, Löschen …) → 403. */
export const TEAM_KONTAKT_FELDER = ['vorname', 'nachname', 'anrede', 'email', 'telefon', 'sms', 'position', 'linkedin', 'notiz', 'privatNotiz', 'naechsterSchritt', 'wiedervorlage', 'stufe', 'phase', 'werbesperre'] as const;
/** Felder eines Deals, die das Team ändern darf — Wert, Gesellschaft, Personen, Firma, Besitz nie. */
export const TEAM_DEAL_FELDER = ['titel', 'stufe', 'grund', 'wiedervorlage', 'naechsterSchritt', 'notiz', 'erwartetAm', 'startWunsch'] as const;

export type Pruefung = { ok: true } | { ok: false; status: 403 | 400; fehler: string };
const NEIN = (fehler: string): Pruefung => ({ ok: false, status: 403, fehler });
export const NICHT_SICHTBAR = 'Nicht freigegeben — dieser Eintrag gehört nicht zu deiner Freigabe. Nichts gespeichert.';

export const GETEILT_NUR_NOTIZ = 'Dieser Kontakt gehört auch zu einer anderen Gesellschaft — hier kannst du nur Notizen und Aktivitäten festhalten, die Stammdaten ändert die Inhaberin bzw. der Inhaber. Nichts gespeichert.';
/** Bei geteilten Kontakten bleibt NUR das Setzen einer Werbesperre (Widerspruch sofort festhalten, Pflicht) — alles andere → 403. */
const GETEILT_ERLAUBT = new Set(['werbesperre']);

/**
 * Darf das Team diesen Kontakt mit diesen Feldern ändern? Unsichtbar → 403 (nie still ignoriert); fremdes Feld → 403; geteilter Kontakt
 * (auch an einer nicht freigegebenen Gesellschaft) → nur Werbesperre setzen, sonst 403 `GETEILT_NUR_NOTIZ` (Notizen laufen als Aktivität).
 */
export function darfKontaktSchreiben(u: TeamUmfang, kontaktId: string, felder: Record<string, unknown>): Pruefung {
  if (!u.kontakte.has(kontaktId)) return NEIN(NICHT_SICHTBAR);
  const fremd = Object.keys(felder).filter(f => !(TEAM_KONTAKT_FELDER as readonly string[]).includes(f));
  if (fremd.length) return NEIN(`Diese Angaben ändert nur die Inhaberin bzw. der Inhaber: ${fremd.join(', ')}. Nichts gespeichert.`);
  if (u.geteilt.has(kontaktId) && Object.keys(felder).some(f => !GETEILT_ERLAUBT.has(f))) return NEIN(GETEILT_NUR_NOTIZ);
  // Werbesperre: das Team darf sie SETZEN (Widerspruch sofort festhalten), nie aufheben.
  if ('werbesperre' in felder) {
    const w = felder.werbesperre as { seit?: unknown; grund?: unknown } | null;
    if (!w || typeof w !== 'object' || typeof w.grund !== 'string' || !w.grund.trim()) return NEIN('Eine Werbesperre kann hier nur gesetzt werden (mit Grund) — aufheben nur die Inhaberin bzw. der Inhaber.');
  }
  return { ok: true };
}

/** Darf das Team diesen Deal ändern? Nur sichtbare, nur erlaubte Felder. */
export function darfDealSchreiben(u: TeamUmfang, dealId: string, felder: Record<string, unknown>): Pruefung {
  if (!u.deals.has(dealId)) return NEIN(NICHT_SICHTBAR);
  const fremd = Object.keys(felder).filter(f => !(TEAM_DEAL_FELDER as readonly string[]).includes(f));
  if (fremd.length) return NEIN(`Diese Angaben am Deal ändert nur die Inhaberin bzw. der Inhaber: ${fremd.join(', ')}. Nichts gespeichert.`);
  return { ok: true };
}

/** Einen neuen Deal anlegen: Gesellschaft ∈ Freigabe, Personen und Firma sichtbar. */
export function darfDealAnlegen(u: TeamUmfang, e: { gesellschaft?: unknown; kontaktIds?: unknown; firmaId?: unknown }): Pruefung {
  if (typeof e.gesellschaft !== 'string' || !u.gesellschaften.has(e.gesellschaft)) return NEIN('Ein Deal braucht eine Gesellschaft aus deiner Freigabe. Nichts angelegt.');
  const ids = Array.isArray(e.kontaktIds) ? e.kontaktIds : [];
  if (!ids.length) return { ok: false, status: 400, fehler: 'Bitte mindestens eine Person wählen.' };
  if (ids.some(id => typeof id !== 'string' || !u.kontakte.has(id))) return NEIN(NICHT_SICHTBAR);
  if (e.firmaId !== undefined && e.firmaId !== null && e.firmaId !== '' && (typeof e.firmaId !== 'string' || !u.firmen.has(e.firmaId))) return NEIN(NICHT_SICHTBAR);
  return { ok: true };
}

/** Eine Aktivität festhalten: Kontakt sichtbar, Art erlaubt, Bezug (falls gesetzt) ein sichtbarer Deal/ein sichtbares Mandat. */
export function darfAktivitaet(u: TeamUmfang, kontaktId: string, art: unknown, bezug: unknown): Pruefung {
  if (!u.kontakte.has(kontaktId)) return NEIN(NICHT_SICHTBAR);
  if (typeof art !== 'string' || !(TEAM_AKTIVITAET_ARTEN as readonly string[]).includes(art)) return { ok: false, status: 400, fehler: 'Diese Art kann hier nicht festgehalten werden.' };
  if (bezug !== undefined && bezug !== null && bezug !== '' && (typeof bezug !== 'string' || !(u.deals.has(bezug) || u.mandate.has(bezug)))) return NEIN(NICHT_SICHTBAR);
  return { ok: true };
}

/** Ein Follow-up anlegen: Bezug sichtbar (Kontakt/Firma/Deal/Mandat — nie Event), Person (falls gesetzt) sichtbar. */
export function darfFollowupAnlegen(u: TeamUmfang, bezug: unknown, kontaktId: unknown): Pruefung {
  const b = bezug as { art?: unknown; id?: unknown } | null;
  if (!b || typeof b.id !== 'string') return { ok: false, status: 400, fehler: 'Bezug fehlt.' };
  const sicht = b.art === 'kontakt' ? u.kontakte : b.art === 'firma' ? u.firmen : b.art === 'chance' ? u.deals : b.art === 'mandat' ? u.mandate : null;
  if (!sicht || !sicht.has(b.id)) return NEIN(NICHT_SICHTBAR);
  if (kontaktId !== undefined && kontaktId !== null && kontaktId !== '' && (typeof kontaktId !== 'string' || !u.kontakte.has(kontaktId))) return NEIN(NICHT_SICHTBAR);
  return { ok: true };
}

// ─── Zweiter offener Deal (14.11., Befund deal-neu) ──────────────────────────────────────────────────────────────────────────────────────────
// `dealAnlegen` lehnt einen zweiten offenen Deal an derselben Firma bzw. Person ab — für ein Team-Konto verriete schon diese Ablehnung einen Deal
// außerhalb seiner Freigabe. Regel: nur offene Deals IN der Sicht zählen als „schon offen“ (409 mit Titel, wie bisher); liegt der offene Deal nur
// außerhalb, entsteht der neue Deal trotzdem (nichts verraten, Arbeit nicht blockiert) und die Inhaber bekommen eine neutrale Glocke.

/** Offene Deals an der Firma (bzw. den Personen) des geplanten Deals — getrennt nach sichtbar und außerhalb der Sicht. Rein. */
export function offeneDealsDaneben(e: { kontaktIds: readonly string[]; firmaId?: string }, bestand: Pick<CrmBestand, 'chancen' | 'firmen'>, kartei: readonly Pick<Kontakt, 'id' | 'firmaId'>[], u: Pick<TeamUmfang, 'deals'>): { sichtbar?: { id: string; titel: string }; fremd: number } {
  const firmen = bestand.firmen ?? [];
  const personen = e.kontaktIds.map(id => kartei.find(k => k.id === id)).filter((k): k is Pick<Kontakt, 'id' | 'firmaId'> => !!k);
  const firmaId = e.firmaId && firmen.some(f => f.id === e.firmaId) ? e.firmaId : personen.map(k => k.firmaId).find(id => id && firmen.some(f => f.id === id));
  const firma = firmaId ? firmen.find(f => f.id === firmaId) : undefined;
  const offen = (bestand.chancen ?? []).filter(c => OFFENE_STUFEN.includes(c.stufe) && ((firma && dealZuFirma(c, firma)) || (c.kontaktIds ?? []).some(id => e.kontaktIds.includes(id))));
  const sichtbar = offen.find(c => u.deals.has(c.id));
  return { ...(sichtbar ? { sichtbar: { id: sichtbar.id, titel: sichtbar.titel } } : {}), fremd: offen.filter(c => !u.deals.has(c.id)).length };
}

// ─── Weitergereichte Rückmeldungen (14.11., Befund nurRueckmeldung) ──────────────────────────────────────────────────────────────────────────
// Die Team-Route reicht Fehler-, Hinweis- und Texte der allgemeinen Routen weiter. Diese kennen die GANZE Kartei — ein Satz wie „Es gibt schon
// einen offenen Deal: „…““ oder ein Dubletten-Hinweis könnte Namen außerhalb der Freigabe tragen. Regel: jeder weitergereichte Text wird gegen
// die Namen außerhalb der Sicht geprüft (Personen: voller Name, Nachname ab 4 Zeichen; Firmen; Deal-Titel); trifft einer → neutraler Satz.

export const RUECKMELDUNG_NEUTRAL = 'Das ging so nicht — bitte neu laden oder die Inhaberin bzw. den Inhaber fragen.';

/** Namen, die das Team-Konto nicht sehen darf (klein geschrieben, ohne Doppelte, mindestens 4 Zeichen). Rein. */
export function fremdeNamen(bestand: Pick<CrmBestand, 'chancen' | 'firmen'>, kartei: readonly Pick<Kontakt, 'id' | 'vorname' | 'nachname'>[], u: Pick<TeamUmfang, 'kontakte' | 'firmen' | 'deals'>): string[] {
  const aus = new Set<string>();
  const nimm = (t: unknown) => { const x = typeof t === 'string' ? t.normalize('NFC').trim().toLowerCase() : ''; if (x.length >= 4) aus.add(x); };
  for (const k of kartei) if (!u.kontakte.has(k.id)) { nimm(`${k.vorname ?? ''} ${k.nachname ?? ''}`); nimm(k.nachname); }
  for (const f of bestand.firmen ?? []) if (!u.firmen.has(f.id)) { nimm(f.name); nimm(String(f.name ?? '').replace(/\s+(gmbh|ug|ag|kg|ohg|gbr|e\.?\s?k\.?|mbh)(\s.*)?$/i, '')); }
  for (const c of bestand.chancen ?? []) if (!u.deals.has(c.id)) nimm(c.titel);
  return Array.from(aus);
}

/** Text unverändert, wenn er keinen fremden Namen nennt — sonst der neutrale Satz. Rein. */
export function ohneFremdeNamen(text: string, namen: readonly string[]): string {
  const t = text.normalize('NFC').toLowerCase();
  return namen.some(n => t.includes(n)) ? RUECKMELDUNG_NEUTRAL : text;
}
