// ─── Monats-Check-up zu zweit „Wie geht es uns?“ — reine Logik (28.11.) ───────
// Einmal im Monat beantwortet jede Person für sich vier feste Fragen (lib/familie/monats-check.ts `FRAGEN`). Bestand
// `monats-check--<haushalt>` (Server: monats-check-server.ts, Route /api/familie/monats-check).
//
// Sicht (EINE Filterstelle `monatFuerPerson`): die Antworten der anderen Person sieht man erst nach der eigenen im selben Monat
// („hat geantwortet“) — wie beim Wochen-Check. Keine Zahlen, keine Bewertung, kein „verpasst“: ein Monat ohne Antworten ist einfach leer.
// Ergebnis wird erst per Klick zu Aufgabe / Vereinbarung / Date (über die vorhandenen Schreibwege der Oberfläche).
// Nichts Persönliches im Code — die Fragen sind neutral, Namen kommen aus den Konten.

export type Frage = 'gut' | 'danke' | 'wunsch' | 'thema';
export const FRAGEN: readonly Frage[] = ['gut', 'danke', 'wunsch', 'thema'];
export const FRAGE_TEXT: Record<Frage, string> = {
  gut: 'Was lief diesen Monat gut bei uns?',
  danke: 'Wofür danke ich dir?',
  wunsch: 'Was wünsche ich mir für den nächsten Monat?',
  thema: 'Ein Thema, über das wir reden sollten',
};
/** Ruhiger Satz, der zu professioneller Hilfe ermutigt — immer sichtbar, nie als Urteil. */
export const HILFE_SATZ = 'Wenn ein Thema immer wiederkommt oder schwer wird: Eine Paarberatung ist ein Zeichen von Stärke, kein Scheitern.';

export type Antworten = Partial<Record<Frage, string>>;
export interface MonatsEintrag { person: string; am: string; antworten: Antworten }
export interface CheckMonat { monat: string; eintraege: MonatsEintrag[] }
export interface MonatsCheck { monate: CheckMonat[] }
export interface MonatsEintragSicht { person: string; am: string; verborgen?: true; antworten?: Antworten }

export const LEER: MonatsCheck = { monate: [] };
export const GRENZEN = { monate: 240, text: 600 } as const;

export class MonatsCheckFehler extends Error { constructor(public status: 400 | 413, text: string) { super(text); } }

export function antwortenSaeubern(roh: unknown): Antworten {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  const a: Antworten = {};
  for (const f of FRAGEN) {
    const v = r[f];
    if (v == null || v === '') continue;
    if (typeof v !== 'string') throw new MonatsCheckFehler(400, 'Bitte Text.');
    const t = v.normalize('NFC').replace(/[ \t]+/g, ' ').trim();
    if (t.length > GRENZEN.text) throw new MonatsCheckFehler(413, `Höchstens ${GRENZEN.text} Zeichen je Antwort. Nichts gespeichert.`);
    if (t) a[f] = t;
  }
  return a;
}

export function monatsCheckSaeubern(roh: unknown): MonatsCheck {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Partial<MonatsCheck>;
  return {
    monate: Array.isArray(r.monate)
      ? r.monate.filter(m => m && typeof m.monat === 'string' && Array.isArray(m.eintraege))
        .map(m => ({ monat: m.monat, eintraege: m.eintraege.filter(e => e && typeof e.person === 'string' && e.antworten && typeof e.antworten === 'object') }))
      : [],
  };
}

/** Eigene Antworten des Monats setzen (ersetzt nur die eigenen, nie fremde). */
export function monatsCheckAnwenden(c: MonatsCheck, op: { monat: string; antworten: Antworten }, person: string, jetzt: string): MonatsCheck {
  if (!/^\d{4}-\d{2}$/.test(op.monat)) throw new MonatsCheckFehler(400, 'Monat ungültig.');
  if (!Object.keys(op.antworten).length) throw new MonatsCheckFehler(400, 'Bitte mindestens eine Frage beantworten.');
  const eintrag: MonatsEintrag = { person, am: jetzt, antworten: op.antworten };
  const da = c.monate.find(m => m.monat === op.monat);
  if (!da && c.monate.length >= GRENZEN.monate) throw new MonatsCheckFehler(413, `Höchstens ${GRENZEN.monate} Monate. Nichts gespeichert.`);
  const monate = da
    ? c.monate.map(m => m.monat === op.monat ? { ...m, eintraege: [...m.eintraege.filter(e => e.person !== person), eintrag] } : m)
    : [...c.monate, { monat: op.monat, eintraege: [eintrag] }].sort((a, b) => a.monat.localeCompare(b.monat));
  return { monate };
}

/** EINE Filterstelle: Antworten der anderen erst nach der eigenen im selben Monat. */
export function monatFuerPerson(m: CheckMonat, person: string): { monat: string; eintraege: MonatsEintragSicht[] } {
  const selbst = m.eintraege.some(e => e.person === person);
  return {
    monat: m.monat,
    eintraege: m.eintraege.map(e => e.person === person || selbst
      ? { person: e.person, am: e.am, antworten: { ...e.antworten } }
      : { person: e.person, am: e.am, verborgen: true as const }),
  };
}

export function monatsCheckFuerPerson(c: MonatsCheck, person: string, letzte = 12) {
  return c.monate.slice(-letzte).map(m => monatFuerPerson(m, person));
}

/** Ruhiger Satz zum Stand des Monats — nie „überfällig“, nie eine Zahl. */
export function monatsSatz(m: { eintraege: MonatsEintragSicht[] }, person: string, name: (p: string) => string): string {
  const eigen = m.eintraege.some(e => e.person === person);
  const andere = m.eintraege.filter(e => e.person !== person);
  if (!eigen) return andere.length
    ? `${andere.map(e => name(e.person)).join(' und ')} hat schon geantwortet — wenn du magst, antworte auch, dann seht ihr beide.`
    : 'Nehmt euch eine ruhige halbe Stunde. Jede Person antwortet für sich, danach lest ihr gemeinsam.';
  if (!andere.length) return 'Danke. Sobald dein Gegenüber geantwortet hat, könnt ihr eure Antworten zusammen lesen.';
  return 'Ihr habt beide geantwortet — lest in Ruhe und sucht euch höchstens eine Sache aus, die ihr angeht.';
}

// ── Konto löschen / Export ───────────────────────────────────────────────────
export function monatsCheckOhnePerson(c: MonatsCheck, person: string): { check: MonatsCheck; anzahl: number } {
  let anzahl = 0;
  const monate = c.monate.map(m => {
    const rest = m.eintraege.filter(e => e.person !== person);
    anzahl += m.eintraege.length - rest.length;
    return { ...m, eintraege: rest };
  }).filter(m => m.eintraege.length);
  return { check: { monate }, anzahl };
}

export function monatsCheckVonPerson(c: MonatsCheck, person: string): (MonatsEintrag & { monat: string })[] {
  return c.monate.flatMap(m => m.eintraege.filter(e => e.person === person).map(e => ({ ...e, monat: m.monat })));
}
