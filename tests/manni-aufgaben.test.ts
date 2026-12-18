// Vision Control A2 (13.12.): Manni liest die Aufgaben-Lage und ändert EINE Aufgabe — eigene direkt, fremde nur als Freigabe.
import { describe, it, expect } from 'vitest';
import type { Task } from '@/types/tasks';
import { aufgabenLage, aufgabeFinden, aenderungRechnen, istEigene, offeneUnteraufgaben } from '@/lib/manni/aufgaben';

const HEUTE = '2026-12-16'; // Mittwoch
const aufgabe = (x: Partial<Task> & { id: string; title: string }): Task => ({
  projectId: 'p1', status: 'todo', priority: 'medium', assignee: 'person-a', spaceId: 'kdv', createdAt: '2026-12-01', updatedAt: '2026-12-01', ...x,
} as unknown as Task);

const BESTAND: Task[] = [
  aufgabe({ id: 't1', title: 'Angebot nachfassen', dueDate: '2026-12-10', priority: 'high' }),
  aufgabe({ id: 't2', title: 'Monatsabschluss', dueDate: HEUTE }),
  aufgabe({ id: 't3', title: 'Pitch vorbereiten', dueDate: '2026-12-19', assignee: 'person-b' as Task['assignee'] }),
  aufgabe({ id: 't4', title: 'Steuerunterlagen', priority: 'critical' }),
  aufgabe({ id: 't5', title: 'Erledigtes', status: 'done' }),
  aufgabe({ id: 't6', title: 'Geburtstag planen', spaceId: 'privat', dueDate: HEUTE }),
  aufgabe({ id: 't7', title: 'Teil 1', parentId: 't4' }),
];

describe('aufgabenLage', () => {
  it('ordnet nach überfällig · heute · Woche · ohne Datum, mit Kennung und Tagen', () => {
    const t = aufgabenLage({ tasks: BESTAND, projekte: [{ id: 'p1', title: 'Vertrieb' }], heute: HEUTE, person: 'person-a', bereich: 'business' });
    expect(t).toContain('überfällig 1');
    expect(t).toMatch(/Überfällig \(1\):\n- „Angebot nachfassen“ \[t1\] · offen · hoch · 6 Tage überfällig/);
    expect(t).toContain('Heute fällig (1):');
    expect(t).toContain('[t3]');
    expect(t).toContain('zuständig person-b');
    expect(t).toContain('Projekt Vertrieb');
    expect(t).not.toContain('Erledigtes');
  });
  it('Business-Sicht zeigt keine Privat-Aufgabe, Privat keine Business-Aufgabe', () => {
    expect(aufgabenLage({ tasks: BESTAND, heute: HEUTE, person: 'person-a', bereich: 'business' })).not.toContain('Geburtstag');
    const privat = aufgabenLage({ tasks: BESTAND, heute: HEUTE, person: 'person-a', bereich: 'privat' });
    expect(privat).toContain('Geburtstag');
    expect(privat).not.toContain('Angebot');
  });
  it('nur eigene und Suche filtern; nie still gekürzt', () => {
    expect(aufgabenLage({ tasks: BESTAND, heute: HEUTE, person: 'person-a', bereich: 'business', nurEigene: true })).not.toContain('[t3]');
    expect(aufgabenLage({ tasks: BESTAND, heute: HEUTE, person: 'person-a', suche: 'pitch' })).toContain('[t3]');
    const viele = Array.from({ length: 20 }, (_, n) => aufgabe({ id: `v${n}`, title: `Aufgabe ${n}` }));
    expect(aufgabenLage({ tasks: viele, heute: HEUTE, person: 'person-a', max: 5 })).toContain('… und 15 weitere');
  });
});

describe('aufgabeFinden', () => {
  it('Kennung, genauer Titel, eindeutiger Teil; mehrdeutig fragt zurück', () => {
    expect(aufgabeFinden(BESTAND, 't2')).toEqual({ task: BESTAND[1] });
    expect(aufgabeFinden(BESTAND, 'pitch vorbereiten')).toEqual({ task: BESTAND[2] });
    expect(aufgabeFinden(BESTAND, 'Steuer')).toEqual({ task: BESTAND[3] });
    const zwei = aufgabeFinden([...BESTAND, aufgabe({ id: 't9', title: 'Angebot schreiben' })], 'Angebot');
    expect('fehler' in zwei && zwei.art).toBe('eingabe');
    expect(aufgabeFinden(BESTAND, 'gibt es nicht')).toMatchObject({ art: 'nicht_gefunden' });
  });
});

