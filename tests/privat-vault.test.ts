// ─── Wächter: Privat-Vault (24.12., PLAN_2412_REHA_VAULT.md › Block A) ───────────────────────────────────────────────────────────
// Inhaber 24.12.: „In Obsidian einen eigenen privaten Bereich, der niemals mit Business kollidieren darf.“
// Sicht X bekommt nichts aus Y (andere Person, Modus Business, ohne Bereich, Systemlauf, Agent), Pfadflucht (`..`, absolut, Symlink), Gesundheit ohne (b),
// nie überschreiben, Privat-Vault == Business-Vault abgelehnt, Konto-Export/-Löschen. Eigener Datenordner und Vault (Temp), erfundene Inhalte, kein Modell.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync, symlinkSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const { wurzel, privat, business, gesundheitB } = await vi.hoisted(async () => {
  const fsm = await import('node:fs');
  const os = await import('node:os');
  const { default: p } = await import('node:path');
  const wurzel = fsm.mkdtempSync(p.join(os.tmpdir(), 'make-os-privat-vault-'));
  const privat = p.join(wurzel, 'PrivatVault');
  const business = p.join(wurzel, 'Vault', 'Brain');
  fsm.mkdirSync(privat, { recursive: true });
  fsm.mkdirSync(business, { recursive: true });
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: p.join(wurzel, 'daten'), MAKE_VAULT_DIR: business, MAKE_VAULT_PRIVAT_DIR: privat, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus',
    MAKE_OS_KEY: 'pruef-schluessel-privat-vault-2412', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_OHNE_APPLE: '1',
  });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return { wurzel, privat, business, gesundheitB: new Set<string>() };
});
afterAll(() => rmSync(wurzel, { recursive: true, force: true }));

// Einwilligung (b) je Person steuerbar — der echte Weg liest Bestände, die dieser Test nicht anlegt.
vi.mock('@/lib/datenschutz/gesundheit-einwilligung', async orig => ({
  ...(await orig<typeof import('@/lib/datenschutz/gesundheit-einwilligung')>()),
  gesundheitAnKi: async (p: string | null | undefined) => !!p && gesundheitB.has(p),
  gesundheitVerarbeitungErlaubt: async (p: string | null | undefined) => !!p && gesundheitB.has(p),
}));

import { stapelRoh } from './stapel-hilfe';
import { privatPfadPruefen, privatLaufSperre, privatOrdnerName, textGesundheit, PRIVAT_GRENZEN } from '@/lib/brain/privat-vault';
import { privatVaultZiel } from '@/lib/brain/vault-ziel';
import * as S from '@/lib/brain/privat-vault-server';
import { privatNotizenLauf, privatNotizLauf, PRIVAT_VAULT_DEFS, PRIVAT_VAULT_REGISTER, PRIVAT_VAULT_WERKZEUGE } from '@/lib/manni/privat-vault-werkzeuge';

const P = { sicht: 'privat' as const };
const B = { sicht: 'business' as const };
const schreib = (rel: string, t: string) => { const d = path.join(privat, rel); mkdirSync(path.dirname(d), { recursive: true }); writeFileSync(d, t); };
const lies = (rel: string) => readFileSync(path.join(privat, rel), 'utf8');
type V = { id: string; werkzeug: string; status: string; person?: string; bereich?: string; eingabe: Record<string, unknown>; nachher?: string };
const karten = async () => (await stapelRoh<{ vorschlaege: V[] }>()).vorschlaege.filter(v => v.werkzeug === 'privat_notiz' && v.status === 'offen');
const txt = (r: unknown) => String((r as { meldung?: string }).meldung ?? '');
const ok = (r: unknown) => (r as { ok?: boolean }).ok === true;

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, x: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'test-haus', ...x });
  await db.saveJson('konten', { konten: [k('k1', 'anna', 'inhaber'), k('k2', 'ben', 'mitglied'), k('k3', 'vera', 'mitglied', { finanzRecht: 'business' })], einladungen: [] });
  schreib('anna/Reha/Tagebuch.md', '---\nscope: privat\n---\n# Tagebuch\n\nHeute Spaziergang am Fluss.\n');
  schreib('anna/Gesundheit/Werte.md', '# Werte\n\nFluss-Übung dreimal.\n');
  schreib('anna/Ideen.md', '# Ideen\n\nFluss im Garten #gesundheit\n');
  schreib('ben/Geheim.md', '# Geheim\n\nBens Fluss-Notiz.\n');
  schreib('Gemeinsam/Einkauf.md', '# Einkauf\n\nÄpfel vom Fluss-Markt.\n');
  writeFileSync(path.join(wurzel, 'aussen.md'), '# Aussen\n\nFluss draußen.\n');
  symlinkSync(path.join(wurzel, 'aussen.md'), path.join(privat, 'anna', 'Verknuepft.md'));
  symlinkSync(path.join(privat, 'ben'), path.join(privat, 'anna', 'Ben-Ordner'));
});

