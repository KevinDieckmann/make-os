// ─── Manni: NEUE Mail an einen Kontakt → Karte im Freigabe-Stapel (19.12., Lücke aus dem Funktions-Check) ───────────────────────────
// Bisher endete ein Follow-up, das Nachfassen nach einem Angebot und die Mahnung bei „Text zum Kopieren“ (`crm_vorschlag` nachricht_entwurf,
// `rechnung_mahnen`); antworten konnte Manni nur in bestehenden Mail-Gesprächen (lib/manni/mail-entwurf.ts). Jetzt:
//   1. `mail_neu_vorbereiten` legt EINE Karte in den Stapel (Art „mail“, verteilt nach Werkzeugname — `MAIL_ARTEN`). Es ändert nichts und sendet
//      nichts — Rechteklasse `vorschlag`. Empfänger ist NUR ein Kontakt der Kartei (Kennung; nie eine freie Adresse, nie eine Adresse vom
//      Modell — die Adresse liest der Server aus der Akte), Absender ein EIGENES Postfach der Person mit Business-Bereich.
//      Geprüft wird schon beim Vorbereiten: Art. 18 (nie), Werbesperre und rote Mail-Ampel (keine Ansprache), gültige Adresse, Postfach verbunden.
//   2. Mahn-Mail: mit `rechnung` (Kennung oder Nummer) kommen Empfänger, Betreff und Text NUR vom Server — der Kontakt der Rechnung und der
//      vorhandene Mahntext der vermerkten Stufe (lib/finanzen/rechnung/regeln.ts `mahnMail`). Nach dem Ja auf „Mahnung vermerken“ legt die
//      Stapel-Art „manni“ diese Karte von selbst dazu (lib/manni/aktion-werkzeug.ts) — gesendet wird trotzdem erst mit eigenem Klick.
//      Eine Zahlungserinnerung zu einer gestellten Rechnung ist keine Werbung: die Werbesperre hält sie nicht auf, Art. 18 schon.
//   3. Die Karte trägt `rechte: 'aussen'`: freigegeben wird sie NUR per Klick aus der eigenen Sitzung (lib/manni/freigabe-schutz.ts: nie
//      Dienstweg, nie Telegram/WhatsApp, nie ein Ja per Wort, nie ohne Stand; das Ja steht vorab in der Hash-Kette). Erst dann geht die Mail
//      über die EINE Sende-Stelle der Inbox hinaus (lib/inbox/senden-server.ts `inboxSenden`, neue Mail aus dem eigenen Postfach: § 7 UWG,
//      Art. 18, Protokoll ohne Text, Ereignis), `einmalig` je Karte. Davor frisch geprüft: Kontakt noch da, nicht eingeschränkt/gesperrt, die
//      Adresse der Karte gehört noch zur Akte, Postfach noch eigen und Business, Rechnung noch offen auf derselben Stufe — sonst 409.
//      „Ändern & freigeben“ ändert nur Betreff und Text; alles mit „_“ bleibt, wie vorbereitet.
//   4. Nach dem Senden: Aktivität „E-Mail gesendet · Betreff: …“ am Kontakt über die offizielle Route (`innen()` → /api/crm/aktivitaet,
//      idempotent über die Kennung der Karte, Herkunft Manni + freigegeben von) — nie der Mailtext.
//   5. 19.12. spät — Versand über das Postfach der GESELLSCHAFT: `absenderWaehlen` nimmt das eigene Postfach der Gesellschaft, die mit dem Kontakt
//      arbeitet (`gesellschaftFuerKontakt`), bzw. des Belegs; `beleg_mail_vorbereiten` legt ein GESTELLTES Angebot / eine gestellte Rechnung MIT PDF
//      als Karte derselben Art (Werkzeug der Karte bleibt `mail_neu_vorbereiten`, `_art: 'beleg'`) — gesendet über denselben Weg wie der Knopf
//      „Über <Postfach> senden (mit PDF)“ (`inboxSenden` mit `beleg` + `anhaenge`). `postfaecher_lage` liest die eigenen Postfächer mit Bereich.
//      Die EINE Regel für den Versandweg eines Angebots: lib/manni/angebot-versandweg.ts.
// Das Ja ist bewusst KEIN Werkzeug. Stapel-Titel ohne Namen und Betreff (er steht dauerhaft in den Manni-Entscheidungen); die Antwort an das
// Modell trägt nur Kennungen und die maskierte Adresse. Nur Business: in der Sicht Privat bereitet Manni nichts vor.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { StapelArtFreigabe } from '@/lib/manni/stapel-arten';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { Fehlerklasse, WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { brauchtFreigabe, fehlschlag } from '@/lib/werkzeuge/vertrag';
import { POSTFACH_ID } from '@/lib/postfach/typen';
import { istKontaktKennung } from '@/lib/kennung';

export const MAIL_NEU_WERKZEUG = 'mail_neu_vorbereiten';
/** Gruppe „kontakte“: Business (lib/manni/bereich.ts `BUSINESS_GRUPPEN`), KI-Kategorie „crm“ (lib/datenschutz/ki-werkzeuge.ts). */
export const MAIL_NEU_GRUPPE = 'kontakte';
/** Grenze des Textes — dieselbe wie „Ändern & freigeben“ im Stapel (app/api/manni/stapel `EINGABE_GRENZEN.text`). */
export const MAIL_NEU_TEXT_MAX = 4000;
export const MAIL_NEU_BETREFF_MAX = 200;
export const MAIL_NEU_NUR_BUSINESS = 'Nicht vorbereitet: Mails an Kontakte gehören zum Business — im Modus Privat bereite ich sie nicht vor. Wechsle oben auf Business, dann geht es.';
export const MAIL_NEU_NUR_KONTAKT = 'Nicht vorbereitet: Empfänger ist immer ein Kontakt der Kartei — nenne seine Kennung (crm_suche), nie eine Mail-Adresse. Steht die Person noch nicht in der Kartei, wird sie dort zuerst angelegt.';
const KEINE_PERSON = 'Keine Person — eine Mail bereitet Manni nur für eine angemeldete Person vor.';
const NUR_SITZUNG = 'Eine Mail geht nur auf den Klick der Person in ihrer eigenen Sitzung hinaus — nie über Telegram, WhatsApp oder den Dienstweg. Nichts gesendet.';
/** Bezug der Karte: Art „mail“, Kennung `neu:<Kontakt>` (lib/manni/bereich-server.ts, lib/manni/vorschlag-anzeige.ts erkennen den Vorsatz). */
export const MAIL_NEU_BEZUG = 'neu:';

type Status = 400 | 403 | 404 | 409 | 413;
type Nein = { ok: false; klasse: Fehlerklasse; status: Status; fehler: string };
const nein = (klasse: Fehlerklasse, status: Status, fehler: string): Nein => ({ ok: false, klasse, status, fehler });

const kurz = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const klein = (v: unknown) => String(v ?? '').normalize('NFC').trim().toLowerCase();

// ── Empfänger: ein Kontakt der Kartei ───────────────────────────────────────────────────────────────────────────────────────────

export interface MailEmpfaenger { kontakt: string; name: string; adresse: string }

/**
 * Den Empfänger auf dem FRISCHEN Stand der Kartei prüfen (beim Vorbereiten und noch einmal beim Klick). `adresse` = Wunschadresse (Mahn-Mail:
 * die Versandadresse der Rechnung) — sie zählt nur, wenn sie zur Akte gehört; `fest` (beim Klick): die Adresse der Karte MUSS noch zur Akte
 * gehören. `mahnung`: Werbesperre und Kanal-Ampel gelten nicht (keine Werbung), Art. 18 immer. Fehlersätze ohne Namen.
 */
export async function empfaengerPruefen(kontaktId: string, opt: { mahnung?: boolean; adresse?: string; fest?: boolean } = {}): Promise<{ ok: true; e: MailEmpfaenger } | Nein> {
  const [{ karteiFuerPruefung }, { ladeCrm }, { kanalStatus }, { OFFENE_STUFEN }, { alleAdressen, emailsVon, hauptAdresse }, { anzeigename }, { adresseGueltig }] = await Promise.all([
    import('./crm-sicht'), import('@/lib/crm/speicher'), import('@/lib/crm/recht'), import('@/lib/crm/pipeline'), import('@/lib/crm/emails'), import('@/lib/make-one/crm'), import('@/lib/gmail/mime'),
  ]);
  const k = (await karteiFuerPruefung()).find(x => x.id === kontaktId);
  if (!k) return nein('nicht_gefunden', 404, 'Diesen Kontakt gibt es in der Kartei nicht (mehr) — nichts vorbereitet bzw. gesendet.');
  if (k.eingeschraenkt) return nein('sperre', 409, 'Die Verarbeitung dieser Person ist eingeschränkt (Art. 18 DSGVO) — keine Mail aus MAKE OS.');
  if (!opt.mahnung) {
    if (k.werbesperre) return nein('sperre', 409, `Diese Person hat eine Werbesperre (seit ${k.werbesperre.seit}, Art. 21) — keine Ansprache per Mail, kein Entwurf.`);
    const crm = await ladeCrm();
    const firma = k.firmaId ? crm.firmen.find(f => f.id === k.firmaId) : undefined;
    const st = kanalStatus(k, 'mail', {
      hatMandat: crm.mandate.some(m => m.status === 'aktiv' && m.kontaktIds.includes(k.id)),
      hatChance: crm.chancen.some(c => OFFENE_STUFEN.includes(c.stufe) && c.kontaktIds.includes(k.id)),
      ...(firma ? { firma } : {}),
    });
    if (st.farbe === 'rot') return nein('sperre', 409, `Mail an diesen Kontakt ist nicht zulässig — ${st.grund} (Kanal-Ampel, keine Rechtsberatung).`);
  }
  const adressen = alleAdressen(k);
  const wunsch = klein(opt.adresse);
  const adresse = wunsch && adressen.includes(wunsch) ? wunsch : opt.fest ? '' : klein(hauptAdresse(emailsVon(k))?.adresse);
  if (opt.fest && !adresse) return nein('konflikt', 409, 'Die Mail-Adresse dieses Kontakts hat sich seit dem Vorbereiten geändert — nichts gesendet. Bitte ablehnen und neu vorbereiten.');
  if (!adresse || !adresseGueltig(adresse)) return nein('eingabe', 409, 'An diesem Kontakt steht keine gültige Mail-Adresse — erst in der Akte ergänzen.');
  return { ok: true, e: { kontakt: k.id, name: kurz(anzeigename(k), 120), adresse } };
}

