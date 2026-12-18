// ─── MAKE OS — Business-Einheiten (eine Quelle, 27.09.) ─────────────────────
// Kevin: „Aufgaben im Business immer zwischen Selbstständigkeit, KD Ventures
// und der MAKE-Gesellschaft unterscheiden — überall, wo es möglich und nötig ist.“
// Die drei Kerneinheiten entsprechen den Gesellschaften im CRM (Deals,
// Mandate, Produkte: kdc · kdv · ug). Weitere Einheiten (z. B. Kunden oder
// eigene) pflegt der Haushalt frei — lib/planung/einheiten.ts.
//
// Umbenennung 30.09. (Kevin: „Ändere bitte überall in der Software MAKE UG in
// MAKE Innovation GmbH.“): Die Gesellschaft mit der Kennung `ug` heißt jetzt
// „MAKE Innovation GmbH“, kurz „MAKE“. Die KENNUNG `ug` bleibt überall (Daten,
// Spaces, FinanzOrt, Adressen) — nur der Anzeigename ist neu. Der Name steht NUR
// hier (UG_NAME/UG_KURZ); alle Oberflächen, Manni-Texte und Hinweise beziehen ihn
// von hier. Alte Namen („MAKE OS UG“, „MAKE UG“, „Neue UG“, „UG“) werden beim
// Lesen als `ug` erkannt (UG_ALTNAMEN) und mit dem neuen Namen angezeigt;
// gespeichert wird der neue Name beim nächsten Schreiben. NICHT gemeint: die
// KD Ventures UG (kdv) — die bleibt eine UG.

import { instanzArt } from './instanz/art';

export type Gesellschaftskennung = 'kdc' | 'kdv' | 'ug';

// ─── Offene Liste (04.10., Gesellschafts-Register) ──────────────────────────
// Kevin 04.10.: „Eigene Gesellschaften als offene Liste.“ Die drei festen Kennungen oben bleiben unverändert (Finanzen,
// Steuern, Rechenkern, Business-Index und Spaces rechnen nur mit ihnen); weitere eigene Gesellschaften legt der Haushalt im
// Register an (lib/gesellschaften, Seite /os/unternehmen) — Kennung `g-<uuid>`, nie im Code. Wer eine Gesellschaft nur
// AUSWÄHLT oder ANZEIGT (Deals, Mandate, Produkte, Planung), nimmt `GesellschaftId`; wer rechnet, bleibt bei
// `Gesellschaftskennung` und zeigt für eine Register-Gesellschaft „nur Grunddaten“.

/** Kennung einer Gesellschaft aus dem Register: `g-<uuid>` (lib/kennung.ts `neueKennung('g')`). */
export type RegisterKennung = `g-${string}`;
/** Jede eigene Gesellschaft: eine der drei festen ODER eine aus dem Register. */
export type GesellschaftId = Gesellschaftskennung | RegisterKennung;
export const REGISTER_KENNUNG = /^g-[a-z0-9][a-z0-9-]{3,62}$/;
export const istRegisterKennung = (v: unknown): v is RegisterKennung => typeof v === 'string' && REGISTER_KENNUNG.test(v);

// ─── Namen je Instanz (05.10., Demo-Instanz — Plattform-Regel „Namen aus der Umgebung, nie fest im Code“) ─────────────
// `NEXT_PUBLIC_MAKE_OS_EINHEITEN` (JSON, z. B. `{"kdc":{"label":"Beispiel Beratung","kurz":"Beratung"},"kdv":{…},"ug":{…}}`)
// ersetzt die ANZEIGENAMEN der drei festen Gesellschaften — die Kennungen bleiben. Ohne Variable gilt alles wie bisher (unsere
// Instanz). NEXT_PUBLIC_, weil Oberfläche und Server dieselben Namen zeigen müssen (Next setzt den Wert beim Bauen bzw. im
// Dev-Server ein). Ungültiges wird ignoriert (Vorgabe bleibt). Doku: DEMO.md.
type NamenUeberschreibung = Partial<Record<Gesellschaftskennung, { label?: string; kurz?: string; bereich?: Bereich; arbeit?: boolean }>>;
function namenAusUmgebung(): NamenUeberschreibung {
  const roh = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_MAKE_OS_EINHEITEN : undefined;
  if (!roh) return {};
  try {
    const o = JSON.parse(roh) as Record<string, { label?: unknown; kurz?: unknown; bereich?: unknown; arbeit?: unknown }>;
    const aus: NamenUeberschreibung = {};
    for (const id of ['kdc', 'kdv', 'ug'] as const) {
      const e = o?.[id];
      if (!e || typeof e !== 'object') continue;
      const label = typeof e.label === 'string' && e.label.trim() ? e.label.trim().slice(0, 80) : undefined;
      const kurz = typeof e.kurz === 'string' && e.kurz.trim() ? e.kurz.trim().slice(0, 20) : undefined;
      const bereich = e.bereich === 'privat' || e.bereich === 'business' ? e.bereich : undefined;
      const arbeit = typeof e.arbeit === 'boolean' ? e.arbeit : undefined;
      if (label || kurz || bereich || arbeit !== undefined) aus[id] = { ...(label ? { label } : {}), ...(kurz ? { kurz } : {}), ...(bereich ? { bereich } : {}), ...(arbeit !== undefined ? { arbeit } : {}) };
    }
    return aus;
  } catch { return {}; }
}
const NAMEN = namenAusUmgebung();

