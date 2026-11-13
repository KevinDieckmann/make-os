// ─── Brevo — Einstellungen der Instanz (rein, client-sicher, 13.11.2026, Paket A) ────────────────────────────────────────
// Bestand `brevo-einstellungen` (je Instanz, nur der Inhaber schreibt; Server: einstellungen-server.ts). Brevo kennt keine Markierung
// „gewonnen/verloren“ an einer Stufe (belegt: GET /v3/crm/pipeline/details/all liefert nur `stages: [{ id, name }]`,
// https://developers.brevo.com/reference/get-all-pipelines) — deshalb ordnet der Inhaber jede Brevo-Stufe einer unserer Kategorien zu.
// Ohne Zuordnung rechnet keine Kennzahl, die eine Kategorie braucht (null mit Grund) — nie raten.
// Regeln: nie kürzen (über der Grenze → 413), ungültig → 400, Stand (Fingerabdruck) → 409 beim Speichern.

import { istGesellschaftId } from '@/lib/einheiten';

export const BREVO_EINSTELLUNGEN = 'brevo-einstellungen';

export const STUFEN_KATEGORIEN = ['offen', 'erstgespraech', 'sql', 'angebot', 'gewonnen', 'verloren'] as const;
export type StufenKategorie = typeof STUFEN_KATEGORIEN[number];
export const KATEGORIE_NAME: Record<StufenKategorie, string> = {
  offen: 'Offen (vor dem Erstgespräch)', erstgespraech: 'Erstgespräch', sql: 'SQL', angebot: 'Angebot', gewonnen: 'Gewonnen', verloren: 'Verloren',
};
/** Vorgabe-Quote je Kategorie für die gewichtete Pipeline — dieselben Werte wie unsere Stufen SQL (30 %) und Angebot (75 %). */
export const QUOTE_VORGABE: Record<StufenKategorie, number> = { offen: 0, erstgespraech: 0, sql: 30, angebot: 75, gewonnen: 100, verloren: 0 };

export interface StufenZuordnung { kategorie: StufenKategorie; /** Abschlussquote in Prozent (0–100) — leer = Vorgabe der Kategorie. */ quote?: number }

export interface BrevoEinstellungen {
  /** Die Pipeline in Brevo, deren Deals zählen (Kennung aus Brevo). Leer = keine Deal-Kennzahlen. */
  pipelineId?: string;
  /** Brevo-Stufe (Kennung) → unsere Kategorie. */
  stufen: Record<string, StufenZuordnung>;
  /** Name des Attributs am Deal, das die Herkunft trägt (z. B. ein eigenes Feld) — leer = kein Marketing-Anteil. */
  herkunftFeld?: string;
  /** Werte dieses Felds, die als Marketing zählen (Vergleich ohne Groß/klein). */
  marketingWerte: string[];
  /** Task-Typen (Kennung aus Brevo), die als echtes Gespräch zählen — leer = nach dem Titel des Typs (Anruf, Meeting, Lunch). */
  gespraechTypen: string[];
  /** Kennung der Newsletter-Liste in Brevo (für „Newsletter netto“). */
  newsletterListe?: number;
  /** Kennung der Liste, in der Anfragen landen (für „Anfragen · 90 Tage“). */
  anfragenListe?: number;
  /** Welches CRM führt — Vorgabe `make` (bis Kevin umstellt, Paket B). */
  crmQuelle: 'make' | 'brevo';
  /** Brevo-Nutzer (Kennung) → Speichername des Kontos in MAKE OS (Beschäftigtendaten, nur Kennungen). */
  nutzer: Record<string, string>;
  /** Gesellschaft, für die „Projekt starten“ das Mandat vorschlägt (13.11., Paket C — optional; fehlt = „offen“, die Wahl im Klick gewinnt). */
  gesellschaft?: string;
}

export const GRENZEN = { stufen: 60, marketingWerte: 30, gespraechTypen: 20, nutzer: 50, text: 80 } as const;

export const einstellungenLeer = (): BrevoEinstellungen => ({ stufen: {}, marketingWerte: [], gespraechTypen: [], crmQuelle: 'make', nutzer: {} });

