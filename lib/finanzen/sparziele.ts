// ─── Sparziele zu zweit (28.11., private Instanz) — reine Regeln ────────────────────────────────────────────────────────────────
// Wunsch aus der Klickrunde 28.11.: „Ziele zusammen aufsetzen, sparen etc.“ — ohne Score, ohne Index, ohne Head of Finance.
// Bestand `sparziele--<haushalt>` (nur Privat, lib/finanzen/sparziele-server.ts ist die EINE Schreibstelle).
// Regeln:
//   · Beträge in Euro, auf den Cent (`cent`), nie auf ganze Euro; Eingaben über Grenzen → Fehler (413/400), nie still kürzen.
//   · Stand je Eintrag = `geaendert` (ISO-Zeit des letzten Schreibens). Jede Op auf einen vorhandenen Eintrag trägt ihn — veraltet → 409.
//   · „heute“ nur über `localDay()` (Berliner Tag); Raten rechnen auf ganze Monate bis zum Zieldatum.
// Client-sicher (keine Server-Importe) — die Oberfläche rechnet den Fortschritt mit denselben Funktionen.

import { neueKennung } from '@/lib/kennung';
import { localDay, istKalendertag } from '@/lib/zeit';

export interface Sparziel {
  id: string;
  titel: string;
  /** Zielbetrag in € (Cent-genau, > 0). */
  zielBetrag: number;
  /** Bisher gespart in € (Cent-genau, ≥ 0). */
  bisher: number;
  /** Bis wann (JJJJ-MM-TT). */
  bis?: string;
  /** Geplante Rate im Monat in €. */
  monatlich?: number;
  notiz?: string;
  /** Speichername der Person, die das Ziel angelegt hat. */
  angelegtVon: string;
  angelegt: string;
  /** Zugleich der Stand des Eintrags. */
  geaendert: string;
  erreichtAm?: string;
  archiviert?: boolean;
}

export interface SparzieleBestand { ziele: Sparziel[] }

export const GRENZEN = { titel: 120, notiz: 1000, betrag: 100_000_000, ziele: 200, ops: 50 } as const;
export const SPARZIEL_ID = /^sz-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class SparzielFehler extends Error {
  constructor(message: string, public status: 400 | 404 | 409 | 413 = 400, public id?: string) { super(message); }
}

/** Auf den Cent runden (kaufmännisch, ohne Gleitkomma-Rest wie 0.30000000000000004). */
export const cent = (x: number): number => Math.round((x + Number.EPSILON * Math.sign(x)) * 100) / 100;

/** Betrag lesen: Zahl oder Text („1.500,50“, „1500.5“, „12 €“). Ohne `negativ` nur ≥ 0. */
export function betragLesen(v: unknown, feld: string, opt: { negativ?: boolean; null?: boolean } = {}): number {
  let n: number;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string') {
    let s = v.replace(/[€\s]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    n = s === '' ? NaN : Number(s);
  } else n = NaN;
  if (!Number.isFinite(n)) throw new SparzielFehler(`${feld}: keine gültige Zahl.`);
  if (!opt.negativ && n < 0) throw new SparzielFehler(`${feld}: darf nicht negativ sein.`);
  if (Math.abs(n) > GRENZEN.betrag) throw new SparzielFehler(`${feld}: zu groß (höchstens ${GRENZEN.betrag.toLocaleString('de-DE')} €).`, 413);
  return cent(n);
}

function text(v: unknown, feld: string, max: number, pflicht: boolean): string | undefined {
  if (v === undefined || v === null) { if (pflicht) throw new SparzielFehler(`${feld} fehlt.`); return undefined; }
  if (typeof v !== 'string') throw new SparzielFehler(`${feld}: kein Text.`);
  const t = v.trim();
  if (!t) { if (pflicht) throw new SparzielFehler(`${feld} fehlt.`); return undefined; }
  if (t.length > max) throw new SparzielFehler(`${feld}: höchstens ${max} Zeichen (jetzt ${t.length}).`, 413);
  return t;
}

