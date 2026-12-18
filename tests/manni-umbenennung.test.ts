// ─── ZOE heißt Manni, auch intern (14.12.) — Wächter für das, was dabei NICHT kaputtgehen darf ─────────────────────────────────────────
// Kevin: „Namen auf der Platte bleiben“ — Bestände (`zoe-verlauf` …) und gespeicherte Werte ('zoe' als Stapel-Art …) behalten ihre Namen.
// Alte Adressen bleiben gültig (WhatsApp-Webhook bei Meta, offene Tabs, Arbeiter), rechtliche Wortlaute früherer Fassungen bleiben wörtlich.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { codeAus } from '@/lib/manni-whatsapp/kanal';
import { namenswechselHeben } from '@/lib/crm/datenschutz';

describe('Alte Adressen bleiben gültig', () => {
  const cfg = readFileSync('next.config.mjs', 'utf8');
  it('API: /api/zoe/… → /api/manni/… als Rewrite (POST bleibt POST), Seite /zoe → /manni', () => {
    expect(cfg).toContain("{ source: '/api/zoe/:pfad*', destination: '/api/manni/:pfad*' }");
    expect(cfg).toContain("{ source: '/api/aufgaben/zoe', destination: '/api/aufgaben/manni' }");
    expect(cfg).toContain("{ source: '/api/state/zoe-verlauf', destination: '/api/state/manni-verlauf' }");
    expect(cfg).toContain("{ source: '/zoe', destination: '/manni', permanent: false }");
    expect(existsSync('app/manni/page.tsx')).toBe(true);
    expect(existsSync('app/zoe')).toBe(false);
  });
  it('der bei Meta eingetragene Webhook (alt) und der neue sind offen', () => {
    const mw = readFileSync('middleware.ts', 'utf8');
    const re = /const ZOE_WHATSAPP_WEBHOOK = (\/.*\/);/.exec(mw);
    expect(re).not.toBeNull();
    const muster = eval(re![1]) as RegExp; // eslint-disable-line no-eval
    expect(muster.test('/api/zoe/whatsapp/webhook')).toBe(true);
    expect(muster.test('/api/manni/whatsapp/webhook')).toBe(true);
    expect(muster.test('/api/manni/whatsapp')).toBe(false);
  });
  it('der Arbeiter ruft die neuen Adressen', () => {
    const w = readFileSync('worker.mjs', 'utf8');
    expect(w).toContain('/api/manni/takt');
    expect(w).not.toContain('/api/zoe/');
  });
});

describe('Gespeichertes behält seinen Namen', () => {
  it('Bestände heißen auf der Platte weiter zoe-…', () => {
    const quellen = ['lib/manni/stapel.ts', 'lib/manni/protokoll.ts', 'lib/manni/stapel-ablage.ts', 'lib/manni/ablagen.ts'].filter(existsSync).map(f => readFileSync(f, 'utf8')).join('\n');
    expect(quellen).toMatch(/'zoe-(stapel|protokoll)/);
  });
  it('WhatsApp-Code: neuer Link „Manni CODE“ und alter „ZOE CODE“ werden beide erkannt', () => {
    expect(codeAus('Manni 7K4P2Q')).toBe('7K4P2Q');
    expect(codeAus('ZOE 7K4P2Q')).toBe('7K4P2Q');
    expect(codeAus('7K4P2Q')).toBe('7K4P2Q');
  });
});

describe('Rechtliche Wortlaute früherer Fassungen bleiben wörtlich', () => {
  it('Gesundheit (Fassung 05.10.), WhatsApp-Einwilligung und Telegram-Hinweis nennen weiter ZOE', () => {
    const g = readFileSync('lib/datenschutz/gesundheit-einwilligung.ts', 'utf8');
    const alt = g.slice(g.indexOf('const TEXTE_2026_10_05'), g.indexOf('};', g.indexOf('const TEXTE_2026_10_05')));
    expect(alt).toContain('An die KI geben (ZOE, Anthropic — USA)');
    expect(alt).not.toContain('Manni');
    const k = readFileSync('lib/manni-whatsapp/kanal.ts', 'utf8');
    expect(k).toContain("'ZOE darf mich auf WhatsApp erreichen'");
    expect(k).toContain("'zoe-whatsapp-2026-10-08'");
    expect(readFileSync('lib/datenschutz/telegram-text.ts', 'utf8')).toMatch(/TELEGRAM_VOLL_HINWEIS = '[^']*ZOEs Antworten/);
  });
});

describe('Verzeichnis: unveränderte Einträge mit „ZOE“ ziehen auf den Manni-Text nach', () => {
  const standard = [{ id: 'vv-x', name: 'Manni auf WhatsApp', zweck: 'Manni erreicht die Person', daten: 'Nachrichten an Manni' }] as never[];
  it('wörtlich alter Text → neuer Text; von Hand geänderter bleibt', () => {
    const vorher = [{ id: 'vv-x', name: 'ZOE auf WhatsApp', zweck: 'ZOE erreicht die Person (eigene Ergänzung)', daten: 'Nachrichten an ZOE' }] as never[];
    const r = namenswechselHeben(vorher, standard) as unknown as Record<string, string>[];
    expect(r[0].name).toBe('Manni auf WhatsApp');
    expect(r[0].daten).toBe('Nachrichten an Manni');
    expect(r[0].zweck).toBe('ZOE erreicht die Person (eigene Ergänzung)');
    expect(namenswechselHeben(r as never[], standard)).toEqual(r);
  });
});
