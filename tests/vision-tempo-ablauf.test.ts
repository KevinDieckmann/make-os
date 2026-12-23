// ─── Wächter: Vision Control „Tempo“ (19.12.) — Ergebnis-Knöpfe an der Schritt-Leiste, „Akte folgt“, Abläufe in der „/“-Liste, Werkzeuge in Worten ──
// (1) Der Katalog der Züge (lib/ablauf/zuege.ts) erfindet nichts: jede Art hat einen Eintrag, jeder Zug nimmt eine Aktion, die die Art kennt, und ein
//     Ergebnis aus ERGEBNISSE; was nach außen geht, kaum umkehrbar ist oder Geld betrifft, ist nie ein direkter Zug.
// (2) Die Oberfläche schreibt nur über POST /api/manni/ablauf (Aktion `weiter`, mit Stand, ohne Person im Körper, ohne Modell).
// (3) „Akte folgt“: nie beim ersten Blick, nie während in einer Seite getippt wird; je Gerät abschaltbar, mit Erklärung.
// (4) Startbefehle: jeder Satz startet genau seine Art im Modus; die Business-Einstiege beginnen mit Power Hour und Follow-ups.
// (5) Jedes Werkzeug hat einen Text — nie ein Rohname im Gespräch.
import { describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ABLAUF_ARTEN } from '@/lib/ablauf/arten';
import { MIT_NAECHSTEM } from '@/lib/ablauf/arten/power-hour';
import { ERGEBNISSE, type Ergebnis } from '@/lib/make-one/crm';
import type { Ablauf, AblaufSchritt } from '@/lib/ablauf/typen';
import { ABLAUF_ZUEGE, ABSCHLUSS_SCHRITT, zuegeFuer, zugEingabe, zugMitFeld, zugPruefen, type ZugDirekt, type ZugKnopf } from '@/lib/ablauf/zuege';
import { AKTE_FOLGT_FRISCH_MS, akteDarfFolgen, akteFolgtAus, tipptIn, type FolgeLage } from '@/lib/manni/akte-folgt';
import { BEFEHL_ARTEN, befehlErkennen, befehlSaetze, befehlSatz } from '@/lib/manni/befehle';
import { MANNI_EINSTIEGE, MANNI_EINSTIEGE_PRIVAT } from '@/lib/manni/einstiege';
import { WERKZEUG_RUECKFALL, WERKZEUG_WORTE, werkzeugHatWort, werkzeugWort } from '@/lib/manni/werkzeug-worte';
import { ansichtZeigenDef, openAgentDef, werkzeugDefs } from '@/lib/manni/werkzeug-defs';
import { AUSFUEHRBAR, SYSTEM_LAEUFE } from '@/lib/manni/agenten';
import { LIVE_AGENTS } from '@/lib/make-one/agents-data';
import { erklaerungFuer } from '@/lib/erklaerungen';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {} }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/os/manni' }));

const wurzel = path.resolve(__dirname, '..');
const lies = (f: string) => readFileSync(path.join(wurzel, f), 'utf8');
const ohneKommentare = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const direkt = (k: ZugKnopf): k is ZugDirekt => k.weg === 'zug';
const s = (id: string, zustand: AblaufSchritt['zustand'], mehr: Partial<AblaufSchritt> = {}): AblaufSchritt => ({ id, titel: `Schritt ${id}`, zustand, ...mehr });
const ablauf = (art: string, schritte: AblaufSchritt[], stelle = 0, zustand: Ablauf['zustand'] = 'laeuft') => ({ art, schritte, stelle, zustand });
const worte = (art: string, schritte: AblaufSchritt[], stelle = 0, zustand: Ablauf['zustand'] = 'laeuft') => zuegeFuer(ablauf(art, schritte, stelle, zustand)).knoepfe.map(k => k.wort);

