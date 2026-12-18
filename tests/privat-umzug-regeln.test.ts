// Privat-Umzug (Etappe 2): Teilregeln je Bestand — rein, ohne Platte.
import { describe, expect, it } from 'vitest';
import { einteilen } from '@/lib/instanz/umzug/klassen';
import { REGELN, allesTeilen, type BestandErgebnis } from '@/lib/instanz/umzug/regeln';
import { altbestand, SPERR_MAIL } from './fixtures/privat-umzug-alt';

const ZIEL_PEPPER = 'pruef-ziel-pepper-privat-umzug-nicht-echt-0123';
const teilen = (zusatz: Record<string, unknown> = {}) => allesTeilen(new Map(Object.entries({ ...altbestand(), ...zusatz })), { zielPepper: ZIEL_PEPPER, quellPepper: null, zielFormat: 'v2' });
const nimm = (e: BestandErgebnis[], name: string) => { const b = e.find(x => x.name === name); if (!b) throw new Error(`fehlt: ${name}`); return b; };
type O = Record<string, unknown>;
const ids = (l: unknown) => (Array.isArray(l) ? l.map(x => (x as O).id) : []);

describe('Privat-Umzug · Teilregeln', () => {
  it('Wochenplan: Blöcke ohne Kennung in gemischten Listen gehen nicht „verloren“ (29.11.)', () => {
    const plan = { montag: [{ art: 'gesundheit', von: '07:00' }, { art: 'business', von: '09:00' }, { art: 'familie', von: '18:00' }] };
    const b = nimm(teilen({ 'wochenplan': plan }).bestaende, 'wochenplan');
    expect(b.zahl.verloren).toBe(0);
  });

  it('Zeit: Fokus-Blöcke ohne Kennung an einem gemischten Tag gehen nicht „verloren“ (29.11., Probelauf live)', () => {
    // Ein Tag mit einem reinen Privat- und einem reinen Business-Block: jeder landet auf Platz 0 seiner Liste. Der Wächter
    // erkennt Blöcke deshalb an von/bis, nicht an der Stelle — sonst meldete er den zweiten Block als verloren.
    const zeit = { tage: { '2026-11-20': {
      auto: { 'privat:gesundheit': 600, 'business:markttraktion': 900 }, bewusst: {},
      bloecke: [
        { von: '2026-11-20T08:00:00.000Z', bis: '2026-11-20T08:10:00.000Z', schluessel: 'privat:gesundheit', label: 'P', sek: 600 },
        { von: '2026-11-20T09:00:00.000Z', bis: '2026-11-20T09:15:00.000Z', schluessel: 'business:markttraktion', label: 'B', sek: 900 },
      ],
    } } };
    const b = nimm(teilen({ 'zeit--a': zeit }).bestaende, 'zeit--a');
    expect(b.zahl.verloren).toBe(0);
    expect(b.zahl.privat).toBeGreaterThan(0);
    expect(b.zahl.business).toBeGreaterThan(0);
  });

  it('jede Regel der Einteilung existiert', () => {
    for (const n of ['tasks', 'crm', 'kontakte', 'konten', 'finanzen-plan--h', 'kalender-bezug', 'postfaecher--a', 'zeit--a', 'flaeche--a', 'meldungen--a', 'routinen', 'steuern']) {
      const e = einteilen(n);
      expect(e.klasse, n).toBe('gemischt');
      expect(REGELN[e.regel!], n).toBeDefined();
    }
  });

  it('vorher = privat ∪ business ∪ weg — für jeden Bestand', () => {
    const t = teilen();
    for (const b of t.bestaende) {
      expect(b.zahl.verloren, b.name).toBe(0);
      const r = b.einteilung.regel ? REGELN[b.einteilung.regel] : undefined;
      if (!r) continue;
      const vorher = r.eintraege(altbestand()[b.name]);
      const nachher = new Set([...(b.teilung.privat === undefined ? [] : r.eintraege(b.teilung.privat)), ...(b.teilung.business === undefined ? [] : r.eintraege(b.teilung.business)), ...(b.teilung.weg ?? [])]);
      for (const k of vorher) expect(nachher.has(k) || nachher.has('*'), `${b.name}: ${k}`).toBe(true);
    }
  });

  it('die Selbstständigkeit zieht ganz nach Privat', () => {
    const t = teilen();
    const crm = nimm(t.bestaende, 'crm').teilung;
    expect(ids((crm.privat as O).mandate)).toEqual(['m-kdc', 'm-kdc2']);
    expect(ids((crm.business as O).mandate)).toEqual(['m-ug']);
    expect(ids((crm.privat as O).chancen)).toEqual(['ch-kdc']);
    expect(ids((crm.privat as O).angebote)).toEqual(['an-kdc']);
    expect(ids((crm.privat as O).leistungen)).toEqual(['le-kdc']);
    expect(ids((crm.privat as O).events)).toEqual([]);
    const fp = nimm(t.bestaende, 'finanzplan').teilung;
    expect(ids((fp.privat as O).rechnungen)).toEqual(['r-kdc']);
    expect(ids((fp.business as O).rechnungen)).toEqual(['r-ug']);
    const bu = nimm(t.bestaende, 'buchungen').teilung;
    expect(ids((bu.privat as O).buchungen)).toEqual(['bu-re-r-kdc', 'b-p']);
    // Aufgaben: die Hauptaufgabe entscheidet; Mandanten-Space nach Mandat-Bezug, sonst Business; reine kdc-Firma ganz privat.
    const ta = nimm(t.bestaende, 'tasks').teilung;
    expect(ids((ta.privat as O).tasks)).toEqual(['t-privat', 't-kdc', 't-kdc-u', 't-m-kdc', 't-m-solo']);
    expect(ids((ta.business as O).tasks)).toEqual(['t-ug', 't-m-ohne']);
  });

  it('Kunden beider Seiten: privat nur Rechnungsdaten, Verlauf und Notizen bleiben im Business', () => {
    const t = teilen();
    const firmen = ((nimm(t.bestaende, 'crm').teilung.privat as O).firmen as O[]);
    expect(firmen.map(f => f.id)).toEqual(['f-solo', 'f-beide']);
    const beide = firmen.find(f => f.id === 'f-beide')!;
    expect(beide.adresse).toBe('Musterweg 1');
    expect(beide.notiz).toBeUndefined();
    expect(beide.historie).toBeUndefined();
    const k = ((nimm(t.bestaende, 'kontakte').teilung.privat as O).kontakte as O[]);
    expect(k.map(x => x.id)).toEqual(['c-solo', 'c-beide']);
    const kb = k.find(x => x.id === 'c-beide')!;
    expect(kb.aktivitaeten).toEqual([]);
    expect(kb.privatNotiz).toBeUndefined();
    expect((k.find(x => x.id === 'c-solo')!.aktivitaeten as unknown[]).length).toBe(1);
    const bizK = ((nimm(t.bestaende, 'kontakte').teilung.business as O).kontakte as O[]);
    expect((bizK.find(x => x.id === 'c-beide')!.aktivitaeten as unknown[]).length).toBe(1);
  });

  it('Business-Seite trägt keine Gesundheits- und Familiendaten; Manni, Mail und Protokolle nicht privat', () => {
    const t = teilen();
    for (const n of ['vitals--anna', 'gesundheit-koerper--anna', 'familie--haus', 'sport--ben']) {
      expect(nimm(t.bestaende, n).teilung.business, n).toBeUndefined();
      expect(nimm(t.bestaende, n).teilung.privat, n).toBeDefined();
    }
    for (const n of ['zoe-gedaechtnis', 'aenderungsprotokoll--2026-11', 'gmail-stand--anna', 'geheimnis-unbekannt']) expect(nimm(t.bestaende, n).teilung.privat, n).toBeUndefined();
    expect(nimm(t.bestaende, 'apple-mail-cache').teilung).toEqual({ weg: ['*'] });
  });

  it('Konten: nur Inhaber und volle Haushaltsmitglieder, Hash/Salz/zweiter Faktor unverändert, keine Einladungen', () => {
    const p = nimm(teilen().bestaende, 'konten').teilung.privat as O;
    const k = p.konten as O[];
    expect(k.map(x => x.speicher)).toEqual(['anna', 'ben']);
    expect(k[0]).toEqual(altbestand().konten && ((altbestand().konten as O).konten as O[])[0]);
    expect(p.einladungen ?? []).toEqual([]);
    expect(p.einstellungen).toEqual({ zweiFaktorPflicht: true });
  });

  it('Kalender: iCloud-Seite privat ohne Business-Bezüge, Liste „nach Google ziehen“', () => {
    const t = teilen();
    const kb = nimm(t.bestaende, 'kalender-bezug').teilung;
    const p = (kb.privat as O).bezuege as Record<string, O>;
    expect(Object.keys(p).sort()).toEqual(['home|uid-1', 'home|uid-2', 'home|uid-3']);
    expect(p['home|uid-1'].kontaktId).toBe('c-solo');
    expect(p['home|uid-2'].kontaktId).toBeUndefined();
    expect(p['home|uid-2'].dealId).toBeUndefined();
    expect(t.kalenderNachGoogle).toEqual(['home|uid-2']);
    expect(Object.keys((kb.business as O).bezuege as O).sort()).toEqual(['google-anna|uid-4', 'home|uid-2']);
  });

  it('Sperrliste: umgezogene gesperrte Person privat mit dem Ziel-Pepper neu gerechnet', () => {
    const s = nimm(teilen().bestaende, 'crm-sperrliste--haus').teilung;
    const p = (s.privat as O).eintraege as O[];
    expect(p).toHaveLength(1);
    expect(p[0].grund).toBe('werbesperre');
    const alt = (((altbestand()['crm-sperrliste--haus'] as O).eintraege as O[])[0].h as string[])[0];
    expect(p[0].h).not.toContain(alt);
    expect(JSON.stringify(s.privat)).not.toContain(SPERR_MAIL);
    expect(s.business).toEqual(altbestand()['crm-sperrliste--haus']);
  });

  it('Finanzplan: ohne Business-Achsen, Protokoll leer, Handwerte für den Übergang', () => {
    const b = nimm(teilen().bestaende, 'finanzen-plan--haus');
    const p = b.teilung.privat as O;
    expect(p.protokoll).toEqual([]);
    expect(JSON.stringify(p.sachkosten ?? [])).not.toContain('ug.s.miete');
    expect(b.teilung.zahlen?.abweichendeMonate).toBeGreaterThanOrEqual(0);
    expect(b.teilung.hinweise ?? []).not.toContain('Handwerte für Gehalt/Darlehen konnten nicht gerechnet werden — bitte in Privat › Planung prüfen');
  });

  it('Dateien folgen ihrem Bezug', () => {
    const d = nimm(teilen().bestaende, 'crm-dateien--haus').teilung;
    expect(ids((d.privat as O).eintraege)).toEqual(['d-kdcvertrag1']);
    expect(ids((d.business as O).eintraege)).toEqual(['d-ugvertrag01']);
  });
});

