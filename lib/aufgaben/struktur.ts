// ─── MAKE OS — Aufgaben-Struktur wie Monday/ClickUp (28.09. abends) ─────────
// Kevin + Malin: „Ganz oben Privat oder Business, im Business die Firmen und die
// Mandanten, darin Projekte (Buchhaltung) → Listen (Januar, Februar) → Aufgaben →
// Unteraufgaben (der einzelne Beleg).“ Plan: AUFGABEN_PLAN.md.
//
// Hier steht alles REIN (client- und server-sicher, getestet in tests/aufgaben-struktur.test.ts):
//   · Spaces: fest `privat` · `kdc` · `kdv` · `ug`, Mandanten `m-<firmaId>` aus dem CRM (aktives Mandat),
//     sonst „Archiv“ — Aufgaben bleiben lesbar.
//   · Ableitung: `space`/`einheit` kommen aus `spaceId` (alle alten Leser verstehen weiter Privat/Business).
//   · Übernahme des Bestands (`uebernehmen`, idempotent, nie Verlust): Projekte und Aufgaben bekommen ihren
//     Space, alte `subTasks[]` werden echte Unteraufgaben, Unteraufgaben erben Space/Projekt/Liste.
//   · Baum: Projekt → Liste → Aufgabe → Unteraufgaben; ohne Projekt/Liste → „Sonstige“ (virtuell, nie gespeichert).
//   · Status: vier feste (Offen · In Arbeit · Wartend · Erledigt) + eigene je Space mit Grundstatus (`basis`).

import type { Task, TaskStatus, Project, TasksState, AufgabenListe, AufgabenStatus, AufgabenSpaceId } from '@/types/tasks';
import { bereichVon, einheitAusGesellschaft, FINANZ_ORTE, istFinanzOrt, istGesellschaft, finanzOrtAus, istRegisterKennung } from '@/lib/einheiten';
import { EINHEIT_FARBE } from './einheit';
import { ortVon } from '@/lib/make-one/orte';
import { spaceBereich, SPACE_FARBE, type SpaceId } from '@/lib/make-one/space-regeln';
import { abhaengigAngleichen } from './abhaengig';
import { beideAufloesen, anlegerinVon } from './zustaendig';
import { berlinerTag, istTag } from './wiederholung';
import { elternOrdnen, ebeneVon, wurzelVon, kinderKarte, nachfahren } from './ebenen';
import { gruppenAufloesen, type UmbauBerichtEintrag } from './umbau-gruppen';

// ── Spaces ─────────────────────────────────────────────────────────────────

export type SpaceArt = 'privat' | 'firma' | 'mandant';
/** Woher ein Firmen-Space kommt (24.12.): fest aus lib/einheiten.ts oder aus dem Gesellschafts-Register (`g-…`). Fehlt = fest bzw. Mandant. */
export type SpaceQuelle = 'register';
export interface AufgabenSpace {
  id: AufgabenSpaceId;
  label: string;
  /** Privat oder Business — die alte Achse, die alle Leser kennen. */
  bereich: SpaceId;
  art: SpaceArt;
  /** Nur Mandanten: die CRM-Firma dahinter. */
  firmaId?: string;
  /** Nur Register-Gesellschaften (`g-…`, 24.12.): `register`. */
  quelle?: SpaceQuelle;
  /** Mandat beendet (oder Firma nicht mehr im CRM) — der Space steht unter „Archiv“, Aufgaben bleiben lesbar. */
  archiv?: boolean;
  farbe: string;
}

export const MANDANT_PRAEFIX = 'm-';
/** Die Einheit, die Aufgaben in Mandanten-Spaces tragen (Standard-Werteliste lib/planung/einheiten.ts). */
export const MANDANT_EINHEIT = 'Kunden';
export const PRIVAT_FARBE = SPACE_FARBE.privat;
export const MANDANT_FARBE = SPACE_FARBE.business;

/**
 * Die festen Spaces = die eine Liste aus lib/einheiten.ts (Privat · Selbstständigkeit · KD Ventures · MAKE Innovation GmbH). Der Bereich
 * kommt seit 05.10. aus `bereichVon` (Kevin: „Ja, überall unter Privat“): die Selbstständigkeit ist ein Firmen-Space IM PRIVAT-BEREICH —
 * Kennung `kdc` und alle Aufgaben darin bleiben, sie erscheinen nur unter Privat statt unter Business.
 */
export const FESTE_SPACES: readonly AufgabenSpace[] = FINANZ_ORTE.map(o => (o.id === 'privat'
  ? { id: o.id, label: o.label, bereich: 'privat' as const, art: 'privat' as const, farbe: PRIVAT_FARBE }
  : { id: o.id, label: o.label, bereich: spaceBereich(o.id), art: 'firma' as const, farbe: EINHEIT_FARBE[o.id] }));

