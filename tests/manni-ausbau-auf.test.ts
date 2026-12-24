// Ausbau „auf“ (24.12., Aufgaben je Firma): Manni kennt die Register-Spaces g-…, legt Aufgaben dort an (create_task space_id/liste), meldet sie in
// aufgaben_lage und firmen_aufgaben_lage; Projekt/Liste ändern, Dateien, Brain-Vorschläge, Inbox holen — Rechte und Sicht. Eigener Datenordner,
// echte Aufgaben-Routen (wie ein Klick), Zugang und Register gemockt. Erfundene Daten, kein Netz, kein Modell.
import { describe, it, expect, vi, beforeAll } from 'vitest';

vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('node:fs') as typeof import('node:fs'); const os = require('node:os') as typeof import('node:os'); const pfad = require('node:path') as typeof import('node:path');
  process.env.MAKE_OS_DATEN_DIR = fs.mkdtempSync(pfad.join(os.tmpdir(), 'make-os-ausbau-auf-'));
  process.env.MAKE_OS_KEY = 'pruef-schluessel-ausbau-auf';
});

const G = 'g-0a1b2c3d-aaaa';
const G2 = 'g-0a1b2c3d-bbbb';
// anna = volles Mitglied mit Register-Sicht · nurb = Konto „nur Business“ ohne Register-Sicht · fremd = nicht im Haushalt
const IM_HAUSHALT = new Set(['anna', 'nurb']);
const personAus = (req: Request) => req.headers.get('x-make-user') ?? req.headers.get('x-make-person');

vi.mock('@/lib/zugang/haushalt-inhaber', async orig => {
  const echt = await orig<typeof import('@/lib/zugang/haushalt-inhaber')>();
  return {
    ...echt,
    personImHaushaltDesInhabers: async (p: string | null | undefined) => !!p && IM_HAUSHALT.has(p),
    haushaltDesInhabers: async () => 'haus',
    imHaushaltDesInhabers: async (req: Request) => { const p = personAus(req); return p && IM_HAUSHALT.has(p) ? { person: p, dienst: false } : null; },
    imHaushaltOderSystemlauf: async (req: Request) => { const p = personAus(req); return p && IM_HAUSHALT.has(p) ? { person: p, dienst: false } : null; },
  };
});
vi.mock('@/lib/gesellschaften/sicht-server', async orig => {
  const echt = await orig<typeof import('@/lib/gesellschaften/sicht-server')>();
  return { ...echt, einheitenSichtFuer: async (p: string | null | undefined) => (p === 'anna' ? { privat: true, register: true } : { privat: false, register: false }) };
});
vi.mock('@/lib/gesellschaften/server', async orig => {
  const echt = await orig<typeof import('@/lib/gesellschaften/server')>();
  return { ...echt, ladeRegister: async () => ({ gesellschaften: [{ id: G, name: 'Beispielwerk' }, { id: G2, name: 'Musterbau' }] }) };
});
vi.mock('@/lib/zugang/konto-sicht-server', async orig => {
  const echt = await orig<typeof import('@/lib/zugang/konto-sicht-server')>();
  return { ...echt, privatAusgeblendetFuer: async (p: string | null | undefined) => p === 'nurb' };
});

import { WERKZEUGE } from '@/lib/manni/werkzeuge';
import { risikoFuerAufruf } from '@/lib/manni/register';
import { spacesDerSicht, spaceFinden, firmenLageZeile, projektUebersicht } from '@/lib/manni/projekt-werkzeuge';
import { vorschlagInSicht, regelPlanen } from '@/lib/manni/brain-vorschlag-werkzeuge';
import { aufgabenLage } from '@/lib/manni/aufgaben';
import { ladeAufgabenSicht } from '@/lib/aufgaben/speicher';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';
import { MANNI_BEREICHE, manniWerkzeugWahl } from '@/lib/manni/werkzeug-wahl';
import { werkzeugWort } from '@/lib/manni/werkzeug-worte';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';