// ── (1) Der Katalog ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Züge je Art: nichts Erfundenes', () => {
  it('jede Art hat einen Eintrag, kein Eintrag ist verwaist', () => {
    expect(Object.keys(ABLAUF_ZUEGE).sort()).toEqual(ABLAUF_ARTEN.map(a => a.art).sort());
  });

  it('jeder Zug nimmt eine Aktion der Art (nie „abbrechen“), Kennungen je Art und Schritt eindeutig, jede Art kann überspringen und abschließen', () => {
    for (const art of ABLAUF_ARTEN) {
      const zuege = ABLAUF_ZUEGE[art.art];
      for (const k of zuege.filter(direkt)) {
        expect(art.aktionen, `${art.art} · ${k.id}`).toContain(k.eingabe.aktion);
        expect(k.eingabe.aktion, `${art.art} · ${k.id}`).not.toBe('abbrechen');
        // Der feste Teil trägt nie einen Bereich, eine Person oder eine Kennung — die kommen vom Server.
        for (const feld of ['space', 'bereich', 'person', 'kontakt', 'deal', 'lead', 'followup', 'rechnung', 'schritt', 'ablauf']) expect(k.eingabe, `${art.art} · ${k.id}`).not.toHaveProperty(feld);
      }
      expect(new Set(zuege.map(k => k.id)).size, art.art).toBe(zuege.length);
      expect(zuege.some(k => direkt(k) && k.eingabe.aktion === 'ueberspringen' && k.wo === 'eintrag'), `${art.art} überspringen`).toBe(true);
      expect(zuege.filter(k => k.wo === 'abschluss').map(k => direkt(k) && k.eingabe.aktion), `${art.art} abschließen`).toEqual(['abschliessen']);
      for (const k of zuege) { expect(k.wort.length, `${art.art} · ${k.id}`).toBeGreaterThan(2); expect(k.wort.length, `${art.art} · ${k.id}`).toBeLessThanOrEqual(28); }
    }
  });

  it('Ergebnisse nur aus ERGEBNISSE; „Sperre“ und alles nach außen nie als direkter Zug', () => {
    const NIE_DIREKT = ['raus', 'antworten', 'entwurf', 'starten', 'stufe'];
    for (const [art, zuege] of Object.entries(ABLAUF_ZUEGE)) {
      for (const k of zuege.filter(direkt)) {
        if ('ergebnis' in k.eingabe) expect(ERGEBNISSE, `${art} · ${k.id}`).toContain(k.eingabe.ergebnis);
        expect(k.eingabe.ergebnis, `${art} · ${k.id}`).not.toBe('sperre');
        expect(NIE_DIREKT, `${art} · ${k.id}`).not.toContain(k.eingabe.aktion);
      }
    }
    // Die Werbesperre gibt es an der Leiste nur als Satz an Manni (dort wird sie eine Karte mit Rechteklasse „löschen“).
    for (const art of ['power-hour', 'followup-runde', 'netzwerk-runde']) {
      const sperre = ABLAUF_ZUEGE[art].find(k => k.id === 'sperre');
      expect(sperre?.weg, art).toBe('manni');
    }
    expect(ABLAUF_ZUEGE['qualifizierung-runde'].find(k => k.id === 'raus')?.weg).toBe('manni');
    expect(ABLAUF_ZUEGE['mandat-start'].find(k => k.id === 'starten')?.weg).toBe('manni');
    expect(ABLAUF_ZUEGE['prozess-vorbereiten'].find(k => k.id === 'starten')?.weg).toBe('manni');
    expect(ABLAUF_ZUEGE['inbox-durchgang'].find(k => k.id === 'antworten')?.weg).toBe('manni');
  });

  it('Geld bleibt eine Karte: mahnen · bezahlt · stellen legen die Karte, ohne auf die Sitzung zu sehen', () => {
    for (const [art, zuege] of Object.entries(ABLAUF_ZUEGE)) {
      for (const k of zuege.filter(direkt)) {
        if (['mahnen', 'bezahlt', 'stellen'].includes(k.eingabe.aktion)) expect(k.wirkung, `${art} · ${k.id}`).toBe('karte');
      }
    }
    for (const f of ['lib/ablauf/arten/forderungs-lauf.ts', 'lib/ablauf/arten/rechnungs-lauf.ts']) {
      const code = ohneKommentare(lies(f));
      expect(code, f).toContain('geldKarte(');
      expect(code, f).not.toMatch(/k\.sitzung|brauchtKarte\(/);
    }
    // Die übrigen Züge mit Wirkung „Karte“: Kalender-Block und Fokus der Woche, Ziel-Fortschritt — jeweils immer über den Stapel.
    const woche = ohneKommentare(lies('lib/ablauf/arten/woche-planen.ts'));
    expect(woche).toContain('legeKalenderVorschlaege(');
    expect(woche).toContain("werkzeug: 'setze_fokus'");
    expect(woche).not.toContain('k.sitzung');
    expect(ohneKommentare(lies('lib/ablauf/arten/ziele-review.ts'))).toContain('if (!k.freigegebenVon)');
    const karten = Object.entries(ABLAUF_ZUEGE).flatMap(([art, z]) => z.filter(direkt).filter(k => k.wirkung === 'karte').map(k => `${art}:${k.id}`)).sort();
    // 23.12.: Plan-Check (legt seine Karten selbst) und Power Hour Di/Do im Ausblick des Wochenabschlusss (Kalender-Karten).
    expect(karten).toEqual(['forderungs-lauf:bezahlt', 'forderungs-lauf:mahnen', 'rechnungs-lauf:stellen', 'woche-planen:block', 'woche-planen:fokus', 'woche-planen:plancheck',
      'woche-privat:block', 'woche-privat:fokus', 'woche-privat:plancheck', 'wochenabschluss:lernsatz', 'wochenabschluss:powerhour', 'wochenabschluss:top3',
      'ziele-review-privat:fortschritt', 'ziele-review-privat:plancheck', 'ziele-review:fortschritt', 'ziele-review:plancheck']);
  });

  it('nach Gespräch · Termin · Rückruf ist der nächste Schritt mit Datum Pflicht (wie der Server)', () => {
    for (const art of ['power-hour', 'netzwerk-runde', 'followup-runde']) {
      for (const k of ABLAUF_ZUEGE[art].filter(direkt)) {
        if (!MIT_NAECHSTEM.includes(k.eingabe.ergebnis as Ergebnis)) continue;
        const pflicht = (k.felder ?? []).filter(f => f.pflicht).map(f => f.pfad);
        expect(pflicht, `${art} · ${k.id}`).toEqual(['naechster.text', 'naechster.datum']);
      }
    }
  });
});

