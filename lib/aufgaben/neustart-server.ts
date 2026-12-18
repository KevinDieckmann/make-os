// ─── MAKE OS — „Neu anfangen“ (Server, 29.09.) ─────────────────────────────
// Kevin 29.09.: „Morgen alle Ziele und Aufgaben rausnehmen und neu planen.“ Ein Lauf archiviert — nie löschen:
//   1. Sicherheitskopie der betroffenen Bestände (roh) über `archivSchreiben` (verschlüsselt wie alles).
//   2. Lauf-Protokoll `planung-neustart--<haushalt>` anlegen (Kennung `na-…` kommt aus dem Browser: wer nach einem
//      Netzfehler erneut drückt, setzt DENSELBEN Lauf fort — idempotent).
//   3. Aufgaben: in EINER Sperre auf „tasks“ markieren (lib/aufgaben/neustart.ts), Serien ruhen. Ziele (geteilt +
//      persönlich je Person des Haushalts) und Meilensteine: in der Sperre ihres Bestands herausnehmen — das Protokoll
//      wird INNEN (vor dem Schreiben des Bestands) fortgeschrieben, damit nie etwas nur im Kopf des Servers liegt.
//   4. Meldungen zu archivierten Aufgaben als gelesen (Glocke), Änderungsprotokoll ohne Werte, Lauf „fertig“.
// Zurückholen (ganz oder einzeln) läuft denselben Weg rückwärts; Sperr-Reihenfolge immer Bestand außen → Protokoll innen.
// CRM (Follow-ups, Deals), Routinen, Blöcke, Vorlagen, eigene Status und der Papierkorb bleiben unberührt.
// ZUGANG (12.10., Restpunkt Sicht-Trennung): „Neu anfangen“ nimmt Aufgaben, Ziele und Meilensteine des GANZEN Haushalts heraus — Privat,
// Selbstständigkeit und die Aufgaben der Firmen-Akte eingeschlossen. Darum nur für VOLLE Mitglieder: ein Konto „nur Business“
// (`finanzRecht: 'business'`) bekommt Vorschau, Archiv, Neustart und Zurückholen mit 403 (`nurVolleMitglieder`) — keine Teil-Sicht, die einen
// Lauf je Bereich zuschneiden müsste (das Archiv eines Laufs mischt Bereiche, „Alles zurückholen“ ebenso). Entschieden NUR über die
// Konto-Sicht (lib/zugang/konto-sicht.ts), dieselbe Regel wie für jeden anderen Leser.

import { loadJson, updateJson, updateJsonAsync } from '@/lib/store/local-db';
import { archivSchreiben, archivZeit } from '@/lib/store/archiv';
import { protokolliere, type Aenderung, type Wer } from '@/lib/store/aenderungsprotokoll';
import { ladeKonten } from '@/lib/zugang/konten';
import { kontenImHaushaltDerInhaber } from '@/lib/zugang/inhaber';
import { kontoSicht } from '@/lib/zugang/konto-sicht-server';
import { speicherFuer } from '@/lib/manni/raum';
import { karteiHaushalt } from '@/lib/crm/sperrliste';
import { meldungenSicht, meldungenGelesen } from '@/lib/meldungen/speicher';
import type { TasksState } from '@/types/tasks';
import { uebernehmen } from './struktur';
import { alsStand, orgZuordnung, darfSehen } from './sicht';
import { aufgabenSchreiben, AUFGABEN_BESTAND } from './umbau';
import {
  aufgabenArchivieren, aufgabenZurueck, aufgabenVorschau, imArchiv, leerErfasst, LAUF_ID, archivSicht,
  type AufgabenAuswahl, type ArchivAufgabe, type ArchivProjekt, type ArchivSerie, type AufgabenErfasst, type AufgabenVorschau,
} from './neustart';
import {
  zieleHerausnehmen, zieleZurueck, zieleZahl, zieleDatei, meilensteineHerausnehmen, meilensteineZurueck, meilensteineDatei,
  type ArchivFokus, type ArchivMeilenstein, type ArchivZiel,
} from '@/lib/planung/neustart';
import { ZIEL_HORIZONTE, type ZielHorizont } from '@/lib/planung/typen';
import { lesbareEigentuemerFuer, verborgeneZieleFuer } from '@/lib/planung/eigene-ziele-sicht-server';
import { meilensteinVerborgen } from '@/lib/planung/eigene-ziele-sicht';

