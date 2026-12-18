// ─── Gesundheits-Index — Laden (Server) ─────────────────────────────────────
// Die persönlichen Bestände einer Person (vitals, health-log, journal und die Tagebücher ihrer Module — haut, streak —
// samt wirksamem Modul-Stand aus dem eigenen Körper-Profil, lib/gesundheit/module.ts) plus die geteilten (Routinen,
// Wochenplan, Kalender, Meilensteine, Ernährung) zu einem Bestand; eigene Schwellen und Schnappschuss je Tag in
// `gesundheit-index[--person]` (lib/kennzahlen/speicher).

import type { FaelligEingabe } from '@/lib/planung/rhythmus';
import { istGesundheitsKategorie } from '@/lib/planung/routinen';
import { loadJson } from '@/lib/store/local-db';
import { merken } from '@/lib/store/memo';
import { speicherFuer } from '@/lib/manni/raum';
import { localDay } from '@/lib/zeit';
import type { VitalsLog } from '@/lib/vitals';
import { planBloeckeLesen } from '@/lib/planung/bloecke-server';
import { routinenSichtbarFuer } from '@/lib/planung/bereich-sicht-server';
import type { ErnaehrungFile } from '@/lib/make-one/ernaehrung-data';
import { ladeIndexDatei, fortschreiben, speichereSchwelle, type IndexVerlauf } from '@/lib/kennzahlen/speicher';
import { berechneGesundheit, GESUNDHEIT_KENNZAHLEN, type GesundheitBestand, type GesundheitsIndex } from './index';
import type { HautLog, StreakLog, RoutinenLog } from './eintraege';
import { meilensteineSichtbarFuer } from '@/lib/planung/eigene-ziele-sicht-server';
import { koerperLaden } from './koerper-server';
import { moduleWirksam, hatEintraege } from './module';

const name = (person: string) => speicherFuer('gesundheit-index', person);
const tagPlus = (t: string, n: number) => { const d = new Date(`${t}T12:00:00`); d.setDate(d.getDate() + n); return localDay(d); };

export async function ladeGesundheitBestand(person: string, heute = localDay()): Promise<GesundheitBestand> {
  const [vitals, log, journal, haut, streak, routinenF, plan, cal, ms, ern, datei, koerper] = await Promise.all([
    loadJson<VitalsLog>(speicherFuer('vitals', person)),
    loadJson<RoutinenLog>(speicherFuer('health-log', person)),
    loadJson<GesundheitBestand['journal']>(speicherFuer('journal', person)),
    loadJson<HautLog>(speicherFuer('haut', person)),
    loadJson<StreakLog>(speicherFuer('streak', person)),
    loadJson<{ routinen?: ({ id: string; label: string; wann?: string; aktiv: boolean; kategorie?: string; owner?: string; space?: string; einheit?: string } & Partial<FaelligEingabe>)[] }>('routinen'),
    // Blöcke = Kalender-Termine der Art Fokus/Block (+ Archiv des alten Wochenplans) — K5, 29.09.
    planBloeckeLesen({ person, von: tagPlus(heute, -35), bis: tagPlus(heute, 1) }).catch(() => []),
    loadJson<{ events?: { title?: string; startDate?: string; endDate?: string; allDay?: boolean; owner?: string }[]; at?: string; quelle?: string }>('calendar-cache'),
    loadJson<{ meilensteine?: (GesundheitBestand['meilensteine'][number] & { zielId?: string; abgeleitetVon?: string })[] }>('meilensteine'),
    loadJson<ErnaehrungFile>('ernaehrung'),
    ladeIndexDatei(name(person)),
    // Nur die Modul-Einstellung zählt hier (an/aus) — vom Profil geht nichts in den Index.
    koerperLaden(person).then(r => r.koerper),
  ]);
  const ab = tagPlus(heute, -35);
  return {
    heute, person,
    vitals: vitals ?? {},
    // Gesundheits-Routinen der Person: aktiv, (ohne Kategorie = alt) oder Kategorie „gesundheit“ — und NUR ihre eigenen oder
    // gemeinsame (`sichtbarFuer`, dieselbe Regel wie Routinen-Planer und Heute; Praxis-Fund 04.10.: vorher standen die
    // Routinen der Partnerin mit Titel im Index und verfälschten die eigene Quote).
    // Seit 09.10. (E4-Rest) im Umfang der Person (lib/planung/bereich-sicht-server.ts): „nur Business“ ohne Privat, außerhalb des Haushalts keine.
    routinen: (await routinenSichtbarFuer((routinenF?.routinen ?? []).filter(r => r.aktiv && istGesundheitsKategorie(r.kategorie)), person))// Prüf-Fund 11.10.: mit Rhythmus (Regel, Pausen, Zeitraum, angelegt am) — die Quote rechnet nur fällige Tage.
      .map(r => ({ id: r.id, label: r.label, wann: r.wann, kategorie: r.kategorie, rhythmus: r.rhythmus, naechstesMal: r.naechstesMal, regel: r.regel, pausen: r.pausen, zeitraum: r.zeitraum, angelegtAm: r.angelegtAm })),
    log: log ?? {},
    journal: journal ?? {},
    haut: haut ?? {},
    streak: streak ?? {},
    module: moduleWirksam(koerper, { haut: hatEintraege(haut), serie: hatEintraege(streak) }),
    bloecke: plan.filter(x => x.date >= ab).map(x => ({ date: x.date, dauerMin: x.dauerMin, art: x.art, titel: x.titel })),
    termine: (cal?.events ?? []).filter(e => e.startDate && !e.allDay).map(e => ({ start: e.startDate!, ende: e.endDate, title: e.title, owner: e.owner })),
    kalenderFrisch: !!cal?.at && (Date.now() - new Date(cal.at).getTime()) / 3_600_000 < 48,
    // Nur, was die Person sehen darf (08.10.: kein Meilenstein an einem nicht geteilten eigenen Ziel einer anderen Person).
    meilensteine: await meilensteineSichtbarFuer(ms?.meilensteine, person),
    ernaehrung: ern ?? null,
    schwellen: datei.schwellen,
  };
}

