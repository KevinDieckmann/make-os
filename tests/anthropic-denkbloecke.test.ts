import { describe, it, expect } from 'vitest';
import { ohneDenkBloecke } from '@/lib/anthropic';

describe('ohneDenkBloecke (23.12.)', () => {
  it('entfernt nur Denk-Blöcke aus Antworten des Modells, Werkzeug-Aufrufe und Nutzer-Nachrichten bleiben', () => {
    const m = [
      { role: 'user', content: 'Frage' },
      { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'tool_use', id: 't1', name: 'a', input: {} }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'ok' }] },
      { role: 'assistant', content: [{ type: 'redacted_thinking', data: 'y' }] },
    ];
    const r = ohneDenkBloecke(m);
    expect(r.entfernt).toBe(2);
    expect(r.messages[0]).toBe(m[0]);
    expect((r.messages[1] as { content: { type: string }[] }).content.map(b => b.type)).toEqual(['tool_use']);
    expect((r.messages[3] as { content: { type: string }[] }).content.map(b => b.type)).toEqual(['text']);
  });
});

describe('24.12.: KI-Diagnose nie in Produktion', () => {
  it('wirkt nur ohne https-Adresse und wird von keinem Ausroll-Weg gesetzt', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    expect(readFileSync('lib/anthropic.ts', 'utf8')).toMatch(/MAKE_OS_KI_DIAG === '1' && !String\(process\.env\.MAKE_OS_ADRESSE/);
    const dateien = ['docker-compose.yml', 'Dockerfile', ...readdirSync('deploy').filter(n => !n.includes('.') || /\.(sh|yml|yaml|env|service|conf)$/.test(n)).map(n => `deploy/${n}`)];
    for (const d of dateien) { let t = ''; try { t = readFileSync(d, 'utf8'); } catch { continue; } expect(t, d).not.toMatch(/MAKE_OS_KI_DIAG/); }
  });
});