export const MEILENSTEINE_BESTAND = 'meilensteine';
export const ZIELE_BESTAND = 'ziele';
export const neustartSpeicher = (haushalt: string) => `planung-neustart--${haushalt}`;

export interface NeustartZurueck { art: 'alles' | 'projekt' | 'aufgabe' | 'ziel' | 'meilenstein'; id: string; am: string; von: string }
export interface NeustartLauf {
  id: string;
  am: string;
  von: string;
  status: 'begonnen' | 'fertig';
  /** Name der Sicherheitskopie im Archiv (vorher, roh). */
  kopie?: string;
  aufgaben: AufgabenErfasst;
  ziele: ArchivZiel[];
  fokus: ArchivFokus[];
  meilensteine: ArchivMeilenstein[];
  meldungenGelesen: number;
  zurueck: NeustartZurueck[];
  /** Davon Unteraufgaben (für den Bericht „n Aufgaben, dazu n Unteraufgaben“). */
  unteraufgaben?: number;
}
interface NeustartBestand { laeufe: NeustartLauf[] }

const bestand = (roh: NeustartBestand | null | undefined): NeustartBestand => ({ laeufe: Array.isArray(roh?.laeufe) ? roh!.laeufe : [] });

/** Die Personen des Haushalts (Speichernamen) — je Person gibt es einen persönlichen Ziele-Bestand. */
async function haushaltsPersonen(): Promise<string[]> {
  return kontenImHaushaltDerInhaber(await ladeKonten()).map(k => k.speicher);
}

/**
 * Die Ziele-Bestände, die ein Neustart dieser Person anfasst: der geteilte + ihr EIGENER. Seit 08.10. (Kevin: eigene Ziele nur
 * geteilt lesbar, nie fremd schreiben) nie mehr die eigenen Ziele der anderen Personen — die nimmt jede Person mit ihrem eigenen
 * „Neu anfangen“ heraus. Ohne Person (nur Altaufrufer) der geteilte Bestand allein.
 */
export async function zieleBestaende(person?: string | null): Promise<string[]> {
  return Array.from(new Set([ZIELE_BESTAND, ...(person ? [speicherFuer('ziele-eigen', person)] : [])]));
}

/** Welche Ziele-Bestände diese Person im Archiv SEHEN darf: geteilt, eigener, und eigene anderer, die sie mit ihr teilen. */
async function zieleBestaendeLesbar(person: string | null): Promise<Set<string>> {
  const lesbar = await lesbareEigentuemerFuer(person);
  return new Set([ZIELE_BESTAND, ...Array.from(lesbar).map(p => speicherFuer('ziele-eigen', p))]);
}

// ── Vorschau ──────────────────────────────────────────────────────────────

export interface NeustartVorschau extends AufgabenVorschau {
  ziele: number;
  /** Ziele je Horizont (über alle Bestände). */
  zieleJe: Record<ZielHorizont, number>;
  meilensteine: number;
  fokus: number;
}

export async function neustartVorschau(person: string | null = null): Promise<NeustartVorschau> {
  await nurVolleMitglieder(person);
  const orgs = await orgZuordnung();
  const tasks = uebernehmen(alsStand(await loadJson<TasksState>(AUFGABEN_BESTAND)), orgs).state;
  const zieleJe = Object.fromEntries(ZIEL_HORIZONTE.map(h => [h, 0])) as Record<ZielHorizont, number>;
  let ziele = 0, fokus = 0;
  // Nur, was ein Neustart dieser Person anfasst (geteilt + eigene) — die eigenen Ziele der anderen zählen nicht mit (08.10.).
  for (const s of await zieleBestaende(person)) {
    const d = zieleDatei(await loadJson<unknown>(s));
    ziele += zieleZahl(d);
    for (const h of ZIEL_HORIZONTE) zieleJe[h] += d[h].length;
    fokus += Object.values(d.fokus ?? {}).filter(v => typeof v === 'string' && v.trim()).length;
  }
  const verborgen = await verborgeneZieleFuer(person);
  const meilensteine = meilensteineDatei(await loadJson<unknown>(MEILENSTEINE_BESTAND)).meilensteine.filter(m => !meilensteinVerborgen(m, verborgen)).length;
  return { ...aufgabenVorschau(tasks), ziele, zieleJe, meilensteine, fokus };
}

