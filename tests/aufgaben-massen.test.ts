// ─── Aufgaben: Massenbearbeitung (25.12.) — reine Regeln lib/aufgaben/massen.ts ─────────────────────────────
// Auswahl (umschalten, Bereich, bereinigen), was eine Aktion trifft und überspringt, und dass „Rückgängig“ genau den alten Stand
// trifft. Erfundene Daten, neutrale Personen-Kennungen.
import { describe, it, expect } from 'vitest';
import type { Task, TasksState } from '@/types/tasks';
import type { Owner } from '@/types/common';
import {
  auswahlUmschalten, bereichWaehlen, auswahlBereinigen, ausgewaehlte, nurOberste, erledigtPlan, datumPlan, personPlan, listePlan, papierkorbPlan, listenZiele, uebersprungenText,
} from '@/lib/aufgaben/massen';
import { zeilenAenderungen } from '@/lib/aufgaben/umwandeln';
import { sonstigeProjektId } from '@/lib/aufgaben/struktur';
import { PAPIERKORB_TAGE } from '@/lib/aufgaben/papierkorb';

const T0 = '2026-12-01T08:00:00.000Z';
const J = '2026-12-25T10:00:00.000Z';
const A = 'person-a' as Owner;
const B = 'person-b' as Owner;
const a = (id: string, extra: Partial<Task> = {}): Task => ({ id, projectId: 'p1', title: `Aufgabe ${id}`, status: 'todo', priority: 'medium', assignee: A, tags: [], subTasks: [], dependencies: [], sortOrder: 0, createdAt: T0, updatedAt: T0, spaceId: 'kdv', ...extra });
const projekt = (id: string, spaceId = 'kdv') => ({ id, title: `Projekt ${id}`, category: 'business' as const, owner: 'both' as const, color: '#6E7EF5', tags: [], archived: false, createdAt: T0, updatedAt: T0, spaceId });
const stand = (tasks: Task[]): TasksState => ({
  projects: [projekt('p1'), projekt('p2'), projekt('p-fremd', 'privat')],
  listen: [
    { id: 'l-a', projektId: 'p1', titel: 'Vorne', sortOrder: 0 },
    { id: 'l-b', projektId: 'p1', titel: 'Hinten', sortOrder: 1 },
    { id: 'l-x', projektId: 'p2', titel: 'Anderes', sortOrder: 0 },
  ],
  tasks,
} as TasksState);

describe('Auswahl', () => {
  it('umschalten nimmt dazu und weg', () => {
    const s = auswahlUmschalten(new Set(), 'a');
    expect(Array.from(s)).toEqual(['a']);
    expect(auswahlUmschalten(s, 'a').size).toBe(0);
  });
  it('Bereich nimmt alles zwischen Anker und Ziel dazu (beide Richtungen), nichts fällt weg', () => {
    const r = ['a', 'b', 'c', 'd', 'e'];
    expect(Array.from(bereichWaehlen(r, new Set(['e']), 'b', 'd')).sort()).toEqual(['b', 'c', 'd', 'e']);
    expect(Array.from(bereichWaehlen(r, new Set(), 'd', 'b')).sort()).toEqual(['b', 'c', 'd']);
    expect(Array.from(bereichWaehlen(r, new Set(), null, 'c'))).toEqual(['c']);
    expect(Array.from(bereichWaehlen(r, new Set(), 'weg', 'c'))).toEqual(['c']);
  });
  it('bereinigen wirft Verschwundenes raus — und gibt dieselbe Menge zurück, wenn nichts fehlt', () => {
    const g = new Set(['a', 'b']);
    expect(auswahlBereinigen(g, new Set(['a', 'b', 'c']))).toBe(g);
    expect(Array.from(auswahlBereinigen(g, new Set(['b'])))).toEqual(['b']);
  });
  it('ausgewaehlte ohne Papierkorb, nurOberste ohne Kinder einer ebenfalls gewählten Aufgabe', () => {
    const s = stand([a('h'), a('u', { parentId: 'h' }), a('e', { parentId: 'u' }), a('w', { geloeschtAm: J })]);
    expect(ausgewaehlte(s, ['h', 'u', 'e', 'w']).map(t => t.id)).toEqual(['h', 'u', 'e']);
    expect(nurOberste(ausgewaehlte(s, ['h', 'e']), s.tasks).map(t => t.id)).toEqual(['h']);
    expect(nurOberste(ausgewaehlte(s, ['u', 'e']), s.tasks).map(t => t.id)).toEqual(['u']);
  });
});

