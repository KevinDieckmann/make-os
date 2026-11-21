// ─── Brevo — „Deal gewonnen“ erkennen und „Projekt starten“ (Server, 13.11.2026, Paket C) ─────────────────────────────────────────
// Kevin 13.11. (BREVO_PLAN.md 3): Das CRM läuft in Brevo, Projektmanagement und Fulfillment bleiben in MAKE OS. Ein gewonnener Deal in Brevo legt hier
// EINE Karte „Neuer Kunde: Projekt starten“ an — angelegt wird erst auf Klick einer berechtigten Person.
//
//   gewonnenPruefen(dealId)     Pull-Back nach einem Webhook: liest den Deal FRISCH aus Brevo (GET /crm/deals/{id}) — Felder aus dem Ping zählen nie.
//   gewonnenAbgleich()          Rückfall im Takt (alle 15 Min.): GET /crm/deals mit `modifiedSince`, höchstens BUDGET_JE_LAUF Anfragen je Lauf.
//   gewonnenStarten()           „Projekt starten“: Firma (nur Lücken + Brevo-Kennung), Kontakt (`personAnlegen`, Dublette über die Mail), Mandat, Personen
//                               werden Kunde, Liquiplan (`mandatLiquiplanEintragen`), Fulfillment-Fall, Projekt in Aufgaben, Karte, optional Notiz in Brevo —
//                               als Absicht `brevo-gewonnen` (lib/store/absichten.ts), jeder Schritt idempotent, feste Kennungen aus der Deal-Kennung.
//   gewonnenVerwerfen()         Karte verwerfen (nichts wird angelegt).
//   brevoGewonnenFortsetzen()   Wiederaufnahme (lib/store/absichten-fortsetzen.ts).
//
// „Gewonnen“ NUR über die Stufen-Zuordnung (Kategorie `gewonnen`) und NUR, solange der Schalter `crmQuelle` auf `brevo` steht — ohne beides nichts.
// Belegt (abgerufen 13.11.2026): GET /crm/deals/{id} — https://developers.brevo.com/reference/get-a-deal; GET /crm/deals mit `modifiedSince`,
// `offset`, `limit` — https://developers.brevo.com/reference/get-all-deals; GET /companies/{id} — https://developers.brevo.com/reference/get-a-company;
// GET /contacts/{identifier} — https://developers.brevo.com/reference/get-contact-info; POST /crm/notes — https://developers.brevo.com/reference/post-a-note.
// Annahmen: `modifiedSince` im Format ISO-UTC mit Millisekunden (so zeigt es das Beispiel der Doku); der Betrag (`amount`) ist netto in der Währung
// des Kontos; die Notiz nimmt `{ text, dealIds }`.

import { createHash } from 'node:crypto';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { localDay } from '@/lib/zeit';
import { neueKontaktKennung } from '@/lib/kennung';
import type { Wer } from '@/lib/store/aenderungsprotokoll';
import { absichtAbschliessen, absichtBeginnen, laeuftGerade, mitVorgang, absichtenLaden, istOffen, type Absicht } from '@/lib/store/absichten';
import { gehoertZuPrivat, istBusinessGesellschaft, istGesellschaftId, privatArbeitsEinheit } from '@/lib/einheiten';
import { brevoKonfiguriert } from './konfig';
import { brevoAnfrage, brevoSeiten, BrevoBudgetErschoepft, BrevoUeberlastet, BrevoApiFehler, neuerZaehler, kurzerFehler, type Zaehler } from './api';
import { ladeBrevoEinstellungen } from './einstellungen-server';
import { notizEinmal } from './notiz';
import type { BrevoEinstellungen } from './einstellungen';
import {
  GEWONNEN_GRENZEN, GLOCKE_TITEL, darfSehen, dealAus, entschiedeneAufraeumen, firmaAus, gewonnenBestand, gewonnenLeer, gewonnenLesen, istBrevoId, istGewonnen, kontaktAus,
  kartenFuer, zustaendigFuer, type DealRoh, type GewonnenBestand, type GewonnenKarte, type GewonnenSicht,
} from './gewonnen';

export const ABSICHT_BREVO_GEWONNEN = 'brevo-gewonnen' as const;
export const START_SCHRITTE = ['firma', 'kontakt', 'mandat', 'kartei', 'liquiplan', 'fall', 'projekt', 'brevo', 'karte'] as const;
/** Abstand der Abgleiche im Takt (Rückfall ohne Webhook). */
export const ABGLEICH_ABSTAND_MS = 15 * 60_000;
/** Erster Abgleich schaut so weit zurück (Annahme: ein Tag reicht, ältere Gewinne sind schon in Arbeit). */
export const ERSTER_RUECKBLICK_MS = 24 * 3600_000;
/** Spiel beim `modifiedSince` (Uhren beider Seiten). */
const SPIEL_MS = 5 * 60_000;

/** Feste Kennungen aus Haushalt + Deal-Kennung (Wiederholung legt nie ein Zweites an). */
const ableiten = (h: string, dealId: string): string => createHash('sha256').update(`${h}:${dealId}`).digest('hex').slice(0, 16);
export const kartenId = (h: string, dealId: string) => `bg-${ableiten(h, dealId)}`;
export const mandatIdFuer = (h: string, dealId: string) => `mb-${ableiten(h, dealId)}`;
export const projektIdFuer = (h: string, dealId: string) => `pb-${ableiten(h, dealId)}`;