// ── Absender: ein eigenes Postfach mit Business-Bereich ─────────────────────────────────────────────────────────────────────────

export interface MailAbsender { id: string; name: string; adresse: string; bereich: string }

/** Ist dieses EIGENE Postfach nutzbar (Mail, Business-Bereich, verbunden)? Nie ein Team-Postfach einer anderen Person: gelesen wird nur das eigene Register. */
export async function absenderPruefen(person: string, id: string): Promise<{ ok: true; a: MailAbsender } | Nein> {
  if (!POSTFACH_ID.test(id)) return nein('eingabe', 400, 'postfach ist keine gültige Kennung eines eigenen Postfachs.');
  const [{ ladePostfach }, { postfachRaum }] = await Promise.all([import('@/lib/postfach/register'), import('@/lib/postfach/bereich')]);
  const p = await ladePostfach(person, id);
  if (!p || (p.quelle !== 'gmail' && p.quelle !== 'imap')) return nein('nicht_gefunden', 404, 'Dieses Postfach gibt es unter den eigenen Mail-Postfächern nicht (mehr).');
  if (postfachRaum(p.bereich) !== 'business') return nein('rechte', 403, 'Mails an Kontakte gehen nur aus einem eigenen Postfach mit Business-Bereich — nie aus einem Privat-Postfach oder einem ohne Bereich.');
  if (p.quelle === 'gmail') {
    const { gmailBereit } = await import('@/lib/gmail/abgleich');
    if (!(await gmailBereit(person).catch(() => false))) return nein('konflikt', 409, 'Gmail ist für dieses Postfach nicht (mehr) verbunden (Inbox › Postfächer).');
  } else {
    const { ladeImapStand } = await import('@/lib/postfach/spiegel');
    if ((await ladeImapStand(person).catch(() => null))?.postfaecher?.[p.id]?.fehlerAnmeldung) return nein('konflikt', 409, 'Dieses Postfach braucht eine neue Anmeldung (Inbox › Postfächer › Verbindung erneuern).');
  }
  return { ok: true, a: { id: p.id, name: kurz(p.anzeigename, 100) || 'Postfach', adresse: klein(p.adresse), bereich: p.bereich! } };
}

/** Wie der Absender gewählt wurde — steht an der Karte: genannt · Postfach der Gesellschaft · das einzige eigene Business-Postfach. */
export type AbsenderWie = 'genannt' | 'gesellschaft' | 'einzig';
export interface AbsenderWahlOpt {
  /**
   * Streng nach Gesellschaft (19.12., „Versand über das Postfach der Gesellschaft“): hat `bevorzugt` KEIN eigenes Postfach, wird nicht still ein
   * anderes genommen — die Antwort nennt den Weg (Inbox › Postfächer) und die anderen eigenen Postfächer zur ausdrücklichen Wahl.
   */
  streng?: boolean;
  /** Name der Gesellschaft für den Satz (aus den Beständen der Instanz). */
  name?: string;
  /** Angehängt, wenn die Gesellschaft kein Postfach hat (z. B. der Hinweis auf den Brevo-Weg beim Angebot). */
  sonst?: string;
}
const pfZeile = (p: { id: string; anzeigename: string }) => `${p.id} („${kurz(p.anzeigename, 40)}“)`;

/**
 * Das Absender-Postfach wählen: das genannte (`wunsch`), sonst das EINE eigene Mail-Postfach der Gesellschaft `bevorzugt` (Gesellschaft des
 * Angebots, des Deals/Mandats des Kontakts bzw. der Rechnung — Bereich des Postfachs, lib/postfach/bereich.ts). Mehrere der Gesellschaft →
 * Rückfrage mit genau diesen (eigene Namen der Person, kein Text Dritter). Keins der Gesellschaft: mit `streng` ein verständlicher Hinweis
 * (nie still aus dem Postfach einer anderen Gesellschaft), sonst wie bisher das einzige eigene Business-Postfach bzw. Rückfrage.
 * Kundenpostfächer (Bereich `m-…`) nur, wenn ausdrücklich genannt.
 */
export async function absenderWaehlen(person: string, wunsch?: string, bevorzugt?: string, opt: AbsenderWahlOpt = {}): Promise<{ ok: true; a: MailAbsender; wie: AbsenderWie } | Nein> {
  const mit = async (id: string, wie: AbsenderWie) => { const r = await absenderPruefen(person, id); return r.ok ? { ...r, wie } : r; };
  if (wunsch) return mit(wunsch, 'genannt');
  const [{ ladePostfaecher }, { bereichArt, postfachRaum }] = await Promise.all([import('@/lib/postfach/register'), import('@/lib/postfach/bereich')]);
  const eigene = (await ladePostfaecher(person)).filter(p => (p.quelle === 'gmail' || p.quelle === 'imap') && bereichArt(p.bereich) === 'gesellschaft' && postfachRaum(p.bereich) === 'business');
  const fehlt = bevorzugt && opt.streng ? `${(await import('./angebot-versandweg')).keinPostfachSatz(opt.name)}${opt.sonst ?? ''}` : '';
  if (!eigene.length) return nein('nicht_gefunden', 404, fehlt ? `NICHTS VORBEREITET — ${fehlt}` : 'Es ist kein eigenes Mail-Postfach mit Business-Bereich verbunden (Inbox › Postfächer) — ohne Absender keine Mail.');
  const passend = bevorzugt ? eigene.filter(p => p.bereich === bevorzugt) : [];
  if (passend.length === 1) return mit(passend[0].id, 'gesellschaft');
  if (passend.length > 1) return nein('eingabe', 400, `NICHTS VORBEREITET — für ${kurz(opt.name, 80) || 'diese Gesellschaft'} sind mehrere eigene Postfächer angebunden: ${passend.slice(0, 6).map(pfZeile).join(' · ')}. Frag die Person, aus welchem, und ruf dann erneut mit postfach (Kennung) auf.`);
  // Kein Postfach dieser Gesellschaft: streng → Hinweis; ein anderes eigenes Postfach nur, wenn die Person es ausdrücklich nennt.
  if (fehlt) return nein('nicht_gefunden', 404, `NICHTS VORBEREITET — ${fehlt} Andere eigene Business-Postfächer: ${eigene.slice(0, 6).map(pfZeile).join(' · ')} — nur wenn die Person ausdrücklich eins davon will, erneut mit postfach (Kennung) aufrufen.`);
  if (eigene.length === 1) return mit(eigene[0].id, 'einzig');
  return nein('eingabe', 400, `NICHTS VORBEREITET — mehrere eigene Postfächer kommen als Absender infrage: ${eigene.slice(0, 6).map(pfZeile).join(' · ')}. Frag die Person, aus welchem, und ruf dann erneut mit postfach (Kennung) auf.`);
}

/**
 * Die Gesellschaft, für die mit diesem Kontakt gearbeitet wird (rein aus dem CRM): aktive Mandate, offene Deals und gestellte Angebote des
 * Kontakts. Genau EINE Business-Gesellschaft → ihre Kennung, sonst undefined (dann wählt `absenderWaehlen` wie ohne Vorgabe — nie geraten).
 */
export async function gesellschaftFuerKontakt(kontaktId: string): Promise<string | undefined> {
  const [{ ladeCrm }, { OFFENE_STUFEN }, { bereichVon }] = await Promise.all([import('@/lib/crm/speicher'), import('@/lib/crm/pipeline'), import('@/lib/einheiten')]);
  const crm = await ladeCrm();
  const alle = [
    ...crm.mandate.filter(m => m.status === 'aktiv' && m.kontaktIds.includes(kontaktId)).map(m => m.gesellschaft),
    ...crm.chancen.filter(c => OFFENE_STUFEN.includes(c.stufe) && c.kontaktIds.includes(kontaktId)).map(c => c.gesellschaft),
    ...(crm.angebote ?? []).filter(a => a.status === 'gestellt' && a.kontaktId === kontaktId).map(a => a.gesellschaft),
  ].filter((g): g is NonNullable<typeof g> => typeof g === 'string' && !!g && bereichVon(g) === 'business');
  const eindeutig = [...new Set<string>(alle)];
  return eindeutig.length === 1 ? eindeutig[0] : undefined;
}

