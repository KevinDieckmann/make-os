// ─── Leerer Abschluss nach Werkzeug-Ergebnissen: genau EIN Nachfassen (20.12., Prüfgespräche „Chance anlegen“) ─────────────────────────────
// Modell als Fake (kein Netz). Nach einer Werkzeug-Runde liefert es einmal nichts — die Schleife fragt einmal nach, ohne ein Werkzeug erneut
// auszuführen; liefert es wieder nichts, bleibt der verständliche Fehlersatz.
import { describe, it, expect, vi, beforeEach } from 'vitest';

type R = { ok: boolean; status: number; text: string; stopReason?: string; error?: string; raw?: unknown; usage?: unknown };
let antworten: R[] = [];
const gesendet: unknown[][] = [];
vi.mock('@/lib/anthropic', async orig => {
  const echt = await orig<typeof import('@/lib/anthropic')>();
  return { ...echt, askText: vi.fn(async (o: { messages: unknown[] }) => { gesendet.push(JSON.parse(JSON.stringify(o.messages))); return antworten.shift() ?? { ok: true, status: 200, text: 'Fertig.', stopReason: 'end_turn', raw: { content: [{ type: 'text', text: 'Fertig.' }] } }; }) };
});

const werkzeug: R = { ok: true, status: 200, text: '', stopReason: 'tool_use', raw: { content: [{ type: 'tool_use', id: 't1', name: 'a', input: {} }] } };
const leer: R = { ok: false, status: 200, text: '', stopReason: 'end_turn', error: 'leere Antwort', raw: { content: [] } };
const text: R = { ok: true, status: 200, text: 'Chance ist vorbereitet.', stopReason: 'end_turn', raw: { content: [{ type: 'text', text: 'Chance ist vorbereitet.' }] } };
const basis = () => ({ system: 'S', messages: [{ role: 'user', content: 'Frage' }] as unknown[], tools: [{ name: 'a' }], runden: 3,
  zustand: { fremdGelesen: false, vertraulich: false, kategorien: ['allgemein' as const] }, ask: { maxTokens: 1000, timeoutMs: 60_000, zweck: 'test', ki: { lauf: 'gespraech' as const, person: 'person-a' } } });

beforeEach(() => { antworten = []; gesendet.length = 0; });

describe('Schleife: leerer Abschluss', () => {
  it('fasst nach einer Werkzeug-Runde einmal nach — das Werkzeug läuft nur einmal, die Antwort steht da', async () => {
    const { schleife, LEER_NACHFASSEN } = await import('@/lib/agenten/schleife');
    antworten = [werkzeug, leer, text];
    let n = 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const aus = await schleife({ ...basis(), ausfuehren: async () => { n++; return { inhalt: 'ok', ok: true }; } } as any);
    expect(n).toBe(1);
    expect(aus.status).not.toBe('fehler');
    expect(aus.text).toContain('Chance ist vorbereitet.');
    expect(JSON.stringify(gesendet.at(-1))).toContain(LEER_NACHFASSEN.slice(0, 40));
  });
  it('bleibt es nach dem ersten Nachfassen leer, fragt die Schleife ein zweites Mal OHNE Denken (23.12.) — dann steht die Antwort da', async () => {
    const { askText } = await import('@/lib/anthropic');
    const { schleife } = await import('@/lib/agenten/schleife');
    antworten = [werkzeug, leer, leer, text];
    let n = 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const aus = await schleife({ ...basis(), ausfuehren: async () => { n++; return { inhalt: 'ok', ok: true }; } } as any);
    expect(n).toBe(1);
    expect(aus.status).not.toBe('fehler');
    expect(aus.text).toContain('Chance ist vorbereitet.');
    const aufrufe = (askText as unknown as { mock: { calls: [{ toolChoice?: string; ohneDenken?: boolean }][] } }).mock.calls;
    const letzter = aufrufe[aufrufe.length - 1][0];
    expect(letzter.ohneDenken).toBe(true);
    expect(letzter.toolChoice).toBe('none');
  });
  it('bleibt es auch ohne Denken leer, fasst die Schleife ein drittes Mal mit dem Modell der Stufe „stark“ nach (24.12.) — dann steht die Antwort da', async () => {
    const { askText } = await import('@/lib/anthropic');
    const { schleife, ersatzModellFuer } = await import('@/lib/agenten/schleife');
    antworten = [werkzeug, leer, leer, leer, text];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const aus = await schleife({ ...basis(), ausfuehren: async () => ({ inhalt: 'ok', ok: true }) } as any);
    expect(aus.status).not.toBe('fehler');
    expect(aus.text).toContain('Chance ist vorbereitet.');
    const aufrufe = (askText as unknown as { mock: { calls: [{ model?: string; toolChoice?: string }][] } }).mock.calls;
    const letzter = aufrufe[aufrufe.length - 1][0];
    expect(letzter.model).toBe(ersatzModellFuer(undefined));
    expect(letzter.toolChoice).toBe('none');
  });
  it('bleibt es auch beim Ersatzmodell leer, endet der Lauf mit dem Fehlersatz — höchstens drei Nachfassen', async () => {
    const { schleife } = await import('@/lib/agenten/schleife');
    antworten = [werkzeug, leer, leer, leer, leer, text];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const aus = await schleife({ ...basis(), ausfuehren: async () => ({ inhalt: 'ok', ok: true }) } as any);
    expect(aus.status).toBe('fehler');
    expect(gesendet).toHaveLength(5);
  });
  it('Ersatzmodell: nie dasselbe Modell wie das laufende', async () => {
    const { ersatzModellFuer } = await import('@/lib/agenten/schleife');
    const stark = ersatzModellFuer(undefined)!;
    expect(stark).toBeTruthy();
    expect(ersatzModellFuer(stark)).toBeNull();
  });
  it('ohne vorherige Werkzeug-Runde wird nicht nachgefasst', async () => {
    const { schleife } = await import('@/lib/agenten/schleife');
    antworten = [leer, text];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const aus = await schleife({ ...basis(), ausfuehren: async () => ({ inhalt: 'ok', ok: true }) } as any);
    expect(aus.status).toBe('fehler');
    expect(gesendet).toHaveLength(1);
  });
});

describe('Schleife: Nachfassen fragt nur Text ab', () => {
  it('das Nachfassen schickt toolChoice none und wenig Denken', async () => {
    const { askText } = await import('@/lib/anthropic');
    const { schleife } = await import('@/lib/agenten/schleife');
    antworten = [werkzeug, leer, text];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await schleife({ ...basis(), ausfuehren: async () => ({ inhalt: 'ok', ok: true }) } as any);
    const aufrufe = (askText as unknown as { mock: { calls: [{ toolChoice?: string; effort?: string }][] } }).mock.calls;
    const letzter = aufrufe[aufrufe.length - 1][0];
    expect(letzter.toolChoice).toBe('none');
    expect(letzter.effort).toBe('low');
  });
  it('Ersatzmodell beachtet die Inhaber-Einstellung der Stufen (24.12.)', async () => {
    const [{ ersatzModellFuer }, { stufenModelle }] = await Promise.all([import('@/lib/agenten/schleife'), import('@/lib/ki/modelle')]);
    const einst = 'neu' as const;
    const stark = stufenModelle({}, einst).stark;
    expect(ersatzModellFuer('anderes-modell', {}, einst)).toBe(stark);
    expect(ersatzModellFuer(stark, {}, einst)).toBeNull();
  });
});
