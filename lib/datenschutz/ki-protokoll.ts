// ─── KI-Protokoll nach Kategorien (05.10., DSGVO-Paket „KI, Gesundheit, Telegram“) ───────────────────────────────────
// Je Modell-Aufruf eine Zeile NUR mit Metadaten — wann, welcher Lauf/Zweck, für welche Person, welche Datenkategorien
// (crm, gesundheit, kalender …), wie viele Datensätze, ob pseudonymisiert, ob gesperrt. NIE Inhalte: kein Prompt, keine
// Antwort, keine Namen, keine Kennungen Dritter (Wächter tests/ki-datenschutz.test.ts „KI-Protokoll ohne Inhalte“).
//
// Wozu: Rechenschaft (Art. 5 Abs. 2), Art. 15 Abs. 1 lit. c („an welche Empfänger gingen meine Daten“ — seit 09.10. je Anbieter aus
// dem Feld `anbieter`; Zeilen ohne Feld = Anthropic direkt), Art. 30 (Verzeichnis), Prüfung der Schalter.
// Seit 09.10. (Paket 6a, Anbieter-Tor) zusätzlich je Zeile Anbieter, Fähigkeit, Region, Datenschutzstufe, Token-Mengen und Kosten —
// Feldnamen angelehnt an die OpenTelemetry-Semantik für GenAI (`otelAttribute`: gen_ai.provider.name, gen_ai.operation.name,
// gen_ai.request.model, gen_ai.usage.input_tokens/output_tokens), weiterhin NIE Inhalte. Einsehbar unter System › Datenschutz (je Person die eigenen
// Zeilen; der Inhaber zusätzlich die Systemläufe ohne Person).
//
// Ablage seit E3 (09.10., „Gesprächs-Ablage teilen“): TAGESdateien `ki-protokoll--JJJJ-MM-TT` (Berliner Tag, verschlüsselt wie alle Bestände)
// — vorher schrieb jeder Aufruf die ganze Monatsdatei (bis 60.000 Zeilen, quadratisch). Gelesen wird ein Monat aus seinen Tagesdateien UND der
// alten Monatsdatei `ki-protokoll--JJJJ-MM` (Altbestand, nur noch gelesen). Aufbewahrung 12 Monate: einmal am Tag werden Tagesdateien älter als
// die Aufbewahrung entfernt (samt Tagessicherungen; sie tragen nur Metadaten) und alte Monatsdateien geleert (Marke `bereinigt`, wie bisher).
// Keine Hash-Kette (nicht in MONATS_FAMILIEN/ROLLENDE_FAMILIEN von lib/store/protokoll-kette.ts) — das Protokoll ist Rechenschaft, kein Beweis.
// Geschrieben wird an EINER Stelle: `askText` in lib/anthropic.ts. Ein Fehler beim Protokollieren verhindert nie eine Antwort.

import { promises as fs } from 'fs';
import { bestandEntfernen, datenOrdner, loadJson, updateJson } from '@/lib/store/local-db';
import { KI_KATEGORIEN, type KiKategorie } from './ki-einstellungen';
import type { KiLauf } from './ki-lauf';
import { istAnbieterId, STUFEN_REIHE, FAEHIGKEITEN, type AnbieterId, type DatenschutzStufe, type Faehigkeit } from '@/lib/ki/anbieter';

export const KI_PROTOKOLL_PRAEFIX = 'ki-protokoll';
export const KI_PROTOKOLL_MONATE = 12;
/** Höchstens so viele Zeilen je Monat (Altbestand Monatsdatei) — darüber zählt nur noch `ueberlauf` (nie still). */
export const KI_PROTOKOLL_MAX = 60_000;
/** Höchstens so viele Zeilen je Tag (E3) — darüber zählt nur noch `ueberlauf` (nie still). */
export const KI_PROTOKOLL_TAG_MAX = 20_000;
/**
 * Empfänger der Modell-Aufrufe über Anthropic direkt (Art. 15 Abs. 1 lit. c, Art. 13 Abs. 1 lit. e/f). Korrigiert 09.10. (Kevin 08.10.:
 * „Register korrigieren (SCC statt DPF)“): Anthropic steht nicht auf der DPF-Liste; das Data Processing Addendum mit Standardvertragsklauseln
 * gilt automatisch, EU-Vertragspartner ist Anthropic Ireland (research/agenten/MODELLE.md 2.1, A4–A7). Hinweis, keine Rechtsberatung.
 */
