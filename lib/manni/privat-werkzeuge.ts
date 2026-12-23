// ─── Vision Control · Modus Privat: lesen und tun (18.12., Paket A7 „Privat komplett“; VISION_CONTROL_BAU.md › 2) ───────────────────────────
// Was Manni im Modus Privat noch fehlte (VISION_CONTROL_BESTAND.md › 15): Routinen-Stand lesen, Einkauf/Essensplan lesen, Familie lesen — und die
// Handgriffe Training eintragen, Mahlzeit planen, Familien-Eintrag. Alles NUR im Bereich Privat: die Gruppen `gesundheit` und `familie` stehen in
// `PRIVAT_GRUPPEN` (lib/manni/bereich.ts) → das Register leitet den Bereich Privat ab, kimmi bietet die Werkzeuge in der Sicht Business nie an
// (`vertragPasstZurSicht`), die Werkzeug-Wahl zählt die Bereiche nur im Modus Privat (lib/manni/modus.ts) — und jedes Werkzeug lehnt die Sicht
// Business hier noch einmal selbst ab (Wächter tests/manni-privat-a7.test.ts).
//
//   routinen_lage       LESEN. Die heutigen Privat-Routinen der Person (eigene + gemeinsame) mit Kennung, Stand ist/ziel, erledigt/offen. Art. 9:
//                       Gruppe „gesundheit“ → nur mit Einwilligung (a)+(b); zusätzlich hier `gesundheitAnKi`.
//   einkauf_lage        LESEN. Einkaufsliste (offen), Essensplan der Woche und „Unsere Gerichte“ mit Kennung (Bühne `rezept`). Nie Profile (Bedarf,
//                       Unverträgliches — Art. 9 je Person).
//   familie_lage        LESEN. Familie & Partnerschaft in der Sicht der Person (`familieFuerPerson`: „nur ich“ der anderen nie): offene
//                       Vereinbarungen, geplante Dates, wichtige Tage der nächsten 30 Tage, nächstes Paar-Gespräch, Pflege-Rhythmus. Ohne Notizen,
//                       ohne Kontakte privat, ohne Reflexionen. Personen nur als „du“ · „gemeinsam“ · „die andere Person“ — nie ein Name.
//   training_eintragen  INTERN. Eine Trainingseinheit von Hand — über PUT /api/sport (Einwilligung (a), Säuberung, Grenzen der Route).
//   essen_planen        INTERN. Eine Mahlzeit in den Essensplan der Woche — über PATCH /api/state/ernaehrung (Feld `plan`).
//   familie_eintrag     INTERN. Vereinbarung anlegen oder erledigen, Date-Idee anlegen — über PATCH /api/familie (fremde „nur ich“ → abgelehnt).
// 19.12. (Paket P6, MANNI_ABDECKUNG.md): die Lese-Werkzeuge liefern zusätzlich die Kennungen für die neuen Privat-Aktionen des Katalogs
// (lib/manni/aktionen/privat.ts, nur als Karte): `routinen_lage` teil „erholung“ (eigene Programme/Ziele), `einkauf_lage` mit Posten-Kennung,
// `familie_lage` teil „listen“ (Date-Ideen, Themen, Wünsche), „menschen“ (Kontakte privat) und „zukunft“ (Zielkarten). Keine neuen Werkzeuge.
// 23.12.: `familie_lage` teil „wochencheck“ (Wochen-Check zu zweit, Regeln unten bei `wochencheckTeil`) und „rhythmus“ (Unser Rhythmus); eintragen nur als
// Karte (`familie_wochencheck_eintragen`, `familie_monatscheck_eintragen`, Ja nur aus der Sitzung). Gespräche zu zweit, Reden-Abschriften und die Familienrunde
// gehen bewusst NICHT an Manni.
// Geschrieben wird NUR über die offiziellen Routen (`innen()`, im Namen der Person). Antworten an das Modell: eigene Angaben des Haushalts, Kennungen,
// Zahlen — kein Text Dritter (keine Mails, keine Notizen, keine Kontakt-Notizen). Keine Namen, Beträge oder Gesundheitsangaben im Code.

