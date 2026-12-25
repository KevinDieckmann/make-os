// ─── Manni: Kennzahl-Wächter — Server (25.12.) — die EINE Schreibstelle der Bestände `manni-waechter-business|privat--<person>` ──────────────
// Regeln rein in ./waechter.ts. Hier: Zugang (Bereich der Person), Messen über die VORHANDENEN Rechenwege (Business-Index `ladeRoh` +
// `bestandFuer` + `berechne` — ohne Schnappschuss, also ohne Schreiben; Privat-Index `privatIndexFuer`, rechnet nur), Anlegen/Löschen und der
// Takt-Schritt, der beim Umschlagen EINE Meldung über `melde()` legt.
//
// Zugang je Bereich, geprüft beim Anlegen UND bei jeder Prüfung im Takt (fail-closed):
//   business  Instanz zeigt Business (nicht `privat`), Konto im Haushalt der Inhaber mit Business-Sicht, kein Team-Konto (`operativ`).
//   privat    Instanz zeigt Privat (nicht `business`), `privatFinanzZugangFuer(person)` — ein Konto „nur Business“ hat keinen Privat-Wächter.
// Jede Person liest und ändert nur ihre EIGENEN Wächter (der Bestand trägt die Person im Namen; es gibt keinen Personen-Parameter).

import { loadJson, updateJson } from '@/lib/store/local-db';
import { neueKennung } from '@/lib/kennung';
import { localDay } from '@/lib/zeit';
import { WEG } from '@/lib/wege';
import {
  WAECHTER_GRENZEN, dateiSaeubern, dateiTeilen, gleicherWaechter, katalog, meldungTitel, umschlag, waechterPraefix, waechterSpeicher, werteAusIndex,
  type Waechter, type WaechterBereich, type WaechterDatei, type WaechterEingabe,
} from './waechter';
import type { Scope } from '@/lib/business/register';

/** Darf die Person in diesem Bereich Wächter haben? (fail-closed: jeder Lesefehler = nein) */
export async function waechterZugang(person: string, bereich: WaechterBereich): Promise<{ ok: true; haushalt?: string } | { ok: false; grund: string }> {
  try {
    const { instanzArt } = await import('@/lib/instanz/art');
    const art = instanzArt();
    if (bereich === 'business') {
      if (art === 'privat') return { ok: false, grund: 'Diese Instanz zeigt kein Business.' };
      const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
      const s = await kontoSicht(person);
      if (!s?.imHaushalt || !s.business || s.operativ) return { ok: false, grund: 'Business-Wächter nur für volle Konten im Haushalt.' };
      return { ok: true };
    }
    if (art === 'business') return { ok: false, grund: 'Diese Instanz zeigt kein Privat.' };
    const { privatFinanzZugangFuer } = await import('@/lib/finanzen/haushalt/zugriff');
    const z = await privatFinanzZugangFuer(person);
    if (!z) return { ok: false, grund: 'Privat-Wächter nur mit Zugang zu den Privat-Finanzen.' };
    return { ok: true, haushalt: z.haushalt };
  } catch {
    return { ok: false, grund: 'Zugang nicht lesbar.' };
  }
}

/** Die eigenen Wächter eines Bereichs (nur gelesen). */
export async function waechterLesen(person: string, bereich: WaechterBereich): Promise<Waechter[]> {
  return dateiSaeubern(await loadJson<WaechterDatei>(waechterSpeicher(bereich, person)), bereich).eintraege;
}

/** Werte des Bereichs je Kennung — null = nicht rechenbar (dann wird nichts entschieden). Rechnet nur, schreibt nichts. */
export async function werteMessen(person: string, bereich: WaechterBereich, sicht: Scope = 'gesamt', haushalt?: string): Promise<Record<string, number | null> | null> {
  try {
    const { zeitBildFuer } = await import('@/lib/zeitmessung/speicher');
    const zeit = await zeitBildFuer(person).catch(() => null);
    if (bereich === 'business') {
      const [{ ladeRoh, bestandFuer }, { berechne }] = await Promise.all([import('@/lib/business/speicher'), import('@/lib/business/index')]);
      const roh = await ladeRoh(localDay());
      return werteAusIndex(berechne(bestandFuer(roh, sicht, zeit)));
    }
    if (!haushalt) return null;
    const { privatIndexFuer } = await import('@/lib/privat/speicher');
    return werteAusIndex((await privatIndexFuer(haushalt, undefined, zeit)).pi);
  } catch {
    return null;
  }
}

