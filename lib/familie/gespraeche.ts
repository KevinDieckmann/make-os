// ─── Gespräche zu zweit — Etappe B der privaten App (29.11.) — reine Regeln ─────────────────────────────────────────────────────────
// PRIVAT_PAAR_PLAN.md › Etappe B, Bericht „Paar App Gespräche Ziele Visionboard“ (Rang 1, 2, 3, 7, 8, 9, 12). Client- UND serversicher.
// Bestand `paar-gespraeche--<haushalt>` (EINE Lese-/Schreibstelle lib/familie/gespraeche-server.ts, Schreibregeln mit Stand in
// gespraeche-schreiben.ts, Route /api/familie/gespraeche). Die Familie (`familie--<haushalt>`) wird hier nur GELESEN — Tagesfragen,
// gute Nachrichten, Wertschätzungen und Stress-Checks schreibt weiter allein /api/familie.
//
// Was hier liegt:
//   • reaktionen    — der Antwort-Schritt nach dem Aufdecken (Tagesfrage) und nach einer guten Nachricht: kurze Antwort, die die erste
//                     Person sieht. Kein Like, kein Zähler, keine Anzeige „hat nicht reagiert“.
//   • tiefe, wahlen — wie tief die tägliche Frage höchstens geht, wer Ebene 4 eingeladen hat, Überspringen/„tiefer“ für heute.
//   • stressphasen  — eigener Tipp „gerade ist viel los“: Fragen leichter, privater Hinweis an die andere Person.
//   • wochen        — das Wochengespräch: drei Fragen mit steigender Tiefe, ein Fortschritt je Person, eine Sache für nächste Woche.
//   • reflexionen   — Konflikt-Reflexion (Finkel 2013): dreimal im Jahr sieben Minuten, jeder für sich, danach optional teilen.
// Leitplanken: keine Punkte, keine Serien, kein „du hast nicht …“, Konfliktthemen nie als Mitteilung, alles überspringbar.
// Nichts Persönliches im Code — Namen kommen aus den Konten.

import type { Familie, StressCheck, Reparatur, Vision } from './typen';
import type { TagesFrage } from './paar-fragen';
import { benutztAus, naechsteFrage, frageDesTages, type FrageLage } from './tiefe';
import { naechsteDateSlots } from './paar';
import { wocheVon } from './spiele';

// ── Formen ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type Anstoss = 'nachfrage' | 'freude' | 'schaetzen';
export interface Reaktion { id: string; von: string; an: string; am: string; bezug: { art: 'tagesfrage' | 'gute'; id: string }; anstoss: Anstoss; text: string; geaendertAm?: string; gesehenAm?: string }
export interface TiefeEinstellung { hoechste: 1 | 2 | 3; ebene4: string[] }
export interface TagesWahl { datum: string; frageId: string; von: string; am: string; grund: 'weiter' | 'tiefe' }
export interface Stressphase { id: string; von: string; am: string; ab: string; bis: string; sichtbarkeit: 'paar' | 'nur-ich'; beendetAm?: string }
export interface WochenEintrag { person: string; am: string; fortschritt?: string }
export interface Wochengespraech { woche: string; datum: string; fragen: string[]; eintraege: WochenEintrag[]; vorhaben?: { text: string; von: string; am: string } }
export interface Reflexion { id: string; von: string; am: string; tertial: string; text: string; geteilt: boolean; geaendertAm?: string; geteiltAm?: string }
export interface PaarGespraeche {
  reaktionen: Reaktion[]; tiefe?: TiefeEinstellung; wahlen: TagesWahl[]; stressphasen: Stressphase[]; wochen: Wochengespraech[]; reflexionen: Reflexion[];
}

export const LEER: PaarGespraeche = { reaktionen: [], wahlen: [], stressphasen: [], wochen: [], reflexionen: [] };
export const TIEFE_VORGABE: TiefeEinstellung = { hoechste: 2, ebene4: [] };

/** Grenzen — darüber 413, nie gekürzt. */
export const GRENZEN = { reaktion: 500, fortschritt: 300, vorhaben: 300, reflexion: 4000, liste: 10_000, stressTage: 14 } as const;