// ── Mahn-Mail: Empfänger, Betreff und Text aus der Rechnung ─────────────────────────────────────────────────────────────────────

export interface MahnDaten { rechnung: string; stufe: 1 | 2 | 3; firmaId: string; kontakt: string; adresse?: string; betreff: string; text: string }

/**
 * Die Rechnung lesen, wie die Person sie in der Oberfläche sieht (GET /api/rechnung im Prozess, mit ihrer Sicht: ein Konto „nur Business“ sieht
 * keine Privat-Einheit, ein fremder Haushalt nichts; Lese-Protokoll wie ein Klick) — und daraus die Mahn-Mail der VERMERKTEN Stufe bauen.
 * Nur Kennung oder Nummer (keine Namenssuche — die Antwort trägt nie einen Kundennamen).
 */
export async function mahnDaten(person: string, wunsch: string): Promise<{ ok: true; m: MahnDaten } | Nein> {
  const q = kurz(wunsch, 60);
  if (!q) return nein('eingabe', 400, 'rechnung fehlt (Kennung oder Nummer aus rechnungen_lage).');
  const { GET } = await import('@/app/api/rechnung/route');
  const res = await GET(new Request('http://intern/api/rechnung?bereich=business', { headers: { 'x-make-user': person } }));
  if (res.status >= 400) return nein('rechte', 403, 'Rechnungen sind für dieses Konto nicht lesbar — nichts vorbereitet.');
  type R = import('@/lib/finanzen/finanzplan-bestand').Rechnung;
  type G = import('@/lib/crm/gesellschaften').Gesellschaft;
  const json = await res.json().catch(() => ({})) as { rechnungen?: R[]; gesellschaften?: G[] };
  const r = (json.rechnungen ?? []).find(x => x.id === q || (x.nummer ?? '').toLowerCase() === q.toLowerCase());
  if (!r) return nein('nicht_gefunden', 404, 'Diese Rechnung gibt es im Business-Bereich nicht — nenne Kennung oder Nummer (rechnungen_lage).');
  if (r.art === 'storno' || r.status !== 'gestellt') return nein('konflikt', 409, `Keine Mahn-Mail: die Rechnung ist ${r.status === 'bezahlt' ? 'schon bezahlt' : r.status === 'storniert' || r.art === 'storno' ? 'storniert' : 'noch nicht gestellt'}.`);
  const [{ mahnMail, mahnstufeVon }, { mitVorgaben }, { localDay }] = await Promise.all([import('@/lib/finanzen/rechnung/regeln'), import('@/lib/crm/gesellschaften'), import('@/lib/zeit')]);
  const stufe = mahnstufeVon(r);
  if (!stufe) return nein('konflikt', 409, 'An dieser Rechnung ist noch keine Mahnung vermerkt — erst die Mahnstufe vermerken (aktion_vorbereiten rechnung_mahnen), dann liegt die Mahn-Mail als Karte bereit.');
  // Empfänger = der Kontakt der Rechnung: die zugeordnete Person, sonst die EINE Akte, zu der die Versandadresse der Rechnung gehört.
  const versand = klein(r.empfaenger?.email);
  let kontakt = typeof r.kontaktId === 'string' && r.kontaktId ? r.kontaktId : '';
  if (!kontakt && versand) {
    const [{ karteiFuerPruefung }, { alleAdressen }] = await Promise.all([import('./crm-sicht'), import('@/lib/crm/emails')]);
    const treffer = (await karteiFuerPruefung()).filter(k => alleAdressen(k).includes(versand));
    if (treffer.length === 1) kontakt = treffer[0].id;
  }
  if (!kontakt) return nein('nicht_gefunden', 404, 'An dieser Rechnung hängt kein Kontakt der Kartei mit Mail-Adresse (nur Firma bzw. Mandat) — an der Rechnung eine Person zuordnen oder den Mahntext von Hand verschicken.');
  const g = (json.gesellschaften ?? []).find(x => x.id === r.firmaId);
  const am = (r.mahnungen ?? []).find(x => x.stufe === stufe)?.am;
  const mail = mahnMail(stufe, r, { heute: am && /^\d{4}-\d{2}-\d{2}$/.test(am) ? am : localDay(), ...(g ? { absender: mitVorgaben(g).name } : {}) });
  return { ok: true, m: { rechnung: r.id, stufe, firmaId: r.firmaId, kontakt, ...(versand ? { adresse: versand } : {}), betreff: mail.betreff, text: mail.text } };
}

// ── Beleg-Mail (19.12.): ein GESTELLTES Angebot bzw. eine gestellte Rechnung MIT PDF aus dem Postfach der Gesellschaft ──────────────────────────
// Derselbe Weg wie der Knopf „Über <Postfach> senden (mit PDF)“: `inboxSenden` mit `beleg` + `anhaenge` (lib/inbox/beleg-versand.ts prüft, dass der
// Anhang GENAU das PDF dieses Belegs ist, und vermerkt danach „versendet am … über …“). Empfänger, Betreff, Text und PDF kommen NUR vom Server.

export const BELEG_MAIL_WERKZEUG = 'beleg_mail_vorbereiten';
export type BelegMailArt = 'angebot' | 'rechnung';
export const BELEG_NUR_VOLL = 'Angebote und Rechnungen stellen und versenden nur Inhaber und volle Mitglieder — für dieses Konto bereite ich das nicht vor.';
const BELEG_ID = /^[a-z0-9][a-z0-9-]{2,79}$/;

export interface BelegDaten {
  art: BelegMailArt; id: string; nummer: string; gesellschaft: string; gesellschaftName: string; kontakt: string; adresse?: string;
  /** Kennung des PDFs in der Ablage und seine Prüfsumme (SHA-256) — die Karte hält beide fest; beim Klick müssen sie noch stimmen. */
  pdf: string; pruefsumme: string;
  betreff: string; text: string;
  /** Fester Nachsatz unter dem Text (Datenschutzhinweis nach Art. 13 beim Angebot) — an der Karte sichtbar, nicht änderbar. */
  fuss?: string;
}

/**
 * Den Beleg lesen und die Begleit-Mail aus den Vorlagen der Instanz bauen (Angebot: Begleit-Mail des Hauptprodukts bzw. Standard + Datenschutzhinweis;
 * Rechnung: `rechnungMail`) — unterschrieben mit dem Namen der Gesellschaft des Belegs. Nur Kennung oder Nummer. Ein Konto „nur Business“ stellt und
 * sendet nicht (lib/crm/nur-business.ts). Fehlersätze ohne Namen.
 */