function datum(v: unknown): string | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  if (!istKalendertag(v)) throw new SparzielFehler('„Bis wann“: kein gültiges Datum (JJJJ-MM-TT).');
  return v;
}

/** Bestand beim Lesen säubern — lässt nichts weg, was die Form trägt; fremde Felder fallen weg. */
export function sparzieleSaeubern(roh: unknown): SparzieleBestand {
  const l = roh && typeof roh === 'object' && Array.isArray((roh as SparzieleBestand).ziele) ? (roh as SparzieleBestand).ziele : [];
  const ziele: Sparziel[] = [];
  for (const z of l) {
    if (!z || typeof z !== 'object' || typeof z.id !== 'string' || typeof z.titel !== 'string') continue;
    const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? cent(x) : undefined);
    const e: Sparziel = {
      id: z.id, titel: z.titel, zielBetrag: num(z.zielBetrag) ?? 0, bisher: num(z.bisher) ?? 0,
      angelegtVon: typeof z.angelegtVon === 'string' ? z.angelegtVon : '', angelegt: String(z.angelegt ?? ''), geaendert: String(z.geaendert ?? z.angelegt ?? ''),
    };
    if (istKalendertag(z.bis)) e.bis = z.bis;
    const m = num(z.monatlich); if (m !== undefined) e.monatlich = m;
    if (typeof z.notiz === 'string' && z.notiz) e.notiz = z.notiz;
    if (typeof z.erreichtAm === 'string' && z.erreichtAm) e.erreichtAm = z.erreichtAm;
    if (z.archiviert === true) e.archiviert = true;
    ziele.push(e);
  }
  return { ziele };
}

// ─── Fortschritt ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface Fortschritt {
  /** 0 … 1 (gekappt). */
  anteil: number;
  /** Was noch fehlt (€, ≥ 0). */
  noch: number;
  erreicht: boolean;
  /** Ganze Monate bis zum Zieldatum (mind. 1), null ohne Datum oder wenn es vorbei ist. */
  monate: number | null;
  /** Nötige Rate je Monat bis zum Datum (€, aufgerundet auf den Cent), null ohne Datum, erreicht oder vorbei. */
  noetigJeMonat: number | null;
  /** Das Datum ist vorbei und das Ziel nicht erreicht. */
  vorbei: boolean;
  /** Mit der geplanten Rate bis zum Datum zu schaffen? null ohne Rate oder Datum. */
  rateReicht: boolean | null;
}

const monatsZahl = (tag: string) => Number(tag.slice(0, 4)) * 12 + Number(tag.slice(5, 7)) - 1;

/** Monate von heute bis zum Zieldatum: Monatsdifferenz, mindestens 1, solange das Datum nicht vorbei ist. */
export function monateBis(bis: string, heute: string): number | null {
  if (bis <= heute) return null;
  return Math.max(1, monatsZahl(bis) - monatsZahl(heute));
}

export function fortschritt(z: Pick<Sparziel, 'zielBetrag' | 'bisher' | 'bis' | 'monatlich'>, heute: string = localDay()): Fortschritt {
  const noch = cent(Math.max(0, z.zielBetrag - z.bisher));
  const erreicht = z.zielBetrag > 0 && noch === 0;
  const anteil = z.zielBetrag > 0 ? Math.max(0, Math.min(1, z.bisher / z.zielBetrag)) : 0;
  const monate = z.bis ? monateBis(z.bis, heute) : null;
  const noetigJeMonat = !erreicht && monate ? Math.ceil(Math.round(noch * 100) / monate) / 100 : null;
  const vorbei = !!z.bis && !erreicht && monate === null;
  const rateReicht = noetigJeMonat !== null && z.monatlich ? z.monatlich >= noetigJeMonat : null;
  return { anteil, noch, erreicht, monate, noetigJeMonat, vorbei, rateReicht };
}

