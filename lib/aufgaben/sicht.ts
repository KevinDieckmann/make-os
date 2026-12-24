// ─── MAKE OS — Aufgaben lesen (Server, 29.09., A7/A9) ───────────────────────
// Leichtgewichtig (nur Bestand + reine Regeln), damit jeder Leser es einbinden kann, ohne den ganzen Schreibweg
// (Meldungen, CRM, Konten) mitzuziehen. Zwei Wege:
//   · `ladeAufgaben`     — übernommen (Space, Unteraufgaben, Sonstige …) MIT Papierkorb: Schreibwege, Aufgaben-Seite.
//   · `ladeAufgabenSicht(person)` — übernommen OHNE Papierkorb und durch den Sichtfilter „nur ich“ (29.09.): ALLE Leser
//     (Listen, Heute, Glocke, Kalender, Board, Indizes, Manni, Brain, Suche). Seit 09.10. (E4, Kevin: „Ja, Privates bleibt privat“) dazu
//     die EINE Konto-Sicht: ein Konto „nur Business“ bekommt den Privat-Bereich gar nicht (./bereich-sicht.ts) — `sichtFuerKonto`
//     ist dieselbe Regel für Leser, die den Bestand schon haben (GET /api/state/tasks, Export, 409-Antworten). Seit 12.10. dazu die Firmen-Akte:
//     ihre Aufgaben (Schild, Vertrags-Erinnerung, Recht-Check, Beschluss-Folgen — ./firmenakte-sicht.ts) bekommt nur, wer Zugang zur Firmen-Akte
//     hat (`rechtZugangFuer`, lib/recht/server.ts — dieselbe Regel wie Unternehmen › Schild und Register).
// Nie `loadJson('tasks')` roh lesen — dort fehlt die Übernahme, und der Papierkorb stünde mitten in den Listen.
// Ausnahmen mit Grund: Art. 15/17 (lib/crm/person-bestaende.ts — auch der Papierkorb ist personenbezogen), die
// Verbindungsprüfung (lib/crm/verbindungen-laden.ts — Dateien an Papierkorb-Einträgen sind nicht „tot“) und Server-
// Schreiber, die in der Sperre anhängen.

import { loadJson } from '@/lib/store/local-db';
import { ladeKonten } from '@/lib/zugang/konten';
import { hauptInhaber, kontenImHaushaltDerInhaber } from '@/lib/zugang/inhaber';
import type { Task, TasksState } from '@/types/tasks';
import { uebernehmen } from './struktur';
import { aufgabenSicht } from './papierkorb';
import { istNurIch, darfSehen } from './sicht-regel';
import { aufgabeImPrivat, ohnePrivatBereich } from './bereich-sicht';
import { aufgabeInFirmenAkte, bestandHatFirmenAkte, hatFirmenAkte, ohneFirmenAkte } from './firmenakte-sicht';
import { privatAusgeblendetFuer } from '@/lib/zugang/konto-sicht-server';
import type { Freigabe } from '@/lib/zugang/freigabe';
import { aufgabeFrei, freieProjekte, nurFreigegeben } from './freigabe-sicht';
import { kontoSichtAus } from '@/lib/zugang/konto-sicht';

export const AUFGABEN_BESTAND_NAME = 'tasks';
const leer = (): TasksState => ({ projects: [], tasks: [], listen: [], statusEigen: [], gruppen: [], vorlagen: [] });
export const alsStand = (roh: TasksState | null | undefined): TasksState => (roh && Array.isArray(roh.tasks) ? roh : { ...leer(), ...(roh ?? {}), tasks: [] });

// ── Sichtbarkeit „nur ich“ (29.09., Kevin) — der EINE Filter für alle Lesepfade ──────────────
// Eine Aufgabe mit `sichtbarkeit: 'nur-ich'` sieht nur ihre Anlegerin (`angelegtVon`); ihre Unteraufgaben auf allen
// Ebenen erben das (sichtbar nur, wenn alle Vorfahren es sind). Ohne Person (Systemlauf) sieht man KEINE „nur ich“-Aufgabe. Wer eine fremde
// „nur ich“-Aufgabe schreiben will, bekommt 404 (lib/aufgaben/speicher.ts) — als gäbe es sie nicht.

export { istNurIch, darfSehen, nurIchBesitzer } from './sicht-regel';

/** Der Bestand, wie `person` ihn sehen darf (null = Systemlauf: ohne alle „nur ich“-Aufgaben). Rein. */
export function sichtFuer<T extends TasksState>(state: T, person: string | null | undefined): T {
  if (!state.tasks.some(istNurIch)) return state;
  const nachId = new Map(state.tasks.map(t => [t.id, t]));
  return { ...state, tasks: state.tasks.filter(t => darfSehen(t, person, nachId)) };
}

