// ─── Brevo — Rückmeldungen zu versendeten Mails (rein, 13.11.2026; Kevin: „CRM bleibt in MAKE OS, Brevo ist nur noch Versand“) ─────────
// Brevo meldet je Mail, was mit ihr geschah (zugestellt, geöffnet, geklickt, Rückläufer, Spam-Beschwerde, Abmeldung) — für Transaktions-Mails
// UND Newsletter-Kampagnen. Diese Datei rechnet ohne Speicher und ohne Netz: Körper säubern, Ereignis-Art, Schlüssel (Idempotenz),
// Zuordnung Adresse → Kontakt, Zähler fortschreiben, die Wirkung an EINEM Kontakt. Server: ./rueckmeldung-server.ts, Route
// app/api/brevo/rueckmeldung. Belegt (abgerufen 13.11.2026):
//   · Transaktional: https://developers.brevo.com/docs/transactional-webhooks — Felder `event`, `email`, `message-id`, `ts_event`, `date`,
//     `template_id`, `tag(s)`, `reason`; Ereignisse request, delivered, deferred, soft_bounce, hard_bounce, invalid_email, blocked, spam,
//     opened, unique_opened, proxy_open, unique_proxy_open, click, unsubscribed, error.
//   · Marketing: https://developers.brevo.com/docs/marketing-webhooks — Felder `event`, `email`, `camp_id`, `campaign_name`, `ts_event`,
//     `date_event`, `reason`, `URL`; Ereignisse delivered, opened, proxy_open, click, soft_bounce, hard_bounce, spam, unsubscribe (ohne „d“),
//     contact_updated, contact_deleted, list_addition.
//   · Gebündelt: https://developers.brevo.com/docs/batch-webhooks — bis 500 Ereignisse je Aufruf. Annahme: der Körper ist dann ein Array
//     (die Form steht nicht in der Doku) — wir nehmen Objekt ODER Array.
//   · Anmeldung: https://developers.brevo.com/docs/secured-webhooks — „bearer“ (Annahme: als Kopf `Authorization: Bearer …`, der genaue Kopf
//     ist nicht beschrieben) oder eigene Köpfe über `headers` (belegt). Wir nehmen beides: `Authorization: Bearer <t>` ODER `X-Make-Brevo-Token: <t>`.
// Was NIE gespeichert wird: Betreff, Link-Adressen (`link`/`URL`), Gerät/User-Agent, IP, fremde Tags. Adressen nur in der Eingangs-Schlange (bis zur
// Verarbeitung) — im Zähler-Bestand steht je Kontakt nur seine Kennung. Einzige Ausnahme bei den Tags (14.11., P4): unser EIGENER Tag einer
// Beleg-Mail (`angebot:<id>` / `vertrag:<id>`, gesetzt von lib/brevo/beleg-senden.ts) — nur als Verweis `beleg` auf unser Angebot bzw. unseren
// Vertrag, damit die Rückmeldung ihren Beleg findet (primär über die message-id, der Tag ist der Rückfall).

import { createHash, timingSafeEqual } from 'node:crypto';
import { adresseNorm, alleAdressen } from '@/lib/crm/emails';
import { istSammelAdresse } from '@/lib/make-one/crm';
import type { Kontakt } from '@/lib/make-one/crm';
import type { BelegArt, BelegRueckArt } from './beleg';

// ── Ereignis-Arten ────────────────────────────────────────────────────────────────────────────────────────────────────────────

import { RM_ARTEN, type RmArt, type MailStand } from './rueckmeldung-text';
export { RM_ARTEN, RM_ART_TEXT, type RmArt, type MailStand } from './rueckmeldung-text';

/** Brevo-Ereignis → unsere Art. `proxy_open` (Öffnung durch einen Vorab-Abruf, z. B. Apple) zählt bewusst NICHT als Öffnung; request, deferred,
 *  error, contact_*, list_addition → null (nichts). */
export function ereignisArt(event: unknown): RmArt | null {
  switch (String(event ?? '').trim().toLowerCase()) {
    case 'delivered': return 'zugestellt';
    case 'opened': case 'unique_opened': case 'uniqueopened': return 'geoeffnet';
    case 'click': case 'clicked': return 'geklickt';
    case 'soft_bounce': case 'softbounce': return 'soft';
    case 'hard_bounce': case 'hardbounce': case 'invalid_email': case 'invalid': return 'hard';
    case 'blocked': return 'blockiert';
    case 'spam': return 'spam';
    case 'unsubscribed': case 'unsubscribe': return 'abmeldung';
    default: return null;
  }
}

/** Arten, die eine Werbesperre auslösen (Widerspruch Art. 21 Abs. 3 bzw. Spam-Beschwerde). */
export const SPERRT: readonly RmArt[] = ['spam', 'abmeldung'];

// ── Körper säubern ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Ein Ereignis in der Eingangs-Schlange. `adresse` nur bis zur Verarbeitung (verschlüsselter Bestand), nie im Log. */
export interface RmEreignis {
  /** Schlüssel für die Idempotenz (32 hex, aus Mail, Ereignis, Zeit). */
  s: string;
  art: RmArt;
  adresse: string;
  /** t = Transaktions-Mail, k = Kampagne (Newsletter). */
  quelle: 't' | 'k';
  messageId?: string;
  kampagneId?: string;
  vorlageId?: string;
  kampagneName?: string;
  /** Zeit des Ereignisses (ms); fehlt sie bei Brevo, die Zeit der Annahme. */
  ts: number;
  /**
   * Nur bei `blockiert` (14.11., M3): Brevo blockiert, WEIL der Empfänger sich abgemeldet hat bzw. auf der Sperrliste von Brevo steht → wirkt wie
   * eine Abmeldung (Werbesperre + Sperrliste). Fehlt = anders blockiert (z. B. früherer Hard-Bounce, ungültige Adresse) → unzustellbar.
   * Der Text `reason` selbst wird nie gespeichert (`blockiertWeilAbgemeldet`).
   */
  sperrt?: true;
  /** Unser eigener Tag einer Beleg-Mail (`angebot:<id>` / `vertrag:<id>`, P4) — nur der Verweis, nie ein fremder Tag. */
  beleg?: { art: BelegArt; id: string };
}

