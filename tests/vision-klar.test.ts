// Wächter „Klarer Bildschirm“ und Gesprächsmodus (19.12. spät; lib/manni/CLAUDE.md › „Klarer Bildschirm“, „Gesprächsmodus“).
// Inhaber 19.12.: „die Elemente müssen eher frei sein und immer wieder eingeblendet werden, aber der reine Bildschirm sollte mega klar sein“ —
// und „ich rede, er antwortet, ich wieder rede — das muss sauber laufen“. Beide Regeln sind rein und werden hier festgehalten.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ANSICHT_VORGABE, RUHE_MS, klarBild, klarTaste, naechsterBlick, type KlarEingang } from '@/components/os/manni/klar-zustand';
import { SATZ, SCHLEIFE_AUS, STILLE_MAX, ansage, endeSatz, saetzeAus, schritt, startSatz, type Ereignis, type Schleife } from '@/components/os/manni/gespraech-schleife';
import { klickPflicht, type Karte } from '@/components/os/manni/karte';
import { EINSTELLUNGEN } from '@/lib/erklaerungen';

const lies = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

const T0 = 1_000_000;
const ruhe = (x: Partial<KlarEingang> = {}): KlarEingang => ({
  ansicht: 'klar', rechner: true, jetzt: T0 + RUHE_MS + 5_000, letzteRegung: T0,
  tippt: false, hoert: false, antwortet: false, offeneKarte: false, gespraechFrisch: true, tafel: null, ablauf: false, ablaufOffen: false, kritisch: 0, ...x,
});

describe('Klarer Bildschirm: was ist wann sichtbar (klar-zustand.ts)', () => {
  it('Vorgabe ist „klar“; im Grundzustand keine festen Spalten, keine Tafel, nichts schwebt', () => {
    expect(ANSICHT_VORGABE).toBe('klar');
    const b = klarBild(ruhe());
    expect(b).toMatchObject({ klar: true, spalten: false, blase: false, tafel: null, ablauf: 'aus', ruht: true });
  });
  it('beim Tippen, Sprechen und solange Manni antwortet: die Blase mit dem letzten Wechsel', () => {
    expect(klarBild(ruhe({ tippt: true })).blase).toBe(true);
    expect(klarBild(ruhe({ hoert: true })).blase).toBe(true);
    expect(klarBild(ruhe({ antwortet: true })).blase).toBe(true);
    // Ohne frischen Wechsel in dieser Sitzung zeigt die Ruhe nie die Blase eines alten Gesprächs.
    expect(klarBild(ruhe({ tippt: true, gespraechFrisch: false })).blase).toBe(false);
  });
  it('nach Ruhe blendet alles aus — nie während Manni antwortet oder eine Karte wartet', () => {
    const frisch = ruhe({ jetzt: T0 + 2_000, tafel: 'freigaben' });
    expect(klarBild(frisch).blase).toBe(true);
    expect(klarBild(frisch).tafel).toBe('freigaben');
    const spaeter = { ...frisch, jetzt: T0 + RUHE_MS + 1 };
    expect(klarBild(spaeter)).toMatchObject({ blase: false, tafel: null, ruht: true });
    expect(klarBild({ ...spaeter, antwortet: true })).toMatchObject({ blase: true, tafel: 'freigaben' });
    expect(klarBild({ ...spaeter, offeneKarte: true })).toMatchObject({ blase: true, tafel: 'freigaben' });
  });
  it('eine Karte von Manni gleitet ein (Blase), auch ohne Regung', () => {
    expect(klarBild(ruhe({ offeneKarte: true })).blase).toBe(true);
  });
  it('das Gespräch-Blatt ersetzt die Blase (nie beides)', () => {
    const b = klarBild(ruhe({ jetzt: T0 + 100, tafel: 'gespraech', tippt: true }));
    expect(b.tafel).toBe('gespraech');
    expect(b.blase).toBe(false);
  });
  it('ein laufender Ablauf ist eine kompakte Leiste über der Eingabe, ausgeklappt nur auf Wunsch und nicht nach Ruhe', () => {
    expect(klarBild(ruhe({ ablauf: true })).ablauf).toBe('leiste');
    expect(klarBild(ruhe({ ablauf: true, ablaufOffen: true, jetzt: T0 + 100 })).ablauf).toBe('offen');
    expect(klarBild(ruhe({ ablauf: true, ablaufOffen: true })).ablauf).toBe('leiste');
  });
  it('kritische Freigabe (Geld/Löschen) → roter Punkt am Symbol, nie eine Tafel von selbst', () => {
    const b = klarBild(ruhe({ kritisch: 2 }));
    expect(b.kritischPunkt).toBe(true);
    expect(b.tafel).toBeNull();
    expect(b.ruht).toBe(true);
  });
  it('Gesprächsmodus: keine Tafeln — nur die Karte als Blase', () => {
    expect(klarBild(ruhe({ jetzt: T0 + 10, tafel: 'heute', gespraechsModus: true, antwortet: true }))).toMatchObject({ tafel: null, blase: false });
    expect(klarBild(ruhe({ gespraechsModus: true, offeneKarte: true })).blase).toBe(true);
  });
  it('„Alles offen“ (und schmal/Handy) stellt die alte Ansicht her: feste Spalten, keine Merkmale', () => {
    expect(klarBild(ruhe({ ansicht: 'alles' }))).toMatchObject({ klar: false, spalten: true, blase: false, tafel: null });
    expect(klarBild(ruhe({ rechner: false }))).toMatchObject({ klar: false, spalten: true });
    expect(naechsterBlick(ruhe({ ansicht: 'alles' }))).toBeNull();
  });
  it('Zeitgeber: genau bis zur Ruhe, danach keiner', () => {
    expect(naechsterBlick(ruhe({ jetzt: T0 + 4_000 }))).toBe(RUHE_MS - 4_000 + 30);
    expect(naechsterBlick(ruhe())).toBeNull();
  });
  it('Tasten: „/“ ins Feld, G = Gespräch, Esc schließt — nie im Feld, nie mit ⌘/Strg/⌥, nie über einem Dialog', () => {
    const k = (x: Partial<Parameters<typeof klarTaste>[0]>) => klarTaste({ key: '', meta: false, ctrl: false, alt: false, imFeld: false, dialog: false, tafelOffen: false, ...x });
    expect(k({ key: '/' })).toBe('feld');
    expect(k({ key: 'g' })).toBe('gespraech');
    expect(k({ key: 'G' })).toBe('gespraech');
    expect(k({ key: 'g', imFeld: true })).toBeNull();
    expect(k({ key: 'g', meta: true })).toBeNull();
    expect(k({ key: '/', dialog: true })).toBeNull();
    expect(k({ key: 'Escape', tafelOffen: true })).toBe('zu');
    expect(k({ key: 'Escape' })).toBeNull();
    expect(k({ key: 'Escape', tafelOffen: true, dialog: true })).toBeNull();
  });
});

