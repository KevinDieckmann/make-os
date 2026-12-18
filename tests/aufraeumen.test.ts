// ─── Aufräumen (04.10., UMBAU_ABEND_0410.md Abschnitt 8) ─────────────────────
// Kevin: „Dann ist die Software fast fertig“ — keine toten Enden, ein Weg statt zwei. Der Wächter hält fest:
// 1. Es gibt keine Seiten außerhalb von /os, /zoe, /anmelden, /buchen und /api (plus reine Weiterleitungen) — keine
//    Routengruppe mit eigener Leiste, keine Stub-/Beispieldaten-Seiten. Alte Adressen leiten weiter (kein 404 für Lesezeichen).
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const wurzel = path.resolve(__dirname, '..');
const lies = (p: string) => readFileSync(path.join(wurzel, p), 'utf8');
function dateien(dir: string, ende = /\.tsx?$/): string[] {
  return readdirSync(path.join(wurzel, dir)).flatMap(n => {
    const rel = `${dir}/${n}`;
    return statSync(path.join(wurzel, rel)).isDirectory() ? dateien(rel, ende) : ende.test(n) ? [rel] : [];
  });
}

/** Seiten, die nur weiterleiten (redirect aus next/navigation, sonst nichts). */
const NUR_WEITERLEITUNG = ['app/page.tsx', 'app/jarvis/page.tsx'];
// `abmelden` (05.10., Betroffenenrechte v2): öffentliche Seite des Abmeldelinks — wie `buchen` ohne Sitzung (middleware.ts ABMELDE_OFFEN).
// `kunde` (10.10., Fulfillment C2): öffentliche Seite des Kunden-Links — wie `buchen` ohne Sitzung (middleware.ts KUNDE_SEITE), kommt ausgeschaltet.
// Innovations-Check (24.10.): die öffentliche Strecke /check (lib/check/*, Middleware CHECK_OFFEN).
// `angebot` (25.10., Markttraktion › Formulare): öffentliche Seite „Angebot anfordern“ für externe Vertriebler — wie `buchen` ohne Sitzung (middleware.ts ANGEBOT_OFFEN).
// `newsletter` (30.10.): öffentliche Newsletter-Anmeldung mit Double-Opt-in — wie `check` ohne Sitzung (middleware.ts NEWSLETTER_OFFEN), kommt ausgeschaltet.
// `anfrage` (31.10., Website-Anbau): öffentliches Kontaktformular der Website — wie `newsletter` ohne Sitzung (middleware.ts KONTAKTFORMULAR_OFFEN), kommt ausgeschaltet.
// `willkommen` (28.11.): Landingpage der privaten App mit Warteliste — ohne Sitzung (middleware.ts landingOffen), kommt ausgeschaltet (MAKE_OS_LANDING).
const ERLAUBT = ['willkommen', 'os', 'manni', 'anmelden', 'buchen', 'abmelden', 'kunde', 'angebot', 'check', 'newsletter', 'anfrage', 'vorschau', 'erstgespraech', 'api', 'jarvis', 'schriften',
  // 30.11.: Manifest der privaten Instanz (Name + Creme, nur in privat, sonst 404) — keine Seite.
  'zuhause.webmanifest',
  // 18.12.: Service Worker für Web-Push (nur push + Klick, kein Cache, kein fetch) — keine Seite, hinter der Sitzung.
  'push-sw.js'];

