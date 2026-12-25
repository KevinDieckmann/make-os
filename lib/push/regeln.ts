// ─── Push aufs Handy · Regeln (rein, client-sicher, getestet; 18.12., Vision Control als Handy-App) ─────────────────────────────────
// Web-Push läuft über die Push-Dienste der Browser-Hersteller (Drittland möglich) — deshalb gelten die Telegram-Regeln
// (lib/datenschutz/telegram-text.ts): NUR neutrale Hinweise ohne Werte, Beträge, Namen; der Inhalt steht allein in MAKE OS.
//   · Text und Ziel sind FEST je Art (`pushFuerMeldung`) — nie der Titel einer Meldung, nie ihr Link (der trägt Kennungen).
//   · Nur Arten aus `PUSH_ARTEN`: Manni/Freigaben/Berichte. Gesundheit, Familie und alles Private gehen nie als Push hinaus.
//   · Abo je Person und Gerät (`push-abos--<person>`); die Adresse des Abos muss zu einem bekannten Push-Dienst gehören
//     (`endpunktErlaubt` — sonst könnte ein Abo den Server an eine beliebige Adresse senden lassen).
// Nichts hier liest die Umgebung oder die Platte.

/** Höchstens so viele Geräte je Person — darüber 413 mit Text, nie still das älteste verdrängt. */
export const MAX_ABOS = 10;
/** Körper der Route: ein Abo ist klein. */
export const PUSH_KOERPER_BYTES = 8 * 1024;

export interface PushAbo {
  /** `pa-<uuid>` (neueKennung). */
  id: string;
  endpoint: string;
  /** Öffentlicher Schlüssel des Geräts (P-256, unkomprimiert, base64url) und sein Geheimnis — nie in Antworten. */
  p256dh: string;
  auth: string;
  /** Grobe Geräte-Art aus einer festen Liste — nie der User-Agent. */
  geraet: PushGeraet;
  angelegt: string;
}
export interface PushBestand { abos: PushAbo[] }
export type PushGeraet = 'handy' | 'tablet' | 'rechner';
export const PUSH_GERAET_LABEL: Record<PushGeraet, string> = { handy: 'Handy', tablet: 'Tablet', rechner: 'Rechner' };
const istGeraet = (v: unknown): v is PushGeraet => v === 'handy' || v === 'tablet' || v === 'rechner';

/** Bestand je Person — IMMER mit Suffix. */
export const PUSH_PERSON = /^[a-z0-9-]{1,40}$/;
export function pushAbosName(person: string): string {
  if (!PUSH_PERSON.test(person)) throw new Error('[push] Person ungültig');
  return `push-abos--${person}`;
}

/** Die Push-Dienste der Browser-Hersteller: Chrome/Edge/Android (FCM), Firefox (Mozilla), Safari/iOS (Apple), Windows (WNS). */
const DIENST_HOSTS: readonly RegExp[] = [
  /^fcm\.googleapis\.com$/,
  /^[a-z0-9-]+\.push\.services\.mozilla\.com$/,
  /^[a-z0-9-]+\.push\.apple\.com$/,
  /^[a-z0-9-]+\.notify\.windows\.com$/,
];

/** Gehört die Adresse zu einem bekannten Push-Dienst? Nur https, Standard-Port, ohne Zugangsdaten. */
export function endpunktErlaubt(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length > 1024) return false;
  let u: URL;
  try { u = new URL(endpoint); } catch { return false; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
  return DIENST_HOSTS.some(h => h.test(u.hostname.toLowerCase()));
}

const B64URL = /^[A-Za-z0-9_-]+$/;
/** Länge der dekodierten Bytes eines base64url-Texts (ohne Füllzeichen). */
const b64Bytes = (s: string) => Math.floor((s.length * 3) / 4);

export type AboEingabe = { ok: true; abo: Pick<PushAbo, 'endpoint' | 'p256dh' | 'auth' | 'geraet'> } | { ok: false; status: number; fehler: string };

/** Ein Abo aus dem Browser prüfen (`PushSubscription.toJSON()` + Geräte-Art) — nie etwas zurechtbiegen: passt es nicht, 400 mit Text. */
export function aboAus(roh: unknown, geraet: unknown): AboEingabe {
  const o = roh && typeof roh === 'object' ? roh as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } : {};
  if (!endpunktErlaubt(o.endpoint)) return { ok: false, status: 400, fehler: 'Dieses Gerät meldet keinen bekannten Push-Dienst. Nichts gespeichert.' };
  const p = o.keys?.p256dh, a = o.keys?.auth;
  if (typeof p !== 'string' || !B64URL.test(p) || b64Bytes(p) !== 65) return { ok: false, status: 400, fehler: 'Der Schlüssel des Geräts ist ungültig. Nichts gespeichert.' };
  if (typeof a !== 'string' || !B64URL.test(a) || b64Bytes(a) !== 16) return { ok: false, status: 400, fehler: 'Das Geheimnis des Geräts ist ungültig. Nichts gespeichert.' };
  return { ok: true, abo: { endpoint: o.endpoint, p256dh: p, auth: a, geraet: istGeraet(geraet) ? geraet : 'rechner' } };
}

/** Bestand von der Platte säubern (unlesbare Einträge fallen heraus — sie ließen sich ohnehin nicht beliefern). */
export function bestandSaeubern(roh: unknown): PushBestand {
  const l = roh && typeof roh === 'object' && Array.isArray((roh as PushBestand).abos) ? (roh as PushBestand).abos : [];
  return { abos: l.filter(x => x && typeof x.id === 'string' && endpunktErlaubt(x.endpoint) && typeof x.p256dh === 'string' && typeof x.auth === 'string' && typeof x.angelegt === 'string').map(x => ({ ...x, geraet: istGeraet(x.geraet) ? x.geraet : 'rechner' })) };
}

