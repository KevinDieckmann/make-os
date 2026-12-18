// ─── Aufräumen Etappe 1 (08.10.): Navigation, Kopf, Startseite ──────────────
// Kevin: „Die Software wirkt unaufgeräumt und überladen, ich weiß gar nicht mehr wo alles ist.“ Der Wächter hält fest:
// 1. Die Leiste hat je Space höchstens zwölf Punkte.
// 2. Jede Seite unter app/os ist erreichbar — über die Leiste, die Einstellungen, Manni (Reiter + Agenten) oder die Schnellsuche;
//    die Schnellsuche (⌘K) findet ausnahmslos jede Seite.
// 3. Keine Seite steht doppelt in den Einstellungen; Manni-Dinge stehen dort nicht; Telegram genau einmal.
// 4. EINE Startseite: /os heißt „Heute“; /os/heute und /os/uebersicht leiten weiter, keine Weiterleitung verdeckt eine Seite,
//    kein Code verlinkt mehr auf die alten Adressen.
// 5. Kopf schlank (kein Score, kein Index-Schalter, keine Heute/Inbox/Kalender-Knöpfe), Namen „Finanzen“ und „Brain“.
// 6. Nachbesserung 08.10. (Kevin nach der Demo): EIN Schalter oben; Heute hat keinen eigenen; die Handy-Leiste hat höchstens fünf
//    Einträge. Seit 09.10. (Kevin: „Oben der Knopf ‚Alles‘ kann raus — es gibt nur Business oder Privat“) hat der Schalter nur
//    Privat · Business, die Leiste zeigt immer genau einen Space, Heute zeigt in beiden Sichten die Zeit Privat gegen Business.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { SPACES, SPACE_WAHLEN, leisteFuer, MANNI_BEREICH, MANNI_EINTRAG } from '../lib/make-one/spaces';
import { EINSTELLUNGEN_GRUPPEN, EINSTELLUNGEN_PFADE } from '../lib/make-one/einstellungen';
import { SEITEN_SUCHE } from '../lib/make-one/seiten';
import { DEPARTMENTS } from '../lib/make-one/agents-data';