export const KI_EMPFAENGER = 'Anthropic Ireland, Ltd. (Vertragspartner in der EU) / Anthropic PBC, San Francisco (USA) — KI-Modell (Drittland; Standardvertragsklauseln)';
/** Empfänger je Zugang des Anbieter-Tors (lib/ki/anbieter.ts) — für Auskunft und Protokoll-Zusammenfassung. */
export const KI_EMPFAENGER_JE_ANBIETER: Record<AnbieterId, string> = {
  anthropic: KI_EMPFAENGER,
  'anthropic-vertex-eu': 'Google Cloud (Vertex AI, Region EU) — Claude-Modell von Anthropic, verarbeitet in der EU (Auftragsverarbeiter; Cloud Data Processing Addendum)',
  'google-vertex': 'Google Cloud (Vertex AI, global bzw. USA) — Bilder, Video, Tiefenbericht (Drittland; Data Privacy Framework und Standardvertragsklauseln)',
  mistral: 'Mistral AI, Paris (EU) — Transkription (kein Drittland)',
};

export interface KiProtokollEintrag {
  /** Zeitpunkt (ISO). */
  at: string;
  /** Zweck/Funktion („zoe-gespraech“, „tageslauf“, „heads-sales“ …) — Kennwort, kein Text. */
  zweck: string;
  lauf: KiLauf;
  person: string | null;
  kategorien: KiKategorie[];
  /** Anzahl Datensätze (wenn der Aufrufer sie kennt). */
  anzahl?: number;
  /** Ersetzte Namen (Pseudonymisierung) — nur die Zahl. */
  pseudonym?: number;
  websuche?: boolean;
  modell: string;
  ergebnis: 'ok' | 'fehler' | 'gesperrt';
  /** Grund einer Sperre (Kennwort, z. B. `hintergrund-aus`, `einwilligung-gesundheit`, `bereich-crm`). */
  grund?: string;
  /** Zugang (seit 09.10.; fehlt = Anthropic direkt — Altbestand). */
  anbieter?: AnbieterId;
  /** Was der Aufruf tat (fehlt = Text). */
  faehigkeit?: Faehigkeit;
  /** Region und Datenschutzstufe des Zugangs zum Zeitpunkt des Aufrufs. */
  region?: string;
  stufe?: DatenschutzStufe;
  /** Token-Mengen (nur Zahlen) und geschätzte Kosten in Euro-Cent. */
  tokenEin?: number;
  tokenAus?: number;
  kostenCent?: number;
  /**
   * Lauf-Spur (10.10., Paket V1): Kennung des Abschnitts (`spur`) und der Kette (`kette`), zu denen dieser Aufruf gehört — nur Kennungen
   * `lauf-<uuid>` (lib/agenten/spur.ts). Damit lässt sich jeder Aufruf einer Kette Manni → Head → Mitarbeiter zuordnen.
   */
  spur?: string;
  kette?: string;
}
export interface KiProtokollDatei { eintraege: KiProtokollEintrag[]; ueberlauf?: number; bereinigt?: { am: string; eintraege: number; grund: string } }