export async function belegDaten(person: string, art: BelegMailArt, wunsch: string): Promise<{ ok: true; b: BelegDaten } | Nein> {
  const q = kurz(wunsch, 80);
  if (!q) return nein('eingabe', 400, `${art} fehlt (Kennung oder Nummer aus ${art === 'angebot' ? 'angebote_lage' : 'rechnungen_lage'}).`);
  const [{ kontoSicht }, { bereichVon }, { haushaltDesInhabers }] = await Promise.all([import('@/lib/zugang/konto-sicht-server'), import('@/lib/einheiten'), import('@/lib/zugang/haushalt-inhaber')]);
  const sicht = await kontoSicht(person).catch(() => null);
  if (!sicht || !sicht.imHaushalt || sicht.nurBusiness) return nein('rechte', 403, BELEG_NUR_VOLL);
  const name = async (g: string) => {
    const h = await haushaltDesInhabers().catch(() => null);
    const [{ gesellschaftenLaden }, { mitVorgaben }] = await Promise.all([import('@/lib/crm/angebot-server'), import('@/lib/crm/gesellschaften')]);
    const e = h ? (await gesellschaftenLaden(h).catch(() => [])).find(x => x.id === g) : undefined;
    return e ? kurz(mitVorgaben(e).name, 120) : kurz((await (await import('@/lib/postfach/register')).bereichNamen().catch(() => ({} as Record<string, string>)))[g], 120);
  };
  if (art === 'angebot') {
    const { ladeCrm } = await import('@/lib/crm/speicher');
    const crm = await ladeCrm();
    const a = (crm.angebote ?? []).find(x => x.id === q || (x.nummer ?? '').toLowerCase() === q.toLowerCase());
    if (!a) return nein('nicht_gefunden', 404, 'Dieses Angebot gibt es nicht — nenne Kennung oder Nummer (angebote_lage).');
    if (bereichVon(a.gesellschaft) !== 'business') return nein('rechte', 403, 'Dieses Angebot gehört nicht zum Business-Bereich — nichts vorbereitet.');
    if (a.status !== 'gestellt' || !a.nummer || !a.pdfDateiId || !a.pruefsumme) return nein('konflikt', 409, a.status === 'entwurf' ? 'Erst stellen — ein Entwurf hat noch kein PDF. Nichts vorbereitet bzw. gesendet.' : `Nur ein gestelltes Angebot mit festgeschriebenem PDF geht hinaus (Stand: ${kurz(a.status, 20)}). Nichts vorbereitet bzw. gesendet.`);
    if (!a.kontaktId) return nein('nicht_gefunden', 404, 'Am Angebot steht keine Person der Kartei (Personenbezug gelöst) — ohne Empfänger nichts vorbereitet.');
    const [{ karteiFuerPruefung }, { mailVorlage, produktTexteFuer }, { datenschutzAngabenAus }, { datenschutzZeilen }, { verantwortlicherLaden }, { localDay }] = await Promise.all([
      import('./crm-sicht'), import('@/lib/crm/angebote'), import('@/lib/crm/netzwerken-recht'), import('@/lib/crm/formulare'), import('@/lib/datenschutz/einrichtung-server'), import('@/lib/zeit'),
    ]);
    // Datenschutzhinweis (Art. 13) — Pflicht wie beim Versand über Brevo: ohne vollständige Angaben geht kein Angebot hinaus.
    const ds = datenschutzAngabenAus((await verantwortlicherLaden()).v);
    if (ds.fehlt) return nein('konflikt', 409, 'Datenschutzhinweis unvollständig (Einstellungen › Datenschutz) — ohne ihn geht kein Angebot hinaus. Nichts vorbereitet bzw. gesendet.');
    const k = (await karteiFuerPruefung()).find(x => x.id === a.kontaktId);
    const firma = (a.firmaId ? crm.firmen.find(f => f.id === a.firmaId)?.name : undefined) ?? a.empfaenger?.firma;
    const du = k?.anrede === 'Du';
    const gName = await name(a.gesellschaft);
    const m = mailVorlage({ anrede: du ? 'Du' : 'Sie', ...(k?.vorname ? { vorname: k.vorname } : {}), ...(k?.nachname ? { nachname: k.nachname } : {}), ...(firma ? { firma } : {}), titel: a.titel, nummer: a.nummer, gueltigBis: a.gueltigBis, ...(gName ? { absender: gName } : {}), heute: localDay() }, produktTexteFuer(a, crm.leistungen));
    return { ok: true, b: { art, id: a.id, nummer: a.nummer, gesellschaft: a.gesellschaft, gesellschaftName: gName, kontakt: a.kontaktId, pdf: a.pdfDateiId, pruefsumme: a.pruefsumme, betreff: m.betreff, text: m.text, fuss: datenschutzZeilen(ds, du) } };
  }
  // Rechnung: gelesen, wie die Person sie sieht (GET /api/rechnung im Prozess — Sicht, Lese-Protokoll wie ein Klick).
  const { GET } = await import('@/app/api/rechnung/route');
  const res = await GET(new Request('http://intern/api/rechnung?bereich=business', { headers: { 'x-make-user': person } }));
  if (res.status >= 400) return nein('rechte', 403, 'Rechnungen sind für dieses Konto nicht lesbar — nichts vorbereitet.');
  type R = import('@/lib/finanzen/finanzplan-bestand').Rechnung;
  type G = import('@/lib/crm/gesellschaften').Gesellschaft;
  const json = await res.json().catch(() => ({})) as { rechnungen?: R[]; gesellschaften?: G[] };
  const r = (json.rechnungen ?? []).find(x => x.id === q || (x.nummer ?? '').toLowerCase() === q.toLowerCase());
  if (!r) return nein('nicht_gefunden', 404, 'Diese Rechnung gibt es im Business-Bereich nicht — nenne Kennung oder Nummer (rechnungen_lage).');
  if (r.art === 'storno') return nein('konflikt', 409, 'Eine Stornorechnung verschickst du am Beleg selbst (Finanzen › Rechnungen) — nichts vorbereitet.');
  if (r.status !== 'gestellt' || !r.nummer) return nein('konflikt', 409, `Nur eine gestellte, offene Rechnung geht hinaus — diese ist ${r.status === 'bezahlt' ? 'schon bezahlt' : r.status === 'storniert' ? 'storniert' : 'noch nicht gestellt'}. Nichts vorbereitet bzw. gesendet.`);
  if (!r.pdfDateiId || !r.sha256) return nein('konflikt', 409, 'Zu dieser Rechnung gibt es kein PDF aus MAKE OS — nichts vorbereitet bzw. gesendet.');
  const versand = klein(r.empfaenger?.email);
  const kontakt = await rechnungKontakt(r.kontaktId, versand);
  if (!kontakt) return nein('nicht_gefunden', 404, 'An dieser Rechnung hängt kein Kontakt der Kartei mit Mail-Adresse (nur Firma bzw. Mandat) — an der Rechnung eine Person zuordnen oder sie am Beleg selbst verschicken.');
  const { rechnungMail } = await import('@/lib/finanzen/rechnung/regeln');
  const g = (json.gesellschaften ?? []).find(x => x.id === r.firmaId);
  const gName = g ? kurz((await import('@/lib/crm/gesellschaften')).mitVorgaben(g).name, 120) : await name(r.firmaId);
  const mail = rechnungMail(r, gName || undefined);
  return { ok: true, b: { art, id: r.id, nummer: r.nummer, gesellschaft: r.firmaId, gesellschaftName: gName, kontakt, ...(versand ? { adresse: versand } : {}), pdf: r.pdfDateiId, pruefsumme: r.sha256, betreff: mail.betreff, text: mail.text } };
}

/** Der Kontakt einer Rechnung: die zugeordnete Person, sonst die EINE Akte, zu der die Versandadresse der Rechnung gehört — sonst ''. */
async function rechnungKontakt(kontaktId: unknown, versand: string): Promise<string> {
  if (typeof kontaktId === 'string' && kontaktId) return kontaktId;
  if (!versand) return '';
  const [{ karteiFuerPruefung }, { alleAdressen }] = await Promise.all([import('./crm-sicht'), import('@/lib/crm/emails')]);
  const treffer = (await karteiFuerPruefung()).filter(k => alleAdressen(k).includes(versand));
  return treffer.length === 1 ? treffer[0].id : '';
}

// ── Die Karte ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Was die Karte zeigt: Empfänger (Name und Adresse), Absender, Betreff und der GANZE Text (rein). */
export function mailNeuNachher(e: Pick<MailEmpfaenger, 'name' | 'adresse'>, a: Pick<MailAbsender, 'name' | 'adresse'>, betreff: string, text: string): string {
  return `An: ${e.name} <${e.adresse}> · Von: ${a.name}${a.adresse ? ` <${a.adresse}>` : ''} · Betreff: ${betreff} · Text: ${text}`;
}

/** Betreff säubern und prüfen (eine Zeile, nicht leer, in der Grenze) — nie still gekürzt. Rein. */
export function betreffPruefen(roh: unknown): { ok: true; betreff: string } | Nein {
  if (typeof roh !== 'string') return nein('eingabe', 400, 'betreff fehlt.');
  const b = roh.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!b) return nein('eingabe', 400, 'betreff fehlt.');
  if (b.length > MAIL_NEU_BETREFF_MAX) return nein('grenze', 413, `Der Betreff ist länger als ${MAIL_NEU_BETREFF_MAX} Zeichen.`);
  return { ok: true, betreff: b };
}

/** Text prüfen (nicht leer, in der Grenze) — nie still gekürzt. Rein. */
export function textPruefen(roh: unknown): { ok: true; text: string } | Nein {
  if (typeof roh !== 'string' || !roh.trim()) return nein('eingabe', 400, 'text fehlt — der Mailtext, so wie er hinausgehen soll.');
  const t = roh.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim();
  if (t.length > MAIL_NEU_TEXT_MAX) return nein('grenze', 413, `Der Text ist länger als ${MAIL_NEU_TEXT_MAX} Zeichen — so lange Mails bitte in der Inbox schreiben.`);
  return { ok: true, text: t };
}

/** Die gespeicherte Eingabe einer Karte (sie kommt aus dem Bestand, nicht vom Modell). Rein. */
export function mailNeuEingabe(v: { eingabe?: Record<string, unknown> | null }): { kontakt: string; an: string; postfach: string; betreff: string; text: string; mahnung?: { rechnung: string; stufe: number }; beleg?: { art: BelegMailArt; id: string; pdf: string; pruefsumme: string; nummer: string; fuss: string } } | null {
  const e = v.eingabe ?? {};
  const an = Array.isArray(e._an) && e._an.length === 1 && typeof e._an[0] === 'string' ? e._an[0] : '';
  if (typeof e._kontakt !== 'string' || !istKontaktKennung(e._kontakt) || !an || typeof e._postfach !== 'string' || !POSTFACH_ID.test(e._postfach)) return null;
  if (typeof e.betreff !== 'string' || typeof e.text !== 'string') return null;
  const mahnung = e._art === 'mahnung' && typeof e._rechnung === 'string' && e._rechnung && typeof e._stufe === 'number' ? { rechnung: e._rechnung, stufe: e._stufe } : undefined;
  if (e._art === 'mahnung' && !mahnung) return null;
  // Beleg-Mail (19.12.): Art, Kennung, PDF und Prüfsumme des Belegs — unvollständig → die Karte sendet nichts.
  const beleg = e._art === 'beleg' && (e._belegArt === 'angebot' || e._belegArt === 'rechnung') && typeof e._belegId === 'string' && BELEG_ID.test(e._belegId) && typeof e._pdf === 'string' && !!e._pdf && typeof e._pruefsumme === 'string' && !!e._pruefsumme
    ? { art: e._belegArt as BelegMailArt, id: e._belegId, pdf: e._pdf, pruefsumme: e._pruefsumme, nummer: typeof e._nummer === 'string' ? e._nummer : '', fuss: typeof e._fuss === 'string' ? e._fuss : '' } : undefined;
  if (e._art === 'beleg' && !beleg) return null;
  return { kontakt: e._kontakt, an, postfach: e._postfach, betreff: e.betreff, text: e.text, ...(mahnung ? { mahnung } : {}), ...(beleg ? { beleg } : {}) };
}

