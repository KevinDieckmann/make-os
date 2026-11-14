// ─── Angebot & Vertrag über Brevo senden (nur Server, 14.11.2026) ─────────────────────────────────────────────────────────────────────────────
// Kevin 14.11.: „Angebotsstellung muss für jeden sauber zu erreichen sein. Abschlüsse bzw. Angebot und Vertragserstellung müssen über MAKE OS laufen
// und dann zu Brevo und die Mail wird geschickt.“ — Angebot und Vertrag ENTSTEHEN in MAKE OS (Nummer, PDF, SHA-256); Brevo ist nur der Versand.
//
// Was hinausgeht (alles hier festgelegt, nichts vom Aufrufer):
//   · Text: Angebot = `mailVorlage` (Begleit-Mail des Hauptprodukts bzw. Standard) + Datenschutzhinweis (Art. 13); Vertrag = `vertragMailVorgabe`.
//     Als `htmlContent` aus UNSEREM Text, jedes Zeichen maskiert (`belegMailHtml`) — nie eine Brevo-Vorlage, nie fremdes HTML.
//   · Absender: immer MAKE Innovation (`UG_NAME`, Kevin 14.11. b) — Adresse aus `BREVO_ABSENDER_EMAIL`, sonst der erste aktive Absender in Brevo
//     (GET /senders); fehlt beides → 409 mit Weg. Antwort-an = die Person, die sendet (Adresse ihres Kontos).
//   · Empfänger: eine Adresse des Kontakts am Beleg (Vorgabe: Hauptadresse). Anhang: GENAU das PDF dieses Belegs (Ablage-Eintrag mit `angebotId`/
//     `vertragId`, Art und Typ passend, SHA-256 = `pruefsumme`, ≤ 8 MB). `tags: ['angebot:<id>']` bzw. `vertrag:<id>` (Rückmeldungen finden ihn),
//     `headers.IdempotencyKey` = anfrageId (Klick) bzw. Kennung des Eingangs (Formular).
// Prüfungen: Brevo eingerichtet + `BREVO_SCHREIBEN=1` (409) · Schreib-Budget (429, in `brevoSchreiben`) · Art. 18 über ALLE Kontakte mit dieser
//   Adresse (409) · Werbesperre → Rückfrage (409 `rueckfrage`, Kevin 14.11. a) bis `trotzdemWerbesperre` · werbliche Wörter bei roter Ampel → Rückfrage
//   (409 `uwg`) · Gesellschaft/Kontakt im erlaubten Rahmen (`BelegScope`, für die spätere Team-Route) → 403. Dienstweg → 403 prüft die Route.
// Stand am Beleg (`versand.brevo`): VOR dem Aufruf „unklar“ — Zeitüberschreitung/5xx lassen ihn stehen (ein zweiter Klick → 409 `unklar`, erst mit
//   `trotzdem`), eine eindeutige Ablehnung stellt den vorigen Stand wieder her, Erfolg → „gesendet“ mit messageId. Schon gesendet → 409 `schon` bis `trotzdem`.
// Danach: „versendet über Brevo“ am Beleg, Mail-Aktivität am Kontakt mit Spur (messageId, `vorlageId: 0`) — nie der Mailtext im Protokoll.

import { createHash } from 'node:crypto';
import { brevoAnfrage, brevoSchreiben, brevoSchreibenAn, kurzerFehler } from './api';
import { brevoKonfiguriert, type Umgebung } from './konfig';
import { ersterAbsender } from './newsletter';
import { MESSAGE_ID_FORM, type BrevoMailSpur } from './vorlagen';
import { BELEG_ABSENDER_NAME, BELEG_NAME, BELEG_PDF_MAX, belegDateiname, belegMailHtml, type BelegArt, type BelegBrevoStand } from './beleg';
import type { Wer } from '@/lib/store/aenderungsprotokoll';
import type { Kontakt } from '@/lib/make-one/crm';

export interface BelegScope {
  /** Nur Belege dieser Gesellschaften (fehlt = alle). */
  gesellschaften?: readonly string[];
  /** Nur Belege an diese Kontakte (fehlt = alle). */
  kontaktIds?: readonly string[];
}
export type BelegAntwort = { status: number; body: Record<string, unknown> };
export class BelegFehler extends Error { constructor(msg: string, readonly status: number, readonly extra: Record<string, unknown> = {}) { super(msg); } }