const MANDANT_ID = /^m-[a-z0-9][a-z0-9-]{1,63}$/;
export const istMandantSpace = (id: unknown): id is string => typeof id === 'string' && MANDANT_ID.test(id);
/** Gültige Space-Kennung: fest, Mandant oder (seit 24.12.) eine eigene Gesellschaft aus dem Register (`g-…`). */
export function istSpaceId(v: unknown): v is AufgabenSpaceId {
  return istFinanzOrt(v) || istMandantSpace(v) || istRegisterKennung(v);
}
/** Ein Space einer Register-Gesellschaft (`g-…`)? */
export const istRegisterSpace = (id: unknown): boolean => istRegisterKennung(id);
export const mandantSpaceId = (firmaId: string): string => `${MANDANT_PRAEFIX}${firmaId}`;
export const firmaVonSpace = (id: string | undefined | null): string | undefined => (istMandantSpace(id) ? id.slice(MANDANT_PRAEFIX.length) : undefined);
/** Bereich eines Space (05.10.: Privat-Einheiten wie die Selbstständigkeit → privat; Business-Firmen und Mandanten → business). */
export const bereichVonSpace = (id: string | undefined | null): SpaceId => (id ? spaceBereich(id) : 'business');

/**
 * Wohin eine neue Aufgabe ohne Raum in der Adresse geht (Abnahme 14.10., B16: im Business landete sie in Privat) — sie folgt dem AKTIVEN
 * Bereich (Adresse `?space=`, sonst die Wahl im Kopf, `useSpace()`): der zuletzt gemerkte Raum, wenn er zu diesem Bereich gehört; sonst im
 * Business der erste Firmen-Space, in Privat der Privat-Space. Ohne Privat-Space (Konto „nur Business“) immer Business. Rein, getestet.
 */
export function wohinVorgabe(spaces: readonly Pick<AufgabenSpace, 'id' | 'art' | 'bereich' | 'archiv'>[], bereich: SpaceId, gemerkt?: string | null): string {
  const ohnePrivat = !spaces.some(s => s.id === 'privat');
  const ziel: SpaceId = ohnePrivat ? 'business' : bereich;
  if (gemerkt && spaces.some(s => s.id === gemerkt && !s.archiv) && bereichVonSpace(gemerkt) === ziel) return gemerkt;
  return ziel === 'business' ? spaces.find(s => s.art === 'firma' && s.bereich === 'business' && !s.archiv)?.id ?? 'kdv' : 'privat';
}

/** Die Einheit eines Space: Kerneinheit bzw. „Kunden“; Privat keine. */
export function einheitVonSpace(id: string | undefined | null): string | undefined {
  if (!id || id === 'privat') return undefined;
  if (istMandantSpace(id)) return MANDANT_EINHEIT;
  return einheitAusGesellschaft(id);
}

interface CrmTeil {
  firmen?: readonly { id: string; name: string }[];
  mandate?: readonly { id: string; firmaId?: string; kunde?: string; status?: string; titel?: string }[];
}

/**
 * Mandanten-Spaces aus dem CRM: jede Firma mit aktivem Mandat = ein Space (verknüpft mit der Firma).
 * Archiv: Firma ohne aktives, aber mit beendetem/pausiertem Mandat — und jeder Mandanten-Space, in dem noch
 * Aufgaben liegen, dessen Firma kein aktives Mandat (mehr) hat oder nicht mehr im CRM steht.
 */
export function mandantenSpaces(crm: CrmTeil | null | undefined, genutzt: readonly (string | undefined)[] = []): AufgabenSpace[] {
  const firmen = crm?.firmen ?? [];
  const mandate = crm?.mandate ?? [];
  const name = new Map(firmen.map(f => [f.id, f.name]));
  const aktiv = new Set<string>();
  const frueher = new Set<string>();
  for (const m of mandate) {
    if (!m.firmaId) continue;
    if (m.status === 'aktiv') aktiv.add(m.firmaId);
    else if (m.status === 'beendet' || m.status === 'pausiert') frueher.add(m.firmaId);
  }
  for (const s of genutzt) { const f = firmaVonSpace(s); if (f && !aktiv.has(f)) frueher.add(f); }
  const raus: AufgabenSpace[] = [];
  const bau = (firmaId: string, archiv: boolean): AufgabenSpace => {
    const kunde = mandate.find(m => m.firmaId === firmaId)?.kunde;
    const label = name.get(firmaId) ?? kunde ?? 'Mandant (nicht mehr im CRM)';
    return { id: mandantSpaceId(firmaId), label, bereich: 'business', art: 'mandant', firmaId, farbe: MANDANT_FARBE, ...(archiv ? { archiv: true } : {}) };
  };
  const sortiert = (ids: Iterable<string>) => Array.from(ids).filter(id => MANDANT_ID.test(mandantSpaceId(id))).sort((a, b) => (name.get(a) ?? a).localeCompare(name.get(b) ?? b, 'de'));
  for (const id of sortiert(aktiv)) raus.push(bau(id, false));
  for (const id of sortiert(frueher)) if (!aktiv.has(id)) raus.push(bau(id, true));
  return raus;
}

/** Der Teil eines Register-Eintrags, den die Aufgaben brauchen (nur Kennung, Name, Status — nie Cap-Table, Verträge, Personen). */
export interface RegisterTeil { id: string; name?: string; firmierung?: string; status?: string; geloeschtAm?: string }
/** Farbe der Register-Gesellschaften (ruhig, wie die Business-Firmen — die festen tragen ihre eigene). */
export const REGISTER_FARBE = '#7FB2E5';

/**
 * Register-Spaces (24.12., Kevin + Malin: „Aufgabenmanagement pro Firma“): jede weitere eigene Gesellschaft aus dem Register (`g-…`) ist ein
 * Firmen-Space im Business — die drei festen stehen schon in `FESTE_SPACES`. Ruhend/aufgelöst oder im Papierkorb → „Archiv“ (Aufgaben
 * bleiben lesbar); ein `g-…`-Space mit Aufgaben, dessen Gesellschaft nicht (mehr) im Register steht, ebenso. Sortiert nach Name. Rein.
 */