interface KarteDaten { e: MailEmpfaenger; a: MailAbsender; betreff: string; text: string; fremd: boolean; mahnung?: { rechnung: string; stufe: number }; beleg?: Pick<BelegDaten, 'art' | 'id' | 'pdf' | 'pruefsumme' | 'nummer' | 'fuss'>; anlass?: string }

const BELEG_WORT: Record<BelegMailArt, string> = { angebot: 'Angebot', rechnung: 'Rechnung' };
/** Der Text, wie er hinausgeht: der (änderbare) Begleittext, darunter der feste Nachsatz. Rein. */
export const mitFuss = (text: string, fuss?: string): string => (fuss ? `${text}\n\n--\n${fuss}` : text);

async function karteLegen(person: string, d: KarteDaten): Promise<{ id: string }> {
  const { lege } = await import('@/lib/manni/stapel');
  const titel = d.beleg ? `${BELEG_WORT[d.beleg.art]} mit PDF senden` : d.mahnung ? 'Mahn-Mail senden' : 'Neue Mail senden';
  const nachher = d.beleg
    ? `${mailNeuNachher(d.e, d.a, d.betreff, d.text)} · Anhang: ${BELEG_WORT[d.beleg.art]} ${d.beleg.nummer} (PDF)${d.beleg.fuss ? ` · Fester Nachsatz: ${d.beleg.fuss}` : ''}`
    : mailNeuNachher(d.e, d.a, d.betreff, d.text);
  return lege({
    werkzeug: MAIL_NEU_WERKZEUG, gruppe: MAIL_NEU_GRUPPE, titel: d.fremd ? `Prüfen · ${titel}` : titel, nachher,
    // `betreff` und `text` sind die änderbaren Felder („Ändern & freigeben“); alles mit „_“ bleibt, wie vorbereitet.
    eingabe: {
      betreff: d.betreff, text: d.text, _kontakt: d.e.kontakt, _an: [d.e.adresse], _postfach: d.a.id, _art: d.beleg ? 'beleg' : d.mahnung ? 'mahnung' : 'neu',
      ...(d.mahnung ? { _rechnung: d.mahnung.rechnung, _stufe: d.mahnung.stufe } : {}),
      ...(d.beleg ? { _belegArt: d.beleg.art, _belegId: d.beleg.id, _pdf: d.beleg.pdf, _pruefsumme: d.beleg.pruefsumme, _nummer: d.beleg.nummer, ...(d.beleg.fuss ? { _fuss: d.beleg.fuss } : {}) } : {}),
    },
    person, quelle: 'gespraech', bezug: { art: 'mail', id: `${MAIL_NEU_BEZUG}${d.e.kontakt}` },
    ...(d.anlass ? { anlass: d.anlass } : {}),
    // Außenwirkung: nur der Klick aus der eigenen Sitzung gibt frei (lib/manni/freigabe-schutz.ts) — nach fremdem Text sagt es auch die Karte.
    rechte: 'aussen', ...(d.fremd ? { fremdGelesen: true as const } : {}),
  }, { gespraech: 'business' });
}

/**
 * Die Mahn-Mail zu einer Rechnung als Karte vorbereiten — für das Werkzeug (`rechnung`) und für die Stapel-Art „manni“ nach dem Ja auf
 * „Mahnung vermerken“. Empfänger, Betreff und Text kommen NUR aus dem Bestand. Fehlersätze ohne Namen.
 */
export async function mahnMailVorbereiten(person: string, rechnung: string, opt: { fremd?: boolean; postfach?: string } = {}): Promise<{ ok: true; karte: string; kontakt: string; adresse: string; postfach: string; stufe: number } | Nein> {
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!person || !(await personImHaushaltDesInhabers(person))) return nein('rechte', 403, 'Nur im Haushalt des Inhabers.');
  const m = await mahnDaten(person, rechnung);
  if (!m.ok) return m;
  const e = await empfaengerPruefen(m.m.kontakt, { mahnung: true, ...(m.m.adresse ? { adresse: m.m.adresse } : {}) });
  if (!e.ok) return e;
  const a = await absenderWaehlen(person, opt.postfach, m.m.firmaId);
  if (!a.ok) return a;
  const v = await karteLegen(person, { e: e.e, a: a.a, betreff: m.m.betreff, text: m.m.text, fremd: opt.fremd === true, mahnung: { rechnung: m.m.rechnung, stufe: m.m.stufe }, anlass: `Mahnstufe ${m.m.stufe} ist an der Rechnung vermerkt.` });
  return { ok: true, karte: v.id, kontakt: e.e.kontakt, adresse: e.e.adresse, postfach: a.a.id, stufe: m.m.stufe };
}

const ABSENDER_SATZ: Record<AbsenderWie, string> = { genannt: 'von der Person genannt', gesellschaft: 'Postfach der Gesellschaft', einzig: 'das einzige eigene Business-Postfach' };

/**
 * Ein gestelltes Angebot bzw. eine gestellte Rechnung MIT PDF als Karte vorbereiten — für das Werkzeug `beleg_mail_vorbereiten` und für andere
 * Aufrufer (Folgekarte nach dem Stellen; Versandweg: lib/manni/angebot-versandweg.ts). Absender = das eigene Postfach der Gesellschaft des Belegs
 * (streng — nie still ein anderes), Empfänger = der Kontakt des Belegs, Text = die Vorlage. Sendet nichts.
 */
export async function belegMailVorbereiten(person: string, beleg: { art: BelegMailArt; id: string }, opt: { fremd?: boolean; postfach?: string } = {}): Promise<{ ok: true; karte: string; kontakt: string; adresse: string; postfach: string; postfachName: string; wie: AbsenderWie; nummer: string; id: string } | Nein> {
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!person || !(await personImHaushaltDesInhabers(person))) return nein('rechte', 403, 'Nur im Haushalt des Inhabers.');
  const d = await belegDaten(person, beleg.art, beleg.id);
  if (!d.ok) return d;
  const b = d.b;
  // Eine Rechnung ist keine Werbung (wie die Mahnung): die Werbesperre hält sie nicht auf, Art. 18 schon. Ein Angebot: Werbesperre/rote Ampel → nie.
  const e = await empfaengerPruefen(b.kontakt, { ...(b.art === 'rechnung' ? { mahnung: true } : {}), ...(b.adresse ? { adresse: b.adresse } : {}) });
  if (!e.ok) return e;
  const a = await absenderWaehlen(person, opt.postfach, b.gesellschaft, {
    streng: true, ...(b.gesellschaftName ? { name: b.gesellschaftName } : {}),
    sonst: b.art === 'angebot' ? ' Bis dahin geht das Angebot über Brevo: aktion_vorbereiten mit angebot_senden (fester Brevo-Absender) — biete der Person das an.' : '',
  });
  if (!a.ok) return a;
  const v = await karteLegen(person, { e: e.e, a: a.a, betreff: b.betreff, text: b.text, fremd: opt.fremd === true, beleg: b, anlass: `Absender: ${ABSENDER_SATZ[a.wie]}${b.gesellschaftName ? ` (${b.gesellschaftName})` : ''}.` });
  return { ok: true, karte: v.id, kontakt: e.e.kontakt, adresse: e.e.adresse, postfach: a.a.id, postfachName: a.a.name, wie: a.wie, nummer: b.nummer, id: b.id };
}

// ── Das Werkzeug ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const WIE = 'gesendet wird NUR auf den Klick der Person an der Karte (nicht per Wort, nicht über Telegram/WhatsApp), über ihr eigenes Postfach. Betreff und Text kann sie an der Karte ändern. Sag knapp, was du vorbereitet hast — behaupte NICHT, die Mail sei gesendet.';