async function haushalt(): Promise<string> {
  const { karteiHaushalt } = await import('@/lib/crm/sperrliste');
  return karteiHaushalt();
}

export async function ladeGewonnen(h?: string): Promise<GewonnenBestand> {
  return gewonnenLesen(await loadJson<unknown>(gewonnenBestand(h ?? await haushalt())));
}

async function aendereGewonnen(h: string, f: (b: GewonnenBestand) => GewonnenBestand): Promise<GewonnenBestand> {
  let ergebnis = gewonnenLeer();
  await updateJson<unknown>(gewonnenBestand(h), cur => { ergebnis = f(gewonnenLesen(cur)); return ergebnis; });
  return ergebnis;
}

// ── Erkennen ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type ErkennenErgebnis = 'neu' | 'schon' | 'nicht-gewonnen' | 'aus' | 'grenze';

/** Ist „gewonnen erkennen“ überhaupt an? Schlüssel, Schalter `crmQuelle: brevo` und mindestens eine Stufe mit Kategorie `gewonnen`. */
export function erkennenAn(e: BrevoEinstellungen): boolean {
  return brevoKonfiguriert() && e.crmQuelle === 'brevo' && Object.values(e.stufen).some(z => z.kategorie === 'gewonnen');
}

/** Firma und Kontakt eines Deals aus Brevo holen (je eine Anfrage) — nur Name, Anschrift, Domain bzw. Vorname, Nachname, Mail. */
async function beteiligteLesen(d: DealRoh, zaehler?: Zaehler) {
  const o = zaehler ? { zaehler } : {};
  const firma = d.firmaId ? firmaAus((await brevoAnfrage(`/companies/${d.firmaId}`, {}, o)).json, d.firmaId) : undefined;
  const kontakt = d.kontaktId ? kontaktAus((await brevoAnfrage(`/contacts/${d.kontaktId}`, {}, o)).json, d.kontaktId) : undefined;
  return { firma, kontakt };
}

/** Einen Deal (aus Brevo gelesen, nie aus dem Ping) prüfen und ggf. die Karte anlegen + die Glocke läuten. */
export async function dealVerarbeiten(d: DealRoh, e: BrevoEinstellungen, o: { h?: string; zaehler?: Zaehler; jetzt?: Date } = {}): Promise<ErkennenErgebnis> {
  if (!erkennenAn(e)) return 'aus';
  if (!istGewonnen(d, e)) return 'nicht-gewonnen';
  const h = o.h ?? await haushalt();
  const id = kartenId(h, d.id);
  const vorher = await ladeGewonnen(h);
  if (vorher.gesehen[d.id] === d.stufe || vorher.karten[id]) {
    if (vorher.gesehen[d.id] !== d.stufe) await aendereGewonnen(h, b => ({ ...b, gesehen: { ...b.gesehen, [d.id]: d.stufe } }));
    return 'schon';
  }
  const { firma, kontakt } = await beteiligteLesen(d, o.zaehler);
  const jetzt = (o.jetzt ?? new Date()).toISOString();
  let ergebnis: ErkennenErgebnis = 'schon';
  const zustaendig = zustaendigFuer(d.besitzer, e);
  await aendereGewonnen(h, b => {
    if (b.karten[id] || b.gesehen[d.id] === d.stufe) { ergebnis = 'schon'; return b; }
    // Nie kürzen: über der Grenze entsteht keine Karte — sichtbar über `uebergangen` (Antwort und Head of IT).
    if (Object.keys(b.karten).length >= GEWONNEN_GRENZEN.karten || Object.keys(b.gesehen).length >= GEWONNEN_GRENZEN.gesehen) {
      ergebnis = 'grenze';
      return { ...b, uebergangen: (b.uebergangen ?? 0) + 1 };
    }
    ergebnis = 'neu';
    const karte: GewonnenKarte = {
      id, dealId: d.id, stufe: d.stufe, dealName: d.name, betrag: d.betrag, ...(firma ? { firma } : {}), ...(kontakt ? { kontakt } : {}),
      zustaendig, status: 'offen', erkanntAm: jetzt, geaendert: jetzt,
    };
    return { ...b, karten: { ...b.karten, [id]: karte }, gesehen: { ...b.gesehen, [d.id]: d.stufe } };
  });
  // Zuweisung im Rückruf — TypeScript verengt `ergebnis` sonst auf den Startwert.
  if ((ergebnis as ErkennenErgebnis) === 'neu') await glocke(zustaendig);
  return ergebnis;
}

/** Glocke an die zuständige Person, sonst an den Inhaber — neutral (ohne Firma, Betrag, Namen). */
async function glocke(zustaendig: string | null): Promise<void> {
  const [{ melde }, { alleInhaberSpeicher }, { markttraktion }] = await Promise.all([import('@/lib/meldungen/melden'), import('@/lib/zugang/haushalt-inhaber'), import('@/lib/crm/adresse')]);
  const an = zustaendig ? [zustaendig] : await alleInhaberSpeicher().catch(() => [] as string[]);
  for (const p of an) await melde({ an: p, art: 'produkte', titel: GLOCKE_TITEL, link: `${markttraktion()}#neue-kunden` });
}