describe('Gesprächsmodus: reden — antworten — wieder reden (gespraech-schleife.ts)', () => {
  const lauf = (ev: Ereignis[], s: Schleife = SCHLEIFE_AUS) => ev.reduce<{ s: Schleife; w: string[] }>((a, e) => { const r = schritt(a.s, e); return { s: r.s, w: [...a.w, ...r.wirkung.map(x => x.art)] }; }, { s, w: [] });

  it('die Schleife: hört → Satz → denkt → spricht → hört wieder zu', () => {
    let r = schritt(SCHLEIFE_AUS, { art: 'start' });
    expect(r.s.zustand).toBe('hoert'); expect(r.wirkung).toEqual([{ art: 'zuhoeren' }]);
    r = schritt(r.s, { art: 'satz', text: 'Was steht heute an?' });
    expect(r.s.zustand).toBe('denkt'); expect(r.wirkung).toEqual([{ art: 'senden', text: 'Was steht heute an?' }]);
    r = schritt(r.s, { art: 'antwortSatz' }); expect(r.s.zustand).toBe('spricht');
    r = schritt(r.s, { art: 'antwortEnde' }); expect(r.s.zustand).toBe('hoert'); expect(r.wirkung).toEqual([{ art: 'zuhoeren' }]);
    r = schritt(r.s, { art: 'satz', text: 'Und morgen?' }); expect(r.s.zustand).toBe('denkt');
  });
  it('aus „aus“ heraus wirkt nichts außer Start', () => {
    for (const e of [{ art: 'satz', text: 'ja' }, { art: 'antwortEnde' }, { art: 'stille' }, { art: 'unterbrechen' }] as Ereignis[]) expect(schritt(SCHLEIFE_AUS, e)).toEqual({ s: SCHLEIFE_AUS, wirkung: [] });
  });
  it('ins Wort fallen: Vorlesen aus, zuhören — die Antwort wird NICHT abgebrochen (keine Wirkung „beenden“/„senden“)', () => {
    const r = lauf([{ art: 'start' }, { art: 'satz', text: 'Erzähl' }, { art: 'antwortSatz' }, { art: 'unterbrechen' }]);
    expect(r.s.zustand).toBe('hoert');
    expect(r.w.slice(-2)).toEqual(['schweigen', 'zuhoeren']);
    expect(schritt({ ...r.s, zustand: 'denkt' }, { art: 'unterbrechen' }).wirkung).toEqual([]);
  });
  it('zweimal hintereinander Stille → aus; ein Satz dazwischen setzt den Zähler zurück', () => {
    let r = lauf([{ art: 'start' }, { art: 'stille' }]);
    expect(r.s.zustand).toBe('spricht'); expect(r.s.stille).toBe(1);
    r = lauf([{ art: 'antwortEnde' }, { art: 'stille' }], r.s);
    expect(r.s.zustand).toBe('aus'); expect(r.w).toContain('beenden');
    expect(STILLE_MAX).toBe(2);
    const z = lauf([{ art: 'start' }, { art: 'stille' }, { art: 'antwortEnde' }, { art: 'satz', text: 'Hallo' }, { art: 'antwortEnde' }, { art: 'stille' }]);
    expect(z.s.zustand).not.toBe('aus');
  });
  it('Endwörter, Esc und Knopf beenden; ein bloßes „danke“ nicht', () => {
    for (const t of ['Danke, das war’s', 'danke das wars', 'Ende', 'Stopp', 'stop', 'Tschüss', 'ok, das war es']) expect(endeSatz(t), t).toBe(true);
    for (const t of ['danke', 'Stoppe die Kampagne von gestern', 'Was ist das Ende vom Monat?']) expect(endeSatz(t), t).toBe(false);
    const r = lauf([{ art: 'start' }, { art: 'satz', text: 'Danke, das war\'s' }]);
    expect(r.s.zustand).toBe('aus'); expect(r.w).toEqual(['zuhoeren', 'schweigen', 'sagen', 'beenden']);
    expect(lauf([{ art: 'start' }, { art: 'esc' }]).s.zustand).toBe('aus');
    expect(lauf([{ art: 'start' }, { art: 'ende' }]).s.zustand).toBe('aus');
  });
  it('Start per Stimme: „lass uns reden“', () => {
    expect(startSatz('lass uns reden')).toBe(true);
    expect(startSatz('Lass uns sprechen.')).toBe(true);
    expect(startSatz('Schreib Frau Muster, dass wir reden sollten')).toBe(false);
  });

  const karte = (x: Partial<Karte>): Karte => ({ id: 'v-1', titel: 'Aufgabe anlegen', zustand: 'offen', ...x } as Karte);
  const lage = (k: Karte) => ({ id: k.id, offen: k.zustand === 'offen', klickPflicht: klickPflicht(k) || !!k.ohneBereich });

  it('„ja“ wirkt NUR auf die angesagte, noch offene Karte — über den vorhandenen Freigabeweg', () => {
    const k = karte({});
    const s: Schleife = { zustand: 'hoert', stille: 0, angesagt: 'v-1' };
    expect(schritt(s, { art: 'satz', text: 'ja', karte: lage(k) }).wirkung).toEqual([{ art: 'entscheiden', id: 'v-1', entscheidung: 'freigeben' }]);
    expect(schritt(s, { art: 'satz', text: 'nein', karte: lage(k) }).wirkung).toEqual([{ art: 'entscheiden', id: 'v-1', entscheidung: 'ablehnen' }]);
    // Eine andere Karte, keine angesagte, oder nicht mehr offen → kein Ja.
    expect(schritt(s, { art: 'satz', text: 'ja', karte: lage(karte({ id: 'v-2' })) }).wirkung).toEqual([{ art: 'sagen', text: SATZ.keineKarte }]);
    expect(schritt({ ...s, angesagt: null }, { art: 'satz', text: 'ja', karte: lage(k) }).wirkung).toEqual([{ art: 'sagen', text: SATZ.keineKarte }]);
    expect(schritt(s, { art: 'satz', text: 'ja', karte: lage(karte({ zustand: 'frei' })) }).wirkung).toEqual([{ art: 'sagen', text: SATZ.keineKarte }]);
    expect(schritt(s, { art: 'satz', text: 'ja', karte: null }).wirkung).toEqual([{ art: 'sagen', text: SATZ.keineKarte }]);
    // Nach dem Entscheiden ist die Ansage verbraucht.
    expect(schritt(s, { art: 'satz', text: 'ja', karte: lage(k) }).s.angesagt).toBeNull();
  });
  it('Geld, Außenwirkung, Löschen, nach fremdem Text, ohne Bereich: nie per Stimme — „bitte tipp auf Ja“', () => {
    const s: Schleife = { zustand: 'hoert', stille: 0, angesagt: 'v-1' };
    for (const k of [karte({ wirkung: 'geld' }), karte({ wirkung: 'aussen' }), karte({ wirkung: 'loeschen' }), karte({ nurKlick: true }), karte({ ohneBereich: true })]) {
      const r = schritt(s, { art: 'satz', text: 'ja', karte: lage(k) });
      expect(r.wirkung).toEqual([{ art: 'sagen', text: SATZ.klick }]);
    }
    expect(ansage({ titel: 'Rechnung an Beispiel GmbH senden', klickPflicht: true })).toContain('tipp auf');
    expect(ansage({ titel: 'Aufgabe anlegen', klickPflicht: false })).toContain('Sag ja oder nein');
  });
  it('kein Ja/Nein und kein Endwort → normaler Satz an Manni', () => {
    const s: Schleife = { zustand: 'hoert', stille: 1, angesagt: 'v-1' };
    const r = schritt(s, { art: 'satz', text: 'Zeig mir die Pipeline', karte: lage(karte({})) });
    expect(r.wirkung).toEqual([{ art: 'senden', text: 'Zeig mir die Pipeline' }]);
    expect(r.s.stille).toBe(0);
  });
  it('satzweise vorlesen, sobald der Strom Sätze liefert', () => {
    const a = saetzeAus('Heute stehen drei Dinge an. Zuerst die Rechn', 0);
    expect(a.saetze).toEqual(['Heute stehen drei Dinge an.']);
    const b = saetzeAus('Heute stehen drei Dinge an. Zuerst die Rechnung. Dann ', a.bis);
    expect(b.saetze).toEqual(['Zuerst die Rechnung.']);
    // Aufzählungsziffern hängen am nächsten Satz.
    expect(saetzeAus('1. Erster Punkt ist gut. ', 0).saetze).toEqual(['1. Erster Punkt ist gut.']);
  });
});