import type { Risiko, Vorschau } from './register';
import type { WerkzeugKontext } from './werkzeuge';
import { erfolg, fehlschlag, type WerkzeugErgebnis, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { andererModusSatz } from './modus';

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;

export const PRIVAT_A7_WERKZEUGE_NAMEN = ['routinen_lage', 'einkauf_lage', 'familie_lage', 'training_eintragen', 'essen_planen', 'familie_eintrag'] as const;

const KEINE_PERSON = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';
const OHNE_EINWILLIGUNG = 'Nicht ausgeführt: Routinen und Training gehen nur mit der Einwilligung „An die KI geben“ an Manni (Einstellungen › Datenschutz › Gesundheit). Sag das ruhig und ohne Druck.';
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const KENNUNG = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
export const PRIVAT_GRENZEN = { text: 300, notiz: 600, sport: 60, plan: 200 } as const;

const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** Vorab: Person Pflicht, nie in der Sicht Business (die Werkzeuge gehören in den Modus Privat). */
function vorab(person: string | undefined, kontext?: WerkzeugKontext): WerkzeugErgebnis | null {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  if (kontext?.sicht === 'business') return fehlschlag('sperre', andererModusSatz('business'));
  return null;
}

// ── Routinen von heute (auch für die Ablauf-Art „Tages-Check-in“) ─────────────────────────────────────────────────────────────

export interface RoutineHeute { id: string; label: string; wann: 'morgen' | 'tag' | 'abend'; ist: number; ziel: number; erledigt: boolean }

/**
 * Die Privat-Routinen, die für `person` HEUTE zählen: aktiv, eigene + gemeinsame (`routinenSichtbarFuer`), Bereich Privat, heute fällig ODER heute
 * schon erledigt. Mit Stand aus dem eigenen Log und den eigenen Zählern. Reihenfolge: morgens · tagsüber · abends, dann Rang.
 */
export async function privatRoutinenHeute(person: string, heute: string): Promise<RoutineHeute[]> {
  const [{ loadJson }, { speicherFuer }, { routinenSichtbarFuer }, { spaceVonRoutine, erledigtTage }, { faelligkeit, tagesZielVon }, { zaehlerVon }] = await Promise.all([
    import('@/lib/store/local-db'), import('./raum'), import('@/lib/planung/bereich-sicht-server'), import('@/lib/planung/routinen'),
    import('@/lib/planung/rhythmus'), import('@/lib/planung/routinen-haken-server'),
  ]);
  type R = import('@/lib/planung/typen').Routine;
  const f = await loadJson<{ routinen?: R[] }>('routinen');
  const alle = (await routinenSichtbarFuer((f?.routinen ?? []).filter(r => r && r.aktiv), person)).filter(r => spaceVonRoutine(r) === 'privat');
  if (!alle.length) return [];
  const log = (await loadJson<Record<string, string[]>>(speicherFuer('health-log', person))) ?? {};
  const zaehler = await zaehlerVon(person);
  const RANG = { morgen: 0, tag: 1, abend: 2 } as const;
  const aus: (RoutineHeute & { rang: number })[] = [];
  for (const r of alle) {
    const tage = erledigtTage(log, r.id);
    const heuteDa = (log[heute] ?? []).includes(r.id);
    const ziel = tagesZielVon(r);
    const ist = ziel > 1 ? Math.min(ziel, zaehler[heute]?.[r.id] ?? (heuteDa ? ziel : 0)) : (heuteDa ? 1 : 0);
    if (!heuteDa && ist === 0 && !faelligkeit(r, tage, heute).faellig) continue;
    aus.push({ id: r.id, label: r.label, wann: r.wann ?? 'tag', ist, ziel, erledigt: heuteDa || ist >= ziel, rang: (RANG[r.wann] ?? 1) * 1000 + (r.rang ?? 999) });
  }
  return aus.sort((a, b) => a.rang - b.rang).map(({ rang: _r, ...x }) => x);
}

const WANN: Readonly<Record<string, string>> = { morgen: 'morgens', tag: 'tagsüber', abend: 'abends' };

/** Eigene Erholung (19.12., P6): Programme mit Kennung, Ziele, Fokus-Satz — NUR der eigene Bestand, nie Behandlungen, Unterlagen oder Notizen. */
async function erholungLage(person: string): Promise<WerkzeugRueckgabe> {
  const [{ erholungLaden }, { localDay }] = await Promise.all([import('@/lib/gesundheit/erholung-server'), import('@/lib/zeit')]);
  const { erholung } = await erholungLaden(person);
  const heute = localDay();
  if (!erholung || (!erholung.programme.length && !erholung.ziele.length && !erholung.einheiten.length)) return erfolg('Erholung (eigene): noch nichts angelegt. Vorbereiten (als Karte) mit aktion_vorbereiten: erholung_programm · erholung_einheit · erholung_ziel · erholung_fokus. Die Ansicht heißt „erholung“.');
  const heuteDa = new Set(erholung.einheiten.filter(e => e.tag === heute).map(e => e.programmId).filter(Boolean));
  const zeilen = [
    `Erholung (eigene Angaben der Person): ${erholung.programme.length} Programme, ${erholung.ziele.length} Ziele, ${erholung.einheiten.filter(e => e.tag === heute).length} Einheiten heute. Eintragen nur als Karte (aktion_vorbereiten: erholung_einheit mit programm = Kennung). Kein Therapie- oder Trainingsrat.`,
    ...erholung.programme.map(p => `- Programm ${p.name} (${p.id}) · ${p.proWoche}× je Woche · ${p.status}${heuteDa.has(p.id) ? ' · heute erledigt' : ''}`),
    ...erholung.ziele.map(z => `- Ziel ${z.titel} · je ${z.zeitraum === 'monat' ? 'Monat' : 'Woche'}${z.einheiten ? ` · ${z.einheiten} Einheiten` : ''}${z.minuten ? ` · ${z.minuten} Min.` : ''}`),
    erholung.fokus ? `Fokus-Satz: ${erholung.fokus}` : '',
  ];
  return erfolg(zeilen.filter(Boolean).join('\n'));
}

async function routinenLage(i: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = vorab(person, kontext); if (nein) return nein;
  if (i.teil !== undefined && i.teil !== 'routinen' && i.teil !== 'erholung') return fehlschlag('eingabe', 'Nicht ausgeführt: teil ist „routinen“ oder „erholung“.');
  const { gesundheitAnKi } = await import('@/lib/datenschutz/gesundheit-einwilligung');
  if (!(await gesundheitAnKi(person!))) return fehlschlag('sperre', OHNE_EINWILLIGUNG);
  if (i.teil === 'erholung') return erholungLage(person!);
  const { localDay } = await import('@/lib/zeit');
  const heute = localDay();
  const l = await privatRoutinenHeute(person!, heute);
  if (!l.length) return erfolg('Routinen heute (Privat): keine fällig. Abhaken mit hake_routine; die Ansicht heißt „routinen“.');
  const offen = l.filter(r => !r.erledigt).length;
  return erfolg([
    `Routinen heute (Privat, eigene und gemeinsame): ${l.length - offen} von ${l.length} erledigt, ${offen} offen. Abhaken mit hake_routine (Name oder Kennung); die Ansicht heißt „routinen“.`,
    ...l.map(r => `- ${r.label} (${r.id}) · ${WANN[r.wann] ?? r.wann} · ${r.ziel > 1 ? `${r.ist}/${r.ziel}` : r.erledigt ? 'erledigt' : 'offen'}${r.ziel > 1 ? (r.erledigt ? ' · geschafft' : ' · offen') : ''}`),
  ].join('\n'));
}

// ── Einkauf & Essensplan ────────────────────────────────────────────────────────────────────────────────────────────────

async function imHaushalt(person: string): Promise<boolean> {
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  return personImHaushaltDesInhabers(person);
}

const TAG_NAME: Readonly<Record<string, string>> = { mo: 'Mo', di: 'Di', mi: 'Mi', do: 'Do', fr: 'Fr', sa: 'Sa', so: 'So' };
/** Gerichte, die die Antwort einzeln nennt — der Rest steht als Zahl daneben (nie still weggelassen). */
const GERICHTE_ZEIGEN = 40;

async function einkaufLage(_i: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = vorab(person, kontext); if (nein) return nein;
  if (!(await imHaushalt(person!))) return fehlschlag('rechte', 'Nicht ausgeführt: Einkauf und Essensplan gehören zum Haushalt des Inhabers.');
  const [{ loadJson }, { sauberDatei, TAGE, MAHLZEITEN }] = await Promise.all([import('@/lib/store/local-db'), import('@/lib/ernaehrung/modell')]);
  const f = sauberDatei(await loadJson('ernaehrung'));
  const offen = f.einkauf.filter(p => !p.erledigt);
  const zeilen: string[] = [`Einkaufsliste: ${offen.length} offen, ${f.einkauf.length - offen.length} abgehakt. Draufsetzen mit einkauf_setzen, abhaken als Karte (aktion_vorbereiten einkauf_abhaken, Kennung in [ ]); die Ansicht heißt „ernaehrung“.`];
  for (const p of offen) zeilen.push(`- ${p.menge ? `${p.menge} ` : ''}${p.text}${p.kategorie ? ` (${p.kategorie})` : ''} [${p.id}]`);
  const name = new Map(f.gerichte.map(g => [g.id, g.name]));
  const plan = TAGE.map(t => {
    const teile = MAHLZEITEN.map(m => { const w = f.plan[t]?.[m.k]; const gid = f.planGerichte[t]?.[m.k]; return w ? `${m.label}: ${w}${gid && name.has(gid) ? ` [rezept ${gid}]` : ''}` : ''; }).filter(Boolean);
    return teile.length ? `${TAG_NAME[t]} ${teile.join(' · ')}` : '';
  }).filter(Boolean);
  zeilen.push(plan.length ? `Essensplan der Woche:\n${plan.map(x => `- ${x}`).join('\n')}` : 'Essensplan der Woche: leer. Eintragen mit essen_planen.');
  const gerichte = [...f.gerichte].sort((a, b) => Number(b.favorit) - Number(a.favorit) || a.name.localeCompare(b.name));
  if (gerichte.length) {
    zeilen.push(`Unsere Gerichte (${gerichte.length}; öffnen mit ansicht_zeigen art „rezept“ und der Kennung):`);
    for (const g of gerichte.slice(0, GERICHTE_ZEIGEN)) zeilen.push(`- ${g.favorit ? '★ ' : ''}${g.name} (${g.id})${g.dauerMin ? ` · ${g.dauerMin} Min.` : ''}`);
    if (gerichte.length > GERICHTE_ZEIGEN) zeilen.push(`… und ${gerichte.length - GERICHTE_ZEIGEN} weitere in der Ansicht „ernaehrung“.`);
  }
  return erfolg(zeilen.join('\n'));
}

async function essenPlanen(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = vorab(person, kontext); if (nein) return nein;
  const [{ TAGE, MAHLZEITEN, sauberDatei }, { loadJson }] = await Promise.all([import('@/lib/ernaehrung/modell'), import('@/lib/store/local-db')]);
  const tag = String(input.tag ?? '') as (typeof TAGE)[number];
  const mahlzeit = String(input.mahlzeit ?? '');
  if (!TAGE.includes(tag)) return fehlschlag('eingabe', `Nicht eingetragen: tag ist einer von ${TAGE.join(' · ')}.`);
  if (!MAHLZEITEN.some(m => m.k === mahlzeit)) return fehlschlag('eingabe', `Nicht eingetragen: mahlzeit ist eine von ${MAHLZEITEN.map(m => m.k).join(' · ')}.`);
  let wert = text(input.wert);
  let gerichtId: string | null = null;
  if (input.gericht !== undefined && input.gericht !== null && input.gericht !== '') {
    const g = sauberDatei(await loadJson('ernaehrung')).gerichte.find(x => x.id === input.gericht);
    if (!g) return fehlschlag('nicht_gefunden', 'Nicht eingetragen: Dieses Gericht gibt es nicht — sieh mit einkauf_lage nach der Kennung.');
    gerichtId = g.id;
    wert = wert || g.name;
  }
  if (!wert) return fehlschlag('eingabe', 'Nicht eingetragen: wert (was es gibt) oder gericht (Kennung) fehlt.');
  if (wert.length > PRIVAT_GRENZEN.plan) return fehlschlag('grenze', `Nicht eingetragen: höchstens ${PRIVAT_GRENZEN.plan} Zeichen je Mahlzeit.`);
  const { innen, innenFehler, innenKlasse, innenNein } = await import('./innen');
  const r = await innen('/api/state/ernaehrung', 'PATCH', { ops: [{ feld: 'plan', tag, mahlzeit, wert, gerichtId }] }, person!);
  if (innenNein(r)) return fehlschlag(innenKlasse(r), `Nicht eingetragen: ${innenFehler(r)}`);
  const label = MAHLZEITEN.find(m => m.k === mahlzeit)?.label ?? mahlzeit;
  return erfolg(`Im Essensplan: ${TAG_NAME[tag]} ${label} — ${wert}${gerichtId ? ` (Rezept ${gerichtId})` : ''}.`);
}

// ── Training ──────────────────────────────────────────────────────────────────────────────────────────────────────────

async function trainingEintragen(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = vorab(person, kontext); if (nein) return nein;
  const { gesundheitAnKi } = await import('@/lib/datenschutz/gesundheit-einwilligung');
  if (!(await gesundheitAnKi(person!))) return fehlschlag('sperre', OHNE_EINWILLIGUNG);
  const [{ KLASSEN }, { localDay }, { neueKennung }] = await Promise.all([import('@/lib/sport/modell'), import('@/lib/zeit'), import('@/lib/kennung')]);
  const datum = typeof input.datum === 'string' && TAG.test(input.datum) ? input.datum : localDay();
  const sport = text(input.sport);
  const dauer = Number(input.dauerMin);
  const art = String(input.art ?? '');
  if (!sport) return fehlschlag('eingabe', 'Nicht eingetragen: sport (z. B. „laufen“, „kraft“) fehlt.');
  if (sport.length > PRIVAT_GRENZEN.sport) return fehlschlag('grenze', `Nicht eingetragen: sport höchstens ${PRIVAT_GRENZEN.sport} Zeichen.`);
  if (!Number.isInteger(dauer) || dauer < 1 || dauer > 24 * 60) return fehlschlag('eingabe', 'Nicht eingetragen: dauerMin ist eine ganze Zahl von 1 bis 1440 — frag nach, wie lange es war.');
  if (!(KLASSEN as readonly string[]).includes(art)) return fehlschlag('eingabe', `Nicht eingetragen: art („zählt als“) ist eine von ${KLASSEN.join(' · ')}.`);
  const notiz = text(input.notiz);
  if (notiz.length > PRIVAT_GRENZEN.notiz) return fehlschlag('grenze', `Nicht eingetragen: die Notiz hat ${notiz.length} Zeichen, höchstens ${PRIVAT_GRENZEN.notiz}.`);
  const gefuehl = input.gefuehl === undefined ? undefined : Number(input.gefuehl);
  if (gefuehl !== undefined && (!Number.isInteger(gefuehl) || gefuehl < 1 || gefuehl > 5)) return fehlschlag('eingabe', 'Nicht eingetragen: gefuehl ist 1 bis 5.');
  const km = input.distanzKm === undefined ? undefined : Number(input.distanzKm);
  if (km !== undefined && (!isFinite(km) || km <= 0 || km > 1000)) return fehlschlag('eingabe', 'Nicht eingetragen: distanzKm ist eine Zahl über 0.');
  const eintrag = {
    id: neueKennung('tr'), datum, sport, dauerMin: dauer, art, quelle: 'hand',
    ...(gefuehl ? { gefuehl } : {}), ...(km ? { distanzKm: km } : {}), ...(notiz ? { notiz } : {}),
  };
  const { innen, innenFehler, innenKlasse, innenNein } = await import('./innen');
  const r = await innen('/api/sport', 'PUT', { ops: [{ op: 'training', eintrag }] }, person!);
  if (innenNein(r)) return fehlschlag(innenKlasse(r), `Nicht eingetragen: ${innenFehler(r)}`);
  return erfolg(`Training eingetragen (${eintrag.id}): ${sport}, ${dauer} Min.${km ? `, ${km} km` : ''} am ${datum === localDay() ? 'heute' : datum}. Die Ansicht heißt „sport“.`);
}

// ── Familie & Partnerschaft ──────────────────────────────────────────────────────────────────────────────────────────────

/** Wer ist gemeint — nie ein Name: „du“, „gemeinsam“ oder „die andere Person“. */
const werText = (wer: string | null | undefined, person: string): string => (!wer || wer === 'beide' ? 'gemeinsam' : wer === person ? 'du' : 'die andere Person');

async function familieLaden(person: string) {
  const [{ haushaltFuer }, { loadJson }, { familieName, startBestand }, { familieFuerPerson }] = await Promise.all([
    import('@/lib/finanzen/haushalt/zugriff'), import('@/lib/store/local-db'), import('@/lib/familie/speicher'), import('@/lib/familie/logik'),
  ]);
  const z = await haushaltFuer(person);
  if (!z) return null;
  type F = import('@/lib/familie/typen').Familie;
  // Lesen schreibt nicht: fehlt der Bestand, gilt der leere Startbestand (angelegt wird er erst beim ersten Eintrag über die Route).
  const roh = await loadJson<F>(familieName(z.haushalt));
  const f = { ...startBestand(new Date().toISOString()), ...(roh ?? {}) } as F;
  return { haushalt: z.haushalt, sicht: familieFuerPerson(f, person) };
}

export const FAMILIE_TEILE = ['ueberblick', 'listen', 'menschen', 'zukunft', 'wochencheck', 'rhythmus'] as const;

// ── Wochen-Check und „Unser Rhythmus“ (23.12.) — dieselben Regeln wie GET /api/familie/wochen-check bzw. /api/familie/rhythmus ──────────
// Wochen-Check: EINE Filterstelle `checkFuerPerson` (lib/familie/wochen-check.ts) — die andere Person erst nach dem eigenen Eintrag. Für Manni enger
// als die Oberfläche: eigene Gesundheit/Sport nur mit (b) `gesundheitAnKi`, die der anderen Person nur mit `gesundheitFuerManni` (ihr (b)+(c)+Teilen)
// UND eigenem (b) — sonst fallen die Werte ganz weg (auch aus Makis Sätzen, die aus der gekürzten Sicht gerechnet werden). Wunsch/Dank der anderen
// Person sind Text Dritter: nur in `fremd()`, das Ergebnis meldet `daten.fremd` (kimmi setzt dann „fremd gelesen“), `daten.gesundheit` = Werte
// zu Gesundheit/Sport stehen wirklich drin (Kategorie gesundheit). Personen nie mit Namen.

/** Ergebnis-Marken von `familie_lage` (lib/manni → app/api/kimmi): was wirklich in der Antwort steht. */
export interface FamilieLageDaten { fremd?: true; gesundheit?: true }
export const FAMILIE_FREMD_QUELLE = 'familie-wochencheck';

async function wochencheckTeil(person: string, haushalt: string): Promise<WerkzeugRueckgabe> {
  const [{ ladeCheck }, wc, { wocheVon }, { localDay }, ge, { fremd }, { mitgliederVon }] = await Promise.all([
    import('@/lib/familie/wochen-check-server'), import('@/lib/familie/wochen-check'), import('@/lib/familie/spiele'), import('@/lib/zeit'),
    import('@/lib/datenschutz/gesundheit-einwilligung'), import('@/lib/anthropic'), import('@/lib/familie/zukunft-server'),
  ]);
  const c = await ladeCheck(haushalt);
  const eigenKi = await ge.gesundheitAnKi(person);
  // Wer im Haushalt darf seine Gesundheitswerte an MEINEN Manni geben? Vorab gerechnet (die Filterstelle ist synchron).
  const darf = new Map<string, boolean>();
  for (const m of await mitgliederVon(haushalt)) if (m.person !== person) darf.set(m.person, eigenKi && (await ge.gesundheitFuerManni(m.person, person)));
  const woche = wocheVon(localDay());
  const ohneEigeneGesundheit = <T extends { person: string; werte?: import('@/lib/familie/wochen-check').Werte }>(e: T): T => {
    if (e.person !== person || eigenKi || !e.werte) return e;
    const { gesundheit: _g, sport: _s, ...rest } = e.werte;
    return { ...e, werte: rest };
  };
  const wochen = wc.checkFuerPerson(c, person, p => darf.get(p) === true, 2).map(w => ({ ...w, eintraege: w.eintraege.map(ohneEigeneGesundheit) }));
  const jetzt = wochen.find(w => w.woche === woche) ?? { woche, eintraege: [] };
  const vor = wochen.filter(w => w.woche < woche).at(-1);
  const eigen = jetzt.eintraege.find(e => e.person === person);
  const andere = jetzt.eintraege.filter(e => e.person !== person);
  const werteText = (w?: import('@/lib/familie/wochen-check').Werte) =>
    wc.BEREICHE.filter(b => typeof w?.[b] === 'number').map(b => `${wc.BEREICH_NAME[b]} ${w![b]}`).join(' · ') || 'keine Werte';
  let gesundheit = false;
  const zaehltGesundheit = (w?: import('@/lib/familie/wochen-check').Werte) => { if (w && (typeof w.gesundheit === 'number' || typeof w.sport === 'number')) gesundheit = true; };
  const zeilen: string[] = [`Wochen-Check ${woche} (Sicht der Person; jede Person schätzt 1–5 für sich ein, die andere Person erst nach dem eigenen Eintrag). Eintragen als Karte: aktion_vorbereiten familie_wochencheck_eintragen. Die Ansicht heißt „familie“.`];
  if (eigen) { zaehltGesundheit(eigen.werte); zeilen.push(`Du: ${werteText(eigen.werte)}${eigen.wunsch ? ` · Wunsch: ${eigen.wunsch}` : ''}${eigen.dank ? ` · Dank: ${eigen.dank}` : ''}`); }
  else zeilen.push('Du: noch nicht eingetragen.');
  if (!eigenKi) zeilen.push('Gesundheit und Sport stehen hier nicht — dafür braucht es die Einwilligung „An die KI geben“ (Einstellungen › Datenschutz › Gesundheit).');
  const fremdTeile: string[] = [];
  for (const a of andere) {
    if (a.verborgen) { zeilen.push('Die andere Person: hat eingetragen — sichtbar, sobald du eingetragen hast.'); continue; }
    zaehltGesundheit(a.werte);
    zeilen.push(`Die andere Person: ${werteText(a.werte)}${a.ohneGesundheit ? ' (Gesundheit/Sport nicht freigegeben)' : ''}${a.wunsch || a.dank ? ' · Wunsch/Dank im Datenblock' : ''}`);
    if (a.wunsch) fremdTeile.push(`Wunsch der anderen Person: ${a.wunsch}`);
    if (a.dank) fremdTeile.push(`Dank der anderen Person: ${a.dank}`);
    if (!a.ohneGesundheit && a.werte && ('gesundheit' in a.werte || 'sport' in a.werte)) {
      const { leseZugriffLauf } = await import('@/lib/store/leseprotokoll');
      leseZugriffLauf({ art: 'zoe', person }, 'zoe:familie_lage', 'gesundheit', { betroffen: a.person, anzahl: 1 });
    }
  }
  if (!andere.length) zeilen.push('Die andere Person: noch nicht eingetragen.');
  if (vor) { const ev = vor.eintraege.find(e => e.person === person); if (ev) { zaehltGesundheit(ev.werte); zeilen.push(`Du letzte Woche (${vor.woche}): ${werteText(ev.werte)}`); } }
  zeilen.push(`Maki sagt: ${wc.makiSaetze(jetzt, person, () => 'Die andere Person', vor).join(' ')}`);
  if (fremdTeile.length) zeilen.push(fremd(FAMILIE_FREMD_QUELLE, fremdTeile.join('\n')));
  const daten: FamilieLageDaten = { ...(fremdTeile.length ? { fremd: true as const } : {}), ...(gesundheit ? { gesundheit: true as const } : {}) };
  return erfolg(zeilen.join('\n'), Object.keys(daten).length ? daten as Record<string, unknown> : undefined);
}

async function rhythmusTeil(person: string, haushalt: string, sicht: import('@/lib/familie/typen').Familie): Promise<WerkzeugRueckgabe> {
  const [{ ladeCheck }, { ladeMonatsCheck }, { wocheVon }, { rhythmusBauen }, { localDay }, { WEG }] = await Promise.all([
    import('@/lib/familie/wochen-check-server'), import('@/lib/familie/monats-check-server'), import('@/lib/familie/spiele'), import('@/lib/familie/rhythmus'),
    import('@/lib/zeit'), import('@/lib/wege'),
  ]);
  const heute = localDay();
  const woche = wocheVon(heute), monat = heute.slice(0, 7);
  const [wcB, mc] = await Promise.all([ladeCheck(haushalt), ladeMonatsCheck(haushalt)]);
  // Genau wie GET /api/familie/rhythmus: nur „hast du selbst schon geantwortet?“ — nie, ob die andere Person etwas versäumt hat.
  const r = rhythmusBauen({
    familie: sicht, person, heute, jetzt: new Date().toISOString(), wirLink: WEG.familie('wir'),
    wochenCheckEigen: !!wcB.wochen.find(w => w.woche === woche)?.eintraege.some(e => e.person === person),
    monatsCheckEigen: !!mc.monate.find(m => m.monat === monat)?.eintraege.some(e => e.person === person),
  });
  return erfolg([
    `Unser Rhythmus (keine Punkte, keine Pflicht — offen heißt „wenn ihr mögt“): ${r.satz}`,
    ...r.ebenen.filter(e => e.punkte.length).map(e => `${e.name}: ${e.punkte.map(p => `${p.titel}${p.wann ? ` (${p.wann})` : ''} · ${p.stand === 'getan' ? 'getan' : 'offen'}`).join(' · ')}`),
    'Wochen-Check eintragen: aktion_vorbereiten familie_wochencheck_eintragen · Monats-Check-up: familie_monatscheck_eintragen.',
  ].join('\n'));
}
/** So viel einer Notiz zeigt die Antwort — der Rest steht sichtbar als „… (+n Zeichen)“ daneben (nie still weggelassen). */
const NOTIZ_ZEIGEN = 300;

/** 19.12. (P6): die Listen mit Kennung, die die Privat-Aktionen brauchen — Sicht der Person („nur ich“ der anderen fehlt), ohne Archiviertes. */
async function familieTeil(teil: string, person: string, geladen: NonNullable<Awaited<ReturnType<typeof familieLaden>>>): Promise<WerkzeugRueckgabe> {
  const s = geladen.sicht;
  const aktiv = <T extends { archiviertAm?: string }>(l: readonly T[]) => l.filter(x => !x.archiviertAm);
  const nur = (x: { sichtbarkeit?: string }) => (x.sichtbarkeit === 'nur-ich' ? ' · nur für dich' : '');
  if (teil === 'listen') {
    const ideen = aktiv(s.ideen), themen = aktiv(s.themen).filter(t => t.status === 'offen'), wuensche = aktiv(s.wuensche).filter(w => w.status === 'offen');
    return erfolg([
      `Familie · Listen (Sicht der Person): ${ideen.length} Date-Ideen, ${themen.length} offene Themen, ${wuensche.length} offene Wünsche. Neues nur als Karte: aktion_vorbereiten familie_date (idee = Kennung) · familie_thema · familie_wunsch · familie_wertschaetzung.`,
      ideen.length ? `Date-Ideen:\n${ideen.map(i => `- ${i.titel} (${i.id})${nur(i)}`).join('\n')}` : '',
      themen.length ? `Offene Themen fürs Paar-Gespräch:\n${themen.map(t => `- ${t.titel} (${t.id}) · ${t.art}${nur(t)}`).join('\n')}` : '',
      wuensche.length ? `Offene Wünsche:\n${wuensche.map(w => `- ${w.text} (${w.id}) · ${werText(w.von, person)}${nur(w)}`).join('\n')}` : '',
    ].filter(Boolean).join('\n'));
  }
  if (teil === 'menschen') {
    const menschen = aktiv(s.menschen);
    if (!menschen.length) return erfolg('Menschen (Kontakte privat): noch niemand angelegt. Anlegen als Karte: aktion_vorbereiten mensch_anlegen. Die Ansicht heißt „menschen“.');
    return erfolg([
      `Menschen (Kontakte privat, ${menschen.length}; eigene Einträge des Haushalts). Notieren bzw. „heute Kontakt gehabt“ nur als Karte: aktion_vorbereiten mensch_notiz (id = Kennung). Die Ansicht heißt „menschen“.`,
      ...menschen.map(m => {
        const notiz = String(m.notiz ?? '').replace(/\s+/g, ' ').trim();
        return `- ${m.name} (${m.id}) · ${m.rolle}${m.geburtstag ? ` · Geburtstag ${m.geburtstag}` : ''}${m.kontaktAlleTage ? ` · melden alle ${m.kontaktAlleTage} Tage` : ''}${m.letzterKontakt ? ` · zuletzt ${m.letzterKontakt}` : ''}${notiz ? ` · Notiz: ${notiz.slice(0, NOTIZ_ZEIGEN)}${notiz.length > NOTIZ_ZEIGEN ? ` … (+${notiz.length - NOTIZ_ZEIGEN} Zeichen in der Ansicht)` : ''}` : ''}`;
      }),
    ].join('\n'));
  }
  // zukunft: Zielkarten in der Sicht der Person (persönliche Ziele der anderen nur, wenn geteilt).
  const [{ ladeZukunft, fp }, { zukunftFuerPerson }, { localDay }] = await Promise.all([import('@/lib/familie/zukunft-server'), import('@/lib/familie/zukunft'), import('@/lib/zeit')]);
  const z = zukunftFuerPerson(await ladeZukunft(geladen.haushalt), person, localDay(), fp);
  if (!z.zielkarten.length) return erfolg('Ziele & Zukunft: noch keine Zielkarte. Anlegen als Karte: aktion_vorbereiten zielkarte_anlegen.');
  return erfolg([
    `Ziele & Zukunft: ${z.zielkarten.length} Zielkarten (Sicht der Person). Fortschritt nur als Karte: aktion_vorbereiten zielkarte_fortschritt (id = Kennung); neu: zielkarte_anlegen; Familienrunde: familienrunde_festhalten.`,
    ...z.zielkarten.map(k => `- ${k.titel} (${k.id}) · ${k.art === 'meins' ? `persönlich, ${werText(k.von, person)}` : k.art} · ${k.status} · ${k.fortschritt} %`),
  ].join('\n'));
}

async function familieLage(i: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = vorab(person, kontext); if (nein) return nein;
  const teil = i.teil === undefined ? 'ueberblick' : String(i.teil);
  if (!(FAMILIE_TEILE as readonly string[]).includes(teil)) return fehlschlag('eingabe', `Nicht ausgeführt: teil ist einer von ${FAMILIE_TEILE.join(' · ')}.`);
  const geladen = await familieLaden(person!);
  if (!geladen) return fehlschlag('rechte', 'Nicht ausgeführt: Familie & Partnerschaft gibt es nur für Konten mit Haushalt.');
  if (teil === 'wochencheck') return wochencheckTeil(person!, geladen.haushalt);
  if (teil === 'rhythmus') return rhythmusTeil(person!, geladen.haushalt, geladen.sicht);
  if (teil !== 'ueberblick') return familieTeil(teil, person!, geladen);
  const s = geladen.sicht;
  const [{ localDay }, { wichtigeTage, naechstesGespraech, pflegeRhythmus }] = await Promise.all([import('@/lib/zeit'), import('@/lib/familie/logik')]);
  const heute = localDay();
  const aktiv = <T extends { archiviertAm?: string }>(l: readonly T[]) => l.filter(x => !x.archiviertAm);
  const vereinbarungen = aktiv(s.vereinbarungen).filter(v => v.status === 'offen').sort((a, b) => (a.faellig ?? '9999').localeCompare(b.faellig ?? '9999'));
  const dates = s.dates.filter(d => d.status === 'geplant' && d.datum >= heute).sort((a, b) => a.datum.localeCompare(b.datum));
  const tage = wichtigeTage(aktiv(s.tage), heute, 30, aktiv(s.menschen)).filter(t => !t.erledigt);
  const gespraech = naechstesGespraech(s.einstellungen, heute, s.gespraeche);
  const rh = pflegeRhythmus(s, heute);
  const themen = aktiv(s.themen).filter(t => t.status === 'offen').length;
  const wuensche = aktiv(s.wuensche).filter(w => w.status === 'offen').length;
  const ideen = aktiv(s.ideen).length;
  const zeilen = [
    `Familie & Partnerschaft (Sicht der Person; „nur ich“-Einträge der anderen Person fehlen): Pflege-Rhythmus ${rh.score === null ? 'pausiert' : `${rh.score} (${rh.stufe})`} · nächstes Paar-Gespräch ${gespraech.datum} · ${vereinbarungen.length} offene Vereinbarungen · ${dates.length} geplante Dates · ${themen} offene Themen · ${wuensche} offene Wünsche · ${ideen} Date-Ideen. Die Ansicht heißt „familie“; ändern mit familie_eintrag. Mehr mit teil: „listen“ (Date-Ideen, Themen, Wünsche) · „menschen“ (Kontakte privat) · „zukunft“ (Zielkarten).`,
    vereinbarungen.length ? `Offene Vereinbarungen:\n${vereinbarungen.map(v => `- ${v.text} (${v.id}) · ${werText(v.wer, person!)}${v.faellig ? ` · fällig ${v.faellig}` : ''}${v.sichtbarkeit === 'nur-ich' ? ' · nur für dich' : ''}`).join('\n')}` : '',
    dates.length ? `Geplante Dates:\n${dates.map(d => `- ${d.datum} · ${d.titel} (${d.id}) · plant ${werText(d.planer, person!)}`).join('\n')}` : '',
    tage.length ? `Wichtige Tage (30 Tage):\n${tage.map(t => `- ${t.am} · ${t.titel} · ${t.art}${t.inTagen === 0 ? ' · heute' : ` · in ${t.inTagen} Tagen`}`).join('\n')}` : '',
  ];
  return erfolg(zeilen.filter(Boolean).join('\n'));
}

const FAMILIE_ARTEN = ['vereinbarung', 'vereinbarung_erledigt', 'date_idee'] as const;

async function familieEintrag(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = vorab(person, kontext); if (nein) return nein;
  const art = String(input.art ?? '');
  if (!(FAMILIE_ARTEN as readonly string[]).includes(art)) return fehlschlag('eingabe', `Nicht ausgeführt: art ist eine von ${FAMILIE_ARTEN.join(' · ')}.`);
  const geladen = await familieLaden(person!);
  if (!geladen) return fehlschlag('rechte', 'Nicht ausgeführt: Familie & Partnerschaft gibt es nur für Konten mit Haushalt.');
  const { neueKennung } = await import('@/lib/kennung');
  const sichtbarkeit = input.nurIch === true ? 'nur-ich' : 'paar';
  let op: Record<string, unknown>;
  let satz: string;
  if (art === 'vereinbarung_erledigt') {
    const id = String(input.id ?? '');
    const v = geladen.sicht.vereinbarungen.find(x => x.id === id);
    if (!KENNUNG.test(id) || !v) return fehlschlag('nicht_gefunden', 'Nicht ausgeführt: Diese Vereinbarung gibt es für dich nicht — sieh mit familie_lage nach der Kennung.');
    if (v.status === 'erledigt') return erfolg(`Vereinbarung ${id} war schon erledigt — nichts geändert.`);
    op = { liste: 'vereinbarungen', op: 'teil', id, felder: { status: 'erledigt' } };
    satz = `Vereinbarung ${id} als erledigt markiert.`;
  } else {
    const t = text(art === 'vereinbarung' ? input.text : input.titel);
    if (!t) return fehlschlag('eingabe', `Nicht ausgeführt: ${art === 'vereinbarung' ? 'text' : 'titel'} fehlt — in den Worten der Person.`);
    if (t.length > PRIVAT_GRENZEN.text) return fehlschlag('grenze', `Nicht ausgeführt: höchstens ${PRIVAT_GRENZEN.text} Zeichen (${t.length}).`);
    if (art === 'vereinbarung') {
      const faellig = typeof input.faellig === 'string' && TAG.test(input.faellig) ? input.faellig : null;
      if (input.faellig !== undefined && input.faellig !== null && !faellig) return fehlschlag('eingabe', 'Nicht ausgeführt: faellig als JJJJ-MM-TT.');
      const wer = input.wer === 'ich' ? person! : 'beide';
      const id = neueKennung('v');
      op = { liste: 'vereinbarungen', op: 'upsert', eintrag: { id, text: t, wer, faellig, status: 'offen', sichtbarkeit } };
      satz = `Vereinbarung angelegt (${id}) · ${wer === 'beide' ? 'gemeinsam' : 'du'}${faellig ? ` · fällig ${faellig}` : ''}${sichtbarkeit === 'nur-ich' ? ' · nur für dich' : ''}.`;
    } else {
      const id = neueKennung('di');
      op = { liste: 'ideen', op: 'upsert', eintrag: { id, titel: t, tags: [], aufwand: 1, kosten: 0, dauer: 'abend', neu: true, sichtbarkeit } };
      satz = `Date-Idee angelegt (${id}).`;
    }
  }
  const { innen, innenFehler, innenKlasse, innenNein } = await import('./innen');
  const r = await innen('/api/familie', 'PATCH', { ops: [op] }, person!);
  if (innenNein(r)) return fehlschlag(innenKlasse(r), `Nicht ausgeführt: ${innenFehler(r)}`);
  if (Number(r.json.abgelehnt) > 0 || Number(r.json.angewandt) === 0) return fehlschlag('rechte', 'Nicht ausgeführt: Diesen Eintrag ändert nur, wer ihn angelegt hat.');
  return erfolg(`${satz} Die Ansicht heißt „familie“.`);
}

// ── Verdrahtung (Spread in werkzeuge.ts · register.ts · werkzeug-defs.ts) ───────────────────────────────────────────────

export const PRIVAT_A7_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  routinen_lage: { gruppe: 'gesundheit', lauf: routinenLage },
  einkauf_lage: { gruppe: 'gesundheit', lauf: einkaufLage },
  essen_planen: { gruppe: 'gesundheit', lauf: essenPlanen },
  training_eintragen: { gruppe: 'gesundheit', lauf: trainingEintragen },
  familie_lage: { gruppe: 'familie', lauf: familieLage },
  familie_eintrag: { gruppe: 'familie', lauf: familieEintrag },
};

