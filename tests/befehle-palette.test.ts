// ─── Wächter Befehlspalette ⌘K (25.12.) ─────────────────────────────────────────────────────────────────────────────────────────
// (1) Die Befehle (lib/make-one/befehle.ts, rein): nur Wege über WEG bzw. vorhandene Ereignisse, nie ein Befehl des anderen Bereichs, Konto
//     „nur Business“ ohne Privat, Instanz-Art, „die häufigsten“ je Gerät.
// (2) Die Route /api/suche: ohne Sitzung 401, ohne ?space= 400, Sicht Business ohne Privat-Treffer und umgekehrt, Rechnungen nur mit
//     Finanz-Recht, „nur Business“ in Privat nichts, keine Beträge. Eigener Datenordner, erfundene Werte, kein Netz.
// (3) Die Oberfläche liest dieselbe Liste und fragt mit ?space=.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs, readFileSync } from 'fs';
import os from 'os';
import path from 'path';

const wurzel = await fs.mkdtemp(path.join(os.tmpdir(), 'make-os-befehle-'));
const daten = path.join(wurzel, 'daten');
const vault = path.join(wurzel, 'vault', 'Make.Claude');
process.env.MAKE_VAULT_DIR = vault;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_OS_DATEN_DIR = daten;
process.env.MAKE_OS_KEY ??= 'pruef-schluessel-befehle-palette';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten();
  await fs.rm(wurzel, { recursive: true, force: true, maxRetries: 3 });
});

const lies = (f: string) => readFileSync(path.join(__dirname, '..', f), 'utf8');
const HEUTE = '2026-12-25';