// ─── Operationen ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type SparzielOp =
  | { op: 'anlegen'; id?: string; titel: unknown; zielBetrag: unknown; bisher?: unknown; bis?: unknown; monatlich?: unknown; notiz?: unknown }
  | { op: 'aendern'; id: string; stand: string; felder: { titel?: unknown; zielBetrag?: unknown; bis?: unknown; monatlich?: unknown; notiz?: unknown } }
  | { op: 'einzahlen'; id: string; stand: string; betrag: unknown }
  | { op: 'archivieren'; id: string; stand: string; archiviert?: boolean }
  | { op: 'loeschen'; id: string; stand: string };

const OPS = new Set(['anlegen', 'aendern', 'einzahlen', 'archivieren', 'loeschen']);

/** Ops aus dem Körper prüfen (Form, Anzahl) — Inhalte prüft `sparzieleAnwenden`. */
export function opsLesen(roh: unknown): SparzielOp[] {
  if (!Array.isArray(roh) || !roh.length) throw new SparzielFehler('Keine Änderungen.');
  if (roh.length > GRENZEN.ops) throw new SparzielFehler(`Zu viele Änderungen auf einmal (höchstens ${GRENZEN.ops}).`, 413);
  return roh.map(o => {
    if (!o || typeof o !== 'object' || !OPS.has((o as { op?: string }).op ?? '')) throw new SparzielFehler('Unbekannte Änderung.');
    const x = o as SparzielOp;
    if (x.op !== 'anlegen' && (typeof x.id !== 'string' || typeof x.stand !== 'string')) throw new SparzielFehler('Änderung ohne Kennung oder Stand.');
    return x;
  });
}

/** Erreicht-Vermerk nachziehen: gesetzt beim Erreichen, entfernt, wenn wieder etwas fehlt. */
function erreichtNachziehen(z: Sparziel, jetzt: string): Sparziel {
  const da = z.zielBetrag > 0 && z.bisher >= z.zielBetrag;
  if (da && !z.erreichtAm) return { ...z, erreichtAm: jetzt };
  if (!da && z.erreichtAm) { const r = { ...z }; delete r.erreichtAm; return r; }
  return z;
}

/**
 * Ops nacheinander anwenden (alles oder nichts: wirft `SparzielFehler`, dann bleibt der Bestand unverändert).
 * `anlegen` mit vorhandener Kennung derselben Person = Wiederholung (keine zweite Zeile).
 */
