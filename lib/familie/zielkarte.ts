// ─── Zielkarte zu zweit (29.11., Private App Etappe C, Forschungsbericht Rang 4) — rein, Server UND Browser ───────────────────────
// Eine Zielkarte legt sich über ein Ziel: Titel auf Gewinn formuliert (Impett), Warum je Person, Wenn-dann-Plan (Gollwitzer), Hindernis in
// uns (MCII), Prüftermin mit Takt (Harkin), Wir-Fortschritt, wie der Partner helfen kann (bestärken statt kontrollieren — der Empfänger
// wählt), Konfliktprüfung zwischen den Zielen beider und eine Obergrenze aktiver Ziele (höchstens drei gemeinsame + je eines je Person).
// Andocken an vorhandene Ziele: `bezug` zeigt optional auf ein Ziel aus „Unsere Ziele“ (`ziele`) oder „Meine Ziele“ (`ziele-eigen--<person>`)
// bzw. auf eine Traumkarte — die Ziele selbst bleiben, wie sie sind (Live-Daten-Regel: nichts umschreiben).
// Bewusst NICHT: kein Score, keine Rangliste je Person, kein Vergleich, kein „erinnere ihn“. Ein persönliches Ziel sieht die andere Person
// nur, wenn es geteilt ist (`sicht: 'wir'`) — serverseitig gefiltert in lib/familie/zukunft.ts `zukunftFuerPerson`.

import { ZukunftFehler, txt, tagOderLeer, wahl, personOk, wennDannSaeubern, eigeneZeileSetzen, PRUEF_TAKTE, type PruefTakt, type WennDann } from './zukunft-grund';

export type ZielArt = 'gemeinsam' | 'meins' | 'familie' | 'neues';
export const ZIEL_ARTEN: readonly ZielArt[] = ['gemeinsam', 'meins', 'familie', 'neues'];
export const ZIEL_ART_TEXT: Record<ZielArt, string> = { gemeinsam: 'Gemeinsam', meins: 'Mein Ziel (du unterstützt)', familie: 'Familie', neues: 'Neues erleben' };

export type ZielStatus = 'aktiv' | 'pausiert' | 'erreicht' | 'abgelegt';
export const ZIEL_STATUS: readonly ZielStatus[] = ['aktiv', 'pausiert', 'erreicht', 'abgelegt'];

/** Wie der Partner helfen kann — der Empfänger wählt (Koestner, Bolger). Kein „erinnere mich“. */
export type Hilfe = 'zuhoeren' | 'entlasten' | 'mitmachen' | 'feiern';
export const HILFEN: readonly Hilfe[] = ['zuhoeren', 'entlasten', 'mitmachen', 'feiern'];
export const HILFE_TEXT: Record<Hilfe, string> = { zuhoeren: 'Zuhören', entlasten: 'Still entlasten', mitmachen: 'Mitmachen', feiern: 'Mitfeiern' };

/** Was ein Ziel braucht — für die Konfliktprüfung (dieselben Abende, dasselbe Geld, dieselbe Kraft). */
export interface ZielBedarf { abende?: number; geld?: boolean; kraft?: 'wenig' | 'mittel' | 'viel' }

export interface Zielkarte {
  id: string;
  /** Wer die Karte angelegt hat — setzt nur der Server. */
  von: string;
  titel: string;
  art: ZielArt;
  /** Wer es trägt: eine Person oder „beide“. */
  traeger: string;
  /** Persönliche Ziele: nur ich (Vorgabe) oder mit dir geteilt. Gemeinsame Arten sind immer „wir“. */
  sicht: 'wir' | 'nurIch';
  warum: { person: string; text: string }[];
  wennDann: WennDann[];
  hindernis: string;
  /** Je Person: wie sie sich Unterstützung wünscht (nur die Person selbst setzt ihre Zeile). */
  hilfe: { person: string; wie: Hilfe[] }[];
  /** 0–100, Selbstauskunft; bei gemeinsamen Zielen EIN Wir-Wert. */
  fortschritt: number;
  pruefTakt: PruefTakt;
  pruefAm: string;
  status: ZielStatus;
  bedarf: ZielBedarf;
  bezug?: { art: 'unser' | 'mein' | 'traum'; id: string };
  angelegt: string;
  geaendert: string;
}