const kurz = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// Alle frei: lesen bzw. interne Handgriffe im eigenen Gespräch (wie journal_eintrag, einkauf_setzen). Nach fremdem Text wird Schreibendes Karte (Hülle).
export const PRIVAT_A7_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>, person?: string) => Promise<Vorschau> }> = {
  routinen_lage: { gruppe: 'gesundheit', risiko: 'frei', vorschau: async () => ({ titel: 'Routinen lesen', nachher: 'heute, Privat' }) },
  einkauf_lage: { gruppe: 'gesundheit', risiko: 'frei', vorschau: async () => ({ titel: 'Einkauf & Essensplan lesen', nachher: 'Liste, Plan, Gerichte' }) },
  essen_planen: { gruppe: 'gesundheit', risiko: 'frei', vorschau: async i => ({ titel: 'Mahlzeit planen', nachher: `${kurz(i.tag, 2)} ${kurz(i.mahlzeit, 12)} · ${kurz(i.wert, 80) || kurz(i.gericht, 64)}` }) },
  training_eintragen: { gruppe: 'gesundheit', risiko: 'frei', vorschau: async i => ({ titel: 'Training eintragen', nachher: `${kurz(i.sport, 40)} · ${kurz(i.dauerMin, 5)} Min.` }) },
  familie_lage: { gruppe: 'familie', risiko: 'frei', vorschau: async () => ({ titel: 'Familie lesen', nachher: 'Vereinbarungen, Dates, wichtige Tage, Wochen-Check, Rhythmus' }) },
  familie_eintrag: { gruppe: 'familie', risiko: 'frei', vorschau: async i => ({ titel: i.art === 'vereinbarung_erledigt' ? 'Vereinbarung erledigt' : i.art === 'date_idee' ? 'Date-Idee anlegen' : 'Vereinbarung anlegen', nachher: kurz(i.text ?? i.titel ?? i.id, 80) }) },
};

