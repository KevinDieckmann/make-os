// ─── MAKE OS — Manni' Protokoll ────────────────────────────────────────────
// Baustein 1 (07.09.). Jede Werkzeug-Ausführung wird hier festgehalten: was
// Manni getan hat, womit, was dabei herauskam — und wie man es zurücknimmt.
//
// Der Grund steht im Bauplan: ohne Protokoll kann niemand nachvollziehen
// noch zurücknehmen. Und ohne die Rücknahme-Beschreibung, die beim Ausführen
// entsteht, kann man sie später nicht mehr rekonstruieren — der alte Wert ist
// dann längst überschrieben.

//
// 29.09. (B1): Die Liste hier bleibt eine Arbeitsliste (GRENZE Einträge, Rücknahme). Jede Ausführung geht in derselben
// Sperre zuerst dauerhaft nach `zoe-entscheidungen--<haushalt>--<JJJJ-MM>` (lib/manni/entscheidungen.ts, nur Feldnamen,
// nie Werte); gekürzt wird nur, was dort steht (`dauerhaft`) — Altbestand wird vor dem Kürzen nachgetragen, scheitert
// das, bleibt er stehen. Nie still.

//
// 29.09. (Paket D-B #93): Ins Protokoll kommt NICHT mehr die volle Eingabe (Gesprächsnotizen, Beträge, Texte), sondern
// nur, was eine Wirkung wiederfindbar macht: die Feldnamen (`felder`) und Kennungen (`eingabeKurz` — Kontakt-Kennungen
// als Fingerabdruck). Das Ergebnis höchstens 300 Zeichen. Die Rücknahme (alter Wert für „zurück“) bleibt — sie gehört zu
// Finanzen/Fokus/Zielen des Haushalts. Frist 90 Tage (Löschklasse „zoe-arbeitslisten“, `protokollFrist`), Art. 15/17 über
// lib/crm/person-bestaende.ts.

import { loadJson, updateJson, updateJsonAsync } from '@/lib/store/local-db';
import { localDay, tagVon } from '@/lib/zeit';
import { protokollKennung } from '@/lib/store/aenderungsprotokoll';
import { ausfuehrungEintrag, haltFest } from './entscheidungen';
import type { Risiko } from './register';
import type { Person } from './raum';
import { neueKennung } from '@/lib/kennung';
import { PROTOKOLL, ablageName, ablagenAlle, ablageFaecherFuerSicht, fachAus } from './ablagen';
import type { Bereich } from './bereich';

// 18.12. (Audit „Firma und Privat getrennt — auch in der Datenhaltung“): neue Einträge liegen je Haushalt (der Person, ohne Person der des
// Inhabers) und Bereich der Werkzeug-Gruppe (`bereichAusGruppe`, die EINE Regel der Verträge) in `zoe-protokoll--<haushalt>--business|privat|unklar`
// (lib/manni/ablagen.ts). Der Altbestand `zoe-protokoll` wird nur noch gelesen; „zurückgenommen“ und die Frist ändern einen Eintrag dort, wo er liegt.
// Die Grenze gilt je Fach.

/** Wie man eine Wirkung wieder aufhebt — als erneuter Werkzeug-Aufruf. */
export interface Ruecknahme {
  werkzeug: string;
  eingabe: Record<string, unknown>;
  /** Was passiert, wenn die Person darauf klickt. Ein Satz. */
  text: string;
}

export interface Eintrag {
  id: string;
  zeit: string;
  tag: string;
  werkzeug: string;
  gruppe: string;
  risiko: Risiko;
  /** Seit 29.09. nur Kennungen (`eingabeKurz`) — nie Texte, Beträge oder Notizen. */
  eingabe: Record<string, unknown>;
  /** Namen der Eingabe-Felder (29.09.). */
  felder?: string[];
  ergebnis: string;
  ok: boolean;
  /** Direkt von Manni ausgeführt, oder nach deiner Freigabe aus dem Stapel. */
  quelle: 'zoe' | 'stapel';
  /** Für wen gehandelt wurde. Seit 07.09. trägt jede Wirkung das mit — ohne
   *  das ließe sich später nicht sagen, wessen Zahl da geändert wurde. */
  person?: Person;
  ruecknahme?: Ruecknahme | null;
  /** Gesetzt, sobald zurückgenommen — dann ist die Rücknahme verbraucht. */
  zurueckgenommenAm?: string;
  /** Steht dauerhaft in `zoe-entscheidungen` (29.09.) — erst dann darf die Arbeitsliste ihn kürzen. */
  dauerhaft?: true;
}