describe('Züge am aktuellen Schritt', () => {
  const karten = [s('k1', 'laeuft', { ziel: { seite: 'kontakt', kennung: 'c-eins' } }), s('k2', 'offen'), s(ABSCHLUSS_SCHRITT, 'offen')];

  it('Power Hour: an einer Karte die Ergebnisse der Seite, am Ende nur der Abschluss', () => {
    expect(worte('power-hour', karten)).toEqual(['Nicht erreicht', 'Mailbox', 'Gespräch', 'Termin', 'Rückruf', 'Kein Bedarf', 'Überspringen', 'Sperre', 'Angebot', 'Deal anlegen', 'Diktat auswerten', 'Anruf vorbereiten']);
    const ende = [s('k1', 'fertig'), s('k2', 'uebersprungen'), s(ABSCHLUSS_SCHRITT, 'laeuft')];
    expect(zuegeFuer(ablauf('power-hour', ende, 2))).toMatchObject({ lage: 'abschluss', schritt: ABSCHLUSS_SCHRITT });
    expect(worte('power-hour', ende, 2)).toEqual(['Power Hour abschließen']);
  });

  it('Power Hour: Angebot und Deal anlegen nur über Manni (füllt das Eingabefeld vor), nie direkt (22.12.)', () => {
    for (const id of ['angebot', 'deal']) {
      const k = ABLAUF_ZUEGE['power-hour'].find(x => x.id === id);
      expect(k, id).toMatchObject({ weg: 'manni', wo: 'eintrag' });
      expect((k as { satz: string }).satz, id).toMatch(/aktuellen Kontakt/);
    }
    expect((ABLAUF_ZUEGE['power-hour'].find(x => x.id === 'angebot') as { satz: string }).satz).toBe('Mach für den aktuellen Kontakt ein Angebot über: ');
  });

  it('Follow-up-Runde, Pipeline-Review, Qualifizierung: die Züge der Art', () => {
    expect(worte('followup-runde', karten)).toEqual(['Erledigt', 'Erledigt · Gespräch', 'Verschieben', 'Überspringen', 'Nachfass-Text', 'Extern öffnen', 'Sperre']);
    expect(worte('pipeline-review', karten)).toEqual(['Nächster Schritt', 'Parken', 'Überspringen', 'Stufe ändern', 'Was hängt?']);
    expect(worte('qualifizierung-runde', karten)).toEqual(['Geprüft', 'Übernehmen', 'Parken', 'Überspringen', 'Antworten festhalten', 'Raus (kein Fit)']);
  });

  it('Züge hängen am Schritt: Top 3, Routine, Befinden', () => {
    const tag = [s('briefing', 'fertig'), s('top3', 'laeuft'), s('inbox', 'offen'), s(ABSCHLUSS_SCHRITT, 'offen')];
    expect(worte('tag-starten', tag, 1)).toEqual(['Vorschlag übernehmen', 'Steht schon', 'Überspringen']);
    expect(worte('tag-starten-privat', tag.map((x, i) => (i === 0 ? { ...x, zustand: 'laeuft' as const } : i === 1 ? { ...x, zustand: 'offen' as const } : x)), 0)).toEqual(['Angesehen', 'Überspringen']);
    const check = [s('r-abc', 'laeuft'), s('befinden', 'offen'), s('dankbar', 'offen'), s(ABSCHLUSS_SCHRITT, 'offen')];
    expect(worte('tages-check-in', check, 0)).toEqual(['Erledigt', 'Später']);
    expect(worte('tages-check-in', check.map((x, i) => ({ ...x, zustand: i === 1 ? 'laeuft' as const : 'offen' as const })), 1)).toEqual(['Eintragen', 'Später']);
    // Woche planen hat keinen eigenen Abschluss-Schritt: sind alle Schritte durch, bleibt nur „abschließen“.
    expect(zuegeFuer(ablauf('woche-planen', [s('bilanz', 'fertig'), s('top3', 'fertig')], 2)).lage).toBe('abschluss');
    expect(worte('woche-planen', [s('bilanz', 'fertig'), s('b1', 'laeuft'), s('top3', 'offen')], 1)).toEqual(['Als Termin vorschlagen', 'Überspringen']);
  });

  it('wartet der Schritt auf ein Ja, entscheidet die Karte — an der Leiste nur bestätigen und zurückstellen, wo die Karte einem anderen Werkzeug gehört', () => {
    const wartend = [s('k1', 'wartet_ja', { vorschlagId: 'v-1' }), s(ABSCHLUSS_SCHRITT, 'offen')];
    expect(zuegeFuer(ablauf('power-hour', wartend, 0, 'wartet'))).toMatchObject({ lage: 'wartet', knoepfe: [] });
    expect(worte('forderungs-lauf', wartend, 0, 'wartet')).toEqual(['Erledigt', 'Später']);
    expect(worte('freigaben-durchgang', wartend, 0, 'wartet')).toEqual(['Entschieden', 'Später']);
    // Kein Zug mit Feld und keiner „als Karte“ an einem wartenden Schritt.
    for (const [art, zuege] of Object.entries(ABLAUF_ZUEGE)) for (const k of zuege.filter(x => x.wartend)) { expect(direkt(k) && k.wirkung === 'direkt' && !zugMitFeld(k), `${art} · ${k.id}`).toBe(true); }
  });

  it('beendet, unbekannte Art, nichts geladen → keine Züge', () => {
    expect(zuegeFuer(ablauf('power-hour', karten, 3, 'fertig'))).toEqual({ lage: 'keine', schritt: null, knoepfe: [] });
    expect(zuegeFuer(ablauf('gibt-es-nicht', karten)).knoepfe).toEqual([]);
    expect(zuegeFuer(null).lage).toBe('keine');
  });
});

