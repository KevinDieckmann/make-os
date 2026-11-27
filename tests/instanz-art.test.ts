// ─── Instanz-Art (27.11., Private App Etappe 1, PRIVAT_APP_PLAN.md) ─────────────────────────────────────────────────────────────────
// Wächter: ohne Variable (`voll`) bleibt alles wie bisher; in `privat` gibt es kein Business (Routen 404, Leiste, Suche, Takt, Einheiten),
// in `business` nichts Privates (Familie, Gesundheit, WHOOP, iCloud je Person). Module lesen die Art beim Laden — deshalb je Art
// `vi.resetModules()` + Umgebung setzen + dynamisch importieren.
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { InstanzArt } from '@/lib/instanz/art';

const VARS = ['NEXT_PUBLIC_MAKE_OS_INSTANZ', 'MAKE_OS_INSTANZ'] as const;
const vorher = Object.fromEntries(VARS.map(v => [v, process.env[v]]));
afterEach(() => {
  for (const v of VARS) { if (vorher[v] === undefined) delete process.env[v]; else process.env[v] = vorher[v]; }
  vi.resetModules();
});

async function inArt(art: InstanzArt | null) {
  vi.resetModules();
  for (const v of VARS) { if (art === null) delete process.env[v]; else process.env[v] = art; }
  const [artMod, register, spaces, seiten, einheiten, laeufe, routenArten, heute, einstellungen] = await Promise.all([
    import('@/lib/instanz/art'), import('@/lib/zugang/routen-register'), import('@/lib/make-one/spaces'), import('@/lib/make-one/seiten'),
    import('@/lib/einheiten'), import('@/lib/instanz/laeufe'), import('@/lib/instanz/routen-arten'), import('@/components/os/HeuteView'),
    import('@/lib/make-one/einstellungen'),
  ]);
  return { artMod, register, spaces, seiten, einheiten, laeufe, routenArten, heute, einstellungen };
}

const PRIVAT_WOERTER = /familie|gesundheit|sport|ernaehrung|journal|menschen|whoop/;