export function registerSpaces(eintraege: readonly RegisterTeil[] | null | undefined, genutzt: readonly (string | undefined)[] = []): AufgabenSpace[] {
  const l = (eintraege ?? []).filter(g => istRegisterKennung(g.id));
  const name = (g: RegisterTeil) => (g.name ?? '').trim() || (g.firmierung ?? '').trim() || 'Gesellschaft ohne Namen';
  const archiviert = (g: RegisterTeil) => !!g.geloeschtAm || g.status === 'ruhend' || g.status === 'aufgeloest';
  const bau = (id: string, label: string, archiv: boolean): AufgabenSpace =>
    ({ id, label, bereich: 'business', art: 'firma', quelle: 'register', farbe: REGISTER_FARBE, ...(archiv ? { archiv: true } : {}) });
  const nachName = (a: AufgabenSpace, b: AufgabenSpace) => a.label.localeCompare(b.label, 'de') || a.id.localeCompare(b.id);
  const bekannt = new Set(l.map(g => g.id));
  const genutztSet = new Set(genutzt.filter((x): x is string => istRegisterKennung(x)));
  const aktiv = l.filter(g => !archiviert(g)).map(g => bau(g.id, name(g), false)).sort(nachName);
  const archiv = [
    ...l.filter(g => archiviert(g) && (!g.geloeschtAm || genutztSet.has(g.id))).map(g => bau(g.id, name(g), true)),
    ...Array.from(genutztSet).filter(id => !bekannt.has(id)).map(id => bau(id, 'Gesellschaft (nicht mehr im Register)', true)),
  ].sort(nachName);
  return [...aktiv, ...archiv];
}

/** Alle Spaces: fest + (seit 24.12.) Register-Gesellschaften + Mandanten (aktiv, dann Archiv). */
export function alleSpaces(crm: CrmTeil | null | undefined, tasks: readonly { spaceId?: string }[] = [], register?: readonly RegisterTeil[] | null): AufgabenSpace[] {
  const genutzt = tasks.map(t => t.spaceId);
  return [...FESTE_SPACES, ...registerSpaces(register, genutzt), ...mandantenSpaces(crm, genutzt)];
}

// ── Status ─────────────────────────────────────────────────────────────────

export interface StatusAnzeige { id: string; label: string; farbe: string; basis: TaskStatus; eigen: boolean }
/**
 * Die festen Status (Kevin 28.09.): Offen · In Arbeit · Wartend · Erledigt — seit 29.09. dazu „Abgebrochen“ (`cancelled`):
 * zählt nicht als erledigt, gibt Wartende nicht frei, keine Folgeinstanz. `backlog` zählt als Offen.
 */
export const GRUNDSTATUS: readonly StatusAnzeige[] = [
  { id: 'todo', label: 'Offen', farbe: '#6E7A7D', basis: 'todo', eigen: false },
  { id: 'in-progress', label: 'In Arbeit', farbe: '#4FC3F7', basis: 'in-progress', eigen: false },
  { id: 'blocked', label: 'Wartend', farbe: '#FFC93C', basis: 'blocked', eigen: false },
  { id: 'done', label: 'Erledigt', farbe: '#3DE28B', basis: 'done', eigen: false },
  { id: 'cancelled', label: 'Abgebrochen', farbe: '#8A8F98', basis: 'cancelled', eigen: false },
];
export const TASK_STATUS: readonly TaskStatus[] = ['backlog', 'todo', 'in-progress', 'blocked', 'done', 'cancelled'];
/** Erledigt ODER abgebrochen — nicht mehr offen (Listen, Kacheln, überfällig, Glocke, Serien). */
export const istAbgeschlossen = (t: Pick<Task, 'status'> | { status?: string }): boolean => t.status === 'done' || t.status === 'cancelled';
/** Noch zu tun: weder erledigt noch abgebrochen. */
export const istOffen = (t: Pick<Task, 'status'> | { status?: string }): boolean => !istAbgeschlossen(t);
/** Grundstatus zur Anzeige: backlog → Offen. */
export const grundVon = (s: TaskStatus | string | undefined): StatusAnzeige => GRUNDSTATUS.find(g => g.id === (s === 'backlog' ? 'todo' : s)) ?? GRUNDSTATUS[0];

/** Die Status eines Space in Reihenfolge: je Grundstatus erst der feste, dann die eigenen mit dieser Bedeutung. */
export function statusListe(spaceId: string | undefined, eigene: readonly AufgabenStatus[] = []): StatusAnzeige[] {
  const im = eigene.filter(s => s.spaceId === spaceId).sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, 'de'));
  const raus: StatusAnzeige[] = [];
  for (const g of GRUNDSTATUS) {
    raus.push(g);
    for (const s of im.filter(x => (x.basis === 'backlog' ? 'todo' : x.basis) === g.basis)) raus.push({ id: s.id, label: s.label, farbe: s.farbe, basis: s.basis, eigen: true });
  }
  return raus;
}