/** Nur die Aufgaben-Liste filtern (für Leser, die schon eine Liste haben). */
export function aufgabenFuerPerson<T extends Pick<Task, 'id' | 'sichtbarkeit' | 'angelegtVon' | 'parentId'>>(tasks: readonly T[], person: string | null | undefined): T[] {
  if (!tasks.some(istNurIch)) return [...tasks];
  const nachId = new Map(tasks.map(t => [t.id, t]));
  return tasks.filter(t => darfSehen(t, person, nachId));
}

/** Orte von Hand (Board › Ort) — entscheiden bei Altaufgaben mit, ob sie im Business liegen. */
export async function orgZuordnung(): Promise<Record<string, string>> {
  const f = await loadJson<{ orgs?: Record<string, string> }>('ordnung');
  return f?.orgs && typeof f.orgs === 'object' ? f.orgs : {};
}

/**
 * Personen des Haushalts des Inhabers (Speichername + Anzeigename), der Haupt-Inhaber zuerst — für „eine Verantwortliche“
 * (Prüfung + Auflösen von „both“) und Meldungen. Ohne Konten: leer (dann wird nichts umgewandelt und nichts geprüft).
 * Seit 09.10. (mehrere Inhaber): genau EINER steht vorn — der Haupt-Inhaber (lib/zugang/inhaber.ts), danach die übrigen Inhaber,
 * dann alle anderen, je in der Reihenfolge des Bestands. Mit einem Inhaber dieselbe Liste wie vorher.
 */
export async function haushaltsPersonen(): Promise<{ speicher: string; name: string; nurBusiness?: true }[]> {
  const st = await ladeKonten();
  const haupt = hauptInhaber(st);
  if (!haupt) return [];
  const rang = (k: { speicher: string; rolle: string }) => (k.speicher === haupt.speicher ? 0 : k.rolle === 'inhaber' ? 1 : 2);
  // `nurBusiness` (09.10., E4): Konto „nur Business“ — Meldungen über Privat-Aufgaben erreichen es nie, zuständig für eine wird es nicht.
  return kontenImHaushaltDerInhaber(st)
    .sort((a, b) => rang(a) - rang(b))
    .map(k => ({ speicher: k.speicher, name: k.name, ...(kontoSichtAus(st, k.speicher).nurBusiness ? { nurBusiness: true as const } : {}) }));
}
/** Nur die Speichernamen (Inhaber zuerst). */
export const haushaltsSpeicher = async (): Promise<string[]> => (await haushaltsPersonen()).map(p => p.speicher);

/**
 * Den Bestand lesen — übernommen (Space, Unteraufgaben, „both“ aufgelöst …), noch nicht gespeichert. MIT Papierkorb und
 * OHNE Sichtfilter: nur Schreibwege in der Sperre und Server-Teile, die selbst je Person filtern.
 */
export async function ladeAufgaben(orgs?: Record<string, string>): Promise<TasksState> {
  const roh = await loadJson<TasksState>(AUFGABEN_BESTAND_NAME);
  return uebernehmen(alsStand(roh), orgs ?? await orgZuordnung(), await haushaltsSpeicher()).state;
}

/**
 * Die Sicht für alle LESER: übernommen, OHNE Papierkorb und durch den Sichtfilter „nur ich“ der Person (29.09.).
 * `person` ist Pflicht: `null` = Systemlauf → keine „nur ich“-Aufgabe. So kann kein Leser den Filter vergessen.
 */
export async function ladeAufgabenSicht(person: string | null, orgs?: Record<string, string>): Promise<TasksState> {
  return sichtFuerKonto(aufgabenSicht(await ladeAufgaben(orgs)), person);
}

/**
 * Die Sicht der Person auf einen schon geladenen Bestand (09.10., E4): „nur ich“ (`sichtFuer`), für Konten „nur Business“ ohne den
 * Privat-Bereich (lib/zugang/konto-sicht.ts `privatAusblenden`, ./bereich-sicht.ts), ohne Zugang zur Firmen-Akte ohne deren Aufgaben
 * (12.10., ./firmenakte-sicht.ts), Listen verborgener Meilensteine neutral benannt.
 * `null` = Systemlauf (keine „nur ich“-Aufgabe, kein Bereichsfilter). Jede Ausgabe des Bestands an eine Person läuft hier durch.
 */
export async function sichtFuerKonto<S extends TasksState>(state: S, person: string | null): Promise<S> {
  return mitNeutralenListen(await kontoBereicheFiltern(sichtFuer(state, person), person), person);
}