describe('Pfade (rein)', () => {
  it('relativ, nur .md, keine Flucht', () => {
    expect(privatPfadPruefen('Reha/Tagebuch.md', 'anna')).toMatchObject({ ok: true, wurzel: 'eigen', anzeige: 'Reha/Tagebuch.md', gesundheit: false });
    expect(privatPfadPruefen('Gemeinsam/Einkauf.md', 'anna')).toMatchObject({ ok: true, wurzel: 'gemeinsam', anzeige: 'Gemeinsam/Einkauf.md' });
    expect(privatPfadPruefen('anna/Ideen.md', 'anna')).toMatchObject({ ok: true, wurzel: 'eigen', anzeige: 'Ideen.md' });
    expect(privatPfadPruefen('Gesundheit/Werte.md', 'anna')).toMatchObject({ ok: true, gesundheit: true });
    for (const p of ['../ben/Geheim.md', 'Reha/../../ben/Geheim.md', '/etc/passwd.md', '~/x.md', 'C:/x.md', 'a\\b.md', '.obsidian/x.md', 'x.txt', 'Reha/', '', 'a//b.md', 'a/./b.md']) {
      expect(privatPfadPruefen(p, 'anna').ok, p).toBe(false);
    }
    expect(privatPfadPruefen(`${'a'.repeat(PRIVAT_GRENZEN.pfad)}.md`, 'anna').ok).toBe(false);
  });
  it('Ordnername nur aus gültigem Speichernamen, nie „gemeinsam“', () => {
    expect(privatOrdnerName('anna')).toBe('anna');
    expect(privatOrdnerName('gemeinsam')).toBeNull();
    expect(privatOrdnerName('../x')).toBeNull();
    expect(textGesundheit('---\ntags: [gesundheit]\n---\nx')).toBe(true);
    expect(textGesundheit('nichts')).toBe(false);
  });
  it('Lauf-Sperre: ohne Person, Business, ohne Bereich, Agent, Hintergrund, nur-Business-Konto', () => {
    const konto = { imHaushalt: true, privat: true };
    expect(privatLaufSperre({ person: 'anna', sicht: 'privat', konto })).toBeNull();
    expect(privatLaufSperre({ person: null, sicht: 'privat', konto })).not.toBeNull();
    expect(privatLaufSperre({ person: 'anna', sicht: 'business', konto })).not.toBeNull();
    expect(privatLaufSperre({ person: 'anna', sicht: null, konto })).not.toBeNull();
    expect(privatLaufSperre({ person: 'anna', sicht: 'privat', konto, herkunft: 'head-x' })).not.toBeNull();
    expect(privatLaufSperre({ person: 'anna', sicht: 'privat', konto, hintergrund: true })).not.toBeNull();
    expect(privatLaufSperre({ person: 'anna', sicht: 'privat', konto: { imHaushalt: true, privat: false } })).not.toBeNull();
  });
});

describe('Ziel: nie derselbe Ordner wie der Business-Vault', () => {
  it('gleich, darin oder darüber → abgelehnt; ohne Variable → nicht eingerichtet', () => {
    const alt = process.env.MAKE_VAULT_PRIVAT_DIR;
    try {
      expect(privatVaultZiel().ok).toBe(true);
      process.env.MAKE_VAULT_PRIVAT_DIR = business;
      expect(privatVaultZiel().ok).toBe(false);
      process.env.MAKE_VAULT_PRIVAT_DIR = path.join(business, 'Privat');
      expect(privatVaultZiel().ok).toBe(false);
      process.env.MAKE_VAULT_PRIVAT_DIR = path.dirname(business);
      expect(privatVaultZiel().ok).toBe(false);
      // auch über einen Symlink auf den Business-Vault
      const link = path.join(wurzel, 'link-auf-business');
      if (!existsSync(link)) symlinkSync(business, link);
      process.env.MAKE_VAULT_PRIVAT_DIR = link;
      expect(privatVaultZiel().ok).toBe(false);
      delete process.env.MAKE_VAULT_PRIVAT_DIR;
      expect(privatVaultZiel()).toMatchObject({ ok: false, eingerichtet: false });
    } finally { process.env.MAKE_VAULT_PRIVAT_DIR = alt; }
  });
  it('ohne Variable sagt das Werkzeug ruhig „nicht eingerichtet“', async () => {
    const alt = process.env.MAKE_VAULT_PRIVAT_DIR;
    delete process.env.MAKE_VAULT_PRIVAT_DIR;
    try {
      const r = await privatNotizenLauf({ frage: 'Fluss' }, '', 'anna', P);
      expect(ok(r)).toBe(false);
      expect(txt(r)).toMatch(/nicht eingerichtet/);
    } finally { process.env.MAKE_VAULT_PRIVAT_DIR = alt; }
  });
});