export const ZIEL_GRENZEN = { karten: 60, titel: 160, warum: 400, hindernis: 300, aktivGemeinsam: 3, aktivPersoenlich: 1 } as const;

const gemeinsameArt = (a: ZielArt) => a !== 'meins';
/** Darf `person` die ganze Karte ändern? Gemeinsame: beide; persönliche: nur die Anlegerin. */
export const zielGehoert = (k: Pick<Zielkarte, 'art' | 'von'>, person: string) => gemeinsameArt(k.art) || !k.von || k.von === person;
/** Sieht `person` die Karte? */
export const zielSichtbar = (k: Pick<Zielkarte, 'art' | 'von' | 'sicht'>, person: string) => gemeinsameArt(k.art) || k.von === person || k.sicht === 'wir';

function bedarfSaeubern(roh: unknown): ZielBedarf {
  const o = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  const b: ZielBedarf = {};
  if (o.abende != null && o.abende !== '') {
    const n = Number(o.abende);
    if (!Number.isInteger(n) || n < 0 || n > 7) throw new ZukunftFehler('Abende je Woche: 0 bis 7.', 400);
    if (n) b.abende = n;
  }
  if (o.geld === true) b.geld = true;
  if (o.kraft === 'wenig' || o.kraft === 'mittel' || o.kraft === 'viel') b.kraft = o.kraft;
  return b;
}

/** Säubern beim Lesen (Altbestand bleibt lesbar, nichts wird gekürzt). */
export function zielkarteLesen(roh: unknown): Zielkarte | null {
  const o = (roh && typeof roh === 'object' ? roh : null) as Record<string, unknown> | null;
  if (!o || typeof o.id !== 'string' || typeof o.titel !== 'string') return null;
  const art = wahl(o.art, ZIEL_ARTEN, 'gemeinsam');
  return {
    id: o.id, von: personOk(o.von), titel: o.titel, art,
    traeger: typeof o.traeger === 'string' ? o.traeger : 'beide',
    sicht: art === 'meins' ? (o.sicht === 'wir' ? 'wir' : 'nurIch') : 'wir',
    warum: Array.isArray(o.warum) ? (o.warum as { person: string; text: string }[]).filter(w => w && typeof w.person === 'string' && typeof w.text === 'string') : [],
    wennDann: Array.isArray(o.wennDann) ? (o.wennDann as WennDann[]).filter(w => w && typeof w.wenn === 'string' && typeof w.dann === 'string') : [],
    hindernis: typeof o.hindernis === 'string' ? o.hindernis : '',
    hilfe: Array.isArray(o.hilfe) ? (o.hilfe as { person: string; wie: Hilfe[] }[]).filter(h => h && typeof h.person === 'string' && Array.isArray(h.wie)).map(h => ({ person: h.person, wie: h.wie.filter(w => HILFEN.includes(w)) })) : [],
    fortschritt: Math.max(0, Math.min(100, Math.round(Number(o.fortschritt) || 0))),
    pruefTakt: wahl(o.pruefTakt, PRUEF_TAKTE, 'monat'),
    pruefAm: typeof o.pruefAm === 'string' ? o.pruefAm : '',
    status: wahl(o.status, ZIEL_STATUS, 'aktiv'),
    bedarf: (() => { try { return bedarfSaeubern(o.bedarf); } catch { return {}; } })(),
    ...(o.bezug && typeof o.bezug === 'object' && typeof (o.bezug as { id?: unknown }).id === 'string'
      ? { bezug: { art: wahl((o.bezug as { art?: unknown }).art, ['unser', 'mein', 'traum'] as const, 'unser'), id: (o.bezug as { id: string }).id } } : {}),
    angelegt: typeof o.angelegt === 'string' ? o.angelegt : '',
    geaendert: typeof o.geaendert === 'string' ? o.geaendert : '',
  };
}

/**
 * Eine Zielkarte anlegen oder ändern (Teil-Merge NUR der mitgeschickten Felder). Regeln:
 *  - persönliche Karte einer anderen Person: nur eigene Zeilen (Warum, Hilfe) — alles andere 403;
 *  - Warum/Hilfe: jede Person nur ihre eigene Zeile;
 *  - `von`, `angelegt` setzt der Server.
 */
