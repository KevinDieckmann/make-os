// ─── Wächter: Telegram gleichwertig zu Vision Control (22.12., MANNI_5X_PLAN.md › A5; lib/manni/telegram-zug.ts, app/api/telegram/eingang) ──────────
// Derselbe Weg wie Vision Control (/api/kimmi mit Bühne + Modus) · Modus Business als Vorgabe, „privat:“ für eine Nachricht, Umschalten per Satz, nie Privat
// für ein Konto „nur Business“ · Person nur aus der Kopplung (fremder Chat bekommt nichts) · Antwort an den Chat neutral (keine Beträge, Namen, Titel, kein
// Antworttext) · Deep-Link auf Karte bzw. Ansicht, nur eigene Pfade und Kennungen · Wirksames nur als Karte (Kontext „telegram“ macht das Gespräch fremd).
import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from 'vitest';
import { readFileSync, rmSync } from 'node:fs';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const { wurzel } = await vi.hoisted(async () => {
  const fsm = await import('node:fs');
  const os = await import('node:os');
  const { default: p } = await import('node:path');
  const wurzel = fsm.mkdtempSync(p.join(os.tmpdir(), 'make-os-telegram-a5-'));
  fsm.mkdirSync(p.join(wurzel, 'vault'), { recursive: true });
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: p.join(wurzel, 'daten'), MAKE_VAULT_DIR: p.join(wurzel, 'vault'), MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus',
    MAKE_OS_KEY: 'pruef-schluessel-telegram-a5-2212', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_OHNE_APPLE: '1',
    TELEGRAM_BOT_TOKEN: '123456:TESTTOKENTESTTOKEN', MAKE_OS_ADRESSE: 'https://instanz.example.invalid',
  });
  for (const v of ['MAKE_OS_DATEN_SCHLUESSEL', 'ANTHROPIC_API_KEY', 'MAKE_OS_KANAL_KEY']) delete process.env[v];
  return { wurzel };
});
afterAll(() => rmSync(wurzel, { recursive: true, force: true }));

vi.mock('@/lib/sprache/abschrift', () => ({
  zuhoerenMoeglich: async () => true,
  tonArtErkannt: () => true,
  tonAbschreiben: async () => ({ ok: true, text: 'Nachbericht vom Termin: lief gut, Angebot über 4.800 € schicken' }),
}));

import { telegramModusAus, telegramSprung, telegramAntwortSatz, eigenerPfad, istKartenKennung, TG_MODUS_SATZ } from '@/lib/manni/telegram-zug';
import { telegramInhalteFinden } from '@/lib/datenschutz/telegram-text';
import { WEG } from '@/lib/wege';

const DIENST = { 'content-type': 'application/json', 'x-make-key': 'pruef-schluessel-telegram-a5-2212', 'x-forwarded-for': '127.0.0.1' };
const ANTWORT_MIT_INHALT = 'Erika Muster von der Beispiel GmbH will 4.800 € — ich habe drei Karten vorbereitet.';

interface Netz { gesendet: { chat: number; text: string }[]; kimmi: { body: Record<string, unknown>; kopf: Record<string, string> }[] }
let netz: Netz;
let kimmiAntwort: Record<string, unknown>;
let db: typeof import('@/lib/store/local-db');
let route: { POST: (r: Request) => Promise<Response> };
let update = 5000;
const echt = globalThis.fetch;