// ─── Bereich je Einheit (05.10., EINE Quelle) ───────────────────────────────────────────────────────────────────────────────────
// Kevin 05.10.: „Selbstständigkeit raus aus Business“ — „Ja, überall unter Privat“. Business = nur die Kapitalgesellschaften
// (MAKE Innovation GmbH, KD Ventures). Ein Einzelunternehmen (die Selbstständigkeit) wird mit dem Privaten zusammen versteuert
// (gemeinsame Einkommensteuer, lib/finanzen/ertragsteuer.ts) und gehört darum zu PRIVAT — in Spaces, Aufgaben, Liquiplan,
// Lichtfäden, Finanzplanung, Steuern und im Business-Index. Plattform-Regel: nie `kdc` als Sonderfall abfragen, sondern
// `bereichVon(…)`/`BUSINESS_GESELLSCHAFTEN`/`PRIVAT_GESELLSCHAFTEN`. Vorgabe aus der Rechtsart (Einzelunternehmen → privat,
// Kapitalgesellschaft → business); je Instanz überschreibbar über `NEXT_PUBLIC_MAKE_OS_EINHEITEN` (`{"kdc":{"bereich":"business"}}`).
// Die Kennungen und gespeicherten Daten bleiben — nur die Zuordnung zum Bereich ändert sich (kein Datenumzug).

/** Wohin eine Einheit gehört: der Privat-Bereich (mit dem Haushalt) oder der Business-Bereich. */
export type Bereich = 'privat' | 'business';
/** Rechtsart einer festen Einheit — bestimmt die Vorgabe des Bereichs. */
export type Rechtsart = 'einzelunternehmen' | 'kapitalgesellschaft';
export const RECHTSART: Readonly<Record<Gesellschaftskennung, Rechtsart>> = { kdc: 'einzelunternehmen', kdv: 'kapitalgesellschaft', ug: 'kapitalgesellschaft' };
/** Vorgabe: Einzelunternehmen (gemeinsam mit Privat versteuert) → privat, Kapitalgesellschaft → business. */
export const bereichAusRechtsart = (r: Rechtsart): Bereich => (r === 'einzelunternehmen' ? 'privat' : 'business');
// ─── Getrennte Instanzen (27.11., Private App — lib/instanz/art.ts) ────────────────────────────────────────────────────────────────────
// Kevin 27.11.: „Ja, ganz privat“ — die Selbstständigkeit zieht GANZ in die private App. In einer Instanz der Art `privat` oder `business`
// gehört darum jedes Einzelunternehmen fest zu PRIVAT, egal was `NEXT_PUBLIC_MAKE_OS_EINHEITEN` sagt (die Umstellung vom 02.11. gilt nur in
// `voll`). Und jede Instanz kennt nur die Einheiten IHRES Bereichs (`IN_INSTANZ`): `business` nur die Kapitalgesellschaften, `privat` nur das
// Einzelunternehmen als Privat-Arbeits-Einheit — ohne Business-Gesellschaften. `voll` (ohne Variable) = alles wie bisher.
const ART = instanzArt();
const GETRENNT = ART !== 'voll';
const bereichFuer = (g: Gesellschaftskennung): Bereich =>
  GETRENNT && RECHTSART[g] === 'einzelunternehmen' ? 'privat' : (NAMEN[g]?.bereich ?? bereichAusRechtsart(RECHTSART[g]));