// Fund der Update-Probe 27.11.: `erholung--<person>` (Art. 9) hatte keine Regel und wäre im Business geblieben.
// Wächter: jeder Gesundheits-Bestand des Speicher-Registers wandert mit (privat oder gemischt) — nie „unbekannt“/„business“.
import { SPEICHER_REGISTER } from '@/lib/crm/speicher-register';
describe('Privat-Umzug · Gesundheit (Art. 9) kommt immer mit', () => {
  it('jeder Art.-9-Bestand des Registers ist privat oder gemischt', () => {
    const art9 = SPEICHER_REGISTER.filter(e => (e as { kategorie?: string[] }).kategorie?.includes('art9'));
    expect(art9.length).toBeGreaterThan(10);
    const falsch = art9
      .map(e => { const name = e.muster.replace(/\*+/g, 'x'); return { muster: e.muster, klasse: einteilen(name).klasse }; })
      .filter(x => x.klasse !== 'privat' && x.klasse !== 'gemischt' && x.klasse !== 'system');
    expect(falsch).toEqual([]);
  });
});

describe('Privat-Umzug · Head-Einstellungen', () => {
  it('Privat-Heads je Person ziehen mit, Business-Heads bleiben', () => {
    const r = REGELN['agenten-einstellung'];
    const t = r.teilen({ heads: { sales: { an: true } }, notAus: false, personen: { a: { heads: { gesundheit: { auftrag: 'x' } } } } }, {} as never, 'agenten-einstellung--h');
    expect(t.business).toEqual({ heads: { sales: { an: true } }, notAus: false });
    expect(t.privat).toEqual({ heads: {}, personen: { a: { heads: { gesundheit: { auftrag: 'x' } } } } });
    expect(r.teilen({ heads: {} }, {} as never, 'agenten-einstellung--h').privat).toBeUndefined();
    expect(einteilen('agenten-einstellung--h').regel).toBe('agenten-einstellung');
  });
});