/** Status einer Aufgabe zur Anzeige: der eigene (wenn gesetzt und im Space), sonst der Grundstatus. */
export function statusVon(t: Pick<Task, 'status' | 'statusId' | 'spaceId'>, eigene: readonly AufgabenStatus[] = []): StatusAnzeige {
  const e = t.statusId ? eigene.find(s => s.id === t.statusId && s.spaceId === t.spaceId) : undefined;
  return e ? { id: e.id, label: e.label, farbe: e.farbe, basis: e.basis, eigen: true } : grundVon(t.status);
}

/**
 * Status setzen (fest oder eigen): `status` bekommt immer den Grundstatus — so verstehen alle Leser „erledigt“.
 * Liefert den Teil, der auf die Aufgabe gelegt wird (statusId `undefined` = entfernen).
 */
export function statusTeil(t: Pick<Task, 'status' | 'completedAt' | 'spaceId'>, id: string, eigene: readonly AufgabenStatus[] = [], jetzt = new Date().toISOString()): Pick<Task, 'status' | 'statusId' | 'completedAt'> {
  const e = eigene.find(s => s.id === id && s.spaceId === t.spaceId);
  const status: TaskStatus = e ? e.basis : (TASK_STATUS.includes(id as TaskStatus) ? (id as TaskStatus) : 'todo');
  const completedAt = status === 'done' ? (t.status === 'done' && t.completedAt ? t.completedAt : jetzt) : undefined;
  return { status, statusId: e ? e.id : undefined, completedAt };
}

// ── Sonstige ───────────────────────────────────────────────────────────────

/** „Sonstige“ ist virtuell: Projekt `sonstige-<space>` (nie gespeichert), Liste „Sonstige“ = keine Liste. */
export const SONSTIGE_PRAEFIX = 'sonstige-';
export const sonstigeProjektId = (spaceId: string): string => `${SONSTIGE_PRAEFIX}${spaceId}`;
export const istSonstigeProjekt = (id: string | undefined | null): boolean => !!id && id.startsWith(SONSTIGE_PRAEFIX) && istSpaceId(id.slice(SONSTIGE_PRAEFIX.length));
export const SONSTIGE_LISTE = '';

// ── Übernahme des Bestands (idempotent) ────────────────────────────────────

/** Space eines alten Projekts: persönlich/gemeinsam → Privat; Business → Selbstständigkeit (per Text) sonst KD Ventures. */
export function spaceFuerAltProjekt(p: Pick<Project, 'id' | 'title' | 'description' | 'category'>): AufgabenSpaceId {
  if (p.category !== 'business') return 'privat';
  const org = ortVon({ id: p.id, title: p.title, description: p.description, projectId: p.id });
  return org === 'kdc' ? 'kdc' : 'kdv';
}

/**
 * Space einer alten Aufgabe: Privat bleibt Privat (Abweichung `space` bzw. Ort); im Business gewinnt die Einheit
 * (Kerneinheit), dann die Selbstständigkeit per Ort, dann der Space des Projekts, sonst KD Ventures.
 */
export function spaceFuerAltAufgabe(t: Pick<Task, 'id' | 'title' | 'description' | 'projectId' | 'space' | 'einheit'>, projekt: Pick<Project, 'spaceId'> | undefined, orgs: Record<string, string> = {}): AufgabenSpaceId {
  // Eine Privat-Einheit als Einheit (05.10.: „Selbstständigkeit“, auch mit `space: 'privat'` — Manni legt sie so an) → ihr Firmen-Space,
  // der im Privat-Bereich steht. Vor dem 05.10. trug eine Privat-Aufgabe nie eine Einheit; für den Altbestand ändert sich nichts.
  const g = finanzOrtAus(t.einheit);
  if (g && istGesellschaft(g) && bereichVon(g) === 'privat') return g;
  // Nur „privat“ im engen Sinn führt in den Space Privat (Abweichung `space` bzw. Ort „privat“) — eine Selbstständigkeits-Aufgabe
  // bekommt weiter den Space `kdc` (der seit 05.10. selbst im Privat-Bereich steht), nie den Space Privat.
  if ((t.space ?? (ortVon(t, orgs) === 'privat' ? 'privat' : 'business')) === 'privat') return 'privat';
  if (g && istGesellschaft(g)) return g;
  if (ortVon(t, orgs) === 'kdc') return 'kdc';
  if (projekt?.spaceId && projekt.spaceId !== 'privat') return projekt.spaceId;
  return 'kdv';
}

/**
 * Einheit zum Space: Kerneinheit bzw. „Kunden“. Eine eigene Einheit (nicht Kern, nicht „Kunden“) bleibt im
 * Business stehen — sie ist feiner als der Space (Zeit je Einheit zählt weiter darauf). Privat: keine.
 */
export function einheitFuer(spaceId: string, alt: string | undefined): string | undefined {
  if (spaceId === 'privat') return undefined;
  if (alt && !finanzOrtAus(alt) && alt.toLocaleLowerCase('de-DE') !== MANDANT_EINHEIT.toLocaleLowerCase('de-DE')) return alt;
  return einheitVonSpace(spaceId);
}

const kennungTeil = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 30) || 'x';
/** Kennung der aus `subTasks[]` übernommenen Unteraufgabe — stabil, damit die Übernahme idempotent ist. */
export const unteraufgabeId = (taskId: string, subId: string): string => `${taskId.slice(0, 48)}--${kennungTeil(subId)}`.slice(0, 80);