/** Bereich der drei festen Einheiten in dieser Instanz (getrennte Instanz: Einzelunternehmen fest privat; sonst Umgebung vor Vorgabe). */
export const BEREICH_JE_EINHEIT: Readonly<Record<Gesellschaftskennung, Bereich>> = {
  kdc: bereichFuer('kdc'),
  kdv: bereichFuer('kdv'),
  ug: bereichFuer('ug'),
};
/** Steht eine feste Einheit in dieser Instanz? `voll`: alle; `business`: nur Business-Einheiten; `privat`: nur Privat-Einheiten. */
export const IN_INSTANZ: Readonly<Record<Gesellschaftskennung, boolean>> = {
  kdc: ART === 'voll' || BEREICH_JE_EINHEIT.kdc === ART,
  kdv: ART === 'voll' || BEREICH_JE_EINHEIT.kdv === ART,
  ug: ART === 'voll' || BEREICH_JE_EINHEIT.ug === ART,
};

// ─── Arbeit je Einheit (05.10. abends, Kevin: „Die Selbstständigkeit zählt WEITER als Arbeit“) ───────────────────────────────────────
// Arbeit (Zeit & Fokus, Kapazität, Auslastung, „Zeit je Einheit“) ist NICHT dasselbe wie Geld/Bereich: die Selbstständigkeit gehört zu
// Privat (Bereich, Finanzen, Sichten), ihre Stunden sind aber Arbeit. Darum eine zweite, eigene Zuordnung je Einheit statt Sonderfälle:
// Vorgabe aus der Rechtsart — jede Firma und jedes Einzelunternehmen zählt als Arbeit, Privat nie; je Instanz umstellbar über
// `NEXT_PUBLIC_MAKE_OS_EINHEITEN` (`{"kdc":{"arbeit":false}}`). Lesen NUR über `zaehltAlsArbeit`/`ARBEIT_GESELLSCHAFTEN`/`privatArbeitsEinheit`.

/** Vorgabe: jede Firma und jedes Einzelunternehmen zählt als Arbeit (Kapitalgesellschaft wie Einzelunternehmen). */
export const arbeitAusRechtsart = (r: Rechtsart): boolean => r === 'einzelunternehmen' || r === 'kapitalgesellschaft';
/** Zählt die Zeit in einer festen Einheit als Arbeit (Instanz-Einstellung vor Vorgabe)? */
export const ZAEHLT_ALS_ARBEIT: Readonly<Record<Gesellschaftskennung, boolean>> = {
  kdc: NAMEN.kdc?.arbeit ?? arbeitAusRechtsart(RECHTSART.kdc),
  kdv: NAMEN.kdv?.arbeit ?? arbeitAusRechtsart(RECHTSART.kdv),
  ug: NAMEN.ug?.arbeit ?? arbeitAusRechtsart(RECHTSART.ug),
};

/** Die Namen, die diese Instanz über die Umgebung setzt (leer = unsere Instanz) — für Startbestände mit eigenen Langnamen. */
export const EINHEITEN_UEBERSCHRIEBEN: Readonly<NamenUeberschreibung> = NAMEN;

/** Anzeigename der Gesellschaft mit der Kennung `ug` — EINZIGE Stelle (seit 30.09., vorher „MAKE OS UG“). */
export const UG_NAME = NAMEN.ug?.label ?? 'MAKE Innovation GmbH';
/** Kurzname für enge Stellen (Pillen, Chips, Spaltenköpfe) — „MAKE“, damit er nicht mit anderen GmbHs verwechselt wird. */
export const UG_KURZ = NAMEN.ug?.kurz ?? 'MAKE';
/**
 * Frühere und abweichende Namen der Gesellschaft `ug` — werden beim Lesen erkannt, nie still verworfen.
 * Nur hier stehen die Altnamen (Wächter: tests/umbenennung-make.test.ts).
 */
export const UG_ALTNAMEN: readonly string[] = [
  'MAKE OS UG', 'MAKE OS UG (haftungsbeschränkt)', 'MAKE UG', 'MAKE UG (haftungsbeschränkt)', 'Neue UG', 'UG',
  'MAKE OS', 'MAKE Innovation',
];

export const KERN_EINHEITEN: readonly { id: Gesellschaftskennung; label: string; kurz: string }[] = [
  { id: 'kdc', label: NAMEN.kdc?.label ?? 'Selbstständigkeit', kurz: NAMEN.kdc?.kurz ?? 'Selbst.' },
  { id: 'kdv', label: NAMEN.kdv?.label ?? 'KD Ventures', kurz: NAMEN.kdv?.kurz ?? 'KDV' },
  { id: 'ug', label: UG_NAME, kurz: UG_KURZ },
];

/** Die drei Namen in fester Reihenfolge — für Wertelisten, Filter und Vorbelegungen. */
export const KERN_EINHEITEN_NAMEN: readonly string[] = KERN_EINHEITEN.map(e => e.label);

const norm = (s: string) => s.toLocaleLowerCase('de-DE').replace(/\s+/g, ' ').trim();