/** Die drei Anstöße unter der aufgedeckten Antwort (Gable 2004: aktiv-konstruktiv — nachfragen, mitfreuen, würdigen). */
export const ANSTOESSE: readonly { id: Anstoss; titel: string; platzhalter: string }[] = [
  { id: 'nachfrage', titel: 'Frag eine Sache nach', platzhalter: 'Was möchtest du genauer wissen?' },
  { id: 'freude', titel: 'Was freut dich daran?', platzhalter: 'Mich freut daran, dass …' },
  { id: 'schaetzen', titel: 'Sag, was du schätzt', platzhalter: 'Ich schätze daran …' },
];
export const istAnstoss = (v: unknown): v is Anstoss => ANSTOESSE.some(a => a.id === v);

/** Der Hinweis an die andere Person, wenn eine Stressphase geteilt ist (Bolger 2000: unsichtbare Unterstützung). */
export const ENTLASTEN_TEXT = 'Heute vielleicht still entlasten — ohne es anzusprechen.';
export const STRESS_EIGEN_TEXT = 'Maki hält eure Fragen leicht, solange viel los ist. Du musst nichts tun.';

/** Schreibanstoß der Konflikt-Reflexion (Finkel et al. 2013, sinngemäß; sieben Minuten, jeder für sich). */
export const REFLEXION_SCHRITTE: readonly string[] = [
  'Denk an eure letzte Meinungsverschiedenheit — egal wie klein. Schreib kurz auf, worum es ging.',
  'Stell dir eine ruhige dritte Person vor, die euch beide mag und nur das Beste für euch will. Wie würde sie die Sache sehen?',
  'Was hilft dir, beim nächsten Mal so auf eine Meinungsverschiedenheit zu schauen wie diese Person?',
];
export const REFLEXION_MINUTEN = 7;

// ── Säubern (Lesen) ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

const liste = <T,>(v: unknown, ok: (x: Record<string, unknown>) => boolean): T[] =>
  (Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && ok(x as Record<string, unknown>)) as T[] : []);
const s = (v: unknown) => typeof v === 'string';

export function gespraecheSaeubern(roh: unknown): PaarGespraeche {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  const t = r.tiefe as Record<string, unknown> | undefined;
  return {
    reaktionen: liste<Reaktion>(r.reaktionen, x => s(x.id) && s(x.von) && s(x.an) && s(x.text) && !!x.bezug),
    ...(t && [1, 2, 3].includes(t.hoechste as number) ? { tiefe: { hoechste: t.hoechste as 1 | 2 | 3, ebene4: Array.isArray(t.ebene4) ? (t.ebene4 as unknown[]).filter(s) as string[] : [] } } : {}),
    wahlen: liste<TagesWahl>(r.wahlen, x => s(x.datum) && s(x.frageId) && s(x.am)),
    stressphasen: liste<Stressphase>(r.stressphasen, x => s(x.id) && s(x.von) && s(x.ab) && s(x.bis)),
    wochen: liste<Wochengespraech>(r.wochen, x => s(x.woche) && Array.isArray(x.fragen) && Array.isArray(x.eintraege)),
    reflexionen: liste<Reflexion>(r.reflexionen, x => s(x.id) && s(x.von) && s(x.tertial) && s(x.text)),
  };
}

// ── Sicht (EINE Filterstelle) ────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Was `person` aus dem Bestand bekommt: Reaktionen nur, wenn sie sie schrieb oder sie ihr gelten; fremde Stressphasen nur geteilt (ohne
 * Beendet-Spur); fremde Reflexionen nur geteilt — eine ungeteilte taucht nicht einmal als „hat geschrieben“ auf.
 */
export function gespraecheFuerPerson(g: PaarGespraeche, person: string): PaarGespraeche {
  return {
    reaktionen: g.reaktionen.filter(r => r.von === person || r.an === person),
    ...(g.tiefe ? { tiefe: g.tiefe } : {}),
    wahlen: g.wahlen,
    stressphasen: g.stressphasen.filter(p => p.von === person || p.sichtbarkeit === 'paar'),
    wochen: g.wochen,
    reflexionen: g.reflexionen.filter(r => r.von === person || r.geteilt),
  };
}