// ── Neu anfangen ──────────────────────────────────────────────────────────

export class NeustartFehler extends Error { constructor(msg: string, readonly status = 400) { super(msg); } }

/** 403-Satz für Konten „nur Business“ (ein Satz für Vorschau, Archiv, Neustart und Zurückholen). */
export const NEUSTART_NUR_VOLL = 'Neu anfangen betrifft den ganzen Haushalt, auch Privat und die Firmen-Akte — dieses Konto sieht nur den Business-Bereich. Nichts geändert.';

/**
 * Darf diese Person „Neu anfangen“ sehen und ausführen? Nur volle Mitglieder des Haushalts (im Haushalt der Inhaber, nicht
 * `finanzRecht: 'business'`). Wirft `NeustartFehler` 403 — vor jedem Lesen und Schreiben. `null` = Systemlauf ohne Person: die Route lässt
 * ihn nie durch, hier nur der Vollständigkeit halber ohne Prüfung.
 */
export async function nurVolleMitglieder(person: string | null | undefined): Promise<void> {
  if (person == null) return;
  const k = await kontoSicht(person);
  if (!k || !k.privat) throw new NeustartFehler(NEUSTART_NUR_VOLL, 403);
}

const vereint = (a: readonly string[], b: readonly string[]) => Array.from(new Set([...a, ...b]));
function erfasstVereinen(a: AufgabenErfasst, b: AufgabenErfasst): AufgabenErfasst {
  const schon = new Set(a.pausiert.map(p => `${p.art}:${p.id}`));
  return {
    projekte: vereint(a.projekte, b.projekte), gruppen: vereint(a.gruppen, b.gruppen), listen: vereint(a.listen, b.listen), aufgaben: vereint(a.aufgaben, b.aufgaben),
    pausiert: [...a.pausiert, ...b.pausiert.filter(p => !schon.has(`${p.art}:${p.id}`))],
  };
}
const zielSchluessel = (z: Pick<ArchivZiel, 'speicher' | 'horizont'> & { ziel: { id: string } }) => `${z.speicher}|${z.horizont}|${z.ziel.id}`;

export interface NeustartErgebnis { lauf: NeustartLauf; schon: boolean }

/**
 * Den Neustart ausführen (oder einen abgebrochenen Lauf mit derselben Kennung fortsetzen). Wirft `NeustartFehler`.
 * `person` = wer gedrückt hat (Haushalt des Inhabers, von der Route geprüft).
 */