describe('Routen: ein Weg statt zwei', () => {
  it('app/ hat nur die erlaubten Bereiche — keine Routengruppe, kein Alt-Dashboard', () => {
    const ordner = readdirSync(path.join(wurzel, 'app')).filter(n => statSync(path.join(wurzel, 'app', n)).isDirectory());
    expect(ordner.filter(n => !ERLAUBT.includes(n))).toEqual([]);
    expect(ordner.some(n => n.startsWith('('))).toBe(false);
  });

  it('Seiten außerhalb von /os, /zoe, /anmelden, /buchen, /abmelden, /kunde, /angebot, /check, /newsletter leiten nur weiter', () => {
    const seiten = dateien('app', /^page\.tsx$/).filter(p => !/^app\/(os|manni|anmelden|buchen|abmelden|kunde|angebot|check|newsletter|anfrage|willkommen|api)\//.test(p));
    expect(seiten.sort()).toEqual([...NUR_WEITERLEITUNG].sort());
    for (const p of NUR_WEITERLEITUNG) expect(lies(p)).toMatch(/redirect\(/);
  });

  it('keine Stub-Seiten, keine Beispieldaten, keine Alt-Leiste', () => {
    for (const p of dateien('app')) {
      const t = lies(p);
      expect(t, p).not.toMatch(/StubModule|mock-data|components\/layout\/|components\/ui\/make\//);
    }
    for (const weg of ['components/layout', 'components/ui/make', 'components/shared', 'components/tasks', 'components/dashboard',
      'components/fundament', 'lib/mock-data', 'lib/constants.ts', 'context/MakeOSContext.tsx', 'context/AppContext.tsx', 'context/PrivacyContext.tsx']) {
      expect(existsSync(path.join(wurzel, weg)), weg).toBe(false);
    }
  });

  it('alte Adressen der Gruppe app/(dashboard) leiten auf die passende /os-Seite', async () => {
    const { default: konfig } = await import('../next.config.mjs');
    const regeln = await (konfig as { redirects: () => Promise<{ source: string; destination: string }[]> }).redirects();
    const ziel = (q: string) => regeln.find(r => r.source === q)?.destination;
    expect(ziel('/dashboard')).toBe('/os');
    expect(ziel('/tasks')).toBe('/os/aufgaben');
    expect(ziel('/tasks/:pfad*')).toBe('/os/aufgaben');
    expect(ziel('/wellness')).toBe('/os/gesundheit');
    expect(ziel('/routines')).toBe('/os/planung/routinen');
    expect(ziel('/groceries')).toBe('/os/familie');
    expect(ziel('/dog')).toBe('/os/familie');
    // Jedes Ziel ist eine echte Seite.
    for (const r of regeln.filter(x => !x.destination.includes('?'))) {
      const ziel = r.destination.split('#')[0]; // Anker (z. B. /os/datenschutz#nachweise, 08.10.) zählen nicht zum Pfad
      const seite = path.join(wurzel, 'app', ziel === '/os' ? 'os' : ziel.slice(1), 'page.tsx');
      expect(existsSync(seite), `${r.source} → ${r.destination}`).toBe(true);
    }
  });
});

describe('Stapel: Meilensteine führen in die Planung', () => {
  // Manni setzt Meilensteine im Bestand „meilensteine“ (Planung, Lichtfäden) — die Bau-Roadmap ist etwas anderes.
  // 08.10. (Phase 0): die Vollansicht StapelVoll ist der Reiter „Protokoll“ (StapelProtokoll, ohne eigene Gruppen-Links).
  it('StapelView verlinkt über WEG.jahr(), nicht /os/roadmap', () => {
    for (const p of ['components/os/StapelView.tsx']) {
      const t = lies(p);
      expect(t, p).toMatch(/meilensteine: \{[^}]*href: WEG\.jahr\(\)/);
      expect(t, p).not.toMatch(/meilensteine: \{[^}]*\/os\/roadmap/);
    }
  });
});

describe('OKR: ein Ort für Ziele', () => {
  it('/os/okr ist keine eigene Seite mehr und leitet in Ziele & Planung', async () => {
    expect(existsSync(path.join(wurzel, 'app/os/okr'))).toBe(false);
    expect(existsSync(path.join(wurzel, 'components/os/OkrView.tsx'))).toBe(false);
    const { default: konfig } = await import('../next.config.mjs');
    const regeln = await (konfig as { redirects: () => Promise<{ source: string; destination: string }[]> }).redirects();
    expect(regeln.find(r => r.source === '/os/okr')?.destination).toBe('/os/planung/jahr?space=business');
    // Der Agent selbst bleibt (Manni ruft /api/okr) — nur sein Verweis zeigt in die Planung.
    expect(existsSync(path.join(wurzel, 'app/api/okr/route.ts'))).toBe(true);
    expect(lies('lib/make-one/agents-data.ts')).not.toMatch(/href: '\/os\/okr'/);
  });
});