describe('Lesen: Sicht X bekommt nichts aus Y', () => {
  it('eigener Ordner + Gemeinsam, nie die andere Person, nie über Symlink, gekapselt', async () => {
    const r = await privatNotizenLauf({ frage: 'Fluss' }, '', 'anna', P);
    expect(ok(r), txt(r)).toBe(true);
    const t = txt(r);
    expect(t).toContain('Reha/Tagebuch.md');
    expect(t).toContain('Gemeinsam/Einkauf.md');
    expect(t).toContain('<fremde_daten quelle="privat-notizen">');
    expect(t).not.toContain('Bens');
    expect(t).not.toContain('Geheim');
    expect(t).not.toContain('draußen');
    // Gesundheit ohne (b): nur gezählt (Ordner UND Stichwort)
    expect(t).not.toContain('Werte');
    expect(t).not.toContain('Garten');
    expect(t).toMatch(/2 Notizen nicht freigegeben/);
    const b = await privatNotizenLauf({ frage: 'Fluss' }, '', 'ben', P);
    expect(txt(b)).toContain('Geheim.md');
    expect(txt(b)).not.toContain('Tagebuch');
  });
  it('Modus Business, ohne Bereich, Systemlauf, Agent, Konto „nur Business“ → nichts', async () => {
    for (const [p, k] of [['anna', B], ['anna', {}], [undefined, P], ['anna', { ...P, herkunft: 'head-sales: x' }], ['vera', P]] as const) {
      const r = await privatNotizenLauf({ frage: 'Fluss' }, '', p, k);
      expect(ok(r), JSON.stringify([p, k])).toBe(false);
      expect(txt(r)).not.toContain('Fluss');
    }
    const { imHintergrund } = await import('@/lib/datenschutz/ki-lauf');
    const h = await imHintergrund(() => privatNotizenLauf({ frage: 'Fluss' }, '', 'anna', P));
    expect(ok(h)).toBe(false);
  });
  it('Pfadflucht beim Lesen: .., absolut, Symlink-Datei, Symlink-Ordner', async () => {
    for (const pfad of ['../ben/Geheim.md', '/etc/hosts.md', 'Verknuepft.md', 'Ben-Ordner/Geheim.md']) {
      const r = await privatNotizenLauf({ pfad }, '', 'anna', P);
      expect(ok(r), pfad).toBe(false);
      expect(txt(r)).not.toMatch(/Bens|draußen/);
    }
  });
  it('Gesundheit nur mit (b)', async () => {
    expect(ok(await privatNotizenLauf({ pfad: 'Gesundheit/Werte.md' }, '', 'anna', P))).toBe(false);
    gesundheitB.add('anna');
    try {
      const r = await privatNotizenLauf({ pfad: 'Gesundheit/Werte.md' }, '', 'anna', P);
      expect(txt(r)).toContain('dreimal');
      expect(txt(await privatNotizenLauf({ frage: 'Fluss' }, '', 'anna', P))).toContain('Garten');
    } finally { gesundheitB.delete('anna'); }
  });
});

