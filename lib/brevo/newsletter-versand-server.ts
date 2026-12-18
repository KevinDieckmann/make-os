// ─── Brevo als Versand — Newsletter per Klick versenden (Server, 14.11.2026) ─────────────────────────────────────────────────────
// Kevin 13.11. spät: „CRM bleibt in MAKE OS, Brevo nur noch als Versand.“ Drei Wege, alle nur per Klick eines vollen Haushaltsmitglieds (die Route
// prüft Sitzung, Dienstweg 403 — nie aus Takt, Manni oder Werkstatt), alle nur mit dem Schalter „Newsletter über Brevo versenden“ (Vorgabe aus;
// aus = wie bisher nur Entwurf):
//   · `newsletterTestMail`     Test-Mail NUR an die eigene Konto-Adresse der klickenden Person (nie eine andere, nie aus dem Körper).
//   · `newsletterVersandLage`  Was ein Versand jetzt täte: Zahl der Empfänger der Liste in Brevo, ob die Liste frisch abgeglichen ist — nur Zahlen.
//   · `newsletterSenden`       „Jetzt versenden“: nur solange die Kampagne in Brevo Entwurf ist, nur mit Abgleich ≤ 24 h (lib/brevo/newsletter-liste-
//                              server.ts `listeBereit`), nur wenn der Entwurf in Brevo zur Ausgabe passt (`entwurfStand`), nur an die Newsletter-Liste
//                              und nur mit der bestätigten Empfängerzahl (`bestaetigt` + `empfaenger` = was die Rückfrage zeigte). Doppelklick: die Route
//                              läuft über `einmalig` (anfrageId), hier zusätzlich ein Lauf je Ausgabe.
//   · `newsletterKennzahlenImTakt`  liest nach dem Versand sparsam die Zahlen (stündlich, 7 Tage): zugestellt, geöffnet, geklickt, Abmeldungen,
//                              Rückläufer — nur Zahlen an der Ausgabe (`brevoEntwurf.kennzahlen`).
//   · Unklarer Versand (14.11., M5): antwortet Brevo auf sendNow nicht (Zeitüberschreitung) oder mit 5xx, ist offen, ob die Kampagne raus ist.
//                              Dann steht `brevoEntwurf.unklar` an der Ausgabe und MAKE OS sendet NIE erneut. Geklärt wird über GET der Kampagne
//                              (`versandKlaeren`, im Takt und vor jedem neuen Klick): nicht mehr Entwurf → versendet (`versendetAm` = Zeit des Klicks,
//                              Kennzahlen gelesen); noch Entwurf UND ≥ `UNKLAR_WARTEN_MS` seit dem Klick → `unklar` fällt weg, der Knopf geht wieder.
//   · Nachprüfung (14.11.): direkt vor sendNow zählt `listeNachpruefen`, wer seit dem Abgleich nicht mehr auf die Liste gehört (Abmeldung, Sperre,
//                              Art. 18 …) — ist es jemand, geht nichts raus (409 „erst abgleichen“).
// Nie Adressen in Antworten, Protokollen oder Logs — die Test-Mail-Antwort nennt die eigene Adresse nur maskiert.
//
// Brevo-API (belegt 14.11.2026):
//   POST /v3/emailCampaigns/{campaignId}/sendTest  { emailTo: [...] } → 204; 400 nennt gesperrte/unbekannte/listenlose Adressen; höchstens 50 je Tag
//        https://developers.brevo.com/reference/send-test-email
//   POST /v3/emailCampaigns/{campaignId}/sendNow → 204; 402 = Guthaben reicht nicht; 404 (u. a. `campaign_processing`, `campaign_sent`)
//        https://developers.brevo.com/reference/send-email-campaign-now
//   GET  /v3/emailCampaigns/{campaignId}?statistics=globalStats → `status`, `recipients.lists`, `statistics.globalStats` (delivered, uniqueViews,
//        uniqueClicks, unsubscriptions, hardBounces, softBounces) — https://developers.brevo.com/reference/getemailcampaign
//   GET  /v3/contacts/lists/{listId} → `totalSubscribers` — https://developers.brevo.com/reference/getlist
// Annahmen (nicht belegt): sendNow mit leerem JSON-Körper `{}` wird angenommen (die Doku nennt keinen Körper); „Öffnungen“ zählen `uniqueViews`
// (durch Mail-Programme mit Vorab-Laden zu hoch — nur als Richtwert zeigen).

