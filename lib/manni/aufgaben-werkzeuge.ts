// ─── Manni an Aufgaben (Paket C4, 28.09. spät) — Schreibwege und Werkzeuge ────
// Vorgabe: „Manni soll ihre eigenen Aufgaben und Stapel bekommen, die sie abarbeiten kann und wir freigeben.“
// Regeln rein in lib/aufgaben/manni.ts; der Lauf in lib/manni/aufgaben-lauf.ts; Route /api/aufgaben/zoe.
//
// Hier: jede Änderung an einer Aufgabe läuft über den EINEN Schreibweg `aufgabenAendern` (Stand je Zeile, 409,
// Verlauf, Änderungsprotokoll, Meldungen) — frisch gelesen, mit dem Stand der gelesenen Zeile; ohne Stand vom
// Browser wird bei „inzwischen geändert“ neu gelesen und neu angewandt (nie still überschrieben).
//   · An Manni geben / zurückholen (Person, optional Hinweis als Kommentar „Hinweis an Manni: …“)
//   · Vorschlag freigeben — übernimmt Entwurf, Unteraufgaben, Status, Deadline (nur die Auftraggeberin)
//   · Vorschlag ablehnen — optional Grund, optional „nochmal mit Hinweis“ zurück an Manni
//   · Werkzeuge fürs Gespräch: `meine_aufgaben` (lesen), `aufgabe_an_zoe` (übergeben) — nur Personen im Haushalt
//     des Inhabers. Das Übernehmen ist bewusst KEIN Werkzeug: Vorschläge mit Bezug „aufgabe“ entscheidet nur
//     /api/manni/stapel bzw. /api/aufgaben/zoe über `vorschlagFreigeben` — ein eingeschleuster Werkzeug-Aufruf
//     kann so keinen eigenen „Aufgaben-Vorschlag“ in den Stapel legen.
// Manni versendet nichts und löscht nichts: kein Werkzeug hier schreibt nach außen oder entfernt eine Aufgabe.
// Seit 29.09. (#94–#97): Freigabe vergleicht den Stand beim Vorschlag (`eingabe._stand`) mit dem jetzigen — hat jemand
// Status/Deadline inzwischen geändert, 409 mit Diff statt Überschreiben (außer ausdrücklich `trotzdem`); einzelne Felder
// lassen sich abwählen (Häkchen); eine Deadline in der Vergangenheit wird nicht übernommen; der freigegebene Eintrag trägt
// die Vorher-Werte (`_vorher`, `_nachher`, `_neue`) und Charge (`_charge`, bei Sammelfreigabe `_sammel`) für
// „Charge rückgängig“ (lib/manni/aufgaben-charge.ts). Schlüssel mit „_“ kommen nie vom Browser.