// ── Tiefe und Frage des Tages ────────────────────────────────────────────────────────────────────────────────────────────────────

const plus = (tag: string, n: number) => { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const zwischen = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/** Ebene 4 ist offen, wenn ALLE Personen des Haushalts (mindestens zwei) sie eingeladen haben. */
export const ebene4Offen = (t: TiefeEinstellung | undefined, personen: readonly string[]) =>
  personen.length >= 2 && personen.every(p => (t?.ebene4 ?? []).includes(p));

/** Ist gerade Stress im Haushalt? Für die gemeinsame Frage zählt jede aktive Phase und jeder Stress-Check von heute ab „ziemlich viel“. */
export function stressAktiv(phasen: readonly Stressphase[], checks: readonly Pick<StressCheck, 'datum' | 'belastung'>[] | undefined, heute: string): boolean {
  return phasen.some(p => !p.beendetAm && p.ab <= heute && heute <= p.bis) || (checks ?? []).some(c => c.datum === heute && c.belastung >= 2);
}

/** Lage für die Rotation aus Bestand + Antworten (ROH — die Frage ist für alle dieselbe; nach außen geht nur die Frage selbst). */
export function frageLage(g: PaarGespraeche, antworten: FrageLage['antworten'], stress: boolean): FrageLage {
  return {
    antworten, wahlen: g.wahlen, stress, hoechste: (g.tiefe ?? TIEFE_VORGABE).hoechste,
    woche: g.wochen.flatMap(w => w.fragen.map(frageId => ({ frageId, datum: w.datum }))),
  };
}
export const frageHeute = (g: PaarGespraeche, antworten: FrageLage['antworten'], stress: boolean, heute: string): TagesFrage =>
  frageDesTages(frageLage(g, antworten, stress), heute);

/** Andere Frage derselben Ebene bzw. eine Frage der gewählten Ebene für heute (die aktuelle kommt nicht gleich wieder). */
export function frageWechseln(g: PaarGespraeche, antworten: FrageLage['antworten'], stress: boolean, heute: string, aktuell: TagesFrage, ebene: TagesFrage['tiefe']): TagesFrage {
  return naechsteFrage(ebene, benutztAus(frageLage(g, antworten, stress)), { stress: stress && ebene === 1, ausser: new Set([aktuell.id]) });
}

// ── Stressmodus ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const phaseAktiv = (p: Stressphase, heute: string) => !p.beendetAm && p.ab <= heute && heute <= p.bis;

/**
 * Für wen `person` heute still entlasten könnte: andere Personen mit einer GETEILTEN aktiven Phase oder einem geteilten Stress-Check von heute ab
 * „ziemlich viel“. Nie die eigene, nie „nur ich“. Kein Satz an die gestresste Person selbst.
 */
export function entlastenFuer(phasen: readonly Stressphase[], checks: readonly StressCheck[] | undefined, person: string, heute: string): string[] {
  const aus = new Set<string>();
  for (const p of phasen) if (p.von !== person && p.sichtbarkeit === 'paar' && phaseAktiv(p, heute)) aus.add(p.von);
  for (const c of checks ?? []) if (c.von !== person && c.sichtbarkeit !== 'nur-ich' && c.datum === heute && c.belastung >= 2) aus.add(c.von);
  return [...aus];
}

// ── Gute Nachrichten und Antwort-Schritt ─────────────────────────────────────────────────────────────────────────────────────────

/** Antworten auf eine Antwort, die für `person` neu sind (ihr gelten, nicht gesehen). Kein Gegenstück „nicht reagiert“. */
export const reaktionenNeu = (l: readonly Reaktion[], person: string) => l.filter(r => r.an === person && r.von !== person && !r.gesehenAm);

/**
 * Angebote „Magst du das teilen?“ aus EIGENEN privaten Zielen und Meilensteinen, die in den letzten 7 Tagen erledigt sind — nur Titel, nie
 * Business (der Aufrufer liest nur Privates), nie schon Geteiltes, nie automatisch gepostet.
 */
export function guteAngebote(erledigt: readonly { id: string; titel: string; erledigtAm?: string; art: 'ziel' | 'meilenstein' }[], geteilteTexte: readonly string[], heute: string, max = 3) {
  const geteilt = new Set(geteilteTexte.map(t => t.trim()));
  return erledigt
    .filter(e => e.titel.trim() && e.erledigtAm && zwischen(e.erledigtAm.slice(0, 10), heute) <= 7 && zwischen(e.erledigtAm.slice(0, 10), heute) >= 0)
    .filter(e => !geteilt.has(angebotText(e)) && !geteilt.has(e.titel.trim()))
    .sort((a, b) => (b.erledigtAm ?? '').localeCompare(a.erledigtAm ?? ''))
    .slice(0, max)
    .map(e => ({ id: e.id, titel: e.titel.trim(), art: e.art, text: angebotText(e) }));
}
export const angebotText = (e: { titel: string; art: 'ziel' | 'meilenstein' }) => `${e.art === 'ziel' ? 'Ziel erreicht' : 'Geschafft'}: ${e.titel.trim()}`;

// ── Wochengespräch ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Montag der ISO-Woche eines Tages. */
const montagVon = (tag: string) => plus(tag, -((new Date(`${tag}T12:00:00Z`).getUTCDay() + 6) % 7));

/** Der Tag des Wochengesprächs: ein Date-Slot dieser Woche, sonst Sonntag. */
export function wochenTermin(heute: string, slot: NonNullable<Familie['einstellungen']['paar']>['dateSlot']): string {
  const mo = montagVon(heute), so = plus(mo, 6);
  const imSlot = naechsteDateSlots(slot ?? null, mo, 3).find(t => t >= mo && t <= so);
  return imSlot ?? so;
}

/** Drei Fragen mit steigender Tiefe (Ebene 1 → 2 → 3), jeweils die am längsten nicht benutzte — nie die tiefste zuerst. */
export function wochenFragen(g: PaarGespraeche, antworten: FrageLage['antworten'], stress: boolean): TagesFrage[] {
  const benutzt = benutztAus(frageLage(g, antworten, stress));
  const f1 = naechsteFrage(1, benutzt, { stress });
  const f2 = naechsteFrage(2, benutzt);
  const f3 = naechsteFrage(stress ? 2 : 3, benutzt, { ausser: new Set([f2.id]) });
  return [f1, f2, f3];
}

/**
 * Makis Vorbereitung — Regelwerk, kein Modell: die drei Fragen, an was die Person beim Fortschritt denken könnte (NUR ihre eigenen privaten
 * Ziele und ihre Vision-Ziele, nur Titel, nur für sie selbst), und was ihr euch letzte Woche vorgenommen habt.
 */
export function wochenSaetze(w: Pick<Wochengespraech, 'eintraege' | 'vorhaben'>, vorwoche: Wochengespraech | undefined, person: string, stress: boolean, termin: string, heute: string): string[] {
  const aus: string[] = [];
  if (termin === heute) aus.push('Heute ist euer Wochengespräch — zehn, zwanzig Minuten reichen.');
  else aus.push('Euer Wochengespräch ist kurz: drei Fragen, je ein Fortschritt, eine Sache für nächste Woche. Alles ist freiwillig.');
  if (vorwoche?.vorhaben) aus.push(`Letzte Woche wolltet ihr: „${vorwoche.vorhaben.text}“ — wie ist es gelaufen?`);
  if (stress) aus.push('Gerade ist viel los — Maki hat die Fragen leichter gewählt.');
  if (!w.eintraege.some(e => e.person === person && e.fortschritt)) aus.push('Was ist dir diese Woche vorangegangen? Ein Satz genügt.');
  return aus;
}

export const wocheDes = (heute: string) => wocheVon(heute);

// ── Konflikt-Reflexion ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Drittel des Jahres: Januar–April T1, Mai–August T2, September–Dezember T3. */
export const tertialVon = (heute: string) => `${heute.slice(0, 4)}-T${Math.ceil(Number(heute.slice(5, 7)) / 4)}`;

/**
 * Bietet Maki die Reflexion an? Nur, wenn die Person in diesem Drittel noch keine geschrieben hat UND in den letzten drei Tagen keine
 * Reparatur begonnen wurde — nie direkt nach einem Streit, nie als Mitteilung (nur eine ruhige Karte).
 */
export function reflexionAnbieten(reflexionen: readonly Reflexion[], reparaturen: readonly Pick<Reparatur, 'datum'>[], person: string, heute: string): boolean {
  if (reflexionen.some(r => r.von === person && r.tertial === tertialVon(heute))) return false;
  return !reparaturen.some(r => typeof r.datum === 'string' && zwischen(r.datum, heute) >= 0 && zwischen(r.datum, heute) <= 3);
}

// ── Fortschritt-Ideen aus eigenen Zielen (nur Titel, nur die Person selbst) ──────────────────────────────────────────────────────

export function eigeneZielIdeen(visionen: readonly Vision[], eigeneZiele: readonly { titel: string }[], person: string, jahr: number, max = 3): string[] {
  const v = visionen.find(x => x.jahr === jahr)?.ziele.filter(z => z.von === person && !z.erreicht).map(z => z.text) ?? [];
  return Array.from(new Set([...eigeneZiele.map(z => z.titel), ...v].map(t => t.trim()).filter(Boolean))).slice(0, max);
}

// ── Konto löschen / Export ───────────────────────────────────────────────────────────────────────────────────────────────────────

export const GELOESCHT = '[gelöscht]';

/** Einträge der Person fallen weg; gemeinsame Vorhaben bleiben ohne Namen; Tageswahlen (nur Kennungen) ohne Namen. */
export function gespraecheOhnePerson(g: PaarGespraeche, person: string): { gespraeche: PaarGespraeche; anzahl: number } {
  let anzahl = 0;
  const zaehl = <T,>(l: T[], weg: (x: T) => boolean) => { const r = l.filter(x => !weg(x)); anzahl += l.length - r.length; return r; };
  const reaktionen = zaehl(g.reaktionen, r => r.von === person || r.an === person);
  const stressphasen = zaehl(g.stressphasen, p => p.von === person);
  const reflexionen = zaehl(g.reflexionen, r => r.von === person);
  const wahlen = g.wahlen.map(w => (w.von === person ? (anzahl++, { ...w, von: GELOESCHT }) : w));
  const wochen = g.wochen.map(w => {
    const eintraege = w.eintraege.filter(e => e.person !== person);
    anzahl += w.eintraege.length - eintraege.length;
    const vorhaben = w.vorhaben && w.vorhaben.von === person ? (anzahl++, { ...w.vorhaben, von: GELOESCHT }) : w.vorhaben;
    return { ...w, eintraege, ...(vorhaben ? { vorhaben } : {}) };
  });
  const tiefe = g.tiefe ? { ...g.tiefe, ebene4: g.tiefe.ebene4.filter(p => p !== person) } : undefined;
  if (g.tiefe && tiefe && tiefe.ebene4.length !== g.tiefe.ebene4.length) anzahl++;
  return { gespraeche: { reaktionen, ...(tiefe ? { tiefe } : {}), wahlen, stressphasen, wochen, reflexionen }, anzahl };
}

/** Art. 15: was die Person selbst eingetragen hat (ihre Reaktionen, Tageswahlen, Phasen, Wochen-Einträge und Vorhaben, Reflexionen). */
export function gespraecheVonPerson(g: PaarGespraeche, person: string): unknown[] {
  return [
    ...g.reaktionen.filter(r => r.von === person).map(r => ({ art: 'reaktion', ...r })),
    ...g.wahlen.filter(w => w.von === person).map(w => ({ art: 'tageswahl', ...w })),
    ...g.stressphasen.filter(p => p.von === person).map(p => ({ art: 'stressphase', ...p })),
    ...g.wochen.flatMap(w => [
      ...w.eintraege.filter(e => e.person === person).map(e => ({ art: 'wochengespraech', woche: w.woche, ...e })),
      ...(w.vorhaben?.von === person ? [{ art: 'wochen-vorhaben', woche: w.woche, ...w.vorhaben }] : []),
    ]),
    ...g.reflexionen.filter(r => r.von === person).map(r => ({ art: 'reflexion', ...r })),
    ...(g.tiefe?.ebene4.includes(person) ? [{ art: 'ebene4-einladung' }] : []),
  ];
}