import { brevoAnfrage, brevoSchreiben, brevoSchreibenAn, BrevoApiFehler, kurzerFehler, neuerZaehler } from './api';
import { brevoKonfiguriert, type Umgebung } from './konfig';
import { ladeBrevoEinstellungen } from './einstellungen-server';
import { newsletterVersandAn } from './einstellungen';
import { entwurfStand, kampagneIstEntwurf } from './newsletter';
import { listeBereit, listeNachpruefen } from './newsletter-liste-server';
import { aendereCrm, ladeCrm } from '@/lib/crm/speicher';
import type { NewsletterAusgabe, NewsletterKennzahlen } from '@/lib/crm/typen';
import { adresseMaskiert, kontoFuerSpeicher } from '@/lib/zugang/konten';

type Nein = { ok: false; status: number; fehler: string };
const nein = (status: number, fehler: string): Nein => ({ ok: false, status, fehler });

const ID = /^[a-z0-9][a-z0-9-]{0,79}$/i;
const laufend = new Set<string>();

/** Die gemeinsamen Voraussetzungen aller drei Klick-Wege. */
async function vorbereiten(id: unknown, env: Umgebung): Promise<{ ok: true; a: NewsletterAusgabe; kampagneId: number; liste: number } | Nein> {
  if (typeof id !== 'string' || !ID.test(id)) return nein(400, 'Ungültige Ausgabe.');
  if (!brevoKonfiguriert(env)) return nein(409, 'Brevo ist nicht eingerichtet.');
  if (!brevoSchreibenAn(env)) return nein(409, 'Schreiben an Brevo ist aus (BREVO_SCHREIBEN) — versendet wird erst danach.');
  const { einstellungen } = await ladeBrevoEinstellungen();
  if (!newsletterVersandAn(einstellungen)) return nein(409, '„Newsletter über Brevo versenden“ ist aus (Brevo-Einstellungen) — die Ausgabe bleibt Entwurf in Brevo.');
  const liste = einstellungen.newsletterListe;
  if (!liste) return nein(409, 'In den Brevo-Einstellungen ist keine Newsletter-Liste gewählt.');
  const crm = await ladeCrm();
  const a = crm.newsletter.find(x => x.id === id && !x.geloeschtAm);
  if (!a) return nein(404, 'Ausgabe nicht gefunden.');
  if (a.status === 'versendet' || a.brevoEntwurf?.versendetAm) return nein(409, 'Diese Ausgabe ist schon versendet.');
  if (!a.brevoEntwurf) return nein(409, 'Erst „Als Entwurf an Brevo“ — dann testen und versenden.');
  if (a.brevoEntwurf.unklar) return nein(409, UNKLAR_TEXT);
  const beitraege = a.beitragIds.map(b => crm.beitraege.find(x => x.id === b && !x.geloeschtAm)).filter((b): b is NonNullable<typeof b> => !!b);
  if (a.brevoEntwurf.stand !== entwurfStand(a, beitraege, liste)) return nein(409, 'Die Ausgabe wurde nach dem Übertragen geändert (oder die Liste) — erst „Entwurf in Brevo aktualisieren“.');
  return { ok: true, a, kampagneId: a.brevoEntwurf.kampagneId, liste };
}

/** Status und Empfänger-Listen der Kampagne in Brevo; `null` = in Brevo gelöscht. */
async function kampagneLesen(kampagneId: number, o: { env: Umgebung; zaehler: ReturnType<typeof neuerZaehler> }): Promise<{ entwurf: boolean; listen: number[] } | null> {
  const r = await brevoAnfrage<{ recipients?: { lists?: unknown } }>(`/emailCampaigns/${kampagneId}`, {}, o);
  if (r.status === 404) return null;
  const l = r.json?.recipients?.lists;
  return { entwurf: kampagneIstEntwurf(r.json), listen: Array.isArray(l) ? l.filter((n): n is number => typeof n === 'number') : [] };
}