export function sparzieleAnwenden(b: SparzieleBestand, ops: SparzielOp[], person: string, jetzt: string = new Date().toISOString(), kennung: () => string = () => neueKennung('sz')): SparzieleBestand {
  let ziele = [...b.ziele];
  const finde = (id: string, stand: string) => {
    const i = ziele.findIndex(z => z.id === id);
    if (i < 0) throw new SparzielFehler('Dieses Sparziel gibt es nicht (mehr).', 404, id);
    if (ziele[i].geaendert !== stand) throw new SparzielFehler('Inzwischen geändert — bitte den neuen Stand ansehen.', 409, id);
    return i;
  };
  for (const o of ops) {
    if (o.op === 'anlegen') {
      if (o.id !== undefined && (typeof o.id !== 'string' || !SPARZIEL_ID.test(o.id))) throw new SparzielFehler('Ungültige Kennung.');
      if (o.id && ziele.some(z => z.id === o.id)) {
        if (ziele.find(z => z.id === o.id)!.angelegtVon === person) continue; // Wiederholung (Netz, Doppelklick)
        throw new SparzielFehler('Kennung schon vergeben.', 409, o.id);
      }
      if (ziele.length >= GRENZEN.ziele) throw new SparzielFehler(`Höchstens ${GRENZEN.ziele} Sparziele — archivierte bitte löschen.`, 413);
      const zielBetrag = betragLesen(o.zielBetrag, 'Zielbetrag');
      if (zielBetrag <= 0) throw new SparzielFehler('Zielbetrag: bitte mehr als 0 €.');
      const neu: Sparziel = {
        id: o.id ?? kennung(), titel: text(o.titel, 'Titel', GRENZEN.titel, true)!, zielBetrag,
        bisher: o.bisher === undefined || o.bisher === null || o.bisher === '' ? 0 : betragLesen(o.bisher, 'Bisher gespart'),
        angelegtVon: person, angelegt: jetzt, geaendert: jetzt,
      };
      const bis = datum(o.bis); if (bis) neu.bis = bis;
      if (o.monatlich !== undefined && o.monatlich !== null && o.monatlich !== '') neu.monatlich = betragLesen(o.monatlich, 'Rate im Monat');
      const notiz = text(o.notiz, 'Notiz', GRENZEN.notiz, false); if (notiz) neu.notiz = notiz;
      ziele.push(erreichtNachziehen(neu, jetzt));
      continue;
    }
    const i = finde(o.id, o.stand);
    let z: Sparziel = { ...ziele[i] };
    if (o.op === 'loeschen') { ziele = ziele.filter((_, j) => j !== i); continue; }
    if (o.op === 'archivieren') {
      if (o.archiviert === false) delete z.archiviert; else z.archiviert = true;
    } else if (o.op === 'einzahlen') {
      const betrag = betragLesen(o.betrag, 'Betrag', { negativ: true });
      if (betrag === 0) throw new SparzielFehler('Betrag: bitte nicht 0 €.');
      const bisher = cent(z.bisher + betrag);
      if (bisher < 0) throw new SparzielFehler('Mehr entnehmen als gespart geht nicht.');
      if (bisher > GRENZEN.betrag) throw new SparzielFehler('Betrag zu groß.', 413);
      z.bisher = bisher;
    } else if (o.op === 'aendern') {
      const f = o.felder && typeof o.felder === 'object' ? o.felder : {};
      if ('titel' in f) z.titel = text(f.titel, 'Titel', GRENZEN.titel, true)!;
      if ('zielBetrag' in f) { const w = betragLesen(f.zielBetrag, 'Zielbetrag'); if (w <= 0) throw new SparzielFehler('Zielbetrag: bitte mehr als 0 €.'); z.zielBetrag = w; }
      if ('bis' in f) { const d = datum(f.bis); if (d) z.bis = d; else delete z.bis; }
      if ('monatlich' in f) { if (f.monatlich === null || f.monatlich === '') delete z.monatlich; else z.monatlich = betragLesen(f.monatlich, 'Rate im Monat'); }
      if ('notiz' in f) { const n = text(f.notiz, 'Notiz', GRENZEN.notiz, false); if (n) z.notiz = n; else delete z.notiz; }
    }
    z.geaendert = jetzt;
    z = erreichtNachziehen(z, jetzt);
    ziele[i] = z;
  }
  return { ziele };
}

// ─── Konto-Daten (Art. 15 / Konto löschen) ──────────────────────────────────────────────────────────────────────────────────────
/** Ziele, die die Person angelegt hat (Konto-Export). */
export const sparzieleVonPerson = (b: SparzieleBestand, person: string): Sparziel[] => b.ziele.filter(z => z.angelegtVon === person);

/** Konto löschen: die Ziele gehören dem Haushalt und bleiben — nur der Speichername wird „[gelöscht]“. */
export function sparzieleOhnePerson(b: SparzieleBestand, person: string): { bestand: SparzieleBestand; anzahl: number } {
  let anzahl = 0;
  const ziele = b.ziele.map(z => (z.angelegtVon === person ? (anzahl++, { ...z, angelegtVon: '[gelöscht]' }) : z));
  return { bestand: { ziele }, anzahl };
}

/** Euro für die Anzeige („1.234,50 €“). */
export const euro = (x: number): string => `${x.toLocaleString('de-DE', { minimumFractionDigits: Number.isInteger(x) ? 0 : 2, maximumFractionDigits: 2 })} €`;