const PERSON = /^[a-z0-9-]{1,40}$/;
const KENNWORT = /^[a-z0-9][a-z0-9:_.-]{0,59}$/i;
const LAUF_ID = /^lauf-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Monat (Berlin) als JJJJ-MM. */
export function monatVon(d = new Date()): string {
  const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit' }).formatToParts(d);
  return `${t.find(x => x.type === 'year')!.value}-${t.find(x => x.type === 'month')!.value}`;
}
/** Tag (Berlin) als JJJJ-MM-TT. */
export function tagVon(d = new Date()): string {
  const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  return `${t.find(x => x.type === 'year')!.value}-${t.find(x => x.type === 'month')!.value}-${t.find(x => x.type === 'day')!.value}`;
}
/** Alte Monatsdatei (Altbestand bis E3, nur noch gelesen und bereinigt). */
export function protokollMonatName(monat: string): string {
  if (!/^\d{4}-\d{2}$/.test(monat)) throw new Error(`[ki-protokoll] Monat ungültig: ${monat}`);
  return `ki-protokoll--${monat}`;
}
/** Tagesdatei (seit E3, 09.10.) — hierhin schreibt jeder Aufruf. */
export function protokollTagName(tag: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tag)) throw new Error(`[ki-protokoll] Tag ungültig: ${tag}`);
  return `ki-protokoll--${tag}`;
}
const TAG_DATEI = /^ki-protokoll--(\d{4}-\d{2})-(\d{2})\.json$/;
/** Die vorhandenen Tagesdateien (Name ohne `.json`) je Monat — EIN Blick in den Datenordner je Lesen. */
async function tagesDateien(): Promise<Map<string, string[]>> {
  const je = new Map<string, string[]>();
  for (const d of await fs.readdir(datenOrdner()).catch(() => [] as string[])) {
    const m = TAG_DATEI.exec(d);
    if (!m) continue;
    const l = je.get(m[1]) ?? [];
    l.push(d.slice(0, -5));
    je.set(m[1], l);
  }
  for (const l of je.values()) l.sort();
  return je;
}
/** Alle Zeilen der angegebenen Monate: Tagesdateien + alte Monatsdatei. */
async function zeilenDerMonate(monate: readonly string[]): Promise<KiProtokollEintrag[]> {
  const tage = await tagesDateien();
  const raus: KiProtokollEintrag[] = [];
  for (const m of monate) {
    for (const name of [protokollMonatName(m), ...(tage.get(m) ?? [])]) {
      const d = await loadJson<KiProtokollDatei>(name).catch(() => null);
      raus.push(...(d?.eintraege ?? []));
    }
  }
  return raus;
}
/** Die letzten n Monate (neuester zuerst). */
export function letzteMonate(n: number, d = new Date()): string[] {
  const [j, m] = monatVon(d).split('-').map(Number);
  return Array.from({ length: n }, (_, i) => { const x = new Date(Date.UTC(j, m - 1 - i, 15)); return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`; });
}

/**
 * Eine Zeile säubern (rein): nur bekannte Felder, Kennwörter statt Text — was wie Inhalt aussieht, fällt weg.
 * Damit kann auch ein Aufrufer, der versehentlich Text als „zweck“ übergibt, nichts Inhaltliches hineinschreiben.
 */
export function eintragSaeubern(e: Omit<KiProtokollEintrag, 'at'> & { at?: string }): KiProtokollEintrag {
  const zweck = typeof e.zweck === 'string' && KENNWORT.test(e.zweck) ? e.zweck : 'unbenannt';
  const kategorien = Array.from(new Set((e.kategorien ?? []).filter(k => (KI_KATEGORIEN as readonly string[]).includes(k)))) as KiKategorie[];
  const zahl = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), 1_000_000) : undefined);
  const anzahl = zahl(e.anzahl), pseudonym = zahl(e.pseudonym);
  return {
    at: typeof e.at === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(e.at) ? e.at : new Date().toISOString(),
    zweck,
    lauf: e.lauf === 'gespraech' || e.lauf === 'hintergrund' ? e.lauf : 'aufruf',
    person: typeof e.person === 'string' && PERSON.test(e.person) ? e.person : null,
    kategorien: kategorien.length ? kategorien : ['allgemein'],
    ...(anzahl !== undefined ? { anzahl } : {}),
    ...(pseudonym ? { pseudonym } : {}),
    ...(e.websuche ? { websuche: true } : {}),
    modell: typeof e.modell === 'string' && KENNWORT.test(e.modell) ? e.modell : 'unbekannt',
    ergebnis: e.ergebnis === 'gesperrt' || e.ergebnis === 'fehler' ? e.ergebnis : 'ok',
    ...(typeof e.grund === 'string' && KENNWORT.test(e.grund) ? { grund: e.grund } : {}),
    ...(istAnbieterId(e.anbieter) ? { anbieter: e.anbieter } : {}),
    ...(typeof e.faehigkeit === 'string' && (FAEHIGKEITEN as readonly string[]).includes(e.faehigkeit) && e.faehigkeit !== 'text' ? { faehigkeit: e.faehigkeit } : {}),
    ...(typeof e.region === 'string' && /^[A-Za-z0-9 ,./()-]{1,60}$/.test(e.region) ? { region: e.region } : {}),
    ...(typeof e.stufe === 'string' && (STUFEN_REIHE as readonly string[]).includes(e.stufe) ? { stufe: e.stufe } : {}),
    ...(zahl(e.tokenEin) !== undefined ? { tokenEin: zahl(e.tokenEin) } : {}),
    ...(zahl(e.tokenAus) !== undefined ? { tokenAus: zahl(e.tokenAus) } : {}),
    ...(zahl(e.kostenCent) !== undefined ? { kostenCent: zahl(e.kostenCent) } : {}),
    ...(typeof e.spur === 'string' && LAUF_ID.test(e.spur) ? { spur: e.spur } : {}),
    ...(typeof e.kette === 'string' && LAUF_ID.test(e.kette) ? { kette: e.kette } : {}),
  };
}

/** Anbieter einer Zeile — Altbestand ohne Feld = Anthropic direkt. */
export const anbieterDerZeile = (z: Pick<KiProtokollEintrag, 'anbieter'>): AnbieterId => z.anbieter ?? 'anthropic';

/**
 * Die Zeile als Attribute nach der OpenTelemetry-Semantik für GenAI (für einen Export ins Lauf-Protokoll; rein). Nur Metadaten —
 * dieselben Felder wie die Zeile, nur anders benannt.
 */
export function otelAttribute(z: KiProtokollEintrag): Record<string, string | number | boolean> {
  const op: Record<Faehigkeit, string> = { text: 'chat', bild: 'generate_content', video: 'generate_content', transkript: 'generate_content', tiefenbericht: 'invoke_agent' };
  return {
    'gen_ai.provider.name': anbieterDerZeile(z),
    'gen_ai.operation.name': op[z.faehigkeit ?? 'text'],
    'gen_ai.request.model': z.modell,
    ...(z.tokenEin !== undefined ? { 'gen_ai.usage.input_tokens': z.tokenEin } : {}),
    ...(z.tokenAus !== undefined ? { 'gen_ai.usage.output_tokens': z.tokenAus } : {}),
    'make.zweck': z.zweck, 'make.lauf': z.lauf, 'make.ergebnis': z.ergebnis, 'make.kategorien': z.kategorien.join(','),
    ...(z.grund ? { 'make.grund': z.grund } : {}),
    ...(z.stufe ? { 'make.stufe': z.stufe } : {}),
    ...(z.kostenCent !== undefined ? { 'make.kosten_eurocent': z.kostenCent } : {}),
  };
}

let bereinigtAm = '';

/**
 * Aufbewahrung (einmal je Tag und Prozess): Tagesdateien aus Monaten vor der Aufbewahrung entfernen (samt Tagessicherungen — nur Metadaten,
 * nichts zu belegen außer der Zahl), alte Monatsdateien leeren (Marke `bereinigt`; prüft die 24 Monate davor). Liefert die Zahl der Zeilen.
 */
export async function kiProtokollBereinigen(jetzt = new Date()): Promise<number> {
  const tag = tagVon(jetzt);
  if (bereinigtAm === tag) return 0;
  bereinigtAm = tag;
  const behalten = new Set(letzteMonate(KI_PROTOKOLL_MONATE, jetzt));
  const aeltester = [...behalten].sort()[0];
  let n = 0;
  for (const [monat, namen] of await tagesDateien()) {
    if (behalten.has(monat) || monat > aeltester) continue;
    for (const name of namen) {
      n += (await loadJson<KiProtokollDatei>(name).catch(() => null))?.eintraege?.length ?? 0;
      await bestandEntfernen(name, { tageskopien: true }).catch(() => false);
    }
  }
  const alt = letzteMonate(KI_PROTOKOLL_MONATE + 24, jetzt).slice(KI_PROTOKOLL_MONATE);
  for (const m of alt) {
    const d = await loadJson<KiProtokollDatei>(protokollMonatName(m)).catch(() => null);
    if (!d?.eintraege?.length) continue;
    n += d.eintraege.length;
    await updateJson<KiProtokollDatei>(protokollMonatName(m), cur => ({ eintraege: [], bereinigt: { am: jetzt.toISOString(), eintraege: cur?.eintraege?.length ?? 0, grund: `Aufbewahrung ${KI_PROTOKOLL_MONATE} Monate` } }));
  }
  return n;
}

/** Eine Zeile schreiben — in die Tagesdatei (E3: nur der Tag wird geschrieben, nie der ganze Monat). Wirft nie. */
export async function kiProtokollieren(e: Omit<KiProtokollEintrag, 'at'> & { at?: string }): Promise<void> {
  try {
    const z = eintragSaeubern(e);
    await updateJson<KiProtokollDatei>(protokollTagName(tagVon(new Date(z.at))), cur => {
      const liste = Array.isArray(cur?.eintraege) ? cur.eintraege : [];
      if (liste.length >= KI_PROTOKOLL_TAG_MAX) return { ...(cur ?? { eintraege: liste }), eintraege: liste, ueberlauf: (cur?.ueberlauf ?? 0) + 1 };
      return { ...(cur ?? {}), eintraege: [...liste, z] };
    });
    void kiProtokollBereinigen().catch(() => undefined);
  } catch { /* das Protokoll darf nie eine Antwort verhindern */ }
}

/** Lesen: je Person nur die eigenen Zeilen; `mitSystem` (Inhaber) zusätzlich die Systemläufe ohne Person. Tagesdateien + alte Monatsdateien. */
export async function kiProtokollLesen(opt: { person: string; mitSystem?: boolean; monate?: number; jetzt?: Date }): Promise<KiProtokollEintrag[]> {
  const monate = letzteMonate(Math.min(Math.max(opt.monate ?? 3, 1), KI_PROTOKOLL_MONATE), opt.jetzt);
  const raus = (await zeilenDerMonate(monate)).filter(e => e.person === opt.person || (opt.mitSystem && e.person === null));
  return raus.sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * Art.-15-Zusammenfassung (Empfänger): für eine Konto-Person je Kategorie Zahl der Aufrufe, erster/letzter Zeitpunkt,
 * ob pseudonymisiert. Für Kontakte (CRM) die Aufrufe der Kategorie `crm` aller Personen — Kontakte stehen nie einzeln
 * im Protokoll (keine Kennungen), deshalb nur als Kategorie mit Zeitraum.
 */
export interface KiEmpfaengerAuskunft {
  /** Alle Empfänger der Zeitspanne in einem Satz (ohne Zeilen: Anthropic direkt, wie bisher). */
  empfaenger: string;
  /** Je Anbieter (seit 09.10.): Empfänger und Zahl der übermittelten Aufrufe. */
  empfaengerJeAnbieter: { anbieter: AnbieterId; empfaenger: string; aufrufe: number }[];
  zeitraumMonate: number;
  kategorien: { kategorie: KiKategorie; aufrufe: number; pseudonymisiert: number; erster: string | null; letzter: string | null }[];
  gesperrt: number;
  hinweis: string;
}
export function empfaengerAuskunft(zeilen: readonly KiProtokollEintrag[], nurKategorie?: KiKategorie): KiEmpfaengerAuskunft {
  const je = new Map<KiKategorie, { aufrufe: number; pseudonymisiert: number; erster: string | null; letzter: string | null }>();
  const jeAnbieter = new Map<AnbieterId, number>();
  let gesperrt = 0;
  for (const z of zeilen) {
    if (z.ergebnis === 'gesperrt') { gesperrt++; continue; }
    if (!nurKategorie || z.kategorien.includes(nurKategorie)) jeAnbieter.set(anbieterDerZeile(z), (jeAnbieter.get(anbieterDerZeile(z)) ?? 0) + 1);
    for (const k of z.kategorien) {
      if (nurKategorie && k !== nurKategorie) continue;
      const x = je.get(k) ?? { aufrufe: 0, pseudonymisiert: 0, erster: null, letzter: null };
      x.aufrufe++; if (z.pseudonym) x.pseudonymisiert++;
      if (!x.erster || z.at < x.erster) x.erster = z.at;
      if (!x.letzter || z.at > x.letzter) x.letzter = z.at;
      je.set(k, x);
    }
  }
  const anbieter = Array.from(jeAnbieter.entries()).sort((a, b) => b[1] - a[1]);
  return {
    empfaenger: anbieter.length ? anbieter.map(([a]) => KI_EMPFAENGER_JE_ANBIETER[a]).join('; ') : KI_EMPFAENGER,
    empfaengerJeAnbieter: anbieter.map(([a, aufrufe]) => ({ anbieter: a, empfaenger: KI_EMPFAENGER_JE_ANBIETER[a], aufrufe })),
    zeitraumMonate: KI_PROTOKOLL_MONATE,
    kategorien: Array.from(je.entries()).map(([kategorie, x]) => ({ kategorie, ...x })).sort((a, b) => b.aufrufe - a.aufrufe),
    gesperrt,
    hinweis: 'Aus dem KI-Protokoll (nur Metadaten, keine Inhalte; Aufbewahrung 12 Monate). Gesperrte Aufrufe haben nichts übermittelt.',
  };
}

/** Für die Kontakt-Auskunft (Art. 15, CRM): Aufrufe mit Kategorie „crm“ in der Aufbewahrung — ohne Personenbezug je Zeile. */
export async function kiEmpfaengerFuerKontakte(jetzt = new Date()): Promise<KiEmpfaengerAuskunft> {
  return empfaengerAuskunft(await zeilenDerMonate(letzteMonate(KI_PROTOKOLL_MONATE, jetzt)), 'crm');
}