/** So lange nach einem unklaren Klick bleibt die Sperre auch dann, wenn Brevo „Entwurf“ meldet (Brevo stellt die Kampagne erst nach und nach um). */
export const UNKLAR_WARTEN_MS = 15 * 60_000;
export const UNKLAR_TEXT = 'Ob Brevo die Ausgabe versendet hat, ist noch unklar — MAKE OS fragt in den nächsten Minuten bei Brevo nach. Bitte nicht in Brevo erneut senden.';

type Klaerung = 'versendet' | 'entwurf' | 'warten' | 'weg';
/**
 * Unklaren Versand klären (rein bis auf den einen GET): Status der Kampagne lesen und das Ergebnis an der Ausgabe festhalten. Wirft bei
 * Netzfehlern (der Aufrufer lässt `unklar` dann stehen).
 */
async function versandKlaeren(a: NewsletterAusgabe, o: { env: Umgebung; zaehler: ReturnType<typeof neuerZaehler>; jetzt: number }): Promise<Klaerung> {
  const u = a.brevoEntwurf?.unklar;
  if (!u || !a.brevoEntwurf) return 'weg';
  const r = await brevoAnfrage(`/emailCampaigns/${a.brevoEntwurf.kampagneId}`, { statistics: 'globalStats' }, { zaehler: o.zaehler, env: o.env });
  const entwurf = r.status !== 404 && kampagneIstEntwurf(r.json);
  const ergebnis: Klaerung = r.status === 404 ? 'weg' : !entwurf ? 'versendet' : o.jetzt - Date.parse(u.am) >= UNKLAR_WARTEN_MS ? 'entwurf' : 'warten';
  if (ergebnis === 'warten') return ergebnis;
  const k = ergebnis === 'versendet' ? kennzahlenAus(r.json) : null;
  const am = new Date(o.jetzt).toISOString();
  await aendereCrm(b => ({
    ...b,
    newsletter: b.newsletter.map(x => {
      if (x.id !== a.id || !x.brevoEntwurf?.unklar) return x;
      const { unklar, ...rest } = x.brevoEntwurf;
      return ergebnis === 'versendet'
        ? { ...x, status: 'versendet' as const, empfaenger: unklar.empfaenger, brevoEntwurf: { ...rest, versendetAm: unklar.am, empfaenger: unklar.empfaenger, ...(k ? { kennzahlen: k, kennzahlenAm: am } : {}) } }
        : { ...x, brevoEntwurf: rest };
    }),
  }), { art: 'system' });
  return ergebnis;
}

const fehlerAus = (e: unknown, sonst: string): Nein => {
  const status = e instanceof BrevoApiFehler ? e.status : 502;
  return nein(status >= 400 && status < 600 && status !== 401 ? status : 502, e instanceof BrevoApiFehler ? kurzerFehler(e) : sonst);
};

// ── Test-Mail ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function newsletterTestMail(o: { id: unknown; person: string; env?: Umgebung }): Promise<{ ok: true; an: string } | Nein> {
  const env = o.env ?? process.env;
  const v = await vorbereiten(o.id, env);
  if (!v.ok) return v;
  // Nur die eigene Konto-Adresse (Hauptadresse) — nie eine Adresse aus der Anfrage.
  const email = (await kontoFuerSpeicher(o.person))?.email?.trim();
  if (!email || !email.includes('@')) return nein(409, 'Dein Konto hat keine E-Mail-Adresse — die Test-Mail geht nur an die eigene Adresse.');
  if (laufend.has(v.a.id)) return nein(409, 'Läuft gerade — einen Augenblick.');
  laufend.add(v.a.id);
  try {
    const zaehler = neuerZaehler(3);
    const k = await kampagneLesen(v.kampagneId, { env, zaehler });
    if (!k) return nein(409, 'Die Kampagne gibt es in Brevo nicht mehr — erst „Entwurf in Brevo aktualisieren“.');
    if (!k.entwurf) return nein(409, 'Die Kampagne in Brevo ist kein Entwurf mehr.');
    try {
      const r = await brevoSchreiben(`/emailCampaigns/${v.kampagneId}/sendTest`, { emailTo: [email] }, { zaehler, env });
      if (!r) return nein(409, 'Schreiben an Brevo ist aus (BREVO_SCHREIBEN).');
    } catch (e) {
      if (e instanceof BrevoApiFehler && e.status === 400) {
        return nein(409, 'Brevo hat die Test-Mail abgelehnt: deine Adresse muss in Brevo als Kontakt in einer Liste stehen und darf nicht gesperrt sein (höchstens 50 Test-Mails je Tag).');
      }
      throw e;
    }
    return { ok: true, an: adresseMaskiert(email) };
  } catch (e) {
    return fehlerAus(e, 'Test-Mail an Brevo gescheitert.');
  } finally {
    laufend.delete(v.a.id);
  }
}

