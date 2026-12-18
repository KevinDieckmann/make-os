// ─── Web-Push · Schlüssel und Verschlüsselung (Server, nur node:crypto; 18.12.) ─────────────────────────────────────────────────────
// Keine neue Abhängigkeit: VAPID (RFC 8292: JWT mit ES256) und die Nachrichten-Verschlüsselung (RFC 8291 über RFC 8188 „aes128gcm“)
// stehen hier in wenigen Funktionen und sind im Test gegen einen Empfänger mit eigenem Schlüsselpaar geprüft (tests/manni-push.test.ts).
// Die VAPID-Schlüssel kommen NUR aus der Umgebung (`MAKE_OS_PUSH_PUBLIC`, `MAKE_OS_PUSH_PRIVATE`; erzeugen: scripts/push-schluessel.mjs) —
// nie im Code, nie im Log. Fehlen sie oder passen sie nicht zusammen, ist Push schlicht aus (`vapidAusUmgebung` → null).

import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign, type KeyObject } from 'node:crypto';

const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64url');
const aus64 = (s: string) => Buffer.from(s, 'base64url');

export interface Vapid { oeffentlich: string; privat: KeyObject }

/** Schlüsselpaar prüfen und laden: öffentlich = 65 Bytes (unkomprimierter P-256-Punkt), privat = 32 Bytes; beide base64url. null = nicht eingerichtet. */
export function vapidAus(oeffentlich: string | undefined, privat: string | undefined): Vapid | null {
  const o = (oeffentlich ?? '').trim(), p = (privat ?? '').trim();
  if (!o || !p || !/^[A-Za-z0-9_-]+$/.test(o) || !/^[A-Za-z0-9_-]+$/.test(p)) return null;
  const ob = aus64(o), pb = aus64(p);
  if (ob.length !== 65 || ob[0] !== 4 || pb.length !== 32) return null;
  try {
    // Passt der private zum öffentlichen Schlüssel? Sonst lehnte jeder Push-Dienst die Unterschrift ab — dann lieber ehrlich „nicht eingerichtet“.
    const e = createECDH('prime256v1');
    e.setPrivateKey(pb);
    if (!e.getPublicKey().equals(ob)) return null;
    const schluessel = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64(pb), x: b64(ob.subarray(1, 33)), y: b64(ob.subarray(33, 65)) }, format: 'jwk' });
    return { oeffentlich: b64(ob), privat: schluessel };
  } catch { return null; }
}

export const vapidAusUmgebung = (): Vapid | null => vapidAus(process.env.MAKE_OS_PUSH_PUBLIC, process.env.MAKE_OS_PUSH_PRIVATE);
/** Ist Push auf dieser Instanz eingerichtet? Ohne Schlüssel wird nichts versendet, und die Oberfläche sagt es. */
export const pushEingerichtet = (): boolean => vapidAusUmgebung() !== null;

/**
 * Kontakt für den Push-Dienst (Pflichtfeld `sub` im VAPID-JWT): `MAKE_OS_PUSH_KONTAKT` (mailto: oder https:), sonst die Adresse der Instanz —
 * nie eine feste Adresse im Code.
 */
export function vapidKontakt(): string | null {
  const k = (process.env.MAKE_OS_PUSH_KONTAKT ?? '').trim();
  if (/^(mailto:[^\s@]+@[^\s@]+|https:\/\/\S+)$/.test(k)) return k;
  const a = (process.env.MAKE_OS_ADRESSE ?? '').trim();
  return /^https:\/\/\S+$/.test(a) ? a : null;
}

/** `Authorization`-Kopf für einen Push-Dienst: JWT (ES256) für GENAU diesen Dienst (`aud` = sein Ursprung), 12 Stunden gültig. */
export function vapidKopf(v: Vapid, endpoint: string, kontakt: string, jetztMs = Date.now()): string {
  const kopf = b64(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const inhalt = b64(Buffer.from(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(jetztMs / 1000) + 12 * 3600, sub: kontakt })));
  const unterschrift = sign('sha256', Buffer.from(`${kopf}.${inhalt}`), { key: v.privat, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${kopf}.${inhalt}.${b64(unterschrift)}, k=${v.oeffentlich}`;
}

/**
 * Nachricht für EIN Gerät verschlüsseln (RFC 8291): flüchtiges Schlüsselpaar, ECDH mit dem Schlüssel des Geräts, HKDF mit seinem Geheimnis,
 * AES-128-GCM, ein Datensatz. Ergebnis = Körper der Anfrage (`Content-Encoding: aes128gcm`). Der Push-Dienst sieht den Inhalt nicht.
 */
export function pushVerschluesseln(klartext: Buffer, p256dh: string, auth: string): Buffer {
  const geraet = aus64(p256dh), geheimnis = aus64(auth);
  const wir = createECDH('prime256v1');
  const wirOeffentlich = wir.generateKeys();
  const gemeinsam = wir.computeSecret(geraet);
  const ikm = Buffer.from(hkdfSync('sha256', gemeinsam, geheimnis, Buffer.concat([Buffer.from('WebPush: info\0'), geraet, wirOeffentlich]), 32));
  const salz = randomBytes(16);
  const cek = Buffer.from(hkdfSync('sha256', ikm, salz, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salz, Buffer.from('Content-Encoding: nonce\0'), 12));
  const c = createCipheriv('aes-128-gcm', cek, nonce);
  // 0x02 = Ende des letzten (einzigen) Datensatzes.
  const geheim = Buffer.concat([c.update(Buffer.concat([klartext, Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const groesse = Buffer.alloc(4); groesse.writeUInt32BE(4096);
  return Buffer.concat([salz, groesse, Buffer.from([wirOeffentlich.length]), wirOeffentlich, geheim]);
}