import type { Task, TasksState, AufgabeKommentar, ManniAuftrag, EigenesFeld, AufgabeBezug } from '@/types/tasks';
import { EXTRAS_SCHEMA, extrasVorschau } from './aufgaben-extras';
import { ladeAufgabenSicht, aufgabenAendern, type AufgabenOps } from '@/lib/aufgaben/speicher';
import { AUFGABEN_GRENZEN } from '@/lib/aufgaben/saeubern';
import { fingerabdruck } from '@/lib/store/fingerabdruck';
import { personImHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { localDay } from '@/lib/zeit';
import {
  auftraggeberinVon, darfAnManni, vorschlagAnwenden, vorschlagSauber, vorschlagZeile, manniAufgaben, standAbweichung, konfliktText, manniStandLesen,
  MANNI_AUFGABE_WERKZEUG, MANNI_STATUS_LABEL, MANNI_VORSCHLAG_GRENZEN, type ManniVorschlagInhalt, type ManniKonflikt, type ManniStand,
} from '@/lib/aufgaben/manni';
import { suchPasst } from '@/lib/text/such-norm';
import { hole, entscheide, beanspruche, loslassen, type Vorschlag } from './stapel';
import { notiere } from './protokoll';
import type { Risiko, Vorschau } from './register';
import type { StapelArtFreigabe } from './stapel-arten';
import { neueKennung } from '@/lib/kennung';
import { fehlschlag, klasseAusStatus, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';

export type ManniErgebnis<T = Task> = { ok: true; wert: T } | { ok: false; status: 400 | 403 | 404 | 409 | 413; fehler: string; konflikt?: boolean; /** Seit dem Vorschlag geändert (#95). */ diff?: ManniKonflikt[] };
const nein = (status: 400 | 403 | 404 | 409 | 413, fehler: string, konflikt = false, diff?: ManniKonflikt[]): { ok: false; status: 400 | 403 | 404 | 409 | 413; fehler: string; konflikt?: boolean; diff?: ManniKonflikt[] } => ({ ok: false, status, fehler, ...(konflikt ? { konflikt } : {}), ...(diff?.length ? { diff } : {}) });
const kurz = (t: string, n = 80) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const kennung = (p: string) => neueKennung(p);

type Aenderung = { task: Task; neue?: Task[]; kommentar?: AufgabeKommentar } | { fehler: string; status: 400 | 403 | 404 | 409 | 413; diff?: ManniKonflikt[] };

/**
 * Eine Aufgabe über den Schreibweg ändern: frisch lesen → `aendern` → schreiben mit dem Stand der gelesenen Zeile.
 * Mit `stand` (vom Browser) genau ein Versuch — veraltet → 409 (`konflikt`). Ohne: bis zu 3 Versuche.
 */
export async function aufgabeManniAendern(id: string, aendern: (t: Task, state: TasksState) => Aenderung, opt: {
  person: string; zoe?: boolean; stand?: string; jetzt?: string;
}): Promise<ManniErgebnis> {
  const versuche = opt.stand ? 1 : 3;
  for (let i = 0; i < versuche; i++) {
    const state = await ladeAufgabenSicht(opt.person); // Sichtfilter „nur ich“ (29.09.)
    const t = state.tasks.find(x => x.id === id);
    if (!t) return nein(404, 'Aufgabe nicht gefunden.');
    const stand = fingerabdruck(t as unknown as Record<string, unknown>);
    if (opt.stand && opt.stand !== stand) return nein(409, 'Jemand hat die Aufgabe inzwischen geändert — Stand neu geladen, bitte noch einmal.', true);
    const a = aendern(t, state);
    if ('fehler' in a) return nein(a.status, a.fehler, false, a.diff);
    const jetzt = opt.jetzt ?? new Date().toISOString();
    const ops: AufgabenOps = { tasks: [], projects: [], listen: [], statusEigen: [], gruppen: [], vorlagen: [] };
    const task = a.kommentar ? { ...a.task, kommentare: [...(t.kommentare ?? []), a.kommentar] } : a.task;
    if (task.kommentare && task.kommentare.length > AUFGABEN_GRENZEN.kommentare) return nein(413, `Abgelehnt: höchstens ${AUFGABEN_GRENZEN.kommentare} Kommentare an einer Aufgabe.`);
    ops.tasks.push({ op: 'upsert', eintrag: task, stand, ...(a.kommentar ? { mitKommentaren: true } : {}) });
    for (const n of a.neue ?? []) ops.tasks.push({ op: 'upsert', eintrag: n });
    // Nur dieser Weg darf `zoe.status` ändern (per PATCH wird es ignoriert, 29.09. #78).
    const r = await aufgabenAendern(ops, { person: opt.person, wer: { art: opt.zoe ? 'zoe' : 'person', person: opt.person }, jetzt, zoeStatus: true });
    if (r.ok) return { ok: true, wert: r.state?.tasks.find(x => x.id === id) ?? task };
    if (r.konflikte?.length && i < versuche - 1) continue;
    if (r.konflikte?.length) return nein(409, r.fehler ?? 'Inzwischen geändert.', true);
    return nein(r.status === 200 ? 409 : r.status, r.fehler ?? 'Nicht gespeichert.');
  }
  return nein(409, 'Inzwischen geändert.', true);
}

const ohneManni = (t: Task): Task => { const { zoe: _z, ...rest } = t; return rest as Task; };

// ── An Manni geben / zurückholen ─────────────────────────────────────────────

/** „An Manni geben“: `zoe.status = offen`; die gebende Person ist die Auftraggeberin (`zoe.von`), der Hinweis steht in `zoe.hinweis`. */
export async function anManniGeben(id: string, person: string, opt: { hinweis?: string; stand?: string; durchZoe?: boolean } = {}): Promise<ManniErgebnis> {
  if (!(await personImHaushaltDesInhabers(person))) return nein(403, 'Nur im Haushalt des Inhabers.');
  const hinweis = (opt.hinweis ?? '').replace(/\u0000/g, '').trim();
  if (hinweis.length > MANNI_VORSCHLAG_GRENZEN.hinweis) return nein(413, `Abgelehnt: der Hinweis an Manni ist länger als ${MANNI_VORSCHLAG_GRENZEN.hinweis} Zeichen.`);
  const jetzt = new Date().toISOString();
  const r = await aufgabeManniAendern(id, t => {
    if (!darfAnManni(t)) return { status: 409, fehler: t.status === 'done' ? 'Die Aufgabe ist erledigt.' : `Manni hat die Aufgabe schon (${MANNI_STATUS_LABEL[t.zoe!.status]}).` };
    // Nach einer Ablehnung bleibt der alte Vorschlag verknüpft — Manni liest daraus den Grund.
    const zoe: ManniAuftrag = { status: 'offen', von: person, ...(hinweis ? { hinweis } : {}), ...(t.zoe?.status === 'abgelehnt' && t.zoe.stapelId ? { stapelId: t.zoe.stapelId } : {}) };
    return { task: { ...t, zoe, updatedAt: jetzt } };
  }, { person, stand: opt.stand, jetzt, zoe: opt.durchZoe });
  // Ereignis (09.10., E1): „An Manni gegeben“ stößt den Manni-Aufgaben-Lauf SOFORT an (statt am nächsten Morgen) — dieselben Sperren wie der Takt.
  if (r.ok) await import('@/lib/ereignisse/quellen').then(q => q.manniGegebenEreignis(id, person, new Date(jetzt))).catch(() => 0);
  return r;
}

/** Von Manni zurückholen (nur die Auftraggeberin): Manni-Feld weg; ein wartender Vorschlag gilt als abgelehnt. */
export async function vonManniZurueck(id: string, person: string, opt: { stand?: string } = {}): Promise<ManniErgebnis> {
  let offenerVorschlag: string | undefined;
  const r = await aufgabeManniAendern(id, t => {
    if (!t.zoe) return { status: 409, fehler: 'Die Aufgabe liegt nicht bei Manni.' };
    const a = auftraggeberinVon(t);
    if (a && a !== person) return { status: 403, fehler: 'Nur wer die Aufgabe an Manni gab, holt sie zurück.' };
    if (t.zoe.status === 'in_arbeit') return { status: 409, fehler: 'Manni arbeitet gerade daran — gleich noch einmal.' };
    offenerVorschlag = t.zoe.status === 'wartet_freigabe' ? t.zoe.stapelId : undefined;
    return { task: ohneManni({ ...t, updatedAt: new Date().toISOString() }) };
  }, { person, stand: opt.stand });
  if (r.ok && offenerVorschlag) {
    const v = await hole(offenerVorschlag);
    if (v?.status === 'offen') await entscheide(v.id, 'abgelehnt', { grund: 'zurückgeholt', von: person });
  }
  return r;
}

// ── Freigeben / Ablehnen ───────────────────────────────────────────────────

/** Gehört der Vorschlag zu dieser Aufgabe und dieser Person, und ist er noch offen? */
function vorschlagPasst(v: Vorschlag | null, person: string, aufgabeId?: string): string | null {
  if (!v || v.werkzeug !== MANNI_AUFGABE_WERKZEUG || v.bezug?.art !== 'aufgabe') return 'Vorschlag nicht gefunden.';
  if (aufgabeId && v.bezug.id !== aufgabeId) return 'Vorschlag nicht gefunden.';
  if (v.person !== person) return 'Nur wer die Aufgabe an Manni gab, gibt frei.';
  if (v.status !== 'offen') return `Schon entschieden (${v.status}).`;
  return null;
}

/**
 * Die Vorschläge in die Aufgabe übernehmen (ohne den Stapel-Eintrag zu entscheiden — das tun die Aufrufer).
 * `inhalt` ist die (evtl. geänderte) Eingabe, erneut gesäubert. Die Aufgabe muss auf GENAU diesen Vorschlag warten.
 */
/** Was eine Freigabe an der Aufgabe änderte — für „Charge rückgängig“ (nur Kurzwerte und Längen, nie Texte). */
export interface FreigabeVorher {
  vorher: { status: Task['status']; statusId?: string; completedAt?: string; dueDate?: string; notizLaenge: number };
  nachher: { status: Task['status']; statusId?: string; dueDate?: string; notizLaenge: number };
  neue: string[];
}

export async function vorschlagInAufgabe(stapelId: string, inhaltRoh: Record<string, unknown>, person: string, opt: { stand?: string; standBeimVorschlag?: ManniStand | null; trotzdem?: boolean } = {}): Promise<ManniErgebnis<{ task: Task; neue: number; inhalt: ManniVorschlagInhalt; protokoll: FreigabeVorher }>> {
  const aufgabeId = String(inhaltRoh.aufgabeId ?? '');
  const inhalt = vorschlagSauber(inhaltRoh, aufgabeId);
  if (!inhalt) return nein(400, 'Nichts ausgewählt — der Vorschlag wäre leer.');
  const heute = localDay();
  // Deadline in der Vergangenheit (#96): nie still übernehmen — abwählen oder ändern.
  if (inhalt.deadline && inhalt.deadline < heute) return nein(409, `Die vorgeschlagene Deadline ${inhalt.deadline.slice(8, 10)}.${inhalt.deadline.slice(5, 7)}. liegt in der Vergangenheit — bitte abwählen.`);
  const jetzt = new Date().toISOString();
  let neue = 0;
  let protokoll: FreigabeVorher | null = null;
  const r = await aufgabeManniAendern(aufgabeId, (t, state) => {
    if (t.zoe?.status !== 'wartet_freigabe' || t.zoe.stapelId !== stapelId) return { status: 409, fehler: 'Die Aufgabe wartet nicht (mehr) auf diesen Vorschlag.' };
    const a = auftraggeberinVon(t);
    if (a !== person) return { status: 403, fehler: 'Nur wer die Aufgabe an Manni gab, gibt frei.' };
    // Stand beim Vorschlag (#95): Status/Deadline inzwischen geändert → nicht überschreiben, sondern zeigen.
    const k = opt.trotzdem ? [] : standAbweichung(opt.standBeimVorschlag ?? null, t, inhalt, state.statusEigen ?? []);
    if (k.length) return { status: 409, fehler: `Inzwischen geändert — ${konfliktText(k)}. Feld abwählen oder „trotzdem übernehmen“.`, diff: k };
    const x = vorschlagAnwenden(t, inhalt, {
      stapelId, jetzt, tag: localDay(), eigene: state.statusEigen ?? [], geschwister: state.tasks, notizMax: AUFGABEN_GRENZEN.notiz,
      neueId: i => `${kennung('t-zoe')}${i}`,
    });
    if (!x.ok) return { status: 413, fehler: x.fehler };
    neue = x.neue.length;
    protokoll = {
      vorher: { status: t.status, ...(t.statusId ? { statusId: t.statusId } : {}), ...(t.completedAt ? { completedAt: t.completedAt } : {}), ...(t.dueDate ? { dueDate: t.dueDate } : {}), notizLaenge: (t.notiz ?? '').trimEnd().length },
      nachher: { status: x.task.status, ...(x.task.statusId ? { statusId: x.task.statusId } : {}), ...(x.task.dueDate ? { dueDate: x.task.dueDate } : {}), notizLaenge: (x.task.notiz ?? '').length },
      neue: x.neue.map(n => n.id),
    };
    return { task: x.task, neue: x.neue };
  }, { person, stand: opt.stand, jetzt });
  return r.ok ? { ok: true, wert: { task: r.wert, neue, inhalt, protokoll: protokoll! } } : r;
}

/**
 * Freigeben (an der Aufgabe und im Stapel): prüfen und beanspruchen (in der Sperre, lib/manni/stapel.ts `beanspruche`),
 * übernehmen, dann den Stapel-Eintrag entscheiden (mit Person, dauerhaft) und protokollieren. Bleibt offen, wenn
 * nichts übernommen wurde; ein zweiter Klick währenddessen bekommt 409.
 */
export async function vorschlagFreigeben(stapelId: string, person: string, opt: { stand?: string; aufgabeId?: string; eingabe?: Record<string, unknown> | null; trotzdem?: boolean; sammel?: string } = {}): Promise<ManniErgebnis<{ task: Task; text: string }>> {
  const a = await beanspruche(stapelId, person, v => {
    const falsch = vorschlagPasst(v, person, opt.aufgabeId);
    return falsch ? { status: falsch.startsWith('Schon') ? 409 : falsch.startsWith('Nur') ? 403 : 404, fehler: falsch } : null;
  });
  if (!a.ok) return nein(a.status, a.fehler);
  const v = a.v;
  // „Ändern & freigeben“ bzw. Häkchen (#94): geänderte/abgewählte Felder ja, aber immer für DIESE Aufgabe und erneut
  // gesäubert. Schlüssel mit „_“ (Stand, Charge) kommen nur aus dem gespeicherten Eintrag, nie aus der Eingabe.
  const vomBrowser = Object.fromEntries(Object.entries(opt.eingabe ?? {}).filter(([k]) => !k.startsWith('_')));
  const eingabe = { ...v.eingabe, ...vomBrowser, aufgabeId: v.bezug!.id };
  let r: Awaited<ReturnType<typeof vorschlagInAufgabe>>;
  try { r = await vorschlagInAufgabe(v.id, eingabe, person, { stand: opt.stand, standBeimVorschlag: manniStandLesen(v.eingabe._stand), trotzdem: opt.trotzdem }); }
  catch (e) { await loslassen(v.id); throw e; }
  if (!r.ok) { await loslassen(v.id); return r; }
  const text = uebernommenText(r.wert.task, r.wert.inhalt, r.wert.neue);
  const p = r.wert.protokoll;
  await entscheide(v.id, 'freigegeben', {
    ergebnis: text, von: person, ausArbeit: true,
    eingabe: {
      ...r.wert.inhalt, ...(v.eingabe._stand ? { _stand: v.eingabe._stand } : {}), ...(typeof v.eingabe._charge === 'string' ? { _charge: v.eingabe._charge } : {}),
      ...(opt.sammel ? { _sammel: opt.sammel } : {}), _vorher: p.vorher, _nachher: p.nachher, _neue: p.neue,
    } as unknown as Record<string, unknown>,
  });
  await notiere({ werkzeug: MANNI_AUFGABE_WERKZEUG, gruppe: 'aufgaben', risiko: 'freigabe', eingabe: { aufgabeId: r.wert.task.id }, ergebnis: text, ok: true, quelle: 'stapel', person, ruecknahme: null });
  return { ok: true, wert: { task: r.wert.task, text } };
}

const uebernommenText = (t: Task, v: ManniVorschlagInhalt, neue: number) =>
  `Übernommen in „${kurz(t.title)}“: ${vorschlagZeile(v)}${neue && v.unteraufgaben && neue !== v.unteraufgaben.length ? ` (${neue} angelegt)` : ''}.`;

/** Längster Ablehnungs-Grund — darüber 413 (wie /api/manni/stapel), nie gekürzt. */
export const ABLEHN_GRUND_MAX = 400;

/**
 * Ablehnen (Route): Stapel-Eintrag „abgelehnt“ mit Grund, Aufgabe → abgelehnt — oder mit `nochmal` gleich wieder
 * an Manni (offen, der alte Vorschlag bleibt verknüpft, ein Hinweis wird Kommentar).
 */
export async function vorschlagAblehnen(stapelId: string, person: string, opt: { grund?: string; nochmal?: boolean; hinweis?: string; aufgabeId?: string } = {}): Promise<ManniErgebnis> {
  const v = await hole(stapelId);
  const falsch = vorschlagPasst(v, person, opt.aufgabeId);
  if (falsch) return nein(falsch.startsWith('Schon') ? 409 : falsch.startsWith('Nur') ? 403 : 404, falsch);
  const grund = (opt.grund ?? '').replace(/\u0000/g, '').trim();
  // Nie still kürzen (29.09.): ein zu langer Grund wird abgelehnt, nicht abgeschnitten.
  if (grund.length > ABLEHN_GRUND_MAX) return nein(413, `Abgelehnt: der Grund ist länger als ${ABLEHN_GRUND_MAX} Zeichen.`);
  const raus = await entscheide(v!.id, 'abgelehnt', { ...(grund ? { grund } : {}), von: person, zurueck: !!opt.nochmal });
  if (!raus) return nein(409, 'Schon entschieden oder gerade in Arbeit.');
  const r = await nachAblehnen(v!, person);
  if (!r.ok || !opt.nochmal) return r;
  return anManniGeben(v!.bezug!.id, person, { hinweis: opt.hinweis });
}

/** Nach dem Ablehnen im Stapel (auch aus /api/manni/stapel): die Aufgabe, die auf diesen Vorschlag wartete → abgelehnt. */
export async function nachAblehnen(v: Pick<Vorschlag, 'id' | 'bezug' | 'werkzeug'>, person: string): Promise<ManniErgebnis> {
  if (v.werkzeug !== MANNI_AUFGABE_WERKZEUG || v.bezug?.art !== 'aufgabe') return nein(400, 'Kein Aufgaben-Vorschlag.');
  return aufgabeManniAendern(v.bezug.id, t => {
    if (t.zoe?.status !== 'wartet_freigabe' || t.zoe.stapelId !== v.id) return { status: 409, fehler: 'Die Aufgabe wartet nicht (mehr) auf diesen Vorschlag.' };
    return { task: { ...t, zoe: { ...t.zoe, status: 'abgelehnt', stapelId: v.id }, updatedAt: new Date().toISOString() } };
  }, { person });
}

/** Die Art „aufgabe“ im Freigabe-Stapel (lib/manni/stapel-arten.ts): Freigeben übernimmt, Ablehnen stellt die Aufgabe um. */
export const AUFGABE_STAPEL_ART: StapelArtFreigabe = {
  freigeben: async (v, person, opt) => {
    const r = await vorschlagFreigeben(v.id, person, { eingabe: opt.eingabe, ...(opt.sammel ? { sammel: opt.sammel } : {}) });
    return r.ok ? { ok: true, text: r.wert.text } : { ok: false, status: r.status, fehler: r.fehler };
  },
  nachAblehnen: (v, person) => nachAblehnen(v, person),
};

// ── Werkzeuge (Register-Einträge in register.ts/werkzeuge.ts per Spread) ──────

type Lauf = (input: Record<string, unknown>, origin: string, person?: string) => Promise<WerkzeugRueckgabe>;
const KEINE_PERSON = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';
const NUR_HAUSHALT = 'Nicht ausgeführt: Aufgaben gehören zum Haushalt des Inhabers — für dieses Konto nicht verfügbar.';
const imHaushalt = (lauf: Lauf): Lauf => async (input, origin, person) => {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  if (!(await personImHaushaltDesInhabers(person))) return NUR_HAUSHALT;
  return lauf(input, origin, person);
};

/**
 * Was liegt bei Manni — nur die eigenen Aufträge, nur Titel/Status/Deadline (keine Notizen). `space` (privat | business, optional) begrenzt auf
 * einen Bereich — der Agenten-Bereich setzt ihn fest auf den Bereich des Heads (lib/agenten/werkzeuge.ts `eingabeImBereich`, Feinschliff 09.10.).
 */
async function meineAufgaben(i: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const stand = await (await import('@/lib/manni/projekt-werkzeuge')).ohneFremdeRegisterSpaces(await ladeAufgabenSicht(person ?? null), person); // 24.12.: g-… nur mit Register-Sicht
  const bereich = i.space === 'privat' || i.space === 'business' ? i.space : null;
  const { bereichVonSpace } = await import('@/lib/aufgaben/struktur');
  const imBereich = bereich ? { ...stand, tasks: stand.tasks.filter(t => bereichVonSpace(t.spaceId) === bereich) } : stand;
  const s = manniAufgaben(imBereich, { auftraggeberin: person });
  if (!s.alle.length) return bereich ? `Bei Manni liegt keine Aufgabe dieser Person im Bereich ${bereich === 'privat' ? 'Privat' : 'Business'}.` : 'Bei Manni liegt keine Aufgabe dieser Person.';
  const zeile = (t: Task) => `- „${kurz(t.title, 100)}“ [${t.id}] · ${MANNI_STATUS_LABEL[t.zoe!.status]}${t.dueDate ? ` · fällig ${t.dueDate.slice(0, 10)}` : ''}`;
  const block = (titel: string, l: Task[]) => (l.length ? [`${titel} (${l.length}):`, ...l.slice(0, 20).map(zeile), ...(l.length > 20 ? [`… und ${l.length - 20} weitere`] : [])] : []);
  return [
    ...block('Wartet auf Freigabe', s.wartet), ...block('Bei Manni (noch nicht bearbeitet)', s.offen), ...block('Manni arbeitet', s.inArbeit),
    ...block('Abgelehnt', s.abgelehnt), ...block('Zuletzt freigegeben', s.freigegeben.slice(0, 5)),
    'Vorschläge gibt nur die Auftraggeberin frei — unter Aufgaben › Manni oder im Stapel. Manni übernimmt nichts selbst.',
  ].join('\n');
}

/** Im Gespräch: „gib das an dich“ — per Kennung oder eindeutigem Titel einer offenen Aufgabe. */
async function aufgabeAnManni(input: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const frage = String(input.aufgabe ?? '').trim();
  if (!frage) return fehlschlag('eingabe', 'Fehlgeschlagen: aufgabe fehlt (Kennung oder Titel).');
  const state = await ladeAufgabenSicht(person ?? null);
  const offen = state.tasks.filter(t => t.status !== 'done' && t.status !== 'cancelled');
  const klein = frage.toLowerCase();
  const genau = offen.filter(t => t.id === frage || t.title.toLowerCase() === klein);
  // Normalisiert (#58): „mueller“ findet „Müller“, auch in der Beschreibung.
  const treffer = genau.length ? genau : offen.filter(t => suchPasst([t.title, t.description], frage));
  if (!treffer.length) return fehlschlag('nicht_gefunden', `Nicht ausgeführt: keine offene Aufgabe „${kurz(frage, 60)}“ gefunden.`);
  if (treffer.length > 1) return fehlschlag('eingabe', `Nicht ausgeführt: mehrdeutig — ${treffer.slice(0, 5).map(t => `„${kurz(t.title, 60)}“ [${t.id}]`).join(', ')}. Bitte die Kennung nennen.`);
  const r = await anManniGeben(treffer[0].id, person!, { hinweis: typeof input.hinweis === 'string' ? input.hinweis : undefined, durchZoe: true });
  if (!r.ok) return fehlschlag(klasseAusStatus(r.status), `Nicht ausgeführt: ${r.fehler}`);
  return `„${kurz(treffer[0].title)}“ liegt jetzt bei Manni (offen). Er bereitet beim nächsten Lauf einen Vorschlag vor — übernommen wird erst nach Freigabe.`;
}

// ── Manni: Aufgaben lesen und ändern (13.12., Vision Control Paket A2; Regeln rein in lib/manni/aufgaben.ts) ──

/** Offene Aufgaben der Sicht: überfällig · heute · Woche · später · ohne Datum — nur was die Person sehen darf. */
async function aufgabenLageLesen(i: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const { aufgabenLage } = await import('@/lib/manni/aufgaben');
  const { ohneFremdeRegisterSpaces } = await import('@/lib/manni/projekt-werkzeuge');
  const stand = await ohneFremdeRegisterSpaces(await ladeAufgabenSicht(person ?? null), person);
  const bereich = i.space === 'privat' || i.space === 'business' ? i.space : null;
  // 24.12. (Aufgaben je Firma): Space/Gesellschaft je Zeile (Namen aus den Spaces der Person) und Filter `gesellschaft` — beides nur in einem Bereich.
  let spaces: { id: string; label: string }[] | undefined;
  let nurSpace: string | undefined;
  if (person && bereich) {
    const { spacesDerSicht, spaceFinden } = await import('@/lib/manni/projekt-werkzeuge');
    spaces = await spacesDerSicht(stand, person, bereich);
    if (typeof i.gesellschaft === 'string' && i.gesellschaft.trim()) {
      const f = spaceFinden(spaces, i.gesellschaft.slice(0, 120));
      if ('fehler' in f) return fehlschlag(f.art, f.fehler);
      nurSpace = f.space.id;
    }
  } else if (typeof i.gesellschaft === 'string' && i.gesellschaft.trim()) return fehlschlag('eingabe', 'gesellschaft geht nur zusammen mit dem Bereich (space privat oder business).');
  return aufgabenLage({
    tasks: stand.tasks, projekte: stand.projects, heute: localDay(), person: person!, bereich,
    nurEigene: i.nur_eigene === true, suche: typeof i.suche === 'string' ? i.suche.slice(0, 120) : undefined, spaces, nurSpace,
  });
}

/**
 * Eine Aufgabe ändern: erledigen/wieder öffnen, Status, Fälligkeit, Priorität, zuständig, Titel. Eigene direkt; die einer anderen Person nur
 * mit `fremd: true` — das Register macht den Aufruf dann freigabepflichtig (Stapel), ausgeführt wird erst nach dem Klick der Person.
 */
async function aufgabeAendern(i: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const { aufgabeFinden, aenderungRechnen, istEigene, offeneUnteraufgaben } = await import('@/lib/manni/aufgaben');
  const { haushaltsSpeicher } = await import('@/lib/aufgaben/sicht');
  const stand = await (await import('@/lib/manni/projekt-werkzeuge')).ohneFremdeRegisterSpaces(await ladeAufgabenSicht(person ?? null), person); // 24.12.: g-… nur mit Register-Sicht
  // In einer Sicht (Business/Privat) setzt der Server `space` fest (BEREICH_IN_EINGABE) — gefunden wird nur im Bereich der Sicht.
  const bereich = i.space === 'privat' || i.space === 'business' ? i.space : null;
  const { bereichVonSpace } = await import('@/lib/aufgaben/struktur');
  const imBereich = bereich ? stand.tasks.filter(t => bereichVonSpace(t.spaceId ?? (t.space === 'privat' ? 'privat' : undefined)) === bereich) : stand.tasks;
  const f = aufgabeFinden(imBereich, String(i.aufgabe ?? '').slice(0, 300));
  if ('fehler' in f) return fehlschlag(f.art, `Nicht ausgeführt: ${f.fehler}`);
  if (!istEigene(f.task, person!) && i.fremd !== true) {
    return fehlschlag('rechte', `Nicht ausgeführt: „${kurz(f.task.title)}“ gehört ${f.task.assignee} — Aufgaben einer anderen Person nur mit fremd: true (dann als Freigabe im Stapel).`);
  }
  const erlaubt = [...(await haushaltsSpeicher().catch(() => [] as string[])), 'both'];
  // Neu zuständig eine ANDERE Person ist ebenfalls Wirkung auf andere → nur mit fremd (Freigabe).
  if (typeof i.zustaendig === 'string' && i.zustaendig !== person && i.zustaendig !== 'both' && i.fremd !== true) {
    return fehlschlag('rechte', 'Nicht ausgeführt: eine Aufgabe einer anderen Person zuweisen nur mit fremd: true (dann als Freigabe im Stapel).');
  }
  let saetze: string[] = [];
  // 19.12. (Abdeckung P4): Beschreibung und eigene Felder des Projekts — nur als Karte (`risikoFuer`), geschrieben über denselben Schreibweg.
  const hatGrund = ['erledigt', 'status', 'faellig', 'prioritaet', 'zustaendig', 'titel'].some(k => i[k] !== undefined && i[k] !== null);
  const beschreibung = typeof i.beschreibung === 'string' ? i.beschreibung.replace(/\u0000/g, '').trim() : undefined;
  if (beschreibung !== undefined && beschreibung.length > BESCHREIBUNG_MAX) return fehlschlag('grenze', `Nicht ausgeführt: die Beschreibung ist länger als ${BESCHREIBUNG_MAX} Zeichen — nichts gekürzt, nichts gespeichert.`);
  const felderEin = i.felder && typeof i.felder === 'object' && !Array.isArray(i.felder) ? Object.entries(i.felder as Record<string, unknown>) : [];
  if (felderEin.length > FELDER_MAX) return fehlschlag('grenze', `Nicht ausgeführt: höchstens ${FELDER_MAX} Felder je Aufruf.`);
  const { feldWerteTypisieren } = await import('@/lib/aufgaben/saeubern');
  // 22.12. (Abdeckung): Wiederholung, „wartet auf“, CRM-Bezug — dieselben Säuberer wie die Oberfläche, Bezug nur auf lebende, nicht eingeschränkte Einträge.
  const { extrasLesen, extrasAnwenden } = await import('@/lib/manni/aufgaben-extras');
  const ex = extrasLesen(i, f.task.id);
  if (!ex.ok) return fehlschlag('eingabe', `Nicht ausgeführt: ${ex.fehler}`);
  if (ex.extras.bezug) { const nein = await bezugPruefen(ex.extras.bezug, f.task, person); if (nein) return fehlschlag('eingabe', `Nicht ausgeführt: ${nein}`); }
  // 23.12. (Härtung 3): „wartet auf“ nur auf Aufgaben, die die Person sieht UND die im selben Bereich liegen wie diese Aufgabe (Privat nie an Business).
  const { spaceVonAufgabe } = await import('@/lib/make-one/space-regeln');
  const eigenerBereich = spaceVonAufgabe(f.task);
  const sichtbar = new Set(stand.tasks.filter(t => spaceVonAufgabe(t) === eigenerBereich).map(t => t.id));
  const heute = localDay();
  const r = await aufgabeManniAendern(f.task.id, (t, state) => {
    if (!hatGrund) {
      let neu: Task = t;
      const s2: string[] = [];
      if (beschreibung !== undefined && beschreibung !== (t.description ?? '').trim()) { neu = { ...neu, description: beschreibung || undefined }; s2.push(beschreibung ? 'Beschreibung neu' : 'Beschreibung entfernt'); }
      const x = felderAnwenden(neu, state, felderEin, feldWerteTypisieren);
      if ('fehler' in x) return { fehler: x.fehler, status: 400 };
      const e = extrasAnwenden(x.task, ex.extras, sichtbar, heute);
      if ('fehler' in e) return { fehler: e.fehler, status: 400 };
      if (!s2.length && !x.saetze.length && !e.saetze.length) return { fehler: 'nichts zu ändern — die Aufgabe steht schon so.', status: 400 };
      saetze = [...s2, ...x.saetze, ...e.saetze];
      return { task: { ...e.task, updatedAt: new Date().toISOString() } };
    }
    const a = aenderungRechnen(t, {
      ...(typeof i.erledigt === 'boolean' ? { erledigt: i.erledigt } : {}),
      ...(typeof i.status === 'string' ? { status: i.status } : {}),
      // `null` heißt beim Modell „nicht angegeben“ (lib/werkzeuge/schema.ts) — entfernt wird NUR mit leerem Text.
      ...(typeof i.faellig === 'string' ? { faellig: i.faellig } : {}),
      ...(typeof i.prioritaet === 'string' ? { prioritaet: i.prioritaet } : {}),
      ...(typeof i.zustaendig === 'string' ? { zustaendig: i.zustaendig } : {}),
      ...(typeof i.titel === 'string' ? { titel: i.titel } : {}),
    }, { jetzt: new Date().toISOString(), erlaubtePersonen: erlaubt });
    if ('fehler' in a) return { fehler: a.fehler, status: 400 };
    let neu = a.task;
    const s2: string[] = [];
    if (beschreibung !== undefined && beschreibung !== (t.description ?? '').trim()) { neu = { ...neu, description: beschreibung || undefined }; s2.push(beschreibung ? 'Beschreibung neu' : 'Beschreibung entfernt'); }
    const x = felderAnwenden(neu, state, felderEin, feldWerteTypisieren);
    if ('fehler' in x) return { fehler: x.fehler, status: 400 };
    const e = extrasAnwenden(x.task, ex.extras, sichtbar, heute);
    if ('fehler' in e) return { fehler: e.fehler, status: 400 };
    saetze = [...a.saetze, ...s2, ...x.saetze, ...e.saetze];
    return { task: e.task };
  }, { person: person!, zoe: true });
  if (!r.ok) return fehlschlag(klasseAusStatus(r.status), `Nicht gespeichert: ${r.fehler}`);
  const unter = i.erledigt === true || i.status === 'erledigt' ? offeneUnteraufgaben(stand.tasks, f.task.id) : 0;
  return `„${kurz(r.wert.title)}“ geändert: ${saetze.join(' · ')}.${unter ? ` Achtung: ${unter} Unteraufgabe(n) sind noch offen — nicht mitgeschlossen.` : ''}`;
}

/**
 * Bezug zur Markttraktion prüfen (22.12.): nur an einer Business-Aufgabe, nur auf lebende Einträge; eine Person mit Art.-18-Einschränkung nie
 * (`kontakteFuerVerarbeitung` lässt sie weg). Antwort ohne Namen.
 * 23.12. (Härtung 3): mit `person` über die CRM-Sicht DIESER Person (`crmSicht`: nur Haushalt des Inhabers, ohne Papierkorb, Art. 18 ausgeblendet); ohne
 * Person (Altaufrufer) über dieselben Rohdaten-Regeln. Zusätzlich: ein Mandat/Deal einer Privat-Einheit nie, ein Mandat/Deal an einem eingeschränkten
 * Kontakt nie, eine Firma, deren Personen ALLE eingeschränkt sind, auch nicht — der Bezug würde sie sonst über die Aufgabe wieder sichtbar machen.
 */
export async function bezugPruefen(b: AufgabeBezug, t: Pick<Task, 'spaceId' | 'space'>, person?: string): Promise<string | null> {
  const { bereichVonSpace } = await import('@/lib/aufgaben/struktur');
  if (bereichVonSpace(t.spaceId ?? (t.space === 'privat' ? 'privat' : undefined)) === 'privat') return 'eine Privat-Aufgabe bekommt keinen Bezug zur Markttraktion.';
  let crm: import('@/lib/crm/typen').CrmBestand;
  let sichtbar: (id: string) => boolean;
  let eingeschraenkt: ReadonlySet<string>;
  if (person) {
    const { crmSicht } = await import('@/lib/manni/crm-sicht');
    const s = await crmSicht(person);
    if (!s) return 'die Markttraktion gibt es nur für Personen im Haushalt des Inhabers — kein Bezug gesetzt.';
    crm = s.crm; eingeschraenkt = s.eingeschraenkt;
    const ids = new Set(s.kontakte.map(k => k.id));
    sichtbar = id => ids.has(id);
  } else {
    const [{ kontakteFuerVerarbeitung }, { ladeCrm }, { karteiFuerPruefung }] = await Promise.all([import('@/lib/crm/verarbeitung'), import('@/lib/crm/speicher'), import('@/lib/manni/crm-sicht')]);
    const [frei, c, roh] = await Promise.all([kontakteFuerVerarbeitung(), ladeCrm(), karteiFuerPruefung()]);
    crm = c; eingeschraenkt = new Set(roh.filter(k => k.eingeschraenkt).map(k => k.id));
    const ids = new Set(frei.map(k => k.id));
    sichtbar = id => ids.has(id);
  }
  if (b.kontaktId && !sichtbar(b.kontaktId)) return 'den Kontakt gibt es nicht oder er ist eingeschränkt (Art. 18) — kein Bezug gesetzt.';
  const { bereichVonGesellschaft } = await import('@/lib/einheiten');
  const anGesperrtem = (ids: readonly string[] | undefined) => (ids ?? []).some(id => eingeschraenkt.has(id));
  if (b.firmaId) {
    const f = crm.firmen.find(x => x.id === b.firmaId);
    if (!f) return 'die Firma gibt es nicht (Kennung aus crm_suche).';
  }
  if (b.mandatId) {
    const m = crm.mandate.find(x => x.id === b.mandatId);
    if (!m) return 'das Mandat gibt es nicht (Kennung aus mandate_lage).';
    if (bereichVonGesellschaft(m.gesellschaft) === 'privat') return 'das Mandat gehört zu einer Privat-Einheit — kein Bezug zur Markttraktion.';
    if (anGesperrtem(m.kontaktIds)) return 'das Mandat hängt an einem eingeschränkten Kontakt (Art. 18) — kein Bezug gesetzt.';
  }
  if (b.dealId) {
    const d = crm.chancen.find(x => x.id === b.dealId);
    if (!d) return 'den Deal gibt es nicht (Kennung aus pipeline).';
    const g = (d as { gesellschaft?: string }).gesellschaft;
    if (g && bereichVonGesellschaft(g) === 'privat') return 'der Deal gehört zu einer Privat-Einheit — kein Bezug zur Markttraktion.';
    if (anGesperrtem(d.kontaktIds)) return 'der Deal hängt an einem eingeschränkten Kontakt (Art. 18) — kein Bezug gesetzt.';
  }
  return null;
}

export const BESCHREIBUNG_MAX = 4000;
export const FELDER_MAX = 20;
type Typisieren = (werte: Record<string, string | number> | undefined, defs: readonly EigenesFeld[] | undefined) => Record<string, string | number> | undefined;

/**
 * Eigene Felder des Projekts an EINER Aufgabe setzen (rein, 19.12.): Feld über Kennung oder eindeutigen Namen; der Wert wird mit dem Säuberer der
 * Aufgaben typisiert (Betrag „1.500“ = Euro → Cent, Datum JJJJ-MM-TT, Auswahl nur vorhandene Werte). Passt er nicht → Fehlersatz, nie der alte Wert
 * stillschweigend. Leerer Text leert das Feld. Die Antwort nennt nur Feldnamen, nie Werte.
 */
export function felderAnwenden(t: Task, state: Pick<TasksState, 'projects'>, ein: readonly [string, unknown][], typisieren: Typisieren): { task: Task; saetze: string[] } | { fehler: string } {
  if (!ein.length) return { task: t, saetze: [] };
  const defs = state.projects.find(p => p.id === t.projectId)?.felder ?? [];
  if (!defs.length) return { fehler: 'Das Projekt dieser Aufgabe hat keine eigenen Felder — sie legt man auf der Projektseite an.' };
  const werte: Record<string, string | number> = { ...(t.felder ?? {}) };
  const saetze: string[] = [];
  for (const [name, w] of ein) {
    const n = name.trim().toLowerCase();
    const nachName = defs.filter(d => d.name.trim().toLowerCase() === n);
    const d = defs.find(x => x.id === name) ?? (nachName.length === 1 ? nachName[0] : undefined);
    if (!d) return { fehler: `Das Feld „${kurz(name, 40)}“ gibt es an diesem Projekt nicht (oder der Name ist nicht eindeutig). Vorhanden: ${defs.slice(0, 20).map(x => `${x.name} (${x.typ})`).join(', ')}.` };
    if (w === '' || w === null) { if (d.id in werte) { delete werte[d.id]; saetze.push(`Feld „${kurz(d.name, 40)}“ geleert`); } continue; }
    if (typeof w !== 'string' && typeof w !== 'number') return { fehler: `Feld „${kurz(d.name, 40)}“: Text oder Zahl erwartet.` };
    if (typeof w === 'string' && w.length > 500) return { fehler: `Feld „${kurz(d.name, 40)}“: höchstens 500 Zeichen.` };
    const gut = typisieren({ [d.id]: w }, defs)?.[d.id];
    if (gut === undefined) return { fehler: `Feld „${kurz(d.name, 40)}“ (${d.typ}${d.optionen?.length ? `: ${d.optionen.slice(0, 12).join(' | ')}` : ''}): dieser Wert passt nicht — nichts gespeichert.` };
    if (werte[d.id] !== gut) { werte[d.id] = gut; saetze.push(`Feld „${kurz(d.name, 40)}“ gesetzt`); }
  }
  const neu: Task = { ...t, felder: Object.keys(werte).length ? werte : undefined };
  return { task: neu, saetze };
}

/** Braucht diese Änderung eine Karte? Fremde Aufgabe/Zuweisung wie bisher — und seit 19.12. Beschreibung und eigene Felder (Abdeckung P4: jede neue Wirkung als Karte). */
export const aenderungBrauchtKarte = (i: Record<string, unknown>): boolean =>
  i.fremd === true || typeof i.beschreibung === 'string' || (!!i.felder && typeof i.felder === 'object' && Object.keys(i.felder as object).length > 0);

export const AUFGABEN_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  meine_aufgaben: { gruppe: 'aufgaben', lauf: imHaushalt(meineAufgaben) },
  aufgabe_an_zoe: { gruppe: 'aufgaben', lauf: imHaushalt(aufgabeAnManni) },
  aufgaben_lage: { gruppe: 'aufgaben', lauf: imHaushalt(aufgabenLageLesen) },
  aufgabe_aendern: { gruppe: 'aufgaben', lauf: imHaushalt(aufgabeAendern) },
};

const schlicht = (titel: string, nachher: (i: Record<string, unknown>) => string) => async (i: Record<string, unknown>): Promise<Vorschau> => ({ titel, nachher: nachher(i) });

export const AUFGABEN_REGISTER: Record<string, { gruppe: string; risiko: Risiko; risikoFuer?: (i: Record<string, unknown>, person?: string) => Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  meine_aufgaben: { gruppe: 'aufgaben', risiko: 'frei', vorschau: schlicht('Eigene Manni-Aufgaben lesen', () => 'Titel und Status') },
  aufgabe_an_zoe: { gruppe: 'aufgaben', risiko: 'frei', vorschau: schlicht('Aufgabe an Manni geben', i => `„${String(i.aufgabe ?? '').slice(0, 120)}“`) },
  aufgaben_lage: { gruppe: 'aufgaben', risiko: 'frei', vorschau: schlicht('Aufgaben-Lage lesen', i => (typeof i.suche === 'string' && i.suche ? `zu „${i.suche.slice(0, 60)}“` : 'offene Aufgaben')) },
  // Eigene direkt; mit `fremd: true` (Aufgabe einer anderen Person bzw. Zuweisung an sie) nur nach Freigabe — `risikoFuer` verschärft nur.
  aufgabe_aendern: { gruppe: 'aufgaben', risiko: 'frei', risikoFuer: i => (aenderungBrauchtKarte(i) ? 'freigabe' : 'frei'), vorschau: async i => ({ titel: 'Aufgabe ändern', nachher: aenderungVorschau(i) }) },
};

/** Vorschau im Stapel: welche Aufgabe, welche Felder — in Worten. */
function aenderungVorschau(i: Record<string, unknown>): string {
  const teile: string[] = [];
  if (i.erledigt === true) teile.push('erledigen'); else if (i.erledigt === false) teile.push('wieder öffnen');
  if (typeof i.status === 'string') teile.push(`Status ${i.status}`);
  if (i.faellig === '') teile.push('Fälligkeit entfernen'); else if (typeof i.faellig === 'string') teile.push(`fällig ${i.faellig}`);
  if (typeof i.prioritaet === 'string') teile.push(`Priorität ${i.prioritaet}`);
  if (typeof i.zustaendig === 'string') teile.push(`zuständig ${i.zustaendig === 'both' ? 'beide' : i.zustaendig}`);
  if (typeof i.titel === 'string') teile.push(`Titel „${i.titel.slice(0, 80)}“`);
  if (typeof i.beschreibung === 'string') teile.push(i.beschreibung.trim() ? `Beschreibung neu (${i.beschreibung.trim().length} Zeichen)` : 'Beschreibung entfernen');
  if (i.felder && typeof i.felder === 'object' && !Array.isArray(i.felder)) for (const [n, w] of Object.entries(i.felder as Record<string, unknown>).slice(0, FELDER_MAX)) teile.push(w === '' || w === null ? `Feld „${n.slice(0, 40)}“ leeren` : `Feld „${n.slice(0, 40)}“ → ${String(w).slice(0, 60)}`);
  teile.push(...extrasVorschau(i));
  return `„${String(i.aufgabe ?? '').slice(0, 100)}“: ${teile.join(' · ') || '—'}`;
}

/** Werkzeug-Beschreibungen fürs Gespräch (app/api/kimmi) — nur für Personen im Haushalt des Inhabers anbieten. */
export const AUFGABEN_WERKZEUG_DEFS = [
  {
    name: 'aufgaben_lage',
    description: 'Liest die offenen Aufgaben, die die Person sehen darf: überfällig, heute, diese Woche, später, ohne Datum — mit Kennung, Status, Priorität, Zuständig und Projekt. Nutze das bei „was steht an?“, „was ist überfällig?“, „welche Aufgaben hat Projekt X?“.',
    input_schema: {
      type: 'object',
      properties: {
        space: { type: 'string', enum: ['privat', 'business'], description: 'Nur Aufgaben dieses Bereichs (optional; in einer Sicht setzt der Server ihn)' },
        nur_eigene: { type: 'boolean', description: 'Nur Aufgaben, für die die Person zuständig ist (optional)' },
        suche: { type: 'string', maxLength: 120, description: 'Wort aus Titel, Beschreibung oder Projektname (optional)' },
        gesellschaft: { type: 'string', maxLength: 120, description: 'Nur Aufgaben dieses Space bzw. dieser Gesellschaft: Kennung (g-…, m-…) oder Name aus projekt_struktur (optional)' },
      },
      required: [],
    },
  },
  {
    name: 'aufgabe_aendern',
    description: 'Ändert EINE bestehende Aufgabe: erledigen oder wieder öffnen, Status, Fälligkeit verschieben oder entfernen, Priorität, zuständig, Titel, Wiederholung (wiederholung; false beendet die Serie), „wartet auf“ (wartet_auf) und Bezug zur Markttraktion (bezug) — und als Karte zum Ja: die Beschreibung (beschreibung; ersetzt sie ganz, leerer Text entfernt sie) und die eigenen Felder des Projekts (felder: Name oder Kennung → Wert; welche es gibt, nennt die Antwort, wenn eins nicht passt). Nur die genannten Felder. Archivieren oder in den Papierkorb: aufgabe_ablegen. Eigene Aufgaben direkt; Aufgaben einer anderen Person (oder sie jemand anderem zuweisen) nur mit fremd: true — dann geht es als Freigabe in den Stapel. Kennung vorher mit aufgaben_lage holen, wenn der Titel nicht eindeutig ist.',
    input_schema: {
      type: 'object',
      properties: {
        aufgabe: { type: 'string', maxLength: 300, description: 'Kennung (in eckigen Klammern aus aufgaben_lage) oder genauer Titel' },
        erledigt: { type: 'boolean', description: 'true = erledigt, false = wieder öffnen' },
        status: { type: 'string', enum: ['offen', 'in-arbeit', 'wartend', 'erledigt'], description: 'Neuer Status' },
        faellig: { type: 'string', maxLength: 10, description: 'Neue Fälligkeit JJJJ-MM-TT; leerer Text "" entfernt sie' },
        prioritaet: { type: 'string', enum: ['niedrig', 'mittel', 'hoch', 'kritisch'] },
        zustaendig: { type: 'string', maxLength: 60, description: 'Speichername einer Person des Haushalts oder „both“' },
        titel: { type: 'string', maxLength: 300 },
        beschreibung: { type: 'string', maxLength: BESCHREIBUNG_MAX, description: 'Neue Beschreibung (ersetzt die bisherige; "" entfernt sie) — geht als Karte in den Stapel' },
        felder: { type: 'object', additionalProperties: true, description: 'Eigene Felder des Projekts: Feldname oder Kennung → Wert (Text, Zahl, Datum JJJJ-MM-TT, Betrag in Euro als Text; "" leert) — geht als Karte in den Stapel' },
        ...EXTRAS_SCHEMA,
        fremd: { type: 'boolean', description: 'true, wenn die Aufgabe einer anderen Person gehört oder ihr zugewiesen wird — dann nur als Freigabe' },
        space: { type: 'string', enum: ['privat', 'business'], description: 'Nur in diesem Bereich suchen (optional; in einer Sicht setzt der Server ihn)' },
      },
      required: ['aufgabe'],
    },
  },
  {
    name: 'meine_aufgaben',
    description: 'Zeigt, welche Aufgaben die Person an dich (Manni) gegeben hat und wo sie stehen: bei dir, in Arbeit, wartet auf Freigabe, abgelehnt, freigegeben. Nutze das bei „was liegt bei dir?“ oder „was wartet auf meine Freigabe?“.',
    // `space` (Prüf-Funde 11.10.): optional — im Agenten-Bereich setzt der Server den Bereich des Heads, im Manni-Gespräch mit Sicht den Bereich der
    // Sicht (lib/manni/ausfuehren.ts `eingabeInSicht`). Ohne diese Angabe im Schema scheiterte jeder Aufruf aus dem Agenten-Bereich an der Hülle.
    input_schema: { type: 'object', properties: { space: { type: 'string', enum: ['privat', 'business'], description: 'Nur Aufgaben dieses Bereichs (optional)' } }, required: [] },
  },
  {
    name: 'aufgabe_an_zoe',
    description: 'Gibt eine bestehende, offene Aufgabe an dich (Manni): du bereitest beim nächsten Lauf einen Vorschlag vor (Entwurf/Recherche-Notiz, Unteraufgaben, Status/Deadline), der in den Stapel geht. Übernommen wird erst nach Freigabe der Person. Nur auf ausdrücklichen Wunsch („gib das an dich“, „bereite X vor“).',
    input_schema: {
      type: 'object',
      properties: {
        aufgabe: { type: 'string', description: 'Kennung oder genauer Titel der Aufgabe' },
        hinweis: { type: 'string', description: 'Worauf du achten sollst (optional, ein Satz)' },
      },
      required: ['aufgabe'],
    },
  },
] as const;
