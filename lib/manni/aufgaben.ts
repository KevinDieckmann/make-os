// ─── Manni: Aufgaben lesen und ändern (13.12., Vision Control Paket A2) ─────────────────────────────────────────────────────────────
// Rein und getestet (tests/manni-aufgaben.test.ts). Die Werkzeuge `aufgaben_lage` und `aufgabe_aendern` (lib/manni/aufgaben-werkzeuge.ts)
// rechnen hier, gelesen wird nur über `ladeAufgabenSicht(person)` (Sichtfilter „nur ich“, ohne Papierkorb), geschrieben nur über
// `aufgabeZoeAendern` → `aufgabenAendern` (Stand je Zeile, 409). Regel: EIGENE Aufgaben ändert Manni direkt; die einer anderen Person nur
// mit `fremd: true` — das macht den Aufruf freigabepflichtig (Stapel, ein Klick der Person).

import type { Task, TaskStatus } from '@/types/tasks';
import { bereichVonSpace } from '@/lib/aufgaben/struktur';

export type Bereich = 'privat' | 'business';

const OFFEN = (t: Task) => t.status !== 'done' && t.status !== 'cancelled';
const PRIO_RANG: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const PRIO_NAME: Record<string, string> = { critical: 'kritisch', high: 'hoch', medium: 'mittel', low: 'niedrig' };
const STATUS_NAME: Record<TaskStatus, string> = { backlog: 'offen', todo: 'offen', 'in-progress': 'in Arbeit', blocked: 'wartend', done: 'erledigt', cancelled: 'abgebrochen' };

/** Gehört die Aufgabe der Person (zuständig sie selbst oder beide)? Nur dann ändert Manni sie ohne Freigabe. */
export function istEigene(t: Pick<Task, 'assignee'>, person: string): boolean {
  const a = String(t.assignee ?? '');
  return !a || a === person || a === 'both';
}

const kurz = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const tageZwischen = (von: string, bis: string) => Math.round((Date.parse(`${bis}T12:00:00Z`) - Date.parse(`${von}T12:00:00Z`)) / 86_400_000);
const montagNach = (heute: string) => {
  const d = new Date(`${heute}T12:00:00Z`);
  const bisSonntag = (7 - d.getUTCDay()) % 7;
  return new Date(d.getTime() + bisSonntag * 86_400_000).toISOString().slice(0, 10);
};

export interface LageEingabe {
  tasks: readonly Task[];
  projekte?: readonly { id: string; title?: string; name?: string }[];
  heute: string;
  person: string;
  bereich?: Bereich | null;
  /** nur eigene (zuständig die Person oder beide) */
  nurEigene?: boolean;
  /** Freitext: Titel, Beschreibung, Projekt */
  suche?: string;
  /** höchstens so viele Zeilen je Block (Rest gezählt, nie still weg) */
  max?: number;
  /** 24.12.: Spaces der Sicht mit Namen — je Zeile steht dann der Space/die Gesellschaft (unbekannte g-… als „Gesellschaft“). */
  spaces?: readonly { id: string; label: string }[];
  /** 24.12.: nur Aufgaben dieses Space (z. B. die Gesellschaft g-…). */
  nurSpace?: string;
}