describe('Wächter rund um Oberfläche und Route', () => {
  const css = lies('app/globals.css');
  const block = css.slice(css.indexOf('/* ─── Vision Control · Klarer Bildschirm'));

  it('der Klar-Block existiert und bewegt nur transform/opacity (visibility nur als Schalter)', () => {
    expect(block.length).toBeGreaterThan(1000);
    for (const m of block.matchAll(/transition\s*:\s*([^;}]+)/g)) {
      const teile = m[1].split(',').map(t => t.trim().split(/\s+/)[0]);
      for (const t of teile) expect(['opacity', 'transform', 'visibility', 'none', 'background', 'color'], m[1]).toContain(t);
    }
    for (const m of block.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?)\}\s*\}/g)) {
      const props = [...m[2].matchAll(/([a-z-]+)\s*:/g)].map(x => x[1]);
      for (const p of props) expect(['opacity', 'transform'], `${m[1]}: ${p}`).toContain(p);
    }
    expect(block).toMatch(/prefers-reduced-motion: reduce/);
    expect(block).toContain('var(--vision-kurve)');
    expect(block).toContain('var(--vision-dauer)');
  });
  it('„Alles offen“ bleibt unberührt: die Einklapp-Regeln gelten nur ohne klare Ansicht', () => {
    expect(css).toContain("html[data-mission='an']:not([data-vision-ansicht='klar'])[data-vision-links='zu'] .mission-dock");
    expect(css).toContain("html[data-mission='an']:not([data-vision-ansicht='klar'])[data-vision-rechts='zu'] .mission-rechts");
  });
  it('KiMarke bricht nie um (nowrap, feste Mindestbreite); „Warum?“ ebenso', () => {
    const ki = lies('components/os/KiMarke.tsx');
    expect(ki).toMatch(/whiteSpace: 'nowrap'/);
    expect(ki).toMatch(/minWidth: '2\.6em'/);
    expect(lies('components/os/manni/DockGespraech.tsx')).toMatch(/whiteSpace: 'nowrap', flexShrink: 0 \}\} aria-expanded=\{warum\}/);
  });
  it('die Ansicht ist je Gerät umschaltbar und erklärt; der Gesprächsmodus ebenso', () => {
    expect(lies('components/os/manni/MissionStart.tsx')).toMatch(/erklaerung="manni\.ansichtKlar"/);
    expect(lies('components/os/manni/ManniDock.tsx')).toMatch(/erklaerung="manni\.gespraechsmodus"/);
    expect(EINSTELLUNGEN['manni.ansichtKlar']).toBeTruthy();
    expect(EINSTELLUNGEN['manni.gespraechsmodus']).toBeTruthy();
  });
  it('/api/kimmi: der Stimm-Hinweis steht im flüchtigen Teil, vor dem Auftragsstand', () => {
    const route = lies('app/api/kimmi/route.ts');
    expect(route).toContain('const stimmeModus = payload.stimme === true;');
    expect(route).toMatch(/stimmeModus \? STIMME_HINWEIS : '', auftraegeStand\]/);
  });
  it('kein Bestand: die Ansicht liegt nur im Browser (Merker je Gerät)', () => {
    const b = lies('components/os/manni/klar-buehne.ts');
    expect(b).toContain("'make-vision-ansicht'");
    expect(b).not.toMatch(/fetch\(/);
  });
});

