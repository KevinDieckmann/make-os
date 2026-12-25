// ─── MAKE OS — Massenbearbeitung der Aufgaben (rein, 25.12., Kevin: „wie Linear: mehrere auswählen und auf einmal ändern“) ───
// Hier stehen nur die Regeln — welche Aufgaben eine Aktion trifft, welche sie überspringt und warum, und was als Hinweis
// erscheint. Geschrieben wird in der Oberfläche (components/os/aufgaben/Auswahl.tsx › MassenLeiste) über die VORHANDENEN
// Wege des Aufgaben-Kontexts: Felder als Einzeländerungen (`UPDATE_TASK`, Stand/409 je Zeile), Listen über `ablegen`
// (lib/aufgaben/ziehen.ts) + `zeilenAenderungen` → `ZEILEN_SETZEN`, Papierkorb über `DELETE_TASK` (zurück: `WIEDERHERSTELLEN`).
// EIN „Rückgängig“ je Aktion stellt die alten Werte wieder her. Der Server prüft wie immer (Personen, Start ≤ Deadline, Ort,
// Massen-Wache ab MASSEN_GRENZE Erledigungen fragt der Kontext selbst nach). Test: tests/aufgaben-massen.test.ts.
//
// Was übersprungen wird (statt einer Ablehnung durch den Server, die die Zeile mit Grund stehen ließe):
//   · Datum: der Start liegt nach dem neuen Datum.
//   · Person: „nur ich“-Aufgaben (sie nennen nie eine andere Person).
//   · Erledigt: abgebrochene Aufgaben (bleiben abgebrochen).
//   · Liste: Unteraufgaben (sie ziehen mit ihrer Aufgabe um), Aufgaben eines anderen Space, alles, was `ablegen` ablehnt.
//   · Papierkorb: offene Instanzen einer laufenden Serie (dort fragt die Zeile: überspringen oder Serie beenden), Unteraufgaben
//     einer ebenfalls ausgewählten Aufgabe (gehen mit ihr).

import type { Task, TasksState } from '@/types/tasks';
import type { Owner } from '@/types/common';
import { istOffen, sonstigeProjektId } from './struktur';
import { nachfahrenIn, nachIdKarte, vorfahren } from './ebenen';
import { serieLaeuft } from './serie';
import { imPapierkorb, PAPIERKORB_TAGE } from './papierkorb';
import { ablegen } from './ziehen';
import { istFehler } from './umwandeln';

export type MassenAktion =
  | { art: 'erledigt' }
  | { art: 'datum'; tag: string | null }
  | { art: 'person'; person: string }
  | { art: 'liste'; projektId: string; listeId: string | null }
  | { art: 'papierkorb' };

export interface Uebersprungen { id: string; titel: string; grund: string }
/** Eine Einzeländerung samt den alten Werten (undefined = Feld fehlte) — für „Rückgängig“. */
export interface MassenTeil { id: string; teil: Partial<Task>; alt: Partial<Task> }
export interface FeldPlan { teile: MassenTeil[]; uebersprungen: Uebersprungen[]; text: string }

