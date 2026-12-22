// ─── Vision Control › Tempo der Freigaben und Auswege (19.12., Bewertung der Oberfläche) ─────────────────────────────────────────────────────────────
// Hält fest:
//   1. Durcharbeiten: J/N entscheiden die fokussierte Karte — NIE eine mit Klick-Pflicht (Geld, nach außen, Löschen, nach fremdem Text). Die Taste geht
//      als `per: 'wort'` an den Server, der dieselbe Regel selbst prüft. Nach einer Entscheidung geht der Fokus zur nächsten offenen Karte (auf die
//      Karte, nie auf ihren Ja-Knopf). „Durchgehen“ startet den vorhandenen Freigaben-Durchgang des Bereichs.
//   2. Bereich an der Karte: Business · Privat über die Aktion `bereich` (mit Stand); Privat nur, wenn das Konto nicht „nur Business“ ist.
//   3. Morgen-Briefing: im Business steht „Dein Tag“ VOR der Welt; Kopfzeile und Erklärung sagen dasselbe.
//   4. Fehler mit Ausweg: Grund + „Nochmal senden“ (derselbe Satz, dieselbe Anfrage-Kennung); offline nur Chips, die ohne Modell auflösbar sind.
//   5. Eingabefeld wächst bis acht Zeilen; Symbol-Knöpfe aus dem Baustein, keine Emojis.
//   6. „Daneben“ an einer Antwort über `fensterDazu`; Raster-Knöpfe 44 px.
//   7. Handy: „Mit … sprechen“ unter der einen Zahl und vor dem Briefing, „N warten“ in der Übersicht.
//   8. Erster Start: Leerzustand mit drei Wegen — Adressen nur über `WEG`, je Modus, nichts Persönliches.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FreigabeKarte } from '@/components/os/manni/FreigabeKarte';

import { karteAus, klickPflicht, naechsteOffene, tasteFuerKarte, TASTE_PER, type Karte, type KartenWirkung } from '@/components/os/manni/karte';
import { freigabeWegPruefen } from '@/lib/manni/freigabe-schutz';
import { befehlErkennen } from '@/lib/manni/befehle';
import { oeffnenBefehl } from '@/lib/manni/oeffnen';
import { BRIEFING_KOPF, briefingFolge } from '@/lib/welt-briefing/kapitel';
import { fehlschlagGrund, manniOfflineSatz, OHNE_KI_CHIPS, ohneKiChips } from '@/lib/manni/offline';
import { FELD_ZEILEN_MAX, FELD_ZEILEN_MIN, feldHoehe } from '@/lib/manni/huelle';
import { ERSTE_WEGE, ersteWegeFuer } from '@/lib/manni/einstiege';
import { EINSTELLUNGEN_BUSINESS } from '@/lib/erklaerungen/einstellungen-business';
import { WEG } from '@/lib/wege';

const wurzel = path.resolve(__dirname, '..');
const lies = (f: string) => readFileSync(path.join(wurzel, f), 'utf8');
const ohneKommentare = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const karte = (mehr: Partial<Karte> = {}): Karte => ({ ...karteAus({ id: 'v-1', titel: 'Notiz anlegen', status: 'offen', bereich: 'business', stand: 's1', rechte: 'intern' }), ...mehr });
const J = { key: 'j' }; const N = { key: 'n' };