const wurzel = path.resolve(__dirname, '..');
const lies = (p: string) => readFileSync(path.join(wurzel, p), 'utf8');
function dateien(dir: string, ende: RegExp): string[] {
  return readdirSync(path.join(wurzel, dir)).flatMap(n => {
    const rel = `${dir}/${n}`;
    return statSync(path.join(wurzel, rel)).isDirectory() ? dateien(rel, ende) : ende.test(n) ? [rel] : [];
  });
}
const pfadVon = (href: string) => href.split(/[?#]/)[0];

/** Alle Seiten unter app/os als Adresse; reine Weiterleitungs-Seiten (kein JSX) zählen nicht. */
const SEITEN = dateien('app/os', /^page\.tsx$/)
  .filter(p => /(return|=>)\s*\(?\s*<[A-Z]/.test(lies(p)))
  .map(p => `/${path.dirname(p).replace(/^app\//, '')}`);
/** Detailseiten mit Kennung — erreichbar aus ihren Listen (Ziel, Meilenstein), nicht über Menüs. */
const DETAIL = ['/os/planung/meilenstein/[id]', '/os/planung/ziel/[id]'];
const passt = (seite: string, href: string) => new RegExp(`^${seite.replace(/\[[^\]]+\]/g, '[^/]+')}$`).test(pfadVon(href));

describe('Aufräumen Etappe 1 — Leiste', () => {
  it('höchstens zwölf Punkte je Space, eindeutig, Heute vorn und Manni hinten', () => {
    for (const s of SPACES) {
      const l = leisteFuer(s.id);
      expect(l.length, s.id).toBeLessThanOrEqual(12);
      expect(new Set(l.map(e => e.label)).size).toBe(l.length);
      expect(l[0].label).toBe('Heute');
      expect(l.at(-1)).toBe(MANNI_EINTRAG);
      expect(l.map(e => e.label)).toContain('Finanzen');
      expect(l.map(e => e.label)).not.toContain('Zahlen');
    }
  });
  it('nur zwei Bereiche (09.10.): die Leiste zeigt genau die Punkte des gewählten Space, ohne Gruppen „Alles“', () => {
    expect(SPACE_WAHLEN).toEqual(SPACES.map(s => s.id));
    const l = lies('components/os/Leiste.tsx');
    // Gesamtprüfung 12.10.: ein Konto „nur Business“ sieht Punkte `nurVolleMitglieder` (Unternehmen) gar nicht erst.
    expect(l).toContain('leisteFuer(w, !!nurBusiness, !!operativ)');
    expect(l).toContain('leiste(wahl).map(');
    expect(leisteFuer('business').map(e => e.label)).toContain('Unternehmen');
    expect(leisteFuer('business', true).map(e => e.label)).not.toContain('Unternehmen');
    expect(leisteFuer('business', true).map(e => e.label)).toContain('Markttraktion');
    for (const raus of ['ALLES_EINTRAEGE', 'ALLES_GRUPPEN', 'leistenBloecke', 'wahlInfo', "'alles'"]) expect(l, raus).not.toContain(raus);
  });
  // 10.10. (Entscheidung: „Planung soll nur Planung sein … den Fokus-Bereich oben rechts aufbauen“): Fokus, Kompass und Wachstum sind
  // weder ein Punkt der Leiste noch ein Reiter der Planung — sie sind die Fokus-Seite hinter dem Fokus-Knopf im Kopf.
  it('Fokus, Kompass und Wachstum: kein Punkt der Leiste, kein Reiter der Planung — die Fokus-Seite oben rechts', () => {
    for (const s of SPACES) expect(leisteFuer(s.id).map(e => e.label)).not.toEqual(expect.arrayContaining(['Fokus']));
    const planer = lies('components/os/PlanerLeiste.tsx') + lies('lib/make-one/werkzeuge.ts');
    for (const h of ["href: '/os/fokus'", "href: '/os/kompass'", "href: '/os/wachstum'", "'/os/fokus'", 'WEG.fokus(']) expect(planer).not.toContain(h);
    expect(lies('components/os/Kopf.tsx')).toContain('<Link href={WEG.fokus()}');
  });
});

describe('Aufräumen Etappe 1 — jede Seite ist erreichbar', () => {
  const leiste = SPACE_WAHLEN.flatMap(w => leisteFuer(w)).map(e => e.href).concat('/os/system', '/os/konto');
  const einstellungen = EINSTELLUNGEN_GRUPPEN.flatMap(g => g.eintraege.map(e => e.href));
  const zoe = [...MANNI_BEREICH.map(b => b.href), ...DEPARTMENTS.flatMap(d => d.agents.map(a => a.href).filter((h): h is string => !!h))];
  const suche = SEITEN_SUCHE.map(s => s.href);

  it('die Liste der Seiten ist vollständig gelesen', () => {
    expect(SEITEN).toContain('/os');
    expect(SEITEN).toContain('/os/system');
    expect(SEITEN).not.toContain('/os/heute');
    expect(SEITEN).not.toContain('/os/uebersicht');
    expect(SEITEN.length).toBeGreaterThan(40); // Etappe 3 hat Altbestand entfernt (08.10.)
  });
  it('über Leiste, Einstellungen, Manni oder Schnellsuche', () => {
    const alle = [...leiste, ...einstellungen, ...zoe, ...suche];
    const fehlt = SEITEN.filter(s => !DETAIL.includes(s) && !alle.some(h => passt(s, h)));
    expect(fehlt).toEqual([]);
  });
  it('die Schnellsuche findet jede Seite (auch die nicht mehr im Menü), Kennungen eindeutig', () => {
    const fehlt = SEITEN.filter(s => !DETAIL.includes(s) && !suche.some(h => passt(s, h)));
    expect(fehlt).toEqual([]);
    expect(new Set(SEITEN_SUCHE.map(s => s.id)).size).toBe(SEITEN_SUCHE.length);
    // Jedes Ziel der Suche ist eine Seite (keine toten Einträge).
    const tot = suche.filter(h => !SEITEN.some(s => passt(s, h)) && pfadVon(h) !== '/manni');
    expect(tot).toEqual([]);
    expect(SEITEN_SUCHE.some(s => /Zahlen/.test(s.titel))).toBe(false);
    expect(SEITEN_SUCHE.find(s => s.href === '/os/wissen')?.titel).toMatch(/^Brain/);
  });
});

describe('Aufräumen Etappe 1 — Einstellungen', () => {
  const eintraege = EINSTELLUNGEN_GRUPPEN.flatMap(g => g.eintraege);
  it('fünf Gruppen (10.10.: + Bedienung), jede Seite genau einmal', () => {
    expect(EINSTELLUNGEN_GRUPPEN.map(g => g.titel)).toEqual(['Konto & Sicherheit', 'Bedienung', 'Verbindungen', 'Daten & Datenschutz', 'Betrieb']);
    const pfade = eintraege.map(e => pfadVon(e.href));
    expect(new Set(pfade).size).toBe(pfade.length);
    for (const e of eintraege) expect(SEITEN.some(s => passt(s, e.href)), e.href).toBe(true);
  });
  it('Manni-Dinge stehen nicht hier; Telegram genau einmal; Wachstum nicht doppelt', () => {
    const manniPfade = MANNI_BEREICH.flatMap(b => b.passt);
    expect(eintraege.filter(e => manniPfade.some(z => pfadVon(e.href) === z || pfadVon(e.href).startsWith(`${z}/`)))).toEqual([]);
    expect(eintraege.filter(e => /Telegram/.test(`${e.label} ${e.was}`)).length).toBe(1);
    expect(eintraege.some(e => pfadVon(e.href) === '/os/wachstum')).toBe(false);
    // „Einstellungen“ leuchtet auf jeder hier gelisteten eigenen Seite.
    for (const e of eintraege) if (!/[?#]/.test(e.href)) expect(EINSTELLUNGEN_PFADE.some(p => pfadVon(e.href) === p || pfadVon(e.href).startsWith(`${p}/`)), e.href).toBe(true);
  });
  it('die Seite heißt „Einstellungen“ und liest die eine Liste', () => {
    const v = lies('components/os/SystemView.tsx');
    expect(v).toContain('titel="Einstellungen"');
    // Seit 15.10. über `einstellungenFuer` (dieselbe Liste, je Konto gefiltert: Head of IT nur Inhaber, nichts Privates für „nur Business“).
    expect(v).toContain('einstellungenFuer');
    expect(v).not.toContain("label: 'Zahlen'");
  });
});

describe('Aufräumen Etappe 1 — eine Startseite „Heute“', () => {
  it('alte Adressen leiten weiter, keine Weiterleitung verdeckt eine echte Seite', async () => {
    const { default: konfig } = await import('../next.config.mjs');
    const regeln = await (konfig as { redirects: () => Promise<{ source: string; destination: string }[]> }).redirects();
    const ziel = (q: string) => regeln.find(r => r.source === q)?.destination;
    expect(ziel('/os/heute')).toBe('/os');
    expect(ziel('/os/uebersicht')).toBe('/os');
    expect(existsSync(path.join(wurzel, 'app/os/heute'))).toBe(false);
    expect(existsSync(path.join(wurzel, 'app/os/uebersicht'))).toBe(false);
    const statisch = SEITEN.filter(s => !s.includes('['));
    for (const r of regeln) if (!/[:*(]/.test(r.source)) expect(statisch, r.source).not.toContain(r.source);
  });
  it('kein Code verlinkt mehr auf /os/heute oder /os/uebersicht', () => {
    const code = [...dateien('components', /\.tsx?$/), ...dateien('lib', /\.tsx?$/), ...dateien('app', /\.tsx?$/), ...dateien('hooks', /\.tsx?$/)];
    const funde = code.filter(f => /['"`]\/os\/(heute|uebersicht)\b/.test(lies(f)));
    expect(funde).toEqual([]);
  });
  it('Heute: Gruß und Datum einmal, oben der Score des Bereichs, je Sicht Steht an · Fokus · Termine · Aufgaben · Zeit; alte Flächen-Kennungen', () => {
    const v = lies('components/os/HeuteView.tsx');
    expect(v).toContain('titel="Heute"');
    expect((v.match(/gruss\}/g) ?? []).length).toBe(1);
    // Seit 09.10. nur Privat und Business; die frühere Fläche `home` („Alles“) bleibt als Kennung bekannt (gespeicherte Layouts liegen).
    expect(v).toContain("{ privat: 'uebersicht-privat', business: 'uebersicht-business' }");
    expect(v).toContain("HEUTE_FLAECHE_FRUEHER_ALLES = 'home'");
    const std = v.slice(v.indexOf('export const HEUTE_STANDARD'));
    expect(std.slice(0, std.indexOf('\n};'))).not.toContain('alle: [');
    const teile = [std.slice(std.indexOf('privat: ['), std.indexOf('business: [')), std.slice(std.indexOf('business: ['), std.indexOf('\n};'))];
    for (const t of teile) for (const art of ['anstehend', 'fokus', 'termine', 'aufgaben']) expect(t, art).toContain(`art: '${art}'`);
    // Zwei Scores (21.10.): kein Wachstums-Score mehr — oben steht der Score des Bereichs (Privat- bzw. Business-Score), vor der Fläche.
    for (const t of teile) expect(t).not.toContain("art: 'score'");
    expect(v).toContain('<BereichScores');
    // Team-Konten (13.11.) haben eine eigene Fläche OHNE Score (der Business-Score enthält Finanzen) — der Score steht vor der Fläche der Sicht.
    expect(v.indexOf('<BereichScores')).toBeLessThan(v.indexOf('<Flaeche key={sicht}'));
    expect(v.slice(v.indexOf('<Flaeche key={TEAM_FLAECHE}'), v.indexOf('<Flaeche key={TEAM_FLAECHE}') + 200)).not.toContain('BereichScores');
    // „Das Ganze“ (Kevin 09.10.): in beiden Sichten die Zeit Privat gegen Business.
    for (const t of teile) expect(t).toContain("{ id: 'zeit', art: 'zeit', breite: 2, einstellungen: { space: 'beide' } }");
    expect(lies('app/os/page.tsx')).toContain('<HeuteView />');
    // Nachbesserung 08.10.: kein zweiter Schalter auf Heute — die Sicht folgt dem Kopf.
    expect(v).not.toContain('<Segmente');
    // 11.10. (Übersichtlichkeit): rechts im Kopf steht nur noch die ruhige Business-frei-Pille — nie ein Schalter.
    expect(v).not.toMatch(/rechts=\{<(Segmente|Pillen|Reiter|Wahl)/);
    expect((v.match(/rechts=/g) ?? []).length).toBeLessThanOrEqual(1);
    if (v.includes('rechts=')) expect(v).toContain('rechts={<BusinessFreiStatus kompakt />}');
    expect(v).toContain('useSpace().wahl');
    expect(lies('components/os/flaeche/widgets.tsx')).toContain("anstehend: { art: 'anstehend'");
  });
});

describe('Aufräumen Etappe 1 — Kopf', () => {
  it('nur Space-Schalter, Suche, Glocke, Fokus — kein Score, kein Index, keine Heute/Inbox/Kalender-Knöpfe', () => {
    const k = lies('components/os/Kopf.tsx');
    for (const raus of ['/api/performance', 'WachstumsZahl', "'/os/heute'", 'SCHNELL', 'index.ziel', 'CalendarDays', 'InboxIcon']) expect(k, raus).not.toContain(raus);
    for (const rein of ['<SpaceSchalter', '<Glocke />', '<FokusZaehler', 'make-suche']) expect(k, rein).toContain(rein);
  });
  it('EIN Schalter mit Privat · Business (Reihenfolge, kein „Alles“ mehr — 09.10.), am Handy kompakt', async () => {
    expect(SPACE_WAHLEN).toEqual(['privat', 'business']);
    const k = lies('components/os/Kopf.tsx');
    expect(k).toContain('SPACE_WAHLEN.map');
    expect(k).not.toContain("'alles'");
    expect(k).not.toContain('Privat und Business zusammen');
    // Alte Adressen mit ?space=alles schreibt der Kopf einmal um (replace, kein Verlaufseintrag).
    expect(k).toContain('adresseOhneAlles(pfad, suche, ');
    expect(k).toContain('router.replace(ziel');
    expect((k.match(/<SpaceSchalter/g) ?? []).length).toBe(1);
    const css = lies('app/globals.css');
    expect(css).toMatch(/\.kopf-space button \{ min-height: 44px !important; padding: 0 8px !important; font-size: 12px/);
    // Kein anderer Bauteil der Shell baut einen zweiten Bereichs-Schalter.
    for (const f of ['components/os/HeuteView.tsx', 'components/os/Leiste.tsx']) expect(lies(f)).not.toContain('SpaceSchalter');
  });
});

describe('Aufräumen Etappe 1 — Handy-Leiste', () => {
  it('höchstens fünf Einträge, kurze Namen, Spalten kürzen statt zu überlappen, Tippziele ≥ 44 px', async () => {
    const { HANDY_LEISTE } = await import('../components/os/Leiste');
    expect(HANDY_LEISTE.length).toBeLessThanOrEqual(5);
    expect([...HANDY_LEISTE]).toEqual(['Heute', 'Inbox', 'Menü', 'Manni', 'Netzwerken']);
    for (const n of HANDY_LEISTE) expect(n.length, n).toBeLessThanOrEqual(10);
    const l = lies('components/os/Leiste.tsx');
    expect(l).toContain("flex: '1 1 0', minWidth: 0");
    expect(l).toContain("textOverflow: 'ellipsis'");
    expect(l).toContain('minHeight: 48');
    // Das Menü-Blatt trägt Schalter, Einstellungen und Melden.
    expect(l).toContain('aria-label="Bereich im Menü"');
    expect(l).toContain('<MeldenZeile');
    expect(l).toContain('EINSTELLUNGEN.href');
  });
});

// 09.10. (Kevin: „Und die Zeit wird jedes Mal im Hintergrund gemessen, und dann sehen wir das Ganze.“): man ist immer in genau einem
// Bereich — Anwesenheits-Ping und Fokus-Zähler tragen immer Privat oder Business, nie „alles“.
describe('Nur zwei Bereiche — Zeitmessung', () => {
  it('der Hook liefert immer einen konkreten Space; Ping und Fokus nehmen ihn; der Server nimmt nur privat|business', () => {
    const hook = lies('hooks/useSpace.ts');
    expect(hook).toContain('return { space: wahl, wahl, filter: wahl,');
    expect(hook).not.toContain("'alles'");
    const ping = lies('components/os/Mitarbeit.tsx');
    expect(ping).toContain('const { space } = useSpace();');
    expect(ping).toMatch(/search, space \}\)/);
    expect(lies('app/api/state/anwesenheit/route.ts')).toContain('istSpace(body.space) ? body.space : null');
    expect(lies('components/os/Kopf.tsx')).toContain('<FokusZaehler pfad={pfad} space={space} />');
  });
  it('Suche (⌘K): im Bereich des Kopfs, auf Knopf auch im anderen — gekennzeichnet; „nur Business“ ohne Knopf', () => {
    const s = lies('components/os/Schnellsuche.tsx');
    expect(s).toContain('Auch in {SPACE_LABEL[anderer]} suchen');
    expect(s).toContain('aria-pressed={auchAnders}');
    expect(s).toContain("anders: anderer");
    expect(s).toContain('nurBusiness === false &&');
    // Beim Schließen fällt die Option zurück — die nächste Suche beginnt wieder im eigenen Bereich.
    expect(s).toContain('setAuchAnders(false); }, []);');
  });
});
