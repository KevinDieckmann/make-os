// ─── Wächter: Vision Control › „Laufende Aufträge“ — Plan in Schritten (18.12., Punkt 6) ───────────────────────────────────────────────
// Ein größerer Auftrag an Manni wird ein Head-Thread (an_head). Die Anzeige zeigt (a) den Plan in Schritten, (b) je Schritt offen · läuft · fertig ·
// wartet auf Ja, (c) „Weitermachen“ nach einer Unterbrechung (derselbe Thread, nichts von vorn). Gefiltert auf dem SERVER: nur eigene Aufträge,
// nur Business (kein Privat-Head, kein Privat-Thread), fremder Haushalt 403, andere Person sieht nichts. Erfundene Daten, kein Netz, kein Modell.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { readFileSync, rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-auftraege-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-manni-auftraege', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

import { fadenBestand, planBestand, type Brett, type Faden, type PlanFreigabe } from '@/lib/agenten/typen';
import { AUFTRAEGE_ANZEIGE, auftragAnzeige, auftragKoepfe, auftragSatz, istManniAuftrag, type AuftragFaden, type AuftragKopf } from '@/lib/manni/auftraege-anzeige';
import { ROUTEN_BEREICH } from '@/lib/zugang/sicht-bereich';
import { regelTitel } from '@/lib/manni/regeln';

const JETZT = new Date();
const VOR = (min: number) => new Date(JETZT.getTime() - min * 60_000).toISOString();
const KETTE = ['zoe', 'head:sales'];
const auftrag = (ziel: string) => ({ ziel, format: 'Kurz', grenzen: 'Nichts nach außen', quellen: 'Bereich' });
const plan = (id: string, status: PlanFreigabe['status'], ziele: string[]): PlanFreigabe => ({ id, status, grund: 'Mehr als zwei Mitarbeiter', auftraege: ziele.map((z, i) => ({ mitarbeiterId: `ma-${i}`, auftrag: auftrag(z) })), am: VOR(20) });
const brett = (id: string, ziel: string, fadenIds: string[], frageOffen = false): Brett => ({ id, ziel, schreiber: fadenIds[0] ?? '', fadenIds, erstellt: VOR(15),
  eintraege: frageOffen ? [{ id: 'be-frage1', art: 'frage', text: 'Welcher Termin gilt?', von: 'mitarbeiter:sales:ma-0', fadenId: fadenIds[0], fremd: false, am: VOR(3), status: 'offen' }] : [] });
const kopf = (id: string, extra: Partial<AuftragKopf> = {}): AuftragKopf => ({ id, besitzer: 'anna', agent: { art: 'head', headId: 'sales' }, bereich: 'business', titel: `Auftrag ${id}`, status: 'laeuft', kette: KETTE, aktualisiert: VOR(5), ...extra });
const kind = (id: string, eltern: string, status: AuftragKopf['status'], extra: Partial<AuftragKopf> = {}): AuftragKopf => ({ id, besitzer: 'anna', agent: { art: 'mitarbeiter', headId: 'sales', mitarbeiterId: 'ma-0' }, bereich: 'business', titel: id, status, elternId: eltern, kette: [...KETTE, 'mitarbeiter:sales:ma-0'], aktualisiert: VOR(4), ...extra });
const status = (a: { schritte: { id: string; status: string }[] }) => Object.fromEntries(a.schritte.map(s => [s.id, s.status]));

afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Auswahl (rein): nur was Manni für DIESE Person an einen Business-Head gab', () => {
  it('nie Privat (Head oder Thread), nie fremde Besitzer, nie ein Head-Chat ohne Manni, nie ein Manni-Thread', () => {
    expect(istManniAuftrag(kopf('fd-auftrag-0001'), 'anna')).toBe(true);
    expect(istManniAuftrag(kopf('fd-auftrag-0001'), 'bernd')).toBe(false);
    expect(istManniAuftrag(kopf('fd-privat-head1', { agent: { art: 'head', headId: 'assistenz' }, bereich: 'privat' }), 'anna')).toBe(false);
    expect(istManniAuftrag(kopf('fd-privat-thr01', { bereich: 'privat' }), 'anna')).toBe(false);
    expect(istManniAuftrag(kopf('fd-eigener-chat', { kette: ['head:sales'] }), 'anna')).toBe(false);
    expect(istManniAuftrag(kopf('fd-manni-thread', { agent: { art: 'zoe' } }), 'anna')).toBe(false);
    expect(istManniAuftrag(kind('fd-mitarbeiter1', 'fd-auftrag-0001', 'laeuft'), 'anna')).toBe(false);
  });

  it('laufende zuerst, fertige nur 48 Stunden, höchstens fünf — der Rest wird gezählt, nie still weggelassen', () => {
    const koepfe = [
      kopf('fd-fertig-alt01', { status: 'fertig', aktualisiert: VOR((AUFTRAEGE_ANZEIGE.fertigStunden + 1) * 60) }),
      kopf('fd-fertig-neu01', { status: 'fertig', aktualisiert: VOR(60) }),
      ...Array.from({ length: 6 }, (_, i) => kopf(`fd-laeuft-000${i}`, { aktualisiert: VOR(10 + i) })),
    ];
    const r = auftragKoepfe(koepfe, { person: 'anna', jetzt: JETZT.toISOString() });
    expect(r.koepfe.map(k => k.id)).toEqual(['fd-laeuft-0000', 'fd-laeuft-0001', 'fd-laeuft-0002', 'fd-laeuft-0003', 'fd-laeuft-0004']);
    expect(r.weitere).toBe(2); // der sechste laufende + der frische fertige; der alte fertige zählt nicht mehr
    // Ein alter Thread mit offener Plan-Freigabe bleibt stehen (er wartet auf ein Ja).
    const wartet = kopf('fd-wartet-alt01', { status: 'offen', aktualisiert: VOR(200 * 60), zaehler: { plaeneOffen: 1, fragenOffen: 0 } });
    expect(auftragKoepfe([wartet], { person: 'anna', jetzt: JETZT.toISOString() }).koepfe).toHaveLength(1);
  });
});