/** Anzeigename der Gesellschaft (CRM) — „offen“ und Unbekanntes ergeben undefined. */
export function einheitAusGesellschaft(g: string | null | undefined): string | undefined {
  return KERN_EINHEITEN.find(e => e.id === g)?.label;
}

const UG_ALT = new Set(UG_ALTNAMEN.map(norm));

/** Gesellschaft (CRM) aus dem Einheiten-Namen — nur für die drei Kerneinheiten, sonst undefined. Alte Namen (UG_ALTNAMEN, „KDV“) werden erkannt. */
export function gesellschaftAusEinheit(name: string | null | undefined): Gesellschaftskennung | undefined {
  const n = norm(String(name ?? ''));
  if (!n) return undefined;
  const direkt = KERN_EINHEITEN.find(e => norm(e.label) === n || norm(e.kurz) === n || e.id === n);
  if (direkt) return direkt.id;
  if (UG_ALT.has(n)) return 'ug';
  if (n === 'selbstständig' || n === 'selbststaendigkeit' || n === 'kd consulting') return 'kdc';
  return undefined;
}

/**
 * Die Firma (das Konto, `firmaId`) im Finanzplan für die Gesellschaft eines Mandats oder Deals (28.09.):
 * kdc · kdv · ug wie im CRM; „offen“ und Unbekanntes landen bei kdc (Selbstständigkeit).
 * Vorher wurde nur kdv abgefragt — Rechnungen aus UG-Mandaten standen bei kdc.
 */
export function firmaFuerGesellschaft(g: string | null | undefined): Gesellschaftskennung {
  return gesellschaftAusEinheit(g) ?? 'kdc';
}

/**
 * Firmen-Konto im Finanzplan für eine Gesellschaft — OHNE stillen Rückfall für das Register (04.10.): Rechnungen und Konten
 * gibt es nur für die drei festen Gesellschaften (Rechenkern). Eine Register-Gesellschaft (`g-…`) ergibt `null` — die
 * Oberfläche sagt dann, dass die Gesellschaft im Finanzplan noch nicht geführt wird, statt die Rechnung bei der
 * Selbstständigkeit (kdc) abzulegen. „offen“/Altwerte bleiben wie bisher bei kdc.
 */
export function finanzFirmaFuer(g: string | null | undefined): Gesellschaftskennung | null {
  return istRegisterKennung(g) ? null : firmaFuerGesellschaft(g);
}
/**
 * Bereich eines Firmen-Postens (Rechnung, Zahlung, Planposten, Konto) aus seiner `firmaId` (05.10.): `privat` → privat, eine
 * Privat-Einheit (die Selbstständigkeit, auch Altnamen) → privat, alles andere → business. OHNE Firma bleibt ein Posten im Business
 * (wie seit 24.09. in der Liquidität: „was nicht ausdrücklich privat ist, ist Business“ — er gilt als nicht zugeordnet, die Prüfliste
 * zeigt ihn), ebenso unbekannte Firmen (KEMARIS, Register-Gesellschaften).
 */
export function bereichVonFirma(firmaId: string | null | undefined): Bereich {
  if (firmaId === 'privat') return 'privat';
  if (firmaId == null || firmaId === '' || istRegisterKennung(firmaId)) return 'business';
  const g = istGesellschaft(firmaId) ? firmaId : finanzOrtAus(firmaId);
  if (g === 'privat') return 'privat';
  return g ? BEREICH_JE_EINHEIT[g] : 'business';
}
/**
 * Bereich einer CRM-Gesellschaft (Deal, Mandat, Produkt): nur eine ausdrücklich gesetzte Privat-Einheit (Selbstständigkeit) ist
 * privat — „offen“, leer und Unbekanntes bleiben im Business (dort war es schon immer „noch nicht zugeordnet“).
 */
export function bereichVonGesellschaft(g: string | null | undefined): Bereich {
  const k = istGesellschaft(g) ? g : gesellschaftAusEinheit(g);
  return k && BEREICH_JE_EINHEIT[k] === 'privat' ? 'privat' : 'business';
}
/** Satz für die Oberfläche, wenn `finanzFirmaFuer` null ergibt. */
export const NUR_GRUNDDATEN = 'Diese Gesellschaft steht im Register, wird im Finanzplan aber noch nicht geführt — Rechnungen und Zahlen gibt es heute nur für die drei festen Gesellschaften.';

/**
 * Name eines Firmen-Kontos (Finanzplan `firmen[]`, 30.09.): das Konto `ug` mit einem Altnamen der Gesellschaft
 * („MAKE OS UG“, „Neue UG“ …) heißt wie hier (UG_NAME); ein eigener Name und alle anderen Konten bleiben, wie sie sind.
 * Nur der Textwert ändert sich (keine Formänderung) — gespeichert wird er beim nächsten Schreiben.
 */