/**
 * „blocked“ (14.11., M3): Brevos Doku nennt für `blocked` nur das Feld `reason` (Freitext), keine feste Werteliste. ANNAHME aus den Beispielen und
 * Brevos Oberfläche („blocked : due to blacklist user“, „unsubscribed“, „blocklisted“, „contact has unsubscribed“): Stehen darin Wörter für
 * Abmeldung oder Sperrliste, hat der Empfänger widersprochen → wie eine Abmeldung. Alles andere (früherer Hard-Bounce, ungültige Adresse, Fehler)
 * → unzustellbar. Ohne `reason` → unzustellbar (wir behaupten keinen Widerspruch, den Brevo nicht nennt).
 */
export function blockiertWeilAbgemeldet(reason: unknown): boolean {
  const r = typeof reason === 'string' ? reason.toLowerCase() : '';
  return /unsub|blacklist|blocklist|black-list|block-list|opt[ -]?out|abgemeldet|abmeldung|désinscri/.test(r);
}

/** So viele Ereignisse nimmt ein Aufruf höchstens an (Brevo bündelt bis 500). Darüber → 413. */
export const EREIGNISSE_JE_AUFRUF = 1000;

const MESSAGE_ID = /^<?[\x21-\x7e]{1,250}>?$/;
const ZIFFERN = /^\d{1,12}$/;

const text = (v: unknown, max: number): string | undefined => {
  if (typeof v !== 'string' && typeof v !== 'number') return undefined;
  const s = String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  return s ? s.slice(0, max) : undefined;
};

/** Zeit aus `ts_event` (Sekunden) / `ts_epoch` (ms) / `date_event`/`date` (Text) — sonst null. */
function zeitAus(o: Record<string, unknown>): number | null {
  const sek = Number(o.ts_event ?? o.ts);
  if (Number.isFinite(sek) && sek > 1e9 && sek < 1e10) return sek * 1000;
  const ms = Number(o.ts_epoch);
  if (Number.isFinite(ms) && ms > 1e12 && ms < 1e13) return ms;
  for (const d of [o.date_event, o.date]) { const t = typeof d === 'string' ? Date.parse(d) : NaN; if (Number.isFinite(t)) return t; }
  return null;
}

/** Schlüssel eines Ereignisses: Mail (message-id bzw. Kampagne + Adresse), Art, Zeit (Sekunde). Brevo wiederholt mit denselben Werten. */
export function ereignisSchluessel(e: { art: RmArt; adresse: string; messageId?: string; kampagneId?: string; ts: number }): string {
  const mail = e.messageId ? `m:${e.messageId}|${e.adresse}` : `k:${e.kampagneId ?? '-'}|${e.adresse}`;
  return createHash('sha256').update(`brevo-rm-v1|${mail}|${e.art}|${Math.floor(e.ts / 1000)}`).digest('hex').slice(0, 32);
}

const BELEG_TAG = /^(angebot|vertrag):([a-z0-9][a-z0-9-]{2,79})$/;

/**
 * Unser Beleg-Tag aus Brevos Feldern `tag` / `tags` (P4). Belegt ist nur der Name „tag(s)“ in der Doku der Transaktions-Webhooks. ANNAHME zur Form:
 * `tags` ist eine Liste von Texten, `tag` ein Text — manchmal selbst eine JSON-Liste (`'["angebot:ang-1"]'`); wir nehmen alle drei. Genau EIN
 * Beleg-Tag zählt; zwei verschiedene → keiner (wir raten nicht).
 */
export function belegAusTags(o: Record<string, unknown>): { art: BelegArt; id: string } | undefined {
  const roh: unknown[] = [];
  const nimm = (v: unknown) => {
    if (Array.isArray(v)) { for (const x of v.slice(0, 20)) roh.push(x); return; }
    if (typeof v !== 'string') return;
    const t = v.trim();
    if (t.startsWith('[')) { try { const l = JSON.parse(t); if (Array.isArray(l)) { for (const x of l.slice(0, 20)) roh.push(x); return; } } catch { /* kein JSON — als Text */ } }
    roh.push(t);
  };
  nimm(o.tags); nimm(o.tag);
  const treffer = new Map<string, { art: BelegArt; id: string }>();
  for (const x of roh) {
    const m = typeof x === 'string' ? BELEG_TAG.exec(x.trim().toLowerCase()) : null;
    if (m) treffer.set(`${m[1]}:${m[2]}`, { art: m[1] as BelegArt, id: m[2] });
  }
  return treffer.size === 1 ? [...treffer.values()][0] : undefined;
}

/** Ein Ereignis aus Brevos Körper säubern — null, wenn es nichts bewirkt (unbekannte Art, keine Adresse). Nimmt nur, was wir brauchen. */
export function ereignisAus(roh: unknown, jetzt: number): RmEreignis | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const o = roh as Record<string, unknown>;
  const art = ereignisArt(o.event);
  if (!art) return null;
  const adresse = adresseNorm(typeof o.email === 'string' ? o.email : '');
  if (!adresse || adresse.length > 254) return null;
  const mid = text(o['message-id'] ?? o.message_id ?? o.messageId, 260);
  const camp = text(o.camp_id ?? o.campaign_id, 12);
  const vorlage = text(o.template_id, 12);
  const messageId = mid && MESSAGE_ID.test(mid) ? mid : undefined;
  const kampagneId = camp && ZIFFERN.test(camp) ? camp : undefined;
  const ts = zeitAus(o) ?? jetzt;
  const beleg = belegAusTags(o);
  const e: Omit<RmEreignis, 's'> = {
    art, adresse, quelle: kampagneId && !messageId ? 'k' : 't', ts,
    ...(messageId ? { messageId } : {}), ...(kampagneId ? { kampagneId } : {}),
    ...(vorlage && ZIFFERN.test(vorlage) ? { vorlageId: vorlage } : {}),
    ...(kampagneId && text(o.campaign_name, 120) ? { kampagneName: text(o.campaign_name, 120) } : {}),
    ...(art === 'blockiert' && blockiertWeilAbgemeldet(o.reason) ? { sperrt: true as const } : {}),
    ...(beleg ? { beleg } : {}),
  };
  return { s: ereignisSchluessel(e), ...e };
}

