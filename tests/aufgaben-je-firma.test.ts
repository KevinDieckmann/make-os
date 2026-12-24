// Aufgaben je Firma (24.12.): Register-Spaces, Lage je Firma, Filter je Person, Datums-Schnellwahl.
import { describe, it, expect } from 'vitest';
import { alleSpaces, registerSpaces, istSpaceId, bereichVonSpace, passtFilter, FILTER_STANDARD, uebernehmen } from '@/lib/aufgaben/struktur';
import { firmenLage, datumSchnellwahl } from '@/lib/aufgaben/firmen-lage';
import { taskSauber } from '@/lib/aufgaben/saeubern';
import { adresseLesen, aufgabenLink } from '@/lib/aufgaben/adresse';
import type { Task } from '@/types/tasks';

const G = 'g-0a1b2c3d-aaaa';
// Personen-Speichernamen sind je Instanz frei (keine festen Namen) — im Test erfundene.
const t = (x: Omit<Partial<Task>, 'assignee'> & { id: string; assignee?: string }): Task => ({ projectId: 'p', title: x.id, status: 'todo', priority: 'medium', assignee: 'anna', tags: [], subTasks: [], dependencies: [], sortOrder: 0, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z', spaceId: 'kdv', ...x } as Task);

describe('Register-Gesellschaften als Spaces', () => {
  it('g-… ist eine gültige Space-Kennung im Business', () => {
    expect(istSpaceId(G)).toBe(true);
    expect(bereichVonSpace(G)).toBe('business');
    expect(istSpaceId('g-')).toBe(false);
  });
  it('aktive vorn, ruhende/aufgelöste und verwaiste ins Archiv, Papierkorb ohne Aufgaben weg', () => {
    const s = registerSpaces([
      { id: 'g-zzzz-1111', name: 'Zeta' }, { id: G, name: 'Alpha' }, { id: 'g-ruhe-2222', name: 'Ruhig', status: 'ruhend' },
      { id: 'g-korb-3333', name: 'Weg', geloeschtAm: '2026-12-01' }, { id: 'kdv', name: 'fest' },
    ], ['g-alt0-4444']);
    expect(s.map(x => [x.id, !!x.archiv])).toEqual([[G, false], ['g-zzzz-1111', false], ['g-alt0-4444', true], ['g-ruhe-2222', true]]);
    expect(s.every(x => x.art === 'firma' && x.bereich === 'business' && x.quelle === 'register')).toBe(true);
  });
  it('alleSpaces hängt sie zwischen festen Spaces und Mandanten ein — ohne Register unverändert', () => {
    const ohne = alleSpaces({ firmen: [{ id: 'f-a', name: 'A' }], mandate: [{ id: 'm1', firmaId: 'f-a', status: 'aktiv' }] });
    const mit = alleSpaces({ firmen: [{ id: 'f-a', name: 'A' }], mandate: [{ id: 'm1', firmaId: 'f-a', status: 'aktiv' }] }, [], [{ id: G, name: 'Alpha' }]);
    expect(mit.length).toBe(ohne.length + 1);
    expect(mit.findIndex(x => x.id === G)).toBeLessThan(mit.findIndex(x => x.id === 'm-f-a'));
  });
  it('Säuberung und Übernahme behalten den Space einer Register-Gesellschaft (kein Umzug nach kdv)', () => {
    expect(taskSauber(t({ id: 'a', spaceId: G }))?.spaceId).toBe(G);
    const u = uebernehmen({ projects: [{ id: 'p', title: 'P', color: '#fff', spaceId: G } as never], tasks: [t({ id: 'a', spaceId: G })], listen: [], statusEigen: [], gruppen: [], vorlagen: [] });
    expect(u.state.tasks[0].spaceId).toBe(G);
    expect(u.state.projects[0].spaceId).toBe(G);
  });
  it('Adresse ?s=g-… öffnet den Space', () => {
    const a = adresseLesen(new URLSearchParams(`s=${G}`));
    expect(a).toMatchObject({ ansicht: 'space', s: G });
    expect(aufgabenLink({ ansicht: 'space', s: G })).toContain(`s=${G}`);
  });
});

describe('Lage je Firma', () => {
  const heute = '2026-12-24';
  const tasks = [
    t({ id: '1', dueDate: '2026-12-20' }), // überfällig, anna
    t({ id: '2', dueDate: '2026-12-24', assignee: 'ben', priority: 'critical' }), // heute + bald
    t({ id: '3', dueDate: '2026-12-31', assignee: 'ben' }), // bald (7 Tage)
    t({ id: '4', dueDate: '2027-01-05' }),
    t({ id: '5', assignee: 'team-x' }), // ohne Zuständige aus dem Haushalt, ohne Datum
    t({ id: '6', status: 'done', dueDate: '2026-12-01' }),
    t({ id: '7', spaceId: 'ug', dueDate: '2026-12-01' }),
    t({ id: '8', dueDate: '2026-12-01', abhaengigVon: ['4'] }), // wartet → nicht überfällig
  ];
  it('zählt offen, überfällig, heute, 7 Tage, kritisch, je Person', () => {
    const l = firmenLage(tasks, 'kdv', heute, ['anna', 'ben']);
    expect(l).toMatchObject({ offen: 6, ueberfaellig: 1, heute: 1, bald: 2, wartet: 1, kritisch: 1, ohneDatum: 1, ohneZustaendig: 1 });
    expect(l.jePerson).toEqual([{ person: 'anna', offen: 3, ueberfaellig: 1, bald: 0 }, { person: 'ben', offen: 2, ueberfaellig: 0, bald: 2 }]);
  });
  it('Filter je Person und „ohne Zuständige“', () => {
    const f = { ...FILTER_STANDARD, person: 'ben' };
    expect(tasks.filter(x => x.spaceId === 'kdv' && passtFilter(x, f, heute)).map(x => x.id)).toEqual(['2', '3']);
    const o = { ...FILTER_STANDARD, person: '', personen: ['anna', 'ben'] };
    expect(tasks.filter(x => x.spaceId === 'kdv' && passtFilter(x, o, heute)).map(x => x.id)).toEqual(['5']);
  });
});

describe('Datums-Schnellwahl', () => {
  it('Donnerstag: Morgen = Freitag fällt zusammen', () => {
    expect(datumSchnellwahl('2026-12-24').map(e => [e.id, e.tag])).toEqual([['heute', '2026-12-24'], ['morgen', '2026-12-25'], ['naechste-woche', '2026-12-28'], ['zwei-wochen', '2027-01-07']]);
  });
  it('Freitag: „Freitag“ ist der nächste, Montag nächste Woche', () => {
    const l = Object.fromEntries(datumSchnellwahl('2026-12-25').map(e => [e.id, e.tag]));
    expect(l).toEqual({ heute: '2026-12-25', morgen: '2026-12-26', freitag: '2027-01-01', 'naechste-woche': '2026-12-28', 'zwei-wochen': '2027-01-08' });
  });
  it('Montag: nächste Woche ist der Montag darauf, über den Jahreswechsel', () => {
    const l = Object.fromEntries(datumSchnellwahl('2026-12-28').map(e => [e.id, e.tag]));
    expect(l.freitag).toBe('2027-01-01');
    expect(l['naechste-woche']).toBe('2027-01-04');
  });
});
