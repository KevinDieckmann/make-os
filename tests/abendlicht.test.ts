// ─── Zuhause (28.11., vorher „Abendlicht“): das helle, warme Design nur der privaten Instanz ──────────────────────────────────────
// Wächter: ohne Variable und in `business` sind die Farb-Token bit-gleich zum Stand davor; nur `privat` nimmt die Zuhause-Werte
// (lib/make-one/zuhause.ts). Der Dateiname bleibt (Verweise in Doku und Berichten).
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

describe('Zuhause (privat) · bit-gleich in voll/business', () => {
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
      expect(osData.THEME.line).toBe('rgba(255,255,255,.07)');
      expect(design.RAND.haar).toBe('rgba(255,255,255,.07)');
      expect(design.RAND.leer).toBe('1px dashed rgba(255,255,255,.14)');
      expect(design.FLAECHE_STIL.eingabe.background).toBe('rgba(255,255,255,.05)');
      expect(design.FLAECHE_STIL.flach.background).toBe('rgba(255,255,255,.04)');
      expect(design.FLAECHE_STIL.leise.background).toBe('rgba(255,255,255,.025)');
      expect(design.FOKUS_STIL.segmentLeer).toBe('rgba(255,255,255,.09)');
      const { hauch } = await import('@/lib/make-one/hauch');
      expect(hauch(0.1)).toBe('rgba(255,255,255,0.1)');
    }
  });

  it('privat: Creme, Tinte, Terrakotta und Fraunces-Titel', async () => {
    const { design, osData } = await inArt('privat');
    expect(design.FARBE.grund).toBe('#F5EFE6');
    expect(design.FARBE.ink).toBe('#2B2420');
    expect(design.FARBE.aktiv).toBe('#9E5134');
    expect(design.TIEF.tiefer('#112233')).toContain('#F5EFE6');
    expect(design.SCHRIFT.display).toContain('var(--schrift-zuhause)');
    expect(design.SCHRIFT.display).toContain('serif');
    expect(design.RAND.haar).toBe('rgba(43,36,32,0.08)');
    expect(osData.THEME.void).toBe('#F5EFE6');
    expect(osData.THEME.accent).toBe('#9E5134');
    const { hauch } = await import('@/lib/make-one/hauch');
    expect(hauch(0.1)).toBe('rgba(43,36,32,0.1)');
  });

  it('privat: Text-Kontraste ≥ 4,5:1 auf Creme und Weiß', async () => {
    const { ZUHAUSE_FARBE: F, ZUHAUSE_TON: T } = await import('@/lib/make-one/zuhause');
    const lum = (h: string) => {
      const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const k = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    for (const f of [F.ink, F.inkDim, F.inkLeise, F.aktiv, F.gut, F.achtung, F.kritisch, F.lavendel, T.salbeiTief]) {
      expect(k(f, T.creme)).toBeGreaterThanOrEqual(4.5);
      expect(k(f, T.weiss)).toBeGreaterThanOrEqual(4.5);
    }
    // Hauptknopf: weiße Schrift auf Terrakotta tief
    expect(k(T.weiss, T.terrakottaTief)).toBeGreaterThanOrEqual(4.5);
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