// ── (1) Befehle ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Befehle (rein)', () => {
  it('Pflicht-Befehle je Sicht — Business-Befehle nie in Privat, Privat-Wechsel nie in Business', async () => {
    const { befehleFuer } = await import('@/lib/make-one/befehle');
    const b = befehleFuer({ sicht: 'business', heute: HEUTE, nurBusiness: false, name: 'Assistent', art: 'voll' }).map(x => x.id);
    const p = befehleFuer({ sicht: 'privat', heute: HEUTE, nurBusiness: false, name: 'Assistent', art: 'voll' }).map(x => x.id);
    for (const id of ['aufgabe-anlegen', 'termin-anlegen', 'fokus-starten', 'manni-oeffnen', 'idee-melden', 'heute', 'kalender-heute']) {
      expect(b, id).toContain(id);
      expect(p, id).toContain(id);
    }
    for (const id of ['kontakt-anlegen', 'rechnung-schreiben', 'bereich-privat', 'vision-control']) { expect(b, id).toContain(id); expect(p, id).not.toContain(id); }
    expect(p).toContain('bereich-business');
    expect(b).not.toContain('bereich-business');
  });

  it('kein Befehl des anderen Bereichs — für jede Sicht, jedes Konto, jede Instanz-Art', async () => {
    const { befehleFuer } = await import('@/lib/make-one/befehle');
    for (const sicht of ['privat', 'business'] as const) for (const nurBusiness of [true, false, null]) for (const art of ['voll', 'business', 'privat'] as const) {
      for (const x of befehleFuer({ sicht, heute: HEUTE, nurBusiness, art })) {
        expect(x.sicht === 'beide' || x.sicht === sicht, `${x.id} in ${sicht}`).toBe(true);
        // Wege führen nie ausdrücklich in den anderen Bereich (außer dem Wechsel selbst).
        if (x.wirkung.art === 'weg') expect(x.wirkung.href, x.id).not.toContain(`space=${sicht === 'privat' ? 'business' : 'privat'}`);
      }
    }
  });

  it('Konto „nur Business“: Sicht Privat leer, kein Wechsel nach Privat; unbekanntes Konto (null) ohne Wechsel', async () => {
    const { befehleFuer } = await import('@/lib/make-one/befehle');
    expect(befehleFuer({ sicht: 'privat', heute: HEUTE, nurBusiness: true, art: 'voll' })).toEqual([]);
    expect(befehleFuer({ sicht: 'business', heute: HEUTE, nurBusiness: true, art: 'voll' }).map(x => x.id)).not.toContain('bereich-privat');
    expect(befehleFuer({ sicht: 'business', heute: HEUTE, nurBusiness: null, art: 'voll' }).map(x => x.id)).not.toContain('bereich-privat');
    expect(befehleFuer({ sicht: 'business', heute: HEUTE, nurBusiness: true, art: 'voll' }).map(x => x.id)).toContain('rechnung-schreiben');
  });

  it('Instanz mit einem Bereich: kein Wechsel, nichts aus dem fehlenden Bereich', async () => {
    const { befehleFuer } = await import('@/lib/make-one/befehle');
    const privat = befehleFuer({ sicht: 'privat', heute: HEUTE, nurBusiness: false, art: 'privat' }).map(x => x.id);
    expect(privat).not.toContain('bereich-business');
    const business = befehleFuer({ sicht: 'business', heute: HEUTE, nurBusiness: false, art: 'business' }).map(x => x.id);
    expect(business).not.toContain('bereich-privat');
  });

  it('Wege kommen aus WEG, Ereignisse sind die vorhandenen', async () => {
    const { befehleFuer, IDEE_EREIGNIS } = await import('@/lib/make-one/befehle');
    const { WEG } = await import('@/lib/wege');
    const { MANNI_FRAGEN_EREIGNIS } = await import('@/lib/manni/crm-bezug');
    const by = (sicht: 'privat' | 'business') => Object.fromEntries(befehleFuer({ sicht, heute: HEUTE, nurBusiness: false, art: 'voll' }).map(x => [x.id, x.wirkung]));
    const b = by('business'), p = by('privat');
    expect(b['aufgabe-anlegen']).toEqual({ art: 'weg', href: WEG.aufgaben({ space: 'business' }) });
    expect(p['aufgabe-anlegen']).toEqual({ art: 'weg', href: WEG.aufgaben({ space: 'privat' }) });
    expect(b['termin-anlegen']).toEqual({ art: 'weg', href: WEG.kalender(HEUTE) });
    expect(b['kalender-heute']).toEqual({ art: 'weg', href: WEG.kalender(HEUTE) });
    expect(b['kontakt-anlegen']).toEqual({ art: 'weg', href: WEG.kontakt() });
    expect(b['rechnung-schreiben']).toEqual({ art: 'weg', href: WEG.rechnungen() });
    expect(b['fokus-starten']).toEqual({ art: 'weg', href: WEG.fokus('fokus') });
    expect(p.heute).toEqual({ art: 'weg', href: WEG.heute('privat') });
    expect(b['vision-control']).toEqual({ art: 'weg', href: WEG.manni('business') });
    expect(b['bereich-privat']).toEqual({ art: 'bereich', nach: 'privat', href: WEG.heute('privat') });
    expect(p['bereich-business']).toEqual({ art: 'bereich', nach: 'business', href: WEG.heute('business') });
    expect(b['idee-melden']).toEqual({ art: 'ereignis', name: IDEE_EREIGNIS });
    expect(b['manni-oeffnen']).toEqual({ art: 'ereignis', name: MANNI_FRAGEN_EREIGNIS, detail: { ziel: 'zoe' } });
    // Dasselbe Ereignis wie das Melde-Fenster.
    expect(lies('components/os/bauplan/IdeeErfassen.tsx')).toContain(`export const IDEE_OEFFNEN = '${IDEE_EREIGNIS}';`);
  });

  it('Name des Assistenten aus der Instanz, nicht fest', async () => {
    const { befehleFuer } = await import('@/lib/make-one/befehle');
    expect(befehleFuer({ sicht: 'business', heute: HEUTE, name: 'Testname', art: 'voll' }).find(x => x.id === 'manni-oeffnen')?.titel).toBe('Testname öffnen');
  });

  it('leer = die fünf häufigsten (Zähler, sonst Rang); getippt = nach Titel und Worten gefiltert', async () => {
    const { befehleFuer, befehleZeigen, befehlGezaehlt, zaehlerAus, BEFEHLE_LEER } = await import('@/lib/make-one/befehle');
    const liste = befehleFuer({ sicht: 'business', heute: HEUTE, nurBusiness: false, name: 'Assistent', art: 'voll' });
    const leer = befehleZeigen(liste, '');
    expect(leer).toHaveLength(BEFEHLE_LEER);
    expect(leer.map(x => x.id)).toEqual([...liste].sort((a, b) => a.rang - b.rang).slice(0, BEFEHLE_LEER).map(x => x.id));
    let z = befehlGezaehlt({}, 'idee-melden');
    z = befehlGezaehlt(z, 'idee-melden');
    expect(befehleZeigen(liste, '', z)[0].id).toBe('idee-melden');
    expect(befehleZeigen(liste, 'rechnung').map(x => x.id)).toContain('rechnung-schreiben');
    expect(befehleZeigen(liste, 'bug').map(x => x.id)).toEqual(['idee-melden']);
    expect(befehleZeigen(befehleFuer({ sicht: 'privat', heute: HEUTE, nurBusiness: false, art: 'voll' }), 'rechnung')).toEqual([]);
    // Merker robust: Unsinn zählt nicht, nie werfen.
    expect(zaehlerAus('kaputt')).toEqual({});
    expect(zaehlerAus('[1,2]')).toEqual({});
    expect(zaehlerAus(JSON.stringify({ 'heute': 3, 'X Y': 2, neg: -1, text: 'a' }))).toEqual({ heute: 3 });
  });

  it('die Datei bleibt rein (kein React, kein Server)', () => {
    const t = lies('lib/make-one/befehle.ts');
    expect(t).not.toMatch(/from 'react'|next\/server|from 'fs'|local-db/);
  });
});