describe('Gesprächsmodus · Echo-Schutz (20.12.)', () => {
  it('erkennt Mannis eigene Stimme, lässt echte Antworten durch', async () => {
    const { istEcho } = await import('@/components/os/manni/gespraech-schleife');
    const gesagt = ['Soll ich: Angebot an die Nordwerk GmbH senden? Sag ja oder nein.'];
    expect(istEcho('Angebot an die Nordwerk GmbH senden', gesagt)).toBe(true);
    expect(istEcho('ja', gesagt)).toBe(false);
    expect(istEcho('nein lieber morgen früh um neun', gesagt)).toBe(false);
    expect(istEcho('Angebot senden', [])).toBe(false);
  });
});

describe('Bühne · „zusätzlich öffnen“ legt daneben (20.12.)', () => {
  it('erkennt den Wunsch nach einer weiteren Ansicht', async () => {
    const { dazuGewuenscht } = await import('@/components/os/manni/buehne-staffel');
    expect(dazuGewuenscht('Öffne zusätzlich die offenen Rechnungen.')).toBe(true);
    expect(dazuGewuenscht('Und dazu den Kalender dieser Woche.')).toBe(true);
    expect(dazuGewuenscht('Leg die Pipeline daneben')).toBe(true);
    expect(dazuGewuenscht('Öffne die Pipeline.')).toBe(false);
    expect(dazuGewuenscht('Dazugehörige Rechnung zeigen')).toBe(false);
  });
});

