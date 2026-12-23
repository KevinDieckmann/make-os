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