const senden = async (message: Record<string, unknown>) => {
  const chat = (message.chatId as number | undefined) ?? 42;
  const r = await route.POST(new Request('http://localhost/api/telegram/eingang', { method: 'POST', headers: DIENST, body: JSON.stringify({ update: { update_id: ++update, message: { message_id: update, chat: { id: chat, type: 'private' }, ...message } } }) }));
  return { status: r.status, d: await r.json() as Record<string, unknown> };
};

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'test-haus', ...extra });
  await db.saveJson('konten', { konten: [k('k1', 'anna', 'inhaber'), k('k2', 'bert', 'mitglied', { finanzRecht: 'business' }), k('k3', 'carla', 'mitglied')], einladungen: [] });
  await db.saveJson('telegram', { kopplungen: [{ chatId: 42, person: 'anna', seit: '2026-12-01' }, { chatId: 43, person: 'bert', seit: '2026-12-01' }, { chatId: 44, person: 'carla', seit: '2026-12-01' }], codes: {} });
  // carla hat die Ausnahme „Manni-Antworten vollständig über Telegram“ eingeschaltet — nur sie bekommt den Wortlaut.
  await db.saveJson('ki-einstellungen', { vorgabe: 'kompatibel', festgelegtAm: '2026-12-01T00:00:00.000Z', personen: { carla: { telegramVoll: { seit: '2026-12-01T00:00:00.000Z', fassung: 'telegram-voll-2026-10-05' } } } });
  route = (await import('@/app/api/telegram/eingang/route')) as unknown as typeof route;
});
beforeEach(() => {
  netz = { gesendet: [], kimmi: [] };
  kimmiAntwort = { ok: true, reply: ANTWORT_MIT_INHALT, vorschlagIds: ['v-11111111-aaaa', 'v-22222222-bbbb', 'v-33333333-cccc'], buehne: { titel: 'Erika Muster', href: '/os/markttraktion?k=c-1234' } };
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('api.telegram.org/bot') && u.endsWith('/sendMessage')) { const b = JSON.parse(String(init?.body)); netz.gesendet.push({ chat: b.chat_id, text: b.text }); return new Response('{"ok":true}'); }
    if (u.includes('/getFile?')) return new Response(JSON.stringify({ ok: true, result: { file_path: 'voice/file_1.oga', file_size: 400 } }));
    if (u.includes('api.telegram.org/file/bot')) return new Response(Buffer.from('OggS' + 'x'.repeat(400)));
    if (u.endsWith('/api/kimmi')) {
      netz.kimmi.push({ body: JSON.parse(String(init?.body)), kopf: Object.fromEntries(new Headers(init?.headers).entries()) });
      return new Response(JSON.stringify(kimmiAntwort));
    }
    throw new Error(`Netz im Test gesperrt: ${u}`);
  }) as typeof fetch;
});
afterAll(() => { globalThis.fetch = echt; });

describe('Modus (rein)', () => {
  it('Vorgabe Business, „privat:“ für eine Nachricht, ganzer Satz schaltet um, „nur Business“ nie Privat', () => {
    expect(telegramModusAus('Was steht heute an?', { nurBusiness: false })).toEqual({ modus: 'business', text: 'Was steht heute an?' });
    expect(telegramModusAus('privat: Was steht heute an?', { nurBusiness: false })).toEqual({ modus: 'privat', text: 'Was steht heute an?' });
    expect(telegramModusAus('Business: Pipeline', { gemerkt: 'privat', nurBusiness: false })).toEqual({ modus: 'business', text: 'Pipeline' });
    expect(telegramModusAus('Wie war meine Woche?', { gemerkt: 'privat', nurBusiness: false }).modus).toBe('privat');
    expect(telegramModusAus('Privat', { nurBusiness: false })).toMatchObject({ wechsel: 'privat', text: '' });
    expect(telegramModusAus('wechsel zu business', { gemerkt: 'privat', nurBusiness: false })).toMatchObject({ wechsel: 'business' });
    expect(telegramModusAus('/privat', { nurBusiness: false }).wechsel).toBe('privat');
    // Ein Satz, der nur „privat“ ENTHÄLT, schaltet nie um.
    expect(telegramModusAus('Ist der Termin privat oder geschäftlich?', { nurBusiness: false })).toEqual({ modus: 'business', text: 'Ist der Termin privat oder geschäftlich?' });
    // Konto „nur Business“: weder Präfix noch Befehl noch gemerkter Wert führen nach Privat.
    expect(telegramModusAus('privat: Familie', { nurBusiness: true })).toMatchObject({ modus: 'business', abgelehnt: true });
    expect(telegramModusAus('privat', { nurBusiness: true })).toMatchObject({ modus: 'business', abgelehnt: true });
    expect(telegramModusAus('Hallo', { gemerkt: 'privat', nurBusiness: true }).modus).toBe('business');
  });
});