describe('Eingabe eines Zugs', () => {
  const gespraech = ABLAUF_ZUEGE['power-hour'].find(k => k.id === 'gespraech') as ZugDirekt;
  const nichtErreicht = ABLAUF_ZUEGE['power-hour'].find(k => k.id === 'nicht_erreicht') as ZugDirekt;
  const heute = '2026-12-19';

  it('ein Klick ohne Feld: genau die Aktion der Art', () => {
    expect(zugMitFeld(nichtErreicht)).toBe(false);
    expect(zugEingabe(nichtErreicht)).toEqual({ aktion: 'ergebnis', ergebnis: 'nicht_erreicht' });
    expect(zugPruefen(nichtErreicht, {}, heute)).toBeNull();
  });

  it('Pflichtangaben: fehlt etwas, liegt der Tag zurück oder ist der Text zu lang, wird nichts gesendet — und nie gekürzt', () => {
    expect(zugMitFeld(gespraech)).toBe(true);
    expect(zugPruefen(gespraech, {}, heute)).toContain('Nächster Schritt');
    expect(zugPruefen(gespraech, { 'naechster.text': 'Angebot schicken' }, heute)).toContain('Bis wann');
    expect(zugPruefen(gespraech, { 'naechster.text': 'Angebot schicken', 'naechster.datum': '2026-12-18' }, heute)).toContain('Vergangenheit');
    expect(zugPruefen(gespraech, { 'naechster.text': 'x'.repeat(301), 'naechster.datum': heute }, heute)).toContain('zu lang');
    const voll = { 'naechster.text': '  Angebot   schicken ', 'naechster.datum': '2026-12-22', notiz: '' };
    expect(zugPruefen(gespraech, voll, heute)).toBeNull();
    expect(zugEingabe(gespraech, voll)).toEqual({ aktion: 'ergebnis', ergebnis: 'gespraech', naechster: { text: 'Angebot schicken', datum: '2026-12-22' } });
    expect(zugEingabe(gespraech, { ...voll, notiz: 'will im Januar starten' })).toMatchObject({ notiz: 'will im Januar starten' });
  });

  it('Tag ab morgen, Zahl im Bereich', () => {
    const spaeter = ABLAUF_ZUEGE['inbox-durchgang'].find(k => k.id === 'spaeter') as ZugDirekt;
    expect(zugPruefen(spaeter, { bis: heute }, heute)).toContain('ab morgen');
    expect(zugEingabe(spaeter, { bis: '2026-12-20' })).toEqual({ aktion: 'spaeter', bis: '2026-12-20' });
    const befinden = ABLAUF_ZUEGE['tages-check-in'].find(k => k.id === 'befinden') as ZugDirekt;
    expect(zugPruefen(befinden, { stimmung: '6' }, heute)).toContain('1 bis 5');
    expect(zugPruefen(befinden, { stimmung: '4,5' }, heute)).toContain('ganze Zahl');
    expect(zugEingabe(befinden, { stimmung: '4', energie: '' })).toEqual({ aktion: 'ergebnis', stimmung: 4 });
  });
});