/**
 * Die zwei Bereichs-Filter der Konto-Sicht auf einen Bestand, der „nur ich“ schon hinter sich hat (bzw. die Systemsicht): Privat-Bereich
 * für Konten „nur Business“ (09.10., E4) und Aufgaben der Firmen-Akte für Personen ohne Zugang zur Firmen-Akte (12.10.). Für Leser, die
 * die Systemsicht laden und für eine Person ausgeben (Schilde, Delegation, Anlegen per Route). `null` = Systemlauf: beides nicht.
 */
export async function kontoBereicheFiltern<S extends TasksState>(state: S, person: string | null | undefined): Promise<S> {
  const bereich = (await privatAusgeblendetFuer(person)) ? ohnePrivatBereich(state) : state;
  const akte = bestandHatFirmenAkte(bereich) && (await firmenAkteAusgeblendetFuer(person)) ? ohneFirmenAkte(bereich) : bereich;
  // Team-Freigaben (13.11.): ein OPERATIVES Konto sieht nur Projekte, die für es freigegeben sind (./freigabe-sicht.ts) — fail-closed.
  const { freigabeFuer } = await import('@/lib/zugang/freigabe-server');
  const f = person ? await freigabeFuer(person) : null;
  const frei = f ? nurFreigegeben(akte, person!, f) : akte;
  return ohneRegisterSpacesOhneSicht(frei, person);
}

/**
 * 24.12.: Aufgaben, Projekte und Listen in Bereichen weiterer Gesellschaften (`g-…`) nur mit Register-Sicht (`einheitenSichtFuer(person).register`) —
 * serverseitig für jede Ausgabe an eine Person (vorher nur an Manni). Fail-closed: unlesbar = keine Sicht. Systemlauf (`null`) unverändert.
 */
async function ohneRegisterSpacesOhneSicht<S extends TasksState>(state: S, person: string | null | undefined): Promise<S> {
  if (!person) return state;
  const { istRegisterSpace } = await import('@/lib/aufgaben/struktur');
  const hat = state.projects.some(p => istRegisterSpace(p.spaceId)) || state.tasks.some(t => istRegisterSpace(t.spaceId));
  if (!hat) return state;
  const { einheitenSichtFuer } = await import('@/lib/gesellschaften/sicht-server');
  if (await einheitenSichtFuer(person).then(e => e.register, () => false)) return state;
  const projekte = state.projects.filter(p => !istRegisterSpace(p.spaceId));
  const ids = new Set(projekte.map(p => p.id));
  return { ...state, projects: projekte, tasks: state.tasks.filter(t => !istRegisterSpace(t.spaceId)), listen: (state.listen ?? []).filter(l => ids.has(l.projektId)) };
}

/**
 * Bekommt diese Person die Aufgaben der Firmen-Akte NICHT (12.10.)? Dieselbe Regel wie Unternehmen › Schild, Register und Head of Recht —
 * `rechtZugangFuer` (lib/recht/server.ts: Haushalt der Inhaber + voller Haushaltszugang; nie ein Konto „nur Business“). Nicht neu erfunden,
 * nur gefragt. Systemlauf (`null`) → nein (filtert wie bisher selbst). Unlesbarer Konten-Bestand wirft (wie `privatAusgeblendetFuer`).
 */
export async function firmenAkteAusgeblendetFuer(person: string | null | undefined): Promise<boolean> {
  if (!person) return false;
  const { rechtZugangFuer } = await import('@/lib/recht/server');
  return !(await rechtZugangFuer(person));
}

/** Personen mit der Marke `ohneFirmenAkte` (kein Zugang zur Firmen-Akte) — für Meldungen und Zuständigkeit im Schreibweg (./speicher.ts). */
export async function mitFirmenAkteZugang<P extends { speicher: string }>(personen: readonly P[]): Promise<(P & { ohneFirmenAkte?: true; freigabe?: Freigabe })[]> {
  const { freigabeFuer } = await import('@/lib/zugang/freigabe-server');
  const ohne = await Promise.all(personen.map(p => firmenAkteAusgeblendetFuer(p.speicher)));
  // Team-Freigaben (13.11.): operative Konten tragen ihre Freigabe — sie werden nur für Aufgaben freigegebener Projekte zuständig/gemeldet.
  const frei = await Promise.all(personen.map(p => freigabeFuer(p.speicher)));
  return personen.map((p, i) => {
    const f = frei[i];
    const mit = ohne[i] ? { ...p, ohneFirmenAkte: true as const } : p;
    return f ? { ...mit, freigabe: { gesellschaften: f.gesellschaften, module: f.module, ...(f.mandanten ? { mandanten: f.mandanten } : {}) } } : mit;
  });
}