export type AnlegenErgebnis =
  | { ok: true; waechter: Waechter; neu: boolean; wert: number | null }
  | { ok: false; art: 'rechte' | 'grenze'; fehler: string };

/** Einen Wächter anlegen (eigene Erinnerung ohne Außenwirkung). Gleicher Wächter → nichts doppelt. Über der Grenze → abgelehnt, nie verdrängt. */
export async function waechterAnlegen(person: string, bereich: WaechterBereich, w: WaechterEingabe, jetzt: Date = new Date()): Promise<AnlegenErgebnis> {
  const z = await waechterZugang(person, bereich);
  if (!z.ok) return { ok: false, art: 'rechte', fehler: z.grund };
  const werte = await werteMessen(person, bereich, w.sicht ?? 'gesamt', z.haushalt);
  const wert = werte ? werte[w.kennzahl.id] ?? null : null;
  const kandidat: Waechter = {
    id: neueKennung(waechterPraefix(bereich)), kennzahl: w.kennzahl.id, richtung: w.richtung, schwelle: w.schwelle,
    ...(w.sicht ? { sicht: w.sicht } : {}), angelegt: jetzt.toISOString(), erfuellt: null,
  };
  // Der Zustand beim Anlegen zählt als „vorher“: ist die Bedingung schon erfüllt, sagt es die Antwort — gemeldet wird erst das nächste Umschlagen.
  const u = umschlag(kandidat, wert);
  if (u.gemessen) { kandidat.erfuellt = u.erfuellt; kandidat.seit = jetzt.toISOString(); }
  let ergebnis: AnlegenErgebnis = { ok: true, waechter: kandidat, neu: true, wert };
  await updateJson<WaechterDatei>(waechterSpeicher(bereich, person), cur => {
    const { gueltig, rest } = dateiTeilen(cur, bereich);
    const da = gueltig.find(x => gleicherWaechter(x, kandidat));
    if (da) { ergebnis = { ok: true, waechter: da, neu: false, wert }; return cur ?? { eintraege: [] }; }
    if (gueltig.length >= WAECHTER_GRENZEN.jePersonUndBereich) {
      ergebnis = { ok: false, art: 'grenze', fehler: `Höchstens ${WAECHTER_GRENZEN.jePersonUndBereich} Wächter je Bereich — erst einen löschen.` };
      return cur ?? { eintraege: [] };
    }
    ergebnis = { ok: true, waechter: kandidat, neu: true, wert };
    return { eintraege: [...gueltig, kandidat, ...rest] as Waechter[] };
  });
  return ergebnis;
}

/** Einen eigenen Wächter löschen (nur der eigene Bestand; ein Wächter ist eine Einstellung — kein Papierkorb nötig, er lässt sich neu anlegen). */
export async function waechterLoeschen(person: string, bereich: WaechterBereich, id: string): Promise<boolean> {
  let weg = false;
  await updateJson<WaechterDatei>(waechterSpeicher(bereich, person), cur => {
    const { gueltig, rest } = dateiTeilen(cur, bereich);
    const bleibt = gueltig.filter(x => x.id !== id);
    weg = bleibt.length !== gueltig.length;
    return weg ? { eintraege: [...bleibt, ...rest] as Waechter[] } : (cur ?? { eintraege: [] });
  });
  return weg;
}

// ── Takt ───────────────────────────────────────────────────────────────────

const TAKT_MS = 60 * 60_000;
const LAUF_SCHLUESSEL = '__makeManniWaechter';
const lauf = (): { laeuft: boolean; zuletzt: number } => ((globalThis as Record<string, unknown>)[LAUF_SCHLUESSEL] ??= { laeuft: false, zuletzt: 0 }) as { laeuft: boolean; zuletzt: number };

export interface WaechterBericht { geprueft: number; gemeldet: number; sperre?: string; uebersprungen?: true }

/** Link der Meldung: die Kennzahl im Index des Bereichs (nur feste Wege, keine Werte). */
const linkFuer = (bereich: WaechterBereich, w: Waechter): string =>
  bereich === 'business' ? WEG.business({ ...(w.sicht && w.sicht !== 'gesamt' ? { f: w.sicht } : {}), k: w.kennzahl === 'index' ? undefined : w.kennzahl })
    : WEG.privatIndex('index', w.kennzahl === 'index' ? undefined : w.kennzahl);