/** Den ganzen Körper säubern (Objekt oder Array). `zuViele` → die Route antwortet 413 und speichert nichts. */
export function ereignisseAus(roh: unknown, jetzt: number): { ereignisse: RmEreignis[]; zuViele: boolean; ungueltig: boolean } {
  const liste = Array.isArray(roh) ? roh : roh && typeof roh === 'object' ? [roh] : null;
  if (!liste) return { ereignisse: [], zuViele: false, ungueltig: true };
  if (liste.length > EREIGNISSE_JE_AUFRUF) return { ereignisse: [], zuViele: true, ungueltig: false };
  const seen = new Set<string>(), raus: RmEreignis[] = [];
  for (const r of liste) { const e = ereignisAus(r, jetzt); if (e && !seen.has(e.s)) { seen.add(e.s); raus.push(e); } }
  return { ereignisse: raus, zuViele: false, ungueltig: false };
}

// ── Anmeldung ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const gleichZeitkonstant = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

/** Kopf prüfen: `Authorization: Bearer <t>` ODER `X-Make-Brevo-Token: <t>` (siehe Kopf der Datei). Zeitkonstant; Token ≥ 24 Zeichen. */
export function rueckmeldungTokenGueltig(kopf: { authorization?: string | null; eigen?: string | null }, token: string | null): boolean {
  if (!token || token.length < 24) return false;
  const bearer = /^Bearer\s+(\S{1,400})$/i.exec((kopf.authorization ?? '').trim())?.[1];
  const eigen = /^\S{1,400}$/.test((kopf.eigen ?? '').trim()) ? (kopf.eigen ?? '').trim() : undefined;
  // Beide prüfen (keine Abkürzung) — die Laufzeit verrät nicht, welcher Kopf da war.
  const a = bearer ? gleichZeitkonstant(bearer, token) : false;
  const b = eigen ? gleichZeitkonstant(eigen, token) : false;
  return a || b;
}

// ── Zuordnung Adresse → Kontakt ───────────────────────────────────────────────────────────────────────────────────────────────

/** Adresse → Kontakt-Kennungen über ALLE Adressen der Kartei (`alleAdressen`). Sammeladressen (info@, team@ …) nie — sie gehören keiner Person. */
export function adressIndex(kontakte: readonly Kontakt[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const k of kontakte) {
    if (!k || typeof k.id !== 'string') continue;
    for (const a of alleAdressen(k)) {
      if (istSammelAdresse(a)) continue;
      const l = m.get(a); if (l) { if (!l.includes(k.id)) l.push(k.id); } else m.set(a, [k.id]);
    }
  }
  return m;
}

// ── Zähler-Bestand ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Eine Mail an einen Kontakt — nur Kennungen und Tage, nie Betreff/Link/Adresse. */
export interface RmMail {
  quelle: 't' | 'k';
  messageId?: string;
  kampagneId?: string;
  vorlageId?: string;
  kampagneName?: string;
  /** Tag des ersten Ereignisses zu dieser Mail (Berliner Tag). */
  tag: string;
  zugestellt?: string; geoeffnet?: string; geklickt?: string; hard?: string; spam?: string; abmeldung?: string; blockiert?: string;
  soft?: number;
}

export interface RmKontakt { mails: RmMail[]; letzte: string; letzteArt: RmArt }

export interface RueckmeldungStand {
  v: 1;
  /** Kontakt-Kennung → Mails (höchstens `MAILS_JE_KONTAKT`, jüngste zuerst). */
  kontakte: Record<string, RmKontakt>;
  /** Zähler je Art seit Beginn (nur Zahlen). */
  zaehler: Partial<Record<RmArt, number>>;
  /** Ereignisse ohne Kontakt (unbekannte Adresse, Sammeladresse, mehrdeutig) — nur gezählt. */
  ohneKontakt: number;
  letzteAm?: string;
  letzteArt?: RmArt;
  /** Schlüssel → Tag (Idempotenz, `GESEHEN_TAGE`). */
  gesehen: Record<string, string>;
}

export const MAILS_JE_KONTAKT = 30;
/** Brevo wiederholt höchstens ~11 h lang (10 min, 1 h, 2 h, 8 h) — 30 Tage sind reichlich. */
export const GESEHEN_TAGE = 30;
/** Löschfrist der Zähler je Kontakt (Mails älter als das fallen heraus). */
export const RUECKMELDUNG_TAGE = 365;

export const leererStand = (): RueckmeldungStand => ({ v: 1, kontakte: {}, zaehler: {}, ohneKontakt: 0, gesehen: {} });

export function standSaeubern(roh: unknown): RueckmeldungStand {
  const s = leererStand();
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return s;
  const o = roh as Partial<RueckmeldungStand>;
  if (o.kontakte && typeof o.kontakte === 'object') s.kontakte = { ...o.kontakte };
  if (o.zaehler && typeof o.zaehler === 'object') for (const a of RM_ARTEN) { const n = Number(o.zaehler[a]); if (Number.isFinite(n) && n > 0) s.zaehler[a] = Math.floor(n); }
  if (Number.isFinite(Number(o.ohneKontakt))) s.ohneKontakt = Math.max(0, Math.floor(Number(o.ohneKontakt)));
  if (typeof o.letzteAm === 'string') s.letzteAm = o.letzteAm;
  if (o.letzteArt && RM_ARTEN.includes(o.letzteArt)) s.letzteArt = o.letzteArt;
  if (o.gesehen && typeof o.gesehen === 'object') s.gesehen = { ...o.gesehen };
  return s;
}

const tagMinus = (tag: string, tage: number) => new Date(Date.parse(`${tag}T12:00:00Z`) - tage * 86_400_000).toISOString().slice(0, 10);

/** Alte Einträge fallen heraus: Schlüssel nach `GESEHEN_TAGE`, Mails nach `RUECKMELDUNG_TAGE`, Kontakte ohne Mails ganz. */
export function standAufraeumen(s: RueckmeldungStand, heute: string): RueckmeldungStand {
  const gGrenze = tagMinus(heute, GESEHEN_TAGE), mGrenze = tagMinus(heute, RUECKMELDUNG_TAGE);
  const gesehen: Record<string, string> = {};
  for (const [k, t] of Object.entries(s.gesehen)) if (t >= gGrenze) gesehen[k] = t;
  const kontakte: Record<string, RmKontakt> = {};
  for (const [id, k] of Object.entries(s.kontakte)) {
    const mails = (k.mails ?? []).filter(m => m.tag >= mGrenze);
    if (mails.length) kontakte[id] = { ...k, mails };
  }
  return { ...s, gesehen, kontakte };
}