describe('Erledigt', () => {
  it('erledigt die offenen, lässt erledigte stehen, überspringt abgebrochene; Rückgängig = alte Status-Felder', () => {
    const s = stand([a('1', { status: 'in-progress', statusId: 'st-eigen' }), a('2', { status: 'done', completedAt: T0 }), a('3', { status: 'cancelled' })]);
    const p = erledigtPlan(s, ['1', '2', '3'], J);
    expect(p.richtung).toBe('erledigen');
    expect(p.teile).toEqual([{ id: '1', teil: { status: 'done', statusId: undefined, completedAt: J }, alt: { status: 'in-progress', statusId: 'st-eigen', completedAt: undefined } }]);
    expect(p.uebersprungen.map(u => u.id)).toEqual(['3']);
    expect(p.text).toContain('1 Aufgabe erledigt');
    expect(p.text).toContain('1 übersprungen (abgebrochen)');
  });
  it('sind alle erledigt, gehen alle wieder auf offen', () => {
    const s = stand([a('1', { status: 'done', completedAt: T0 }), a('2', { status: 'done', completedAt: T0 })]);
    const p = erledigtPlan(s, ['1', '2'], J);
    expect(p.richtung).toBe('oeffnen');
    expect(p.teile.map(x => x.teil.status)).toEqual(['todo', 'todo']);
    expect(p.teile[0].alt).toEqual({ status: 'done', statusId: undefined, completedAt: T0 });
    expect(p.text).toBe('2 Aufgaben wieder offen');
  });
  it('nennt offene Unteraufgaben, die nicht mit ausgewählt sind', () => {
    const s = stand([a('h'), a('u1', { parentId: 'h' }), a('u2', { parentId: 'h', status: 'done' }), a('u3', { parentId: 'h' })]);
    expect(erledigtPlan(s, ['h', 'u3'], J).text).toContain('1 Unteraufgabe bleibt offen');
  });
});

describe('Datum', () => {
  it('setzt die Deadline, überspringt „Start danach“ und Unveränderte; null = ohne Datum', () => {
    const s = stand([a('1', { dueDate: '2026-12-20' }), a('2', { startDate: '2027-01-10' }), a('3', { dueDate: '2026-12-31' })]);
    const p = datumPlan(s, ['1', '2', '3'], '2026-12-31', 'Do 31.12.');
    expect(p.teile).toEqual([{ id: '1', teil: { dueDate: '2026-12-31' }, alt: { dueDate: '2026-12-20' } }]);
    expect(p.uebersprungen.map(u => [u.id, u.grund])).toEqual([['2', 'Start liegt danach']]);
    expect(p.text).toBe('1 Aufgabe fällig Do 31.12. · 1 übersprungen (Start liegt danach)');
    const ohne = datumPlan(s, ['1', '2'], null);
    expect(ohne.teile).toEqual([{ id: '1', teil: { dueDate: undefined }, alt: { dueDate: '2026-12-20' } }]);
    expect(ohne.text).toBe('1 Aufgabe ohne Datum');
  });
});

describe('Person', () => {
  it('setzt Zuständig, nimmt die Person aus den Beteiligten, überspringt „nur ich“ einer anderen Anlegerin', () => {
    const s = stand([
      a('1', { beteiligte: [B, 'person-c'] }),
      a('2', { sichtbarkeit: 'nur-ich', angelegtVon: A }),
      a('3', { assignee: B }),
      a('4', { beteiligte: [B] }),
    ]);
    const p = personPlan(s, ['1', '2', '3', '4'], B, 'Person B');
    expect(p.teile).toEqual([
      { id: '1', teil: { assignee: B, beteiligte: ['person-c'] }, alt: { assignee: A, beteiligte: [B, 'person-c'] } },
      { id: '4', teil: { assignee: B, beteiligte: undefined }, alt: { assignee: A, beteiligte: [B] } },
    ]);
    expect(p.uebersprungen.map(u => u.id)).toEqual(['2']);
    expect(p.text).toBe('2 Aufgaben → Person B · 1 übersprungen („nur ich“)');
  });
  it('„nur ich“ der gewählten Person selbst ist kein Problem', () => {
    const s = stand([a('2', { sichtbarkeit: 'nur-ich', angelegtVon: B, assignee: B })]);
    expect(personPlan(s, ['2'], B).teile).toEqual([]);
    expect(personPlan(s, ['2'], B).uebersprungen).toEqual([]);
  });
});