export interface UebernahmeErgebnis {
  state: TasksState; geaendert: boolean;
  /** „both“ ohne bekannte Anlegerin/Schreiberin — die erste Person des Haushalts wurde verantwortlich (Hinweis-Liste, 29.09.). */
  geraten: string[];
  /** Umbau v3 (06.10.): was aus Gruppen und ihren Listen wurde — leer, wenn es keine Gruppen (mehr) gab. */
  umbau: UmbauBerichtEintrag[];
}

/** Deadline als Zeitstempel aus alten Ständen („2026-10-01T23:30:00.000Z“) → Berliner Tag (29.09., #14). Sonst unverändert. */
export function deadlineAlsTag(d: string | undefined): string | undefined {
  if (!d || istTag(d)) return d;
  if (/^\d{4}-\d{2}-\d{2}T/.test(d)) { const t = new Date(d); if (!Number.isNaN(t.getTime())) return berlinerTag(t); }
  return d;
}

/**
 * Den Bestand in das neue Modell bringen — idempotent, nie Verlust:
 *  1. Projekte ohne gültigen Space bekommen ihn (`spaceFuerAltProjekt`).
 *  2. Aufgaben ohne gültigen Space bekommen ihn (`spaceFuerAltAufgabe`).
 *  3. Alte `subTasks[]` werden echte Unteraufgaben (`parentId`), die Liste am Elternteil wird leer.
 *  4. Unteraufgaben (seit 01.10. mehrstufig, bis `AUFGABEN_EBENEN_MAX` — lib/aufgaben/ebenen.ts): sie erben Space/Projekt/
 *     Liste von der Hauptaufgabe (Wurzel); fehlt das Elternteil, wird sie eine normale Aufgabe; ein Kreis wird aufgebrochen,
 *     eine zu tiefe Kette am Vorfahren der vorletzten Ebene eingehängt (`elternOrdnen`). Bis 30.09. hängte die Übernahme
 *     Enkel an das oberste Elternteil — der alte Stand (Rückweg) macht das weiter (GO_LIVE_CHECKLISTE.md › Rückweg).
 *  5. Liste passt nicht zum Projekt → keine Liste („Sonstige“); eigener Status fehlt, liegt in einem anderen Space
 *     oder passt nicht zum Grundstatus (jemand hat `status` direkt gesetzt) → entfernt.
 *  6. `space`/`einheit` aus dem Space.
 *  0. (06.10., Umbau v3) Gruppen auflösen: Gruppe → Liste, ihre Listen → Aufgaben, deren Aufgaben → Unteraufgaben
 *     (lib/aufgaben/umbau-gruppen.ts). Danach ist `gruppen` leer und keine Liste trägt `gruppeId`.
 *  7. (28.09. spät) Vorlagen sind Listen im Bestand; `abhaengigVon` führt, `dependencies` wird daraus abgeleitet,
 *     Verweise auf nicht mehr vorhandene Aufgaben fallen weg.
 *  8. (29.09., Paket T1) Mit `personen` (Speichernamen des Haushalts): „both“ → eine Verantwortliche + Beteiligte
 *     (lib/aufgaben/zustaendig.ts, Status bleibt), fehlende `angelegtVon` aus dem Verlauf „angelegt“; Deadlines als
 *     Zeitstempel → Berliner Tag. Ohne `personen` (reine Leser im Browser, Tests) bleibt „both“ stehen.
 */