/** Eine Kontakt-Kennung ganz herausnehmen (Art. 17). */
export function standOhneKontakt(s: RueckmeldungStand, id: string): RueckmeldungStand {
  if (!s.kontakte[id]) return s;
  const kontakte = { ...s.kontakte }; delete kontakte[id];
  return { ...s, kontakte };
}

const gleicheMail = (m: RmMail, e: RmEreignis) => (e.messageId ? m.messageId === e.messageId : !m.messageId && m.kampagneId === e.kampagneId);

/** Ein Ereignis in die Mails EINES Kontakts schreiben (je Mail und Art nur der erste Tag; Soft-Bounce zählt). */
function mailFortschreiben(k: RmKontakt | undefined, e: RmEreignis, tag: string): RmKontakt {
  const mails = [...(k?.mails ?? [])];
  let i = mails.findIndex(m => gleicheMail(m, e));
  if (i < 0) {
    mails.unshift({ quelle: e.quelle, tag, ...(e.messageId ? { messageId: e.messageId } : {}), ...(e.kampagneId ? { kampagneId: e.kampagneId } : {}),
      ...(e.vorlageId ? { vorlageId: e.vorlageId } : {}), ...(e.kampagneName ? { kampagneName: e.kampagneName } : {}) });
    i = 0;
  }
  const m = { ...mails[i] };
  if (e.art === 'soft') m.soft = (m.soft ?? 0) + 1;
  else if (!m[e.art]) m[e.art] = tag;
  mails[i] = m;
  return { mails: mails.slice(0, MAILS_JE_KONTAKT), letzte: tag, letzteArt: e.art };
}

/** Was der Server an der Kartei tun muss — rein aus Stand, Ereignissen und Kartei berechnet. */
// ── Belege (Angebot, Vertrag) — P4, 14.11. ────────────────────────────────────────────────────────────────────────────────────
// Kevin 14.11.: „keine Daten dürfen ins Leere laufen“. Eine Rückmeldung zu einer Beleg-Mail findet ihren Beleg über die message-id (primär; der
// Server legt beim Senden `versand.brevo.messageId` ab) und sonst über unseren Tag. Der Server baut den Index aus Angeboten und Verträgen.

export interface RmBeleg { art: BelegArt; id: string; kontaktId?: string; messageId?: string }
export interface RmBelegIndex { nachMessageId: ReadonlyMap<string, RmBeleg>; nachKennung: ReadonlyMap<string, RmBeleg> }

/** message-id ohne spitze Klammern — Brevo liefert sie beim Senden mit, im Webhook mal mit, mal ohne (ANNAHME aus den Beispielen der Doku). */
export const messageIdNorm = (m: string): string => m.trim().replace(/^<|>$/g, '');

export function belegIndex(belege: readonly RmBeleg[]): RmBelegIndex {
  const nachMessageId = new Map<string, RmBeleg>(), nachKennung = new Map<string, RmBeleg>();
  for (const b of belege) {
    nachKennung.set(`${b.art}:${b.id}`, b);
    if (b.messageId) nachMessageId.set(messageIdNorm(b.messageId), b);
  }
  return { nachMessageId, nachKennung };
}

/**
 * Der Beleg eines Ereignisses: message-id zuerst, dann unser Tag. Ohne Index (der Server konnte ihn nicht laden) gilt der Tag allein; mit Index nur,
 * was es dort gibt — ein gelöschter Beleg ist keiner (das Ereignis läuft dann wie jedes andere, notfalls in die Liste „ohne Kontakt“).
 */
export function belegFuer(e: Pick<RmEreignis, 'messageId' | 'beleg'>, idx: RmBelegIndex | null | undefined): RmBeleg | null {
  if (idx && e.messageId) { const b = idx.nachMessageId.get(messageIdNorm(e.messageId)); if (b) return b; }
  if (!e.beleg) return null;
  if (!idx) return { art: e.beleg.art, id: e.beleg.id };
  return idx.nachKennung.get(`${e.beleg.art}:${e.beleg.id}`) ?? null;
}

const BELEG_RUECK: Partial<Record<RmArt, BelegRueckArt>> = { zugestellt: 'zugestellt', geoeffnet: 'geoeffnet', geklickt: 'geklickt', soft: 'soft', hard: 'hard', blockiert: 'blockiert', spam: 'spam', abmeldung: 'abmeldung' };

/** Eine Rückmeldung für einen Beleg (Nacharbeit `belege`). `messageId` = die der Rückmeldung (der Server prüft, ob sie zur zuletzt gesendeten passt). */
export interface RmBelegRueck { art: BelegArt; id: string; messageId?: string; ereignis: BelegRueckArt; am: string }