export function kontoName(id: string, name: string): string {
  return id === 'ug' && gesellschaftAusEinheit(name) === 'ug' ? UG_NAME : name;
}

/** Einheitlicher Anzeigename: Kerneinheiten in der festen Schreibweise, alles andere unverändert. */
export function einheitName(name: string | null | undefined): string | undefined {
  const g = gesellschaftAusEinheit(name);
  if (g) return einheitAusGesellschaft(g);
  const s = String(name ?? '').trim();
  return s || undefined;
}

// ─── Finanzen: EINE Einheitenliste (28.09.) ──────────────────────────────────
// Kevin: „Finanzen: eine Einheitenliste.“ Vorher hatte jeder Finanz-Bereich seine
// eigene Liste (Cockpit kdc/kdv, Steuern kdc/kdv/privat, Finanzplanung ug/privat/kdv,
// Privat-Finanzen privat/selbststaendigkeit/ug, Buchungen privat/kdv/kdc, Manni kdv/kdc).
// Seitdem gilt überall: Privat + die drei Gesellschaften oben — die Selbstständigkeit
// als eigene Achse, die MAKE Innovation GmbH (ug) überall vorhanden. Alte Werte werden NUR beim Lesen
// übersetzt (finanzOrtAus), nie still verworfen; gespeichert wird beim nächsten Schreiben.

/** Wo Geld hingehört: Privat oder eine der drei Gesellschaften. */
export type FinanzOrt = 'privat' | Gesellschaftskennung;

/** Die Liste in fester Reihenfolge — Filter, Auswahl, Summen je Einheit. */
export const FINANZ_ORTE: readonly { id: FinanzOrt; label: string; kurz: string }[] = [
  { id: 'privat', label: 'Privat', kurz: 'Privat' },
  ...KERN_EINHEITEN,
];
/** Nur die Kennungen, gleiche Reihenfolge. */
export const FINANZ_ORT_IDS: readonly FinanzOrt[] = FINANZ_ORTE.map(o => o.id);

/**
 * Wörter, an denen der Text einer Aufgabe ihren Ort verrät (lib/make-one/orte.ts `ortVon`) — ZUSÄTZLICH zu Name und Kurzname
 * aus `FINANZ_ORTE`. Allgemeine Begriffe je Rechtsart bzw. Rolle; Altnamen der eigenen Instanz stehen nur hier (09.10., löst die
 * zweite Firmenliste `organisation-data.ts` ab). Eine Instanz mit anderen Namen braucht hier nichts — der volle Name greift.
 */
export const ORT_STICHWORTE: Readonly<Record<FinanzOrt, readonly string[]>> = {
  privat: ['privat', 'wohnung', 'gesundheit', 'urlaub', 'familie', 'haushalt'],
  kdc: ['selbständig', 'selbstandig', 'consulting', 'einzelunternehm', 'freiberuf'],
  kdv: ['kd ventures', 'kdv', 'kd management', 'beteiligungsgesellschaft', 'holding'],
  ug: [],
};
/** Die drei Gesellschaften (ohne Privat) als Kennungen. */
export const GESELLSCHAFTEN: readonly Gesellschaftskennung[] = KERN_EINHEITEN.map(e => e.id);
/** Die festen Gesellschaften, die in DIESER Instanz stehen (`voll`: alle drei) — Reihenfolge wie GESELLSCHAFTEN. */
export const GESELLSCHAFTEN_IN_INSTANZ: readonly Gesellschaftskennung[] = GESELLSCHAFTEN.filter(g => IN_INSTANZ[g]);

export const istGesellschaft = (v: unknown): v is Gesellschaftskennung => GESELLSCHAFTEN.includes(v as Gesellschaftskennung);

/**
 * Der Bereich einer Kennung (EINE Quelle, 05.10.): `privat` → privat; die festen Gesellschaften nach `BEREICH_JE_EINHEIT`
 * (unsere Instanz: Selbstständigkeit → privat, KD Ventures und MAKE → business); Register-Gesellschaften (`g-…`) und alles
 * andere, was eine Firma ist, → business. Nur `privat` und die Privat-Einheiten sind privat.
 */