/** Pull-Back nach einem Webhook: den Deal frisch aus Brevo lesen (eine Anfrage) und prüfen. Wirft bei Brevo-Fehlern. */
export async function gewonnenPruefen(dealId: string, o: { jetzt?: Date } = {}): Promise<ErkennenErgebnis> {
  if (!istBrevoId(dealId)) return 'nicht-gewonnen';
  const { einstellungen: e } = await ladeBrevoEinstellungen();
  if (!erkennenAn(e)) return 'aus';
  const zaehler = neuerZaehler(5);
  const r = await brevoAnfrage(`/crm/deals/${dealId}`, {}, { zaehler });
  const d = r.status === 404 ? null : dealAus(r.json);
  if (!d || d.id !== dealId) return 'nicht-gewonnen';
  const erg = await dealVerarbeiten(d, e, { zaehler, ...(o.jetzt ? { jetzt: o.jetzt } : {}) });
  await aendereGewonnen(await haushalt(), b => ({ ...b, letzterPing: (o.jetzt ?? new Date()).toISOString() }));
  return erg;
}

// ── Abgleich im Takt (Rückfall ohne Webhook) ─────────────────────────────────────────────────────────────────────────────────────────

const LAUFEND = new Set<string>();
export const gewonnenAbgleichLaeuft = (): boolean => LAUFEND.has('instanz');

export function gewonnenFaellig(b: GewonnenBestand, jetzt = Date.now()): boolean {
  if (b.pauseBis && b.pauseBis > jetzt) return false;
  if (!b.letzterLauf) return true;
  return jetzt - Date.parse(b.letzterLauf) >= ABGLEICH_ABSTAND_MS;
}

export type AbgleichErgebnis = { ok: true; deals: number; neu: number; vollstaendig: boolean } | { ok: false; grund: 'aus' | 'laeuft' | 'pause' | 'fehler'; fehler?: string };

/** Ein Abgleich: geänderte Deals seit dem letzten Lauf (minus Spiel), gewonnene → Karte. Ein Lauf je Prozess. */
export async function gewonnenAbgleich(o: { jetzt?: number; erzwingen?: boolean } = {}): Promise<AbgleichErgebnis> {
  const jetzt = o.jetzt ?? Date.now();
  const { einstellungen: e } = await ladeBrevoEinstellungen();
  if (!erkennenAn(e)) return { ok: false, grund: 'aus' };
  if (LAUFEND.has('instanz')) return { ok: false, grund: 'laeuft' };
  LAUFEND.add('instanz');
  const h = await haushalt();
  try {
    const b = await ladeGewonnen(h);
    if (!o.erzwingen && !gewonnenFaellig(b, jetzt)) return { ok: false, grund: 'pause' };
    const seit = new Date((b.letzterLauf ? Date.parse(b.letzterLauf) - SPIEL_MS : jetzt - ERSTER_RUECKBLICK_MS)).toISOString();
    const zaehler = neuerZaehler();
    let neu = 0, vollstaendig = true, deals = 0;
    try {
      const r = await brevoSeiten('/crm/deals', { modifiedSince: seit }, j => (j && typeof j === 'object' && Array.isArray((j as { items?: unknown }).items) ? (j as { items: unknown[] }).items : []), { zaehler });
      vollstaendig = r.vollstaendig;
      for (const roh of r.eintraege) {
        const d = dealAus(roh);
        if (!d) continue;
        deals++;
        if (await dealVerarbeiten(d, e, { h, zaehler, jetzt: new Date(jetzt) }) === 'neu') neu++;
      }
    } catch (err) {
      if (err instanceof BrevoBudgetErschoepft) vollstaendig = false;
      else throw err;
    }
    // Unvollständig (Budget): `letzterLauf` bleibt stehen — der nächste Lauf fragt denselben Zeitraum noch einmal (Karten sind idempotent).
    await aendereGewonnen(h, x => ({ ...entschiedeneAufraeumen(x, jetzt), ...(vollstaendig ? { letzterLauf: new Date(jetzt).toISOString() } : {}), fehlversuche: 0, pauseBis: vollstaendig ? undefined : jetzt + ABGLEICH_ABSTAND_MS }));
    return { ok: true, deals, neu, vollstaendig };
  } catch (err) {
    const pause = err instanceof BrevoUeberlastet ? err.sekunden * 1000 : ABGLEICH_ABSTAND_MS * 2;
    await aendereGewonnen(h, x => ({ ...x, fehlversuche: (x.fehlversuche ?? 0) + 1, pauseBis: jetzt + pause })).catch(() => undefined);
    return { ok: false, grund: 'fehler', fehler: kurzerFehler(err) };
  } finally {
    LAUFEND.delete('instanz');
  }
}