// ── (2) Route /api/suche ──────────────────────────────────────────────────────────────────────────────────────────────────────

type Handler = (r: Request) => Promise<Response>;
const MARKE = {
  terminPrivat: 'MARKEPRIVATTERMIN', terminBusiness: 'MARKEBUSINESSTERMIN',
  notizPrivat: 'MARKEPRIVATNOTIZ', notizBusiness: 'MARKEBUSINESSNOTIZ',
  produkt: 'MARKEBUSINESSPRODUKT', rechnung: 'MARKEBUSINESSRECHNUNG',
};
const konto = (id: string, sp: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher: sp, email: `${sp}@example.invalid`, name: sp, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus-befehle', ...extra });

describe('Route /api/suche', () => {
  const echtesFetch = globalThis.fetch;
  let GET: Handler;
  const rufe = async (query: string, person: string | null = 'person-a') => {
    const r = await GET(new Request(`http://test/api/suche${query}`, { headers: person ? { 'x-make-user': person } : {} }));
    return { status: r.status, text: await r.text() };
  };

  beforeAll(async () => {
    globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ICLOUD_APPLE_ID;
    delete process.env.ICLOUD_APP_PASSWORT;
    await fs.mkdir(daten, { recursive: true });
    for (const [ordner, datei, titel] of [['20. Business', 'Geschaeft.md', MARKE.notizBusiness], ['80. Privat', 'Zuhause.md', MARKE.notizPrivat]]) {
      await fs.mkdir(path.join(vault, ordner), { recursive: true });
      await fs.writeFile(path.join(vault, ordner, datei), `---\nscope: intern\n---\n# ${titel}\n\nErfunden.\n`, 'utf8');
    }
    const db = await import('@/lib/store/local-db');
    const { localDay } = await import('@/lib/zeit');
    const H = localDay();
    const J = new Date().toISOString();
    await db.saveJson('konten', { konten: [
      konto('k1', 'person-a', 'inhaber'),
      konto('k2', 'person-b', 'mitglied', { finanzRecht: 'business' }),
      konto('k3', 'person-c', 'mitglied', { finanzRecht: 'business', operativ: true }),
    ], einladungen: [] });
    await db.saveJson('calendar-cache', { at: J, quelle: 'mac', events: [
      { id: 'e-privat', title: MARKE.terminPrivat, startDate: `${H}T18:00:00`, endDate: `${H}T19:00:00`, allDay: false, calendarName: 'Familie' },
      { id: 'e-business', title: MARKE.terminBusiness, startDate: `${H}T10:00:00`, endDate: `${H}T11:00:00`, allDay: false, calendarName: 'Arbeit' },
    ] });
    const crm: Record<string, unknown> = Object.fromEntries((await import('@/lib/crm/typen')).CRM_LISTEN.map(l => [l, []]));
    crm.leistungen = [{ id: 'l-befehle', name: MARKE.produkt, typ: 'workshop', stufe: 'kern', preis: { betrag: 4711, einheit: 'einmalig' }, lieferumfang: [], gesellschaft: 'ug', status: 'aktiv' }];
    await db.saveJson('crm', crm);
    await db.saveJson('finanzplan', { firmen: [], rechnungen: [{ id: 're-befehle', firmaId: 'ug', kunde: 'Beispielkunde', titel: MARKE.rechnung, betrag: 4711.99, status: 'gestellt', nummer: '2026-901', datum: H }] });
    GET = ((await import('@/app/api/suche/route')) as unknown as { GET: Handler }).GET;
  }, 120_000);
  afterAll(() => { globalThis.fetch = echtesFetch; });

  it('ohne Sitzung 401, ohne ?space= 400, zu kurz leer', async () => {
    expect((await rufe('?q=MARKE&space=business', null)).status).toBe(401);
    const ohne = await rufe('?q=MARKE');
    expect(ohne.status).toBe(400);
    expect(ohne.text).not.toMatch(/MARKE[A-Z]/);
    const kurz = await rufe('?q=M&space=business');
    expect(JSON.parse(kurz.text).treffer).toEqual([]);
  });

  it('Sicht Business: Business-Termin, -Notiz, Produkt, Rechnung — nie Privates; keine Beträge', async () => {
    const r = await rufe('?q=MARKE&space=business');
    expect(r.status).toBe(200);
    for (const m of [MARKE.terminBusiness, MARKE.notizBusiness, MARKE.produkt, MARKE.rechnung]) expect(r.text, m).toContain(m);
    for (const m of [MARKE.terminPrivat, MARKE.notizPrivat]) expect(r.text, m).not.toContain(m);
    expect(r.text).not.toMatch(/4711/);
    const t = JSON.parse(r.text).treffer as { art: string; href: string }[];
    for (const x of t) expect(Object.keys(x).sort().join(',')).toMatch(/^art,href,id,titel(,unter)?$/);
    expect(t.find(x => x.art === 'rechnung')?.href).toContain('/os/finanzen');
  });

  it('Sicht Privat: Privat-Termin und -Notiz — nie Business (auch keine Rechnungen/Produkte)', async () => {
    const r = await rufe('?q=MARKE&space=privat');
    expect(r.status).toBe(200);
    for (const m of [MARKE.terminPrivat, MARKE.notizPrivat]) expect(r.text, m).toContain(m);
    for (const m of [MARKE.terminBusiness, MARKE.notizBusiness, MARKE.produkt, MARKE.rechnung]) expect(r.text, m).not.toContain(m);
  });

  it('Konto „nur Business“: in Privat nichts, in Business nie Privates; operatives Konto nichts', async () => {
    const p = await rufe('?q=MARKE&space=privat', 'person-b');
    expect(JSON.parse(p.text).treffer ?? []).toEqual([]);
    const b = await rufe('?q=MARKE&space=business', 'person-b');
    for (const m of [MARKE.terminPrivat, MARKE.notizPrivat]) expect(b.text, m).not.toContain(m);
    const o = await rufe('?q=MARKE&space=business', 'person-c');
    expect(JSON.parse(o.text).treffer ?? []).toEqual([]);
  });

  it('Register: eingetragen, Klasse Haushalt, nicht für Team-Konten freigegeben, filtert selbst (nicht in ROUTEN_BEREICH)', async () => {
    const { ROUTEN_REGISTER } = await import('@/lib/zugang/routen-register');
    expect(ROUTEN_REGISTER.suche?.methoden).toEqual({ GET: 'haushalt' });
    const { operativApiErlaubt, FREIGABE_MODULE } = await import('@/lib/zugang/freigabe');
    expect(operativApiErlaubt('/api/suche', 'GET', FREIGABE_MODULE)).toBe(false);
    const { routenBereich } = await import('@/lib/zugang/sicht-bereich');
    expect(routenBereich('/api/suche')).toBeNull();
    expect(lies('app/api/suche/route.ts')).toContain("export const dynamic = 'force-dynamic'");
  });
});

// ── (3) Oberfläche ────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Schnellsuche nutzt die Befehle und fragt mit ?space=', () => {
  it('eine Liste, eine Gruppe „Befehle“, Treffer der Route je Sicht', () => {
    const s = lies('components/os/Schnellsuche.tsx');
    expect(s).toContain("befehleFuer({ sicht: space, heute: localDay(), nurBusiness })");
    expect(s).toContain('<GruppenKopf>Befehle</GruppenKopf>');
    expect(s).toContain('/api/suche?q=${encodeURIComponent(t)}&space=privat');
    expect(s).toContain('/api/suche?q=${encodeURIComponent(t)}&space=business');
    expect(s).not.toContain('rgba(255,255,255');
  });
});