export const PRIVAT_A7_WERKZEUG_DEFS = [
  {
    name: 'routinen_lage',
    description: 'Liest die PRIVAT-Routinen der Person für heute (eigene und gemeinsame): Name, Kennung, morgens/tagsüber/abends, Stand (erledigt/offen bzw. ist/ziel bei Zählern). Nutze das vor dem Abhaken oder wenn die Person fragt, was heute noch offen ist. Abhaken mit hake_routine. Mit teil „erholung“: die EIGENE Erholung (Programme mit Kennung, Ziele, Fokus-Satz) — eintragen dann als Karte über aktion_vorbereiten (erholung_einheit · erholung_ziel · erholung_programm · erholung_fokus; Körper-Profil: koerper_eintrag · koerper_leitsatz; Schlaf-Hilfe: alltag_einstellen; eigene Routine: routine_privat_anlegen).',
    input_schema: { type: 'object', properties: { teil: { type: 'string', enum: ['routinen', 'erholung'], description: 'Vorgabe routinen' } }, required: [], additionalProperties: false },
  },
  {
    name: 'einkauf_lage',
    description: 'Liest Einkaufsliste (offene Posten), Essensplan der Woche und „Unsere Gerichte“ (mit Kennung — öffnen mit ansicht_zeigen art „rezept“). Keine Profile. Nutze das bei Fragen wie „Was steht auf der Liste?“, „Was essen wir diese Woche?“. Posten tragen ihre Kennung in [ ] — abhaken als Karte über aktion_vorbereiten einkauf_abhaken; ein Gericht mit Rezept anlegen: rezept_anlegen.',
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
  {
    name: 'essen_planen',
    description: 'Trägt EINE Mahlzeit in den Essensplan der Woche ein (Wochentag + Mahlzeit) — mit einem Gericht aus „Unsere Gerichte“ (Kennung aus einkauf_lage) oder in Worten der Person. Nur, was die Person gesagt hat.',
    input_schema: {
      type: 'object',
      properties: {
        tag: { type: 'string', enum: ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'], description: 'Wochentag' },
        mahlzeit: { type: 'string', enum: ['fruehstueck', 'mittag', 'abend'], description: 'Mahlzeit' },
        wert: { type: 'string', maxLength: PRIVAT_GRENZEN.plan, description: 'Was es gibt (in Worten der Person); bei gericht optional' },
        gericht: { type: 'string', maxLength: 80, description: 'Kennung eines Gerichts aus einkauf_lage' },
      },
      required: ['tag', 'mahlzeit'],
      additionalProperties: false,
    },
  },
  {
    name: 'training_eintragen',
    description: 'Trägt EINE Trainingseinheit der Person von Hand ein (Gesundheit › Sport): Sportart in ihren Worten, Dauer in Minuten, „zählt als“ (lauf · gym · hyrox · rad · ausdauer · mobility · sonstiges · erholung · alltag), optional Distanz, Gefühl 1–5, kurze Notiz. Fehlt die Dauer, frag nach — erfinde nichts. Kein Trainingsrat.',
    input_schema: {
      type: 'object',
      properties: {
        sport: { type: 'string', minLength: 1, maxLength: PRIVAT_GRENZEN.sport, description: 'Sportart in Worten der Person' },
        dauerMin: { type: 'integer', minimum: 1, maximum: 1440, description: 'Dauer in Minuten' },
        art: { type: 'string', enum: ['lauf', 'gym', 'hyrox', 'rad', 'ausdauer', 'mobility', 'sonstiges', 'erholung', 'alltag'], description: 'Zählt als' },
        datum: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Tag (Vorgabe heute)' },
        distanzKm: { type: 'number', exclusiveMinimum: 0, maximum: 1000, description: 'Distanz in km, wenn genannt' },
        gefuehl: { type: 'integer', minimum: 1, maximum: 5, description: 'Wie es sich anfühlte, 1 zäh … 5 stark' },
        notiz: { type: 'string', maxLength: PRIVAT_GRENZEN.notiz, description: 'Kurze Notiz in Worten der Person' },
      },
      required: ['sport', 'dauerMin', 'art'],
      additionalProperties: false,
    },
  },
  {
    name: 'familie_lage',
    description: 'Liest Familie & Partnerschaft in der Sicht der Person: offene Vereinbarungen (mit Kennung), geplante Dates, wichtige Tage der nächsten 30 Tage, nächstes Paar-Gespräch, Pflege-Rhythmus, Zahl offener Themen/Wünsche. Personen nur als „du“, „gemeinsam“, „die andere Person“. Private Einträge der anderen Person fehlen. Mit teil: „listen“ (Date-Ideen, offene Themen und Wünsche mit Kennung), „menschen“ (Kontakte privat der Seite Menschen: Name, Rolle, Geburtstag, letzter Kontakt, Notiz), „zukunft“ (Zielkarten), „wochencheck“ (Wochen-Check zu zweit: eigene Einschätzung 1–5, die der anderen Person erst nach dem eigenen Eintrag, Makis Sätze — Gesundheit/Sport nur mit Einwilligung), „rhythmus“ (Unser Rhythmus: täglich · wöchentlich · monatlich · jährlich, getan/offen). Ändern dann als Karte über aktion_vorbereiten: familie_wochencheck_eintragen · familie_monatscheck_eintragen · familie_date · familie_date_status · familie_thema · familie_wunsch · familie_wertschaetzung · mensch_anlegen · mensch_notiz · zielkarte_anlegen · zielkarte_fortschritt · familienrunde_festhalten.',
    input_schema: { type: 'object', properties: { teil: { type: 'string', enum: [...FAMILIE_TEILE], description: 'Vorgabe ueberblick' } }, required: [], additionalProperties: false },
  },
  {
    name: 'familie_eintrag',
    description: 'Ein Handgriff in Familie & Partnerschaft: art „vereinbarung“ (text, wer: ich|beide, optional faellig JJJJ-MM-TT, nurIch) legt eine Vereinbarung an; „vereinbarung_erledigt“ (id aus familie_lage) hakt sie ab; „date_idee“ (titel) legt eine Date-Idee an. Nur, was die Person gesagt hat, in ihren Worten.',
    input_schema: {
      type: 'object',
      properties: {
        art: { type: 'string', enum: [...FAMILIE_ARTEN], description: 'Was angelegt bzw. geändert wird' },
        text: { type: 'string', maxLength: PRIVAT_GRENZEN.text, description: 'Vereinbarung: wer macht was' },
        titel: { type: 'string', maxLength: PRIVAT_GRENZEN.text, description: 'Date-Idee' },
        wer: { type: 'string', enum: ['ich', 'beide'], description: 'Vereinbarung: wer sie trägt (Vorgabe beide)' },
        faellig: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Vereinbarung: bis wann' },
        nurIch: { type: 'boolean', description: 'Nur für die Person selbst sichtbar' },
        id: { type: 'string', maxLength: 80, description: 'Kennung der Vereinbarung (bei vereinbarung_erledigt)' },
      },
      required: ['art'],
      additionalProperties: false,
    },
  },
];