async function vorbereiten(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Nur im Haushalt des Inhabers.');
  // Nur Business — in der Sicht Privat nichts, und die Antwort nennt nichts aus dem Business.
  if (kontext?.sicht === 'privat') return fehlschlag('rechte', MAIL_NEU_NUR_BUSINESS);
  // Nie eine freie Adresse: weder als eigenes Feld (das Schema kennt keins) noch im Feld `kontakt`.
  for (const f of ['an', 'cc', 'bcc', 'email', 'adresse', 'empfaenger']) if (input[f] !== undefined) return fehlschlag('eingabe', MAIL_NEU_NUR_KONTAKT);
  const postfach = typeof input.postfach === 'string' && input.postfach.trim() ? input.postfach.trim() : undefined;
  const { adresseMaskiert } = await import('@/lib/zugang/konten');
  const fremd = kontext?.zoe?.fremdGelesen === true;

  // Mahn-Mail: alles aus der Rechnung — das Modell liefert weder Empfänger noch Text.
  if (typeof input.rechnung === 'string' && input.rechnung.trim()) {
    if (input.kontakt !== undefined || input.betreff !== undefined || input.text !== undefined) return fehlschlag('eingabe', 'Mit rechnung kommen Empfänger, Betreff und Text aus der Rechnung — kontakt, betreff und text weglassen.');
    const r = await mahnMailVorbereiten(person, input.rechnung, { fremd, ...(postfach ? { postfach } : {}) });
    if (!r.ok) return fehlschlag(r.klasse, r.fehler);
    return brauchtFreigabe(`VORBEREITET, NICHT GESENDET — Mahn-Mail (Stufe ${r.stufe}) an Kontakt ${r.kontakt} (${adresseMaskiert(r.adresse)}), aus dem Postfach ${r.postfach}; Text = der Mahntext der Rechnung. Karte ${r.karte} wartet im Freigabe-Stapel; ${WIE}`, r.karte);
  }

  const kontakt = typeof input.kontakt === 'string' ? input.kontakt.trim() : '';
  if (!kontakt) return fehlschlag('eingabe', 'kontakt fehlt — die Kennung des Kontakts aus der Kartei (crm_suche).');
  // Die EINE Form-Prüfung für Kontakt-Kennungen (lib/kennung.ts) — eine Adresse, ein Name oder „Name <adresse>“ ist keine.
  if (!istKontaktKennung(kontakt)) return fehlschlag('eingabe', MAIL_NEU_NUR_KONTAKT);
  const b = betreffPruefen(input.betreff);
  if (!b.ok) return fehlschlag(b.klasse, b.fehler);
  const t = textPruefen(input.text);
  if (!t.ok) return fehlschlag(t.klasse, t.fehler);
  const e = await empfaengerPruefen(kontakt);
  if (!e.ok) return fehlschlag(e.klasse, e.fehler);
  // Absender nach Gesellschaft (19.12.): arbeitet genau EINE Gesellschaft mit diesem Kontakt (aktives Mandat, offener Deal, gestelltes Angebot),
  // geht die Mail aus DEREN Postfach — hat sie keins, nie still aus einem anderen (Rückfrage mit den eigenen Postfächern).
  const gesellschaft = postfach ? undefined : await gesellschaftFuerKontakt(e.e.kontakt).catch(() => undefined);
  const gName = gesellschaft ? await (await import('./angebot-versandweg')).gesellschaftName(gesellschaft) : '';
  const a = await absenderWaehlen(person, postfach, gesellschaft, gesellschaft ? { streng: true, ...(gName ? { name: gName } : {}) } : {});
  if (!a.ok) return fehlschlag(a.klasse, a.fehler);
  const v = await karteLegen(person, { e: e.e, a: a.a, betreff: b.betreff, text: t.text, fremd, ...(a.wie === 'gesellschaft' ? { anlass: `Absender: ${ABSENDER_SATZ[a.wie]}${gName ? ` (${gName})` : ''}.` } : {}) });
  return brauchtFreigabe(`VORBEREITET, NICHT GESENDET — neue Mail an Kontakt ${e.e.kontakt} (${adresseMaskiert(e.e.adresse)}), aus dem Postfach ${a.a.id}${a.wie === 'gesellschaft' ? ' (Postfach der Gesellschaft dieses Kontakts — nenne es der Person)' : ''}. Karte ${v.id} wartet im Freigabe-Stapel; ${WIE}`, v.id);
}

async function belegVorbereiten(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Nur im Haushalt des Inhabers.');
  if (kontext?.sicht === 'privat') return fehlschlag('rechte', MAIL_NEU_NUR_BUSINESS);
  // Nie ein freier Empfänger, nie ein eigener Text oder Anhang vom Modell: alles kommt aus dem Beleg.
  for (const f of ['an', 'cc', 'bcc', 'email', 'adresse', 'empfaenger', 'kontakt', 'betreff', 'text', 'anhang', 'anhaenge', 'datei', 'pdf']) if (input[f] !== undefined) return fehlschlag('eingabe', 'Empfänger, Betreff, Text und PDF kommen aus dem Angebot bzw. der Rechnung — nur angebot ODER rechnung (Kennung/Nummer) und bei Bedarf postfach angeben. Den Text ändert die Person an der Karte.');
  const angebot = typeof input.angebot === 'string' ? input.angebot.trim() : '';
  const rechnung = typeof input.rechnung === 'string' ? input.rechnung.trim() : '';
  if (!!angebot === !!rechnung) return fehlschlag('eingabe', 'Genau eins angeben: angebot ODER rechnung (Kennung oder Nummer).');
  const postfach = typeof input.postfach === 'string' && input.postfach.trim() ? input.postfach.trim() : undefined;
  const art: BelegMailArt = angebot ? 'angebot' : 'rechnung';
  const r = await belegMailVorbereiten(person, { art, id: angebot || rechnung }, { fremd: kontext?.zoe?.fremdGelesen === true, ...(postfach ? { postfach } : {}) });
  if (!r.ok) return fehlschlag(r.klasse, r.fehler);
  const { adresseMaskiert } = await import('@/lib/zugang/konten');
  return brauchtFreigabe(`VORBEREITET, NICHT GESENDET — ${BELEG_WORT[art]} ${r.id} mit PDF an Kontakt ${r.kontakt} (${adresseMaskiert(r.adresse)}), aus dem Postfach ${r.postfach} („${r.postfachName}“ — ${ABSENDER_SATZ[r.wie]}; nenne es der Person). Text = die Vorlage. Karte ${r.karte} wartet im Freigabe-Stapel; ${WIE}`, r.karte);
}

/**
 * `postfaecher_lage`: die EIGENEN Postfächer der Person mit Bereich — nie Passwort, Anmeldename oder Server, nie ein Postfach einer anderen Person
 * (gelesen wird nur das eigene Register), Adresse nur die eigene. Sicht Business zeigt nur Business-Postfächer, Sicht Privat nur die privaten.
 */
async function postfaecherLage(_input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Nur im Haushalt des Inhabers.');
  const [{ ladePostfaecher, bereichNamen }, { postfachRaum, bereichArt }, { ladeImapStand }, { kontoSicht }, { erfolg }] = await Promise.all([
    import('@/lib/postfach/register'), import('@/lib/postfach/bereich'), import('@/lib/postfach/spiegel'), import('@/lib/zugang/konto-sicht-server'), import('@/lib/werkzeuge/vertrag'),
  ]);
  // Ein Konto „nur Business“ bekommt nie die Sicht Privat — auch nicht, wenn der Aufruf sie nennt.
  const nurBusiness = await kontoSicht(person).then(k => !k || k.nurBusiness, () => true);
  const sicht: 'privat' | 'business' = kontext?.sicht === 'privat' && !nurBusiness ? 'privat' : 'business';
  const [alle, namen, stand] = await Promise.all([ladePostfaecher(person), bereichNamen().catch(() => ({} as Record<string, string>)), ladeImapStand(person).catch(() => null)]);
  const liste = alle.filter(p => postfachRaum(p.bereich) === sicht);
  if (!liste.length) return erfolg(`Postfächer (${sicht === 'business' ? 'Business' : 'Privat'}): keins angebunden — anbinden unter Inbox › Postfächer („Postfach hinzufügen“: Anbieter, Adresse, App-Passwort, Bereich = die Gesellschaft).`);
  const zeilen = liste.map(p => {
    const art = bereichArt(p.bereich);
    const bereich = !p.bereich ? 'ohne Bereich (zählt als Privat — unter Inbox › Postfächer zuordnen)' : p.bereich === 'privat' ? 'Privat' : `${art === 'kunde' ? 'Kunde' : 'Gesellschaft'} ${p.bereich} („${kurz(namen[p.bereich] ?? p.bereich, 60)}“)`;
    const sendet = (p.quelle === 'gmail' || p.quelle === 'imap') && art === 'gesellschaft' && postfachRaum(p.bereich) === 'business';
    const zustand = stand?.postfaecher?.[p.id]?.fehlerAnmeldung ? ' · braucht eine neue Anmeldung („Verbindung erneuern“)' : '';
    return `- ${p.id} · „${kurz(p.anzeigename, 60)}“ · ${p.quelle === 'gmail' ? 'Gmail' : p.quelle === 'imap' ? 'IMAP/SMTP' : 'WhatsApp'}${p.adresse ? ` · ${klein(p.adresse)}` : ''} · Bereich: ${bereich}${p.geteilt ? ' · mit dem Team geteilt' : ''}${sendet ? ' · Absender für Mails und Belege dieser Gesellschaft' : ''}${zustand}`;
  });
  return erfolg(`Eigene Postfächer (${sicht === 'business' ? 'Business' : 'Privat'}, ${liste.length}):\n${zeilen.join('\n')}\nMails und Angebote einer Gesellschaft gehen aus dem Postfach mit ihrem Bereich. Ein weiteres Postfach bindet die Person selbst an: Inbox › Postfächer.`);
}