export interface RmWirkung {
  stand: RueckmeldungStand;
  /** Kontakte, die eine Werbesperre bekommen (Abmeldung/Spam) — auch Art.-18-Personen (die Sperre ist das EINZIGE, was sie bekommen). */
  sperren: { id: string; art: 'spam' | 'abmeldung' }[];
  /** Kontakte, deren Adresse unzustellbar ist (Hard-Bounce, „blockiert“ ohne Abmeldung) — JEDER Kontakt mit dieser Adresse (14.11., M2), nie Art.-18-Personen. */
  unzustellbar: { id: string; adresse: string }[];
  /** Kontakte, an die wieder zugestellt wurde (Vermerk „unzustellbar“ für diese Adresse fällt weg). */
  wiederZugestellt: { id: string; adresse: string }[];
  /** Adressen mit Abmeldung/Spam (für die Werbesperre einer Firma mit genau dieser Adresse). Nur im Speicher, nie gespeichert/geloggt. */
  sperrAdressen: string[];
  /**
   * Abmeldung/Spam (bzw. „blockiert, weil abgemeldet“) an eine Adresse OHNE Kontakt (14.11., H1): sie kommt über die Adresse auf die Sperrliste —
   * ein späterer Import, ein Formular oder Netzwerken legt sie dann nicht werblich neu an. Sammeladressen nie (sie gehören keiner Person). Nur im Speicher.
   */
  sperrOhneKontakt: string[];
  /**
   * Ereignisse, die keinem Kontakt zugeordnet werden konnten (keiner oder mehrere tragen die Adresse; 14.11., N1) — der Server legt sie maskiert
   * in `brevo-unzugeordnet` ab (Liste in der Brevo-Karte). `adresse` nur im Speicher.
   */
  unzugeordnet: { adresse: string; art: RmArt; am: string; mehrdeutig: boolean }[];
  /** Ereignis zu einer Vorlage an genau einem Kontakt (14.11., M7): klärt eine Aktivität „Vorlage gesendet? unklar“ derselben Vorlage. */
  unklarGeklaert: { id: string; vorlageId: string; art: RmArt; am: string }[];
  /** Verarbeitete Schlüssel (auch die ohne Wirkung) — werden aus der Eingangs-Schlange genommen. */
  erledigt: string[];
  /**
   * Spur an der Aktivität der gesendeten Mail (`Aktivitaet.brevo: BrevoMailSpur`, `mailEreignisAnhaengen` in lib/brevo/vorlagen.ts): je Ereignis MIT
   * message-id an genau einem (nicht eingeschränkten) Kontakt — Kontakt-Kennung, message-id, Art, Berliner Tag. Angewendet in ./rueckmeldung-server.ts.
   */
  spuren: { id: string; messageId: string; art: RmArt; am: string }[];
  /**
   * Rückmeldungen zur Zustellung je message-id — UNABHÄNGIG vom Kontakt (eine Newsletter-Anmeldung hat meist noch keinen): für den Rückläufer der
   * Bestätigungsmail an der Newsletter-Anmeldung (`NewsletterAnmeldung.mailBrevo` → `mailZurueck`, lib/newsletter/regeln.ts `ruecklaeuferAnwenden`).
   * `adresse` nur im Speicher, nie gespeichert/geloggt — die Anmeldung muss genau diese Adresse tragen.
   */
  zustellung: { messageId: string; adresse: string; art: 'hard' | 'blockiert' | 'soft' | 'zugestellt'; am: string }[];
  /**
   * Hard-Bounce bzw. Zustellung an eine Adresse OHNE Kontakt (auch Sammeladresse wie info@) — der Server prüft, ob eine Firma genau diese Adresse
   * trägt, und setzt sie in die „ungültig“-Liste des Kampagnen-Motors bzw. nimmt sie heraus (14.11.). Je Adresse der letzte Stand; nur im Speicher.
   */
  ohneKontaktZustellung: { adresse: string; art: 'hard' | 'zugestellt' }[];
  /** Rückmeldungen zu Beleg-Mails (Angebot, Vertrag; P4) — der Server trägt sie am Beleg ein und legt bei „kam nicht an“ EIN Follow-up an. */
  belege: RmBelegRueck[];
}

const ZUSTELLUNG: readonly RmArt[] = ['hard', 'blockiert', 'soft', 'zugestellt'];

/**
 * Ereignisse anwenden. Regeln:
 *  · schon gesehen (Schlüssel) → nichts (Brevo wiederholt);
 *  · Adresse trifft keinen Kontakt bzw. ist eine Sammeladresse → nur `ohneKontakt` zählen (bei Abmeldung/Spam merkt der Server die Adresse für
 *    die Firmen-Werbesperre — wie der Abmeldelink);
 *  · Abmeldung/Spam (auch „blockiert, weil abgemeldet“, M3) → Werbesperre für JEDEN Kontakt mit dieser Adresse (auch bei mehreren Treffern, auch bei
 *    Art. 18); ohne Kontakt → Sperrliste über die Adresse (H1);
 *  · Zähler je Kontakt nur bei GENAU einem Treffer und nie für eine eingeschränkte Person (Art. 18: nichts außer der Sperre);
 *  · Hard-Bounce bzw. „blockiert“ ohne Abmeldung → „unzustellbar“ an JEDEM Kontakt mit dieser Adresse (M2; nicht Art. 18); Zustellung danach hebt
 *    es für diese Adresse auf (ebenso an jedem);
 *  · kein oder mehrere Treffer → zusätzlich in `unzugeordnet` (N1).
 */