export interface GesundheitStand extends IndexVerlauf { pi: GesundheitsIndex; person: string }

/** Rechnen, Schnappschuss des Tages festhalten (nur wenn es Werte gibt), Verlauf liefern. */
export async function gesundheitStand(person: string, heute = localDay()): Promise<GesundheitStand> {
  return merken(`gesundheit:${person}:${heute}`, 2 * 60_000, () => gesundheitStandFrisch(person, heute));
}
async function gesundheitStandFrisch(person: string, heute: string): Promise<GesundheitStand> {
  const [b, d] = await Promise.all([ladeGesundheitBestand(person, heute), ladeIndexDatei(name(person))]);
  const pi = berechneGesundheit(b);
  const hatWerte = Object.keys(b.vitals).length > 0 || Object.keys(b.log).length > 0 || Object.keys(b.journal).length > 0;
  const v = await fortschreiben(name(person), d, pi, heute, hatWerte);
  return { pi, person, ...v };
}

/**
 * Ohne Einwilligung (a) keine Werte (16.10., Abnahme 2 · C12: „Noch keine Einwilligung“ und darunter trotzdem „Bewegung & Aufbau 20“): es wird
 * nichts gelesen, gerechnet oder festgehalten — die Säulen stehen da, jede Kennzahl „ohne Einwilligung“, Index und Säulen ohne Zahl (rein).
 */
export const OHNE_EINWILLIGUNG = 'ohne Einwilligung — erst nach „In MAKE OS verarbeiten“';
export function gesundheitOhneEinwilligung(person: string, heute = localDay()): GesundheitStand {
  const leer: GesundheitBestand = { heute, person, vitals: {}, routinen: [], log: {} as RoutinenLog, journal: {}, haut: {} as HautLog, streak: {} as StreakLog, bloecke: [], termine: [], kalenderFrisch: false, meilensteine: [], ernaehrung: null };
  const pi = berechneGesundheit(leer);
  return {
    pi: {
      ...pi, index: null, label: 'Ohne Einwilligung', abdeckung: 0, teil: null, hebel: null, luecken: 0,
      saeulen: pi.saeulen.map(x => ({ ...x, score: null, abdeckung: 0, zuDuenn: false, kennzahlen: x.kennzahlen.map(k => ({ ...k, gemessen: false, wert: null, anzeige: null, quelle: OHNE_EINWILLIGUNG, punkte: null, ampel: 'grau' as const, details: [] })) })),
    },
    person, verlauf: [], vor30: null, wechsel: [],
  };
}

/** Nur rechnen, nichts festhalten (der Privat-Score nimmt `gesundheitStand`, lib/scores/server.ts). */
export async function gesundheitsIndexFuer(person: string, heute = localDay()): Promise<GesundheitsIndex> {
  return berechneGesundheit(await ladeGesundheitBestand(person, heute));
}

export function speichereGesundheitSchwelle(person: string, roh: Record<string, unknown>) {
  return speichereSchwelle(name(person), GESUNDHEIT_KENNZAHLEN, roh);
}