describe('Liste', () => {
  it('Ziele: Listen je Projekt des Space + Sonstige, ohne fremde Space, Papierkorb und Archiv', () => {
    const s = stand([]);
    s.projects.push({ ...projekt('p-weg'), geloeschtAm: J }, { ...projekt('p-alt'), archived: true });
    const z = listenZiele(s, 'kdv').map(x => x.id);
    expect(z).toEqual(['p1|l-a', 'p1|l-b', 'p1|', 'p2|l-x', 'p2|', `${sonstigeProjektId('kdv')}|`]);
  });
  it('legt die obersten ans Ende der Liste, der Teilbaum zieht mit; Unteraufgaben allein und fremde Space werden übersprungen', () => {
    const s = stand([
      a('1', { listeId: 'l-a' }), a('1u', { parentId: '1', listeId: 'l-a' }),
      a('2', { listeId: 'l-a', sortOrder: 1 }),
      a('x', { listeId: 'l-b' }),
      a('k', { parentId: 'x', listeId: 'l-b' }),
      a('f', { projectId: 'p-fremd', spaceId: 'privat' }),
    ]);
    const r = listePlan(s, ['1', '1u', '2', 'k', 'f'], { projektId: 'p2', listeId: 'l-x' }, J, 'Projekt p2 › Anderes');
    expect(r.verschoben).toBe(2);
    const nach = new Map(r.state!.tasks.map(t => [t.id, t]));
    expect([nach.get('1')!.listeId, nach.get('1')!.projectId, nach.get('1u')!.listeId, nach.get('2')!.listeId]).toEqual(['l-x', 'p2', 'l-x', 'l-x']);
    expect(nach.get('k')!.parentId).toBe('x');
    expect(r.uebersprungen.map(u => u.id).sort()).toEqual(['f', 'k']);
    expect(r.text).toMatch(/^2 Aufgaben verschoben nach „Projekt p2 › Anderes“ · 2 übersprungen/);
    // Rückgängig über die vorhandenen Zeilen-Änderungen: genau der alte Stand.
    const d = zeilenAenderungen(s, r.state!);
    const zurueck = new Map(d.rueck.map(z => [z.id, z.eintrag]));
    for (const t of s.tasks) if (zurueck.has(t.id)) expect(zurueck.get(t.id)).toEqual(t);
  });
  it('nichts bewegt (liegt schon dort) → kein neuer Stand', () => {
    const s = stand([a('1', { projectId: 'p2', listeId: 'l-x' })]);
    const r = listePlan(s, ['1'], { projektId: 'p2', listeId: 'l-x' }, J);
    expect(r.state).toBeNull();
    expect(r.verschoben).toBe(0);
  });
});

describe('Papierkorb', () => {
  it('nimmt die obersten, zählt mitgehende Unteraufgaben, lässt laufende Serien-Instanzen aus; die Rückfrage nennt Umfang und Frist', () => {
    const s = stand([
      a('1'), a('1u', { parentId: '1' }), a('1e', { parentId: '1u' }),
      a('2'),
      a('s', { dueDate: '2026-12-28', wiederholung: { regel: 'woechentlich' } as unknown as Task['wiederholung'] }),
    ]);
    const p = papierkorbPlan(s, ['1', '1e', '2', 's'], 3);
    expect(p.ids).toEqual(['1', '2']);
    expect(p.unteraufgaben).toBe(2);
    expect(p.uebersprungen.map(u => u.id)).toEqual(['s']);
    expect(p.frage.titel).toBe('2 Aufgaben in den Papierkorb legen?');
    expect(p.frage.text).toContain('Es geht mit: 2 Aufgaben, 2 Unteraufgaben, 3 Dateien.');
    expect(p.frage.text).toContain(`${PAPIERKORB_TAGE} Tage`);
    expect(p.frage.text).toContain('Nicht dabei:');
    expect(p.text).toBe('2 Aufgaben im Papierkorb (mit 2 Unteraufgaben) · 1 übersprungen (Serie — einzeln löschen (überspringen oder beenden))');
  });
  it('eine beendete Serie oder eine erledigte Instanz geht normal mit', () => {
    const s = stand([a('s', { dueDate: '2026-12-28', wiederholung: { regel: 'woechentlich', serieBeendet: true } as unknown as Task['wiederholung'] }), a('d', { status: 'done', dueDate: '2026-12-01', wiederholung: { regel: 'woechentlich' } as unknown as Task['wiederholung'] })]);
    expect(papierkorbPlan(s, ['s', 'd']).ids).toEqual(['s', 'd']);
  });
});

describe('Hinweistext', () => {
  it('nennt die Zahl und den häufigsten Grund', () => {
    expect(uebersprungenText([])).toBe('');
    expect(uebersprungenText([{ id: '1', titel: 'x', grund: 'A' }, { id: '2', titel: 'y', grund: 'B' }, { id: '3', titel: 'z', grund: 'B' }])).toBe(' · 3 übersprungen (B)');
  });
});