describe('Der Plan in Schritten (rein)', () => {
  it('(a)+(b) Plan wartet auf Ja: der Plan-Schritt „wartet“, die geplanten Aufträge „offen“, der Auftrag „wartet auf Ja“', () => {
    const f: AuftragFaden = { ...kopf('fd-plan-offen01', { status: 'wartet' }), plaene: [plan('pl-offen-1', 'offen', ['Unterlagen der Firma sichten', 'Gesprächsleitfaden entwerfen', 'Angebot vorbereiten'])] };
    const a = auftragAnzeige(f, [], 'Head of Sales');
    expect(a).toMatchObject({ status: 'wartet', wartetAuf: 'ja', headId: 'sales' });
    expect(a.schritte.map(s => s.titel)).toEqual(['An Head of Sales gegeben', 'Plan freigeben · 3 Aufträge an Mitarbeiter', 'Unterlagen der Firma sichten', 'Gesprächsleitfaden entwerfen', 'Angebot vorbereiten', 'Bericht an Manni']);
    expect(Object.values(status(a))).toEqual(['fertig', 'wartet', 'offen', 'offen', 'offen', 'offen']);
    expect(a.weiter).toBeUndefined();
    expect(auftragSatz(a)).toContain('wartet auf das Ja');
  });

  it('(b) freigegeben und in Arbeit: je Auftrag der Stand seines Mitarbeiter-Threads — fertig · läuft · eingereiht · Frage offen', () => {
    const f: AuftragFaden = { ...kopf('fd-in-arbeit001'), plaene: [plan('pl-frei-01', 'freigegeben', ['A', 'B', 'C', 'D'])],
      bretter: [brett('br-1', 'Unterlagen der Firma sichten', ['fd-kind-fertig01']), brett('br-2', 'Gesprächsleitfaden entwerfen', ['fd-kind-laeuft01']), brett('br-3', 'Angebot vorbereiten', ['fd-kind-wartet01']), brett('br-4', 'Termin klären', ['fd-kind-frage001'], true)] };
    const kinder = [
      kind('fd-kind-fertig01', f.id, 'fertig'), kind('fd-kind-laeuft01', f.id, 'laeuft'),
      kind('fd-kind-wartet01', f.id, 'wartet', { lauf: { status: 'wartet', schritte: [] } }), // nur eingereiht → „offen“
      kind('fd-kind-frage001', f.id, 'wartet', { lauf: { status: 'wartet', schritte: [], fehler: 'wartet auf eine Antwort' } }),
      kind('fd-kind-fremd001', 'fd-anderer-auftr', 'fehler'), // gehört zu einem anderen Auftrag — zählt hier nie
    ];
    const a = auftragAnzeige(f, kinder, 'Head of Sales');
    expect(status(a)).toEqual({ gesendet: 'fertig', 'plan-pl-frei-01': 'fertig', 'brett-br-1': 'fertig', 'brett-br-2': 'laeuft', 'brett-br-3': 'offen', 'brett-br-4': 'wartet', bericht: 'offen' });
    expect(a).toMatchObject({ status: 'wartet', wartetAuf: 'antwort', fertig: 3, gesamt: 7 });
  });

  it('läuft ohne Plan: ein Schritt „Head arbeitet“; fertig: alles abgehakt, der Bericht liegt im Gespräch', () => {
    const laeuft = auftragAnzeige({ ...kopf('fd-einfach-0001', { lauf: { status: 'laeuft', schritte: [] } }) }, [], 'Head of Sales');
    expect(status(laeuft)).toEqual({ gesendet: 'fertig', arbeit: 'laeuft', bericht: 'offen' });
    expect(laeuft.status).toBe('laeuft');
    const fertig = auftragAnzeige({ ...kopf('fd-fertig-00001', { status: 'fertig' }), bretter: [brett('br-1', 'Recherche', ['fd-kind-fertig02'])] }, [kind('fd-kind-fertig02', 'fd-fertig-00001', 'fertig')], 'Head of Sales');
    expect(fertig.status).toBe('fertig');
    expect(fertig.fertig).toBe(fertig.gesamt);
    expect(auftragSatz(fertig)).toContain('fertig');
  });

  it('(c) unterbrochen: fertige Schritte bleiben fertig, „Weitermachen“ zeigt auf DENSELBEN Thread (fd:<id>) — nichts beginnt von vorn', () => {
    const f: AuftragFaden = { ...kopf('fd-unterbrochen1', { status: 'abgebrochen', lauf: { status: 'abgebrochen', schritte: [], fehler: 'Angehalten (Not-Aus).' } }),
      plaene: [plan('pl-frei-02', 'freigegeben', ['A', 'B'])], bretter: [brett('br-1', 'Recherche', ['fd-kind-fertig03']), brett('br-2', 'Entwurf', ['fd-kind-abbruch1'])] };
    const a = auftragAnzeige(f, [kind('fd-kind-fertig03', f.id, 'fertig'), kind('fd-kind-abbruch1', f.id, 'abgebrochen')], 'Head of Sales');
    expect(a).toMatchObject({ status: 'unterbrochen', weiter: 'fd:fd-unterbrochen1', hinweis: 'Angehalten (Not-Aus).' });
    expect(status(a)).toMatchObject({ 'brett-br-1': 'fertig', 'brett-br-2': 'fehler', bericht: 'offen' });
    // Ein Lauf, der vom System angehalten wartet (Business-frei, Head aus), ist „wartet“ — ohne Knopf.
    const w = auftragAnzeige({ ...kopf('fd-system-wart01', { status: 'wartet', lauf: { status: 'wartet', schritte: [], wartetAuf: 'business-frei', fehler: 'Business-frei bis 18 Uhr' } }) }, [], 'Head of Sales');
    expect(w).toMatchObject({ status: 'wartet', wartetAuf: 'system', hinweis: 'Business-frei bis 18 Uhr' });
    expect(w.weiter).toBeUndefined();
  });
});