interface Stand { eintraege: Eintrag[] }

/** So viele Einträge bleiben stehen (Arbeitsliste) — Älteres steht dauerhaft in `zoe-entscheidungen`. */
const GRENZE = 500;

/** Sieht der Wert wie eine Kennung aus (c-…, ch-…, v-…, fu-…)? Nur solche bleiben im Protokoll. */
const KENNUNG = /^[a-z]{1,4}[-_][A-Za-z0-9][A-Za-z0-9._@+-]{1,120}$/;
const ID_FELD = /(^id$|_id$|Id$|_ids$|Ids$)/;
/**
 * Eingabe fürs Protokoll (rein): nur Felder, die Kennungen tragen (Feldname auf -id/-Id oder Wert in Kennungsform),
 * Kontakt-Kennungen als Fingerabdruck (`protokollKennung`). Alles andere fällt weg — die Feldnamen stehen in `felder`.
 */
export function eingabeKurz(eingabe: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const raus: Record<string, unknown> = {};
  const kennung = (v: unknown) => (typeof v === 'string' && v.length <= 160 && !/\s/.test(v) && KENNUNG.test(v) ? protokollKennung(v) : null);
  for (const [k, v] of Object.entries(eingabe ?? {})) {
    if (!ID_FELD.test(k) && !(typeof v === 'string' && KENNUNG.test(v) && /^c-/.test(v))) continue;
    if (Array.isArray(v)) { const l = v.map(kennung).filter((x): x is string => !!x); if (l.length) raus[k.slice(0, 40)] = l.slice(0, 50); continue; }
    const x = kennung(v);
    if (x) raus[k.slice(0, 40)] = x;
  }
  return raus;
}

export async function notiere(e: Omit<Eintrag, 'id' | 'zeit' | 'tag'>): Promise<Eintrag> {
  const eintrag: Eintrag = {
    ...e,
    eingabe: eingabeKurz(e.eingabe),
    felder: e.felder ?? Object.keys(e.eingabe ?? {}).slice(0, 40).map(k => k.slice(0, 40)),
    ergebnis: String(e.ergebnis ?? '').slice(0, 300),
    id: neueKennung('p'), // Paket D-C: zufällig, ohne Zeitanteil (lib/kennung.ts)
    zeit: new Date().toISOString(),
    tag: localDay(),
  };
  const { haushaltFuer } = await import('./entscheidungen');
  const { bereichAusGruppe } = await import('@/lib/werkzeuge/register');
  const b = bereichAusGruppe(eintrag.gruppe);
  const ziel = ablageName(PROTOKOLL, await haushaltFuer(eintrag.person), fachAus(PROTOKOLL, b === 'beide' ? null : b));
  await updateJsonAsync<Stand>(ziel, async current => {
    try { await haltFest([ausfuehrungEintrag(eintrag)]); eintrag.dauerhaft = true; }
    catch (err) { console.error('[zoe-protokoll] nicht dauerhaft festgehalten (wird vor dem Kürzen nachgetragen):', err instanceof Error ? err.message : err); }
    const liste = [eintrag, ...(current?.eintraege ?? [])];
    if (liste.length <= GRENZE) return { eintraege: liste };
    const ueber = liste.slice(GRENZE);
    const nach = ueber.filter(x => !x.dauerhaft);
    if (nach.length) {
      try { await haltFest(nach.map(x => ausfuehrungEintrag(x, true))); }
      catch (err) {
        console.error('[zoe-protokoll] Nachtragen vor dem Kürzen fehlgeschlagen — nichts gekürzt:', err instanceof Error ? err.message : err);
        return { eintraege: [...liste.slice(0, GRENZE), ...nach] };
      }
    }
    return { eintraege: liste.slice(0, GRENZE) };
  });
  return eintrag;
}

/** Alle Bestände (Fächer + Altbestand) — Systemsicht, Fristen, Art. 15/17. */
async function alleBestaende(): Promise<string[]> {
  return [...(await ablagenAlle(PROTOKOLL)), PROTOKOLL.basis];
}