export function rueckmeldungAnwenden(stand: RueckmeldungStand, ereignisse: readonly RmEreignis[], kontakte: readonly Kontakt[], tagVon: (ms: number) => string, jetztIso: string, belegIdx?: RmBelegIndex | null): RmWirkung {
  const idx = adressIndex(kontakte);
  const nachId = new Map(kontakte.map(k => [k.id, k] as const));
  const s: RueckmeldungStand = { ...stand, kontakte: { ...stand.kontakte }, zaehler: { ...stand.zaehler }, gesehen: { ...stand.gesehen } };
  const sperren = new Map<string, 'spam' | 'abmeldung'>();
  // Schlüssel `id|adresse` — ein Kontakt kann mit zwei Adressen zurückkommen; der jüngste Stand je Paar gilt.
  const unzustellbar = new Map<string, { id: string; adresse: string }>(), wieder = new Map<string, { id: string; adresse: string }>();
  const sperrAdressen = new Set<string>(), sperrOhneKontakt = new Set<string>(), erledigt: string[] = [];
  const spuren: RmWirkung['spuren'] = [];
  const zustellung: RmWirkung['zustellung'] = [];
  const unzugeordnet: RmWirkung['unzugeordnet'] = [];
  const unklarGeklaert: RmWirkung['unklarGeklaert'] = [];
  const ohneKontaktZustellung = new Map<string, 'hard' | 'zugestellt'>();
  const belege: RmBelegRueck[] = [];
  for (const e of [...ereignisse].sort((a, b) => a.ts - b.ts)) {
    erledigt.push(e.s);
    if (s.gesehen[e.s]) continue;
    const tag = tagVon(e.ts);
    if (e.messageId && ZUSTELLUNG.includes(e.art)) zustellung.push({ messageId: e.messageId, adresse: e.adresse, art: e.art as RmWirkung['zustellung'][number]['art'], am: tag });
    s.gesehen[e.s] = tag;
    s.zaehler[e.art] = (s.zaehler[e.art] ?? 0) + 1;
    s.letzteAm = jetztIso; s.letzteArt = e.art;
    const sammel = istSammelAdresse(e.adresse);
    const treffer = sammel ? [] : (idx.get(e.adresse) ?? []);
    const sperrt = e.art === 'spam' || e.art === 'abmeldung' || (e.art === 'blockiert' && e.sperrt === true);
    const unzustellbarArt = e.art === 'hard' || (e.art === 'blockiert' && !e.sperrt);
    if (sperrt) {
      sperrAdressen.add(e.adresse);
      const art: 'spam' | 'abmeldung' = e.art === 'spam' ? 'spam' : 'abmeldung';
      for (const id of treffer) if (!sperren.has(id)) sperren.set(id, art);
      if (!treffer.length && !sammel) sperrOhneKontakt.add(e.adresse);
    }
    if (!treffer.length && (unzustellbarArt || e.art === 'zugestellt')) {
      const a = e.art === 'zugestellt' ? 'zugestellt' as const : 'hard' as const;
      ohneKontaktZustellung.delete(e.adresse); ohneKontaktZustellung.set(e.adresse, a);
    }
    // Rückläufer und Zustellung an JEDEM Kontakt mit dieser Adresse (M2) — die Adresse ist unzustellbar, egal wem sie gehört.
    for (const id of treffer) {
      const k = nachId.get(id);
      if (!k || k.eingeschraenkt) continue;
      const key = `${id}|${e.adresse}`;
      if (unzustellbarArt) { unzustellbar.set(key, { id, adresse: e.adresse }); wieder.delete(key); }
      if (e.art === 'zugestellt' && ((k.mailUnzustellbar ?? []).some(u => u.adresse === e.adresse) || unzustellbar.has(key))) { wieder.set(key, { id, adresse: e.adresse }); unzustellbar.delete(key); }
    }
    // Beleg-Mail (P4): die Rückmeldung gehört zu unserem Angebot bzw. Vertrag — sie läuft nie ins Leere. Trägt die Adresse mehrere Kontakte und ist
    // der Empfänger des Belegs darunter, gilt er (nur für Zähler und Spur; Rückläufer und Sperre gelten oben schon an jedem Kontakt der Adresse).
    const beleg = belegFuer(e, belegIdx);
    const belegArt = beleg ? (e.art === 'blockiert' && e.sperrt ? 'abmeldung' : BELEG_RUECK[e.art]) : undefined;
    if (beleg && belegArt) belege.push({ art: beleg.art, id: beleg.id, ...(e.messageId ? { messageId: e.messageId } : {}), ereignis: belegArt, am: tag });
    const einer = treffer.length === 1 ? treffer[0] : beleg?.kontaktId && treffer.includes(beleg.kontaktId) ? beleg.kontaktId : null;
    if (!einer) {
      s.ohneKontakt++;
      // Mit Beleg steht die Rückmeldung am Beleg (nicht in der Liste „ohne Kontakt“) — ohne Beleg und ohne eindeutigen Kontakt in die Liste (N1).
      if (!beleg) unzugeordnet.push({ adresse: e.adresse, art: e.art, am: tag, mehrdeutig: treffer.length > 1 });
      continue;
    }
    const id = einer, k = nachId.get(id);
    if (!k || k.eingeschraenkt) continue;
    s.kontakte[id] = mailFortschreiben(s.kontakte[id], e, tag);
    if (e.messageId) spuren.push({ id, messageId: e.messageId, art: e.art, am: tag });
    if (e.vorlageId && e.quelle === 't') unklarGeklaert.push({ id, vorlageId: e.vorlageId, art: e.art, am: tag });
  }
  return {
    stand: s,
    sperren: [...sperren].map(([id, art]) => ({ id, art })),
    unzustellbar: [...unzustellbar.values()],
    wiederZugestellt: [...wieder.values()],
    sperrAdressen: [...sperrAdressen],
    sperrOhneKontakt: [...sperrOhneKontakt],
    unzugeordnet,
    unklarGeklaert,
    erledigt,
    spuren,
    zustellung,
    ohneKontaktZustellung: [...ohneKontaktZustellung].map(([adresse, art]) => ({ adresse, art })),
    belege,
  };
}

// ── Wirkung an EINEM Kontakt (rein) ───────────────────────────────────────────────────────────────────────────────────────────

const SPERR_GRUND: Record<'spam' | 'abmeldung', string> = {
  abmeldung: 'Abmeldung über Brevo (Widerspruch, Art. 21)',
  spam: 'Spam-Beschwerde über Brevo (Widerspruch, Art. 21)',
};

/**
 * Werbesperre aus Brevo. Eingeschränkte Person (Art. 18): NUR das Feld `werbesperre` — kein Widerruf, kein Verlauf, nichts sonst an der Akte.
 * Sonst wie der Abmeldelink (lib/datenschutz/abmelden-server.ts): Werbe-Einwilligungen widerrufen, Wiedervorlage/nächster Schritt weg,
 * EINE System-Zeile im Verlauf. Schon gesperrt und nichts offen → derselbe Wert (idempotent).
 */
export function sperreAusBrevo(k: Kontakt, art: 'spam' | 'abmeldung', heute: string, jetztIso: string, abmeldung: (k: Kontakt, heute: string, jetzt: string, o: { grund: string; quelle: string; text: string }) => Kontakt): Kontakt {
  if (k.eingeschraenkt) return k.werbesperre ? k : { ...k, werbesperre: { seit: heute, grund: SPERR_GRUND[art] } };
  return abmeldung(k, heute, jetztIso, {
    grund: SPERR_GRUND[art], quelle: 'brevo',
    text: art === 'spam' ? 'Spam-Beschwerde über Brevo — Werbesperre (Art. 21), Werbe-Einwilligungen widerrufen' : 'Über Brevo abgemeldet — Werbewiderspruch (Art. 21), Werbe-Einwilligungen widerrufen',
  });
}

/** Hard-Bounce: Adresse als unzustellbar vermerken (+ EINE System-Zeile ohne Adresse). Schon vermerkt → derselbe Wert. */
export function unzustellbarSetzen(k: Kontakt, adresse: string, heute: string, jetztIso: string): Kontakt {
  if (k.eingeschraenkt) return k;
  const l = k.mailUnzustellbar ?? [];
  if (l.some(u => u.adresse === adresse)) return k;
  const haupt = adresseNorm(k.email) === adresse;
  return {
    ...k, mailUnzustellbar: [...l, { adresse, seit: heute }],
    aktivitaeten: [...(k.aktivitaeten ?? []), { am: jetztIso, art: 'system' as const, von: 'system', text: `E-Mail kam als unzustellbar zurück (${haupt ? 'Hauptadresse' : 'weitere Adresse'}) — Adresse prüfen` }],
  };
}