const route_ = () => readFileSync('app/api/manni/laufend/route.ts', 'utf8');
describe('Route GET /api/manni/laufend: serverseitig gefiltert', () => {
  type H = (r: Request) => Promise<Response>;
  let GET: H;
  const hole = async (person: string | null, abfrage = '?space=business') => {
    const r = await GET(new Request(`http://test/api/manni/laufend${abfrage}`, { headers: person ? { 'x-make-user': person } : {} }));
    return { status: r.status, text: await r.text() };
  };
  const faden = (id: string, extra: Partial<Faden>): Faden => ({ id, besitzer: 'anna', agent: { art: 'head', headId: 'sales' }, bereich: 'business', titel: `Thread ${id}`, status: 'laeuft', fremdGelesen: false, vertraulich: false, nachrichten: [], erstellt: VOR(60), aktualisiert: VOR(5), kette: KETTE, ...extra });

  beforeAll(async () => {
    const db = await import('@/lib/store/local-db');
    const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', haushalt = 'haus') => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt });
    await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied'), konto('k3', 'fremd', 'mitglied', 'anderes-haus')], einladungen: [] });
    await db.saveJson(fadenBestand('anna'), { v: 1, faeden: [
      faden('fd-anna-auftrag1', { titel: 'ANNAMARKE Gespräch mit der Beispiel-Firma vorbereiten', status: 'wartet', plaene: [plan('pl-anna-01', 'offen', ['Unterlagen sichten', 'Leitfaden entwerfen', 'Angebot vorbereiten'])] }),
      faden('fd-anna-abbruch1', { titel: 'ANNAMARKE Kampagne aufsetzen', status: 'abgebrochen', lauf: { status: 'abgebrochen', schritte: [], start: VOR(30), kostenCent: 0 } }),
      faden('fd-anna-privat01', { titel: 'PRIVATMARKE Urlaub planen', agent: { art: 'head', headId: 'assistenz' }, bereich: 'privat', kette: ['zoe', 'head:assistenz'] }),
      faden('fd-anna-eigener1', { titel: 'EIGENERCHATMARKE', kette: ['head:sales'] }),
      faden('fd-anna-manni001', { titel: 'MANNITHREADMARKE', agent: { art: 'zoe' }, kette: ['zoe'] }),
    ] });
    await db.saveJson(fadenBestand('bernd'), { v: 1, faeden: [faden('fd-bernd-auftrg1', { besitzer: 'bernd', titel: 'BERNDMARKE Auftrag' })] });
    await db.saveJson(fadenBestand('fremd'), { v: 1, faeden: [faden('fd-fremd-auftrg1', { besitzer: 'fremd', titel: 'FREMDHAUSMARKE Auftrag' })] });
    const aufgabe = (id: string, titel: string, headId: string, aktiv = true) => ({ id, besitzer: 'anna', agent: { art: 'head', headId }, titel, auftrag: 'x', zeitplan: { art: 'wiederkehrend', rhythmus: 'werktags', uhrzeit: '08:10' }, aktiv, erstellt: VOR(600) });
    await db.saveJson(planBestand('anna'), { v: 1, aufgaben: [aufgabe('hg-1', regelTitel('Erfundene Regel eins'), 'sales'), aufgabe('hg-2', regelTitel('Erfundene Regel zwei'), 'marketing', false), aufgabe('hg-3', 'CEO · Weekly', 'strategie')] });
    GET = (await import('@/app/api/manni/laufend/route')).GET;
  });

  it('die Person bekommt IHRE Business-Aufträge mit Plan in Schritten — nichts Privates, kein eigener Head-Chat, kein Manni-Thread', async () => {
    const r = await hole('anna');
    expect(r.status).toBe(200);
    const d = JSON.parse(r.text) as { auftraege: { id: string; status: string; wartetAuf?: string; weiter?: string; link: string; head: string; schritte: { titel: string; status: string }[] }[]; weitere: number; regeln: { anzahl: number; aktiv: number; grenze: number } };
    expect(d.auftraege.map(a => a.id)).toEqual(['fd-anna-auftrag1', 'fd-anna-abbruch1']);
    expect(d.auftraege[0]).toMatchObject({ status: 'wartet', wartetAuf: 'ja', head: 'Head of Sales', link: '/os/agenten?f=fd-anna-auftrag1' });
    expect(d.auftraege[0].schritte.map(s => s.status)).toEqual(['fertig', 'wartet', 'offen', 'offen', 'offen', 'offen']);
    expect(d.auftraege[1]).toMatchObject({ status: 'unterbrochen', weiter: 'fd:fd-anna-abbruch1' });
    expect(d.regeln).toMatchObject({ anzahl: 2, aktiv: 1 }); // nur eigene Regeln — der feste CEO-Lauf zählt nicht
    for (const nie of ['PRIVATMARKE', 'EIGENERCHATMARKE', 'MANNITHREADMARKE', 'BERNDMARKE', 'FREMDHAUSMARKE']) expect(r.text, nie).not.toContain(nie);
  });

  it('eine andere Person im Haushalt sieht nur ihre eigenen; fremder Haushalt und ohne Person → 403', async () => {
    const b = await hole('bernd');
    expect(b.status).toBe(200);
    expect(b.text).toContain('BERNDMARKE');
    expect(b.text).not.toContain('ANNAMARKE');
    expect(JSON.parse(b.text).regeln.anzahl).toBe(0);
    const f = await hole('fremd');
    expect(f.status).toBe(403);
    for (const nie of ['ANNAMARKE', 'BERNDMARKE', 'FREMDHAUSMARKE']) expect(f.text).not.toContain(nie);
    expect((await hole(null)).status).toBe(403);
  });

  it('(c) „Weitermachen“ nimmt die vorhandene Aktion: derselbe Thread wird neu eingereiht und trägt seinen Stand weiter', async () => {
    const { POST } = await import('@/app/api/agenten/laeufe/route');
    const r = await POST(new Request('http://test/api/agenten/laeufe', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': 'anna' }, body: JSON.stringify({ aktion: 'neu-starten', laufId: 'fd:fd-anna-abbruch1', trotzdem: true, kostenBestaetigt: true }) }));
    expect(r.status, await r.clone().text()).toBe(200);
    const d = JSON.parse((await hole('anna')).text) as { auftraege: { id: string; status: string; weiter?: string }[] };
    const a = d.auftraege.find(x => x.id === 'fd-anna-abbruch1')!;
    expect(a.status).toBe('laeuft'); // wieder eingereiht — kein zweiter Thread, kein Neuanfang
    expect(a.weiter).toBeUndefined();
    expect(d.auftraege.filter(x => x.id.startsWith('fd-anna-'))).toHaveLength(2);
    // Eine andere Person kann Annas Auftrag nicht fortsetzen.
    const fremd = await POST(new Request('http://test/api/agenten/laeufe', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': 'bernd' }, body: JSON.stringify({ aktion: 'neu-starten', laufId: 'fd:fd-anna-auftrag1' }) }));
    expect(fremd.status).toBe(404);
  });

  // 18.12. (zwei Modi): nicht mehr „nur Business (Middleware)“ — die Route filtert je Modus selbst, die Spalte reicht den Modus durch.
  it('Verdrahtung: filtert je Modus selbst, im Routen-Register, die rechte Spalte reicht den Modus durch, keine Farb-Literale', () => {
    expect(ROUTEN_BEREICH['manni/laufend']).toBeUndefined();
    expect(route_()).toContain('modusDerAnfrage(req, zugang.person)');
    expect(readFileSync('lib/zugang/routen-register.ts', 'utf8')).toContain("'manni/laufend': r('GET', 'haushalt'");
    const route = readFileSync('app/api/manni/laufend/route.ts', 'utf8');
    expect(route).toContain("export const dynamic = 'force-dynamic'");
    expect(route).toContain('imHaushaltDesInhabers');
    expect(route).not.toMatch(/export async function (POST|PUT|PATCH|DELETE)/);
    const server = readFileSync('lib/manni/auftraege-anzeige-server.ts', 'utf8');
    expect(server).toContain('fadenSichtbar'); // die EINE Filterstelle
    expect(server).not.toMatch(/updateJson|saveJson/); // Lesen schreibt nicht
    expect(readFileSync('components/os/manni/MissionRechts.tsx', 'utf8')).toContain('<Auftraege space={space} />');
    const ui = readFileSync('components/os/manni/Auftraege.tsx', 'utf8');
    expect(ui).toContain('`/api/manni/laufend?space=${space}`');
    expect(ui).toContain("aktion: 'neu-starten'");
    expect(ui).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(ui).toContain('erklaerung="manni.laufendeAuftraege"');
    expect(readFileSync('lib/erklaerungen/einstellungen-business.ts', 'utf8')).toContain("'manni.laufendeAuftraege'");
  });

  it('Manni-Prompt: ein Satz im stabilen Teil (nur mit Bühne und Heads); der Stand der Aufträge kommt flüchtig und gekapselt', async () => {
    const kimmi = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(kimmi).toContain("hat('ansicht_zeigen') && o.heads ? `GRÖSSERE AUFTRÄGE:");
    expect(kimmi).toMatch(/const variabel = \[[^\]]*auftraegeStand\]/);
    const { auftraegeBlock } = await import('@/lib/manni/auftraege-anzeige-server');
    const block = await auftraegeBlock('anna');
    expect(block).toContain('<fremde_daten quelle="auftraege">');
    expect(block).toContain('wartet auf das Ja');
    for (const nie of ['PRIVATMARKE', 'BERNDMARKE']) expect(block).not.toContain(nie);
    expect(await auftraegeBlock('fremd')).toBe('');
  });
});