export function uebernehmen(roh: TasksState, orgs: Record<string, string> = {}, personen: readonly string[] = []): UebernahmeErgebnis {
  let geaendert = false;
  const geraten: string[] = [];
  const projects = (Array.isArray(roh.projects) ? roh.projects : []).map(p => {
    if (istSpaceId(p.spaceId)) return p;
    geaendert = true;
    return { ...p, spaceId: spaceFuerAltProjekt(p) };
  });
  const projektNach = new Map(projects.map(p => [p.id, p]));
  // 0. Umbau v3 (06.10., Malins Bauplan-Karte): Gruppen werden Listen, ihre Listen Aufgaben, deren Aufgaben Unteraufgaben
  //    (lib/aufgaben/umbau-gruppen.ts, rein + deterministisch). Danach gibt es keine Gruppe mehr — jede übrige `gruppeId` fällt.
  const umbau = gruppenAufloesen({ ...roh, projects }, personen);
  if (umbau.geaendert) geaendert = true;
  const listen = (Array.isArray(umbau.state.listen) ? umbau.state.listen : []).map(l => {
    if (!l.gruppeId) return l;
    geaendert = true;
    const { gruppeId: _g, ...rest } = l;
    return rest;
  });
  const gruppen: TasksState['gruppen'] = [];
  const listeNach = new Map(listen.map(l => [l.id, l]));
  const statusEigen = Array.isArray(roh.statusEigen) ? roh.statusEigen : [];

  // 1–3: Space je Aufgabe, alte Unteraufgaben herauslösen.
  const alle: Task[] = [];
  const rohTasks = Array.isArray(umbau.state.tasks) ? umbau.state.tasks : [];
  const ids = new Set<string>(rohTasks.map(t => t.id));
  for (const t0 of rohTasks) {
    let t = t0;
    if (!istSpaceId(t.spaceId)) { t = { ...t, spaceId: spaceFuerAltAufgabe(t, projektNach.get(t.projectId), orgs) }; geaendert = true; }
    if (Array.isArray(t.subTasks) && t.subTasks.length) {
      for (const st of t.subTasks) {
        if (!st || typeof st !== 'object') continue;
        const id = unteraufgabeId(t.id, String(st.id ?? ''));
        if (ids.has(id)) continue; // schon übernommen
        ids.add(id);
        alle.push({
          id, projectId: t.projectId, title: String(st.title ?? '').trim() || 'Unteraufgabe', status: st.completed ? 'done' : 'todo',
          priority: 'medium', assignee: t.assignee, tags: [], subTasks: [], dependencies: [], sortOrder: Number(st.sortOrder) || 0,
          createdAt: st.createdAt ?? t.createdAt, updatedAt: st.updatedAt ?? t.updatedAt, parentId: t.id, spaceId: t.spaceId,
          ...(t.listeId ? { listeId: t.listeId } : {}), ...(st.completed ? { completedAt: st.updatedAt ?? t.updatedAt } : {}),
        });
      }
      t = { ...t, subTasks: [] };
      geaendert = true;
    }
    alle.push(t);
  }

  // 4–7: Unteraufgaben ordnen (Kreise/Tiefe, ebenen.ts), Felder ableiten. Wurzeln zuerst, damit jede Unteraufgabe den
  // schon abgeleiteten Ort ihrer Hauptaufgabe erbt (sonst bräuchte es einen zweiten Lauf — idempotent in EINEM).
  const ordnung = elternOrdnen(alle);
  const elternVon = (t: Task): string | undefined => (ordnung.has(t.id) ? ordnung.get(t.id) : t.parentId);
  const elternKarte = new Map(alle.map(t => [t.id, { id: t.id, parentId: elternVon(t) }]));
  const vorhanden = new Set(elternKarte.keys());
  const ebeneVonId = (id: string) => ebeneVon(elternKarte.get(id)!, elternKarte);
  const reihe = alle.map((t, i) => ({ t, i, e: ebeneVonId(t.id) })).sort((a, b) => a.e - b.e || a.i - b.i);
  const fertig = new Map<string, Task>();
  for (const { t: t0 } of reihe) {
    let t = t0;
    const setze = (teil: Partial<Task>) => {
      const n = { ...t, ...teil };
      for (const k of Object.keys(teil) as (keyof Task)[]) if (teil[k] === undefined) delete n[k];
      if (JSON.stringify(n) !== JSON.stringify(t)) { t = n; geaendert = true; }
    };
    const pid = elternVon(t);
    if (pid !== t.parentId) setze({ parentId: pid });
    if (pid) {
      const wurzel = fertig.get(wurzelVon(elternKarte.get(t.id)!, elternKarte).id);
      if (wurzel) setze({ spaceId: wurzel.spaceId, projectId: wurzel.projectId, listeId: wurzel.listeId });
    }
    const spaceId = t.spaceId as string;
    // Projekt „Sonstige“ eines anderen Space → Sonstige des eigenen.
    if (istSonstigeProjekt(t.projectId) && t.projectId !== sonstigeProjektId(spaceId)) setze({ projectId: sonstigeProjektId(spaceId) });
    if (!t.projectId) setze({ projectId: sonstigeProjektId(spaceId) });
    if (t.listeId) { const l = listeNach.get(t.listeId); if (!l || l.projektId !== t.projectId) setze({ listeId: undefined }); }
    if (t.statusId) {
      // Passt der Grundstatus nicht (mehr) zum eigenen Status, gewinnt `status` — den schreiben alle (Heads, Board,
      // Abhaken); der eigene Status fällt weg. Wer einen eigenen Status SETZT, setzt die basis mit (statusTeil / Schreibweg).
      const s = statusEigen.find(x => x.id === t.statusId && x.spaceId === spaceId);
      if (!s || (t.status === 'backlog' ? 'todo' : t.status) !== (s.basis === 'backlog' ? 'todo' : s.basis)) setze({ statusId: undefined });
    }
    const bereich = bereichVonSpace(spaceId);
    setze({ space: bereich, einheit: einheitFuer(spaceId, t.einheit) });
    // Paket T1 (29.09.): Deadline als Tag, Anlegerin aus dem Verlauf, „both“ auflösen.
    const tag = deadlineAlsTag(t.dueDate);
    if (tag !== t.dueDate) setze({ dueDate: tag });
    if (personen.length) {
      if (!t.angelegtVon) { const a = anlegerinVon(t); if (a && personen.includes(a)) setze({ angelegtVon: a }); }
      const b = beideAufloesen(t, personen);
      if (b.geaendert) { setze({ assignee: b.task.assignee, beteiligte: b.task.beteiligte }); if (b.geraten) geraten.push(t.id); }
    }
    // Serie (Paket C3): früher `vorlageId` „serie:<Anker>“ — jetzt `serieId`; die Herkunftsvorlage bleibt frei.
    if (t.vorlageId?.startsWith('serie:')) setze({ serieId: t.serieId ?? t.vorlageId.slice('serie:'.length), vorlageId: undefined });
    if (t.abhaengigVon?.length || t.dependencies?.length || !Array.isArray(t.dependencies)) {
      const a = abhaengigAngleichen(t, null, vorhanden);
      setze({ dependencies: a.dependencies, abhaengigVon: a.abhaengigVon });
    }
    fertig.set(t.id, t);
  }
  // Bestandsreihenfolge bleibt (nur die Rechnung lief Wurzeln zuerst).
  const tasks = alle.map(t => fertig.get(t.id) ?? t);
  const vorlagen = Array.isArray(roh.vorlagen) ? roh.vorlagen : [];
  const state: TasksState = { ...roh, projects, tasks, listen, statusEigen, gruppen, vorlagen };
  if (!Array.isArray(roh.listen) || !Array.isArray(roh.statusEigen) || !Array.isArray(roh.gruppen) || !Array.isArray(roh.vorlagen)) geaendert = true;
  return { state, geaendert, geraten, umbau: umbau.bericht };
}