// ── (2) Die Oberfläche ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Schritt-Leiste: ein Klick über die Route, ohne Modell', () => {
  const zuege = ohneKommentare(lies('components/os/manni/SchrittZuege.tsx'));
  const leiste = ohneKommentare(lies('components/os/manni/SchrittLeiste.tsx'));

  it('geschrieben wird nur in SchrittZuege — POST /api/manni/ablauf, Aktion „weiter“, mit Stand und Bereich, Person nur aus der Sitzung', () => {
    expect(leiste).not.toMatch(/method:\s*'(POST|PATCH|PUT|DELETE)'/);
    expect(zuege).toContain('fetch(ablaufAdresse(modus), {');
    expect(zuege).toContain("body: JSON.stringify({ aktion: 'weiter', space: modus, id: ablauf.id, stand: ablauf.stand, schritt: zugEingabe(k, eingaben) })");
    expect(zuege.match(/method:\s*'POST'/g)).toHaveLength(1);
    expect(zuege).not.toMatch(/x-make-user|x-make-person|x-make-key|person:/);
    expect(zuege).not.toMatch(/\/api\/kimmi|askText|anthropic/i);
    // Die Route nimmt den Klick als Sitzung (wie der Knopf der Seite), prüft Bau-Kennung und Stand.
    const route = lies('app/api/manni/ablauf/route.ts');
    expect(route).toContain('const sitzung = !zugang.dienst;');
    expect(route).toContain('bauPruefen(req)');
    expect(route).toContain('{ stand, sitzung }');
  });

  it('Doppelklick-sicher, Fehler sichtbar, Konflikt zeigt den Stand des Servers', () => {
    expect(zuege).toContain('if (sperre.current) return;');
    expect(zuege).toContain('aus={laeuft}');
    expect(zuege).toContain('<Knopf');
    expect(zuege).not.toMatch(/<button\b/);
    expect(zuege).toContain('role="alert"');
    expect(zuege).toContain('if (d?.ablauf) uebernehmen(d.ablauf);');
    expect(zuege).toContain("window.dispatchEvent(new Event('make-mission-neu'))");
  });

  it('was über Manni geht, füllt nur das Eingabefeld vor — nichts wird gesendet', () => {
    const block = zuege.slice(zuege.indexOf('const anManni'), zuege.indexOf('const klick'));
    expect(block).toContain("new CustomEvent(MANNI_FRAGEN_EREIGNIS, { detail: { ziel: 'zoe', text: k.satz } })");
    expect(block).not.toMatch(/senden:\s*true|fetch\(/);
    expect(block).toContain("visionSeiteSetzen('links', false)");
  });

  it('die Leiste zeigt die Züge unter dem Ziel des Schritts; Ziele ≥ 44 px; keine Farb-Literale', () => {
    expect(leiste.indexOf('<SchrittZuege')).toBeGreaterThan(leiste.indexOf('Ziel dieses Schritts'));
    expect(leiste.indexOf('<SchrittZuege')).toBeLessThan(leiste.indexOf('vision-schritte-reihe'));
    expect(leiste).toContain('uebernehmen={uebernehmen}');
    expect(zuege.match(/<Knopf\b/g)?.length).toBeGreaterThanOrEqual(4);
    expect(zuege.match(/minHeight: 44/g)).toHaveLength(zuege.match(/<Knopf\b/g)!.length);
    for (const f of ['components/os/manni/SchrittZuege.tsx', 'components/os/manni/SchrittLeiste.tsx', 'components/os/manni/useAkteFolgt.ts']) {
      expect(ohneKommentare(lies(f)), f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    }
    // Der Hook nimmt die Antwort des Servers — er schreibt selbst nie.
    expect(ohneKommentare(lies('components/os/manni/useAblauf.ts'))).not.toMatch(/method:\s*'(POST|PATCH|PUT|DELETE)'/);
  });
});