describe('1 · J/N: nie auf Karten mit Klick-Pflicht', () => {
  it('interne Karte: J = freigeben, N = ablehnen (auch groß geschrieben)', () => {
    expect(tasteFuerKarte(J, karte())).toBe('freigeben');
    expect(tasteFuerKarte(N, karte())).toBe('ablehnen');
    expect(tasteFuerKarte({ key: 'J' }, karte())).toBe('freigeben');
    expect(tasteFuerKarte({ key: 'x' }, karte())).toBeNull();
    expect(tasteFuerKarte({ key: 'Enter' }, karte())).toBeNull();
  });
  it('Geld · nach außen · Löschen: weder J noch N', () => {
    for (const wirkung of ['geld', 'aussen', 'loeschen'] as KartenWirkung[]) {
      const k = karte({ wirkung });
      expect(klickPflicht(k), wirkung).toBe(true);
      expect(tasteFuerKarte(J, k), wirkung).toBeNull();
      expect(tasteFuerKarte(N, k), wirkung).toBeNull();
    }
  });
  it('nach fremdem Text entstanden („fremd gelesen“): weder J noch N — auch bei interner Wirkung', () => {
    const k = karteAus({ id: 'v-2', titel: 'Regel merken', status: 'offen', bereich: 'business', rechte: 'intern', fremdGelesen: true });
    expect(k.nurKlick).toBe(true);
    expect(tasteFuerKarte(J, k)).toBeNull();
    expect(tasteFuerKarte(N, k)).toBeNull();
    const aussen = karteAus({ id: 'v-3', titel: 'Mail', status: 'offen', bereich: 'business', eingabe: { fremd: true, wirkung: 'aussen' } });
    expect(tasteFuerKarte(J, aussen)).toBeNull();
  });
  it('nie mit gehaltener Taste, nie mit ⌘/Strg/Alt, nie ohne Bereich, nie auf einer entschiedenen Karte', () => {
    expect(tasteFuerKarte({ key: 'j', repeat: true }, karte())).toBeNull();
    expect(tasteFuerKarte({ key: 'j', metaKey: true }, karte())).toBeNull();
    expect(tasteFuerKarte({ key: 'j', ctrlKey: true }, karte())).toBeNull();
    expect(tasteFuerKarte({ key: 'n', altKey: true }, karte())).toBeNull();
    expect(tasteFuerKarte(J, karte({ ohneBereich: true }))).toBeNull();
    expect(tasteFuerKarte(N, karte({ ohneBereich: true }))).toBeNull();
    for (const zustand of ['arbeit', 'frei', 'nein', 'fehlgeschlagen'] as const) expect(tasteFuerKarte(J, karte({ zustand })), zustand).toBeNull();
  });
  it('die Taste geht als Wort an den Server — er lehnt Geld, Außenwirkung, Löschen und „fremd gelesen“ selbst ab (auch wenn die Karte ihre Wirkung nicht kennt)', () => {
    expect(TASTE_PER).toBe('wort');
    const weg = { dienst: false, per: TASTE_PER, stand: 's1' } as const;
    for (const rechte of ['geld', 'aussen', 'loeschen']) expect(freigabeWegPruefen({ werkzeug: 'x', rechte }, weg), rechte).toMatchObject({ status: 409, code: 'nur-klick' });
    expect(freigabeWegPruefen({ werkzeug: 'x', rechte: 'intern', fremdGelesen: true }, weg)).toMatchObject({ code: 'nur-klick' });
    expect(freigabeWegPruefen({ werkzeug: 'x', rechte: 'intern' }, weg)).toBeNull();
  });
  it('die Karte nutzt genau diese Regel: J/N nur über `tasteFuerKarte` mit `TASTE_PER`; ⌘↵ bleibt der Klick', () => {
    const k = ohneKommentare(lies('components/os/manni/FreigabeKarte.tsx'));
    expect(k).toContain('const wahl = tasteFuerKarte(e, k);');
    expect(k).toContain('onEntscheiden(k, wahl, TASTE_PER)');
    expect(k).not.toMatch(/key(\.toLowerCase\(\))? === '[jnJN]'/);
    expect(k).toMatch(/e\.key === 'Enter' && \(e\.metaKey \|\| e\.ctrlKey\)[^\n]*onEntscheiden\(k, 'freigeben', 'klick'\)/);
    // Kein Feld und keine verschobene Karte nimmt die Taste an.
    expect(k).toMatch(/if \(aus \|\| woanders \|\| ziel\.tagName === 'INPUT'/);
  });
  it('weiter zur nächsten offenen Karte — auf die Karte selbst, nie auf ihren Ja-Knopf', () => {
    const l = [{ id: 'a', zustand: 'frei' }, { id: 'b', zustand: 'arbeit' }, { id: 'c', zustand: 'offen' }, { id: 'd', zustand: 'offen' }] as const;
    expect(naechsteOffene(l, 'b')).toBe('c');
    expect(naechsteOffene(l, 'd')).toBe('c');
    expect(naechsteOffene([{ id: 'a', zustand: 'offen' }], 'a')).toBeNull();
    expect(naechsteOffene([{ id: 'a', zustand: 'frei' }, { id: 'b', zustand: 'nein' }], 'a')).toBeNull();
    const liste = ohneKommentare(lies('components/os/manni/Freigaben.tsx'));
    expect(liste).toMatch(/naechsteOffene\(kartenRef\.current \?\? \[\], k\.id\); if \(weiter\) karteFokussieren\(weiter, 'karte', el\)/);
    expect(liste).toContain("if (e.perKlick) karteFokussieren(k.id, 'ja', el);");
    const karteQuelle = lies('components/os/manni/FreigabeKarte.tsx');
    expect(karteQuelle).toMatch(/ziel === 'karte' \? `\[data-karte="\$\{CSS\.escape\(id\)\}"\]`/);
    expect(ohneKommentare(lies('components/os/manni/ManniDock.tsx'))).toContain("if (weiter) karteFokussieren(weiter, 'karte', logRef.current);");
  });
  it('„Durchgehen“ startet den vorhandenen Freigaben-Durchgang des Bereichs — über die Ablauf-Route, ohne Modell', () => {
    expect(befehlErkennen('Freigaben durchgehen', 'business')).toEqual({ art: 'freigaben-durchgang' });
    expect(befehlErkennen('Freigaben durchgehen', 'privat')).toEqual({ art: 'freigaben-durchgang-privat' });
    const liste = ohneKommentare(lies('components/os/manni/Freigaben.tsx'));
    expect(liste).toContain("befehlErkennen('Freigaben durchgehen', space)?.art");
    expect(liste).toContain('await ablaufPerKnopf(space, art)');
    expect(liste).toMatch(/Durchgehen'\}<\/button>[\s\S]{0,200}>Alle<\/Link>/);
    const e = ohneKommentare(lies('components/os/manni/entscheiden.ts'));
    expect(e).toMatch(/fetch\('\/api\/manni\/ablauf', \{ method: 'POST'[^\n]*aktion: 'starten', space, art/);
    expect(e).not.toMatch(/api\/kimmi|askText|askJson/);
  });
});

describe('2 · Bereich an der Karte wählen', () => {
  const k = ohneKommentare(lies('components/os/manni/FreigabeKarte.tsx'));
  it('zwei Knöpfe statt eines Links auf eine andere Seite; Privat nur für Konten mit Privat-Sicht', () => {
    expect(k).not.toMatch(/>Bereich wählen<\/Link>/);
    expect(k).toContain("(['business', 'privat'] as const).filter(b => b === 'business' || nurBusiness === false)");
    expect(k).toContain('const nurBusiness = useNurBusiness();');
    expect(k).toContain('await karteBereichWaehlen(roh, b)');
  });
  it('über die vorhandene Aktion `bereich` der Stapel-Route, mit dem gezeigten Stand; danach gilt der neue Stand', () => {
    const e = ohneKommentare(lies('components/os/manni/entscheiden.ts'));
    expect(e).toMatch(/fetch\('\/api\/manni\/stapel', \{ method: 'POST'[^\n]*aktion: 'bereich', id: k\.id, bereich, \.\.\.\(k\.stand \? \{ stand: k\.stand \} : \{\}\)/);
    expect(k).toContain("...(bereich.stand ? { stand: bereich.stand } : {})");
    // Die Rechte prüft der Server an EINER Stelle — auch für ein Konto „nur Business“.
    expect(lies('lib/manni/stapel.ts')).toMatch(/if \(bereich === 'privat'\) \{[\s\S]{0,300}privatAusgeblendetFuer\(o\.von\)/);
  });
  it('gezeichnet: ohne Bereich stehen Bereichs-Knöpfe statt „Ja“; Privat erst, wenn feststeht, dass das Konto Privat sehen darf', () => {
    const zeichne = (k: Karte) => renderToStaticMarkup(h(FreigabeKarte, { karte: k, space: 'business', onEntscheiden: () => undefined }));
    const unklar = zeichne(karte({ ohneBereich: true }));
    expect(unklar).toContain('data-karte-bereich="business"');
    // Beim ersten Bild ist die Rolle des Kontos noch unbekannt → Privat wird nicht angeboten (fail-closed).
    expect(unklar).not.toContain('data-karte-bereich="privat"');
    expect(unklar).not.toContain('data-karte-ja');
    expect(unklar).not.toContain('href="/os/stapel');
    const intern = zeichne(karte());
    expect(intern).toContain('data-karte-ja="v-1"');
    expect(intern).toContain('title="Freigeben (J oder ⌘↵)"');
    expect(intern).not.toContain('data-karte-bereich');
    const geld = zeichne(karte({ wirkung: 'geld' }));
    expect(geld).toContain('title="Freigeben (⌘↵) — nur per Klick"');
    expect(geld).not.toContain('aria-keyshortcuts="N"');
  });
  it('ohne Bereich gibt es kein Ja — weder per Knopf noch per Taste', () => {
    expect(k).toMatch(/&& offen && !aus && !k\.ohneBereich\) \{ e\.preventDefault\(\); onEntscheiden\(k, 'freigeben', 'klick'\)/);
    expect(tasteFuerKarte(J, karte({ ohneBereich: true }))).toBeNull();
  });
});

describe('3 · Morgen-Briefing: im Business „Dein Tag“ vor der Welt', () => {
  it('Reihenfolge (rein): Business beginnt mit „Dein Tag“, Privat hat keinen; ohne Meldungen der ehrliche Leerzustand', () => {
    expect(briefingFolge('business', { tag: 'tag', welt: ['boerse', 'welt'], leer: 'leer', stadt: 'stadt' })).toEqual(['tag', 'boerse', 'welt', 'stadt']);
    expect(briefingFolge('business', { tag: 'tag', welt: [], leer: 'leer' })).toEqual(['tag', 'leer']);
    expect(briefingFolge('privat', { tag: 'tag', welt: ['boerse'], leer: 'leer', stadt: null })).toEqual(['boerse']);
    expect(briefingFolge('privat', { tag: 'tag', welt: [], leer: 'leer' })).toEqual(['leer']);
  });
  it('die Oberfläche nimmt genau diese Reihenfolge und blättert von „Dein Tag“ nie von selbst weiter', () => {
    const b = ohneKommentare(lies('components/os/manni/MorgenBriefing.tsx'));
    expect(b).toContain("briefingFolge<Schritt>(modus, { tag: { art: 'tag' }, welt, leer: { art: 'leer' }, stadt: stadtSchritt })");
    expect(b).not.toMatch(/\.\.\.\(modus === 'business' \? \[\{ art: 'tag'/);
    expect(b).toContain("const aufDeinTag = jetzt?.art === 'tag';");
    expect(b).toMatch(/stelle >= schritte\.length - 1 \|\| aufDeinTag\) return;/);
    expect(b).toContain('{BRIEFING_KOPF[modus]}');
    expect(b).not.toContain('Erst die Welt, dann der Tag');
  });
  it('Kopfzeile und Erklärung sagen dasselbe', () => {
    expect(BRIEFING_KOPF.business).toBe('Erst dein Tag, dann die Welt');
    expect(BRIEFING_KOPF.privat).not.toMatch(/Tag/);
    const e = EINSTELLUNGEN_BUSINESS['manni.weltBriefing'];
    expect(e.was.indexOf('„Dein Tag“')).toBeGreaterThan(-1);
    expect(e.was.indexOf('„Dein Tag“')).toBeLessThan(e.was.indexOf('in der Welt'));
    expect(e.was).not.toMatch(/folgt danach „Dein Tag“/);
    for (const t of [e.was, e.beispiel, e.daten ?? '']) expect(t.length).toBeLessThanOrEqual(560);
  });
});

describe('4 · Fehler mit Ausweg', () => {
  it('der Grund in einem Satz: der Satz des Servers gewinnt, sonst nach Art des Fehlschlags', () => {
    expect(fehlschlagGrund({ netz: true })).toMatch(/nicht erreichbar/);
    expect(fehlschlagGrund({ unterbrochen: true })).toMatch(/abgerissen/);
    expect(fehlschlagGrund({ status: 429 })).toMatch(/zu viele Anfragen/);
    expect(fehlschlagGrund({ status: 401 })).toMatch(/Anmeldung/);
    expect(fehlschlagGrund({ status: 500 })).toMatch(/Fehler/);
    expect(fehlschlagGrund({})).toBe('Die Antwort kam nicht an.');
    const satz = manniOfflineSatz('guthaben');
    expect(fehlschlagGrund({ status: 200, satz })).toBe(satz);
    expect(fehlschlagGrund({ satz: 'x'.repeat(2000) }).length).toBeLessThanOrEqual(420);
  });
  it('das Dock: Hinweis mit „Nochmal senden“ statt „Ich bin gerade nicht erreichbar.“ — derselbe Satz, dieselbe Anfrage-Kennung, nichts geht verloren', () => {
    const d = ohneKommentare(lies('components/os/manni/ManniDock.tsx'));
    expect(d).not.toContain('Ich bin gerade nicht erreichbar.');
    expect(d).toMatch(/<Hinweis art="achtung" rolle="alert" titel="Die Antwort kam nicht an" aktion=\{<Knopf leise onClick=\{nochmalSenden\}>Nochmal senden<\/Knopf>\}>/);
    expect(d).toContain('const anfrageId = wieder?.anfrageId ?? zufallsUuid();');
    expect(d).toContain("const wieder = fehlschlagRef.current?.frage === q ? fehlschlagRef.current : null;");
    // Satz und Anhänge kommen zurück ins Feld.
    expect(d).toMatch(/const scheitern = \(f: Fehlschlag\) => \{[\s\S]{0,260}setEingabe\(x => x \|\| q\); setFehler\(true\); anhangRef\.current\.zurueck\(mit\);/);
    // Abgerissen, abgelehnt, Modell nicht erreichbar: alle drei führen in denselben Ausweg.
    expect(d).toContain('if (r.unterbrochen || d.ok === false || r.status >= 400) {');
    expect(d).toContain('if (r.netz) { scheitern({ netz: true }); return; }');
  });
  it('offline: nur Chips, die ohne Modell auflösbar sind — Startbefehle und „öffne …“, je Modus', () => {
    for (const modus of ['business', 'privat'] as const) {
      const chips = ohneKiChips(modus);
      expect(chips.length).toBeGreaterThanOrEqual(3);
      expect(chips.some(c => c.art === 'ablauf') && chips.some(c => c.art === 'oeffnen'), modus).toBe(true);
      for (const c of chips) {
        if (c.art === 'ablauf') {
          const art = befehlErkennen(c.satz, modus)?.art;
          expect(art, `${modus}: ${c.satz}`).toBeTruthy();
          // Eine Art des Privat-Modus trägt ihre Kennung — nie startet ein Chip die Art des anderen Bereichs.
          if (modus === 'privat') expect(befehlErkennen(c.satz, 'business')?.art).not.toBe(art);
        } else {
          const ziel = oeffnenBefehl(c.satz, modus);
          expect(ziel, `${modus}: ${c.satz}`).toHaveLength(1);
          expect(ziel![0].href).toMatch(/^\/os/);
        }
      }
    }
    expect(Object.keys(OHNE_KI_CHIPS).sort()).toEqual(['business', 'privat']);
    const d = ohneKommentare(lies('components/os/manni/ManniDock.tsx'));
    expect(d).toContain('const r = await ablaufPerKnopf(space, art);');
    expect(d).toContain('{ohneKiChips(space).map(c => (');
    // Offline stehen die Chips ohne KI an der Stelle der Einstiege (die ein Modell bräuchten).
    expect(d).toMatch(/\{offline\s*\? <div[^\n]*<Hinweis art="achtung"[^\n]*\{ohneKiTeil\}<\/Hinweis>/);
  });
});

describe('5 · Eingabefeld und Symbol-Knöpfe', () => {
  it('das Feld wächst mit dem Text: mindestens zwei, höchstens acht Zeilen — danach rollt es', () => {
    expect(FELD_ZEILEN_MIN).toBe(2);
    expect(FELD_ZEILEN_MAX).toBe(8);
    const m = { zeile: 22, polster: 20, rahmen: 2 };
    expect(feldHoehe({ ...m, inhalt: 22 + 20 })).toEqual({ hoehe: 2 * 22 + 22, rollt: false });
    expect(feldHoehe({ ...m, inhalt: 5 * 22 + 20 })).toEqual({ hoehe: 5 * 22 + 22, rollt: false });
    expect(feldHoehe({ ...m, inhalt: 8 * 22 + 20 })).toEqual({ hoehe: 8 * 22 + 22, rollt: false });
    expect(feldHoehe({ ...m, inhalt: 30 * 22 + 20 })).toEqual({ hoehe: 8 * 22 + 22, rollt: true });
    expect(feldHoehe({ zeile: 0, polster: 0, rahmen: 0, inhalt: 10 }).hoehe).toBeGreaterThan(0);
    const d = ohneKommentare(lies('components/os/manni/ManniDock.tsx'));
    expect(d).toMatch(/const h = feldHoehe\(\{ inhalt: el\.scrollHeight,/);
    expect(d).toContain('rows={FELD_ZEILEN_MIN}');
    expect(d).toMatch(/if \(el\.offsetParent === null\) return;/);
  });
  it('Symbol-Knöpfe aus dem Baustein, keine Emojis; die Hauptfarbe trägt in der Eingabezeile nur „Senden“', () => {
    for (const f of ['components/os/manni/ManniDock.tsx', 'components/os/manni/DockAnhang.tsx']) {
      expect(lies(f), f).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u); // Bild-Emojis (Mikrofon, Ohr, Lautsprecher, Büroklammer, Kamera) — Schriftzeichen wie ☰ ✕ bleiben
      expect(lies(f), f).toContain('<SymbolKnopf');
    }
    const d = ohneKommentare(lies('components/os/manni/ManniDock.tsx'));
    const zeile = d.slice(d.indexOf('<SymbolKnopf onClick={mikro}'), d.indexOf('{ohr.fehler &&'));
    expect(zeile.match(/background: AKZENT_MODUS/g)).toHaveLength(1);
    expect(zeile).toMatch(/<button type="submit"[^\n]*background: AKZENT_MODUS[^\n]*>Senden<\/button>/);
    expect(zeile).not.toMatch(/color: [^,}]*AKZENT_MODUS : FARBE/);
  });
});

describe('6 · „Daneben“ und Raster', () => {
  it('neben „↗ Ansicht“ ein zweiter Knopf, der über `fensterDazu` daneben öffnet — beide 44 px', () => {
    const g = ohneKommentare(lies('components/os/manni/DockGespraech.tsx'));
    expect(g).toContain('aktionen.daneben(z.ansicht!)');
    expect(g).toMatch(/aktionen\.oeffnen\(z\.ansicht!\.href\)\}[^\n]*minHeight: 44/);
    expect(g).toMatch(/aktionen\.daneben\(z\.ansicht!\)\}[\s\S]{0,400}minHeight: 44[^\n]*Daneben<\/button>/);
    const d = ohneKommentare(lies('components/os/manni/ManniDock.tsx'));
    expect(d).toMatch(/daneben: f => \{[\s\S]{0,400}fensterDazu\(f, \{ titel:/);
  });
  it('die Knöpfe eines Fensters im Raster sind 44 px', () => {
    const r = ohneKommentare(lies('components/os/manni/MissionRaster.tsx'));
    expect(r).toMatch(/const knopf = \{ minHeight: 44, minWidth: 44,/);
    expect(r).not.toMatch(/minHeight: 3\d|width: 32/);
  });
});

describe('7 · Handy-Einstieg', () => {
  const s = ohneKommentare(lies('components/os/manni/MissionStart.tsx'));
  it('„Mit … sprechen“ steht direkt unter der einen Zahl und VOR dem Briefing', () => {
    const zahl = s.indexOf('<EineZahl modus={modus} />');
    const einstieg = s.indexOf('<HandyEinstieg modus={modus} />');
    const briefing = s.indexOf('<MorgenBriefing modus={modus} beiLauf={setBriefing} />');
    expect(zahl).toBeGreaterThan(-1);
    expect(einstieg).toBeGreaterThan(zahl);
    expect(briefing).toBeGreaterThan(einstieg);
    expect(s).toMatch(/function HandyEinstieg[\s\S]{0,500}className="mission-handy"[\s\S]{0,200}router\.push\(WEG\.manniChat\(modus\)\)/);
  });
  it('„N warten“ schon in der Übersicht — aus dem Stapel der Sicht, mit Weg zu den Freigaben des Bereichs', () => {
    expect(s).toContain('fetch(`/api/manni/stapel?space=${modus}`');
    expect(s).toMatch(/<Link href=\{WEG\.freigaben\(undefined, modus\)\}[\s\S]{0,500}minHeight: 44[\s\S]{0,300}warten'\} ›/);
    // Ganz ausgesprochen für den Vorleser (22.12.: am Handy steht sichtbar nur „N warten ›“ neben dem Knopf).
    expect(s).toMatch(/aria-label=\{`\$\{wartet\} \$\{wartet === 1 \? 'Freigabe wartet' : 'Freigaben warten'\} auf dein Ja — öffnen`\}/);
    // Kein eigener schneller Takt: gelesen wird über den gemeinsamen Lader (60 s, nur sichtbar).
    expect(s).toContain('useSichtbarLaden(laden, 60_000);');
  });
});

describe('8 · Erster Start', () => {
  it('drei Wege je Modus — Einrichtung · erstes Jahresziel · Kontakte —, Adressen nur aus `WEG`', () => {
    for (const modus of ['business', 'privat'] as const) {
      const wege = ersteWegeFuer(modus);
      expect(wege.map(w => w.id), modus).toEqual(['einrichtung', 'jahresziel', 'kontakte']);
      for (const w of wege) { expect(w.href, w.id).toMatch(/^\/os/); expect(w.etikett.length).toBeGreaterThan(3); }
    }
    expect(ERSTE_WEGE.business.map(w => w.href)).toEqual([WEG.einrichtung(), WEG.jahr(), WEG.stammdaten('austausch')]);
    expect(ERSTE_WEGE.privat.map(w => w.href)).toEqual([WEG.einrichtung(), WEG.jahr(), WEG.menschen()]);
    // Privat führt nie in die Markttraktion, Business nie in die private Kartei.
    expect(ERSTE_WEGE.privat.some(w => w.href.includes('markttraktion'))).toBe(false);
    expect(ERSTE_WEGE.business.some(w => w.href === WEG.menschen())).toBe(false);
    const q = lies('lib/manni/einstiege.ts');
    expect(q.slice(q.indexOf('ERSTE_WEGE'))).not.toMatch(/href: '\//);
  });
  it('nichts Persönliches in den Texten', () => {
    const text = JSON.stringify(ERSTE_WEGE) + JSON.stringify(OHNE_KI_CHIPS);
    expect(text).not.toMatch(/kevin|malin|kemaris|make innovation|€|\d{3,}/i);
  });
  it('Leerzustand nur, wenn wirklich nichts da ist: keine Zahl (alle Quellen gelesen) UND keine Karte (Stapel gelesen, leer)', () => {
    const s = ohneKommentare(lies('components/os/manni/MissionStart.tsx'));
    expect(s).toContain('if (zahl === null) return leer ? <ErsterStart modus={modus} /> : null;');
    expect(s).toContain('setLeer(z === null && geladen)');
    expect(s).toContain('b !== undefined && z !== undefined');
    expect(s).toMatch(/const wartet = useWartet\(modus, true\);\s*if \(wartet !== 0\) return null;/);
    expect(s).toMatch(/<Leerzustand symbol=[\s\S]{0,400}ersteWegeFuer\(modus\)\.map\(\(w, i\) => <Knopf key=\{w\.id\} href=\{w\.href\}/);
  });
});

describe('Design: keine Farb-Literale in den geänderten Vision-Bauteilen', () => {
  it('nur Token (VISION · FARBE · BEDEUTUNG_FARBE · AKZENT_MODUS)', () => {
    for (const f of ['FreigabeKarte.tsx', 'Freigaben.tsx', 'MissionStart.tsx', 'MissionRaster.tsx', 'DockAnhang.tsx', 'ManniDock.tsx', 'DockGespraech.tsx', 'MorgenBriefing.tsx', 'karte.ts', 'entscheiden.ts']) {
      expect(ohneKommentare(lies(`components/os/manni/${f}`)), f).not.toMatch(/#[0-9a-fA-F]{6}\b|rgba?\(/);
    }
  });
});