export function bereichVon(v: unknown): Bereich {
  if (v === 'privat') return 'privat';
  if (istGesellschaft(v)) return BEREICH_JE_EINHEIT[v];
  return 'business';
}
/** Die festen Gesellschaften im Business-Bereich (unsere Instanz: KD Ventures, MAKE Innovation GmbH) — Reihenfolge wie GESELLSCHAFTEN. */
export const BUSINESS_GESELLSCHAFTEN: readonly Gesellschaftskennung[] = GESELLSCHAFTEN.filter(g => BEREICH_JE_EINHEIT[g] === 'business' && IN_INSTANZ[g]);
/**
 * Der Business-Space für Arbeit an Kontakten OHNE Mandat (Aufgaben aus „Kontakt öffnen“, Geschenk-Aufgabe aus Heute — 08.10., Markttraktion
 * Woche 2 · 4.11): die erste Business-Gesellschaft der Instanz. Oberflächen nehmen diese Stelle, nie eine feste Kennung (Plattform-Regel).
 */
export const BUSINESS_VORGABE_SPACE: Gesellschaftskennung = BUSINESS_GESELLSCHAFTEN[0] ?? GESELLSCHAFTEN[GESELLSCHAFTEN.length - 1];
/**
 * Die Einheit, deren Ist die „Grundlage“ (V1-Export der Buchhaltung) trägt — das Einzelunternehmen der Instanz (Rechtsart, unsere: die
 * Selbstständigkeit). Ob die Grundlage in Business-Sichten (Business-Index, Head of Finance Business) erscheint, entscheidet ihr Bereich.
 */
export const GRUNDLAGE_EINHEIT: Gesellschaftskennung | undefined = GESELLSCHAFTEN.find(g => RECHTSART[g] === 'einzelunternehmen');
/** Gehört die Grundlage zum Business? Nur, wenn ihre Einheit dort steht (Vorgabe: nein — sie gehört zu Privat). */
export const grundlageImBusiness = (): boolean => !!GRUNDLAGE_EINHEIT && BEREICH_JE_EINHEIT[GRUNDLAGE_EINHEIT] === 'business';
/** Die festen Einheiten, die zu Privat gehören (unsere Instanz: die Selbstständigkeit). */
export const PRIVAT_GESELLSCHAFTEN: readonly Gesellschaftskennung[] = GESELLSCHAFTEN.filter(g => BEREICH_JE_EINHEIT[g] === 'privat' && IN_INSTANZ[g]);
/** Eine feste Gesellschaft im Business-Bereich? (Rechnen im Business-Index, Business-Sichten.) */
export const istBusinessGesellschaft = (v: unknown): v is Gesellschaftskennung => istGesellschaft(v) && BEREICH_JE_EINHEIT[v] === 'business' && IN_INSTANZ[v];
/** Gehört eine Kennung zu Privat — `privat` selbst oder eine Privat-Einheit (Selbstständigkeit)? Unbekanntes: nein. */
export const gehoertZuPrivat = (v: unknown): boolean => v === 'privat' || (istGesellschaft(v) && BEREICH_JE_EINHEIT[v] === 'privat');
/** Die Business-Einheiten als Namen (Filter, Wertelisten im Business-Bereich). */
export const BUSINESS_EINHEITEN_NAMEN: readonly string[] = KERN_EINHEITEN.filter(e => BEREICH_JE_EINHEIT[e.id] === 'business' && IN_INSTANZ[e.id]).map(e => e.label);
/** Satz für Stellen, an denen eine Privat-Einheit aus dem Business-Bereich angefragt wird. */
export const GEHOERT_ZU_PRIVAT = (v: Gesellschaftskennung): string => `${finanzOrtName(v)} gehört zu Privat — sie steht im Privat-Bereich, nicht im Business.`;
/**
 * Zählt eine Kennung als Arbeit (Zeit & Fokus, Kapazität)? `privat` nie; die festen Gesellschaften nach `ZAEHLT_ALS_ARBEIT` (unsere Instanz:
 * alle drei — auch die Selbstständigkeit unter Privat); Register-Gesellschaften (`g-…`) als Firmen ja; Unbekanntes nein.
 */
export function zaehltAlsArbeit(v: unknown): boolean {
  if (istGesellschaft(v)) return ZAEHLT_ALS_ARBEIT[v];
  return istRegisterKennung(v);
}
/** Die festen Einheiten, deren Zeit als Arbeit zählt — Reihenfolge wie GESELLSCHAFTEN. */
export const ARBEIT_GESELLSCHAFTEN: readonly Gesellschaftskennung[] = GESELLSCHAFTEN.filter(g => ZAEHLT_ALS_ARBEIT[g] && IN_INSTANZ[g]);
/**
 * Eine Einheit (Name oder Kennung, auch Altnamen), die zu PRIVAT gehört (Bereich) und deren Zeit als Arbeit zählt — unsere Instanz: die
 * Selbstständigkeit. Sonst undefined. Für Zeit & Fokus und Kapazität: Arbeit, die im Privat-Bereich stattfindet.
 */