const zahl = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`;
const kurz = (t: string, n = 40) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const alteWerte = (t: Task, teil: Partial<Task>): Partial<Task> =>
  Object.fromEntries(Object.keys(teil).map(k => [k, (t as unknown as Record<string, unknown>)[k]])) as Partial<Task>;

// ── Auswahl ─────────────────────────────────────────────────────────────────────

/** Eine Aufgabe dazu- oder wegnehmen (neue Menge). */
export function auswahlUmschalten(gewaehlt: ReadonlySet<string>, id: string): Set<string> {
  const n = new Set(gewaehlt);
  if (n.has(id)) n.delete(id); else n.add(id);
  return n;
}

/**
 * Bereich wählen (Umschalt-Klick): alle Zeilen zwischen `anker` und `bis` in der sichtbaren Reihe kommen DAZU (nichts fällt weg).
 * Ohne gültigen Anker nur `bis`.
 */
export function bereichWaehlen(reihe: readonly string[], gewaehlt: ReadonlySet<string>, anker: string | null | undefined, bis: string): Set<string> {
  const n = new Set(gewaehlt);
  const a = anker ? reihe.indexOf(anker) : -1;
  const b = reihe.indexOf(bis);
  if (a < 0 || b < 0) { n.add(bis); return n; }
  for (let i = Math.min(a, b); i <= Math.max(a, b); i++) n.add(reihe[i]);
  return n;
}

/** Nur noch, was es gibt (gelöscht, gefiltert, anderswo erledigt → fällt aus der Auswahl). Gleiche Menge zurück, wenn nichts fehlt. */
export function auswahlBereinigen(gewaehlt: ReadonlySet<string>, vorhanden: ReadonlySet<string>): ReadonlySet<string> {
  let fehlt = false;
  gewaehlt.forEach(id => { if (!vorhanden.has(id)) fehlt = true; });
  if (!fehlt) return gewaehlt;
  return new Set(Array.from(gewaehlt).filter(id => vorhanden.has(id)));
}

/** Die ausgewählten Aufgaben, die es (sichtbar, nicht im Papierkorb) gibt — in der Reihenfolge des Bestands. */
export function ausgewaehlte(state: Pick<TasksState, 'tasks'>, ids: Iterable<string>): Task[] {
  const s = new Set(ids);
  return state.tasks.filter(t => s.has(t.id) && !imPapierkorb(t));
}

/** Nur die obersten: eine Aufgabe, deren Vorfahre auch ausgewählt ist, geht ohnehin mit ihm. */
export function nurOberste(auswahl: readonly Task[], alle: readonly Task[]): Task[] {
  const ids = new Set(auswahl.map(t => t.id));
  const nachId = nachIdKarte(alle);
  return auswahl.filter(t => !vorfahren(t, nachId).some(v => ids.has(v.id)));
}

// ── Felder ──────────────────────────────────────────────────────────────────────

/**
 * Erledigt umschalten: Sind ALLE ausgewählten erledigt, gehen sie wieder auf „offen“; sonst werden die offenen erledigt
 * (die schon erledigten bleiben, wie sie sind). Offene Unteraufgaben, die nicht ausgewählt sind, bleiben offen — der Hinweis sagt es.
 */
export function erledigtPlan(state: Pick<TasksState, 'tasks'>, ids: Iterable<string>, jetzt: string): FeldPlan & { richtung: 'erledigen' | 'oeffnen' } {
  const auswahl = ausgewaehlte(state, ids);
  const uebersprungen: Uebersprungen[] = [];
  const alleErledigt = auswahl.length > 0 && auswahl.every(t => t.status === 'done');
  const teile: MassenTeil[] = [];
  if (alleErledigt) {
    for (const t of auswahl) {
      const teil: Partial<Task> = { status: 'todo', statusId: undefined, completedAt: undefined };
      teile.push({ id: t.id, teil, alt: alteWerte(t, teil) });
    }
    return { richtung: 'oeffnen', teile, uebersprungen, text: `${zahl(teile.length, 'Aufgabe', 'Aufgaben')} wieder offen` };
  }
  const gewaehlt = new Set(auswahl.map(t => t.id));
  let offenBleiben = 0;
  for (const t of auswahl) {
    if (t.status === 'cancelled') { uebersprungen.push({ id: t.id, titel: t.title, grund: 'abgebrochen' }); continue; }
    if (!istOffen(t)) continue;
    const teil: Partial<Task> = { status: 'done', statusId: undefined, completedAt: jetzt };
    teile.push({ id: t.id, teil, alt: alteWerte(t, teil) });
    offenBleiben += nachfahrenIn(t.id, state.tasks).filter(u => istOffen(u) && !imPapierkorb(u) && !gewaehlt.has(u.id)).length;
  }
  const rest = offenBleiben ? ` — ${zahl(offenBleiben, 'Unteraufgabe bleibt', 'Unteraufgaben bleiben')} offen` : '';
  return { richtung: 'erledigen', teile, uebersprungen, text: `${zahl(teile.length, 'Aufgabe', 'Aufgaben')} erledigt${rest}${uebersprungenText(uebersprungen)}` };
}

/** Deadline für alle setzen (`null` = ohne Datum). Übersprungen: Start liegt nach dem neuen Tag. */
export function datumPlan(state: Pick<TasksState, 'tasks'>, ids: Iterable<string>, tag: string | null, anzeige?: string): FeldPlan {
  const uebersprungen: Uebersprungen[] = [];
  const teile: MassenTeil[] = [];
  for (const t of ausgewaehlte(state, ids)) {
    if ((t.dueDate ?? null) === tag) continue;
    if (tag && t.startDate && t.startDate > tag) { uebersprungen.push({ id: t.id, titel: t.title, grund: 'Start liegt danach' }); continue; }
    const teil: Partial<Task> = { dueDate: tag ?? undefined };
    teile.push({ id: t.id, teil, alt: alteWerte(t, teil) });
  }
  const ziel = tag ? `fällig ${anzeige ?? tag}` : 'ohne Datum';
  return { teile, uebersprungen, text: `${zahl(teile.length, 'Aufgabe', 'Aufgaben')} ${ziel}${uebersprungenText(uebersprungen)}` };
}

/**
 * Zuständig für alle setzen. „Nur ich“-Aufgaben bleiben bei ihrer Anlegerin (übersprungen, außer sie ist die gewählte Person).
 * Wer zuständig wird, steht nicht mehr zusätzlich unter „Beteiligte“.
 */
export function personPlan(state: Pick<TasksState, 'tasks'>, ids: Iterable<string>, person: string, name?: string): FeldPlan {
  const uebersprungen: Uebersprungen[] = [];
  const teile: MassenTeil[] = [];
  for (const t of ausgewaehlte(state, ids)) {
    if (t.assignee === person) continue;
    if (t.sichtbarkeit === 'nur-ich' && (t.angelegtVon ?? t.assignee) !== person) { uebersprungen.push({ id: t.id, titel: t.title, grund: '„nur ich“' }); continue; }
    const teil: Partial<Task> = { assignee: person as Owner };
    if (t.beteiligte?.includes(person)) { const rest = t.beteiligte.filter(b => b !== person); teil.beteiligte = rest.length ? rest : undefined; }
    teile.push({ id: t.id, teil, alt: alteWerte(t, teil) });
  }
  return { teile, uebersprungen, text: `${zahl(teile.length, 'Aufgabe', 'Aufgaben')} → ${name ?? person}${uebersprungenText(uebersprungen)}` };
}

// ── Liste ───────────────────────────────────────────────────────────────────────

/** Die Ziele für „Liste“: jedes Projekt des Space (ohne Papierkorb/Archiv) mit seinen Listen und „Sonstige“, dazu „Sonstige“ ohne Projekt. */
export function listenZiele(state: Pick<TasksState, 'projects' | 'listen'>, spaceId: string): { id: string; label: string; projektId: string; listeId: string | null; punkt?: string }[] {
  const ziele: { id: string; label: string; projektId: string; listeId: string | null; punkt?: string }[] = [];
  const projekte = state.projects.filter(p => p.spaceId === spaceId && !p.archived && !p.geloeschtAm && !p.archiviertAm);
  for (const p of projekte) {
    const listen = (state.listen ?? []).filter(l => l.projektId === p.id && !l.archiviert).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    for (const l of listen) ziele.push({ id: `${p.id}|${l.id}`, label: `${p.title} › ${l.titel}`, projektId: p.id, listeId: l.id, punkt: l.farbe ?? p.color });
    ziele.push({ id: `${p.id}|`, label: `${p.title} › Sonstige`, projektId: p.id, listeId: null, punkt: p.color });
  }
  const ohne = sonstigeProjektId(spaceId);
  ziele.push({ id: `${ohne}|`, label: 'Ohne Projekt › Sonstige', projektId: ohne, listeId: null });
  return ziele;
}

/**
 * Alle (obersten) ausgewählten Aufgaben ans Ende einer Liste legen — nacheinander über `ablegen`, der Teilbaum zieht mit.
 * Liefert den neuen Stand (für `zeilenAenderungen`) — oder `null`, wenn nichts bewegt wurde.
 */
export function listePlan(state: TasksState, ids: Iterable<string>, ziel: { projektId: string; listeId: string | null }, jetzt: string, zielName?: string): { state: TasksState | null; verschoben: number; uebersprungen: Uebersprungen[]; text: string } {
  const auswahl = ausgewaehlte(state, ids);
  const oberste = new Set(nurOberste(auswahl, state.tasks).map(t => t.id));
  const uebersprungen: Uebersprungen[] = [];
  let stand = state;
  let verschoben = 0;
  for (const t of auswahl) {
    if (!oberste.has(t.id)) continue;
    if (t.parentId && state.tasks.some(x => x.id === t.parentId && !imPapierkorb(x))) { uebersprungen.push({ id: t.id, titel: t.title, grund: 'Unteraufgabe — zieht mit ihrer Aufgabe um' }); continue; }
    const r = ablegen(stand, t.id, { art: 'liste', projektId: ziel.projektId, listeId: ziel.listeId }, jetzt);
    if (istFehler(r)) { if (r.fehler) uebersprungen.push({ id: t.id, titel: t.title, grund: r.fehler }); continue; }
    stand = r.state;
    verschoben++;
  }
  const wohin = zielName ? ` nach „${kurz(zielName, 50)}“` : '';
  return { state: verschoben ? stand : null, verschoben, uebersprungen, text: `${zahl(verschoben, 'Aufgabe', 'Aufgaben')} verschoben${wohin}${uebersprungenText(uebersprungen)}` };
}

// ── Papierkorb ──────────────────────────────────────────────────────────────────

/**
 * Was in den Papierkorb geht: die obersten Ausgewählten (Unteraufgaben gehen mit), ohne laufende Serien-Instanzen. Die Rückfrage
 * nennt den Umfang (Aufgaben, mitgehende Unteraufgaben, optional Dateien) und die Frist.
 */
export function papierkorbPlan(state: Pick<TasksState, 'tasks'>, ids: Iterable<string>, dateien?: number): { ids: string[]; unteraufgaben: number; uebersprungen: Uebersprungen[]; frage: { titel: string; text: string }; text: string } {
  const auswahl = ausgewaehlte(state, ids);
  const uebersprungen: Uebersprungen[] = [];
  const weg: string[] = [];
  for (const t of nurOberste(auswahl, state.tasks)) {
    if (serieLaeuft(t) && !t.parentId && istOffen(t) && !!t.dueDate) { uebersprungen.push({ id: t.id, titel: t.title, grund: 'Serie — einzeln löschen (überspringen oder beenden)' }); continue; }
    weg.push(t.id);
  }
  const mit = new Set<string>();
  const wegSet = new Set(weg);
  for (const id of weg) for (const u of nachfahrenIn(id, state.tasks)) if (!imPapierkorb(u) && !wegSet.has(u.id)) mit.add(u.id);
  const umfang = [zahl(weg.length, 'Aufgabe', 'Aufgaben'), mit.size ? zahl(mit.size, 'Unteraufgabe', 'Unteraufgaben') : '', dateien ? zahl(dateien, 'Datei', 'Dateien') : ''].filter(Boolean).join(', ');
  const nicht = uebersprungen.length ? `\n\nNicht dabei: ${uebersprungen.slice(0, 3).map(u => `„${kurz(u.titel, 30)}“`).join(', ')}${uebersprungen.length > 3 ? ' …' : ''} (laufende Serie — einzeln löschen).` : '';
  return {
    ids: weg, unteraufgaben: mit.size, uebersprungen,
    frage: { titel: `${zahl(weg.length, 'Aufgabe', 'Aufgaben')} in den Papierkorb legen?`, text: `Es geht mit: ${umfang}. Notizen, Felder und Dateien bleiben an den Aufgaben. ${PAPIERKORB_TAGE} Tage lang unter Aufgaben › Archiv › Papierkorb wiederherstellbar.${nicht}` },
    text: `${zahl(weg.length, 'Aufgabe', 'Aufgaben')} im Papierkorb${mit.size ? ` (mit ${zahl(mit.size, 'Unteraufgabe', 'Unteraufgaben')})` : ''}${uebersprungenText(uebersprungen)}`,
  };
}

/** „ · 2 übersprungen (Start liegt danach)“ — der häufigste Grund in Klammern. */
export function uebersprungenText(u: readonly Uebersprungen[]): string {
  if (!u.length) return '';
  const je = new Map<string, number>();
  for (const x of u) je.set(x.grund, (je.get(x.grund) ?? 0) + 1);
  const haeufigst = Array.from(je.entries()).sort((a, b) => b[1] - a[1])[0][0];
  return ` · ${u.length} übersprungen (${haeufigst})`;
}