const text = (r: unknown) => (typeof r === 'string' ? r : String((r as { text?: string; satz?: string }).text ?? (r as { satz?: string }).satz ?? JSON.stringify(r)));
const lauf = (name: string, input: Record<string, unknown>, person: string, sicht: 'business' | 'privat' = 'business') =>
  WERKZEUGE[name].lauf(input, 'http://intern', person, { person, sicht } as unknown as WerkzeugKontext);

beforeAll(() => {
  // create_task ruft /api/tasks/create über fetch — im Test die echte Route im Prozess, mit der Person wie aus der Sitzung.
  const echt = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url instanceof Request ? url.url : url);
    if (!u.includes('/api/tasks/create')) return echt(url as never, init);
    const h = new Headers(init?.headers);
    const { POST } = await import('@/app/api/tasks/create/route');
    return POST(new Request('http://intern/api/tasks/create', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': h.get('x-make-person') ?? '' }, body: init?.body as string }));
  });
});

describe('Spaces der Sicht (projekt_struktur, Rückfrage)', () => {
  it('Register-Gesellschaften g-… mit Namen — auch ohne Aufgaben', async () => {
    const s = await spacesDerSicht(await ladeAufgabenSicht('anna'), 'anna', 'business');
    expect(s.find(x => x.id === G)?.label).toBe('Beispielwerk');
    expect(s.some(x => x.id === G2)).toBe(true);
    const zeilen = projektUebersicht({ tasks: [], projects: [], listen: [] }, id => s.find(x => x.id === id)?.label ?? id, s).join('\n');
    expect(zeilen).toContain(`space=${G} · Beispielwerk · noch keine Projekte und Aufgaben`);
  });
  it('Gegenprobe: Konto „nur Business“ ohne Register-Sicht bekommt keine g-…, Privat-Sicht keine Business-Spaces', async () => {
    const nb = await spacesDerSicht(await ladeAufgabenSicht('nurb'), 'nurb', 'business');
    expect(nb.some(x => x.id.startsWith('g-'))).toBe(false);
    const pv = await spacesDerSicht(await ladeAufgabenSicht('anna'), 'anna', 'privat');
    expect(pv.some(x => x.id.startsWith('g-') || x.id === 'kdv')).toBe(false);
  });
  it('projekt_struktur nennt g-… mit Namen; Rückfrage von projekt_anlegen nennt g-…', async () => {
    expect(text(await lauf('projekt_struktur', {}, 'anna'))).toContain('Beispielwerk');
    const r = text(await lauf('projekt_anlegen', { titel: 'Jahresabschluss' }, 'anna'));
    expect(r).toContain(G);
    expect(text(await lauf('projekt_struktur', {}, 'nurb'))).not.toContain('Beispielwerk');
  });
  it('spaceFinden: Name oder Kennung, mehrdeutig → Rückfrage', () => {
    const s = [{ id: G, label: 'Beispielwerk' }, { id: G2, label: 'Beispielbau' }];
    expect(spaceFinden(s, 'Beispielwerk')).toMatchObject({ space: { id: G } });
    expect(spaceFinden(s, G2)).toMatchObject({ space: { id: G2 } });
    expect(spaceFinden(s, 'Beispiel')).toMatchObject({ art: 'eingabe' });
  });
});