const ADRESSE = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[A-Za-z]{2,24}$/;
const ID = /^[a-z0-9][a-z0-9-]{2,79}$/;
export const ABSENDER_FEHLT_BREVO = 'Absender-Adresse für Brevo fehlt — auf dem Server BREVO_ABSENDER_EMAIL eintragen (deploy/env.server.beispiel) oder in Brevo einen Absender bestätigen. Nichts gesendet.';
const nameSauber = (s: string) => s.replace(/[\u0000-\u001f\u007f"<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
const maskiert = (email: string) => { const [l, d] = email.split('@'); return d ? `${(l ?? '').slice(0, 1)}***@${d}` : '***'; };
const datumDe = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' });

/** Brevo eingerichtet UND Schreiben an — sonst geht über Brevo nichts. */
export const belegVersandBereit = (env: Umgebung = process.env): boolean => brevoKonfiguriert(env) && brevoSchreibenAn(env);

/** Absender jeder Beleg-Mail: Name immer MAKE Innovation; Adresse aus der Umgebung, sonst der erste aktive Absender in Brevo. Null = fehlt. */
export async function brevoAbsender(env: Umgebung = process.env): Promise<{ name: string; email: string } | null> {
  const e = env.BREVO_ABSENDER_EMAIL?.trim();
  if (e && ADRESSE.test(e)) return { name: BELEG_ABSENDER_NAME, email: e };
  if (!brevoKonfiguriert(env)) return null;
  try {
    const r = await brevoAnfrage('/senders', {}, { env });
    const s = ersterAbsender(r.json);
    return s && ADRESSE.test(s.email) ? { name: BELEG_ABSENDER_NAME, email: s.email } : null;
  } catch { return null; }
}

// ── Der Beleg ────────────────────────────────────────────────────────────────────────────────────────────────────────────

interface Beleg {
  art: BelegArt; id: string; nummer: string; titel: string; gesellschaft: string; kontaktId: string;
  pdfDateiId: string; pruefsumme: string; brevo?: BelegBrevoStand; stand: string;
}

async function belegLaden(art: BelegArt, id: string, haushalt: string): Promise<Beleg> {
  if (!ID.test(id)) throw new BelegFehler('Ungültige Kennung.', 400);
  if (art === 'angebot') {
    const { ladeCrm } = await import('@/lib/crm/speicher');
    const { standVon } = await import('@/lib/crm/crm-stand');
    const a = ((await ladeCrm()).angebote ?? []).find(x => x.id === id);
    if (!a) throw new BelegFehler('Angebot nicht gefunden.', 404);
    if (a.status !== 'gestellt' || !a.nummer || !a.pdfDateiId || !a.pruefsumme) throw new BelegFehler('Nur ein gestelltes Angebot mit festgeschriebenem PDF geht über Brevo hinaus — nichts gesendet.', 409);
    if (!a.kontaktId) throw new BelegFehler('Am Angebot steht keine Person (Personenbezug gelöst) — ohne Empfänger nichts gesendet.', 409);
    return { art, id, nummer: a.nummer, titel: a.titel, gesellschaft: a.gesellschaft, kontaktId: a.kontaktId, pdfDateiId: a.pdfDateiId, pruefsumme: a.pruefsumme, ...(a.versand?.brevo ? { brevo: a.versand.brevo } : {}), stand: standVon(a) };
  }
  const { vertraegeLaden, mitStand } = await import('@/lib/vertraege/server');
  const { istBusinessGesellschaft } = await import('@/lib/einheiten');
  const v = (await vertraegeLaden(haushalt)).find(x => x.id === id);
  if (!v) throw new BelegFehler('Vertrag nicht gefunden.', 404);
  if ((v.status !== 'fertig' && v.status !== 'versendet') || !v.nummer || !v.pdfDateiId || !v.pruefsumme) throw new BelegFehler(v.status === 'entwurf' ? 'Erst fertigstellen — ein Entwurf geht nicht hinaus. Nichts gesendet.' : `Ein Vertrag im Status „${v.status}“ geht nicht mehr zur Unterschrift hinaus.`, 409);
  if (!istBusinessGesellschaft(v.gesellschaft)) throw new BelegFehler('Verträge gehen nur für eine Gesellschaft im Business-Bereich hinaus — nichts gesendet.', 400);
  if (!v.kontaktId) throw new BelegFehler('Am Vertrag steht keine Person als Vertragspartner — ohne Empfänger nichts gesendet.', 400);
  return { art, id, nummer: v.nummer, titel: v.titel, gesellschaft: v.gesellschaft, kontaktId: v.kontaktId, pdfDateiId: v.pdfDateiId, pruefsumme: v.pruefsumme, ...(v.versand?.brevo ? { brevo: v.versand.brevo } : {}), stand: mitStand(v).stand };
}

function imRahmen(b: Pick<Beleg, 'gesellschaft' | 'kontaktId'>, scope?: BelegScope): boolean {
  if (scope?.gesellschaften && !scope.gesellschaften.includes(b.gesellschaft)) return false;
  if (scope?.kontaktIds && !scope.kontaktIds.includes(b.kontaktId)) return false;
  return true;
}

/** GENAU das PDF dieses Belegs aus der Ablage — Bezug, Art, Typ, Größe und SHA-256 geprüft; sonst 409/413, nichts gesendet. */
async function belegPdf(b: Beleg, haushalt: string): Promise<Buffer> {
  const { lesen } = await import('@/lib/dateien/ablage');
  const d = await lesen(haushalt, b.pdfDateiId).catch(() => null);
  const e = d?.eintrag as (NonNullable<typeof d>['eintrag'] & { angebotId?: string; vertragId?: string }) | undefined;
  const passt = !!d && !!e && e.art === b.art && e.datei?.typ === 'application/pdf' && (b.art === 'angebot' ? e.angebotId === b.id : e.vertragId === b.id);
  if (!d || !passt) throw new BelegFehler(`Das PDF ${b.art === 'angebot' ? 'des Angebots' : 'des Vertrags'} liegt nicht (mehr) in der Ablage — nichts gesendet.`, 409, { grund: 'pdf' });
  if (d.bytes.length > BELEG_PDF_MAX) throw new BelegFehler(`Das PDF ist größer als ${Math.round(BELEG_PDF_MAX / 1024 / 1024)} MB — nichts gesendet.`, 413);
  if (createHash('sha256').update(d.bytes).digest('hex') !== b.pruefsumme) throw new BelegFehler('Das PDF in der Ablage passt nicht zur Prüfsumme des Belegs (verändert?) — nichts gesendet.', 409, { grund: 'pruefsumme' });
  return d.bytes;
}

async function standSetzen(b: Pick<Beleg, 'art' | 'id'>, haushalt: string, neu: BelegBrevoStand | undefined, wer: Wer | undefined): Promise<void> {
  const mit = <T extends { versand?: { brevo?: BelegBrevoStand } }>(x: T): T => {
    const { brevo: _alt, ...rest } = x.versand ?? {};
    const versand = neu ? { ...rest, brevo: neu } : rest;
    const { versand: _v, ...ohne } = x;
    return (Object.keys(versand).length ? { ...ohne, versand } : ohne) as T;
  };
  if (b.art === 'angebot') {
    const { aendereCrm } = await import('@/lib/crm/speicher');
    await aendereCrm(c => ({ ...c, angebote: (c.angebote ?? []).map(a => (a.id === b.id ? mit(a) : a)) }), wer);
  } else {
    const { vertragAendernIntern } = await import('@/lib/vertraege/server');
    await vertragAendernIntern(haushalt, b.id, v => mit(v), wer);
  }
}

// ── Zustellen (gemeinsamer Kern für den Klick und das Formular „Angebot anfordern“) ──────────────────────────────────────────────────

export interface ZustellEingabe {
  art: BelegArt; id: string; haushalt: string;
  an: { email: string; name?: string };
  mail: { betreff: string; text: string };
  replyTo?: { email: string; name?: string };
  /** Idempotenz bei Brevo: anfrageId des Klicks bzw. Kennung des Eingangs. */
  idempotenz: string;
  /** Wer auslöste (Speichername oder `link`) — steht am Stand. */
  von: string;
  trotzdem?: boolean;
  scope?: BelegScope;
  wer?: Wer; env?: Umgebung; jetzt?: Date;
}
export type ZustellErgebnis =
  | { ok: true; messageId: string; an: string; absender: string; beleg: { nummer: string; titel: string; kontaktId: string } }
  | { ok: false; status: number; fehler: string; extra?: Record<string, unknown> };

/** Prüfen, PDF lesen, „unklar“ setzen, über Brevo senden, Stand schreiben. Vermerke/Aktivität macht der Aufrufer. */
export async function brevoBelegZustellen(p: ZustellEingabe): Promise<ZustellErgebnis> {
  const env = p.env ?? process.env;
  const nein = (status: number, fehler: string, extra?: Record<string, unknown>): ZustellErgebnis => ({ ok: false, status, fehler, ...(extra ? { extra } : {}) });
  if (!brevoKonfiguriert(env)) return nein(409, 'Brevo ist nicht eingerichtet — den Schlüssel trägt der Inhaber auf dem Server ein. Nichts gesendet.');
  if (!brevoSchreibenAn(env)) return nein(409, 'Senden über Brevo ist aus (BREVO_SCHREIBEN) — nichts gesendet.');
  let b: Beleg, pdf: Buffer;
  try {
    b = await belegLaden(p.art, p.id, p.haushalt);
    if (!imRahmen(b, p.scope)) return nein(403, 'Dieser Beleg liegt außerhalb deiner Gesellschaften bzw. Kontakte — nichts gesendet.');
    pdf = await belegPdf(b, p.haushalt);
  } catch (e) { if (e instanceof BelegFehler) return nein(e.status, e.message, e.extra); throw e; }
  const an = p.an.email.trim();
  if (!ADRESSE.test(an)) return nein(400, 'Ungültige Empfänger-Adresse — nichts gesendet.');
  const betreff = p.mail.betreff.replace(/[\r\n]+/g, ' ').trim().slice(0, 300);
  if (!betreff || !p.mail.text.trim()) return nein(400, 'Betreff und Text dürfen nicht leer sein — nichts gesendet.');
  if (b.brevo?.zustand === 'unklar' && !p.trotzdem) {
    return nein(409, `Der Versand über Brevo am ${datumDe(b.brevo.am)} ist unklar (keine eindeutige Antwort) — bitte im Brevo-Protokoll nachsehen; noch einmal nur mit „Trotzdem senden“.`, { code: 'unklar', unklar: true });
  }
  if (b.brevo?.zustand === 'gesendet' && !p.trotzdem) {
    return nein(409, `Schon über Brevo gesendet am ${datumDe(b.brevo.am)}${b.brevo.an ? ` an ${b.brevo.an}` : ''} — noch einmal nur mit „Trotzdem senden“.`, { code: 'schon', schon: true });
  }
  const absender = await brevoAbsender(env);
  if (!absender) return nein(409, ABSENDER_FEHLT_BREVO, { code: 'absender' });

  const vorher = b.brevo;
  const am = (p.jetzt ?? new Date()).toISOString();
  const anMaskiert = maskiert(an);
  // Erst „unklar“ festhalten: bricht danach etwas ab, sendet ein zweiter Klick nie still ein zweites Mal.
  await standSetzen(b, p.haushalt, { zustand: 'unklar', am, von: p.von.slice(0, 40), an: anMaskiert }, p.wer);
  const name = p.an.name ? nameSauber(p.an.name) : '';
  const antwortAn = p.replyTo && ADRESSE.test(p.replyTo.email.trim()) ? { email: p.replyTo.email.trim(), ...(p.replyTo.name && nameSauber(p.replyTo.name) ? { name: nameSauber(p.replyTo.name) } : {}) } : null;
  let messageId = '';
  try {
    // POST /smtp/email (belegt: https://developers.brevo.com/reference/sendtransacemail) — `htmlContent` statt `templateId`, `attachment` als base64,
    // `tags`, eigene Köpfe in `headers`. Annahme (Doku nennt den Kopf „idempotencyKey“ unter headers): Brevo verwirft eine Wiederholung mit demselben Schlüssel.
    const r = await brevoSchreiben<{ messageId?: unknown }>('/smtp/email', {
      sender: absender,
      to: [{ email: an, ...(name ? { name } : {}) }],
      ...(antwortAn ? { replyTo: antwortAn } : {}),
      subject: betreff,
      htmlContent: belegMailHtml(p.mail.text),
      textContent: p.mail.text,
      attachment: [{ content: pdf.toString('base64'), name: belegDateiname(b.art, b.nummer) }],
      tags: [`${b.art}:${b.id}`],
      headers: { IdempotencyKey: p.idempotenz.slice(0, 120) },
    }, { env });
    if (!r) { await standSetzen(b, p.haushalt, vorher, p.wer); return nein(409, 'Senden über Brevo ist aus (BREVO_SCHREIBEN) — nichts gesendet.'); }
    const mid = r.json?.messageId;
    messageId = typeof mid === 'string' && MESSAGE_ID_FORM.test(mid) ? mid : '';
  } catch (e) {
    const f = e as { status?: number; vorlaeufig?: boolean };
    const status = f.status ?? 502;
    const unklar = status !== 429 && (status === 504 || status >= 500 || f.vorlaeufig === true);
    if (unklar) return nein(502, `Brevo hat nicht eindeutig geantwortet (${kurzerFehler(e)}) — ob die Mail raus ist, ist unklar. Bitte im Brevo-Protokoll nachsehen, bevor du noch einmal sendest.`, { code: 'unklar', unklar: true });
    await standSetzen(b, p.haushalt, vorher, p.wer);
    return nein(status === 429 ? 429 : status === 400 ? 409 : 502, `Nicht gesendet: ${kurzerFehler(e)}`);
  }
  await standSetzen(b, p.haushalt, { zustand: 'gesendet', am, von: p.von.slice(0, 40), an: anMaskiert, ...(messageId ? { messageId } : {}) }, p.wer);
  return { ok: true, messageId, an: anMaskiert, absender: `${absender.name} <${absender.email}>`, beleg: { nummer: b.nummer, titel: b.titel, kontaktId: b.kontaktId } };
}

// ── Der Klick: „Über Brevo senden“ ───────────────────────────────────────────────────────────────────────────────────────

export interface BelegSendenEingabe {
  art: BelegArt; id: string; person: string; haushalt: string; anfrageId: unknown;
  /** Adresse des Kontakts (eine seiner Adressen); fehlt = Hauptadresse. */
  an?: unknown;
  trotzdemWerbesperre?: boolean; uwgBestaetigt?: boolean; trotzdem?: boolean;
  /** Optional: Stand des Belegs, den die Person sah (sonst 409). */
  stand?: unknown;
  wer?: Wer; env?: Umgebung; jetzt?: Date;
}

interface Vorbereitet { b: Beleg; kontakt: Kontakt; an: string; adressen: string[]; mail: { betreff: string; text: string }; werbesperre: boolean; woerter: string[]; rot: boolean }

async function vorbereiten(o: Pick<BelegSendenEingabe, 'art' | 'id' | 'person' | 'haushalt' | 'an' | 'stand'>, scope?: BelegScope): Promise<Vorbereitet> {
  const b = await belegLaden(o.art, o.id, o.haushalt);
  if (!imRahmen(b, scope)) throw new BelegFehler('Dieser Beleg liegt außerhalb deiner Gesellschaften bzw. Kontakte.', 403);
  if (o.stand !== undefined && o.stand !== b.stand) throw new BelegFehler('Wurde inzwischen geändert — neu geladen, bitte noch einmal. Nichts gesendet.', 409, { grund: 'stand' });
  const [{ kontakteFuerVerarbeitung }, { alleAdressen }, { EINGESCHRAENKT_FEHLER }] = await Promise.all([
    import('@/lib/crm/verarbeitung'), import('@/lib/crm/emails'), import('@/lib/crm/einschraenkung'),
  ]);
  const kartei = await kontakteFuerVerarbeitung({ mitEingeschraenkten: true });
  const k = kartei.find(x => x.id === b.kontaktId);
  if (!k) throw new BelegFehler('Die Person am Beleg steht nicht (mehr) in der Kartei — nichts gesendet.', 404);
  if (k.eingeschraenkt) throw new BelegFehler(`${EINGESCHRAENKT_FEHLER} Nichts gesendet.`, 409, { grund: 'eingeschraenkt', eingeschraenkt: true });
  const adressen = alleAdressen(k).filter(x => ADRESSE.test(x.trim()));
  const gewuenscht = typeof o.an === 'string' && o.an.trim() ? o.an.trim().toLowerCase() : '';
  const an = gewuenscht ? adressen.find(x => x.toLowerCase() === gewuenscht) : (k.email && ADRESSE.test(k.email.trim()) ? k.email.trim() : adressen[0]);
  if (!an) throw new BelegFehler(gewuenscht ? 'Empfänger: bitte eine Adresse dieser Person wählen — nichts gesendet.' : 'Die Person hat keine gültige E-Mail-Adresse — nichts gesendet.', 400);
  // Art. 18 über ALLE Kontakte mit dieser Adresse (Dubletten, geteilte Adressen): einer eingeschränkt → nie.
  const mitAdresse = kartei.filter(x => alleAdressen(x).some(a => a.toLowerCase() === an.toLowerCase()));
  if (mitAdresse.some(x => x.eingeschraenkt)) throw new BelegFehler(`${EINGESCHRAENKT_FEHLER} (eine Person mit dieser Adresse) — nichts gesendet.`, 409, { grund: 'eingeschraenkt', eingeschraenkt: true });
  const werbesperre = mitAdresse.some(x => !!x.werbesperre) || !!k.werbesperre;

  const { kontoFuerSpeicher } = await import('@/lib/zugang/konten');
  const konto = await kontoFuerSpeicher(o.person).catch(() => undefined);
  const mail = await mailFuer(b, k, o.haushalt, konto?.name);
  const { pruefeEmpfaenger } = await import('@/lib/gmail/senden');
  const pr = await pruefeEmpfaenger([an.toLowerCase()], mail.text);
  return { b, kontakt: k, an, adressen, mail, werbesperre, woerter: pr.woerter, rot: pr.hinweise.length > 0 };
}

/** Betreff + Text — fest aus MAKE OS, nichts vom Aufrufer. Angebot: Begleit-Mail + Datenschutzhinweis (ohne vollständigen Hinweis 409). */
async function mailFuer(b: Beleg, k: Kontakt, haushalt: string, personName?: string): Promise<{ betreff: string; text: string }> {
  if (b.art === 'vertrag') {
    const { vertraegeLaden } = await import('@/lib/vertraege/server');
    const { vertragMailVorgabe } = await import('@/lib/vertraege/versand');
    const v = (await vertraegeLaden(haushalt)).find(x => x.id === b.id)!;
    return vertragMailVorgabe(v);
  }
  const [{ ladeCrm }, { gesellschaftenLaden }, { mitVorgaben }, { mailVorlage, produktTexteFuer }, { datenschutzAngabenAus }, { datenschutzZeilen }, { verantwortlicherLaden }, { localDay }] = await Promise.all([
    import('@/lib/crm/speicher'), import('@/lib/crm/angebot-server'), import('@/lib/crm/gesellschaften'), import('@/lib/crm/angebote'),
    import('@/lib/crm/netzwerken-recht'), import('@/lib/crm/formulare'), import('@/lib/datenschutz/einrichtung-server'), import('@/lib/zeit'),
  ]);
  const crm = await ladeCrm();
  const a = (crm.angebote ?? []).find(x => x.id === b.id)!;
  const ds = datenschutzAngabenAus((await verantwortlicherLaden()).v);
  if (ds.fehlt) throw new BelegFehler('Datenschutzhinweis unvollständig (Einstellungen › Datenschutz) — nichts gesendet.', 409, { grund: 'datenschutz' });
  const g = (await gesellschaftenLaden(haushalt)).find(x => x.id === a.gesellschaft) ?? { id: a.gesellschaft };
  const firma = (a.firmaId ? crm.firmen.find(f => f.id === a.firmaId)?.name : undefined) ?? a.empfaenger?.firma;
  const du = k.anrede === 'Du';
  const m = mailVorlage({ anrede: du ? 'Du' : 'Sie', vorname: k.vorname, nachname: k.nachname, ...(firma ? { firma } : {}), titel: a.titel, nummer: a.nummer, gueltigBis: a.gueltigBis, absender: mitVorgaben(g).name, heute: localDay(), ...(personName ? { person: personName } : {}) }, produktTexteFuer(a, crm.leistungen));
  return { betreff: m.betreff, text: `${m.text}\n\n--\n${datenschutzZeilen(ds, du)}` };
}

const fehlerAntwort = (e: unknown): BelegAntwort => {
  if (e instanceof BelegFehler) return { status: e.status, body: { ok: false, fehler: e.message, ...e.extra } };
  throw e;
};

/** Für die Rückfrage im Browser: Empfänger maskiert, Absender, Anhang, Betreff, Werbesperre/UWG, letzter Stand — sendet nichts. */
export async function brevoBelegVorschau(o: Pick<BelegSendenEingabe, 'art' | 'id' | 'person' | 'haushalt' | 'an' | 'env'>, scope?: BelegScope): Promise<BelegAntwort> {
  const env = o.env ?? process.env;
  try {
    const v = await vorbereiten(o, scope);
    const absender = belegVersandBereit(env) ? await brevoAbsender(env) : null;
    return { status: 200, body: {
      ok: true, bereit: belegVersandBereit(env), ...(belegVersandBereit(env) && !absender ? { absenderFehlt: ABSENDER_FEHLT_BREVO } : {}),
      an: maskiert(v.an), adressen: v.adressen.map(maskiert), absender: { name: BELEG_ABSENDER_NAME, ...(absender ? { email: absender.email } : {}) },
      anhang: belegDateiname(v.b.art, v.b.nummer), betreff: v.mail.betreff, werbesperre: v.werbesperre,
      ...(v.rot && v.woerter.length ? { uwg: { woerter: v.woerter } } : {}), ...(v.b.brevo ? { zuletzt: v.b.brevo } : {}),
    } };
  } catch (e) { return fehlerAntwort(e); }
}

/**
 * „Über Brevo senden“ — per Klick einer Person (die Route lehnt den Dienstweg ab). Einmal je anfrageId (`einmalig`, gehört der Person).
 * `scope` = der erlaubte Rahmen (Team-Route später: eigene Gesellschaften + freigegebene Kontakte); ohne = alles im Haushalt.
 */
export async function brevoBelegSenden(o: BelegSendenEingabe, scope?: BelegScope): Promise<BelegAntwort> {
  const { einmalig, ANFRAGE_ID_OK } = await import('@/lib/store/anfragen');
  if (typeof o.anfrageId !== 'string' || !ANFRAGE_ID_OK.test(o.anfrageId)) return { status: 400, body: { ok: false, fehler: 'anfrageId fehlt — bitte die Seite neu laden. Nichts gesendet.' } };
  const anfrageId = o.anfrageId;
  const r = await einmalig<Record<string, unknown>>(`brevo-beleg-${o.art}`, anfrageId, () => sendenJetzt(o, anfrageId, scope), undefined, { wer: o.person });
  const body = r.body as Record<string, unknown>;
  // `einmalig` antwortet selbst mit `error` — einheitlich `fehler`.
  if (body && typeof body.error === 'string' && body.fehler === undefined) return { status: r.status, body: { ok: false, fehler: body.error } };
  return { status: r.status, body };
}

async function sendenJetzt(o: BelegSendenEingabe, anfrageId: string, scope?: BelegScope): Promise<BelegAntwort> {
  const env = o.env ?? process.env;
  if (!brevoKonfiguriert(env)) return { status: 409, body: { ok: false, fehler: 'Brevo ist nicht eingerichtet — den Schlüssel trägt der Inhaber auf dem Server ein. Nichts gesendet.' } };
  if (!brevoSchreibenAn(env)) return { status: 409, body: { ok: false, fehler: 'Senden über Brevo ist aus (BREVO_SCHREIBEN) — nichts gesendet.' } };
  let v: Vorbereitet;
  try { v = await vorbereiten(o, scope); } catch (e) { return fehlerAntwort(e); }
  if (v.werbesperre && o.trotzdemWerbesperre !== true) {
    return { status: 409, body: { ok: false, code: 'rueckfrage', werbesperre: true, fehler: `Die Person hat eine Werbesperre. ${BELEG_NAME[o.art]} ${v.b.nummer} ist eine 1:1-Mail zu einem laufenden Vorgang — trotzdem senden?` } };
  }
  if (v.rot && v.woerter.length && o.uwgBestaetigt !== true && o.trotzdemWerbesperre !== true) {
    return { status: 409, body: { ok: false, code: 'uwg', uwg: { woerter: v.woerter, empfaenger: [maskiert(v.an)] }, fehler: `Der Text enthält werbliche Wörter (${v.woerter.join(', ')}) und die Mail-Ampel ist rot — trotzdem senden?` } };
  }
  const { kontoFuerSpeicher } = await import('@/lib/zugang/konten');
  const konto = await kontoFuerSpeicher(o.person).catch(() => undefined);
  const jetzt = o.jetzt ?? new Date();
  const z = await brevoBelegZustellen({
    art: o.art, id: o.id, haushalt: o.haushalt, an: { email: v.an, name: `${v.kontakt.vorname ?? ''} ${v.kontakt.nachname ?? ''}` }, mail: v.mail,
    ...(konto?.email ? { replyTo: { email: konto.email, name: konto.name } } : {}),
    idempotenz: anfrageId, von: o.person, trotzdem: o.trotzdem === true, scope, wer: o.wer ?? { art: 'person', person: o.person }, env, jetzt,
  });
  if (!z.ok) return { status: z.status, body: { ok: false, fehler: z.fehler, ...(z.extra ?? {}) } };
  await nachBrevo({ art: o.art, id: o.id, haushalt: o.haushalt, person: o.person, messageId: z.messageId, nummer: z.beleg.nummer, kontaktId: z.beleg.kontaktId, wer: o.wer ?? { art: 'person', person: o.person }, jetzt });
  return { status: 200, body: { ok: true, an: z.an, absender: z.absender, ...(z.messageId ? { messageId: z.messageId } : {}), text: `${BELEG_NAME[o.art]} ${z.beleg.nummer} über Brevo an ${z.an} gesendet.` } };
}

/**
 * Nach dem Versand über Brevo: „versendet über Brevo“ am Beleg, Mail-Aktivität am Kontakt (je Nummer EINE, idempotent) mit der Spur (messageId,
 * `vorlageId: 0`) — ein erneutes Senden hängt eine eigene Zeile an. Wirft nie (die Mail ist raus).
 */
export async function nachBrevo(p: { art: BelegArt; id: string; haushalt: string; person: string; messageId: string; nummer: string; kontaktId: string; wer: Wer; jetzt: Date }): Promise<void> {
  const seit = p.jetzt.toISOString();
  try {
    if (p.art === 'angebot') {
      const s = await import('@/lib/crm/angebot-server');
      await s.angebotVersendetVermerken({ id: p.id, ueber: 'Brevo', von: p.person, wer: p.wer, jetzt: p.jetzt });
      await s.angebotGesendet({ id: p.id, person: p.person, wer: p.wer, jetzt: p.jetzt }).catch(() => null);
    } else {
      const { vertragVersendetVermerken } = await import('@/lib/vertraege/versand');
      await vertragVersendetVermerken({ haushalt: p.haushalt, id: p.id, ueber: 'Brevo', person: p.person, wer: p.wer, jetzt: p.jetzt });
    }
  } catch (e) { console.warn('[brevo-beleg] Vermerk:', e instanceof Error ? e.message.slice(0, 120) : 'Fehler'); }
  if (!p.messageId) return;
  await belegSpurAnheften({ art: p.art, id: p.id, kontaktId: p.kontaktId, nummer: p.nummer, messageId: p.messageId, person: p.person, seit, jetzt: p.jetzt, wer: p.wer, anhaengen: true });
}

/**
 * Die Brevo-Spur (messageId, `vorlageId: 0`) an die Mail-Aktivität des Belegs: an die jüngste Aktivität „<Kopf>…“ seit `seit` ohne Spur. Findet sich
 * keine, legt `anhaengen` eine Zeile „<Kopf> — erneut über Brevo“ an (zweiter Versand desselben Belegs); ohne `anhaengen` geschieht nichts (der
 * Formular-Weg schreibt die Aktivität selbst und heftet nur an). Wirft nie.
 */
export async function belegSpurAnheften(p: { art: BelegArt; id: string; kontaktId: string; nummer: string; messageId: string; person: string; seit: string; jetzt: Date; wer: Wer; anhaengen: boolean }): Promise<void> {
  if (!p.messageId) return;
  try {
    const [{ aendereKontakte }, { wendeAktivitaetAn }, { localDay, tagePlus }, { angebotVermerkKopf }, { vertragVermerkKopf }] = await Promise.all([
      import('@/lib/crm/kartei-schreiben'), import('@/lib/make-one/crm'), import('@/lib/zeit'), import('@/lib/crm/angebote'), import('@/lib/vertraege/versand'),
    ]);
    const kopf = p.art === 'angebot' ? angebotVermerkKopf(p.nummer, 'gesendet') : vertragVermerkKopf(p.nummer);
    const spur: BrevoMailSpur = { messageId: p.messageId, vorlageId: 0 };
    await aendereKontakte<{ kontakte: Kontakt[] }>(cur => {
      const f = cur ?? { kontakte: [] };
      const i = f.kontakte.findIndex(x => x.id === p.kontaktId);
      if (i < 0 || f.kontakte[i].eingeschraenkt) return f;
      const k = f.kontakte[i];
      const akt = k.aktivitaeten ?? [];
      if (akt.some(a => a.brevo?.messageId === p.messageId)) return f;
      let j = -1;
      for (let n = akt.length - 1; n >= 0; n--) if ((akt[n].text ?? '').startsWith(kopf) && akt[n].am >= p.seit && !akt[n].brevo) { j = n; break; }
      if (j < 0 && !p.anhaengen) return f;
      const kontakte = [...f.kontakte];
      kontakte[i] = j >= 0
        ? { ...k, aktivitaeten: akt.map((a, n) => (n === j ? { ...a, brevo: spur } : a)) }
        : wendeAktivitaetAn(k, { art: 'mail', text: `${kopf} — erneut über Brevo`, von: p.person, ...(p.art === 'vertrag' ? { bezug: p.id } : {}), brevo: spur }, localDay(p.jetzt), p.jetzt.toISOString(), tagePlus);
      return { ...f, kontakte };
    }, p.wer);
  } catch (e) { console.warn('[brevo-beleg] Spur:', e instanceof Error ? e.message.slice(0, 120) : 'Fehler'); }
}