export async function neuAnfangen(o: { laufId: string; person: string; wer?: Wer; jetzt?: Date }): Promise<NeustartErgebnis> {
  await nurVolleMitglieder(o.person);
  if (!LAUF_ID.test(o.laufId)) throw new NeustartFehler('Ungültige Lauf-Kennung.');
  const jetzt = (o.jetzt ?? new Date()).toISOString();
  const name = neustartSpeicher(await karteiHaushalt());
  const vorhanden = bestand(await loadJson<NeustartBestand>(name)).laeufe.find(l => l.id === o.laufId);
  if (vorhanden?.status === 'fertig') return { lauf: vorhanden, schon: true };
  const zielSpeicher = await zieleBestaende(o.person);

  // 1 + 2: Sicherheitskopie (vorher, roh) und Lauf anlegen — nur beim ersten Anlauf dieser Kennung.
  if (!vorhanden) {
    const kopie = {
      tasks: await loadJson<unknown>(AUFGABEN_BESTAND),
      meilensteine: await loadJson<unknown>(MEILENSTEINE_BESTAND),
      ziele: Object.fromEntries(await Promise.all(zielSpeicher.map(async s => [s, await loadJson<unknown>(s)] as const))),
    };
    const datei = await archivSchreiben(`neustart-${o.laufId}-${archivZeit(jetzt)}.json`, kopie);
    await updateJson<NeustartBestand>(name, cur => {
      const b = bestand(cur);
      if (b.laeufe.some(l => l.id === o.laufId)) return b;
      const lauf: NeustartLauf = { id: o.laufId, am: jetzt, von: o.person, status: 'begonnen', kopie: datei, aufgaben: leerErfasst(), ziele: [], fokus: [], meilensteine: [], meldungenGelesen: 0, zurueck: [] };
      return { laeufe: [...b.laeufe, lauf] };
    });
  }
  const laufAendern = (f: (l: NeustartLauf) => NeustartLauf) => updateJson<NeustartBestand>(name, cur => {
    const b = bestand(cur);
    return { laeufe: b.laeufe.map(l => (l.id === o.laufId ? f(l) : l)) };
  });

  // 3a: Aufgaben — eine Sperre auf „tasks“, das Protokoll des Laufs innen.
  const orgs = await orgZuordnung();
  let erfasst = leerErfasst();
  await aufgabenSchreiben(async roh => {
    if (!roh) return roh;
    const basis = uebernehmen(alsStand(roh), orgs).state;
    const r = aufgabenArchivieren(basis, o.laufId, jetzt);
    erfasst = r.erfasst;
    if (r.state === basis) return roh;
    const eltern = new Map(basis.tasks.map(t => [t.id, t.parentId]));
    const unter = r.erfasst.aufgaben.filter(id => !!eltern.get(id)).length;
    await laufAendern(l => ({ ...l, aufgaben: erfasstVereinen(l.aufgaben, r.erfasst), unteraufgaben: (l.unteraufgaben ?? 0) + unter }));
    return r.state;
  }, jetzt);

  // 3b: Ziele (geteilt + persönlich) und Fokus.
  const zieleProtokoll: { speicher: string; ids: string[] }[] = [];
  for (const s of zielSpeicher) {
    if ((await loadJson<unknown>(s)) === null) continue;
    await updateJsonAsync<Record<string, unknown>>(s, async cur => {
      const r = zieleHerausnehmen(cur, s);
      if (!r.ziele.length && !r.fokus) return cur as Record<string, unknown>;
      await laufAendern(l => {
        const schon = new Set(l.ziele.map(zielSchluessel));
        return { ...l, ziele: [...l.ziele, ...r.ziele.filter(z => !schon.has(zielSchluessel(z)))], fokus: r.fokus ? [...l.fokus, r.fokus] : l.fokus };
      });
      zieleProtokoll.push({ speicher: s, ids: r.ziele.map(z => z.ziel.id) });
      return r.rest;
    });
  }

  // 3c: Meilensteine — ohne die (Altbestand), die an einem nicht geteilten eigenen Ziel einer anderen Person hängen (08.10.).
  let msIds: string[] = [];
  const verborgen = await verborgeneZieleFuer(o.person);
  if ((await loadJson<unknown>(MEILENSTEINE_BESTAND)) !== null) {
    await updateJsonAsync<Record<string, unknown>>(MEILENSTEINE_BESTAND, async cur => {
      const r = meilensteineHerausnehmen(cur, m => meilensteinVerborgen(m, verborgen));
      if (!r.raus.length) return cur as Record<string, unknown>;
      await laufAendern(l => {
        const schon = new Set(l.meilensteine.map(m => m.meilenstein.id));
        return { ...l, meilensteine: [...l.meilensteine, ...r.raus.filter(m => !schon.has(m.meilenstein.id))] };
      });
      msIds = r.raus.map(m => m.meilenstein.id);
      return r.rest;
    });
  }

  // 4: Meldungen zu archivierten Aufgaben gelesen, Änderungsprotokoll, fertig.
  const endLauf = bestand(await loadJson<NeustartBestand>(name)).laeufe.find(l => l.id === o.laufId);
  const gelesen = await meldungenLesen(new Set(endLauf?.aufgaben.aufgaben ?? erfasst.aufgaben));
  await protokollAufgaben(erfasst, ['archiviertAm', 'archivId'], o.wer);
  for (const z of zieleProtokoll) await protokolliere(z.speicher, z.ids.map(id => ({ op: 'geloescht' as const, id, felder: ['neustart'] })), o.wer);
  if (msIds.length) await protokolliere(MEILENSTEINE_BESTAND, msIds.map(id => ({ op: 'geloescht' as const, id, felder: ['neustart'] })), o.wer);
  const fertig = await laufAendern(l => ({ ...l, status: 'fertig', meldungenGelesen: l.meldungenGelesen + gelesen }));
  return { lauf: fertig.laeufe.find(l => l.id === o.laufId)!, schon: false };
}