/** Eine einzelne Aufgabe gegen den Bestand ableiten (Schreibweg, neue Aufgaben) — dieselben Regeln wie `uebernehmen`. */
export function aufgabeAbleiten(t: Task, state: TasksState, orgs: Record<string, string> = {}, personen: readonly string[] = []): Task {
  const r = uebernehmen({ ...state, tasks: [...state.tasks.filter(x => x.id !== t.id), t] }, orgs, personen);
  return r.state.tasks.find(x => x.id === t.id) ?? t;
}

// ── Baum ───────────────────────────────────────────────────────────────────

export interface BaumAufgabe { task: Task; unter: Task[] }
export interface BaumListe { id: string; titel: string; virtuell: boolean; aufgaben: BaumAufgabe[]; offen: number; /** Farbe der Liste (06.10., z. B. aus einer aufgelösten Gruppe). */ farbe?: string }
export interface BaumProjekt {
  id: string; titel: string; farbe: string; virtuell: boolean; /** Projekt gehört zu einem anderen Space, trägt aber Aufgaben dieses Space. */ fremd: boolean;
  /** Listen in Reihenfolge, dann „Sonstige“ (seit 06.10. ohne Gruppen — Projekt › Liste › Aufgabe › Unteraufgabe). */ listen: BaumListe[]; offen: number;
}

/** Reihenfolge (sortOrder, createdAt, id) — die Kennung entscheidet zuletzt, nie die Array-Reihenfolge (#56, 29.09.). */
export const nachReihe = (a: { sortOrder?: number; createdAt?: string; id?: string }, b: { sortOrder?: number; createdAt?: string; id?: string }) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')) || String(a.id ?? '').localeCompare(String(b.id ?? ''));

/**
 * Der Baum eines Space: Projekte (eigene, dann fremde mit Aufgaben hier, zuletzt „Sonstige“) → Listen (in
 * Reihenfolge, dann „Sonstige“) → Aufgaben → direkte Unteraufgaben (`unter`; tiefere Ebenen holt die Oberfläche über
 * `kinderKarte`, lib/aufgaben/ebenen.ts). `zeigen` filtert die Aufgaben; eine Aufgabe erscheint, wenn sie selbst oder
 * eine Unteraufgabe (auf jeder Ebene) passt. Leere Listen/Projekte bleiben stehen (man legt sie ja zum Füllen an),
 * außer „Sonstige“ und fremde Projekte.
 */
export function baum(state: TasksState, spaceId: string, zeigen: (t: Task) => boolean = () => true, leereZeigen = true): BaumProjekt[] {
  const imSpace = state.tasks.filter(t => t.spaceId === spaceId);
  const kinder = kinderKarte(imSpace);
  // Eine Menge statt „some“ je Zeile (29.09., #84): O(n) statt O(n²) bei ein paar tausend Aufgaben.
  const imSpaceIds = new Set(imSpace.map(t => t.id));
  const oben = imSpace.filter(t => !t.parentId || !imSpaceIds.has(t.parentId));
  // Mehrstufig (01.10.): eine Aufgabe erscheint, wenn sie selbst oder irgendein Nachfahre passt.
  const sichtbar = oben.filter(t => zeigen(t) || nachfahren(t.id, kinder).some(zeigen));
  const offen = (l: BaumAufgabe[]) => l.filter(a => a.task.status !== 'done').length;
  const projekte = state.projects.filter(p => p.spaceId === spaceId && !p.archived);
  const eigeneIds = new Set(projekte.map(p => p.id));
  const fremdeIds = new Set(sichtbar.map(t => t.projectId).filter(id => !eigeneIds.has(id) && state.projects.some(p => p.id === id)));
  const fremde = state.projects.filter(p => fremdeIds.has(p.id));
  const projektIds = new Set([...eigeneIds, ...fremdeIds]);
  const listenAlle = (state.listen ?? []).filter(l => !l.archiviert);

  const baueListen = (projektId: string, aufgaben: Task[]): BaumListe[] => {
    const eigene = listenAlle.filter(l => l.projektId === projektId).sort(nachReihe);
    const listenIds = new Set(eigene.map(l => l.id));
    const zu = (l: Task[]) => l.sort(nachReihe).map(task => ({ task, unter: (kinder.get(task.id) ?? []).sort(nachReihe) }));
    const raus: BaumListe[] = eigene.map(l => { const a = zu(aufgaben.filter(t => t.listeId === l.id)); return { id: l.id, titel: l.titel, virtuell: false, aufgaben: a, offen: offen(a), ...(l.farbe ? { farbe: l.farbe } : {}) }; });
    const rest = zu(aufgaben.filter(t => !t.listeId || !listenIds.has(t.listeId)));
    if (rest.length || !raus.length) raus.push({ id: SONSTIGE_LISTE, titel: 'Sonstige', virtuell: true, aufgaben: rest, offen: offen(rest) });
    return raus;
  };
  const raus: BaumProjekt[] = [];
  for (const p of [...projekte.sort((a, b) => a.title.localeCompare(b.title, 'de')), ...fremde]) {
    const listen = baueListen(p.id, sichtbar.filter(t => t.projectId === p.id));
    const n = listen.reduce((s, l) => s + l.offen, 0);
    const leer = listen.every(l => !l.aufgaben.length);
    if (leer && (fremdeIds.has(p.id) || !leereZeigen)) continue;
    raus.push({ id: p.id, titel: p.title, farbe: p.color, virtuell: false, fremd: fremdeIds.has(p.id), listen, offen: n });
  }
  const sonst = sichtbar.filter(t => !projektIds.has(t.projectId));
  const sid = sonstigeProjektId(spaceId);
  const sonstListen = (state.listen ?? []).some(l => l.projektId === sid && !l.archiviert);
  if (sonst.length || sonstListen || !raus.length) {
    const listen = baueListen(sid, sonst);
    raus.push({ id: sid, titel: 'Sonstige', farbe: '#6E7A7D', virtuell: true, fremd: false, listen, offen: listen.reduce((s, l) => s + l.offen, 0) });
  }
  return raus;
}