export function privatArbeitsEinheit(v: unknown): Gesellschaftskennung | undefined {
  const g = istGesellschaft(v) ? v : gesellschaftAusEinheit(typeof v === 'string' ? v : undefined);
  return g && BEREICH_JE_EINHEIT[g] === 'privat' && ZAEHLT_ALS_ARBEIT[g] && IN_INSTANZ[g] ? g : undefined;
}
/**
 * Die Selbstständigkeit (Name oder Kennung, auch Altnamen), wenn ihre Zeit als Arbeit zählt — EGAL in welchem Bereich (02.11.). Für Altbestand:
 * Fokus-Blöcke, die unter Privat mit dieser Einheit gespeichert sind, zählen weiter als Arbeit, auch wenn die Instanz sie ins Business stellt.
 * Ohne Umstellung ist sie ohnehin eine `privatArbeitsEinheit` (gleiches Ergebnis).
 */
export function selbstArbeitsEinheit(v: unknown): Gesellschaftskennung | undefined {
  const g = istGesellschaft(v) ? v : gesellschaftAusEinheit(typeof v === 'string' ? v : undefined);
  return g && g === finanzOrtAusKern('selbststaendigkeit') && ZAEHLT_ALS_ARBEIT[g] ? g : undefined;
}
/** Eine Einheit (Name oder Kennung, auch Altnamen), die zu Privat gehört — unsere Instanz: die Selbstständigkeit. Sonst undefined. */
export function privatEinheit(v: unknown): Gesellschaftskennung | undefined {
  const g = istGesellschaft(v) ? v : gesellschaftAusEinheit(typeof v === 'string' ? v : undefined);
  return g && BEREICH_JE_EINHEIT[g] === 'privat' ? g : undefined;
}
/** Die Privat-Einheiten als Namen (Einheiten-Wahl im Privat-Bereich: Ziele, Meilensteine, Routinen). */
export const PRIVAT_EINHEITEN_NAMEN: readonly string[] = KERN_EINHEITEN.filter(e => BEREICH_JE_EINHEIT[e.id] === 'privat' && IN_INSTANZ[e.id]).map(e => e.label);
/** Die Arbeits-Einheiten als Namen (Zeit je Einheit) — Reihenfolge wie KERN_EINHEITEN. */
export const ARBEIT_EINHEITEN_NAMEN: readonly string[] = KERN_EINHEITEN.filter(e => ZAEHLT_ALS_ARBEIT[e.id] && IN_INSTANZ[e.id]).map(e => e.label);
/** Eine der drei festen ODER eine Register-Gesellschaft (`g-…`) — für Auswahl und Anzeige, nie zum Rechnen. */
export const istGesellschaftId = (v: unknown): v is GesellschaftId => istGesellschaft(v) || istRegisterKennung(v);
export const istFinanzOrt = (v: unknown): v is FinanzOrt => FINANZ_ORT_IDS.includes(v as FinanzOrt);

/** Anzeigename einer Kennung (Privat · Selbstständigkeit · KD Ventures · MAKE Innovation GmbH). */
export const finanzOrtName = (o: FinanzOrt): string => FINANZ_ORTE.find(x => x.id === o)?.label ?? o;
/** Kurzname (Privat · Selbst. · KDV · MAKE). */
export const finanzOrtKurz = (o: FinanzOrt): string => FINANZ_ORTE.find(x => x.id === o)?.kurz ?? o;

/**
 * Finanz-Ort aus einem gespeicherten oder eingegebenen Wert — mit allen Altwerten:
 * `selbststaendigkeit`/`selbst`/„Consulting“/„Kevin Dieckmann Consulting“ → kdc,
 * „KD Management UG“ (Gründungsname der KD Ventures UG) → kdv, dazu alles, was
 * `gesellschaftAusEinheit` kennt (UG_ALTNAMEN, z. B. „Neue UG“ → ug). Unbekanntes → undefined (nie raten).
 *
 * ACHTUNG Privat-Finanzen: dort hieß die KD Ventures früher schlicht `ug` —
 * dafür gibt es `haushaltEinheitAusAlt` in lib/finanzen/haushalt/typen.ts.
 */
export function finanzOrtAus(roh: unknown): FinanzOrt | undefined {
  const n = norm(String(roh ?? ''));
  if (!n) return undefined;
  if (n === 'privat') return 'privat';
  if (n === 'selbst' || n === 'consulting' || n === 'kevin dieckmann consulting' || n === 'kdc consulting') return 'kdc';
  if (n === 'kd management ug' || n === 'kd management' || n === 'kdm' || n === 'kd ventures ug' || n === 'kd ventures ug (haftungsbeschränkt)') return 'kdv';
  return gesellschaftAusEinheit(n);
}