describe('Schritt-Leiste: so sieht es aus (gerendert)', () => {
  const voll = (art: string, schritte: AblaufSchritt[], stelle = 0, zustand: Ablauf['zustand'] = 'laeuft') =>
    ({ id: 'ab-12345678', art, bereich: 'business' as const, person: 'anna', titel: 'Ablauf', zustand, schritte, stelle, daten: {}, start: '2026-12-19T09:00:00Z', geaendert: '2026-12-19T09:00:00Z', stand: 'x' });

  it('Power Hour: die Ergebnisse als Knöpfe, mit Hinweis, was eine Angabe braucht und was über Manni geht', async () => {
    const { SchrittZuege } = await import('@/components/os/manni/SchrittZuege');
    const m = renderToStaticMarkup(h(SchrittZuege, { ablauf: voll('power-hour', [s('k1', 'laeuft'), s(ABSCHLUSS_SCHRITT, 'offen')]), modus: 'business', uebernehmen: () => {} }));
    for (const wort of ['Nicht erreicht', 'Mailbox', 'Gespräch ▾', 'Termin ▾', 'Rückruf ▾', 'Kein Bedarf', 'Überspringen', 'Sperre …']) expect(m, wort).toContain(`>${wort}</button>`);
    expect(m).toContain('aria-label="Ergebnis dieses Schritts"');
    expect(m).toContain('data-lage="eintrag"');
    expect(m).not.toContain('<form');
    expect(m).not.toMatch(/power-hour|nicht_erreicht|ueberspringen/); // keine Kennung im Bild
  });

  it('Geld: „→ Karte“ steht am Knopf; wartet der Schritt, führt ein Knopf zur Karte', async () => {
    const { SchrittZuege } = await import('@/components/os/manni/SchrittZuege');
    const offen = renderToStaticMarkup(h(SchrittZuege, { ablauf: voll('forderungs-lauf', [s('p1', 'laeuft'), s(ABSCHLUSS_SCHRITT, 'offen')]), modus: 'business', uebernehmen: () => {} }));
    expect(offen).toContain('>Mahnen → Karte</button>');
    expect(offen).toContain('aria-label="Mahnen — als Karte zum Ja"');
    const wartet = renderToStaticMarkup(h(SchrittZuege, { ablauf: voll('forderungs-lauf', [s('p1', 'wartet_ja', { vorschlagId: 'v-1' }), s(ABSCHLUSS_SCHRITT, 'offen')], 0, 'wartet'), modus: 'business', uebernehmen: () => {} }));
    expect(wartet).toContain('Wartet auf dein Ja.');
    expect(wartet).toContain('>Zur Karte</button>');
    expect(wartet).not.toContain('Mahnen');
    const ende = renderToStaticMarkup(h(SchrittZuege, { ablauf: voll('power-hour', [s('k1', 'fertig'), s(ABSCHLUSS_SCHRITT, 'laeuft')], 1), modus: 'business', uebernehmen: () => {} }));
    expect(ende).toContain('>Power Hour abschließen</button>');
    expect(ende).toContain('aria-label="Ablauf abschließen"');
    expect(renderToStaticMarkup(h(SchrittZuege, { ablauf: voll('power-hour', [s('k1', 'fertig')], 1, 'fertig'), modus: 'business', uebernehmen: () => {} }))).toBe('');
  });
});