/** Die Lage der offenen Aufgaben als Text: überfällig · heute · diese Woche · ohne Datum (wichtigste), je mit Kennung. */
export function aufgabenLage(e: LageEingabe): string {
  const max = Math.max(1, Math.min(e.max ?? 12, 40));
  const spaceNamen = new Map((e.spaces ?? []).map(x => [x.id, x.label]));
  const spaceWort = (id: string) => kurz(spaceNamen.get(id) ?? (id.startsWith('g-') ? 'Gesellschaft' : id.startsWith('m-') ? 'Kunden-Space' : id), 50);
  const ort = e.nurSpace ? ` in ${spaceWort(e.nurSpace)}` : '';
  const projekt = new Map((e.projekte ?? []).map(p => [p.id, String(p.title ?? p.name ?? '')]));
  const such = (e.suche ?? '').trim().toLowerCase();
  const offen = e.tasks.filter(t => OFFEN(t)
    && (!e.bereich || bereichVonSpace(t.spaceId ?? (t.space === 'privat' ? 'privat' : undefined)) === e.bereich)
    && (!e.nurEigene || istEigene(t, e.person))
    && (!e.nurSpace || t.spaceId === e.nurSpace)
    && (!such || [t.title, t.description ?? '', projekt.get(t.projectId) ?? ''].some(s => s.toLowerCase().includes(such))));
  const sortiert = [...offen].sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || (PRIO_RANG[a.priority] ?? 2) - (PRIO_RANG[b.priority] ?? 2));
  const sonntag = montagNach(e.heute);
  const tag = (t: Task) => (t.dueDate ?? '').slice(0, 10);
  const ueber = sortiert.filter(t => tag(t) && tag(t) < e.heute);
  const heute = sortiert.filter(t => tag(t) === e.heute);
  const woche = sortiert.filter(t => tag(t) > e.heute && tag(t) <= sonntag);
  const spaeter = sortiert.filter(t => tag(t) > sonntag);
  const ohne = sortiert.filter(t => !tag(t)).sort((a, b) => (PRIO_RANG[a.priority] ?? 2) - (PRIO_RANG[b.priority] ?? 2));
  const zeile = (t: Task) => {
    const teile = [`„${kurz(t.title)}“ [${t.id}]`, STATUS_NAME[t.status] ?? t.status];
    if (t.priority === 'critical' || t.priority === 'high') teile.push(PRIO_NAME[t.priority]);
    if (tag(t)) teile.push(tag(t) < e.heute ? `${tageZwischen(tag(t), e.heute)} Tage überfällig` : `fällig ${tag(t)}`);
    if (t.assignee && t.assignee !== e.person) teile.push(`zuständig ${t.assignee === 'both' ? 'beide' : t.assignee}`);
    const p = projekt.get(t.projectId);
    if (p) teile.push(`Projekt ${kurz(p, 40)}`);
    if (e.spaces && !e.nurSpace && t.spaceId) teile.push(`Space ${spaceWort(t.spaceId)}`);
    return `- ${teile.join(' · ')}`;
  };
  const block = (titel: string, l: Task[]) => (l.length ? [`${titel} (${l.length}):`, ...l.slice(0, max).map(zeile), ...(l.length > max ? [`… und ${l.length - max} weitere`] : [])] : []);
  if (!offen.length) return `Keine offenen Aufgaben${ort}${e.bereich ? ` im Bereich ${e.bereich === 'privat' ? 'Privat' : 'Business'}` : ''}${such ? ` zu „${kurz(e.suche!, 40)}“` : ''}.`;
  return [
    `Offene Aufgaben${ort}${e.bereich ? ` (${e.bereich === 'privat' ? 'Privat' : 'Business'})` : ''}: ${offen.length} · überfällig ${ueber.length} · heute ${heute.length} · bis Sonntag ${woche.length}.`,
    ...block('Überfällig', ueber), ...block('Heute fällig', heute), ...block('Diese Woche', woche),
    ...block('Später', spaeter), ...block('Ohne Datum (wichtigste zuerst)', ohne),
    'Ändern mit aufgabe_aendern (Kennung in eckigen Klammern); Aufgaben einer anderen Person nur mit fremd: true (Freigabe).',
  ].join('\n');
}

/** Eine Aufgabe aus Kennung oder Titel finden — nur unter dem, was die Person sieht; mehrdeutig → Liste zur Rückfrage. */
export function aufgabeFinden(tasks: readonly Task[], frage: string): { task: Task } | { fehler: string; art: 'nicht_gefunden' | 'eingabe' } {
  const f = frage.trim();
  if (!f) return { fehler: 'aufgabe fehlt (Kennung oder Titel).', art: 'eingabe' };
  const id = tasks.find(t => t.id === f);
  if (id) return { task: id };
  const klein = f.toLowerCase();
  const genau = tasks.filter(t => t.title.toLowerCase() === klein);
  const treffer = genau.length ? genau : tasks.filter(t => t.title.toLowerCase().includes(klein));
  const offen = treffer.filter(OFFEN);
  const wahl = offen.length ? offen : treffer;
  if (!wahl.length) return { fehler: `keine Aufgabe „${kurz(f, 60)}“ gefunden.`, art: 'nicht_gefunden' };
  if (wahl.length > 1) return { fehler: `mehrdeutig — ${wahl.slice(0, 5).map(t => `„${kurz(t.title, 60)}“ [${t.id}]`).join(', ')}. Bitte die Kennung nennen.`, art: 'eingabe' };
  return { task: wahl[0] };
}

export interface AenderungEingabe {
  erledigt?: boolean;
  status?: string;
  /** JJJJ-MM-TT; leerer Text entfernt die Fälligkeit */
  faellig?: string;
  prioritaet?: string;
  zustaendig?: string;
  titel?: string;
}

