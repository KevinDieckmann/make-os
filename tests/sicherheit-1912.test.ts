// ─── Sicherheitsprüfung 19.12. — Wächter für die Härtungen (M1–M3, N1–N8) ─────────────────────────────────────────────────────────────
// M1 (Ja per Wort nach fremdem Text) und M2 (rechnungen_lage gekapselt) prüfen tests/manni-ja.test.ts, tests/manni-bank-haertung.test.ts und
// tests/manni-lage-werkzeuge.test.ts; N6 (alte Manni-Adressen) tests/sicht-business-privat.test.ts. Hier: Körpergrenzen, Ton, Chat-Route,
// Gedächtnis, Stapel, Push, Cockpit, Caddy.

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { AnfrageZuGross, bytesBegrenzt, textBegrenzt } from '@/lib/zugang/json-grenze';
import { tonArtErkannt } from '@/lib/sprache/abschrift';

const lies = (p: string) => readFileSync(p, 'utf8');

function routenDateien(ordner: string): string[] {
  const aus: string[] = [];
  for (const n of readdirSync(ordner)) {
    const p = path.join(ordner, n);
    if (statSync(p).isDirectory()) aus.push(...routenDateien(p));
    else if (n === 'route.ts') aus.push(p);
  }
  return aus;
}

/** Ein Körper als Strom OHNE Content-Length (wie „chunked“) — nur so lässt sich die Grenze beim Lesen prüfen. */
function stromAnfrage(stuecke: number, groesse: number): Request {
  let i = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(c) { if (i++ < stuecke) c.enqueue(new Uint8Array(groesse).fill(65)); else c.close(); },
  });
  return new Request('http://test/x', { method: 'POST', body, duplex: 'half' } as RequestInit & { duplex: 'half' });
}

describe('M3/N1: Körper werden als Strom mit Grenze gelesen — nie erst ganz in den Speicher', () => {
  it('bytesBegrenzt bricht ohne Content-Length über der Grenze ab; darunter kommt alles an', async () => {
    await expect(bytesBegrenzt(stromAnfrage(10, 1024), 4096)).rejects.toBeInstanceOf(AnfrageZuGross);
    expect((await bytesBegrenzt(stromAnfrage(3, 1024), 4096)).byteLength).toBe(3072);
    expect(await textBegrenzt(new Request('http://test/x', { method: 'POST', body: 'hallo' }), 10)).toBe('hallo');
    await expect(textBegrenzt(new Request('http://test/x', { method: 'POST', body: 'x'.repeat(11) }), 10)).rejects.toBeInstanceOf(AnfrageZuGross);
  });

  it('keine Route liest den Körper mit req.arrayBuffer() oder req.text() — nur über bytesBegrenzt/textBegrenzt/jsonBegrenzt', () => {
    const funde = routenDateien('app/api').filter(p => /\breq(?:uest)?\.(?:arrayBuffer|text)\(\)/.test(lies(p)));
    expect(funde).toEqual([]);
    expect(lies('lib/sprache/hoeren.ts')).not.toMatch(/req\.arrayBuffer\(\)/);
    expect(lies('lib/gmail/meldung.ts')).not.toMatch(/req\.text\(\)/);
  });
});

describe('N1: Ton geht nur in bekannten Formaten an ffmpeg, nur mit lokalen Dateien', () => {
  const bytes = (...t: (number | string)[]) => {
    const aus: number[] = [];
    for (const x of t) if (typeof x === 'number') aus.push(x); else for (const c of x) aus.push(c.charCodeAt(0));
    while (aus.length < 16) aus.push(0);
    return new Uint8Array(aus);
  };
  it('WebM, Ogg, MP4, WAV, MP3 ja — Wiedergabelisten, Text und Leeres nein', () => {
    expect(tonArtErkannt(bytes(0x1a, 0x45, 0xdf, 0xa3))).toBe(true);
    expect(tonArtErkannt(bytes('OggS'))).toBe(true);
    expect(tonArtErkannt(bytes(0, 0, 0, 0x20, 'ftypM4A '))).toBe(true);
    expect(tonArtErkannt(bytes('RIFF', 0, 0, 0, 0, 'WAVE'))).toBe(true);
    expect(tonArtErkannt(bytes('ID3'))).toBe(true);
    expect(tonArtErkannt(bytes('#EXTM3U\n#EXT-X-'))).toBe(false);
    expect(tonArtErkannt(bytes('<?xml version'))).toBe(false);
    expect(tonArtErkannt(new Uint8Array(4))).toBe(false);
  });
  it('ffmpeg läuft mit -protocol_whitelist file', () => {
    const q = lies('lib/sprache/abschrift.ts');
    expect(q).toContain("'-protocol_whitelist', 'file', '-i', ein");
    expect(q).toMatch(/if \(!tonArtErkannt\(ton\)\) return/);
  });
});