/** Fingerabdruck (FNV-1a 32 Bit über die sortierte Form) — der Stand für 409. Rein, ohne Node-Krypto. */
export function einstellungenStand(e: BrevoEinstellungen): string {
  const s = JSON.stringify(ordnen(e));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `b${h.toString(36)}`;
}
function ordnen(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(ordnen);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v as object).sort().map(k => [k, ordnen((v as Record<string, unknown>)[k])]));
  return v;
}

export type Pruefung = { ok: true; wert: BrevoEinstellungen } | { ok: false; status: 400 | 413; fehler: string };

const KENNUNG = /^[A-Za-z0-9_.:@-]{1,80}$/;
const SPEICHER = /^[a-z0-9][a-z0-9-]{0,40}$/;
const FELD = /^[A-Za-z0-9_.-]{1,80}$/;
const fehl = (fehler: string, status: 400 | 413 = 400): Pruefung => ({ ok: false, status, fehler });
const listenNr = (v: unknown): number | undefined | null => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  return Number.isInteger(n) && n > 0 && n < 1e9 ? n : null;
};

/**
 * Prüfen und säubern (Schreibweg). Nie kürzen: zu viele Einträge → 413, Ungültiges → 400 mit Satz. Leere Felder fallen weg.
 * `konten` (optional): erlaubte Speichernamen für die Nutzer-Zuordnung — unbekannt → 400.
 */
export function einstellungenPruefen(roh: unknown, konten?: readonly string[]): Pruefung {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return fehl('Einstellungen fehlen.');
  const r = roh as Record<string, unknown>;
  const e = einstellungenLeer();

  if (r.pipelineId !== undefined && r.pipelineId !== null && r.pipelineId !== '') {
    if (typeof r.pipelineId !== 'string' || !KENNUNG.test(r.pipelineId.trim())) return fehl('Pipeline-Kennung ungültig.');
    e.pipelineId = r.pipelineId.trim();
  }

  const st = r.stufen ?? {};
  if (typeof st !== 'object' || Array.isArray(st)) return fehl('Stufen-Zuordnung ungültig.');
  const stEintraege = Object.entries(st as Record<string, unknown>);
  if (stEintraege.length > GRENZEN.stufen) return fehl(`Höchstens ${GRENZEN.stufen} Stufen — nichts gespeichert.`, 413);
  for (const [id, z] of stEintraege) {
    if (!KENNUNG.test(id)) return fehl('Stufen-Kennung ungültig.');
    if (!z || typeof z !== 'object') return fehl('Stufen-Zuordnung ungültig.');
    const zz = z as Record<string, unknown>;
    if (!STUFEN_KATEGORIEN.includes(zz.kategorie as StufenKategorie)) return fehl('Unbekannte Kategorie einer Stufe.');
    const eintrag: StufenZuordnung = { kategorie: zz.kategorie as StufenKategorie };
    if (zz.quote !== undefined && zz.quote !== null && zz.quote !== '') {
      const q = Number(zz.quote);
      if (!Number.isFinite(q) || q < 0 || q > 100) return fehl('Abschlussquote muss zwischen 0 und 100 liegen.');
      eintrag.quote = Math.round(q * 10) / 10;
    }
    e.stufen[id] = eintrag;
  }

  if (r.herkunftFeld !== undefined && r.herkunftFeld !== null && r.herkunftFeld !== '') {
    if (typeof r.herkunftFeld !== 'string' || !FELD.test(r.herkunftFeld.trim())) return fehl('Name des Herkunfts-Felds ungültig (Buchstaben, Ziffern, _ . -).');
    e.herkunftFeld = r.herkunftFeld.trim();
  }

  for (const [schluessel, max] of [['marketingWerte', GRENZEN.marketingWerte], ['gespraechTypen', GRENZEN.gespraechTypen]] as const) {
    const l = r[schluessel] ?? [];
    if (!Array.isArray(l)) return fehl(`${schluessel} muss eine Liste sein.`);
    if (l.length > max) return fehl(`Höchstens ${max} Einträge in ${schluessel} — nichts gespeichert.`, 413);
    const sauber: string[] = [];
    for (const x of l) {
      if (typeof x !== 'string') return fehl(`Ungültiger Eintrag in ${schluessel}.`);
      const t = x.normalize('NFC').trim();
      if (!t) continue;
      if (t.length > GRENZEN.text) return fehl(`Eintrag in ${schluessel} zu lang (höchstens ${GRENZEN.text} Zeichen) — nichts gespeichert.`, 413);
      if (/[\u0000-\u001f]/.test(t)) return fehl(`Ungültiger Eintrag in ${schluessel}.`);
      if (schluessel === 'gespraechTypen' && !KENNUNG.test(t)) return fehl('Task-Typ-Kennung ungültig.');
      if (!sauber.includes(t)) sauber.push(t);
    }
    e[schluessel] = sauber;
  }

  for (const schluessel of ['newsletterListe', 'anfragenListe'] as const) {
    const n = listenNr(r[schluessel]);
    if (n === null) return fehl('Listen-Kennung muss eine positive ganze Zahl sein.');
    if (n !== undefined) e[schluessel] = n;
  }

  if (r.crmQuelle !== undefined) {
    if (r.crmQuelle !== 'make' && r.crmQuelle !== 'brevo') return fehl('CRM-Quelle ist „make“ oder „brevo“.');
    e.crmQuelle = r.crmQuelle;
  }

  const nu = r.nutzer ?? {};
  if (typeof nu !== 'object' || Array.isArray(nu)) return fehl('Nutzer-Zuordnung ungültig.');
  const nuEintraege = Object.entries(nu as Record<string, unknown>);
  if (nuEintraege.length > GRENZEN.nutzer) return fehl(`Höchstens ${GRENZEN.nutzer} Nutzer — nichts gespeichert.`, 413);
  for (const [id, sp] of nuEintraege) {
    if (!KENNUNG.test(id)) return fehl('Brevo-Nutzer-Kennung ungültig.');
    if (typeof sp !== 'string' || !SPEICHER.test(sp)) return fehl('Konto der Nutzer-Zuordnung ungültig.');
    if (konten && !konten.includes(sp)) return fehl('Die Nutzer-Zuordnung nennt ein Konto, das es nicht gibt.');
    e.nutzer[id] = sp;
  }
  if (r.gesellschaft !== undefined && r.gesellschaft !== null && r.gesellschaft !== '' && r.gesellschaft !== 'offen') {
    if (!istGesellschaftId(r.gesellschaft)) return fehl('Gesellschaft für „Projekt starten“ ungültig.');
    e.gesellschaft = r.gesellschaft;
  }
  return { ok: true, wert: e };
}