/**
 * Die Firma aus einer freien Angabe (Manni, Zuruf): „Ventures“/„KDV“ → kdv,
 * „MAKE“/„MAKE Innovation“/„UG“ → ug, sonst kdc (Selbstständigkeit) — wie bisher „bei Unklarheit kdc“.
 * „KD Ventures UG“ bleibt kdv (Ventures zuerst).
 */
export function firmaAusAngabe(roh: unknown): Gesellschaftskennung {
  return firmaErkennen(roh) ?? 'kdc';
}

/** Die Gesellschaft, die eine freie Angabe EINDEUTIG nennt — sonst undefined (kein Rückfall). Rein. */
export function firmaErkennen(roh: unknown): Gesellschaftskennung | undefined {
  const t = String(roh ?? '');
  const genau = finanzOrtAus(t);
  if (genau && genau !== 'privat') return genau;
  if (/ventures|kdv|kd management/i.test(t)) return 'kdv';
  if (/\bmake\b|\bug\b/i.test(t)) return 'ug';
  return undefined;
}

/**
 * Die Business-Gesellschaft aus einer freien Angabe (Manni-Werkzeuge und Heads, 09.10. — Funde der Abdeckungs-Analyse #3): OHNE den
 * stillen Rückfall von `firmaAusAngabe` auf die Selbstständigkeit. Ohne Angabe gilt nur die EINZIGE Business-Gesellschaft der Instanz
 * (sonst „welche?“); eine Angabe muss eine Gesellschaft eindeutig nennen; eine Privat-Einheit (`BUSINESS_GESELLSCHAFTEN` entscheidet,
 * je Instanz umstellbar) wird abgelehnt — sie gehört zu Privat. Rein.
 */
export function businessFirmaAus(roh: unknown): { ok: true; firma: Gesellschaftskennung } | { ok: false; fehler: string } {
  const t = String(roh ?? '').trim();
  const liste = BUSINESS_GESELLSCHAFTEN.map(g => `${g} (${finanzOrtName(g)})`).join(', ');
  if (!t) {
    if (BUSINESS_GESELLSCHAFTEN.length === 1) return { ok: true, firma: BUSINESS_GESELLSCHAFTEN[0] };
    return { ok: false, fehler: `firma fehlt — welche Gesellschaft? ${liste || 'Es gibt keine Business-Gesellschaft.'}` };
  }
  if (finanzOrtAus(t) === 'privat') return { ok: false, fehler: 'Das ist privat — dafür gibt es die Werkzeuge der Haushaltsfinanzen.' };
  const g = firmaErkennen(t);
  if (!g) return { ok: false, fehler: `„${t.slice(0, 60)}“ ist keine bekannte Gesellschaft — firma: ${liste}.` };
  if (!BUSINESS_GESELLSCHAFTEN.includes(g)) return { ok: false, fehler: GEHOERT_ZU_PRIVAT(g) };
  return { ok: true, firma: g };
}

// ── Rechenkern v3 (lib/finanzen/rechenkern.ts) — Namen bleiben, Zuordnung hier ──
// Der Kern heißt die Selbstständigkeit `selbststaendigkeit` (Kevins v3, Namen bleiben).
// Übersetzung davor/danach nur über diese beiden Funktionen.
export type KernEinheit = 'privat' | 'selbststaendigkeit' | 'ug' | 'kdv';
export const finanzOrtAusKern = (e: KernEinheit): FinanzOrt => (e === 'selbststaendigkeit' ? 'kdc' : e);
export const kernEinheitAus = (o: FinanzOrt): KernEinheit => (o === 'kdc' ? 'selbststaendigkeit' : o);
/**
 * Gehört die Achse `selbststaendigkeit` des Rechenkerns (die Gesellschaft dahinter) zum Business? (02.11., Kevin: „Selbstständigkeit komplett wieder
 * ins Business“) — EINE Frage für Finanzplanung, Sichten und Kennzahlen; die Antwort kommt aus `BEREICH_JE_EINHEIT` (Instanz-Einstellung
 * `NEXT_PUBLIC_MAKE_OS_EINHEITEN`), nie fest. Vorgabe ohne Einstellung: nein (wie seit 05.10.).
 */
export const selbstImBusiness = (): boolean => BEREICH_JE_EINHEIT[finanzOrtAusKern('selbststaendigkeit') as Gesellschaftskennung] === 'business';