// ── Filter ─────────────────────────────────────────────────────────────────

export type FaelligFilter = 'alle' | 'ueberfaellig' | 'heute' | 'woche' | 'ohne';
export interface AufgabenFilter {
  wer: 'meine' | 'beteiligt' | 'alle'; ich?: string | null; status: 'offen' | 'alle' | string; faellig: FaelligFilter;
  /** Zuständig = genau diese Person (24.12., Lage je Firma: Klick auf eine Person). `''` = ohne Zuständige aus dem Haushalt. Fehlt = egal. */
  person?: string;
  /** Speichernamen des Haushalts — nur für `person: ''` („ohne Zuständige“). */
  personen?: readonly string[];
}
export const FILTER_STANDARD: AufgabenFilter = { wer: 'alle', status: 'offen', faellig: 'alle' };

const plusTage = (tag: string, n: number) => { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Passt eine Aufgabe zum Filter? `status` = „offen“ (nicht erledigt), „alle“ oder eine Status-Kennung (fest/eigen). */
export function passtFilter(t: Task, f: AufgabenFilter, heute: string): boolean {
  // „Meine“ = verantwortlich (29.09.); „beteiligt“ = unter den Beteiligten. Altbestand „both“ zählt bis zur Übernahme als meine.
  if (f.wer === 'meine' && f.ich && !(t.assignee === f.ich || t.assignee === 'both')) return false;
  if (f.wer === 'beteiligt' && f.ich && !(t.beteiligte ?? []).includes(f.ich)) return false;
  if (f.person !== undefined) {
    if (f.person === '') { if (t.assignee && (t.assignee === 'both' || (f.personen ?? []).includes(t.assignee))) return false; }
    else if (!(t.assignee === f.person || t.assignee === 'both')) return false;
  }
  if (f.status === 'offen' && istAbgeschlossen(t)) return false;
  if (f.status !== 'offen' && f.status !== 'alle') {
    if (GRUNDSTATUS.some(g => g.id === f.status)) { if (t.statusId || grundVon(t.status).id !== f.status) return false; }
    else if (t.statusId !== f.status) return false;
  }
  const d = t.dueDate;
  switch (f.faellig) {
    case 'ueberfaellig': return !!d && d < heute && !istAbgeschlossen(t);
    case 'heute': return !!d && d <= heute;
    case 'woche': return !!d && d <= plusTage(heute, 7);
    case 'ohne': return !d;
    default: return true;
  }
}

// ── Kommentare / Erwähnungen ───────────────────────────────────────────────

/**
 * @-Erwähnungen aus einem Kommentar: `@kevin`, `@Malin`, auch der Vorname aus dem Team („@Kevin“).
 * `personen` = Speichername + Namen (Vorname, Kurzwort). Liefert Speichernamen, ohne Doppelte.
 */
export function erwaehnungen(text: string, personen: readonly { speicher: string; namen: readonly string[] }[]): string[] {
  const woerter = Array.from(String(text ?? '').matchAll(/(^|[\s(,;])@([\p{L}\p{N}_-]{2,40})/gu)).map(m => m[2].toLocaleLowerCase('de-DE'));
  const raus: string[] = [];
  for (const w of woerter) {
    const p = personen.find(x => x.speicher.toLocaleLowerCase('de-DE') === w || x.namen.some(n => n.toLocaleLowerCase('de-DE') === w));
    if (p && !raus.includes(p.speicher)) raus.push(p.speicher);
  }
  return raus;
}

/** Anzeige-Hilfe: Fortschritt der Unteraufgaben (erledigt/gesamt) — abgebrochene zählen weder als fertig noch mit (29.09.). */
export function fortschritt(unter: readonly Pick<Task, 'status'>[]): { fertig: number; gesamt: number } {
  const zaehlt = unter.filter(u => u.status !== 'cancelled');
  return { fertig: zaehlt.filter(u => u.status === 'done').length, gesamt: zaehlt.length };
}

export type { AufgabenListe, AufgabenStatus };