/** Einen gespeicherten (evtl. älteren oder beschädigten) Bestand lesen — Unbekanntes fällt auf die Vorgabe zurück. */
export function einstellungenLesen(roh: unknown): BrevoEinstellungen {
  const p = einstellungenPruefen(roh);
  return p.ok ? p.wert : einstellungenLeer();
}

/** Die wirksame Quote einer Brevo-Stufe in Prozent (Zuordnung, sonst Vorgabe der Kategorie); unbekannte Stufe → null. */
export function quoteVon(e: BrevoEinstellungen, stufe: string): number | null {
  const z = e.stufen[stufe];
  if (!z) return null;
  return z.quote ?? QUOTE_VORGABE[z.kategorie];
}

/** Gibt es mindestens eine Stufe dieser Kategorie? */
export const hatKategorie = (e: BrevoEinstellungen, k: StufenKategorie): boolean => Object.values(e.stufen).some(z => z.kategorie === k);

/** Konto gelöscht: Zuordnungen „Brevo-Nutzer → dieses Konto“ fallen weg (Konto löschen, lib/datenschutz/konto-daten.ts). Rein. */
export function einstellungenOhneKonto(e: BrevoEinstellungen, speicher: string): { neu: BrevoEinstellungen; n: number } {
  const bleibt = Object.entries(e.nutzer).filter(([, sp]) => sp !== speicher);
  const n = Object.keys(e.nutzer).length - bleibt.length;
  return { neu: n ? { ...e, nutzer: Object.fromEntries(bleibt) } : e, n };
}