// ── Lesen für eine Person ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function gewonnenFuer(sicht: GewonnenSicht): Promise<{ karten: GewonnenKarte[]; uebergangen: number; gesellschaft: string | null }> {
  const [b, { einstellungen: e }] = await Promise.all([ladeGewonnen(), ladeBrevoEinstellungen()]);
  return { karten: kartenFuer(b, sicht), uebergangen: b.uebergangen ?? 0, gesellschaft: e.gesellschaft ?? null };
}

// ── Projekt starten ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

interface StartDaten {
  kartenId: string; dealId: string; dealName: string; betrag: number | null; gesellschaft: string; zustaendig: string | null;
  firmaName: string; firmaBrevoId?: string; adresse?: { strasse?: string; plz?: string; ort?: string }; domain?: string;
  kontakt?: { vorname?: string; nachname?: string; email?: string };
  kontaktIdNeu: string; mandatId: string; projektId: string; person: string; jetzt: string; heute: string; wer?: Wer;
  // von den Schritten gesetzt
  firmaId?: string; kontaktId?: string; hinweisKontakt?: string; hinweisLiqui?: string; fall?: boolean; hinweisFall?: string; hinweisBrevo?: string;
  /** Startet ein OPERATIVES Konto (Team-Freigaben, 14.11.): sein Speichername — das neue Projekt wird für es freigegeben (`Project.freigabe`). */
  teamFreigabe?: string;
  /** Die freigegebenen Gesellschaften dieses Kontos beim Start (14.11., Prüfung): der Lauf verknüpft nur innerhalb dieser Sicht (lib/brevo/gewonnen-team.ts). */
  teamGesellschaften?: string[];
}

export type StartErgebnis =
  | { ok: true; karte: GewonnenKarte }
  | { ok: false; status: 400 | 403 | 404 | 409; fehler: string; karte?: GewonnenKarte };

const TEXT = /^[^\u0000-\u001f\u007f]{1,160}$/;

/** „Projekt starten“ — Rechte prüft `darfSehen` (Karte) plus die Gesellschaft (ein Konto „nur Business“ wählt nie eine Privat-Einheit). */
export async function gewonnenStarten(p: { id: unknown; stand: unknown; gesellschaft?: unknown; firma?: unknown; sicht: GewonnenSicht; wer?: Wer; jetzt?: Date }): Promise<StartErgebnis> {
  if (typeof p.id !== 'string' || !/^bg-[a-f0-9]{16}$/.test(p.id)) return { ok: false, status: 400, fehler: 'Unbekannte Karte.' };
  const h = await haushalt();
  const b = await ladeGewonnen(h);
  const k = b.karten[p.id];
  if (!k || !darfSehen(p.sicht, k)) return { ok: false, status: 404, fehler: 'Diese Karte gibt es nicht (mehr).' };
  if (k.status === 'gestartet') return { ok: true, karte: k };
  if (k.status !== 'offen') return { ok: false, status: 409, fehler: 'Die Karte wurde verworfen.', karte: k };
  // Läuft schon ein Start (oder hängt einer)? Dann setzt ihn dieser Klick fort — der Stand der Karte ist dann egal.
  const offen = (await absichtenLaden(h)).find(a => a.art === ABSICHT_BREVO_GEWONNEN && a.schluessel === `start:${k.id}` && istOffen(a));
  if (!offen && p.stand !== k.geaendert) return { ok: false, status: 409, fehler: 'Die Karte wurde inzwischen geändert — bitte neu laden.', karte: k };

  const { einstellungen: e } = await ladeBrevoEinstellungen();
  const g = typeof p.gesellschaft === 'string' && p.gesellschaft ? p.gesellschaft : e.gesellschaft;
  if (!istGesellschaftId(g)) return { ok: false, status: 400, fehler: 'Bitte die Gesellschaft wählen, für die das Mandat entsteht.' };
  if (p.sicht.nurBusiness && gehoertZuPrivat(g)) return { ok: false, status: 403, fehler: 'Diese Gesellschaft gehört zu Privat — bitte eine Business-Gesellschaft wählen.' };
  const firmaName = k.firma?.name ?? (typeof p.firma === 'string' ? p.firma.normalize('NFC').trim() : '');
  if (!firmaName || !TEXT.test(firmaName)) return { ok: false, status: 409, fehler: 'Am Deal hängt keine Firma — bitte den Firmennamen angeben (höchstens 160 Zeichen).' };

  const jetzt = p.jetzt ?? new Date();
  // Team-Freigaben (14.11., Prüfung): ein operatives Konto, das ein Projekt startet, sieht es danach auch — sonst legte es etwas an, das es
  // selbst nicht mehr findet. Nur beim Anlegen (Schritt „projekt“), idempotent über die feste Projekt-Kennung; Liquiplan und Mandat wie bisher.
  const { freigabeFuer } = await import('@/lib/zugang/freigabe-server');
  const team = await freigabeFuer(p.sicht.person);
  const teamG = team ? (await import('@/lib/crm/team-sicht')).teamGesellschaften(team) : null;
  // Prüfung 14.11. (HOCH): ein Team-Lauf verknüpft nur innerhalb seiner Sicht — ein Treffer außerhalb geht an die Inhaber, nichts wird angelegt.
  if (teamG && !offen) {
    const { teamStartPruefen } = await import('./gewonnen-team');
    const konflikt = await teamStartPruefen({ firmaName, ...(k.firma?.brevoId ? { firmaBrevoId: k.firma.brevoId } : {}), ...(k.firma?.domain ? { domain: k.firma.domain } : {}), ...(k.kontakt ? { kontakt: k.kontakt } : {}) }, teamG, p.sicht.person, localDay(jetzt), jetzt.toISOString());
    if (konflikt) return teamUebergeben(h, k.id, p.sicht.person, konflikt, jetzt);
  }
  const daten: StartDaten = {
    kartenId: k.id, dealId: k.dealId, dealName: k.dealName, betrag: k.betrag, gesellschaft: g, zustaendig: k.zustaendig,
    firmaName, ...(k.firma?.brevoId ? { firmaBrevoId: k.firma.brevoId } : {}), ...(k.firma?.adresse ? { adresse: k.firma.adresse } : {}), ...(k.firma?.domain ? { domain: k.firma.domain } : {}),
    ...(k.kontakt ? { kontakt: { ...(k.kontakt.vorname ? { vorname: k.kontakt.vorname } : {}), ...(k.kontakt.nachname ? { nachname: k.kontakt.nachname } : {}), ...(k.kontakt.email ? { email: k.kontakt.email } : {}) } } : {}),
    kontaktIdNeu: neueKontaktKennung(), mandatId: mandatIdFuer(h, k.dealId), projektId: projektIdFuer(h, k.dealId),
    person: p.sicht.person, jetzt: jetzt.toISOString(), heute: localDay(jetzt), ...(p.wer ? { wer: p.wer } : {}),
    ...(team ? { teamFreigabe: p.sicht.person } : {}), ...(teamG ? { teamGesellschaften: teamG } : {}),
  };
  const { absicht } = await absichtBeginnen(h, { art: ABSICHT_BREVO_GEWONNEN, schluessel: `start:${k.id}`, schritte: START_SCHRITTE, daten: daten as unknown as Record<string, unknown>, person: p.sicht.person });
  if (laeuftGerade(absicht.id)) return { ok: false, status: 409, fehler: '„Projekt starten“ läuft gerade — bitte gleich neu laden.' };
  try { await startAusfuehren(h, absicht); }
  catch (e) {
    const { TeamStartUebergabe } = await import('./gewonnen-team');
    if (!(e instanceof TeamStartUebergabe)) throw e;
    // Im Schritt „firma“ erkannt (vor jedem Schreiben): die Absicht endet sauber, die Karte bleibt offen für die Inhaber.
    await absichtAbschliessen(h, absicht.id, 'verworfen');
    return teamUebergeben(h, k.id, p.sicht.person, e.grund, jetzt);
  }
  await absichtAbschliessen(h, absicht.id, 'fertig', ['kartenId', 'mandatId']);
  const nach = (await ladeGewonnen(h)).karten[k.id];
  return nach ? { ok: true, karte: nach } : { ok: false, status: 404, fehler: 'Diese Karte gibt es nicht (mehr).' };
}

