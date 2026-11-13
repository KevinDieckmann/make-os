// ─── Aufgaben: Sicht eines OPERATIVEN Team-Kontos (rein, 13.11. — Team-Freigaben) ─────────────────────────────────────────────────────
// Regel (Kevin: Freigabe je Projekt): ein operatives Konto sieht NUR Projekte, die für es freigegeben sind (`Project.freigabe` enthält
// seinen Speichernamen) UND im Space einer freigegebenen Gesellschaft liegen (Mandanten-Space `m-…` nur über die Projekt-Freigabe) —
// `projektFrei` in lib/zugang/freigabe.ts. Dazu deren Listen, Aufgaben samt Unteraufgaben (Projekt der Hauptaufgabe), eigene Status nur der
// Spaces dieser Projekte. Keine „Sonstige“ (ohne Projekt gibt es keine Freigabe), keine Vorlagen, keine Gruppen fremder Projekte.
// „Nur ich“ anderer, Papierkorb und Privat entscheidet die vorhandene Sicht davor (./sicht.ts) — dieser Filter kommt NACH ihr.

import type { Task, TasksState } from '@/types/tasks';
import { projektFrei, type Freigabe } from '@/lib/zugang/freigabe';

type AufgabeKern = Pick<Task, 'id' | 'projectId' | 'parentId'>;

/** Projekt der Hauptaufgabe (Unteraufgaben erben ihren Ort). Kreisfest. */
export function wurzelProjekt(t: AufgabeKern, nachId: ReadonlyMap<string, AufgabeKern>): string {
  let a = t;
  const gesehen = new Set<string>();
  for (let n = 0; a.parentId && n < 64 && !gesehen.has(a.parentId); n++) {
    gesehen.add(a.parentId);
    const e = nachId.get(a.parentId);
    if (!e) break;
    a = e;
  }
  return a.projectId;
}

/** Kennungen der freigegebenen Projekte dieses Kontos im Bestand. */
export function freieProjekte(state: Pick<TasksState, 'projects'>, person: string, f: Freigabe): Set<string> {
  return new Set(state.projects.filter(p => projektFrei(p, person, f)).map(p => p.id));
}

/** Liegt die Aufgabe (über ihre Hauptaufgabe) in einem freigegebenen Projekt? */
export function aufgabeFrei(t: AufgabeKern, frei: ReadonlySet<string>, nachId: ReadonlyMap<string, AufgabeKern>): boolean {
  return frei.has(t.projectId) && frei.has(wurzelProjekt(t, nachId));
}

/** Der Bestand nur mit dem, was für dieses operative Konto freigegeben ist (rein; dieselben Objekte, Stände bleiben gleich). */
export function nurFreigegeben<T extends TasksState>(state: T, person: string, f: Freigabe): T {
  const frei = freieProjekte(state, person, f);
  const nachId = new Map(state.tasks.map(t => [t.id, t]));
  const spaces = new Set(state.projects.filter(p => frei.has(p.id)).map(p => p.spaceId).filter((s): s is string => !!s));
  return {
    ...state,
    projects: state.projects.filter(p => frei.has(p.id)),
    tasks: state.tasks.filter(t => aufgabeFrei(t, frei, nachId)),
    ...(state.listen ? { listen: state.listen.filter(l => frei.has(l.projektId)) } : {}),
    ...(state.statusEigen ? { statusEigen: state.statusEigen.filter(s => spaces.has(s.spaceId)) } : {}),
    ...(state.vorlagen ? { vorlagen: [] } : {}),
    ...(state.gruppen ? { gruppen: state.gruppen.filter(g => frei.has(g.projektId)) } : {}),
  };
}

/** Spaces, die das Konto überhaupt sieht: nur die der freigegebenen Projekte. */
export const spacesFreigegeben = <S extends { id: string }>(spaces: readonly S[], state: Pick<TasksState, 'projects'>): S[] => {
  const ids = new Set(state.projects.map(p => p.spaceId).filter(Boolean));
  return spaces.filter(s => ids.has(s.id));
};
