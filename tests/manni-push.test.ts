// ─── Push aufs Handy (18.12., Vision Control als Handy-App) ─────────────────────────────────────────────────────────────────────────
// Geprüft: neutrale Texte (nie Titel/Link/Absender einer Meldung, nie Privat-Arten), nur bekannte Push-Dienste (kein Abo an eine beliebige
// Adresse), Schlüssel nur aus der Umgebung (ohne Schlüssel kein Versand, die Route sagt es), Verschlüsselung gegen einen Empfänger mit eigenem
// Schlüsselpaar, VAPID-Unterschrift, die Route (nur eigene Abos, nie Adresse/Schlüssel in Antworten, Dienstweg ohne Person 403, fremder
// Haushalt 403, Grenzen), der Haken der Meldestelle, der Worker (nur push + Klick, kein fetch, kein Cache) und die Verdrahtung in den Registern.
// Erfundene Konten, eigener Datenordner, kein echter Versand (der Abruf ist eine Attrappe).
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { mkdtempSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto';
import {
  MAX_ABOS, PUSH_ARTEN, PUSH_BERICHT, PUSH_FREIGABE, PUSH_NACHRICHT, PUSH_PROZESS, PUSH_TEST, aboAus as aboPruefen, aboSetzen, aboSicht, endpunktErlaubt,
  pushFuerMeldung, pushInhalteFinden, pushLinkSicher, type PushBestand,
} from '@/lib/push/regeln';
import { pushVerschluesseln, vapidAus, vapidKopf } from '@/lib/push/krypto';
import { telegramInhalteFinden } from '@/lib/datenschutz/telegram-text';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-push-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-push';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.MAKE_OS_PUSH_PUBLIC;
delete process.env.MAKE_OS_PUSH_PRIVATE;
const wurzel = path.resolve(__dirname, '..');
const lies = (p: string) => readFileSync(path.join(wurzel, p), 'utf8');

/** Ein Schlüsselpaar wie aus scripts/push-schluessel.mjs — nur für diesen Test erzeugt. */
function paar() {
  const e = createECDH('prime256v1'); e.generateKeys();
  const d = e.getPrivateKey();
  return { oeffentlich: e.getPublicKey().toString('base64url'), privat: Buffer.concat([Buffer.alloc(32 - d.length), d]).toString('base64url') };
}
/** Ein Gerät (Empfänger): eigenes Schlüsselpaar + Geheimnis, wie es der Browser beim Abonnieren erzeugt. */
function geraet(host = 'fcm.googleapis.com') {
  const e = createECDH('prime256v1'); e.generateKeys();
  const auth = randomBytes(16);
  return { ecdh: e, auth, abo: { endpoint: `https://${host}/fcm/send/${randomBytes(8).toString('hex')}`, keys: { p256dh: e.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } };
}
/** Empfänger-Seite von RFC 8291: den Körper entschlüsseln. */
function entschluesseln(koerper: Buffer, g: ReturnType<typeof geraet>): string {
  const salz = koerper.subarray(0, 16), n = koerper[20], wir = koerper.subarray(21, 21 + n), geheim = koerper.subarray(21 + n);
  const gemeinsam = g.ecdh.computeSecret(wir);
  const ikm = Buffer.from(hkdfSync('sha256', gemeinsam, g.auth, Buffer.concat([Buffer.from('WebPush: info\0'), g.ecdh.getPublicKey(), wir]), 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salz, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salz, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(geheim.subarray(geheim.length - 16));
  const klar = Buffer.concat([d.update(geheim.subarray(0, geheim.length - 16)), d.final()]);
  expect(klar[klar.length - 1]).toBe(2);
  return klar.subarray(0, klar.length - 1).toString('utf8');
}

describe('Texte: fest und neutral', () => {
  const alle = [PUSH_FREIGABE, PUSH_NACHRICHT, PUSH_BERICHT, PUSH_PROZESS, PUSH_TEST];
  it('kein fester Hinweis trägt Zahlen, Beträge, Adressen, Zitate oder Kennungen — auch nach den Telegram-Regeln', () => {
    for (const n of alle) {
      expect(pushInhalteFinden(n), n.text).toEqual([]);
      expect(telegramInhalteFinden(`${n.titel} ${n.text}`), n.text).toEqual([]);
      expect(n.link).toMatch(/^\/os/);
      expect(n.text.length).toBeLessThan(60);
    }
  });
  it('aus einer Meldung gehen nie Titel, Link, Absender oder Bezug hinaus — nur der feste Satz ihrer Art', () => {
    const m = { art: 'agenten', titel: 'Beispiel GmbH: Angebot über 4.800 € an Mira Muster', link: '/os/agenten?f=fd-1234', von: 'mira', bezug: { art: 'aufgabe', id: 't-geheim' } };
    const n = pushFuerMeldung(m)!;
    expect(n).toEqual(PUSH_BERICHT);
    expect(JSON.stringify(n)).not.toMatch(/Beispiel|Mira|4\.800|fd-1234|t-geheim/);
    expect(pushFuerMeldung({ art: 'zoe', bezug: { art: 'aufgabe', id: 't-1' } })).toEqual(PUSH_FREIGABE);
    expect(pushFuerMeldung({ art: 'zoe' })).toEqual(PUSH_NACHRICHT);
    expect(pushFuerMeldung({ art: 'prozess', bezug: { art: 'prozess', id: 'manni-runde' } })).toEqual(PUSH_BERICHT);
    expect(pushFuerMeldung({ art: 'prozess', bezug: { art: 'prozess', id: 'pz-1:fehler' } })).toEqual(PUSH_PROZESS);
  });
  it('Sicht-Trennung: Privat-Arten (Gesundheit, Familie) und alles Übrige lösen nie einen Push aus; ruhende Meldungen auch nicht', () => {
    for (const art of ['gesundheit', 'familie', 'zuweisung', 'kommentar', 'sicherheit', 'vertrag', 'buchung', 'netzwerken', 'angebot', 'medien', 'warteliste', 'routine']) {
      expect(pushFuerMeldung({ art }), art).toBeNull();
      expect(PUSH_ARTEN).not.toContain(art);
    }
    expect(pushFuerMeldung({ art: 'agenten', freiBis: '2026-12-19T08:00:00.000Z' })).toBeNull();
    expect(pushFuerMeldung({ art: 'agenten', ruheBis: '2026-12-19T08:00:00.000Z' })).toBeNull();
    // Kein Ziel eines Hinweises führt in einen Privat-Bereich.
    for (const n of alle) expect(n.link).not.toMatch(/gesundheit|familie|space=privat/);
  });
  it('ein Text mit Inhalt fällt auf; geöffnet wird nur ein Pfad unter /os', () => {
    expect(pushInhalteFinden({ titel: 'MAKE OS', text: 'Rechnung über 480 € wartet', link: '/os' })).toEqual(expect.arrayContaining(['zahl', 'betrag']));
    expect(pushInhalteFinden({ titel: 'MAKE OS', text: 'Eine Freigabe wartet.', link: 'https://boese.example/os' })).toContain('link');
    expect(pushLinkSicher('https://boese.example')).toBe('/os');
    expect(pushLinkSicher('//boese.example/os')).toBe('/os');
    expect(pushLinkSicher('/osx')).toBe('/os');
    expect(pushLinkSicher('/os/stapel')).toBe('/os/stapel');
  });
});

describe('Abo: nur bekannte Push-Dienste, Grenzen mit Text', () => {
  it('Adresse muss https und ein Push-Dienst eines Browser-Herstellers sein — sonst könnte ein Abo den Server irgendwohin senden lassen', () => {
    for (const gut of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://web.push.apple.com/abc', 'https://db5p.notify.windows.com/w/?token=abc']) expect(endpunktErlaubt(gut), gut).toBe(true);
    for (const boese of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.boese.example/x', 'https://fcm.googleapis.com:8443/x', 'https://nutzer:pw@fcm.googleapis.com/x', 'https://intern.example/x', 'kein-link', 7, null]) expect(endpunktErlaubt(boese), String(boese)).toBe(false);
  });
  it('Form des Abos wird geprüft (400), ein elftes Gerät abgelehnt (413) — nie still verdrängt; dieselbe Adresse ersetzt ihren Eintrag', () => {
    const g = geraet();
    expect(aboPruefen(g.abo, 'handy')).toMatchObject({ ok: true, abo: { geraet: 'handy' } });
    expect(aboPruefen({ ...g.abo, endpoint: 'https://intern.example/x' }, 'handy')).toMatchObject({ ok: false, status: 400 });
    expect(aboPruefen({ ...g.abo, keys: { ...g.abo.keys, p256dh: 'kurz' } }, 'handy')).toMatchObject({ ok: false, status: 400 });
    expect(aboPruefen({ ...g.abo, keys: { ...g.abo.keys, auth: 'x y' } }, 'handy')).toMatchObject({ ok: false, status: 400 });
    expect(aboPruefen(g.abo, 'Mozilla/5.0 irgendwas')).toMatchObject({ ok: true, abo: { geraet: 'rechner' } });
    let b: PushBestand = { abos: [] };
    for (let i = 0; i < MAX_ABOS; i++) { const r = aboSetzen(b, { endpoint: `https://fcm.googleapis.com/fcm/send/${i}`, p256dh: 'p', auth: 'a', geraet: 'handy' }, `pa-${i}`, '2026-12-18T10:00:00.000Z'); expect(r.ok).toBe(true); if (r.ok) b = r.bestand; }
    expect(aboSetzen(b, { endpoint: 'https://fcm.googleapis.com/fcm/send/neu', p256dh: 'p', auth: 'a', geraet: 'handy' }, 'pa-x', '2026-12-18T10:00:00.000Z')).toMatchObject({ ok: false, status: 413 });
    const gleich = aboSetzen(b, { endpoint: 'https://fcm.googleapis.com/fcm/send/3', p256dh: 'p2', auth: 'a2', geraet: 'tablet' }, 'pa-y', '2026-12-18T11:00:00.000Z');
    expect(gleich.ok && gleich.bestand.abos.length).toBe(MAX_ABOS);
    expect(gleich.ok && gleich.bestand.abos[3]).toMatchObject({ id: 'pa-3', p256dh: 'p2', geraet: 'tablet' });
    expect(Object.keys(aboSicht(b.abos[0])).sort()).toEqual(['angelegt', 'geraet', 'id']);
  });
});

describe('Schlüssel und Verschlüsselung (node:crypto, keine Abhängigkeit)', () => {
  it('ohne, mit kaputten oder nicht zusammenpassenden Schlüsseln ist Push aus', () => {
    const a = paar(), b = paar();
    expect(vapidAus(undefined, undefined)).toBeNull();
    expect(vapidAus(a.oeffentlich, '')).toBeNull();
    expect(vapidAus('kein schlüssel', a.privat)).toBeNull();
    expect(vapidAus(a.oeffentlich, b.privat)).toBeNull();
    expect(vapidAus(a.oeffentlich, a.privat)?.oeffentlich).toBe(a.oeffentlich);
  });
  it('der VAPID-Kopf ist ein ES256-JWT für genau diesen Dienst, mit dem öffentlichen Schlüssel prüfbar', () => {
    const p = paar(); const v = vapidAus(p.oeffentlich, p.privat)!;
    const kopf = vapidKopf(v, 'https://fcm.googleapis.com/fcm/send/abc', 'https://instanz.example', Date.UTC(2026, 11, 18));
    const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(kopf)!;
    expect(m).toBeTruthy();
    expect(m[4]).toBe(p.oeffentlich);
    const inhalt = JSON.parse(Buffer.from(m[2], 'base64url').toString());
    expect(inhalt).toMatchObject({ aud: 'https://fcm.googleapis.com', sub: 'https://instanz.example' });
    expect(inhalt.exp - Math.floor(Date.UTC(2026, 11, 18) / 1000)).toBeLessThanOrEqual(24 * 3600);
    const ob = Buffer.from(p.oeffentlich, 'base64url');
    const pub = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: ob.subarray(1, 33).toString('base64url'), y: ob.subarray(33).toString('base64url') }, format: 'jwk' });
    expect(verify('sha256', Buffer.from(`${m[1]}.${m[2]}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url'))).toBe(true);
  });
  it('die Nachricht ist für das Gerät verschlüsselt (aes128gcm) — nur sein Schlüssel öffnet sie, der Klartext steht nicht im Körper', () => {
    const g = geraet();
    const klar = JSON.stringify({ titel: 'MAKE OS', text: PUSH_FREIGABE.text, link: PUSH_FREIGABE.link });
    const k = pushVerschluesseln(Buffer.from(klar), g.abo.keys.p256dh, g.abo.keys.auth);
    expect(k.readUInt32BE(16)).toBe(4096);
    expect(k.toString('latin1')).not.toContain('Freigabe');
    expect(entschluesseln(k, g)).toBe(klar);
    expect(() => entschluesseln(k, geraet())).toThrow();
  });
});

type Handler = (r: Request) => Promise<Response>;
let route: { GET: Handler; POST: Handler };
const URL_ = 'http://test/api/push';
const sitzung = (p: string) => ({ 'x-make-user': p, 'content-type': 'application/json' });
const get = async (h: Record<string, string>) => { const r = await route.GET(new Request(URL_, { headers: h })); return { status: r.status, d: await r.json() as { ok?: boolean; eingerichtet?: boolean; schluessel?: string | null; abos?: Record<string, unknown>[] } }; };
const post = async (body: unknown, h: Record<string, string>) => { const r = await route.POST(new Request(URL_, { method: 'POST', headers: h, body: typeof body === 'string' ? body : JSON.stringify(body) })); return { status: r.status, d: await r.json() as { ok?: boolean; fehler?: string; abos?: Record<string, unknown>[]; gesendet?: number; grund?: string; entfernt?: number } }; };
const bestand = (p: string) => path.join(ordner, `push-abos--${p}.json`);
const schluesselAn = () => { const p = paar(); process.env.MAKE_OS_PUSH_PUBLIC = p.oeffentlich; process.env.MAKE_OS_PUSH_PRIVATE = p.privat; process.env.MAKE_OS_ADRESSE = 'https://instanz.example'; return p; };

describe('Route /api/push und Versand', () => {
  beforeAll(async () => {
    const db = await import('@/lib/store/local-db');
    const k = (id: string, speicher: string, rolle: string, haushalt: string, extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt, ...extra });
    await db.saveJson('konten', { konten: [k('k1', 'inhaberin', 'inhaber', 'haus'), k('k2', 'partnerin', 'mitglied', 'haus'), k('k3', 'fremd', 'mitglied', 'anderes-haus')], einladungen: [] });
    route = await import('@/app/api/push/route') as unknown as typeof route;
  });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.MAKE_OS_PUSH_PUBLIC; delete process.env.MAKE_OS_PUSH_PRIVATE; delete process.env.MAKE_OS_ADRESSE; delete process.env.MAKE_OS_PUSH_KONTAKT; });

  it('ohne Schlüssel: Push ist aus — die Route sagt es, speichert nichts und versendet nichts', async () => {
    const abruf = vi.fn(); vi.stubGlobal('fetch', abruf);
    const s = await get(sitzung('inhaberin'));
    expect(s.d).toMatchObject({ ok: true, eingerichtet: false, schluessel: null, abos: [] });
    const an = await post({ aktion: 'an', abo: geraet().abo, geraet: 'handy' }, sitzung('inhaberin'));
    expect(an.status).toBe(409);
    expect(an.d.fehler).toMatch(/Push nicht eingerichtet/);
    expect((await post({ aktion: 'test' }, sitzung('inhaberin'))).status).toBe(409);
    expect(existsSync(bestand('inhaberin'))).toBe(false);
    const { pushAnPerson } = await import('@/lib/push/senden');
    expect(await pushAnPerson('inhaberin', PUSH_FREIGABE)).toMatchObject({ ok: false, gesendet: 0, grund: 'nicht-eingerichtet' });
    const { pushHaken } = await import('@/lib/meldungen/speicher');
    await pushHaken('inhaberin', { art: 'agenten' });
    expect(abruf).not.toHaveBeenCalled();
  });

  it('Dienstweg (auch mit Person) und fremder Haushalt → 403; kaputtes JSON, unbekannte Aktion, fremder Push-Dienst → 400; zu groß → 413', async () => {
    schluesselAn();
    const dienst = { 'x-make-key': 'pruef-schluessel-push', 'content-type': 'application/json' };
    expect((await get(dienst)).status).toBe(403);
    expect((await get({ ...dienst, 'x-make-person': 'inhaberin' })).status).toBe(403);
    expect((await post({ aktion: 'an', abo: geraet().abo }, { ...dienst, 'x-make-person': 'inhaberin' })).status).toBe(403);
    expect((await get(sitzung('fremd'))).status).toBe(403);
    expect((await post({ aktion: 'an', abo: geraet().abo }, sitzung('fremd'))).status).toBe(403);
    expect((await post('{kaputt', sitzung('inhaberin'))).status).toBe(400);
    expect((await post({ aktion: 'irgendwas' }, sitzung('inhaberin'))).status).toBe(400);
    expect((await post({ aktion: 'an', abo: geraet('intern.example').abo }, sitzung('inhaberin'))).status).toBe(400);
    expect((await post({ aktion: 'aus' }, sitzung('inhaberin'))).status).toBe(400);
    expect((await post({ aktion: 'an', abo: geraet().abo, fuell: 'x'.repeat(20_000) }, sitzung('inhaberin'))).status).toBe(413);
    expect(existsSync(bestand('inhaberin'))).toBe(false);
    expect(existsSync(bestand('fremd'))).toBe(false);
  });

  it('einschalten je Gerät: nur die eigenen Abos, in Antworten nie Adresse oder Schlüssel; der Versand trifft nur die Geräte der Empfängerin', async () => {
    const p = schluesselAn();
    const a = geraet(), b = geraet('web.push.apple.com'), c = geraet();
    expect((await post({ aktion: 'an', abo: a.abo, geraet: 'handy' }, sitzung('inhaberin'))).status).toBe(200);
    const zwei = await post({ aktion: 'an', abo: b.abo, geraet: 'tablet' }, sitzung('inhaberin'));
    expect(zwei.d.abos).toHaveLength(2);
    expect((await post({ aktion: 'an', abo: c.abo, geraet: 'rechner' }, sitzung('partnerin'))).status).toBe(200);
    const meins = await get(sitzung('inhaberin'));
    expect(meins.d).toMatchObject({ eingerichtet: true, schluessel: p.oeffentlich });
    expect(meins.d.abos!.map(x => x.geraet)).toEqual(['handy', 'tablet']);
    const roh = JSON.stringify(meins.d);
    for (const geheim of [a.abo.endpoint, a.abo.keys.p256dh, a.abo.keys.auth, c.abo.endpoint, process.env.MAKE_OS_PUSH_PRIVATE!]) expect(roh).not.toContain(geheim);
    expect((await get(sitzung('partnerin'))).d.abos).toHaveLength(1);
    // Die Partnerin kann ein Gerät der Inhaberin weder über die Kennung noch über die Adresse ausschalten.
    expect((await post({ aktion: 'aus', id: meins.d.abos![0].id }, sitzung('partnerin'))).d.entfernt).toBe(0);
    expect((await post({ aktion: 'aus', endpoint: a.abo.endpoint }, sitzung('partnerin'))).d.entfernt).toBe(0);
    expect((await get(sitzung('inhaberin'))).d.abos).toHaveLength(2);

    const gesendet: { adresse: string; init: RequestInit }[] = [];
    const abruf = async (adresse: string, init: RequestInit) => { gesendet.push({ adresse, init }); return { status: adresse === b.abo.endpoint ? 410 : 201 }; };
    const { pushAnPerson } = await import('@/lib/push/senden');
    const r = await pushAnPerson('inhaberin', PUSH_FREIGABE, abruf);
    expect(r).toMatchObject({ ok: true, gesendet: 1, entfernt: 1 });
    expect(gesendet.map(x => x.adresse).sort()).toEqual([a.abo.endpoint, b.abo.endpoint].sort());
    const anA = gesendet.find(x => x.adresse === a.abo.endpoint)!;
    const kopf = anA.init.headers as Record<string, string>;
    expect(kopf['Content-Encoding']).toBe('aes128gcm');
    expect(kopf.Authorization).toMatch(/^vapid t=/);
    expect(JSON.parse(entschluesseln(Buffer.from(anA.init.body as Uint8Array), a))).toEqual({ titel: 'MAKE OS', text: 'Eine Freigabe wartet.', link: '/os/stapel' });
    // Das erloschene Gerät (410) ist ausgetragen, das der Partnerin unberührt.
    expect((await get(sitzung('inhaberin'))).d.abos!.map(x => x.geraet)).toEqual(['handy']);
    expect((await get(sitzung('partnerin'))).d.abos).toHaveLength(1);
    // Ein Text mit Inhalt geht nicht hinaus — auch wenn ein Aufrufer ihn baut.
    const vorher = gesendet.length;
    expect(await pushAnPerson('inhaberin', { titel: 'MAKE OS', text: 'Angebot 4.800 € wartet', link: '/os' }, abruf)).toMatchObject({ ok: false, grund: 'inhalt' });
    expect(gesendet.length).toBe(vorher);
  });

  it('der Haken der Meldestelle: nur Push-Arten lösen aus, immer mit dem festen Satz; Test-Push geht an die eigenen Geräte; ausschalten trägt aus', async () => {
    schluesselAn();
    const adressen: string[] = [];
    vi.stubGlobal('fetch', async (adresse: string) => { adressen.push(String(adresse)); return { status: 201 }; });
    const { pushHaken } = await import('@/lib/meldungen/speicher');
    await pushHaken('inhaberin', { art: 'familie' });
    await pushHaken('inhaberin', { art: 'gesundheit' });
    await pushHaken('inhaberin', { art: 'agenten', ruheBis: '2026-12-19T08:00:00.000Z' });
    expect(adressen).toEqual([]);
    await pushHaken('inhaberin', { art: 'agenten' });
    expect(adressen).toHaveLength(1);
    expect(adressen[0]).toMatch(/^https:\/\/fcm\.googleapis\.com\//);
    const t = await post({ aktion: 'test' }, sitzung('partnerin'));
    expect(t.d).toMatchObject({ ok: true, gesendet: 1 });
    expect(adressen).toHaveLength(2);
    const meins = await get(sitzung('inhaberin'));
    expect((await post({ aktion: 'aus', id: meins.d.abos![0].id }, sitzung('inhaberin'))).d).toMatchObject({ ok: true, entfernt: 1, abos: [] });
    await pushHaken('inhaberin', { art: 'agenten' });
    expect(adressen).toHaveLength(2);
  });
});

describe('Worker, Auslieferung und Register', () => {
  it('der Worker kennt nur push und notificationclick — kein fetch-Handler, kein Cache; ausgeliefert ohne Zwischenspeicher', async () => {
    const m = await import('@/app/push-sw.js/route');
    const r = m.GET();
    const js = await r.text();
    expect(r.headers.get('content-type')).toMatch(/javascript/);
    expect(r.headers.get('cache-control')).toMatch(/no-store/);
    const hoert = Array.from(js.matchAll(/addEventListener\('([a-z]+)'/g)).map(x => x[1]).sort();
    expect(hoert).toEqual(['activate', 'install', 'notificationclick', 'push']);
    expect(js).not.toMatch(/caches\b|respondWith|importScripts|fetch\(/);
    expect(js).toMatch(/\/os/);
  });
  it('public/ bekommt weder eine .html noch einen Worker; der Worker liegt hinter der Sitzung (keine Ausnahme in der Middleware); die CSP erlaubt ihn', () => {
    const pub = readdirSync(path.join(wurzel, 'public'));
    expect(pub.some(f => /\.html?$/i.test(f) || /sw.*\.js$/i.test(f))).toBe(false);
    expect(lies('middleware.ts')).not.toMatch(/push-sw/);
    expect(lies('next.config.mjs')).toMatch(/worker-src 'self'/);
  });
  it('Schlüssel stehen nur als leere Namen im Umgebungs-Beispiel — nie ein Wert im Code', () => {
    const env = lies('deploy/env.server.beispiel');
    expect(env).toMatch(/^MAKE_OS_PUSH_PUBLIC=$/m);
    expect(env).toMatch(/^MAKE_OS_PUSH_PRIVATE=$/m);
    for (const f of ['lib/push/krypto.ts', 'lib/push/senden.ts', 'lib/push/regeln.ts', 'lib/push/browser.ts', 'app/api/push/route.ts', 'app/push-sw.js/route.ts']) {
      expect(lies(f), f).not.toMatch(/MAKE_OS_PUSH_(PUBLIC|PRIVATE)\s*[:=]\s*['"`][A-Za-z0-9_-]{20,}/);
      expect(lies(f), f).not.toMatch(/['"`]B[A-Za-z0-9_-]{86}['"`]/);
    }
  });
  it('Verdrahtung: Routen-Register, Speicher-Register (je Person), Konto-Daten, Empfänger, Verzeichnis, Erklärung, Einstellung, Manifest', async () => {
    expect(lies('lib/zugang/routen-register.ts')).toMatch(/'push': r\('GET,POST', 'person'/);
    const reg = lies('lib/crm/speicher-register.ts');
    expect(reg).toMatch(/mit\(H\('push-abos--\*'/);
    expect(reg.slice(reg.indexOf('const JE_PERSON'), reg.indexOf('const JE_PERSON') + 6000)).toMatch(/'push-abos--\*'/);
    expect(lies('lib/datenschutz/konto-daten.ts')).toMatch(/basis: 'push-abos', nurMitSuffix: true/);
    const { EMPFAENGER_START, empfaengerPruefen } = await import('@/lib/datenschutz/einrichtung');
    const e = EMPFAENGER_START.find(x => x.id === 'push-dienste')!;
    expect(e).toBeTruthy();
    expect(empfaengerPruefen(e).ok).toBe(true);
    expect(e.dritte).toBe(false);
    const { verarbeitungenPlattform } = await import('@/lib/crm/datenschutz');
    expect(verarbeitungenPlattform('2026-12-18T10:00:00.000Z').find(v => v.id === 'vv-push')?.empfaengerIds).toEqual(['push-dienste']);
    expect(lies('lib/erklaerungen/einstellungen-konto.ts')).toMatch(/'bedienung\.push'/);
    expect(lies('components/os/BedienungView.tsx')).toMatch(/<PushSchalter/);
    expect(lies('components/os/PushSchalter.tsx')).toMatch(/erklaerung="bedienung\.push"/);
    expect(lies('lib/meldungen/speicher.ts')).toMatch(/void pushHaken\(m\.an, neu\)/);
    const manifest = JSON.parse(lies('public/manifest.webmanifest'));
    expect(manifest.start_url).toBe('/os');
    expect(manifest.shortcuts.map((s: { url: string }) => s.url)).toEqual(expect.arrayContaining(['/os/manni?space=business&chat=1']));
    expect(JSON.stringify(manifest)).not.toMatch(/space=privat/);
  });
  it('Vision Control am Handy: Vollbild nur auf /os/manni?chat=1 und nur ≤ 720 px, mit Safe-Areas; die Eingabe bleibt 16 px', () => {
    const css = lies('app/globals.css');
    const i = css.indexOf('Vision Control am Handy');
    expect(i).toBeGreaterThan(0);
    const block = css.slice(i, i + 3000);
    expect(block).toMatch(/@media \(max-width: 720px\)/);
    expect(block).toMatch(/data-mission-chat='an'\] \.mission-dock/);
    expect(block).toMatch(/safe-area-inset-top/);
    expect(block).toMatch(/bottom: var\(--os-leiste-handy\)/);
    expect(lies('components/os/manni/MissionStart.tsx')).toMatch(/dataset\.missionChat/);
    expect(lies('components/os/manni/ManniDock.tsx')).toMatch(/<textarea[^>]*[\s\S]{0,700}fontSize: 16/);
  });
});