/**
 * Ein Team-Konto durfte nicht starten (Treffer außerhalb seiner Freigabe): Vermerk an der Karte (bleibt offen, ohne Namen) und EINE Glocke an die
 * Inhaber — nie still verworfen. 409 an das Team-Konto mit dem neutralen Text.
 */
async function teamUebergeben(h: string, kartenId: string, person: string, grund: 'firma' | 'kontakt', jetzt: Date): Promise<StartErgebnis> {
  const [{ TEAM_START_UEBERGEBEN, TEAM_START_GLOCKE }, { anInhaber }, { markttraktion }] = await Promise.all([import('./gewonnen-team'), import('@/lib/crm/team-inhaber'), import('@/lib/crm/adresse')]);
  const am = jetzt.toISOString();
  let karte: GewonnenKarte | undefined;
  await aendereGewonnen(h, b => {
    const y = b.karten[kartenId];
    if (!y || y.status !== 'offen') { karte = y; return b; }
    karte = { ...y, geaendert: am, uebergabe: { am, von: person, grund } };
    return { ...b, karten: { ...b.karten, [kartenId]: karte } };
  });
  await anInhaber({ titel: TEAM_START_GLOCKE, link: `${markttraktion()}#neue-kunden`, bezug: kartenId, von: person });
  return { ok: false, status: 409, fehler: TEAM_START_UEBERGEBEN, ...(karte ? { karte } : {}) };
}