/** Bestände, die ein Leser öffnet: mit Person nur die Fächer ihres Haushalts in ihrer Sicht (+ Altbestand), ohne Person alle. */
async function bestaendeFuer(opt: { person?: string | null; space?: Bereich | null }): Promise<string[]> {
  if (!opt.person) return alleBestaende();
  const { haushaltFuer } = await import('./entscheidungen');
  const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
  // Fail-closed (Sicherheitsprüfung 19.12., c4): kann die Konto-Sicht nicht gelesen werden, öffnet der Leser das Privat-Fach NICHT — vorher machte
  // `.catch(() => null)` daraus „nicht nur Business“ = Privat frei.
  const privat = await kontoSicht(opt.person).then(k => !!k && !k.nurBusiness, () => false);
  const h = await haushaltFuer(opt.person);
  return [...ablageFaecherFuerSicht(PROTOKOLL, opt.space ?? null, privat).map(f => ablageName(PROTOKOLL, h, f)), PROTOKOLL.basis];
}

async function liesBestaende(namen: readonly string[]): Promise<Eintrag[]> {
  const l: Eintrag[] = [];
  for (const n of namen) l.push(...((await loadJson<Stand>(n))?.eintraege ?? []));
  return l.sort((a, b) => (a.zeit < b.zeit ? 1 : a.zeit > b.zeit ? -1 : 0));
}

/** Neueste zuerst. Mit `person` nur die Fächer ihres Haushalts und ihrer Sicht (`space`) — nie das Fach des anderen Bereichs. */
export async function lies(anzahl = 60, opt: { person?: string | null; space?: Bereich | null } = {}): Promise<Eintrag[]> {
  return (await liesBestaende(await bestaendeFuer(opt))).slice(0, Math.max(1, Math.min(GRENZE, anzahl)));
}

/**
 * Einen Eintrag finden. Mit `person` (19.12., Härtung b) NUR in den Fächern ihres Haushalts und ihrer Sicht (+ Altbestand) — dieselbe Regel wie
 * `lies`; vorher durchsuchte die Rücknahme ALLE Haushalte und beide Bereiche (eine bekannte Kennung reichte). Ohne Person (Systemlauf) alle.
 */
export async function eintrag(id: string, opt: { person?: string | null; space?: Bereich | null } = {}): Promise<Eintrag | null> {
  return (await liesBestaende(await bestaendeFuer(opt))).find(x => x.id === id) ?? null;
}

/** Nach erfolgreicher Rücknahme: den Eintrag stempeln, damit es kein zweites
 *  Mal geht. Zweimal zurücknehmen würde sonst den alten Wert erneut setzen. */
export async function stempleZurueckgenommen(id: string): Promise<void> {
  for (const n of await alleBestaende()) {
    if (!((await loadJson<Stand>(n))?.eintraege ?? []).some(x => x.id === id)) continue;
    await updateJson<Stand>(n, current => {
      const liste = current?.eintraege ?? [];
      return { eintraege: liste.map(x => x.id === id ? { ...x, zurueckgenommenAm: new Date().toISOString() } : x) };
    });
  }
}

/**
 * Frist (29.09., Löschklasse „zoe-arbeitslisten“, 90 Tage): Einträge vor `grenze` (Tag) fallen weg — nur, was dauerhaft
 * in zoe-entscheidungen steht; Altbestand wird vorher nachgetragen, scheitert das, bleibt er stehen. Liefert die Zahl.
 */
export async function protokollFrist(grenze: string): Promise<number> {
  let n = 0;
  for (const name of await alleBestaende()) n += await fristIn(name, grenze);
  return n;
}

async function fristIn(name: string, grenze: string): Promise<number> {
  if ((await loadJson<Stand>(name)) === null) return 0;
  let n = 0;
  await updateJsonAsync<Stand>(name, async current => {
    const liste = current?.eintraege ?? [];
    const alt = liste.filter(x => (x.tag || (x.zeit ? tagVon(x.zeit) : '')) < grenze);
    if (!alt.length) return current as Stand;
    const nach = alt.filter(x => !x.dauerhaft);
    if (nach.length) {
      try { await haltFest(nach.map(x => ausfuehrungEintrag(x, true))); }
      catch (err) { console.error('[zoe-protokoll] Frist: Nachtragen fehlgeschlagen — nichts gekürzt:', err instanceof Error ? err.message : err); return current as Stand; }
    }
    const weg = new Set(alt.map(x => x.id));
    n = weg.size;
    return { eintraege: liste.filter(x => !weg.has(x.id)) };
  });
  return n;
}