const STATUS_EIN: Record<string, TaskStatus> = { offen: 'todo', todo: 'todo', 'in-arbeit': 'in-progress', 'in-progress': 'in-progress', wartend: 'blocked', blocked: 'blocked', erledigt: 'done', done: 'done' };
const PRIO_EIN: Record<string, Task['priority']> = { niedrig: 'low', low: 'low', mittel: 'medium', medium: 'medium', hoch: 'high', high: 'high', kritisch: 'critical', critical: 'critical' };

/**
 * Die Änderung an EINER Aufgabe rechnen — nur die genannten Felder, nichts sonst. `erlaubtePersonen` = Speichernamen des Haushalts (+ „both“).
 * Liefert die neue Zeile und Sätze für die Antwort, oder einen Fehler (nie still klemmen).
 */
export function aenderungRechnen(t: Task, e: AenderungEingabe, opt: { jetzt: string; erlaubtePersonen: readonly string[] }): { task: Task; saetze: string[] } | { fehler: string } {
  const neu: Task = { ...t };
  const saetze: string[] = [];
  let status: TaskStatus | undefined;
  if (e.erledigt !== undefined) status = e.erledigt ? 'done' : 'todo';
  if (e.status !== undefined) {
    const s = STATUS_EIN[String(e.status).toLowerCase()];
    if (!s) return { fehler: `status „${String(e.status).slice(0, 30)}“ unbekannt (offen · in-arbeit · wartend · erledigt).` };
    if (status && status !== s) return { fehler: 'erledigt und status widersprechen sich.' };
    status = s;
  }
  if (status && status !== t.status) {
    neu.status = status;
    if (status === 'done') neu.completedAt = opt.jetzt;
    else if (t.status === 'done') delete (neu as Partial<Task>).completedAt;
    saetze.push(`Status: ${STATUS_NAME[t.status]} → ${STATUS_NAME[status]}`);
  }
  if (e.faellig !== undefined) {
    if (e.faellig === '') {
      if (t.dueDate) { delete (neu as Partial<Task>).dueDate; saetze.push('Fälligkeit entfernt'); }
    } else {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.faellig) || Number.isNaN(Date.parse(`${e.faellig}T12:00:00Z`))) return { fehler: 'faellig muss JJJJ-MM-TT sein (oder leer zum Entfernen).' };
      if ((t.dueDate ?? '').slice(0, 10) !== e.faellig) { neu.dueDate = e.faellig; saetze.push(`fällig ${t.dueDate ? `${t.dueDate.slice(0, 10)} → ` : ''}${e.faellig}`); }
    }
  }
  if (e.prioritaet !== undefined) {
    const p = PRIO_EIN[String(e.prioritaet).toLowerCase()];
    if (!p) return { fehler: 'prioritaet: niedrig · mittel · hoch · kritisch.' };
    if (p !== t.priority) { neu.priority = p; saetze.push(`Priorität ${PRIO_NAME[t.priority] ?? t.priority} → ${PRIO_NAME[p]}`); }
  }
  if (e.zustaendig !== undefined) {
    const z = String(e.zustaendig).trim();
    if (!opt.erlaubtePersonen.includes(z)) return { fehler: `zustaendig „${z.slice(0, 30)}“ ist keine Person dieses Haushalts (möglich: ${opt.erlaubtePersonen.join(', ')}).` };
    if (z !== t.assignee) { neu.assignee = z as Task['assignee']; saetze.push(`zuständig ${t.assignee ?? '–'} → ${z === 'both' ? 'beide' : z}`); }
  }
  if (e.titel !== undefined) {
    const ti = String(e.titel).trim();
    if (!ti) return { fehler: 'titel darf nicht leer sein.' };
    if (ti.length > 300) return { fehler: 'titel höchstens 300 Zeichen.' };
    if (ti !== t.title) { neu.title = ti; saetze.push(`Titel → „${kurz(ti, 80)}“`); }
  }
  if (!saetze.length) return { fehler: 'nichts zu ändern — die Aufgabe steht schon so.' };
  return { task: neu, saetze };
}

/** Offene Unteraufgaben direkt darunter — beim Erledigen nennen, nie still mitschließen. */
export function offeneUnteraufgaben(tasks: readonly Task[], id: string): number {
  return tasks.filter(t => t.parentId === id && OFFEN(t)).length;
}