// ── Lage vor dem Versand ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface VersandLage { ok: true; empfaenger: number; ausMakeOs: number }

/** Für die Rückfrage „An n Empfänger …“: Zahl der Liste in Brevo (alle, auch von Hand Eingetragene) und wie viele davon MAKE OS gesetzt hat. */
export async function newsletterVersandLage(o: { id: unknown; env?: Umgebung; jetzt?: number }): Promise<VersandLage | Nein> {
  const env = o.env ?? process.env;
  const v = await vorbereiten(o.id, env);
  if (!v.ok) return v;
  const bereit = await listeBereit(v.liste, o.jetzt);
  if (!bereit.ok) return nein(409, bereit.fehler);
  try {
    const n = await listenGroesse(v.liste, env, neuerZaehler(1));
    if (n === null) return nein(409, 'Die Newsletter-Liste gibt es in Brevo nicht (mehr).');
    return { ok: true, empfaenger: n, ausMakeOs: bereit.empfaenger };
  } catch (e) {
    return fehlerAus(e, 'Brevo nicht erreichbar.');
  }
}

async function listenGroesse(liste: number, env: Umgebung, zaehler: ReturnType<typeof neuerZaehler>): Promise<number | null> {
  const r = await brevoAnfrage<{ totalSubscribers?: unknown }>(`/contacts/lists/${liste}`, {}, { zaehler, env });
  if (r.status === 404) return null;
  const n = Number(r.json?.totalSubscribers);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

// ── Jetzt versenden ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function newsletterSenden(o: { id: unknown; person: string; bestaetigt: unknown; empfaenger: unknown; env?: Umgebung; jetzt?: Date }): Promise<{ ok: true; empfaenger: number; versendetAm: string } | Nein> {
  const env = o.env ?? process.env;
  if (o.bestaetigt !== true) return nein(400, 'Versand nur nach Bestätigung.');
  const bestaetigt = typeof o.empfaenger === 'number' && Number.isSafeInteger(o.empfaenger) && o.empfaenger >= 0 ? o.empfaenger : null;
  if (bestaetigt === null) return nein(400, 'Bestätigte Empfängerzahl fehlt — bitte neu laden.');
  const jetzt = o.jetzt ?? new Date();
  // Ein früherer Klick blieb unklar? Erst bei Brevo nachfragen — nie zweimal senden.
  if (typeof o.id === 'string') {
    const alt = (await ladeCrm()).newsletter.find(x => x.id === o.id && !x.geloeschtAm);
    if (alt?.brevoEntwurf?.unklar) {
      const kl = await versandKlaeren(alt, { env, zaehler: neuerZaehler(1), jetzt: jetzt.getTime() }).catch(() => 'warten' as const);
      if (kl === 'versendet') return nein(409, 'Brevo hat die Ausgabe beim letzten Klick doch versendet — nichts erneut gesendet.');
      if (kl === 'warten') return nein(409, UNKLAR_TEXT);
    }
  }
  const v = await vorbereiten(o.id, env);
  if (!v.ok) return v;
  const bereit = await listeBereit(v.liste, jetzt.getTime());
  if (!bereit.ok) return nein(409, bereit.fehler);
  const raus = await listeNachpruefen(v.liste);
  if (raus === null) return nein(503, 'Die Kartei ist gerade nicht lesbar — nichts gesendet. Bitte gleich noch einmal.');
  if (raus > 0) return nein(409, `Seit dem Abgleich ${raus === 1 ? 'gehört 1 Empfänger' : `gehören ${raus} Empfänger`} nicht mehr auf die Liste (Abmeldung, Sperre oder Einschränkung) — erst „Empfänger abgleichen“, dann versenden.`);
  if (laufend.has(v.a.id)) return nein(409, 'Läuft gerade — einen Augenblick.');
  laufend.add(v.a.id);
  try {
    const zaehler = neuerZaehler(3);
    const k = await kampagneLesen(v.kampagneId, { env, zaehler });
    if (!k) return nein(409, 'Die Kampagne gibt es in Brevo nicht mehr — erst „Entwurf in Brevo aktualisieren“.');
    if (!k.entwurf) return nein(409, 'Die Kampagne in Brevo ist kein Entwurf mehr (geplant oder versendet) — nichts gesendet.');
    if (k.listen.length !== 1 || k.listen[0] !== v.liste) return nein(409, 'Die Kampagne in Brevo hat andere Empfänger-Listen als die Newsletter-Liste — erst „Entwurf in Brevo aktualisieren“.');
    const n = await listenGroesse(v.liste, env, zaehler);
    if (n === null) return nein(409, 'Die Newsletter-Liste gibt es in Brevo nicht (mehr).');
    if (n !== bestaetigt) return nein(409, `Die Liste hat sich geändert (jetzt ${n} Empfänger) — bitte erneut bestätigen.`);
    try {
      const r = await brevoSchreiben(`/emailCampaigns/${v.kampagneId}/sendNow`, {}, { zaehler, env });
      if (!r) return nein(409, 'Schreiben an Brevo ist aus (BREVO_SCHREIBEN).');
    } catch (e) {
      if (e instanceof BrevoApiFehler && e.status === 402) return nein(409, 'Brevo: das Guthaben reicht für diesen Versand nicht — nichts gesendet.');
      if (e instanceof BrevoApiFehler && e.status === 404) return nein(409, 'Brevo: die Kampagne wird schon versendet oder ist versendet.');
      // Zeitüberschreitung (504) bzw. 5xx: ob Brevo versendet hat, ist offen → festhalten, nie erneut senden; der Takt klärt es (M5).
      // 429/Schreib-Grenze/Budget sind KEIN unklarer Fall — da ging nachweislich nichts raus (Status 429, vor oder statt der Anfrage).
      if (e instanceof BrevoApiFehler && e.status >= 500) {
        const am = jetzt.toISOString();
        await aendereCrm(b => ({
          ...b,
          newsletter: b.newsletter.map(x => (x.id === v.a.id && x.brevoEntwurf && !x.brevoEntwurf.versendetAm ? { ...x, brevoEntwurf: { ...x.brevoEntwurf, unklar: { am, empfaenger: n } } } : x)),
        }), { art: 'person', person: o.person });
        return nein(504, UNKLAR_TEXT);
      }
      throw e;
    }
    const versendetAm = jetzt.toISOString();
    await aendereCrm(b => ({
      ...b,
      newsletter: b.newsletter.map(x => (x.id === v.a.id && x.brevoEntwurf
        ? { ...x, status: 'versendet' as const, empfaenger: n, brevoEntwurf: { ...x.brevoEntwurf, versendetAm, empfaenger: n } }
        : x)),
    }), { art: 'person', person: o.person });
    return { ok: true, empfaenger: n, versendetAm };
  } catch (e) {
    return fehlerAus(e, 'Versand an Brevo gescheitert.');
  } finally {
    laufend.delete(v.a.id);
  }
}