describe('N2–N4: die Chat-Route kürzt nie still und hält den Bereich fest', () => {
  const route = lies('app/api/kimmi/route.ts');
  it('keine stille Kürzung von Nachricht, Kontext oder Auftrag — darüber ein Satz', () => {
    expect(route).not.toMatch(/message \?\? ''\)\.trim\(\)\.slice\(/);
    expect(route).not.toMatch(/payload\.context\.slice\(/);
    expect(route).not.toMatch(/String\(a\.input\.auftrag\)\.slice\(/);
    expect(route).toMatch(/if \(message\.length > KIMMI_GRENZEN\.nachricht\) return NextResponse\.json\(.*\{ status: 413 \}\);/);
    expect(route).toMatch(/payload\.context\.length > KIMMI_GRENZEN\.kontext\) return NextResponse\.json\(.*\{ status: 413 \}\);/);
  });
  it('ein gesetzter space gewinnt vor bereich; ein Manni-Thread ohne Bereich → 400', () => {
    expect(route).toContain("const gespraechBereich = nurBusiness ? 'business' : buehnenModus ?? bereichAus(payload.space) ?? (payload.bereich !== undefined ? bereichAus(payload.bereich) : null);");
    expect(route).toMatch(/if \(mitFaden && !buehnenModus && !bereichAus\(payload\.space\)\) return NextResponse\.json\([^\n]*status: 400/);
  });
});

describe('N5, N7, N8: Stapel, Gedächtnis, Push, Cockpit', () => {
  it('N5: „Bereich wählen“ legt für ein Konto „nur Business“ nie in Privat (alle Wege rufen bereichSetzen)', () => {
    const q = lies('lib/manni/stapel.ts');
    const teil = q.slice(q.indexOf('export async function bereichSetzen'), q.indexOf('export async function bereichSetzen') + 1200);
    expect(teil).toMatch(/if \(bereich === 'privat'\) \{[\s\S]*privatAusgeblendetFuer\(o\.von\)\.catch\(\(\) => true\)\) return \{ ok: false, status: 403/);
  });
  it('N7: Gedächtnis löschen mit Bau-Kennung, Person aus dem Tor, ohne Obergrenze gesucht, „nicht gefunden“ = 404', () => {
    const q = lies('app/api/manni/gedaechtnis/route.ts');
    const del = q.slice(q.indexOf('export async function DELETE'), q.indexOf('export async function PATCH'));
    expect(del).toContain('bauPruefen(req)');
    expect(del).toContain('raum: zugang.person, anzahl: Number.MAX_SAFE_INTEGER');
    expect(del).not.toMatch(/anzahl: 500/);
    expect(del).toMatch(/Nicht gefunden\.' \}, \{ status: 404 \}/);
    expect(q).not.toContain('personAus(req)');
  });
  it('N8: Test-Push gedrosselt; Brain-Übernahme im Cockpit nie für „nur Business“', () => {
    expect(lies('app/api/push/route.ts')).toMatch(/push-test:\$\{z\.person\}[\s\S]*pruefe\(bremse\)[\s\S]*429/);
    expect(lies('app/api/manni/cockpit/route.ts')).toMatch(/b\?\.quelle === 'brain'\) \{[\s\S]*privatAusgeblendetFuer\(zugang\.person\)[\s\S]*fehler\(403/);
  });
});

describe('M3: Caddy begrenzt Webhook-Körper vor der App', () => {
  it('beide Instanzen setzen request_body max_size für die Webhook-Pfade', () => {
    const caddy = lies('deploy/caddy/Caddyfile').split('\n').filter(z => !z.trim().startsWith('#')).join('\n');
    expect(caddy.match(/request_body @webhooks \{\s*max_size 1MB\s*\}/g)?.length).toBe(2);
    for (const p of ['/api/manni/whatsapp/webhook', '/api/zoe/whatsapp/webhook', '/api/whatsapp/webhook', '/api/brevo/webhook', '/api/whoop/webhook']) expect(caddy).toContain(p);
  });
});