/** Wieder zugestellt: den Vermerk für diese Adresse entfernen (ohne Verlauf). */
export function unzustellbarAufheben(k: Kontakt, adresse: string): Kontakt {
  const l = k.mailUnzustellbar ?? [];
  if (!l.some(u => u.adresse === adresse)) return k;
  const rest = l.filter(u => u.adresse !== adresse);
  const { mailUnzustellbar: _m, ...ohne } = k;
  return rest.length ? { ...k, mailUnzustellbar: rest } : (ohne as Kontakt);
}

/** Ist die Hauptadresse als unzustellbar vermerkt? (für die Kanal-Ampel) — client-sicher in lib/crm/ruecklaeufer.ts. */
export { hauptUnzustellbar } from '@/lib/crm/ruecklaeufer';

// ── Lesen für die Akte ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Der Stand der Mails eines Kontakts (jüngste zuerst) — mit `messageId` nur genau diese Mail (Haken für die Aktivität mit Brevo-messageId). */
export function mailStandFuer(s: RueckmeldungStand, kontaktId: string, messageId?: string): MailStand[] {
  const mails = s.kontakte[kontaktId]?.mails ?? [];
  const norm = (x?: string) => (x ?? '').replace(/^<|>$/g, '');
  return mails.filter(m => !messageId || norm(m.messageId) === norm(messageId)).map(m => ({
    tag: m.tag, quelle: m.quelle,
    ...(m.kampagneName ? { kampagneName: m.kampagneName } : {}), ...(m.messageId ? { messageId: m.messageId } : {}), ...(m.vorlageId ? { vorlageId: m.vorlageId } : {}),
    stufen: [
      ...(m.zugestellt ? ['zugestellt'] : []), ...(m.geoeffnet ? ['geöffnet'] : []), ...(m.geklickt ? ['geklickt'] : []),
      // „verzögert“ (Soft-Bounce) zeigt die Akte nicht mehr (Kevin 14.11.) — Brevo stellt meist doch zu; `m.soft` bleibt im Bestand (Zähler).
      ...(m.hard ? ['unzustellbar'] : []), ...(m.blockiert ? ['blockiert'] : []),
      ...(m.spam ? ['Spam gemeldet'] : []), ...(m.abmeldung ? ['abgemeldet'] : []),
    ],
  }));
}

/** Zähler für Karte und HOI (nur Zahlen). */
export function rueckmeldungZaehler(s: RueckmeldungStand): { zaehler: Partial<Record<RmArt, number>>; kontakte: number; ohneKontakt: number; letzteAm: string | null; letzteArt: RmArt | null } {
  return { zaehler: { ...s.zaehler }, kontakte: Object.keys(s.kontakte).length, ohneKontakt: s.ohneKontakt, letzteAm: s.letzteAm ?? null, letzteArt: s.letzteArt ?? null };
}

// ── Nacharbeit nach dem Abarbeiten (14.11., M1) ───────────────────────────────────────────────────────────────────────────────
// Was NACH der Sperre des Zähler-Bestands geschieht (Sperrliste, Firmen-Werbesperre, Firmen-Rückläufer, Liste „ohne Kontakt“), darf nicht ins
// Leere laufen: es steht als Nacharbeit in der Eingangs-Schlange (verschlüsselt, wie die Ereignisse selbst), BEVOR die Ereignisse dort fallen.
// Gelingt ein Schritt, fällt er heraus; scheitert er, bleibt er für den nächsten Lauf (Takt) und der Head of IT meldet ihn.

export const NACHARBEIT_SCHRITTE = ['sperrKontakte', 'sperrAdressen', 'firmenSperren', 'firmenZustellung', 'unzugeordnet', 'unklarKlaeren', 'belege'] as const;
export type NacharbeitSchritt = typeof NACHARBEIT_SCHRITTE[number];

export interface RmNacharbeit {
  /** Kontakt-Kennungen mit neuer Werbesperre → Sperrliste (Merkmale liest der Lauf frisch aus der Kartei). */
  sperrKontakte?: string[];
  /** Adressen ohne Kontakt mit Abmeldung/Spam → Sperrliste über die Adresse (H1). */
  sperrAdressen?: string[];
  /** Adressen mit Abmeldung/Spam → Werbesperre einer Firma mit genau dieser Adresse. */
  firmenSperren?: string[];
  /** Rückläufer/Zustellung an eine Adresse ohne Kontakt → „ungültig“-Liste des Kampagnen-Motors. */
  firmenZustellung?: { adresse: string; art: 'hard' | 'zugestellt' }[];
  /** Ereignisse ohne (eindeutigen) Kontakt → `brevo-unzugeordnet` (maskiert). */
  unzugeordnet?: RmWirkung['unzugeordnet'];
  /** Ereignisse, die eine Aktivität „Vorlage gesendet? unklar“ klären (M7). */
  unklarKlaeren?: RmWirkung['unklarGeklaert'];
  /** Rückmeldungen zu Beleg-Mails → Stand am Angebot/Vertrag, bei „kam nicht an“ EIN Follow-up `fu-bb-<beleg>` (P4). */
  belege?: RmBelegRueck[];
  /** Fehlversuche bisher (0 = noch nicht versucht). */
  versuche: number;
  /** Seit wann etwas offen ist (ISO). */
  seit: string;
  letzterVersuch?: string;
}

const BELEG_RUECK_ARTEN: readonly BelegRueckArt[] = ['zugestellt', 'geoeffnet', 'geklickt', 'soft', 'hard', 'blockiert', 'spam', 'abmeldung'];
const eindeutig = <T,>(l: readonly T[], key: (x: T) => string): T[] => { const m = new Map<string, T>(); for (const x of l) m.set(key(x), x); return [...m.values()]; };