export function zielkarteSetzen(alt: Zielkarte | undefined, e: Record<string, unknown>, person: string, jetzt: string, heute: string): Zielkarte {
  const id = String(e.id ?? '');
  const eigene = !alt || zielGehoert(alt, person);
  const nurEigeneZeilen = ['warum', 'hilfe'];
  if (alt && !zielSichtbar(alt, person)) throw new ZukunftFehler('Nicht gefunden.', 404);
  if (alt && !eigene) {
    const fremd = Object.keys(e).filter(k => k !== 'id' && !nurEigeneZeilen.includes(k));
    if (fremd.length) throw new ZukunftFehler('Dieses persönliche Ziel gehört der anderen Person — du kannst nur dein Warum und deine Unterstützung ergänzen.', 403);
  }
  const b: Zielkarte = alt ? { ...alt } : {
    id, von: person, titel: '', art: 'gemeinsam', traeger: 'beide', sicht: 'wir', warum: [], wennDann: [], hindernis: '', hilfe: [],
    fortschritt: 0, pruefTakt: 'monat', pruefAm: '', status: 'aktiv', bedarf: {}, angelegt: jetzt, geaendert: jetzt,
  };
  if ('titel' in e) b.titel = txt(e.titel, ZIEL_GRENZEN.titel, 'Der Titel');
  if ('art' in e) b.art = wahl(e.art, ZIEL_ARTEN, b.art);
  if ('traeger' in e) b.traeger = e.traeger === 'beide' ? 'beide' : personOk(e.traeger) || 'beide';
  if ('sicht' in e) b.sicht = e.sicht === 'wir' ? 'wir' : 'nurIch';
  if (!gemeinsameArt(b.art)) { if (!alt && !('sicht' in e)) b.sicht = 'nurIch'; } else b.sicht = 'wir';
  if (b.art === 'meins') b.traeger = b.von || person;
  if ('wennDann' in e) b.wennDann = wennDannSaeubern(e.wennDann);
  if ('hindernis' in e) b.hindernis = txt(e.hindernis, ZIEL_GRENZEN.hindernis, 'Das Hindernis');
  if ('fortschritt' in e) {
    const n = Number(e.fortschritt);
    if (!Number.isFinite(n) || n < 0 || n > 100) throw new ZukunftFehler('Fortschritt: 0 bis 100.', 400);
    b.fortschritt = Math.round(n);
  }
  if ('pruefTakt' in e) b.pruefTakt = wahl(e.pruefTakt, PRUEF_TAKTE, b.pruefTakt);
  if ('pruefAm' in e) b.pruefAm = tagOderLeer(e.pruefAm, 'Der Prüftermin');
  if ('status' in e) b.status = wahl(e.status, ZIEL_STATUS, b.status);
  if ('bedarf' in e) b.bedarf = bedarfSaeubern(e.bedarf);
  if ('bezug' in e) {
    const z = e.bezug as { art?: unknown; id?: unknown } | null;
    if (!z) delete b.bezug;
    else if (typeof z.id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(z.id)) b.bezug = { art: wahl(z.art, ['unser', 'mein', 'traum'] as const, 'unser'), id: z.id };
    else throw new ZukunftFehler('Der Bezug ist ungültig.', 400);
  }
  if ('warum' in e) {
    const t = txt(typeof e.warum === 'string' ? e.warum : (e.warum as { text?: unknown } | null)?.text, ZIEL_GRENZEN.warum, 'Das Warum');
    b.warum = eigeneZeileSetzen(b.warum, t ? { person, text: t } : null, person);
  }
  if ('hilfe' in e) {
    const wie = (Array.isArray(e.hilfe) ? e.hilfe : []).filter((w): w is Hilfe => HILFEN.includes(w as Hilfe));
    b.hilfe = eigeneZeileSetzen(b.hilfe, wie.length ? { person, wie: [...new Set(wie)] } : null, person);
  }
  if (!b.titel) throw new ZukunftFehler('Das Ziel braucht einen Titel.', 400);
  if (!b.pruefAm && b.status === 'aktiv') b.pruefAm = heute;
  b.geaendert = jetzt;
  return b;
}

