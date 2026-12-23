// ─── Wächter: Befehls-Katalog Vertrieb + Marketing (22.12., KUNDENGEWINNUNG_MANNI_PLAN.md › 2.3) — ohne Modell ───────────────────────────────
// (1) mindestens 50 bereite Befehle, Kennungen eindeutig und fest, Modus business · privat · beide (23.12. geöffnet), keine Namen/Beträge;
// (2) jedes Werkzeug eines bereiten Befehls gibt es (Werkzeug-Worte sind an `werkzeugDefs()` gebunden, tests/vision-tempo-ablauf.test.ts);
// (3) für JEDEN Satz und jede Variante bietet `manniWerkzeugWahl` (Modus Business) mindestens eines der erwarteten Werkzeuge an — bei einer Runde
//     erkennt `befehlErkennen` sie ODER `ablauf_starten` ist im Angebot;
// (4) jede Runde ist eine Business-Art; der Export ins Brain nennt jeden Befehl.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { BEFEHLS_KATALOG, BEFEHLS_GRUPPEN, befehleBereit, befehleNachGruppe, befehlsModi, katalogAlsMarkdown } from '@/lib/manni/befehls-katalog';
import { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_KERN, MANNI_BUEHNE } from '@/lib/manni/werkzeug-wahl';
import { befehlErkennen, BEFEHL_ARTEN } from '@/lib/manni/befehle';
import { WERKZEUG_WORTE } from '@/lib/manni/werkzeug-worte';
import { PRUEF_GESPRAECHE } from '@/lib/manni/pruefung/gespraeche';

// Wie im Chat: verfügbar ist jedes Werkzeug mit Wortliste (auch die, die nur über VERTRIEB_VORNE nach vorn rücken).
const alle = new Set<string>([...MANNI_KERN, ...MANNI_BUEHNE, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge), ...Object.keys(WERKZEUG_WORTE)]);
const PERSONEN = new RegExp(`\\b(${['kev' + 'in', 'mal' + 'in', 'kema' + 'ris', 'dieck' + 'mann'].join('|')})\\b`, 'i');
const RUNDEN_BUSINESS = new Set(['tag-starten', 'freigaben-durchgang', 'inbox-durchgang', 'woche-planen', 'termin-vorbereiten', ...BEFEHL_ARTEN.business.map(a => a.art)]);

describe('Befehls-Katalog — Daten', () => {
  it('mindestens 50 bereite Befehle, Kennungen eindeutig, jede Gruppe vertreten, Modus aus der festen Liste', () => {
    expect(befehleBereit().length).toBeGreaterThanOrEqual(50);
    const ids = BEFEHLS_KATALOG.map(b => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of BEFEHLS_KATALOG) {
      expect(b.id, b.id).toMatch(/^[a-z0-9-]+$/);
      expect(['business', 'privat', 'beide'], b.id).toContain(b.modus);
      // Runden sind Business-Arten — ein Befehl mit Runde geht nur im Modus Business.
      if (b.runde) expect(b.modus, b.id).toBe('business');
      expect(b.varianten.length, b.id).toBeGreaterThanOrEqual(1);
      expect(b.werkzeuge.length, b.id).toBeGreaterThanOrEqual(1);
      expect(BEFEHLS_GRUPPEN.map(g => g.id), b.id).toContain(b.gruppe);
    }
    for (const g of BEFEHLS_GRUPPEN) expect(befehleBereit().filter(b => b.gruppe === g.id).length, g.id).toBeGreaterThanOrEqual(3);
  });

  it('keine Personennamen aus dem eigenen Haus, keine Beträge', () => {
    for (const b of BEFEHLS_KATALOG) for (const t of [b.satz, ...b.varianten]) {
      expect(t, b.id).not.toMatch(PERSONEN);
      expect(t, b.id).not.toMatch(/\d[\d.]*\s?(€|euro|eur)\b/i);
    }
  });

  it('jedes Werkzeug eines bereiten Befehls gibt es; geplante tragen mindestens einen Namen, den es noch nicht gibt', () => {
    for (const b of befehleBereit()) for (const w of b.werkzeuge) expect(Object.keys(WERKZEUG_WORTE), `${b.id}: ${w}`).toContain(w);
    for (const b of BEFEHLS_KATALOG.filter(x => x.geplant)) expect(b.werkzeuge.some(w => !(w in WERKZEUG_WORTE)), b.id).toBe(true);
  });

  it('jede Runde ist eine Business-Art; Wirkung „runde“ trägt keine Karte vor', () => {
    for (const b of befehleBereit().filter(x => x.runde)) {
      expect(RUNDEN_BUSINESS.has(b.runde!), `${b.id}: ${b.runde}`).toBe(true);
      expect(b.wirkung, b.id).toBe('runde');
    }
  });
});