// ── Takt: Kennzahlen nach dem Versand ─────────────────────────────────────────────────────────────────────────────────────────────

/** So lange nach dem Versand werden die Zahlen gelesen, so oft und so viele Ausgaben je Lauf. */
export const KENNZAHLEN_TAGE = 7;
export const KENNZAHLEN_ALLE_MS = 3600_000;
export const KENNZAHLEN_JE_LAUF = 3;
const PRUEF_MS = 10 * 60_000;
let letztePruefung = 0;
export const _kennzahlenTaktZuruecksetzen = (): void => { letztePruefung = 0; };

/** Die Zahlen aus `statistics.globalStats` (rein, exportiert für Tests). */
export function kennzahlenAus(json: unknown): NewsletterKennzahlen | null {
  const g = (json as { statistics?: { globalStats?: Record<string, unknown> } } | null)?.statistics?.globalStats;
  if (!g || typeof g !== 'object') return null;
  const z = (k: string) => { const n = Number(g[k]); return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0; };
  return { zugestellt: z('delivered'), geoeffnet: z('uniqueViews'), geklickt: z('uniqueClicks'), abmeldungen: z('unsubscriptions'), ruecklaeufer: z('hardBounces') + z('softBounces') };
}

/** Welche Ausgaben sind dran (rein)? Versendet über Brevo, höchstens 7 Tage + 1 h her, zuletzt vor ≥ 1 h gelesen — älteste Lesung zuerst. */
export function kennzahlenFaellig(liste: readonly NewsletterAusgabe[], jetzt: number): NewsletterAusgabe[] {
  return liste.filter(a => {
    const b = a.brevoEntwurf;
    if (!b?.versendetAm || a.geloeschtAm) return false;
    const seit = jetzt - Date.parse(b.versendetAm);
    if (!(seit >= 0) || seit > KENNZAHLEN_TAGE * 86_400_000 + KENNZAHLEN_ALLE_MS) return false;
    return !b.kennzahlenAm || jetzt - Date.parse(b.kennzahlenAm) >= KENNZAHLEN_ALLE_MS;
  }).sort((x, y) => (x.brevoEntwurf?.kennzahlenAm ?? '').localeCompare(y.brevoEntwurf?.kennzahlenAm ?? '')).slice(0, KENNZAHLEN_JE_LAUF);
}