describe('Deep-Link und Satz (rein)', () => {
  it('Karte vor Ansicht, nur eigene Pfade und Kennungen, nie ein Titel', () => {
    const s = telegramSprung(kimmiAntwort, 'business');
    expect(s.pfad).toBe(WEG.manniSprung('business', { karte: 'v-11111111-aaaa', oeffne: '/os/markttraktion?k=c-1234' }));
    expect(s.karten).toBe(3);
    expect(s.pfad).not.toContain('Erika');
    // Fremde Adressen, Protokoll-Wechsel, Steuerzeichen und kaputte Kennungen fallen weg.
    for (const h of ['https://boese.example/x', '//boese.example', '/os//x', 'javascript:alert(1)', '/osx', '/os/a b']) expect(eigenerPfad(h)).toBe(false);
    expect(eigenerPfad('/os/kalender?offen=t-1')).toBe(true);
    expect(istKartenKennung('v-1"><script>')).toBe(false);
    const nichts = telegramSprung({ vorschlagIds: ['<x>'], buehne: { href: 'https://boese.example' } }, 'privat');
    expect(nichts).toEqual({ pfad: WEG.manni('privat'), karten: 0, ansichten: 0, ablauf: false });
  });

  it('neutral: Zahl + Link, kein Wortlaut; mit Ausnahme Wortlaut + Link', () => {
    const sprung = telegramSprung(kimmiAntwort, 'business');
    const neutral = telegramAntwortSatz({ sprung, link: 'https://x.invalid/os/manni', voll: false, wortlaut: ANTWORT_MIT_INHALT, modus: 'business' });
    expect(neutral).toBe('3 Karten warten auf dich · eine Ansicht ist vorbereitet — https://x.invalid/os/manni');
    expect(telegramInhalteFinden(neutral)).toEqual([]);
    const voll = telegramAntwortSatz({ sprung, link: 'L', voll: true, wortlaut: ANTWORT_MIT_INHALT, modus: 'business' });
    expect(voll.startsWith(ANTWORT_MIT_INHALT)).toBe(true);
    expect(voll).toContain('3 Karten warten auf dich');
    expect(telegramAntwortSatz({ sprung: { pfad: '/os/manni', karten: 1, ansichten: 0, ablauf: false }, link: 'L', voll: false, wortlaut: '', modus: 'business' })).toBe('1 Karte wartet auf dich — L');
    expect(telegramAntwortSatz({ sprung: { pfad: '/os/manni', karten: 0, ansichten: 0, ablauf: false }, link: 'L', voll: false, wortlaut: 'x', modus: 'business' })).toBe('Neue Nachricht in MAKE OS — L');
  });
});