// ── Die Freigabe: nur der Klick aus der eigenen Sitzung sendet ──────────────────────────────────────────────────────────────────

type ArtNein = { ok: false; status: Status; fehler: string };
const artNein = (status: Status, fehler: string): ArtNein => ({ ok: false, status, fehler });

export const MAIL_NEU_STAPEL_ART: StapelArtFreigabe = {
  freigeben: async (vIn, person, opt) => {
    const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
    if (!person || !(await personImHaushaltDesInhabers(person))) return artNein(403, 'Nur im Haushalt des Inhabers.');
    // Nie über den Dienstweg oder einen Kanal — auch wenn ein Aufrufer die Prüfung der Route ausließe.
    if (opt?.sitzung !== true) return artNein(403, NUR_SITZUNG);
    const { beanspruche, entscheide, loslassen } = await import('@/lib/manni/stapel');
    const anspruch = await beanspruche(vIn.id, person, v => {
      if (v.bezug?.art !== 'mail' || v.werkzeug !== MAIL_NEU_WERKZEUG) return { status: 404, fehler: 'Karte nicht gefunden.' };
      // Die Post einer Person: nur sie selbst — nie eine andere Person des Haushalts, nie ein personloser Vorschlag.
      if (v.person !== person) return { status: 403, fehler: 'Nur die Person, für die Manni die Mail vorbereitet hat, sendet sie.' };
      return null;
    });
    if (!anspruch.ok) return artNein(anspruch.status, anspruch.fehler);
    const v = anspruch.v;
    const los = async (r: ArtNein): Promise<ArtNein> => { await loslassen(v.id); return r; };
    const m = mailNeuEingabe(v);
    if (!m) return los(artNein(400, 'Die Karte ist unvollständig — nichts gesendet. Bitte ablehnen und neu vorbereiten.'));
    // „Ändern & freigeben“: nur Betreff und Text — Empfänger, Postfach und Rechnung bleiben, wie die Karte sie zeigt.
    const neuB = opt.eingabe && typeof opt.eingabe.betreff === 'string' ? opt.eingabe.betreff : undefined;
    const neuT = opt.eingabe && typeof opt.eingabe.text === 'string' ? opt.eingabe.text : undefined;
    const b = betreffPruefen(neuB ?? m.betreff);
    if (!b.ok) return los(artNein(b.status, `${b.fehler} Nichts gesendet.`));
    const t = textPruefen(neuT ?? m.text);
    if (!t.ok) return los(artNein(t.status, `${t.fehler} Nichts gesendet.`));
    let gesendet = 1;
    try {
      // Der Stand JETZT gegen den der Karte: Kontakt, Adresse, Sperren, Postfach — und bei der Mahn-Mail die Rechnung.
      const e = await empfaengerPruefen(m.kontakt, { adresse: m.an, fest: true, ...(m.mahnung || m.beleg?.art === 'rechnung' ? { mahnung: true } : {}) });
      if (!e.ok) return await los(artNein(e.status, `${e.fehler}${/gesendet/.test(e.fehler) ? '' : ' Nichts gesendet.'}`));
      const a = await absenderPruefen(person, m.postfach);
      if (!a.ok) return await los(artNein(a.status === 400 ? 409 : a.status, `${a.fehler} Nichts gesendet — bitte ablehnen und neu vorbereiten.`));
      if (m.mahnung) {
        const r = await mahnDaten(person, m.mahnung.rechnung);
        if (!r.ok) return await los(artNein(r.status === 400 ? 409 : r.status, `${r.fehler} Nichts gesendet.`));
        if (r.m.stufe !== m.mahnung.stufe) return await los(artNein(409, 'An der Rechnung ist inzwischen eine andere Mahnstufe vermerkt — nichts gesendet. Bitte ablehnen und neu vorbereiten.'));
      }
      if (m.beleg) {
        // Beleg-Mail: der Beleg JETZT gegen den der Karte — noch gestellt, dieselbe Person, GENAU dasselbe PDF (Kennung + Prüfsumme). Ein Konto
        // „nur Business“ sendet nie (belegDaten); die Sende-Stelle prüft den Anhang danach selbst noch einmal (lib/inbox/beleg-versand.ts).
        const d = await belegDaten(person, m.beleg.art, m.beleg.id);
        if (!d.ok) return await los(artNein(d.status === 400 ? 409 : d.status, `${d.fehler}${/gesendet/.test(d.fehler) ? '' : ' Nichts gesendet.'}`));
        if (d.b.pdf !== m.beleg.pdf || d.b.pruefsumme !== m.beleg.pruefsumme || d.b.kontakt !== m.kontakt) return await los(artNein(409, `${BELEG_WORT[m.beleg.art] === 'Angebot' ? 'Das Angebot' : 'Die Rechnung'} hat sich seit dem Vorbereiten geändert (anderes PDF bzw. andere Person) — nichts gesendet. Bitte ablehnen und neu vorbereiten.`));
      }
      // Die EINE Sende-Stelle der Inbox (neue Mail aus dem eigenen Postfach: § 7 UWG, Art. 18, Protokoll ohne Text) — einmalig je Karte.
      const [{ inboxSenden }, { einmalig }] = await Promise.all([import('@/lib/inbox/senden-server'), import('@/lib/store/anfragen')]);
      const r = await einmalig<Record<string, unknown>>('inbox-senden', v.id, () => inboxSenden(person, {
        neu: { postfach: a.a.id, betreff: b.betreff }, an: [{ email: e.e.adresse, name: e.e.name }], text: mitFuss(t.text, m.beleg?.fuss),
        // Derselbe Weg wie der Knopf „Über <Postfach> senden (mit PDF)“: GENAU das PDF des Belegs als Anhang, der Beleg dazu (Prüfung + Vermerk dort).
        ...(m.beleg ? { anhaenge: [{ datei: m.beleg.pdf }], beleg: { art: m.beleg.art, id: m.beleg.id } } : {}),
      }, { art: 'person', person }), undefined, { wer: person });
      const body = (r.body ?? {}) as Record<string, unknown>;
      if (r.status >= 400 || body.ok === false) {
        const s = r.status;
        const grund = body.code === 'uwg' ? 'Der Text klingt werblich, und für diese Person fehlt die Grundlage für Werbung (§ 7 UWG) — bitte in der Inbox selbst entscheiden und senden.' : String(body.fehler ?? body.error ?? 'Nicht gesendet.');
        return await los(artNein(s === 400 || s === 403 || s === 404 || s === 413 ? s : 409, `${grund} Die Karte bleibt offen.`));
      }
      gesendet = Array.isArray(body.an) ? body.an.length : 1;
    } catch (err) {
      await loslassen(v.id);
      // Fehler der Mail-Leitung (Google, SMTP) → ein Satz, die Karte bleibt offen; nie der Mailtext im Fehler.
      return artNein(409, `Nicht gesendet (${err instanceof Error ? err.message.slice(0, 120) : 'Fehler'}). Die Karte bleibt offen.`);
    }
    // Aktivität am Kontakt über die offizielle Route (wie ein Klick „E-Mail festhalten“; idempotent über die Kennung der Karte). Die Mail ist
    // schon draußen: scheitert der Vermerk, steht das im Ergebnis — die Karte wird trotzdem entschieden (nie ein zweiter Versand).
    let vermerk = ' Aktivität am Kontakt vermerkt.';
    // Angebot: „versendet am … über …“ und die Mail-Aktivität am Kontakt schreibt die Sende-Stelle selbst (`belegVermerken`) — keine zweite Zeile.
    if (m.beleg?.art === 'angebot') vermerk = ' Am Angebot und am Kontakt vermerkt.';
    else try {
      const { innen } = await import('@/lib/manni/innen');
      const akt = await innen('/api/crm/aktivitaet', 'POST', { id: m.kontakt, art: 'mail', text: `${m.beleg ? `Rechnung ${m.beleg.nummer} per E-Mail gesendet` : m.mahnung ? `Mahnung (Stufe ${m.mahnung.stufe}) per E-Mail gesendet` : 'E-Mail gesendet'} · Betreff: ${b.betreff}`, vorschlagId: v.id }, person);
      if (akt.status >= 400 || akt.json.ok === false) vermerk = ' Die Aktivität am Kontakt ließ sich nicht vermerken — bitte von Hand festhalten.';
    } catch { vermerk = ' Die Aktivität am Kontakt ließ sich nicht vermerken — bitte von Hand festhalten.'; }
    const geaendert = (neuB !== undefined && b.betreff !== m.betreff) || (neuT !== undefined && t.text !== m.text);
    const ergebnis = `${m.beleg ? `${BELEG_WORT[m.beleg.art]} ${m.beleg.nummer} mit PDF` : m.mahnung ? 'Mahn-Mail' : 'Mail'} gesendet (${gesendet} Empfänger).${vermerk}`;
    await entscheide(v.id, 'freigegeben', { ergebnis, von: person, ausArbeit: true, ...(geaendert ? { eingabe: { ...v.eingabe, betreff: b.betreff, text: t.text } } : {}) });
    // Protokoll: nur Kennung der Karte und Feldnamen — nie Adresse, Betreff oder Text.
    const { notiere } = await import('@/lib/manni/protokoll');
    await notiere({ werkzeug: MAIL_NEU_WERKZEUG, gruppe: MAIL_NEU_GRUPPE, risiko: 'freigabe', eingabe: { vorschlagId: v.id }, felder: ['betreff', 'text', ...(geaendert ? ['geaendert'] : [])], ergebnis, ok: true, quelle: 'stapel', person, ruecknahme: null });
    return { ok: true, text: ergebnis };
  },
};