describe('Instanz-Art', { timeout: 180_000 }, () => {
  it('ohne Variable gilt „voll“ — alles wie bisher', async () => {
    const m = await inArt(null);
    expect(m.artMod.instanzArt()).toBe('voll');
    expect(m.artMod.instanzArtAbweichung({})).toBeNull();
    for (const k of Object.keys(m.register.ROUTEN_REGISTER)) expect(m.register.apiInArt(`/api/${k.replace(/\[\.\.\.[^\]]+\]|\[[^\]]+\]/g, 'x')}`, 'voll')).toBe(true);
    expect(m.spaces.SPACE_SCHALTER).toBe(true);
    expect(m.spaces.SPACE_WAHLEN).toEqual(['privat', 'business']);
    expect(m.seiten.seitenFuer(m.seiten.SEITEN_SUCHE, { nurBusiness: false }).length).toBe(m.seiten.SEITEN_SUCHE.filter(x => x.nur !== 'team').length);
    expect(m.heute.heuteStandardFuer('privat')).toBe(m.heute.HEUTE_STANDARD.privat);
    expect(m.heute.heuteStandardFuer('business')).toBe(m.heute.HEUTE_STANDARD.business);
    expect(m.laeufe.laufInArt('head-sales')).toBe(true);
    expect(m.laeufe.laufInArt('gesundheit')).toBe(true);
    expect(m.einheiten.BUSINESS_GESELLSCHAFTEN).toContain('kdv');
  });

  it('Start-Riegel: abweichende Werte werden benannt, unbekannte auch', async () => {
    const m = await inArt(null);
    expect(m.artMod.instanzArtAbweichung({ MAKE_OS_INSTANZ: 'privat', NEXT_PUBLIC_MAKE_OS_INSTANZ: 'privat' })).toBeNull();
    expect(m.artMod.instanzArtAbweichung({ MAKE_OS_INSTANZ: 'privat', NEXT_PUBLIC_MAKE_OS_INSTANZ: 'business' })).toMatch(/weicht ab/);
    expect(m.artMod.instanzArtAbweichung({ MAKE_OS_INSTANZ: 'quatsch' })).toMatch(/unbekannten Wert/);
  });

  it('privat: Business-Routen 404, Unternehmen erlaubt, gemeinsame Routen bleiben', async () => {
    const m = await inArt('privat');
    expect(m.artMod.instanzArt()).toBe('privat');
    const a = (p: string) => m.register.apiInArt(p, 'privat');
    for (const p of ['/api/crm/kampagnen', '/api/heads/sales', '/api/inbox', '/api/gmail', '/api/whatsapp/senden', '/api/google/status', '/api/business', '/api/netzwerken'])
      expect(a(p), p).toBe(false);
    // crm/bestand: Kundenliste des Bereichs „Unternehmen“ — in der privaten Instanz liegen dort nach dem Umzug nur Rechnungsdaten der Selbstständigkeit
    for (const p of ['/api/crm/angebot', '/api/crm/bestand', '/api/crm/gesellschaften', '/api/crm/dateien', '/api/rechnung', '/api/steuern', '/api/finanzplan'])
      expect(a(p), p).toBe(true);
    for (const p of ['/api/familie', '/api/gesundheit/index', '/api/sport', '/api/state/tasks', '/api/kalender', '/api/planung/nordstern'])
      expect(a(p), p).toBe(true);
    // jeder Register-Schlüssel, der nur Business dient, ist in privat zu
    for (const k of Object.keys(m.register.ROUTEN_REGISTER)) {
      const arten = m.register.artenDerRoute(k);
      expect(arten).toContain('voll');
      if (!arten.includes('privat')) expect(m.routenArten.istUnternehmensRoute(k)).toBe(false);
    }
    expect(m.routenArten.seiteInArt('/os/markttraktion', 'privat')).toBe(false);
    expect(m.routenArten.seiteInArt('/os/unternehmen-privat', 'privat')).toBe(true);
    expect(m.routenArten.seiteInArt('/os/familie', 'privat')).toBe(true);
  });

  it('privat: Leiste ohne Business und ohne Schalter, Suche/Einstellungen ohne Business, Takt ohne Heads', async () => {
    const m = await inArt('privat');
    expect(m.spaces.SPACE_SCHALTER).toBe(false);
    expect(m.spaces.SPACE_WAHLEN).toEqual(['privat']);
    const leiste = m.spaces.leisteFuer('business');
    expect(leiste).toBe(m.spaces.PRIVAT_APP_LEISTE);
    expect(leiste.length).toBeLessThanOrEqual(12);
    for (const e of leiste) {
      expect(m.routenArten.linkInArt(e.href, 'privat'), e.href).toBe(true);
      expect(e.href).not.toMatch(/markttraktion|inbox|mandate|space=business/);
    }
    expect(leiste.map(e => e.href)).toContain('/os/unternehmen-privat');
    const treffer = m.seiten.seitenFuer(m.seiten.SEITEN_SUCHE, { nurBusiness: false });
    for (const t of treffer) {
      expect(t.space ?? 'privat', t.id).not.toBe('business');
      expect(m.routenArten.linkInArt(t.href, 'privat'), t.href).toBe(true);
    }
    expect(treffer.some(t => t.href.startsWith('/os/markttraktion'))).toBe(false);
    for (const g of m.einstellungen.einstellungenFuer({ nurBusiness: false })) for (const e of g.eintraege) expect(m.routenArten.linkInArt(e.href, 'privat'), e.href).toBe(true);
    for (const n of ['head-sales', 'markttraktion', 'gmail', 'whatsapp', 'brevo', 'kalender-google', 'crm-signale']) expect(m.laeufe.laufInArt(n), n).toBe(false);
    for (const n of ['gesundheit', 'whoop', 'kalender-icloud-person', 'morgen']) expect(m.laeufe.laufInArt(n), n).toBe(true);
    const zoe = m.heute.heuteStandardFuer('privat').find(p => p.id === 'zoe');
    if (zoe) expect(zoe.einstellungen?.inbox).toBe(false);
  });

  it('privat: keine Business-Gesellschaften, die Selbstständigkeit ist Privat-Arbeit', async () => {
    const m = await inArt('privat');
    expect(m.einheiten.BUSINESS_GESELLSCHAFTEN).toEqual([]);
    expect(m.einheiten.bereichVon('kdc')).toBe('privat');
    expect(m.einheiten.privatArbeitsEinheit('kdc')).toBe('kdc');
  });

  it('business: Privat-Routen 404, Leiste/Suche/Heute ohne Familie und Gesundheit, Takt ohne Gesundheit', async () => {
    const m = await inArt('business');
    const a = (p: string) => m.register.apiInArt(p, 'business');
    for (const p of ['/api/familie', '/api/gesundheit/index', '/api/sport', '/api/whoop/status', '/api/state/vitals', '/api/planung/nordstern', '/api/kalender/icloud', '/api/privat'])
      expect(a(p), p).toBe(false);
    for (const p of ['/api/crm/bestand', '/api/state/tasks', '/api/kalender', '/api/finanzplan']) expect(a(p), p).toBe(true);
    for (const k of Object.keys(m.register.ROUTEN_REGISTER)) expect(m.register.artenDerRoute(k)).toContain('voll');
    expect(m.spaces.SPACE_SCHALTER).toBe(false);
    expect(m.spaces.SPACE_WAHLEN).toEqual(['business']);
    for (const id of ['privat', 'business'] as const)
      for (const e of m.spaces.leisteFuer(id)) expect(e.href, e.href).not.toMatch(PRIVAT_WOERTER);
    for (const t of m.seiten.seitenFuer(m.seiten.SEITEN_SUCHE, { nurBusiness: false })) {
      expect(t.space ?? 'business', t.id).not.toBe('privat');
      expect(t.href, t.id).not.toMatch(/\/os\/(familie|gesundheit|sport|ernaehrung|journal|menschen)/);
    }
    for (const p of m.heute.heuteStandardFuer('business')) expect(p.id, p.id).not.toMatch(/familie|gesundheit|koerper|erholung|tagesform/);
    for (const n of ['gesundheit', 'whoop', 'schlaf', 'kalender-icloud-person']) expect(m.laeufe.laufInArt(n), n).toBe(false);
    for (const n of ['head-sales', 'gmail', 'kalender-google']) expect(m.laeufe.laufInArt(n), n).toBe(true);
  });

  it('business: nur KD Ventures und MAKE — die Selbstständigkeit gehört nicht in diese Instanz', async () => {
    const m = await inArt('business');
    expect([...m.einheiten.BUSINESS_GESELLSCHAFTEN].sort()).toEqual(['kdv', 'ug']);
    expect(m.einheiten.ARBEIT_GESELLSCHAFTEN).not.toContain('kdc');
    expect(m.einheiten.privatArbeitsEinheit('kdc')).toBeUndefined();
  });
});