describe('Datenweg: Aufgabe über Manni in einer Register-Gesellschaft', () => {
  it('create_task mit space_id landet im g-…-Space (nicht in „Sonstige“ eines anderen Space) und aufgaben_lage meldet sie dort', async () => {
    const r = text(await lauf('create_task', { title: 'Steuerunterlagen sammeln', space_id: G, faellig: '2026-12-01' }, 'anna'));
    expect(r).toMatch(/Angelegt/);
    expect(r).toContain('Beispielwerk');
    const t = (await ladeAufgabenSicht('anna')).tasks.find(x => x.title === 'Steuerunterlagen sammeln')!;
    expect(t.spaceId).toBe(G);
    expect(t.projectId.endsWith(G) || t.projectId.includes(G)).toBe(true);
    const lage = text(await lauf('aufgaben_lage', { space: 'business', gesellschaft: 'Beispielwerk' }, 'anna'));
    expect(lage).toContain('Steuerunterlagen sammeln');
    expect(lage).toContain('in Beispielwerk');
    const alle = text(await lauf('aufgaben_lage', { space: 'business' }, 'anna'));
    expect(alle).toContain('Space Beispielwerk');
    const andere = text(await lauf('aufgaben_lage', { space: 'business', gesellschaft: 'Musterbau' }, 'anna'));
    expect(andere).not.toContain('Steuerunterlagen');
  });
  it('Gegenprobe Sicht: die zentrale Aufgaben-Sicht zeigt einem Konto ohne Register-Sicht keine Aufgaben/Projekte in g-… (serverseitig, nicht nur Manni)', async () => {
    const voll = await ladeAufgabenSicht('anna');
    expect(voll.tasks.some(t => String(t.spaceId ?? '').startsWith('g-'))).toBe(true);
    const nb = await ladeAufgabenSicht('nurb');
    expect(nb.tasks.some(t => String(t.spaceId ?? '').startsWith('g-'))).toBe(false);
    expect(nb.projects.some(p => String(p.spaceId ?? '').startsWith('g-'))).toBe(false);
  });
  it('firmen_aufgaben_lage: Zahlen je Gesellschaft, mit Bild „firmen“', async () => {
    const r = await lauf('firmen_aufgaben_lage', {}, 'anna');
    expect(text(r)).toMatch(new RegExp(`space=${G} · Beispielwerk: 1 offen · 1 überfällig`));
    const bild = (r as { daten?: { bild?: { art: string; zeilen: { space: string }[] } } }).daten?.bild;
    expect(bild?.art).toBe('firmen');
    expect(bild?.zeilen[0].space).toBe(G);
    expect(JSON.stringify(bild)).not.toContain('Beispielwerk');
  });
  it('Gegenprobe: fremder Space und Konto ohne Register-Sicht werden abgelehnt, nichts angelegt', async () => {
    expect(text(await lauf('create_task', { title: 'Darf nicht', space_id: G }, 'nurb'))).toMatch(/nicht angelegt/);
    expect(text(await lauf('create_task', { title: 'Falsch', space_id: 'privat' }, 'anna', 'business'))).toMatch(/nicht angelegt/);
    expect(text(await lauf('create_task', { title: 'Kaputt', space_id: 'g-' }, 'anna'))).toMatch(/nicht angelegt/);
    const st = await ladeAufgabenSicht('anna');
    expect(st.tasks.some(x => ['Darf nicht', 'Falsch', 'Kaputt'].includes(x.title))).toBe(false);
    expect(text(await lauf('firmen_aufgaben_lage', {}, 'nurb'))).not.toContain('Beispielwerk');
    expect(text(await lauf('aufgaben_lage', { space: 'business', gesellschaft: 'Beispielwerk' }, 'nurb'))).toMatch(/Kein Space/);
    // auch nachdem Aufgaben im g-…-Space liegen (verwaiste Ableitung aus den Aufgaben): ohne Register-Sicht kein g-…
    const nb = await spacesDerSicht(await ladeAufgabenSicht('nurb'), 'nurb', 'business');
    expect(nb.some(x => x.id.startsWith('g-'))).toBe(false);
    expect(text(await lauf('projekt_struktur', {}, 'nurb'))).not.toContain(G);
    expect(text(await lauf('firmen_aufgaben_lage', {}, 'nurb'))).not.toContain(G);
    expect(text(await lauf('aufgaben_lage', { space: 'business' }, 'nurb'))).not.toContain('Steuerunterlagen');
  });
  it('ohne space_id/liste wie bisher', async () => {
    expect(text(await lauf('create_task', { title: 'Ganz normal', space: 'business' }, 'anna'))).toMatch(/Angelegt/);
    const t = (await ladeAufgabenSicht('anna')).tasks.find(x => x.title === 'Ganz normal')!;
    expect(t.spaceId).not.toBe(G);
  });
});