/**
 * Die Stapel-Art „mail“ (lib/manni/stapel-arten.ts): verteilt nach dem Werkzeug der Karte — Antwort im Gespräch (lib/manni/mail-entwurf.ts)
 * bzw. neue Mail an einen Kontakt (hier). Beide senden nur aus der eigenen Sitzung, über `inboxSenden`.
 */
export const MAIL_ARTEN: StapelArtFreigabe = {
  freigeben: async (v, person, opt) => {
    // 19.12. (Runde 2, Paket K): Mail aus einer Brevo-Vorlage bzw. WhatsApp an einen Kontakt — dieselbe Art, eigener Sendeweg (lib/manni/kanaele-werkzeuge.ts).
    if (v.werkzeug === 'kanal_nachricht_vorbereiten') return (await import('./kanaele-werkzeuge')).KANAL_NACHRICHT_STAPEL_ART.freigeben(v, person, opt);
    return (v.werkzeug === MAIL_NEU_WERKZEUG ? MAIL_NEU_STAPEL_ART : (await import('./mail-entwurf')).MAIL_STAPEL_ART).freigeben(v, person, opt);
  },
};

export const POSTFAECHER_LAGE = 'postfaecher_lage';
/** Gruppe „inbox“ (wie inbox_lage): beide Modi, KI-Kategorie „postfach“ — die Sicht filtert im Werkzeug selbst. */
export const POSTFAECHER_GRUPPE = 'inbox';

export const MAIL_NEU_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof vorbereiten }> = {
  [MAIL_NEU_WERKZEUG]: { gruppe: MAIL_NEU_GRUPPE, lauf: vorbereiten },
  [BELEG_MAIL_WERKZEUG]: { gruppe: MAIL_NEU_GRUPPE, lauf: belegVorbereiten },
  [POSTFAECHER_LAGE]: { gruppe: POSTFAECHER_GRUPPE, lauf: postfaecherLage },
};

export const MAIL_NEU_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  // Frei, weil es NUR eine Karte in den Stapel legt (wie mail_antwort_vorbereiten, crm_vorschlag) — gesendet wird erst auf den Klick an der Karte.
  [MAIL_NEU_WERKZEUG]: { gruppe: MAIL_NEU_GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Neue Mail vorbereiten', nachher: 'Mail als Karte zum Freigeben — gesendet wird erst per Klick' }) },
  // 19.12.: Angebot/Rechnung mit PDF aus dem Postfach der Gesellschaft — legt ebenfalls NUR die Karte.
  [BELEG_MAIL_WERKZEUG]: { gruppe: MAIL_NEU_GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Beleg-Mail vorbereiten', nachher: 'Angebot bzw. Rechnung mit PDF als Karte zum Freigeben — gesendet wird erst per Klick' }) },
  [POSTFAECHER_LAGE]: { gruppe: POSTFAECHER_GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Eigene Postfächer ansehen', nachher: 'Postfächer und ihr Bereich' }) },
};

export const MAIL_NEU_WERKZEUG_DEFS = [
  {
    name: MAIL_NEU_WERKZEUG,
    description: 'Bereitet eine NEUE Mail an EINEN Kontakt der Kartei vor (Follow-up, Nachfassen nach einem Angebot, Rückmeldung, Mahn-Mail) und legt sie als Karte in den Freigabe-Stapel. Es sendet NICHTS — gesendet wird erst, wenn die Person die Karte selbst anklickt (Betreff und Text kann sie dort ändern), aus ihrem eigenen Business-Postfach. Empfänger ist immer die Kennung eines Kontakts (aus crm_suche bzw. kontakt_akte) — nie eine Mail-Adresse; die Adresse liest das System aus der Akte. Schreib betreff und text fertig, in den Worten und der Anrede der Person, ohne Platzhalter. Personen mit Werbesperre, eingeschränkter Verarbeitung oder roter Mail-Ampel werden abgelehnt. Mahn-Mail: statt kontakt/betreff/text nur rechnung (Kennung oder Nummer einer Rechnung, an der die Mahnstufe schon vermerkt ist) — Empfänger und Mahntext kommen dann aus der Rechnung. Der Absender wird nach der Gesellschaft gewählt, die mit dem Kontakt arbeitet (aktives Mandat, offener Deal, gestelltes Angebot): hat sie genau ein eigenes Postfach, geht die Mail daraus — nenne es der Person. Kommen mehrere infrage oder hat die Gesellschaft keins, bekommst du die Kennungen bzw. den Hinweis zurück: frag nach und ruf erneut mit postfach auf. Ein Angebot oder eine Rechnung MIT PDF verschickst du mit beleg_mail_vorbereiten. Für eine Antwort in einem bestehenden Mail-Gespräch nimm mail_antwort_vorbereiten. Nur Business.',
    input_schema: {
      type: 'object',
      properties: {
        kontakt: { type: 'string', maxLength: 80, description: 'Kennung des Kontakts aus der Kartei (c-…) — nie eine Mail-Adresse, nie ein Name' },
        betreff: { type: 'string', maxLength: MAIL_NEU_BETREFF_MAX, description: 'Betreff der Mail (eine Zeile)' },
        text: { type: 'string', maxLength: MAIL_NEU_TEXT_MAX, description: 'Der ganze Mailtext mit Anrede und Gruß, so wie er hinausgehen soll' },
        rechnung: { type: 'string', maxLength: 60, description: 'Nur für die Mahn-Mail: Kennung oder Nummer der gemahnten Rechnung (dann kontakt, betreff, text weglassen)' },
        postfach: { type: 'string', maxLength: 40, description: 'Kennung des eigenen Absender-Postfachs — nur nötig, wenn mehrere infrage kommen' },
      },
      required: [],
    },
  },
  {
    name: BELEG_MAIL_WERKZEUG,
    description: 'Bereitet den Versand eines GESTELLTEN Angebots (oder einer gestellten Rechnung) MIT PDF per Mail vor und legt ihn als Karte in den Freigabe-Stapel — über das eigene Postfach der Person, das zur Gesellschaft des Belegs gehört (z. B. das Postfach einer zweiten Firma mit eigener Domain). Es sendet NICHTS: gesendet wird erst, wenn die Person die Karte selbst anklickt. Empfänger (die Person am Beleg), Betreff, Begleittext (Vorlage) und das PDF kommen aus dem Beleg — gib nur angebot ODER rechnung an (Kennung oder Nummer aus angebote_lage bzw. rechnungen_lage); den Text ändert die Person an der Karte. Der Absender wird von selbst gewählt: genau ein Postfach der Gesellschaft → dieses (nenne es der Person); mehrere → du bekommst die Kennungen zurück, frag nach und ruf erneut mit postfach auf; keins → du bekommst den Hinweis „kein Postfach angebunden — Inbox › Postfächer“ und bietest beim Angebot den Brevo-Weg an (aktion_vorbereiten angebot_senden). Entwürfe, Angebote mit Werbesperre/eingeschränkter Verarbeitung der Person und Konten „nur Business“ werden abgelehnt. Nur Business.',
    input_schema: {
      type: 'object',
      properties: {
        angebot: { type: 'string', maxLength: 80, description: 'Kennung oder Nummer des gestellten Angebots (dann rechnung weglassen)' },
        rechnung: { type: 'string', maxLength: 80, description: 'Kennung oder Nummer der gestellten Rechnung (dann angebot weglassen)' },
        postfach: { type: 'string', maxLength: 40, description: 'Kennung des eigenen Absender-Postfachs (pf-… bzw. gmail aus postfaecher_lage) — nur nötig, wenn mehrere infrage kommen oder die Person ausdrücklich ein anderes will' },
      },
      required: [],
    },
  },
  {
    name: POSTFAECHER_LAGE,
    description: 'Zeigt die EIGENEN Postfächer der Person (Gmail, IMAP/SMTP, WhatsApp): Kennung, Name, eigene Adresse, Bereich (Privat, Gesellschaft, Kunde) und welches als Absender für Mails und Angebote einer Gesellschaft dient. Für „Welche Postfächer habe ich?“, „Aus welchem Postfach geht das raus?“. Nie Passwörter, Anmeldenamen oder Server, nie Postfächer anderer Personen. Ändert nichts — ein Postfach anbinden kann nur die Person selbst unter Inbox › Postfächer.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
];