describe('Klarer Bildschirm · nur das Wichtigste (20.12.)', () => {
  it('höchstens zwei Ansichten im klaren Bildschirm, vier in „Alles offen“', async () => {
    const { ansichtenPlan } = await import('@/components/os/manni/buehne-staffel');
    const f = (n: number) => ({ titel: `A${n}`, href: `/os/a${n}` });
    const liste = [f(1), f(2), f(3), f(4)];
    const vorher = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = { documentElement: { dataset: { visionAnsicht: 'klar' } } };
    try { expect(ansichtenPlan(liste).fenster.map(x => x.href)).toEqual(['/os/a3', '/os/a4']); }
    finally { (globalThis as { document?: unknown }).document = vorher; }
    expect(ansichtenPlan(liste).fenster).toHaveLength(4);
  });
  it('Auftrag an Manni: nur das Wichtigste, kurz', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('app/api/kimmi/route.ts', 'utf8')).toMatch(/Öffne NUR das Wichtigste/);
    expect(readFileSync('app/api/kimmi/route.ts', 'utf8')).toMatch(/ruf ansicht_zeigen IMMER auf/);
    expect(readFileSync('lib/manni/modus.ts', 'utf8')).toMatch(/ruf ansicht_zeigen IMMER auf/);
    expect(readFileSync('app/globals.css', 'utf8')).toMatch(/\[data-vision-ansicht='klar'\] \.mission-instrumente \{ display: none/);
  });
  it('Bilanz eines beendeten Ablaufs steht im klaren Bildschirm nur 30 Minuten (20.12.)', () => {
    const q = readFileSync('components/os/manni/SchrittLeiste.tsx', 'utf8');
    expect(q).toMatch(/BILANZ_KLAR_MS = 30 \* 60_000/);
    expect(q).not.toMatch(/Date\.parse\(b\.ende\) < 12 \* 3600_000/);
  });
});