/**
 * Obergrenze aktiver Ziele (Riediger & Freund, Ableitung): höchstens drei gemeinsame (gemeinsam · Familie · Neues) und je Person eines.
 * Liefert den Satz, wenn `neu` die Grenze reißen würde — sonst null.
 */
export function zielGrenzeVerletzt(karten: readonly Zielkarte[], neu: Zielkarte): string | null {
  if (neu.status !== 'aktiv') return null;
  const aktiv = karten.filter(k => k.id !== neu.id && k.status === 'aktiv');
  if (gemeinsameArt(neu.art)) {
    if (aktiv.filter(k => gemeinsameArt(k.art)).length >= ZIEL_GRENZEN.aktivGemeinsam) return `Höchstens ${ZIEL_GRENZEN.aktivGemeinsam} gemeinsame Ziele gleichzeitig — pausiert oder legt eines ab, dann ist Platz. Weniger ist hier mehr.`;
  } else if (aktiv.filter(k => !gemeinsameArt(k.art) && k.von === neu.von).length >= ZIEL_GRENZEN.aktivPersoenlich) {
    return 'Ein persönliches Ziel gleichzeitig reicht — pausiere oder lege das andere ab, dann ist Platz.';
  }
  return null;
}

// ── Annäherung statt Vermeidung (Impett 2005) ────────────────────────────────────────────────────────────────────────────────────
const VERMEIDUNG = /\b(nicht|nie|kein|keine|keinen|weniger|aufhören|aufhoeren|vermeiden|ohne streit|nicht mehr|schluss mit|abgewöhnen|reduzieren)\b/i;
/** Ist der Titel als Vermeidung formuliert? Dann schlägt Maki vor, ihn auf Gewinn umzuformulieren — nie Pflicht. */
export const istVermeidung = (titel: string): boolean => VERMEIDUNG.test(titel);
export const ANNAEHERUNG_SATZ = 'Klingt nach etwas, das ihr vermeiden wollt. Was gewinnt ihr stattdessen? Zum Beispiel „Jeden Sonntagvormittag Familienzeit ohne Handy“ statt „weniger arbeiten am Wochenende“.';

// ── Konfliktprüfung (Toma) — nur über Karten, die die Person sieht ───────────────────────────────────────────────────────────────
export interface ZielKonflikt { art: 'abende' | 'geld' | 'kraft'; satz: string; ids: string[] }
/** Wo konkurrieren aktive Ziele um dieselben Abende, dasselbe Geld, dieselbe Kraft? `freieAbende` = was die Woche hergibt (Vorgabe 4). */
export function zielKonflikte(karten: readonly Zielkarte[], freieAbende = 4): ZielKonflikt[] {
  const aktiv = karten.filter(k => k.status === 'aktiv');
  const aus: ZielKonflikt[] = [];
  const abende = aktiv.filter(k => (k.bedarf.abende ?? 0) > 0);
  const summe = abende.reduce((n, k) => n + (k.bedarf.abende ?? 0), 0);
  if (abende.length >= 2 && summe > freieAbende) aus.push({ art: 'abende', ids: abende.map(k => k.id), satz: `Zusammen wollen eure Ziele ${summe} Abende pro Woche — mehr, als eine Woche meist hergibt. Welches darf gerade kleiner sein?` });
  const geld = aktiv.filter(k => k.bedarf.geld);
  if (geld.length >= 2) aus.push({ art: 'geld', ids: geld.map(k => k.id), satz: 'Mehrere Ziele brauchen Geld zur selben Zeit. Passt das zu euren Sparzielen — oder kommt eines später?' });
  const kraft = aktiv.filter(k => k.bedarf.kraft === 'viel');
  if (kraft.length >= 2) aus.push({ art: 'kraft', ids: kraft.map(k => k.id), satz: 'Zwei Ziele brauchen gerade viel Kraft. Vielleicht trägt eines, das andere ruht für ein paar Wochen.' });
  return aus;
}

/** Fällige Prüftermine (heute oder früher) aktiver Karten — erscheinen im Monats-/Quartalsrückblick. Kein „überfällig“. */
export const zieleFaellig = (karten: readonly Zielkarte[], heute: string): Zielkarte[] =>
  karten.filter(k => k.status === 'aktiv' && k.pruefAm && k.pruefAm <= heute);