/** Neue Nacharbeit aus einer Wirkung (nur, was es zu tun gibt) — `null`, wenn nichts. */
export function nacharbeitAus(w: Pick<RmWirkung, 'sperrOhneKontakt' | 'sperrAdressen' | 'ohneKontaktZustellung' | 'unzugeordnet' | 'unklarGeklaert'> & { belege?: RmWirkung['belege'] }, sperrKontakte: readonly string[], jetztIso: string): RmNacharbeit | null {
  const n: RmNacharbeit = {
    ...(sperrKontakte.length ? { sperrKontakte: [...new Set(sperrKontakte)] } : {}),
    ...(w.sperrOhneKontakt.length ? { sperrAdressen: [...new Set(w.sperrOhneKontakt)] } : {}),
    ...(w.sperrAdressen.length ? { firmenSperren: [...new Set(w.sperrAdressen)] } : {}),
    ...(w.ohneKontaktZustellung.length ? { firmenZustellung: [...w.ohneKontaktZustellung] } : {}),
    ...(w.unzugeordnet.length ? { unzugeordnet: [...w.unzugeordnet] } : {}),
    ...(w.unklarGeklaert.length ? { unklarKlaeren: [...w.unklarGeklaert] } : {}),
    ...(w.belege?.length ? { belege: [...w.belege] } : {}),
    versuche: 0, seit: jetztIso,
  };
  return nacharbeitAnzahl(n) ? n : null;
}

/** Zwei Nacharbeiten vereinen (ohne Doppelte; bei der Firmen-Zustellung gilt je Adresse der jüngere Stand). */
export function nacharbeitVereinen(alt: RmNacharbeit | null | undefined, neu: RmNacharbeit | null | undefined): RmNacharbeit | null {
  if (!alt) return neu ?? null;
  if (!neu) return alt;
  const l = <K extends NacharbeitSchritt>(k: K) => [...((alt[k] ?? []) as unknown[]), ...((neu[k] ?? []) as unknown[])];
  const out: RmNacharbeit = {
    sperrKontakte: [...new Set(l('sperrKontakte') as string[])],
    sperrAdressen: [...new Set(l('sperrAdressen') as string[])],
    firmenSperren: [...new Set(l('firmenSperren') as string[])],
    firmenZustellung: eindeutig(l('firmenZustellung') as NonNullable<RmNacharbeit['firmenZustellung']>, x => x.adresse),
    unzugeordnet: eindeutig(l('unzugeordnet') as RmWirkung['unzugeordnet'], x => `${x.adresse}|${x.art}|${x.am}|${x.mehrdeutig}`),
    unklarKlaeren: eindeutig(l('unklarKlaeren') as RmWirkung['unklarGeklaert'], x => `${x.id}|${x.vorlageId}|${x.art}|${x.am}`),
    belege: eindeutig(l('belege') as RmBelegRueck[], x => `${x.art}|${x.id}|${x.messageId ?? ''}|${x.ereignis}|${x.am}`),
    versuche: alt.versuche, seit: alt.seit < neu.seit ? alt.seit : neu.seit,
    ...(alt.letzterVersuch ? { letzterVersuch: alt.letzterVersuch } : {}),
  };
  for (const k of NACHARBEIT_SCHRITTE) if (!(out[k] as unknown[] | undefined)?.length) delete out[k];
  return out;
}

/** Erledigte Schritte herausnehmen. Bleibt etwas, zählt der Fehlversuch; ohne Rest → null. */
export function nacharbeitOhne(n: RmNacharbeit | null | undefined, erledigt: ReadonlySet<NacharbeitSchritt>, jetztIso: string): RmNacharbeit | null {
  if (!n) return null;
  const out: RmNacharbeit = { ...n };
  for (const k of NACHARBEIT_SCHRITTE) if (erledigt.has(k)) delete out[k];
  if (!nacharbeitAnzahl(out)) return null;
  return { ...out, versuche: n.versuche + 1, letzterVersuch: jetztIso };
}

export const nacharbeitAnzahl = (n: RmNacharbeit | null | undefined): number =>
  n ? NACHARBEIT_SCHRITTE.reduce((s, k) => s + ((n[k] as unknown[] | undefined)?.length ?? 0), 0) : 0;

/** Säubern beim Lesen (Form; unbekannte Felder fallen weg). */
export function nacharbeitSaeubern(roh: unknown): RmNacharbeit | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const o = roh as Record<string, unknown>;
  const texte = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 254) : []);
  const objekte = <T,>(v: unknown, ok: (x: Record<string, unknown>) => boolean) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && ok(x as Record<string, unknown>)) as T[] : []);
  const n: RmNacharbeit = {
    sperrKontakte: texte(o.sperrKontakte), sperrAdressen: texte(o.sperrAdressen), firmenSperren: texte(o.firmenSperren),
    firmenZustellung: objekte(o.firmenZustellung, x => typeof x.adresse === 'string' && (x.art === 'hard' || x.art === 'zugestellt')),
    unzugeordnet: objekte(o.unzugeordnet, x => typeof x.adresse === 'string' && RM_ARTEN.includes(x.art as RmArt) && typeof x.am === 'string'),
    unklarKlaeren: objekte(o.unklarKlaeren, x => typeof x.id === 'string' && typeof x.vorlageId === 'string' && RM_ARTEN.includes(x.art as RmArt) && typeof x.am === 'string'),
    belege: objekte<RmBelegRueck>(o.belege, x => (x.art === 'angebot' || x.art === 'vertrag') && typeof x.id === 'string' && /^[a-z0-9][a-z0-9-]{2,79}$/.test(x.id)
      && (x.messageId === undefined || (typeof x.messageId === 'string' && MESSAGE_ID.test(x.messageId))) && BELEG_RUECK_ARTEN.includes(x.ereignis as BelegRueckArt) && typeof x.am === 'string'),
    versuche: Number.isFinite(Number(o.versuche)) ? Math.max(0, Math.floor(Number(o.versuche))) : 0,
    seit: typeof o.seit === 'string' ? o.seit : new Date(0).toISOString(),
    ...(typeof o.letzterVersuch === 'string' ? { letzterVersuch: o.letzterVersuch } : {}),
  };
  for (const k of NACHARBEIT_SCHRITTE) if (!(n[k] as unknown[] | undefined)?.length) delete n[k];
  return nacharbeitAnzahl(n) ? n : null;
}
