// Wächter: Cockpit-Übernahme (13.12.) — Vorschau aus erfundenen Beispielzeilen, feste Kennungen, Zuordnung nur in erlaubte Ziele.
import { describe, expect, it } from 'vitest';
import { cockpitVorschau, datumAus, prioAus, schluessel, statusAus, trennerAus } from '@/lib/manni/cockpit-import';
import { readFileSync } from 'node:fs';

const Z = { firma: { '#Firma A': 'ug', '#Firma B': 'kdv' }, vorgabeSpace: 'ug', wer: { Anna: 'anna' } };
const PERSONEN = ['ich', 'anna'];

const AUFGABEN = [
  'Aufgaben-Reiter,,,,,,,,,,',
  'ID,Aufgabe,Bereich,Firma,Wer,Bis,Woran messen wir Erfolg,Status,Prio,Quelle,Beleg',
  'A-001,Muster-Vertrag gegenlesen,04 Recht,#Firma A,Anna,20.01.2027,Freigabe per Mail,offen,🟠,Thread,—',
  'A-002,"Angebot schreiben, mit Komma",01 Kunden,#Firma B,Externe Hilfe,31.02.2027,Angebot raus,läuft,🔴,Gespräch,',
  'A-003,Erledigtes,01 Kunden,,Anna,,,erledigt,🟡,,',
  ',,,,,,,,,,',
].join('\n');

describe('Cockpit-Übernahme', () => {
  it('liest Aufgaben mit Kopfzeile davor, Komma als Trenner, Anführungszeichen', () => {
    const v = cockpitVorschau('aufgaben', AUFGABEN, Z, 'ich', PERSONEN);
    expect(v.fehler).toBeUndefined();
    expect(v.zeilen.map(z => z.id)).toEqual(['ck-auf-a-001', 'ck-auf-a-002', 'ck-auf-a-003']);
    const [a, b, c] = v.zeilen;
    expect(a).toMatchObject({ titel: 'Muster-Vertrag gegenlesen', spaceId: 'ug', assignee: 'anna', status: 'todo', priority: 'high', dueDate: '2027-01-20' });
    expect(b).toMatchObject({ titel: 'Angebot schreiben, mit Komma', spaceId: 'kdv', assignee: 'ich', status: 'in-progress', priority: 'critical' });
    expect(b.dueDate).toBeUndefined(); // 31.02. gibt es nicht
    expect(b.beschreibung).toContain('Wer laut Tabelle: Externe Hilfe');
    expect(c).toMatchObject({ status: 'done', spaceId: 'ug' }); // ohne Firma → Vorgabe
    expect(v.firmen).toEqual(['#Firma A', '#Firma B']);
    expect(v.wers).toEqual(['Anna', 'Externe Hilfe']);
  });

  it('dieselbe Datei zweimal → dieselben Kennungen; Doppel in einer Datei wird übersprungen', () => {
    const a = cockpitVorschau('aufgaben', AUFGABEN, Z, 'ich', PERSONEN).zeilen.map(z => z.id);
    expect(cockpitVorschau('aufgaben', AUFGABEN, Z, 'ich', PERSONEN).zeilen.map(z => z.id)).toEqual(a);
    const doppelt = cockpitVorschau('aufgaben', `${AUFGABEN}\nA-001,Noch mal,,,,,,,,,`, Z, 'ich', PERSONEN);
    expect(doppelt.uebersprungen.some(u => u.grund.startsWith('Doppelt'))).toBe(true);
  });

  it('Zuordnung auf eine unbekannte Person fällt auf die übernehmende Person zurück', () => {
    const v = cockpitVorschau('aufgaben', AUFGABEN, { ...Z, wer: { Anna: 'fremd' } }, 'ich', PERSONEN);
    expect(v.zeilen[0].assignee).toBe('ich');
  });

  it('Fristen, Entscheidungen, Parkplatz', () => {
    const f = cockpitVorschau('fristen', 'Frist;Was;Wer/Stelle;Firma;Status;Ampel;Beleg / Quelle;Nächster Schritt\n31.01.2027 (überfällig);Voranmeldung;Steuerbüro;#Firma A;offen;🔴;Mail;Belege hochladen', Z, 'ich', PERSONEN);
    expect(f.zeilen[0]).toMatchObject({ titel: 'Voranmeldung', dueDate: '2027-01-31', priority: 'critical', spaceId: 'ug' });
    expect(f.zeilen[0].id).toMatch(/^ck-fri-[0-9a-f]{8}$/);
    const e = cockpitVorschau('entscheidungen', 'Datum,Problem in einem Satz,Optionen,Entscheidung (Inhaber),Bedenken,Einweg/Zweiweg,Wiedervorlage,Quelle\n14.01.2027,Workshop einzeln?,ja / nein,nein,schneller Umsatz,Zweiweg,31.03.2027,Karte', Z, 'ich', PERSONEN);
    expect(e.zeilen[0]).toMatchObject({ titel: 'Entscheidung: Workshop einzeln?', status: 'done', dueDate: '2027-03-31' });
    expect(e.zeilen[0].beschreibung).toContain('Entscheidung: nein');
    const p = cockpitVorschau('parkplatz', 'Datum,Idee,Warum geparkt,Wiedervorlage\n14.01.2027,Podcast,zahlt nicht ein,später', Z, 'ich', PERSONEN);
    expect(p.zeilen[0]).toMatchObject({ titel: 'Idee: Podcast', status: 'backlog', priority: 'low' });
  });

  it('falscher Reiter, leere oder zu große Datei → Fehler statt halber Übernahme', () => {
    expect(cockpitVorschau('fristen', AUFGABEN, Z, 'ich', PERSONEN).fehler).toMatch(/Spalte „Was“ fehlt/);
    expect(cockpitVorschau('aufgaben', '  ', Z, 'ich', PERSONEN).fehler).toMatch(/leer/);
    expect(cockpitVorschau('aufgaben', 'x'.repeat(400_001), Z, 'ich', PERSONEN).fehler).toMatch(/zu groß/);
  });

  it('Hilfen', () => {
    expect(datumAus('05.01.2027')).toBe('2027-01-05');
    expect(datumAus('2027-01-05')).toBe('2027-01-05');
    expect(datumAus('bald')).toBeUndefined();
    expect(statusAus('offen – aus Check')).toBe('todo');
    expect(statusAus('wartet')).toBe('blocked');
    expect(prioAus('')).toBe('medium');
    expect(schluessel('A')).toBe(schluessel('a'));
    expect(trennerAus('a;b;c\n1;2;3')).toBe(';');
    expect(trennerAus('a,b,c')).toBe(',');
  });

  it('Plattform-Regel: keine Namen im Code der Übernahme', () => {
    for (const f of ['lib/manni/cockpit-import.ts', 'app/api/manni/cockpit/route.ts', 'components/os/manni/CockpitUebernahme.tsx']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/kevin|malin|vincenzo/i);
    }
  });
});