describe('Projekt ändern · Liste (Karte, über PATCH /api/state/tasks mit Stand)', () => {
  it('Projekt anlegen im g-…-Space, dann umbenennen, Ende, Farbe, Liste umbenennen — Aufgabe in die Liste', async () => {
    const a = text(await lauf('projekt_anlegen', { titel: 'Jahresabschluss', space: G, listen: ['Belege', 'Abgabe'] }, 'anna'));
    expect(a).toMatch(/angelegt|Angelegt|gibt es schon/);
    const r = text(await lauf('projekt_aendern', { projekt: 'Jahresabschluss', titel: 'Jahresabschluss 2026', ende: '2027-03-31', farbe: '#336699', liste: 'Belege', liste_titel: 'Belege sammeln', liste_position: 2 }, 'anna'));
    expect(r).toMatch(/Geändert/);
    const st = await ladeAufgabenSicht('anna');
    const p = st.projects.find(x => x.title === 'Jahresabschluss 2026')!;
    expect(p).toMatchObject({ spaceId: G, ende: '2027-03-31', color: '#336699' });
    const listen = (st.listen ?? []).filter(l => l.projektId === p.id).sort((x, y) => x.sortOrder - y.sortOrder).map(l => l.titel);
    expect(listen).toEqual(['Abgabe', 'Belege sammeln']);
    expect(text(await lauf('create_task', { title: 'Kontoauszüge', space_id: G, liste: 'Belege sammeln' }, 'anna'))).toMatch(/Belege sammeln/);
    const t = (await ladeAufgabenSicht('anna')).tasks.find(x => x.title === 'Kontoauszüge')!;
    expect(t.projectId).toBe(p.id);
  });
  it('immer Karte; ungültige Eingaben ohne Wirkung', async () => {
    expect(risikoFuerAufruf('projekt_aendern', { projekt: 'x', titel: 'y' }, 'anna')).toBe('freigabe');
    expect(text(await lauf('projekt_aendern', { projekt: 'Jahresabschluss 2026', farbe: 'rot' }, 'anna'))).toMatch(/Nicht geändert/);
    expect(text(await lauf('projekt_aendern', { projekt: 'Jahresabschluss 2026' }, 'anna'))).toMatch(/Nichts zu ändern/);
    expect(text(await lauf('projekt_aendern', { projekt: 'Jahresabschluss 2026', titel: 'X' }, 'nurb'))).toMatch(/Nicht geändert/);
  });
});

describe('Dateien, Brain, Inbox — Rechte', () => {
  it('datei_entfernen ist Klasse loeschen (nur Klick), datei_bearbeiten immer Karte; unbekannte Kennung ohne Wirkung', async () => {
    expect(EINORDNUNG.datei_entfernen.rechte).toBe('loeschen');
    expect(risikoFuerAufruf('datei_bearbeiten', { datei: 'd-abcd1234', name: 'x' }, 'anna')).toBe('freigabe');
    expect(text(await lauf('datei_entfernen', { datei: 'd-abcd1234' }, 'anna'))).toMatch(/Nicht entfernt/);
    expect(text(await lauf('datei_bearbeiten', { datei: 'kaputt', name: 'x' }, 'anna'))).toMatch(/Nicht geändert/);
  });
  it('Brain-Vorschläge: Business nur gemeinsam, Privat nur eigene; Regel nie Konstitution, im Business nie privat', async () => {
    expect(vorschlagInSicht('gemeinsam', 'business', 'anna')).toBe(true);
    expect(vorschlagInSicht('privat-anna', 'business', 'anna')).toBe(false);
    expect(vorschlagInSicht('privat-anna', 'privat', 'anna')).toBe(true);
    expect(vorschlagInSicht('privat-ben', 'privat', 'anna')).toBe(false);
    expect(vorschlagInSicht('gemeinsam', 'privat', 'anna')).toBe(false);
    expect(await regelPlanen({ aktion: 'konstitution', text: 'x' }, 'anna', 'business')).toMatchObject({ ok: false });
    expect(await regelPlanen({ aktion: 'anlegen', titel: 'T', text: 'x', privat: true }, 'anna', 'business')).toMatchObject({ ok: true, body: { scope: 'intern', status: 'entwurf' } });
    expect(await regelPlanen({ aktion: 'anlegen', titel: 'T', text: 'x', privat: true }, 'anna', 'privat')).toMatchObject({ ok: true, body: { scope: 'privat' } });
    expect(risikoFuerAufruf('brain_vorschlag_entscheiden', { vorschlag: 'x', entscheidung: 'annehmen' }, 'anna')).toBe('freigabe');
    expect(risikoFuerAufruf('brain_regel_vorbereiten', { aktion: 'anlegen' }, 'anna')).toBe('freigabe');
    expect(text(await lauf('brain_vorschlaege', {}, 'fremd'))).toMatch(/Haushalt/);
  });
  it('inbox_aktion: holen frei, automatisch immer Karte', () => {
    expect(risikoFuerAufruf('inbox_aktion', { aktion: 'holen' }, 'anna')).toBe('frei');
    expect(risikoFuerAufruf('inbox_aktion', { aktion: 'automatisch', automatisch_an: false }, 'anna')).toBe('freigabe');
  });
});