/** Wächter EINER Person in EINEM Bereich prüfen — schreibt nur bei einem Zustandswechsel, meldet nur beim Umschlagen. */
export async function waechterPruefenFuer(person: string, bereich: WaechterBereich, jetzt: Date = new Date()): Promise<{ geprueft: number; gemeldet: number }> {
  const liste = await waechterLesen(person, bereich);
  if (!liste.length) return { geprueft: 0, gemeldet: 0 };
  const z = await waechterZugang(person, bereich);
  if (!z.ok) return { geprueft: 0, gemeldet: 0 }; // Zugang verloren → nichts messen, nichts melden, nichts ändern.
  const sichten = [...new Set(liste.map(w => w.sicht ?? 'gesamt'))];
  const werteJe = new Map<string, Record<string, number | null> | null>();
  for (const s of sichten) werteJe.set(s, await werteMessen(person, bereich, s, z.haushalt));
  const melden: Waechter[] = [];
  await updateJson<WaechterDatei>(waechterSpeicher(bereich, person), cur => {
    const { gueltig, rest } = dateiTeilen(cur, bereich);
    melden.length = 0;
    let geaendert = false;
    const eintraege = gueltig.map(w => {
      const werte = werteJe.get(w.sicht ?? 'gesamt');
      if (!werte) return w; // nicht rechenbar → Zustand bleibt
      const u = umschlag(w, werte[w.kennzahl] ?? null);
      if (!u.gemessen || (u.erfuellt === w.erfuellt && !u.melden)) return w;
      geaendert = true;
      const neu: Waechter = { ...w, erfuellt: u.erfuellt, seit: jetzt.toISOString(), ...(u.melden ? { gemeldet: jetzt.toISOString() } : {}) };
      if (u.melden) melden.push(neu);
      return neu;
    });
    return geaendert ? { eintraege: [...eintraege, ...rest] as Waechter[] } : (cur ?? { eintraege: [] });
  });
  if (melden.length) {
    const { melde } = await import('@/lib/meldungen/melden');
    // Für sich selbst gelegt (eigene Erinnerung): ohne `von` — `melde` lehnt nur `von === an` ab.
    for (const w of melden) await melde({ an: person, art: 'zoe', titel: meldungTitel(bereich, w), link: linkFuer(bereich, w), bezug: { art: 'waechter', id: w.id } });
  }
  return { geprueft: liste.length, gemeldet: melden.length };
}

/**
 * Takt-Schritt (app/api/manni/takt/route.ts): höchstens einmal je Stunde, ein Lauf je Prozess. Kein Modell, kein Text Dritter. Not-Aus und
 * eine unlesbare Agenten-Einstellung halten an (fail-closed wie die anderen Manni-Läufe); eine Privat-Instanz prüft nur Privat-Wächter.
 */
export async function waechterImTakt(jetzt: Date = new Date(), erzwingen = false): Promise<WaechterBericht> {
  const l = lauf();
  if (l.laeuft || (!erzwingen && Date.now() - l.zuletzt < TAKT_MS)) return { geprueft: 0, gemeldet: 0, uebersprungen: true };
  l.laeuft = true;
  try {
    const { sperreDerInstanz } = await import('./ausloeser-server');
    const sperre = await sperreDerInstanz();
    if (sperre === 'not-aus' || sperre === 'unlesbar') return { geprueft: 0, gemeldet: 0, sperre };
    const [{ ladeKonten }, { kontenImHaushaltDerInhaber }] = await Promise.all([import('@/lib/zugang/konten'), import('@/lib/zugang/inhaber')]);
    const bereiche: WaechterBereich[] = sperre === 'privat-instanz' ? ['privat'] : ['business', 'privat'];
    let geprueft = 0; let gemeldet = 0;
    for (const k of kontenImHaushaltDerInhaber(await ladeKonten())) {
      for (const b of bereiche) {
        const r = await waechterPruefenFuer(k.speicher, b, jetzt).catch(() => ({ geprueft: 0, gemeldet: 0 }));
        geprueft += r.geprueft; gemeldet += r.gemeldet;
      }
    }
    l.zuletzt = Date.now();
    return { geprueft, gemeldet };
  } finally {
    l.laeuft = false;
  }
}

/** Katalog des Bereichs (für die Liste) — nur Kennung + Name + Einheit. */
export const waechterKatalog = (bereich: WaechterBereich, sicht: Scope = 'gesamt') => katalog(bereich, sicht);
