// ─── Abendlicht (28.11.): das warme Design nur der privaten Instanz ─────────────────────────────────────────────────────────────
// Wächter: ohne Variable und in `business` sind die Farb-Token bit-gleich zum Stand davor; nur `privat` nimmt die Abendlicht-Werte.
// Dazu: der Rhythmus des Paares in Worten trägt nie eine Zahl, und Heute zeigt in privat keine reinen Zahlenkarten im Standard.
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { InstanzArt } from '@/lib/instanz/art';
import { wirSatz, WIR_VORSCHLAG } from '@/lib/familie/wir-satz';
import type { Rhythmus } from '@/lib/familie/logik';

const VARS = ['NEXT_PUBLIC_MAKE_OS_INSTANZ', 'MAKE_OS_INSTANZ'] as const;
const vorher = Object.fromEntries(VARS.map(v => [v, process.env[v]]));
afterEach(() => {
  for (const v of VARS) { if (vorher[v] === undefined) delete process.env[v]; else process.env[v] = vorher[v]; }
  vi.resetModules();
});

async function inArt(art: InstanzArt | null) {
  vi.resetModules();
  for (const v of VARS) { if (art === null) delete process.env[v]; else process.env[v] = art; }
  const [design, osData] = await Promise.all([import('@/lib/make-one/design'), import('@/lib/make-one/os-data')]);
  return { design, osData };
}

describe('Abendlicht', () => {
  it('voll und business: Farben wie bisher (bit-gleich)', async () => {
    for (const art of [null, 'business'] as const) {
      const { design, osData } = await inArt(art);
      expect(design.FARBE.grund).toBe('#0B0E10');
      expect(design.FARBE.aktiv).toBe('#58D9CD');
      expect(design.LEUCHT.beziehung).toBe('#FF7EB6');
      expect(design.FOKUS_LICHT).toBe('#5AD7F2');
      expect(design.TIEF.tiefer('#112233')).toBe('color-mix(in srgb, #112233 55%, #0B0E10)');
      expect(design.FLAECHE_STIL.gehoben.background).toBe('linear-gradient(165deg, #1A2024 0%, #12171A 100%)');
      expect(design.SCHRIFT.display).toContain('var(--schrift-display)');
      expect(osData.THEME.void).toBe('#0B0E10');
      expect(osData.THEME.accent).toBe('#58D9CD');
    }
  });

  it('privat: warme Werte und Serifen-Titel', async () => {
    const { design, osData } = await inArt('privat');
    expect(design.FARBE.grund).toBe('#1A1018');
    expect(design.FARBE.aktiv).toBe('#F2B36B');
    expect(design.TIEF.tiefer('#112233')).toContain('#1A1018');
    expect(design.SCHRIFT.display).toContain('serif');
    expect(osData.THEME.void).toBe('#1A1018');
    expect(osData.THEME.accent).toBe('#F2B36B');
  });

  it('Heute privat: keine Zahlenkarten im Standard, Wir zuerst', async () => {
    vi.resetModules();
    for (const v of VARS) process.env[v] = 'privat';
    const heute = await import('@/components/os/HeuteView');
    const ids = heute.heuteStandardFuer('privat').map(p => p.id);
    for (const id of ['index', 'zeit', 'finanzen-privat']) expect(ids).not.toContain(id);
    expect(ids.indexOf('paar')).toBeLessThan(ids.indexOf('termine'));
    // voll bleibt unberührt
    expect(heute.heuteStandardFuer('privat', 'voll')).toBe(heute.HEUTE_STANDARD.privat);
  });
});

describe('Wir in Worten', () => {
  const b = (id: string, wert: number, gewicht = 10) => ({ id, titel: id, gewicht, wert, text: '' });
  const r = (stufe: Rhythmus['stufe'], bausteine = [b('gespraech', 0.25, 20), b('wertschaetzung', 0.9)]): Rhythmus => ({ score: 50, stufe, bausteine, hinweis: '' });
  it('nie eine Zahl, höchstens ein Vorschlag', () => {
    for (const st of ['im-takt', 'stabil', 'aus-dem-takt', 'fundament', 'pause', 'leer'] as const) {
      const w = wirSatz(r(st));
      expect(w.satz).not.toMatch(/\d/);
      if (w.vorschlag) expect(w.vorschlag).not.toMatch(/\d/);
    }
    for (const t of Object.values(WIR_VORSCHLAG)) expect(t).not.toMatch(/\d/);
  });
  it('Vorschlag = Baustein mit der größten Wirkung, im Takt keiner', () => {
    expect(wirSatz(r('stabil')).vorschlag).toBe(WIR_VORSCHLAG.gespraech);
    expect(wirSatz(r('im-takt')).vorschlag).toBeNull();
    expect(wirSatz(r('leer')).vorschlag).toBeNull();
  });
});