/**
 * Eigene Ziele nur geteilt (08.10., Gegenprüfung): die Aufgaben-Liste eines Meilensteins, der an einem nicht geteilten eigenen Ziel
 * einer anderen Person hängt (Altbestand), trägt für `person` nur einen neutralen Namen (`LISTE_NICHT_GETEILT`) — ohne Person
 * (Systemlauf) gilt das für jede Liste eines Meilensteins an einem eigenen Ziel. Kann der Bestand nicht gelesen werden, wird JEDE
 * Meilenstein-Liste neutral benannt (nie Titel auf Verdacht). Für jede Ausgabe des Aufgaben-Bestands an eine Person.
 */
export async function mitNeutralenListen<S extends TasksState>(state: S, person: string | null): Promise<S> {
  const [{ verborgeneMeilensteinListenFuer }, { listenFuerBetrachter }, { MS_LISTE_PRAEFIX }] = await Promise.all([
    import('@/lib/planung/eigene-ziele-sicht-server'), import('@/lib/planung/eigene-ziele-sicht'), import('@/lib/planung/meilenstein-aufgaben'),
  ]);
  const v = await verborgeneMeilensteinListenFuer(person);
  return listenFuerBetrachter(state, v ?? new Set((state.listen ?? []).filter(l => l.id.startsWith(MS_LISTE_PRAEFIX)).map(l => l.id)));
}

/** Bestände, von denen `mitNeutralenListen` abhängt (für ETags von Aufgaben-Antworten; Konten stehen dort schon). */
export async function neutraleListenStandNamen(): Promise<string[]> {
  const { speicherFuer } = await import('@/lib/manni/raum');
  return ['meilensteine', 'ziele', ...(await haushaltsSpeicher()).map(p => speicherFuer('ziele-eigen', p))];
}

/**
 * Ohne Papierkorb, aber OHNE Sichtfilter — nur für Systemläufe, die je Aufgabe selbst mit `darfSehen` filtern (z. B. der
 * Manni-Lauf im Namen der jeweiligen Auftraggeberin). Nie an eine Person oder ein Modell weitergeben, ohne zu filtern.
 */
export async function ladeAufgabenUngefiltert(orgs?: Record<string, string>): Promise<TasksState> {
  return aufgabenSicht(await ladeAufgaben(orgs));
}

/**
 * Kennungen der Aufgaben, die `person` NICHT sehen darf (fremde „nur ich“ samt Teilbaum) — auch im Papierkorb (08.10.,
 * Sicht-Prüfung Malin). Für Bestände, die per `aufgabeId` an Aufgaben hängen (Aufgaben-Dateien): ein Eintrag an einer
 * verborgenen Aufgabe gibt es für diese Person nicht (Liste ohne ihn, Einzelzugriff 404).
 */
/** Team-Freigaben (13.11.): die freigegebenen Projekte eines operativen Kontos — null = kein operatives Konto (keine Einschränkung). */
export async function freieProjekteFuer(person: string): Promise<Set<string> | null> {
  const { freigabeFuer } = await import('@/lib/zugang/freigabe-server');
  const f = await freigabeFuer(person);
  return f ? freieProjekte(await ladeAufgaben(), person, f) : null;
}

export async function verborgeneAufgabenFuer(person: string): Promise<Set<string>> {
  const bestand = await ladeAufgaben();
  const { tasks } = bestand;
  // Konto „nur Business“ (09.10., E4): Aufgaben im Privat-Bereich sind für diese Person ebenso verborgen (Dateien daran: 404).
  const ohnePrivat = await privatAusgeblendetFuer(person);
  // Ohne Zugang zur Firmen-Akte (12.10.): ihre Aufgaben samt Unteraufgaben ebenso (Dateien, Zeit, Suche, Ablage daran).
  const ohneAkte = hatFirmenAkte(tasks) && await firmenAkteAusgeblendetFuer(person);
  // Team-Freigaben (13.11.): für ein operatives Konto ist alles außerhalb seiner freigegebenen Projekte verborgen (Dateien daran: 404).
  const { freigabeFuer } = await import('@/lib/zugang/freigabe-server');
  const f = await freigabeFuer(person);
  if (!ohnePrivat && !ohneAkte && !f && !tasks.some(istNurIch)) return new Set();
  const nachId = new Map(tasks.map(t => [t.id, t]));
  const frei = f ? freieProjekte(bestand, person, f) : null;
  return new Set(tasks.filter(t => !darfSehen(t, person, nachId) || (ohnePrivat && aufgabeImPrivat(t, nachId)) || (ohneAkte && aufgabeInFirmenAkte(t, nachId))
    || (frei && !aufgabeFrei(t, frei, nachId))).map(t => t.id));
}