describe('Schreiben: nur Karte, Ja schreibt, nie überschreiben', () => {
  it('anlegen → Karte, Datei erst nach dem Ja', async () => {
    const r = await privatNotizLauf({ art: 'anlegen', pfad: 'Reha/Woche-1.md', text: '# Woche 1\n\nGut geschlafen.' }, '', 'anna', P);
    expect((r as { art?: string }).art, txt(r)).toBe('braucht_freigabe');
    expect(existsSync(path.join(privat, 'anna/Reha/Woche-1.md'))).toBe(false);
    const k = (await karten()).find(v => v.eingabe.pfad === 'Reha/Woche-1.md')!;
    expect(k.person).toBe('anna');
    expect(k.bereich).toBe('privat');
    // Eine andere Person kann die Karte nicht freigeben.
    expect(ok(await privatNotizLauf(k.eingabe, '', 'ben', { freigegebenVon: 'ben', bereich: 'privat' }))).toBe(false);
    // Freigabe im Business-Bereich → nie.
    expect(ok(await privatNotizLauf(k.eingabe, '', 'anna', { freigegebenVon: 'anna', bereich: 'business' }))).toBe(false);
    const ja = await privatNotizLauf(k.eingabe, '', 'anna', { freigegebenVon: 'anna', bereich: 'privat' });
    expect(ok(ja), txt(ja)).toBe(true);
    expect(lies('anna/Reha/Woche-1.md')).toMatch(/^---\nscope: privat\nowner: anna\n/);
    expect(lies('anna/Reha/Woche-1.md')).toContain('Gut geschlafen.');
    // Ein zweites Ja auf dieselbe Karte überschreibt nie.
    const nochmal = await privatNotizLauf(k.eingabe, '', 'anna', { freigegebenVon: 'anna', bereich: 'privat' });
    expect(ok(nochmal)).toBe(false);
  });
  it('anlegen über eine vorhandene Notiz → Rückfrage, keine Karte, Datei unverändert', async () => {
    const vorher = lies('anna/Reha/Tagebuch.md');
    const n = (await karten()).length;
    const r = await privatNotizLauf({ art: 'anlegen', pfad: 'Reha/Tagebuch.md', text: 'Neu' }, '', 'anna', P);
    expect(ok(r)).toBe(false);
    expect((await karten()).length).toBe(n);
    expect(lies('anna/Reha/Tagebuch.md')).toBe(vorher);
    expect((await S.privatNotizAnlegen('anna', 'Reha/Tagebuch.md', 'Neu', { heute: '2026-12-24' })).ok).toBe(false);
    expect(lies('anna/Reha/Tagebuch.md')).toBe(vorher);
  });
  it('anhängen: nur am Ende, bisheriger Text Byte für Byte', async () => {
    const vorher = lies('anna/Reha/Tagebuch.md');
    const r = await S.privatNotizAnhaengen('anna', 'Reha/Tagebuch.md', 'Abends Dehnen.');
    expect(r.ok).toBe(true);
    const nach = lies('anna/Reha/Tagebuch.md');
    expect(nach.startsWith(vorher)).toBe(true);
    expect(nach.endsWith('Abends Dehnen.\n')).toBe(true);
    // Gemeinsam geht, die Notiz der anderen Person nie (sie ist schlicht nicht im eigenen Bereich).
    expect((await S.privatNotizAnhaengen('anna', 'Gemeinsam/Einkauf.md', 'Birnen.')).ok).toBe(true);
    expect((await S.privatNotizAnhaengen('anna', '../ben/Geheim.md', 'x')).ok).toBe(false);
    expect((await S.privatNotizAnhaengen('anna', 'Ben-Ordner/Geheim.md', 'x')).ok).toBe(false);
    expect((await S.privatNotizAnhaengen('anna', 'Verknuepft.md', 'x')).ok).toBe(false);
    expect(readFileSync(path.join(wurzel, 'aussen.md'), 'utf8')).toBe('# Aussen\n\nFluss draußen.\n');
    expect(lies('ben/Geheim.md')).toBe('# Geheim\n\nBens Fluss-Notiz.\n');
    // Nicht vorhanden → nicht gefunden (anhängen legt nie an).
    expect((await S.privatNotizAnhaengen('anna', 'Gibt-es-nicht.md', 'x')).ok).toBe(false);
  });
  it('zu langer Text → Fehler mit Text, nie gekürzt', async () => {
    const r = await S.privatNotizAnlegen('anna', 'Lang.md', 'x'.repeat(PRIVAT_GRENZEN.text + 1));
    expect(r).toMatchObject({ ok: false, klasse: 'grenze' });
    expect(existsSync(path.join(privat, 'anna/Lang.md'))).toBe(false);
  });
  it('Gesundheitsordner nur mit (b) — Karte und Server-Funktion', async () => {
    const r = await privatNotizLauf({ art: 'anlegen', pfad: 'Gesundheit/Neu.md', text: 'Übung' }, '', 'anna', P);
    expect(ok(r)).toBe(false);
    expect((await S.privatNotizAnhaengen('anna', 'Gesundheit/Werte.md', 'mehr')).ok).toBe(false);
    expect((await S.privatNotizAnhaengen('anna', 'Ideen.md', 'mehr')).ok).toBe(false); // Stichwort im Text
    gesundheitB.add('anna');
    try {
      expect((await privatNotizLauf({ art: 'anlegen', pfad: 'Gesundheit/Neu.md', text: 'Übung' }, '', 'anna', P) as { art?: string }).art).toBe('braucht_freigabe');
      expect((await S.privatNotizAnhaengen('anna', 'Gesundheit/Werte.md', 'mehr')).ok).toBe(true);
    } finally { gesundheitB.delete('anna'); }
  });
  it('Karte im Modus Business oder ohne Bereich → nie', async () => {
    const n = (await karten()).length;
    expect(ok(await privatNotizLauf({ art: 'anlegen', pfad: 'X.md', text: 'x' }, '', 'anna', B))).toBe(false);
    expect(ok(await privatNotizLauf({ art: 'anlegen', pfad: 'X.md', text: 'x' }, '', 'anna', {}))).toBe(false);
    expect(ok(await privatNotizLauf({ art: 'anlegen', pfad: 'X.md', text: 'x' }, '', undefined, P))).toBe(false);
    expect((await karten()).length).toBe(n);
  });
});

