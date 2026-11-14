// Team-Konten (14.11., N4): Verbindungsprüfung „zuständig unbekannt“ — lib/crm/verbindungen-team.ts.
// Wächter: ein Team-Konto ist ein gültiger Zuständiger (nie als unbekannt gemeldet, nie umgesetzt); ein gelöschtes Konto wird gemeldet und
// nur in genau diesem Feld auf die/den Verantwortliche(n) Sales gesetzt; ohne Konten-Liste prüft die Regel nicht; zweimal = einmal.
import { describe, it, expect } from 'vitest';
import { teamZustaendigPruefen, teamZustaendigReparieren, gueltigeZustaendige } from '../lib/crm/verbindungen-team';
import { verantwortlich, BEIDE } from '../lib/crm/team';

const stand = (konten: string[] | null) => ({
  kontakte: [{ id: 'c-1', besitzer: 'teamkonto' }, { id: 'c-2', besitzer: 'geloescht' }, { id: 'c-3' }, { id: 'c-4', besitzer: BEIDE }],
  chancen: [{ id: 'd-1', besitzer: 'Geloescht ', geaendert: '2026-11-01' }, { id: 'd-2', besitzer: verantwortlich('sales') }],
  followups: [{ id: 'fu-1', zustaendig: 'teamkonto' }, { id: 'fu-2', zustaendig: 'geloescht' }],
  konten,
});

describe('Verbindungsprüfung — zuständig unbekannt', () => {
  it('meldet nur gesetzte, unbekannte Werte; Team-Konten, „beide“ und leer zählen nie', () => {
    const gemeldet: string[] = [];
    teamZustaendigPruefen(stand(['teamkonto']), (_, id) => gemeldet.push(id));
    expect(gemeldet).toEqual(['c-2', 'd-1', 'fu-2']);
    expect(gueltigeZustaendige(['TeamKonto']).has('teamkonto')).toBe(true);
  });
  it('ohne Konten-Liste wird nicht geprüft (kein Fehlalarm, wenn die Konten nicht lesbar sind)', () => {
    const gemeldet: string[] = [];
    teamZustaendigPruefen(stand(null), (_, id) => gemeldet.push(id));
    expect(gemeldet).toEqual([]);
    expect(teamZustaendigReparieren(stand(null), new Set(['zustaendig-unbekannt'])).aenderungen).toEqual([]);
  });
  it('Reparieren setzt nur das Feld auf die Verantwortliche Sales, Team-Konten bleiben, zweimal ändert nichts mehr', () => {
    const s = stand(['teamkonto']);
    const r = teamZustaendigReparieren(s, new Set(['zustaendig-unbekannt']));
    const ziel = verantwortlich('sales');
    expect(r.kontakte.map(k => k.besitzer)).toEqual(['teamkonto', ziel, undefined, BEIDE]);
    expect(r.chancen[0]).toEqual({ id: 'd-1', besitzer: ziel, geaendert: '2026-11-01' });
    expect(r.chancen[1]).toBe(s.chancen[1]);
    expect(r.followups.map(f => f.zustaendig)).toEqual(['teamkonto', ziel]);
    expect(r.aenderungen.map(a => [a.speicher, a.anzahl])).toEqual([['kontakte', 1], ['crm', 2]]);
    expect(teamZustaendigReparieren({ ...r, konten: ['teamkonto'] }, new Set(['zustaendig-unbekannt'])).aenderungen).toEqual([]);
  });
  it('ohne gewählten Befund wird nichts angefasst', () => {
    expect(teamZustaendigReparieren(stand(['teamkonto']), new Set(['familie-tag-mensch-tot'])).aenderungen).toEqual([]);
  });
});