/** Die Schritte — jeder idempotent (feste Kennungen, „schon da?“ vor jedem Schreiben). */
async function startAusfuehren(h: string, absicht: Absicht): Promise<StartDaten> {
  return mitVorgang(h, absicht, async v => {
    const D = () => v.absicht.daten as unknown as StartDaten;
    const { aendereCrm, ladeCrm } = await import('@/lib/crm/speicher');

    // 1 · Firma: zuerst über die Brevo-Kennung, sonst Name/Domain (`firmaSichern`: vorhanden → verknüpfen, neu → anlegen). Danach nur Lücken füllen.
    await v.schritt('firma', async () => {
      const d = D();
      // Team-Lauf (14.11.): noch einmal auf dem frischen Stand, VOR jedem Schreiben — ein Treffer außerhalb der Freigabe bricht sauber ab.
      if (d.teamGesellschaften && d.teamFreigabe) {
        const { teamStartPruefen, TeamStartUebergabe } = await import('./gewonnen-team');
        const konflikt = await teamStartPruefen(d, d.teamGesellschaften, d.teamFreigabe, d.heute, d.jetzt);
        if (konflikt) throw new TeamStartUebergabe(konflikt);
      }
      const crm = await ladeCrm();
      let firmaId = d.firmaBrevoId ? crm.firmen.find(f => f.brevoId === d.firmaBrevoId && !f.geloeschtAm)?.id : undefined;
      if (!firmaId) {
        const { firmaSichern } = await import('@/lib/crm/person-anlegen-server');
        const plan = await firmaSichern(d.firmaName, d.domain ? { webseite: `https://${d.domain}` } : {}, d.wer);
        if (!plan) throw new Error('Firma nicht angelegt');
        firmaId = plan.firma.id;
      }
      const fid = firmaId;
      await aendereCrm(x => ({
        ...x, firmen: x.firmen.map(f => {
          if (f.id !== fid) return f;
          const n = { ...f };
          if (d.firmaBrevoId && !n.brevoId) n.brevoId = d.firmaBrevoId;
          if (d.adresse && !n.adresse) n.adresse = { ...d.adresse };
          return n;
        }),
      }), d.wer);
      return { firmaId: fid };
    }, r => r);

    // 2 · Kontakt: über den EINEN Anlegeweg (Dublette über die Mail → verknüpfen; Art. 18 → nichts).
    await v.schritt('kontakt', async () => {
      const d = D();
      if (!d.kontakt || (!d.kontakt.vorname && !d.kontakt.nachname && !d.kontakt.email)) return { hinweisKontakt: 'Am Deal hing keine Kontaktperson.' };
      const { personAnlegen } = await import('@/lib/crm/person-anlegen-server');
      const r = await personAnlegen({ ...d.kontakt, firmaId: d.firmaId }, { weg: 'brevo', person: d.person, ...(d.wer ? { wer: d.wer } : {}), id: d.kontaktIdNeu });
      if (r.ok) return { kontaktId: r.kontaktId };
      if (r.eingeschraenkt) return { hinweisKontakt: 'Die Kontaktperson ist eingeschränkt (Art. 18) — nicht verknüpft.' };
      if (r.dublette && d.teamGesellschaften && d.teamFreigabe) {
        // Team-Lauf: nur eine Person aus der eigenen Sicht verknüpfen (zwischen Prüfung und Schritt entstanden) — sonst an die Inhaber.
        const [{ teamUmfang }, { kontakteFuerVerarbeitung }] = await Promise.all([import('@/lib/crm/team-sicht'), import('@/lib/crm/verarbeitung')]);
        const u = teamUmfang(await ladeCrm(), await kontakteFuerVerarbeitung(), { gesellschaften: d.teamGesellschaften as never }, d.teamFreigabe);
        if (!u.kontakte.has(r.dublette.id)) {
          const [{ anInhaber }, { markttraktion }] = await Promise.all([import('@/lib/crm/team-inhaber'), import('@/lib/crm/adresse')]);
          await anInhaber({ titel: 'Team-Konto: Ansprechperson eines gestarteten Projekts steht schon in der Kartei — bitte verknüpfen', link: `${markttraktion()}#neue-kunden`, bezug: `k-${d.kartenId}`, von: d.teamFreigabe });
          return { hinweisKontakt: 'Die Ansprechperson steht schon in der Kartei — an die Inhaberin bzw. den Inhaber zum Verknüpfen weitergegeben.' };
        }
      }
      if (r.dublette) return { kontaktId: r.dublette.id, hinweisKontakt: 'Die Kontaktperson gab es schon — verknüpft.' };
      return { hinweisKontakt: `Kontakt nicht angelegt: ${r.fehler}`.slice(0, 200) };
    }, r => r);

    // 3 · Mandat (feste Kennung), Firma wird Kunde.
    await v.schritt('mandat', async () => {
      const d = D();
      const { mandatEntwurf } = await import('@/lib/crm/mandat-anlegen');
      await aendereCrm(x => {
        if (x.mandate.some(m => m.id === d.mandatId)) return x;
        const f = x.firmen.find(y => y.id === d.firmaId);
        if (!f) throw new Error('Firma fehlt');
        const roh = mandatEntwurf({
          id: d.mandatId, firma: { id: f.id, name: f.name }, kontaktIds: d.kontaktId ? [d.kontaktId] : [], gesellschaft: d.gesellschaft as never,
          titel: d.dealName, start: d.heute, jetzt: d.jetzt, person: d.person, ...(d.zustaendig ? { zustaendig: d.zustaendig } : {}),
        });
        const { jahresHonorar: _j, ...ohne } = roh;
        const m = {
          ...ohne, quelle: 'Brevo (Deal gewonnen)',
          // Betrag aus Brevo als einmaliges Honorar (Annahme: netto) — ohne Betrag bleibt das Honorar 0, der Vertrag wird in der Mandatsakte ergänzt.
          ...(d.betrag && d.betrag > 0 ? { honorar: { betrag: d.betrag, basis: 'einmalig' as const, netto: true }, rechnungsrhythmus: 'einmalig' as const } : {}),
        };
        return { ...x, mandate: [...x.mandate, m], firmen: x.firmen.map(y => (y.id === f.id && !y.rolleVonHand ? { ...y, rolle: 'kunde' } : y)) };
      }, d.wer);
    });

    await v.schritt('kartei', async () => {
      const d = D();
      if (!d.kontaktId) return;
      const { personenWerdenKunde } = await import('@/lib/crm/mandat-anlegen-server');
      await personenWerdenKunde([d.kontaktId], d.jetzt, d.wer);
    });

    // 4 · Liquiplan: derselbe Rechenweg wie „Eintragen“ (Business + Arbeit der Selbstständigkeit).
    await v.schritt('liquiplan', async () => {
      const d = D();
      if (!istBusinessGesellschaft(d.gesellschaft) && !privatArbeitsEinheit(d.gesellschaft)) return { hinweisLiqui: 'Nicht im Liquiplan — in der Mandatsakte auf Klick eintragen.' };
      // Prüfung 14.11.: ein Team-Konto schreibt nie in den Liquiplan (Finanzen) — die Inhaber prüfen und tragen über den vorhandenen Knopf der Mandatsakte ein.
      if (d.teamFreigabe) {
        const [{ anInhaber }, { WEG }] = await Promise.all([import('@/lib/crm/team-inhaber'), import('@/lib/wege')]);
        await anInhaber({ titel: `Liquiplan-Eintrag für Mandat „${d.dealName.slice(0, 80)}“ prüfen`, link: WEG.mandat(d.mandatId), bezug: `liq-${d.mandatId}`, von: d.teamFreigabe });
        return { hinweisLiqui: 'Liquiplan: an die Inhaberin bzw. den Inhaber zum Prüfen gegeben.' };
      }
      const { mandatLiquiplanEintragen } = await import('@/lib/crm/mandat-automatik-server');
      const crm = await ladeCrm();
      const m = crm.mandate.find(x => x.id === d.mandatId);
      if (!m) return { hinweisLiqui: 'Mandat nicht gefunden.' };
      const l = await mandatLiquiplanEintragen(m, crm, d.heute).catch(() => ({ ok: false as const, status: 500, fehler: 'Liquiplan nicht erreichbar.' }));
      return l.ok ? {} : { hinweisLiqui: `Nicht im Liquiplan: ${l.fehler}`.slice(0, 200) };
    }, r => r);

    // 5 · Fulfillment-Fall — nur, wenn es zum Mandat einen Ablauf gibt (sonst Hinweis).
    await v.schritt('fall', async () => {
      const d = D();
      const { fulfillmentLesen } = await import('@/lib/fulfillment/speicher');
      const faelle = await fulfillmentLesen('faelle').catch(() => null);
      if (faelle && Object.values(faelle.faelle ?? {}).some(f => f.mandatId === d.mandatId)) return { fall: true };
      const { mandatFallStarten, FallFehler } = await import('@/lib/fulfillment/prozesse/fall-server');
      try {
        await mandatFallStarten({ mandatId: d.mandatId, person: d.person, ...(d.wer ? { wer: d.wer } : {}) });
        return { fall: true };
      } catch (e) {
        if (e instanceof FallFehler) return { fall: false, hinweisFall: `Kein Fall gestartet: ${e.message}`.slice(0, 200) };
        throw e;
      }
    }, r => r);

    // 6 · Projekt in Aufgaben (Mandanten-Space der Firma, feste Kennung).
    await v.schritt('projekt', async () => {
      const d = D();
      const [{ aufgabenAendern, keineOps }, { mandantSpaceId }] = await Promise.all([import('@/lib/aufgaben/speicher'), import('@/lib/aufgaben/struktur')]);
      const r = await aufgabenAendern(stand => {
        const ops = keineOps();
        if (stand.projects.some(p => p.id === d.projektId)) return ops;
        ops.projects.push({
          op: 'upsert', eintrag: {
            id: d.projektId, title: d.dealName.slice(0, 120), description: '', category: 'business', owner: 'both', color: '#21B5AA', tags: [], archived: false,
            spaceId: mandantSpaceId(d.firmaId!), status: 'aktiv', start: d.heute, beschreibung: 'Aus einem gewonnenen Deal in Brevo gestartet.',
            ...(d.zustaendig ? { mitglieder: [d.zustaendig] } : {}), ...(d.teamFreigabe ? { freigabe: [d.teamFreigabe] } : {}), createdAt: d.jetzt, updatedAt: d.jetzt,
          },
        });
        return ops;
      }, { person: 'system', wer: { art: 'system', person: d.person }, system: true, massenAenderung: true });
      if (!r.ok) throw new Error(`Projekt nicht angelegt (${r.status})`);
    });

    // 7 · Notiz in Brevo — nur mit BREVO_SCHREIBEN=1, ohne Personendaten. Scheitert sie, bleibt es ein Hinweis (nie ein Abbruch).
    await v.schritt('brevo', async () => {
      const d = D();
      try {
        // Idempotent (Prüfung 13.11., B4): Marke `[MAKE OS start-<deal>]` — ein wiederholter Schritt legt keine zweite Notiz an.
        await notizEinmal({ dealId: d.dealId, text: 'Projekt in MAKE OS gestartet.', kennung: `start-${d.dealId}` });
        return {};
      } catch (e) {
        return { hinweisBrevo: e instanceof BrevoApiFehler ? `Notiz in Brevo nicht gesetzt: ${e.message}` : 'Notiz in Brevo nicht gesetzt.' };
      }
    }, r => r);

    // 8 · Karte auf „gestartet“ (mit den Kennungen und Hinweisen).
    await v.schritt('karte', async () => {
      const d = D();
      const hinweise = [d.hinweisKontakt, d.hinweisLiqui, d.hinweisFall, d.hinweisBrevo].filter((x): x is string => !!x);
      await aendereGewonnen(h, b => {
        const k = b.karten[d.kartenId];
        if (!k || k.status === 'gestartet') return b;
        const neu: GewonnenKarte = {
          ...k, status: 'gestartet', geaendert: new Date().toISOString(),
          gestartet: { am: d.jetzt, von: d.person, mandatId: d.mandatId, firmaId: d.firmaId!, ...(d.kontaktId ? { kontaktId: d.kontaktId } : {}), projektId: d.projektId, fall: !!d.fall, hinweise },
        };
        return { ...b, karten: { ...b.karten, [k.id]: neu } };
      });
    });
    return D();
  });
}