describe('Route: derselbe Weg wie Vision Control', () => {
  it('Text → /api/kimmi mit Bühne, Modus Business, Person aus der Kopplung (Kanal-Köpfe); Chat bekommt nur Zahl + Link', async () => {
    const r = await senden({ text: 'Bereite die Follow-ups für heute vor' });
    expect(r.d.was).toBe('hinweis');
    expect(netz.kimmi).toHaveLength(1);
    const { body, kopf } = netz.kimmi[0];
    expect(body).toMatchObject({ message: 'Bereite die Follow-ups für heute vor', buehne: true, space: 'business' });
    // Kontext nie leer → das Gespräch gilt als „fremd gelesen“ → alles Wirksame nur als Karte (lib/manni/gespraech-schutz.ts).
    expect(String(body.context)).toMatch(/^telegram/);
    expect(kopf['x-make-person']).toBe('anna');
    expect(kopf['x-make-key'] ?? '').not.toBe('');
    expect(netz.gesendet).toHaveLength(1);
    const t = netz.gesendet[0].text;
    expect(t).toMatch(/^3 Karten warten auf dich · eine Ansicht ist vorbereitet — https:\/\/instanz\.example\.invalid\/os\/manni\?/);
    expect(t).toContain('karte=v-11111111-aaaa');
    expect(t).not.toContain('Erika');
    expect(t).not.toContain('Beispiel');
    expect(telegramInhalteFinden(t)).toEqual([]);
  });

  it('Sprachnachricht nach dem Termin → Abschrift an kimmi (Business), Chat ohne Abschrift und ohne Betrag', async () => {
    const r = await senden({ voice: { file_id: 'STIMME_abcdefgh', file_size: 500 } });
    expect(r.d.was).toBe('hinweis');
    expect(netz.kimmi[0].body).toMatchObject({ buehne: true, space: 'business' });
    expect(String(netz.kimmi[0].body.message)).toMatch(/^Nachbericht vom Termin/);
    expect(netz.gesendet[0].text).not.toMatch(/4\.800|Nachbericht/);
    expect(netz.gesendet[0].text).toMatch(/^3 Karten warten auf dich/);
  });

  it('„privat: …“ → space privat; „privat“ allein schaltet den Chat um, ohne Manni', async () => {
    await senden({ text: 'privat: Was steht diese Woche an?' });
    expect(netz.kimmi[0].body).toMatchObject({ message: 'Was steht diese Woche an?', space: 'privat' });
    const w = await senden({ text: 'privat' });
    expect(w.d.was).toBe('modus privat');
    expect(netz.kimmi).toHaveLength(1);
    expect(netz.gesendet.at(-1)?.text).toBe(TG_MODUS_SATZ.privat);
    await senden({ text: 'Wie war meine Woche?' });
    expect(netz.kimmi[1].body.space).toBe('privat');
    await senden({ text: 'business' });
    await senden({ text: 'Pipeline' });
    expect(netz.kimmi[2].body.space).toBe('business');
  });

  it('Konto „nur Business“ kommt nie nach Privat', async () => {
    const w = await senden({ chatId: 43, text: 'privat' });
    expect(w.d.was).toBe('modus abgelehnt');
    expect(netz.gesendet.at(-1)?.text).toBe(TG_MODUS_SATZ.nurBusiness);
    await senden({ chatId: 43, text: 'privat: Familie' });
    expect(netz.kimmi[0].body.space).toBe('business');
    const st = await db.loadJson<{ kopplungen: { chatId: number; modus?: string }[] }>('telegram');
    expect(st?.kopplungen.find(k => k.chatId === 43)?.modus).toBeUndefined();
  });

  it('fremder Chat bekommt nichts — kein Manni, kein Link', async () => {
    const r = await senden({ chatId: 999, text: 'Zeig mir die Pipeline' });
    expect(r.d.was).toBe('fremd');
    expect(netz.kimmi).toHaveLength(0);
    expect(netz.gesendet[0].text).not.toMatch(/https?:/);
  });

  it('Weitergeleitetes schaltet den Modus nie um', async () => {
    await senden({ chatId: 44, text: 'business' });
    await senden({ chatId: 44, text: 'privat', forward_origin: { type: 'hidden_user', sender_user_name: 'X' } });
    expect(netz.kimmi).toHaveLength(1);
    expect(netz.kimmi[0].body.space).toBe('business');
  });

  it('mit Ausnahme „vollständig über Telegram“: Wortlaut + Link (nur für diese Person)', async () => {
    const r = await senden({ chatId: 44, text: 'Wie steht die Pipeline?' });
    expect(r.d.was).toBe('beantwortet');
    expect(netz.gesendet[0].text.startsWith(ANTWORT_MIT_INHALT)).toBe(true);
    expect(netz.gesendet[0].text).toContain('/os/manni?');
  });

  it('Ablauf gestartet → „die Runde läuft“ mit Link in Vision Control', async () => {
    kimmiAntwort = { ok: true, reply: 'Power Hour gestartet.', ablauf: 'ab-1', vorschlagIds: [] };
    await senden({ text: 'Power Hour starten' });
    expect(netz.gesendet[0].text).toBe('Die Runde läuft — https://instanz.example.invalid/os/manni?space=business');
  });
});

describe('Quelltext-Wächter', () => {
  it('Route: Kanal-Köpfe, Bühne + Modus, telegramSicher vor dem Senden, keine Antwort ungefiltert', () => {
    const q = readFileSync('app/api/telegram/eingang/route.ts', 'utf8');
    expect(q).toMatch(/headers: kanalKoepfe\(person, 'telegram'\)/);
    expect(q).toMatch(/buehne: true, space: modus/);
    expect(q).toMatch(/sendeAnChat\(chatId, await telegramSicher\(person, satz\)\)/);
    expect(q).not.toMatch(/sendeAnChat\(chatId, (voll \? )?gezeigt/);
  });
  it('Vision Control nimmt den Sprung über die vorhandenen Wege (kein zweiter Öffnen-Weg)', () => {
    const q = readFileSync('components/os/manni/TelegramSprung.tsx', 'utf8');
    expect(q).toMatch(/buehneOeffnen\(router, ziel\)/);
    expect(q).toMatch(/freigabeZeigen\(karte/);
    expect(q).toMatch(/eigenerPfad\(oeffne\)/);
    expect(q).toMatch(/istKartenKennung\(karte\)/);
    expect(readFileSync('app/os/manni/page.tsx', 'utf8')).toMatch(/<TelegramSprung \/>/);
  });
});