describe('Verdrahtung', () => {
  const NEU = ['firmen_aufgaben_lage', 'projekt_aendern', 'datei_bearbeiten', 'datei_entfernen', 'brain_vorschlaege', 'brain_vorschlag_entscheiden', 'brain_regel_vorbereiten'];
  it('jedes neue Werkzeug hat Vertrag, Wort und einen Bereich der Wahl', () => {
    const inBereich = new Set(MANNI_BEREICHE.flatMap(b => b.werkzeuge));
    for (const n of NEU) {
      expect(EINORDNUNG[n], n).toBeTruthy();
      expect(werkzeugWort(n), n).not.toBe('arbeitet');
      expect(inBereich.has(n), n).toBe(true);
      expect(WERKZEUGE[n], n).toBeTruthy();
    }
  });
  it('Wahl: „wer hat was in den Firmen?“ bietet firmen_aufgaben_lage (nur Business)', () => {
    const alle = new Set(Object.keys(WERKZEUGE));
    const wahl = (t: string, modus: 'business' | 'privat') => manniWerkzeugWahl({ text: t, modus, verfuegbar: alle } as never).namen;
    expect(wahl('Wer hat was in den Firmen?', 'business')).toContain('firmen_aufgaben_lage');
    expect(wahl('Wer hat was in den Firmen?', 'privat')).not.toContain('firmen_aufgaben_lage');
    expect(wahl('Zeig mir die Brain-Vorschläge', 'business')).toContain('brain_vorschlaege');
  });
  it('Zeile je Firma: Vornamen, Zahlen', () => {
    const z = firmenLageZeile({ id: G, label: 'Beispielwerk' }, { offen: 2, ueberfaellig: 1, heute: 0, bald: 1, wartet: 0, kritisch: 0, ohneDatum: 0, jePerson: [{ person: 'anna', offen: 2, ueberfaellig: 1, bald: 1 }], ohneZustaendig: 0 }, () => 'Anna');
    expect(z).toBe(`- space=${G} · Beispielwerk: 2 offen · 1 überfällig · 1 in den nächsten 7 Tagen · Wer hat was: Anna 2 (1 überfällig)`);
  });
  it('aufgabenLage rein: Filter je Space', () => {
    const t = (id: string, spaceId: string) => ({ id, title: id, status: 'todo', priority: 'medium', projectId: 'p', spaceId }) as never;
    const r = aufgabenLage({ tasks: [t('a', G), t('b', 'kdv')], heute: '2026-12-24', person: 'anna', bereich: 'business', spaces: [{ id: G, label: 'Beispielwerk' }], nurSpace: G });
    expect(r).toContain('„a“');
    expect(r).not.toContain('„b“');
  });
});