/** Karte verwerfen — nur offene, mit Stand, nie während eines Starts. */
export async function gewonnenVerwerfen(p: { id: unknown; stand: unknown; sicht: GewonnenSicht; jetzt?: Date }): Promise<StartErgebnis> {
  if (typeof p.id !== 'string' || !/^bg-[a-f0-9]{16}$/.test(p.id)) return { ok: false, status: 400, fehler: 'Unbekannte Karte.' };
  const h = await haushalt();
  const b = await ladeGewonnen(h);
  const k = b.karten[p.id];
  if (!k || !darfSehen(p.sicht, k)) return { ok: false, status: 404, fehler: 'Diese Karte gibt es nicht (mehr).' };
  if (k.status === 'verworfen') return { ok: true, karte: k };
  if (k.status !== 'offen') return { ok: false, status: 409, fehler: 'Das Projekt ist schon gestartet.', karte: k };
  if ((await absichtenLaden(h)).some(a => a.art === ABSICHT_BREVO_GEWONNEN && a.schluessel === `start:${k.id}` && istOffen(a))) return { ok: false, status: 409, fehler: '„Projekt starten“ läuft gerade — bitte gleich neu laden.', karte: k };
  if (p.stand !== k.geaendert) return { ok: false, status: 409, fehler: 'Die Karte wurde inzwischen geändert — bitte neu laden.', karte: k };
  const am = (p.jetzt ?? new Date()).toISOString();
  let ergebnis: GewonnenKarte = k;
  await aendereGewonnen(h, x => {
    const y = x.karten[k.id];
    if (!y || y.status !== 'offen') return x;
    ergebnis = { ...y, status: 'verworfen', geaendert: am, verworfen: { am, von: p.sicht.person } };
    return { ...x, karten: { ...x.karten, [k.id]: ergebnis } };
  });
  return { ok: true, karte: ergebnis };
}