export type AboAenderung = { ok: true; bestand: PushBestand; neu: boolean } | { ok: false; status: number; fehler: string };

/** Ein Gerät einschalten: dieselbe Adresse ersetzt ihren Eintrag (Schlüssel können sich erneuern), ein neues Gerät kommt dazu — über `MAX_ABOS` 413. */
export function aboSetzen(b: PushBestand, abo: Pick<PushAbo, 'endpoint' | 'p256dh' | 'auth' | 'geraet'>, id: string, jetzt: string): AboAenderung {
  const i = b.abos.findIndex(x => x.endpoint === abo.endpoint);
  if (i >= 0) return { ok: true, neu: false, bestand: { abos: b.abos.map((x, j) => (j === i ? { ...x, ...abo } : x)) } };
  if (b.abos.length >= MAX_ABOS) return { ok: false, status: 413, fehler: `Push ist schon auf ${MAX_ABOS} Geräten an. Schalte erst eines aus. Nichts gespeichert.` };
  return { ok: true, neu: true, bestand: { abos: [...b.abos, { id, ...abo, angelegt: jetzt }] } };
}

/** Ein Gerät ausschalten — über seine Kennung oder seine Adresse. */
export function aboEntfernen(b: PushBestand, wahl: { id?: string; endpoint?: string }): { bestand: PushBestand; entfernt: number } {
  const bleibt = b.abos.filter(x => !((wahl.id && x.id === wahl.id) || (wahl.endpoint && x.endpoint === wahl.endpoint)));
  return { bestand: { abos: bleibt }, entfernt: b.abos.length - bleibt.length };
}

/** Was die Oberfläche über die eigenen Geräte erfährt: nie Adresse, Schlüssel oder Geheimnis. */
export interface AboSicht { id: string; geraet: PushGeraet; angelegt: string }
export const aboSicht = (a: PushAbo): AboSicht => ({ id: a.id, geraet: a.geraet, angelegt: a.angelegt });

// ── Texte: fest und neutral ────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface PushNachricht { titel: string; text: string; /** Immer ein Pfad in die App (`/os…`), nie mit Kennungen. */ link: string }

export const PUSH_FREIGABE: PushNachricht = { titel: 'MAKE OS', text: 'Eine Freigabe wartet.', link: '/os/stapel' };
export const PUSH_NACHRICHT: PushNachricht = { titel: 'MAKE OS', text: 'Eine neue Nachricht wartet.', link: '/os' };
export const PUSH_BERICHT: PushNachricht = { titel: 'MAKE OS', text: 'Ein Bericht liegt bereit.', link: '/os/manni?space=business' };
export const PUSH_PROZESS: PushNachricht = { titel: 'MAKE OS', text: 'Ein Prozess braucht dich.', link: '/os' };
export const PUSH_TEST: PushNachricht = { titel: 'MAKE OS', text: 'Push ist auf diesem Gerät an.', link: '/os/system/bedienung' };

/** Die Meldungs-Arten, die überhaupt einen Push auslösen. Alles andere — vor allem Gesundheit und Familie — nie. */
export const PUSH_ARTEN: readonly string[] = ['zoe', 'agenten', 'prozess'];

/**
 * Der Push zu einer Meldung der Glocke — oder null (kein Push). Liest NUR Art und Bezugs-Kennung der festen Runde; Titel, Link, Absender
 * und Bezug der Meldung gehen nie hinaus. Ruht die Meldung (Business-frei, Ruhezeit), kommt auch kein Push.
 */
export function pushFuerMeldung(m: { art: string; bezug?: { art: string; id: string }; freiBis?: string; ruheBis?: string }): PushNachricht | null {
  if (m.freiBis || m.ruheBis) return null;
  // Kennzahl-Wächter (25.12.): ein Privat-Wächter (`wp-…`) nie als Push (Privates nie aufs Sperr-Display).
  if (m.bezug?.art === 'waechter' && !m.bezug.id.startsWith('wb-')) return null;
  // Art `zoe`: mit Bezug auf eine Aufgabe hat der Assistent etwas zur Freigabe vorbereitet; ohne Bezug ist es eine Nachricht von ihm.
  if (m.art === 'zoe') return m.bezug?.art === 'aufgabe' ? PUSH_FREIGABE : PUSH_NACHRICHT;
  if (m.art === 'agenten') return PUSH_BERICHT;
  if (m.art === 'prozess') return m.bezug?.id === 'manni-runde' ? PUSH_BERICHT : PUSH_PROZESS;
  return null;
}

/** Prüft einen Push auf Inhalte, die dort nicht hingehören (für den Wächter): Ziffern, Beträge, Adressen, Anführungen, Kennungen im Link. */
export function pushInhalteFinden(n: PushNachricht): string[] {
  const funde: string[] = [];
  const t = `${n.titel} ${n.text}`;
  if (/\d/.test(t)) funde.push('zahl');
  if (/€|eur\b/i.test(t)) funde.push('betrag');
  if (/@/.test(t)) funde.push('adresse');
  if (/[„“"«»]/.test(t)) funde.push('zitat');
  if (!/^\/os(?:[/?#]|$)/.test(n.link) || /[0-9a-f]{8}-[0-9a-f]{4}/i.test(n.link)) funde.push('link');
  return funde;
}

/** Nur ein Pfad in die App darf geöffnet werden (auch der Worker prüft das noch einmal). */
export const pushLinkSicher = (link: unknown): string => (typeof link === 'string' && /^\/os(?:[/?#]|$)/.test(link) && !link.includes('//') ? link : '/os');