/** Im Takt: Zahlen versendeter Ausgaben lesen (nur lesen bei Brevo, kein Schreib-Budget). Wirft nie. Ohne Versand: nichts gelesen außer dem CRM. */
export async function newsletterKennzahlenImTakt(jetzt = Date.now(), env: Umgebung = process.env): Promise<number> {
  try {
    if (jetzt - letztePruefung < PRUEF_MS) return 0;
    letztePruefung = jetzt;
    if (!brevoKonfiguriert(env)) return 0;
    const alle = (await ladeCrm()).newsletter;
    // Unklare Versände zuerst klären (M5) — eigener kleiner Zähler, ein Fehler lässt `unklar` stehen.
    let geklaert = 0;
    for (const a of alle.filter(x => x.brevoEntwurf?.unklar && !x.geloeschtAm).slice(0, KENNZAHLEN_JE_LAUF)) {
      const kl = await versandKlaeren(a, { env, zaehler: neuerZaehler(1), jetzt }).catch(() => 'warten' as const);
      if (kl !== 'warten') geklaert++;
    }
    const dran = kennzahlenFaellig(geklaert ? (await ladeCrm()).newsletter : alle, jetzt);
    if (!dran.length) return geklaert;
    const zaehler = neuerZaehler(KENNZAHLEN_JE_LAUF);
    const neu = new Map<string, NewsletterKennzahlen>();
    for (const a of dran) {
      const r = await brevoAnfrage(`/emailCampaigns/${a.brevoEntwurf!.kampagneId}`, { statistics: 'globalStats' }, { zaehler, env });
      const k = r.status === 404 ? null : kennzahlenAus(r.json);
      if (k) neu.set(a.id, k);
    }
    if (!neu.size) return geklaert;
    const am = new Date(jetzt).toISOString();
    await aendereCrm(b => ({
      ...b,
      newsletter: b.newsletter.map(x => {
        const k = neu.get(x.id);
        return k && x.brevoEntwurf ? { ...x, brevoEntwurf: { ...x.brevoEntwurf, kennzahlen: k, kennzahlenAm: am } } : x;
      }),
    }), { art: 'system' });
    return neu.size + geklaert;
  } catch (x) {
    console.warn(`[brevo] Newsletter-Kennzahlen: Takt gescheitert (${x instanceof Error ? x.name : 'Fehler'})`);
    return 0;
  }
}