/** Ungelesene Meldungen (Glocke) zu diesen Aufgaben für jede Person des Haushalts als gelesen markieren. Wirft nie. */
async function meldungenLesen(aufgaben: ReadonlySet<string>): Promise<number> {
  if (!aufgaben.size) return 0;
  let n = 0;
  for (const p of await haushaltsPersonen()) {
    try {
      const sicht = await meldungenSicht(p);
      const ids = sicht.meldungen.filter(m => !m.gelesen && !m.virtuell && m.bezug?.art === 'aufgabe' && aufgaben.has(m.bezug.id)).map(m => m.id);
      if (ids.length) { await meldungenGelesen(p, { ids }); n += ids.length; }
    } catch { /* Glocke ist Beiwerk — der Neustart hängt nicht an ihr */ }
  }
  return n;
}

async function protokollAufgaben(e: Pick<AufgabenErfasst, 'projekte' | 'gruppen' | 'listen' | 'aufgaben'>, felder: string[], wer?: Wer): Promise<void> {
  const a: Aenderung[] = [
    ...e.projekte.map(id => ({ liste: 'projects', op: 'geaendert' as const, id, felder })),
    ...e.gruppen.map(id => ({ liste: 'gruppen', op: 'geaendert' as const, id, felder })),
    ...e.listen.map(id => ({ liste: 'listen', op: 'geaendert' as const, id, felder })),
    ...e.aufgaben.map(id => ({ liste: 'tasks', op: 'geaendert' as const, id, felder })),
  ];
  await protokolliere(AUFGABEN_BESTAND, a, wer);
}

// ── Archiv lesen ──────────────────────────────────────────────────────────

export type { ArchivAufgabe, ArchivProjekt, ArchivSerie };
export interface ArchivLaufSicht {
  id: string; am: string; von: string; status: NeustartLauf['status'];
  projekte: ArchivProjekt[];
  /** Hauptaufgaben ohne archiviertes Projekt (Sonstige oder ein Projekt, das stehen blieb). */
  aufgaben: ArchivAufgabe[];
  ziele: { speicher: string; horizont: ZielHorizont; id: string; titel: string; erledigt: boolean; zurueck: boolean }[];
  meilensteine: { id: string; titel: string; faellig?: string; erledigt: boolean; zurueck: boolean }[];
  serien: ArchivSerie[];
  /** Noch im Archiv (für „Alles zurückholen“). */
  offen: number;
}

/**
 * Die Läufe des Haushalts für die Ansicht „Archiv“, neueste zuerst — Titel aus dem aktuellen Bestand. Sichtfilter „nur ich“:
 * fremde „nur ich“-Aufgaben (und ihre Unteraufgaben) erscheinen nicht — „Alles wiederherstellen“ holt sie trotzdem mit zurück.
 */
export async function neustartArchiv(person: string | null): Promise<ArchivLaufSicht[]> {
  await nurVolleMitglieder(person);
  const name = neustartSpeicher(await karteiHaushalt());
  const laeufe = bestand(await loadJson<NeustartBestand>(name)).laeufe;
  if (!laeufe.length) return [];
  const tasks = uebernehmen(alsStand(await loadJson<TasksState>(AUFGABEN_BESTAND)), await orgZuordnung()).state;
  const alleNachId = new Map(tasks.tasks.map(t => [t.id, t]));
  const sichtbar = (t: TasksState['tasks'][number]) => darfSehen(t, person, alleNachId);
  // Eigene Ziele (08.10.): aus älteren Läufen (die noch alle Bestände nahmen) nur der geteilte, der eigene und die eigenen anderer,
  // die sie mit dieser Person teilen — sonst nichts (kein Titel, keine Kennung, keine Zahl).
  const zielBestaende = await zieleBestaendeLesbar(person);
  const verborgenJetzt = await verborgeneZieleFuer(person);
  return laeufe.slice().reverse().map(l => {
    // Verborgen: Ziele, die heute nicht lesbar sind, und die archivierten eigenen Ziele anderer aus diesem Lauf — ihre Meilensteine auch.
    const verborgen = new Set([...verborgenJetzt, ...l.ziele.filter(z => !zielBestaende.has(z.speicher)).map(z => z.ziel.id)]);
    const vomLauf = (x: { archiviertAm?: string; archivId?: string } | undefined) => !!x && imArchiv(x) && x.archivId === l.id;
    // Projekte, lose Aufgaben und Serien rein (lib/aufgaben/neustart.ts `archivSicht`, Sichtprüfung 29.09., F6).
    const { projekte, aufgaben, serien } = archivSicht(tasks, l.id, l.aufgaben, sichtbar);
    const ziele = l.ziele.filter(z => zielBestaende.has(z.speicher)).map(z => ({ speicher: z.speicher, horizont: z.horizont, id: z.ziel.id, titel: z.ziel.titel, erledigt: !!z.ziel.erledigt, zurueck: !!z.zurueckAm }));
    const meilensteine = l.meilensteine.filter(m => !meilensteinVerborgen(m.meilenstein, verborgen)).map(m => ({ id: m.meilenstein.id, titel: m.meilenstein.titel, ...(m.meilenstein.faellig ? { faellig: m.meilenstein.faellig } : {}), erledigt: !!m.meilenstein.erledigt, zurueck: !!m.zurueckAm }));
    const offen = tasks.tasks.filter(vomLauf).length + tasks.projects.filter(vomLauf).length + ziele.filter(z => !z.zurueck).length + meilensteine.filter(m => !m.zurueck).length;
    return { id: l.id, am: l.am, von: l.von, status: l.status, projekte, aufgaben, ziele, meilensteine, serien, offen };
  });
}