describe('aenderungRechnen', () => {
  const opt = { jetzt: '2026-12-16T10:00:00.000Z', erlaubtePersonen: ['person-a', 'person-b', 'both'] };
  it('erledigen setzt Zeitpunkt, wieder öffnen nimmt ihn weg', () => {
    const a = aenderungRechnen(BESTAND[0], { erledigt: true }, opt);
    expect('task' in a && a.task.status).toBe('done');
    expect('task' in a && a.task.completedAt).toBe(opt.jetzt);
    const b = aenderungRechnen(BESTAND[4], { erledigt: false }, opt);
    expect('task' in b && b.task.status).toBe('todo');
    expect('task' in b && 'completedAt' in b.task).toBe(false);
  });
  it('nur die genannten Felder; verschieben, entfernen, Priorität, zuständig', () => {
    const a = aenderungRechnen(BESTAND[0], { faellig: '2026-12-20', prioritaet: 'kritisch' }, opt);
    expect('task' in a && a.task).toMatchObject({ id: 't1', title: 'Angebot nachfassen', dueDate: '2026-12-20', priority: 'critical', status: 'todo' });
    const b = aenderungRechnen(BESTAND[0], { faellig: '' }, opt);
    expect('task' in b && 'dueDate' in b.task).toBe(false);
    const c = aenderungRechnen(BESTAND[0], { zustaendig: 'person-b' }, opt);
    expect('task' in c && c.task.assignee).toBe('person-b');
  });
  it('lehnt ab statt zu klemmen: falsches Datum, fremde Person, Widerspruch, nichts zu tun', () => {
    expect(aenderungRechnen(BESTAND[0], { faellig: '20.12.2026' }, opt)).toHaveProperty('fehler');
    expect(aenderungRechnen(BESTAND[0], { zustaendig: 'jemand' }, opt)).toHaveProperty('fehler');
    expect(aenderungRechnen(BESTAND[0], { erledigt: true, status: 'offen' }, opt)).toHaveProperty('fehler');
    expect(aenderungRechnen(BESTAND[0], { prioritaet: 'hoch' }, opt)).toHaveProperty('fehler');
    expect(aenderungRechnen(BESTAND[0], { titel: 'x'.repeat(301) }, opt)).toHaveProperty('fehler');
  });
  it('eigene vs. fremde; offene Unteraufgaben werden genannt', () => {
    expect(istEigene(BESTAND[0], 'person-a')).toBe(true);
    expect(istEigene(BESTAND[2], 'person-a')).toBe(false);
    expect(istEigene(aufgabe({ id: 'x', title: 'x', assignee: 'both' }), 'person-a')).toBe(true);
    expect(offeneUnteraufgaben(BESTAND, 't4')).toBe(1);
  });
});

describe('Verdrahtung', () => {
  it('Vertrag, Freigabe-Regel, Sicht und Werkzeug-Wahl', async () => {
    const { EINORDNUNG } = await import('@/lib/werkzeuge/einordnung');
    expect(EINORDNUNG.aufgaben_lage).toMatchObject({ rechte: 'lesen', fremd: 'aufgaben' });
    expect(EINORDNUNG.aufgabe_aendern).toMatchObject({ rechte: 'intern' });
    const { risikoFuerAufruf } = await import('@/lib/manni/register');
    expect(risikoFuerAufruf('aufgabe_aendern', { aufgabe: 't1', erledigt: true }, 'person-a')).toBe('frei');
    expect(risikoFuerAufruf('aufgabe_aendern', { aufgabe: 't3', erledigt: true, fremd: true }, 'person-a')).toBe('freigabe');
    const { BEREICH_IN_EINGABE } = await import('@/lib/manni/bereich');
    expect(BEREICH_IN_EINGABE.has('aufgaben_lage') && BEREICH_IN_EINGABE.has('aufgabe_aendern')).toBe(true);
    const W = await import('@/lib/manni/werkzeug-wahl');
    const alle = new Set([...W.MANNI_DIREKT]);
    for (const f of ['Was ist überfällig?', 'Verschieb das Angebot auf Freitag', 'Hak die Steuerunterlagen ab', 'Welche Aufgaben hat das Projekt?']) {
      const n = W.manniWerkzeugWahl({ text: f, verfuegbar: alle }).namen;
      expect(n, f).toEqual(expect.arrayContaining(['aufgaben_lage', 'aufgabe_aendern']));
    }
    const { WERKZEUGE } = await import('@/lib/manni/werkzeuge');
    expect(typeof WERKZEUGE.aufgaben_lage).toBe('object');
  });
});