describe('Speicher-Register: jeder Bestand hat eine Instanz-Art', () => {
  it('jeder Eintrag trägt eine gültige Art, die Abweichungs-Tabelle hat keine toten Einträge', async () => {
    const r = await import('@/lib/crm/speicher-register');
    const ohne = r.SPEICHER_REGISTER.filter(e => !e.instanz || !r.INSTANZ_ZUORDNUNGEN.includes(e.instanz)).map(e => e.muster);
    expect(ohne, `Bestand ohne Instanz-Art (lib/crm/speicher-register.ts, Bereichs-Listen bzw. INSTANZ_ABWEICHUNG): ${ohne.join(', ')}`).toEqual([]);
    const muster = new Set(r.SPEICHER_REGISTER.map(e => e.muster));
    expect(r.INSTANZ_ABWEICHUNG_MUSTER.filter(m => !muster.has(m))).toEqual([]);
  });

  it('die Lücken der Bestandsaufnahme sind eingetragen — mit der Art aus PRIVAT_APP_BESTAENDE.md', async () => {
    const r = await import('@/lib/crm/speicher-register');
    const soll: Record<string, string> = {
      'privat-index--*': 'privat', 'gesundheit-index': 'privat', 'gesundheit-index--*': 'privat', 'traktion-index': 'business',
      'planung-neustart--*': 'gemischt', finanzchef: 'business', startflaeche: 'system', umgezogen: 'system', 'import-kd-finanz-*': 'privat',
      'bilder-gerichte': 'privat', dateien: 'gemischt', archiv: 'system', system: 'system',
      'familie--*': 'privat', 'vitals--*': 'privat', 'whoop-verbindung--*': 'privat', crm: 'gemischt', 'gmail-stand--*': 'business', konten: 'system',
      'google-verbindung--*': 'business', 'haushalt-*--*': 'privat', 'calendar-cache': 'system',
    };
    for (const [m, art] of Object.entries(soll)) expect(r.SPEICHER_REGISTER.find(e => e.muster === m)?.instanz, m).toBe(art);
    expect(r.registerEintrag('privat-index--haushalt-x')?.instanz).toBe('privat');
  });
});