// ── (3) Akte folgt ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Akte folgt dem Schritt', () => {
  const t0 = Date.parse('2026-12-19T10:00:00Z');
  const lage = (x: Partial<FolgeLage> = {}): FolgeLage => ({
    an: true, vorher: { ablauf: 'ab-1', schritt: 'k1' }, jetzt: { ablauf: 'ab-1', schritt: 'k2', zustand: 'laeuft', mitZiel: true, start: '2026-12-19T09:00:00Z' },
    sichtbar: true, tipptInSeite: false, jetztMs: t0, ...x,
  });

  it('wechselt der Schritt, öffnet sich sein Ziel', () => {
    expect(akteDarfFolgen(lage())).toBe(true);
    expect(akteDarfFolgen(lage({ vorher: { ablauf: 'ab-1', schritt: 'k2' } }))).toBe(false); // derselbe Schritt
  });

  it('nie beim ersten Blick, nie abgeschaltet, nie im verborgenen Tab, nie während in einer Seite getippt wird', () => {
    expect(akteDarfFolgen(lage({ vorher: null }))).toBe(false);
    expect(akteDarfFolgen(lage({ an: false }))).toBe(false);
    expect(akteDarfFolgen(lage({ sichtbar: false }))).toBe(false);
    expect(akteDarfFolgen(lage({ tipptInSeite: true }))).toBe(false);
  });

  it('nur ein laufender Schritt mit Ziel — ein wartender zeigt auf seine Karte', () => {
    expect(akteDarfFolgen(lage({ jetzt: { ...lage().jetzt, zustand: 'wartet_ja' } }))).toBe(false);
    expect(akteDarfFolgen(lage({ jetzt: { ...lage().jetzt, mitZiel: false } }))).toBe(false);
    expect(akteDarfFolgen(lage({ jetzt: { ...lage().jetzt, schritt: '' } }))).toBe(false);
  });

  it('ein anderer Ablauf rückt nur nach vorn, wenn er gerade gestartet wurde', () => {
    const neu = (start: string) => lage({ vorher: { ablauf: '', schritt: '' }, jetzt: { ablauf: 'ab-2', schritt: 'k1', zustand: 'laeuft', mitZiel: true, start } });
    expect(akteDarfFolgen(neu(new Date(t0 - 20_000).toISOString()))).toBe(true);
    expect(akteDarfFolgen(neu(new Date(t0 - AKTE_FOLGT_FRISCH_MS - 1).toISOString()))).toBe(false);
    expect(akteDarfFolgen(neu('kein-datum'))).toBe(false);
  });

  it('„tippt in einer Seite“: Felder der Mitte und eingebettete Fenster — nicht das Gespräch, nicht die Leiste', () => {
    expect(tipptIn({ tag: 'TEXTAREA', editierbar: false, inSeite: true })).toBe(true);
    expect(tipptIn({ tag: 'iframe', editierbar: false, inSeite: true })).toBe(true);
    expect(tipptIn({ tag: 'DIV', editierbar: true, inSeite: true })).toBe(true);
    expect(tipptIn({ tag: 'TEXTAREA', editierbar: false, inSeite: false })).toBe(false);
    expect(tipptIn({ tag: 'BUTTON', editierbar: false, inSeite: true })).toBe(false);
    expect(tipptIn(null)).toBe(false);
  });

  it('Schalter je Gerät, Vorgabe an, mit Erklärung für beide Seiten', () => {
    expect(akteFolgtAus(null)).toBe(true);
    expect(akteFolgtAus('aus')).toBe(false);
    const leiste = lies('components/os/manni/SchrittLeiste.tsx');
    expect(leiste).toContain('<Schalter an={folgt.an} onChange={folgt.setzen} erklaerung="manni.akteFolgt">Akte folgt</Schalter>');
    expect(leiste).toContain('akteDarfFolgen({');
    expect(leiste).toContain('tipptInSeite: tipptInSeite()');
    const hook = ohneKommentare(lies('components/os/manni/useAkteFolgt.ts'));
    expect(hook).toContain('localStorage');
    expect(hook).not.toMatch(/fetch\(/);
    expect(hook).toContain("!!el.closest('main') && !el.closest('.vision-schritte')");
    const e = erklaerungFuer('manni.akteFolgt');
    for (const teil of [e?.was, e?.beispiel, e?.an, e?.aus]) expect(teil).toBeTruthy();
  });
});

// ── (4) Abläufe sichtbar ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Startbefehle in der „/“-Liste und als Einstieg', () => {
  it('jeder Satz startet im eigenen Modus genau seine Art — ohne Modell erkannt', () => {
    for (const modus of ['business', 'privat'] as const) {
      expect(befehlSaetze(modus).map(a => a.art)).toEqual(BEFEHL_ARTEN[modus].map(a => a.art));
      for (const a of befehlSaetze(modus)) {
        expect(befehlErkennen(a.satz, modus), `${modus} · ${a.satz}`).toMatchObject({ art: a.art });
        expect(a.satz, a.satz).not.toMatch(/[?_]/);
      }
    }
    expect(befehlSaetze(null)).toEqual([]);
    expect(befehlSatz('power-hour', 'privat')).toBeNull();
  });

  it('das Dock zeigt sie je Modus in der Befehlsliste (ohne Doppel zu den Einstiegen)', () => {
    const dock = lies('components/os/manni/ManniDock.tsx');
    expect(dock).toContain('ablaeufe: befehlSaetze(modus).filter(a => !einstiegeFuer(modus).some(e => e.frage === a.satz))');
    // 19.12. (Assists): dahinter die Vorlagen der Abläufe mit Gegenstand (`b.vorlagen`, lib/manni/befehle-gegenstand.ts).
    expect(dock).toContain('if (!q) return [...b.einstieg, ...b.ablaeufe, ...b.vorlagen, ...b.nachsehen, ...b.seiten.slice(0, 4)];');
    expect(dock).toContain('[...b.einstieg, ...b.ablaeufe, ...b.vorlagen, ...b.nachsehen, ...b.seiten].filter(x => suchPasst([x.text], q))');
  });

  it('die Business-Einstiege beginnen mit „Power Hour starten“ und „Follow-ups durchgehen“; Privat bleibt, wie es war', () => {
    expect(MANNI_EINSTIEGE.slice(0, 2).map(e => e.etikett)).toEqual(['Power Hour starten', 'Follow-ups durchgehen']);
    expect(befehlErkennen(MANNI_EINSTIEGE[0].frage, 'business')).toEqual({ art: 'power-hour' });
    expect(befehlErkennen(MANNI_EINSTIEGE[1].frage, 'business')).toEqual({ art: 'followup-runde' });
    expect(MANNI_EINSTIEGE.length).toBe(6);
    expect(MANNI_EINSTIEGE_PRIVAT.length).toBe(4);
  });
});