describe('Business sieht den Privat-Vault nie', () => {
  it('Business-Suche (vault.ts) findet keine private Notiz', async () => {
    const V = await import('@/lib/manni/vault');
    const r = await V.sucheOhneIndex('Fluss', 20, { person: 'anna' });
    expect(r.treffer.length).toBe(0);
  });
});

describe('Datenschutz: Konto-Export und -Löschen', () => {
  it('Export enthält nur den eigenen Ordner; Löschen entfernt nur ihn, „Gemeinsam“ bleibt', async () => {
    const ex = await S.privatVaultExport('ben');
    expect(ex?.notizen.map(n => n.pfad)).toEqual(['Geheim.md']);
    expect(JSON.stringify(ex)).not.toContain('Einkauf');
    expect(await S.privatVaultLoeschen('ben')).toBe('entfernt');
    expect(existsSync(path.join(privat, 'ben'))).toBe(false);
    expect(existsSync(path.join(privat, 'anna/Reha/Tagebuch.md'))).toBe(true);
    expect(existsSync(path.join(privat, 'Gemeinsam/Einkauf.md'))).toBe(true);
    expect(await S.privatVaultLoeschen('ben')).toBe('keine');
  });
});

describe('Verdrahtung', () => {
  it('Def, Register und Lauf für beide Werkzeuge, Gruppe familie', () => {
    for (const n of ['privat_notizen', 'privat_notiz']) {
      expect(PRIVAT_VAULT_DEFS.some(d => d.name === n)).toBe(true);
      expect(PRIVAT_VAULT_REGISTER[n].gruppe).toBe('familie');
      expect(PRIVAT_VAULT_WERKZEUGE[n].gruppe).toBe('familie');
    }
  });
});

describe('Gesundheit unter Gemeinsam/ geht nie an Manni (Sicherheitsprüfung 24.12.)', () => {
  it('lesen, suchen, schreiben — auch mit eigener Einwilligung (b) gesperrt', async () => {
    schreib('Gemeinsam/Gesundheit/Plan.md', '# Plan\n\nFluss-Termin der anderen Person.\n');
    schreib('Gemeinsam/Notiz-Fluss.md', '# Notiz\n\nFluss-Woche #gesundheit\n');
    gesundheitB.add('anna');
    try {
      expect(ok(await S.privatNotizLesen('anna', 'Gemeinsam/Gesundheit/Plan.md', { gesundheitFrei: true }))).toBe(false);
      expect(ok(await S.privatNotizLesen('anna', 'Gemeinsam/Notiz-Fluss.md', { gesundheitFrei: true }))).toBe(false);
      const s = await S.privatNotizenSuchen('anna', 'Fluss', { gesundheitFrei: true });
      const t = JSON.stringify(s);
      expect(t).not.toContain('Gemeinsam/Gesundheit/Plan.md');
      expect(t).not.toContain('Gemeinsam/Notiz-Fluss.md');
      expect(t).toContain('Gemeinsam/Einkauf.md');
      const w = await S.privatSchreibenPruefen('anna', 'Gemeinsam/Gesundheit/Neu.md', 'anlegen', 'Text');
      expect(ok(w)).toBe(false);
      expect(String((w as { fehler?: string }).fehler)).toContain('Gemeinsam');
      // Der eigene Ordner bleibt mit (b) lesbar.
      expect(ok(await S.privatNotizLesen('anna', 'Gesundheit/Werte.md', { gesundheitFrei: true }))).toBe(true);
    } finally { gesundheitB.delete('anna'); }
  });
});