/**
 * Wiederaufnahme (Start, Takt, Durchsicht). Ist der erste Schritt noch nicht getan, gilt der Vorgang nur, solange die Karte noch offen ist —
 * sonst „verworfen“ (nichts wurde angelegt).
 */
export async function brevoGewonnenFortsetzen(h: string, a: Absicht): Promise<void> {
  const D = a.daten as unknown as StartDaten;
  if (!a.schritte.find(s => s.name === 'firma')?.erledigt) {
    const k = (await ladeGewonnen(h)).karten[D.kartenId];
    if (!k || k.status !== 'offen') { await absichtAbschliessen(h, a.id, 'verworfen'); return; }
  }
  try { await startAusfuehren(h, a); }
  catch (e) {
    const { TeamStartUebergabe } = await import('./gewonnen-team');
    if (!(e instanceof TeamStartUebergabe) || !D.teamFreigabe) throw e;
    await absichtAbschliessen(h, a.id, 'verworfen');
    await teamUebergeben(h, D.kartenId, D.teamFreigabe, e.grund, new Date());
    return;
  }
  await absichtAbschliessen(h, a.id, 'fertig', ['kartenId', 'mandatId']);
}

/** Zähler für den Head of IT (nur Zahlen). */
export async function gewonnenZaehler(): Promise<{ offen: number; uebergangen: number; fehlversuche: number; letzterPing: string | null; letzterLauf: string | null }> {
  const b = await ladeGewonnen();
  return {
    offen: Object.values(b.karten).filter(k => k.status === 'offen').length, uebergangen: b.uebergangen ?? 0, fehlversuche: b.fehlversuche ?? 0,
    letzterPing: b.letzterPing ?? null, letzterLauf: b.letzterLauf ?? null,
  };
}