describe('Befehls-Katalog — jeder Satz bekommt sein Werkzeug', () => {
  it('Satz und Varianten: eines der erwarteten Werkzeuge im Angebot (Runde: erkannt oder ablauf_starten) — in jedem Modus des Befehls', () => {
    const fehlt: string[] = [];
    for (const b of befehleBereit()) for (const modus of befehlsModi(b)) for (const text of [b.satz, ...b.varianten]) {
      const { namen } = manniWerkzeugWahl({ text, verfuegbar: alle, modus });
      if (b.runde) {
        const erkannt = befehlErkennen(text, 'business');
        if (erkannt?.art === b.runde) continue;
        if (namen.includes('ablauf_starten')) continue;
        fehlt.push(`${b.id} „${text}“: Runde ${b.runde} weder erkannt noch ablauf_starten — angeboten ${namen.join(', ')}`);
      } else if (!b.werkzeuge.some(w => namen.includes(w))) {
        fehlt.push(`${b.id} [${modus}] „${text}“: keines von ${b.werkzeuge.join(', ')} — angeboten ${namen.join(', ')}`);
      }
    }
    expect(fehlt).toEqual([]);
  });

  it('im Modus Privat startet kein Katalog-Satz eine Business-Runde', () => {
    for (const b of befehleBereit().filter(x => x.runde)) for (const text of [b.satz, ...b.varianten]) {
      const r = befehlErkennen(text, 'privat');
      if (r) expect(BEFEHL_ARTEN.privat.map(a => a.art), `${b.id} „${text}“`).toContain(r.art);
    }
  });

  it('Nachbericht/Sprachnotiz: im Modus Privat nie gespraech_auswerten', () => {
    for (const b of befehleBereit().filter(x => x.werkzeuge.includes('gespraech_auswerten'))) for (const text of [b.satz, ...b.varianten]) {
      expect(manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'privat' }), `${b.id} „${text}“`).not.toContain('gespraech_auswerten');
    }
  });
});

describe('Befehls-Katalog — Nutzer', () => {
  it('nach Gruppe: nur bereite, Reihenfolge der Gruppen', () => {
    const g = befehleNachGruppe();
    expect(g.map(x => x.gruppe)).toEqual(BEFEHLS_GRUPPEN.map(x => x.id).filter(id => g.some(y => y.gruppe === id)));
    expect(g.flatMap(x => x.befehle).every(b => !b.geplant)).toBe(true);
  });

  it('Markdown nennt jeden Befehl, jede Gruppe und das Datum', () => {
    const md = katalogAlsMarkdown('22.12.2026');
    expect(md).toContain('Stand: 22.12.2026');
    for (const g of BEFEHLS_GRUPPEN) expect(md).toContain(`## ${g.titel}`);
    for (const b of BEFEHLS_KATALOG) expect(md).toContain(`„${b.satz}“`);
  });

  it('Prüfgespräche: mindestens 20 Fälle pg-katalog-<id>, jeder zu einem bereiten Befehl, Frage = Satz oder Variante', () => {
    const k = PRUEF_GESPRAECHE.filter(g => g.id.startsWith('pg-katalog-'));
    expect(k.length).toBeGreaterThanOrEqual(20);
    for (const g of k) {
      const b = befehleBereit().find(x => `pg-katalog-${x.id}` === g.id);
      expect(b, g.id).toBeTruthy();
      // 23.12.: Prüffälle gegen das echte Modell nennen die erfundenen Demo-Kontakte statt der Platzhalter (sonst findet die Suche nichts).
      const demo = (t: string) => t.replace(/Herrn Muster/g, 'Elif Kaya').replace(/^Herr Muster/, 'Grünfeld Bau');
      expect([b!.satz, ...b!.varianten].flatMap(t => [t, demo(t)]), g.id).toContain(g.frage);
    }
  });

  it('Oberfläche: je Modus nur dessen Sätze, Satz ins Feld (nicht senden), Erklärung, keine Farb-Literale', () => {
    const q = readFileSync('components/os/manni/WasKannIchSagen.tsx', 'utf8');
    expect(q).toMatch(/befehleNachGruppe\(true, modus\)/);
    // Im Modus Privat nie ein Business-Satz (Vertrieb, Runden).
    const privat = befehleNachGruppe(true, 'privat').flatMap(g => g.befehle);
    expect(privat.length).toBeGreaterThan(0);
    expect(privat.every(b => b.modus !== 'business')).toBe(true);
    expect(befehleNachGruppe(true, 'business').flatMap(g => g.befehle).every(b => b.modus !== 'privat')).toBe(true);
    expect(q).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(q).not.toMatch(/rgba?\(/);
    expect(q).toMatch(/erklaerung/);
  });
});