// ── Zurückholen ───────────────────────────────────────────────────────────

export type NeustartAuswahl = AufgabenAuswahl | { art: 'ziel'; speicher: string; horizont: ZielHorizont; id: string } | { art: 'meilenstein'; id: string };
export interface ZurueckBericht { aufgaben: number; projekte: number; ziele: number; meilensteine: number; schon: number }

/** Ganz oder einzeln zurückholen. Idempotent: schon Zurückgeholtes zählt als `schon`/0. */
export async function neustartZurueck(o: { laufId: string; auswahl: NeustartAuswahl; person: string; wer?: Wer; jetzt?: Date }): Promise<ZurueckBericht> {
  await nurVolleMitglieder(o.person);
  if (!LAUF_ID.test(o.laufId)) throw new NeustartFehler('Ungültige Lauf-Kennung.');
  const jetzt = (o.jetzt ?? new Date()).toISOString();
  const name = neustartSpeicher(await karteiHaushalt());
  const lauf = bestand(await loadJson<NeustartBestand>(name)).laeufe.find(l => l.id === o.laufId);
  if (!lauf) throw new NeustartFehler('Diesen Neustart gibt es nicht (mehr).', 404);
  const a = o.auswahl;
  const bericht: ZurueckBericht = { aufgaben: 0, projekte: 0, ziele: 0, meilensteine: 0, schon: 0 };
  const merke = (art: NeustartZurueck['art'], id: string) => ({ art, id, am: jetzt, von: o.person });
  const laufAendern = (f: (l: NeustartLauf) => NeustartLauf) => updateJson<NeustartBestand>(name, cur => {
    const b = bestand(cur);
    return { laeufe: b.laeufe.map(l => (l.id === o.laufId ? f(l) : l)) };
  });

  // Aufgaben (alles | projekt | aufgabe)
  if (a.art === 'alles' || a.art === 'projekt' || a.art === 'aufgabe') {
    const orgs = await orgZuordnung();
    let erg: { projekte: string[]; gruppen: string[]; listen: string[]; aufgaben: string[] } = { projekte: [], gruppen: [], listen: [], aufgaben: [] };
    await aufgabenSchreiben(async roh => {
      if (!roh) return roh;
      const basis = uebernehmen(alsStand(roh), orgs).state;
      const r = aufgabenZurueck(basis, o.laufId, a, lauf.aufgaben.pausiert);
      erg = r;
      if (r.state === basis) return roh;
      await laufAendern(l => ({ ...l, zurueck: [...l.zurueck, merke(a.art, a.art === 'alles' ? '*' : a.id)] }));
      return r.state;
    }, jetzt);
    bericht.aufgaben = erg.aufgaben.length; bericht.projekte = erg.projekte.length;
    if (erg.aufgaben.length || erg.projekte.length || erg.listen.length || erg.gruppen.length) await protokollAufgaben(erg, ['archiviertAm', 'archivId'], o.wer);
  }

  // Ziele (alles | ziel) — zurückgeschrieben wird nur in Bestände, die diese Person schreiben darf (geteilt + eigener, 08.10.);
  // die eigenen Ziele anderer Personen aus älteren Läufen holt deren Eigentümerin selbst zurück. Ein einzelnes fremdes Ziel → 403.
  const schreibbar = new Set(await zieleBestaende(o.person));
  if (a.art === 'ziel' && !schreibbar.has(a.speicher)) throw new NeustartFehler('Dieses Ziel gehört einer anderen Person — sie holt es selbst zurück.', 403);
  if (a.art === 'alles' || a.art === 'ziel') {
    const gewaehlt = lauf.ziele.filter(z => !z.zurueckAm && schreibbar.has(z.speicher) && (a.art === 'alles' || (z.speicher === a.speicher && z.horizont === a.horizont && z.ziel.id === a.id)));
    const speicherListe = Array.from(new Set([...gewaehlt.map(z => z.speicher), ...(a.art === 'alles' ? lauf.fokus.filter(f => !f.zurueckAm && schreibbar.has(f.speicher)).map(f => f.speicher) : [])]));
    for (const s of speicherListe) {
      const eintraege = gewaehlt.filter(z => z.speicher === s);
      const fokus = a.art === 'alles' ? lauf.fokus.find(f => f.speicher === s && !f.zurueckAm) ?? null : null;
      await updateJsonAsync<Record<string, unknown>>(s, async cur => {
        const r = zieleZurueck(cur, eintraege, fokus);
        bericht.ziele += r.zurueck.length; bericht.schon += r.schon.length;
        const erledigt = new Set([...r.zurueck, ...r.schon]);
        await laufAendern(l => ({
          ...l,
          ziele: l.ziele.map(z => (z.speicher === s && !z.zurueckAm && erledigt.has(z.ziel.id) && eintraege.some(e => e.horizont === z.horizont && e.ziel.id === z.ziel.id) ? { ...z, zurueckAm: jetzt } : z)),
          fokus: fokus ? l.fokus.map(f => (f.speicher === s && !f.zurueckAm ? { ...f, zurueckAm: jetzt } : f)) : l.fokus,
          zurueck: r.zurueck.length ? [...l.zurueck, ...(a.art === 'ziel' ? [merke('ziel', a.id)] : [])] : l.zurueck,
        }));
        if (r.zurueck.length) await protokolliere(s, r.zurueck.map(id => ({ op: 'neu' as const, id, felder: ['neustart-zurueck'] })), o.wer);
        return r.datei;
      });
    }
  }

  // Meilensteine (alles | meilenstein) — die an einem für diese Person verborgenen Ziel hängen (08.10.), holt nur die Eigentümerin zurück.
  if (a.art === 'alles' || a.art === 'meilenstein') {
    const lesbarB = await zieleBestaendeLesbar(o.person);
    const verborgen = new Set([...await verborgeneZieleFuer(o.person), ...lauf.ziele.filter(z => !lesbarB.has(z.speicher)).map(z => z.ziel.id)]);
    if (a.art === 'meilenstein' && lauf.meilensteine.some(m => m.meilenstein.id === a.id && meilensteinVerborgen(m.meilenstein, verborgen))) throw new NeustartFehler('Dieser Meilenstein gehört zu einem Ziel einer anderen Person — sie holt ihn selbst zurück.', 403);
    const gewaehlt = lauf.meilensteine.filter(m => !m.zurueckAm && !meilensteinVerborgen(m.meilenstein, verborgen) && (a.art === 'alles' || m.meilenstein.id === a.id));
    if (gewaehlt.length) {
      await updateJsonAsync<Record<string, unknown>>(MEILENSTEINE_BESTAND, async cur => {
        const r = meilensteineZurueck(cur, gewaehlt);
        bericht.meilensteine += r.zurueck.length; bericht.schon += r.schon.length;
        const erledigt = new Set([...r.zurueck, ...r.schon]);
        await laufAendern(l => ({
          ...l,
          meilensteine: l.meilensteine.map(m => (!m.zurueckAm && erledigt.has(m.meilenstein.id) ? { ...m, zurueckAm: jetzt } : m)),
          zurueck: r.zurueck.length && a.art === 'meilenstein' ? [...l.zurueck, merke('meilenstein', a.id)] : l.zurueck,
        }));
        if (r.zurueck.length) await protokolliere(MEILENSTEINE_BESTAND, r.zurueck.map(id => ({ op: 'neu' as const, id, felder: ['neustart-zurueck'] })), o.wer);
        return r.datei;
      });
    }
  }
  return bericht;
}