// ── (5) Werkzeuge in Worten ───────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Werkzeuge in Worten: nie ein Rohname', () => {
  const defs = werkzeugDefs({ heads: [{ id: 'h-test', kurz: 'Test', name: 'Head Test' }], agenten: LIVE_AGENTS.map(a => a.id) });
  const namen = Array.from(new Set([...defs.keys(), ansichtZeigenDef().name, ...(openAgentDef() ? [openAgentDef()!.name] : []), 'open_agent']));

  it('jedes Werkzeug der einen Quelle hat einen Text', () => {
    expect(namen.length).toBeGreaterThan(100);
    expect(namen.filter(n => !Object.prototype.hasOwnProperty.call(WERKZEUG_WORTE, n))).toEqual([]);
  });

  it('kein Text ist verwaist (ein entferntes Werkzeug nimmt seinen Text mit)', () => {
    expect(Object.keys(WERKZEUG_WORTE).filter(n => !namen.includes(n))).toEqual([]);
  });

  it('Texte sind kurz, in Worten, ohne Rohnamen und ohne Persönliches', () => {
    for (const [name, text] of Object.entries(WERKZEUG_WORTE)) {
      expect(text.length, name).toBeGreaterThanOrEqual(8);
      expect(text.length, name).toBeLessThanOrEqual(60);
      expect(text, name).not.toMatch(/_|[.!?]$/);
      expect(text, name).toMatch(/^[a-zäöü]/);
      expect(text.toLowerCase(), name).not.toBe(name.replace(/[_-]+/g, ' '));
    }
  });

  it('Fach-Agenten heißen beim Namen, Unbekanntes „arbeitet“ — nie die Kennung', () => {
    // Was `run_agent` im Gespräch melden kann: die ausführbaren Fach-Agenten ohne die Systemläufe des Takts (wie `agentenAngebot` in /api/kimmi).
    const angebot = (AUSFUEHRBAR as readonly string[]).filter(a => !(SYSTEM_LAEUFE as readonly string[]).includes(a));
    expect(angebot.length).toBeGreaterThan(10);
    expect(angebot.filter(id => !werkzeugHatWort(id))).toEqual([]);
    for (const a of LIVE_AGENTS) expect(werkzeugWort(a.id), a.id).toBe(`lässt „${a.name}“ arbeiten`);
    for (const fremd of ['gibt_es_nicht', 'mcp__server__tool', '', '__proto__', 'constructor']) expect(werkzeugWort(fremd), fremd).toBe(WERKZEUG_RUECKFALL);
    expect(werkzeugWort(null)).toBe(WERKZEUG_RUECKFALL);
    expect(werkzeugWort('finanzen_lage')).toBe('liest die Finanzen');
  });

  it('das Gespräch nimmt nur diese Stelle', () => {
    const gespraech = ohneKommentare(lies('components/os/manni/DockGespraech.tsx'));
    expect(gespraech).toContain('export const werkzeugText = (name: string): string => werkzeugWort(name);');
    expect(gespraech).not.toContain("name.replace(/[_-]+/g, ' ')");
    expect(gespraech).not.toContain('WERKZEUG_TEXT');
    // Die reine Stelle hängt an keinem Server-Modul.
    const quelle = lies('lib/manni/werkzeug-worte.ts');
    expect(quelle.match(/^import .*$/gm)).toEqual(["import { LIVE_AGENTS } from '@/lib/make-one/agents-data';"]);
    expect(lies('lib/make-one/agents-data.ts')).not.toMatch(/^import /m);
  });
});
