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

/**
 * Das Absender-Postfach wählen: das genannte (`wunsch`), sonst das EINE eigene Mail-Postfach einer Gesellschaft — bei mehreren das der
 * Gesellschaft `bevorzugt` (Mahn-Mail: die Gesellschaft, die die Rechnung gestellt hat), sonst Rückfrage mit den Kennungen (eigene Namen der
 * Person, kein Text Dritter). Kundenpostfächer (Bereich `m-…`) nur, wenn ausdrücklich genannt.
 */
export async function absenderWaehlen(person: string, wunsch?: string, bevorzugt?: string): Promise<{ ok: true; a: MailAbsender } | Nein> {
  if (wunsch) return absenderPruefen(person, wunsch);
  const [{ ladePostfaecher }, { bereichArt, postfachRaum }] = await Promise.all([import('@/lib/postfach/register'), import('@/lib/postfach/bereich')]);
  const eigene = (await ladePostfaecher(person)).filter(p => (p.quelle === 'gmail' || p.quelle === 'imap') && bereichArt(p.bereich) === 'gesellschaft' && postfachRaum(p.bereich) === 'business');
  if (!eigene.length) return nein('nicht_gefunden', 404, 'Es ist kein eigenes Mail-Postfach mit Business-Bereich verbunden (Inbox › Postfächer) — ohne Absender keine Mail.');
  const passend = bevorzugt ? eigene.filter(p => p.bereich === bevorzugt) : [];
  const wahl = passend.length === 1 ? passend[0] : eigene.length === 1 ? eigene[0] : null;
  if (!wahl) return nein('eingabe', 400, `NICHTS VORBEREITET — mehrere eigene Postfächer kommen als Absender infrage: ${eigene.slice(0, 6).map(p => `${p.id} („${kurz(p.anzeigename, 40)}“)`).join(' · ')}. Frag die Person, aus welchem, und ruf dann erneut mit postfach (Kennung) auf.`);
  return absenderPruefen(person, wahl.id);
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
export function mailNeuEingabe(v: { eingabe?: Record<string, unknown> | null }): { kontakt: string; an: string; postfach: string; betreff: string; text: string; mahnung?: { rechnung: string; stufe: number } } | null {
  const e = v.eingabe ?? {};
  const an = Array.isArray(e._an) && e._an.length === 1 && typeof e._an[0] === 'string' ? e._an[0] : '';
  if (typeof e._kontakt !== 'string' || !istKontaktKennung(e._kontakt) || !an || typeof e._postfach !== 'string' || !POSTFACH_ID.test(e._postfach)) return null;
  if (typeof e.betreff !== 'string' || typeof e.text !== 'string') return null;
  const mahnung = e._art === 'mahnung' && typeof e._rechnung === 'string' && e._rechnung && typeof e._stufe === 'number' ? { rechnung: e._rechnung, stufe: e._stufe } : undefined;
  if (e._art === 'mahnung' && !mahnung) return null;
  return { kontakt: e._kontakt, an, postfach: e._postfach, betreff: e.betreff, text: e.text, ...(mahnung ? { mahnung } : {}) };
}

interface KarteDaten { e: MailEmpfaenger; a: MailAbsender; betreff: string; text: string; fremd: boolean; mahnung?: { rechnung: string; stufe: number }; anlass?: string }

async function karteLegen(person: string, d: KarteDaten): Promise<{ id: string }> {
  const { lege } = await import('@/lib/manni/stapel');
  const titel = d.mahnung ? 'Mahn-Mail senden' : 'Neue Mail senden';
  return lege({
    werkzeug: MAIL_NEU_WERKZEUG, gruppe: MAIL_NEU_GRUPPE, titel: d.fremd ? `Prüfen · ${titel}` : titel, nachher: mailNeuNachher(d.e, d.a, d.betreff, d.text),
    // `betreff` und `text` sind die änderbaren Felder („Ändern & freigeben“); alles mit „_“ bleibt, wie vorbereitet.
    eingabe: {
      betreff: d.betreff, text: d.text, _kontakt: d.e.kontakt, _an: [d.e.adresse], _postfach: d.a.id, _art: d.mahnung ? 'mahnung' : 'neu',
      ...(d.mahnung ? { _rechnung: d.mahnung.rechnung, _stufe: d.mahnung.stufe } : {}),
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
  const a = await absenderWaehlen(person, postfach);
  if (!a.ok) return fehlschlag(a.klasse, a.fehler);
  const v = await karteLegen(person, { e: e.e, a: a.a, betreff: b.betreff, text: t.text, fremd });
  return brauchtFreigabe(`VORBEREITET, NICHT GESENDET — neue Mail an Kontakt ${e.e.kontakt} (${adresseMaskiert(e.e.adresse)}), aus dem Postfach ${a.a.id}. Karte ${v.id} wartet im Freigabe-Stapel; ${WIE}`, v.id);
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
      const e = await empfaengerPruefen(m.kontakt, { adresse: m.an, fest: true, ...(m.mahnung ? { mahnung: true } : {}) });
      if (!e.ok) return await los(artNein(e.status, `${e.fehler}${/gesendet/.test(e.fehler) ? '' : ' Nichts gesendet.'}`));
      const a = await absenderPruefen(person, m.postfach);
      if (!a.ok) return await los(artNein(a.status === 400 ? 409 : a.status, `${a.fehler} Nichts gesendet — bitte ablehnen und neu vorbereiten.`));
      if (m.mahnung) {
        const r = await mahnDaten(person, m.mahnung.rechnung);
        if (!r.ok) return await los(artNein(r.status === 400 ? 409 : r.status, `${r.fehler} Nichts gesendet.`));
        if (r.m.stufe !== m.mahnung.stufe) return await los(artNein(409, 'An der Rechnung ist inzwischen eine andere Mahnstufe vermerkt — nichts gesendet. Bitte ablehnen und neu vorbereiten.'));
      }
      // Die EINE Sende-Stelle der Inbox (neue Mail aus dem eigenen Postfach: § 7 UWG, Art. 18, Protokoll ohne Text) — einmalig je Karte.
      const [{ inboxSenden }, { einmalig }] = await Promise.all([import('@/lib/inbox/senden-server'), import('@/lib/store/anfragen')]);
      const r = await einmalig<Record<string, unknown>>('inbox-senden', v.id, () => inboxSenden(person, { neu: { postfach: a.a.id, betreff: b.betreff }, an: [{ email: e.e.adresse, name: e.e.name }], text: t.text }, { art: 'person', person }), undefined, { wer: person });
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
    try {
      const { innen } = await import('@/lib/manni/innen');
      const akt = await innen('/api/crm/aktivitaet', 'POST', { id: m.kontakt, art: 'mail', text: `${m.mahnung ? `Mahnung (Stufe ${m.mahnung.stufe}) per E-Mail gesendet` : 'E-Mail gesendet'} · Betreff: ${b.betreff}`, vorschlagId: v.id }, person);
      if (akt.status >= 400 || akt.json.ok === false) vermerk = ' Die Aktivität am Kontakt ließ sich nicht vermerken — bitte von Hand festhalten.';
    } catch { vermerk = ' Die Aktivität am Kontakt ließ sich nicht vermerken — bitte von Hand festhalten.'; }
    const geaendert = (neuB !== undefined && b.betreff !== m.betreff) || (neuT !== undefined && t.text !== m.text);
    const ergebnis = `${m.mahnung ? 'Mahn-Mail' : 'Mail'} gesendet (${gesendet} Empfänger).${vermerk}`;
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

export const MAIL_NEU_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof vorbereiten }> = {
  [MAIL_NEU_WERKZEUG]: { gruppe: MAIL_NEU_GRUPPE, lauf: vorbereiten },
};

export const MAIL_NEU_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  // Frei, weil es NUR eine Karte in den Stapel legt (wie mail_antwort_vorbereiten, crm_vorschlag) — gesendet wird erst auf den Klick an der Karte.
  [MAIL_NEU_WERKZEUG]: { gruppe: MAIL_NEU_GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Neue Mail vorbereiten', nachher: 'Mail als Karte zum Freigeben — gesendet wird erst per Klick' }) },
};

export const MAIL_NEU_WERKZEUG_DEFS = [
  {
    name: MAIL_NEU_WERKZEUG,
    description: 'Bereitet eine NEUE Mail an EINEN Kontakt der Kartei vor (Follow-up, Nachfassen nach einem Angebot, Rückmeldung, Mahn-Mail) und legt sie als Karte in den Freigabe-Stapel. Es sendet NICHTS — gesendet wird erst, wenn die Person die Karte selbst anklickt (Betreff und Text kann sie dort ändern), aus ihrem eigenen Business-Postfach. Empfänger ist immer die Kennung eines Kontakts (aus crm_suche bzw. kontakt_akte) — nie eine Mail-Adresse; die Adresse liest das System aus der Akte. Schreib betreff und text fertig, in den Worten und der Anrede der Person, ohne Platzhalter. Personen mit Werbesperre, eingeschränkter Verarbeitung oder roter Mail-Ampel werden abgelehnt. Mahn-Mail: statt kontakt/betreff/text nur rechnung (Kennung oder Nummer einer Rechnung, an der die Mahnstufe schon vermerkt ist) — Empfänger und Mahntext kommen dann aus der Rechnung. Hat die Person mehrere Postfächer, bekommst du die Kennungen zurück: frag nach und ruf erneut mit postfach auf. Für eine Antwort in einem bestehenden Mail-Gespräch nimm mail_antwort_vorbereiten. Nur Business.',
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
];
