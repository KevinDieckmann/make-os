// ─── Wochen-Check zu zweit — reine Logik (28.11.) ────────────────────────────
// Einmal je ISO-Woche schätzt jede Person für sich ein, wie es lief: Gesundheit · Sport · Routinen · Beziehung (1–5),
// dazu ein Satz „Das wünsche ich mir nächste Woche“ und optional ein Dank. Bestand `wochen-check--<haushalt>`
// (Server: lib/familie/wochen-check-server.ts, Route /api/familie/wochen-check).
//
// Sicht (EINE Filterstelle `checkFuerPerson`):
//   • Den Eintrag der anderen Person sieht man erst nach dem eigenen in derselben Woche („hat eingetragen“).
//   • Gesundheit und Sport sind Selbsteinschätzungen zur Gesundheit (Art. 9) — die Werte der anderen Person kommen nur an,
//     wenn sie ihre Gesundheit mit der fragenden Person teilt (`teiltGesundheit`, vom Server aus den Konten gerechnet).
//   • Eigene Gesundheits-/Sportwerte speichert nur, wer der Verarbeitung (a) zugestimmt hat — sonst fallen sie weg.
// Maki fasst zusammen nach Regeln (kein Modell): niedrigster Bereich, Unterschiede, Wünsche, Verlauf.
// Nichts Persönliches im Code — Texte sind neutral, Namen kommen aus den Konten.

export type Bereich = 'gesundheit' | 'sport' | 'routinen' | 'beziehung';
export const BEREICHE: readonly Bereich[] = ['gesundheit', 'sport', 'routinen', 'beziehung'];
export const GESUNDHEIT_BEREICHE: ReadonlySet<Bereich> = new Set(['gesundheit', 'sport']);
export const BEREICH_NAME: Record<Bereich, string> = { gesundheit: 'Gesundheit', sport: 'Sport', routinen: 'Routinen', beziehung: 'Beziehung' };

export type Werte = Partial<Record<Bereich, number>>;
export interface CheckEintrag { person: string; am: string; werte: Werte; wunsch?: string; dank?: string }
export interface CheckWoche { woche: string; eintraege: CheckEintrag[] }
export interface WochenCheck { wochen: CheckWoche[] }

/** Eintrag der anderen Person in der Sicht: verborgen bis zum eigenen; Gesundheitswerte nur geteilt. */
export interface CheckEintragSicht { person: string; am: string; verborgen?: true; werte?: Werte; ohneGesundheit?: true; wunsch?: string; dank?: string }

export const LEER: WochenCheck = { wochen: [] };
export const GRENZEN = { wochen: 260, text: 300 } as const;

export class CheckFehler extends Error { constructor(public status: 400 | 409 | 413, text: string) { super(text); } }

const text = (v: unknown, feld: string): string | undefined => {
  if (v == null || v === '') return undefined;
  if (typeof v !== 'string') throw new CheckFehler(400, `${feld}: bitte Text.`);
  const t = v.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (t.length > GRENZEN.text) throw new CheckFehler(413, `${feld}: höchstens ${GRENZEN.text} Zeichen. Nichts gespeichert.`);
  return t || undefined;
};

export function werteSaeubern(roh: unknown, mitGesundheit: boolean): Werte {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  const w: Werte = {};
  for (const b of BEREICHE) {
    const v = r[b];
    if (v == null) continue;
    if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 5) throw new CheckFehler(400, `${BEREICH_NAME[b]}: bitte 1 bis 5.`);
    if (GESUNDHEIT_BEREICHE.has(b) && !mitGesundheit) continue;
    w[b] = v as number;
  }
  return w;
}

export function checkSaeubern(roh: unknown): WochenCheck {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Partial<WochenCheck>;
  return {
    wochen: Array.isArray(r.wochen)
      ? r.wochen.filter(w => w && typeof w.woche === 'string' && Array.isArray(w.eintraege))
        .map(w => ({ woche: w.woche, eintraege: w.eintraege.filter(e => e && typeof e.person === 'string' && e.werte && typeof e.werte === 'object') }))
      : [],
  };
}

export interface CheckOp { woche: string; werte: Werte; wunsch?: unknown; dank?: unknown }

/** Eigenen Eintrag der Woche setzen (ersetzt den eigenen, nie fremde). */
export function checkAnwenden(c: WochenCheck, op: CheckOp, person: string, jetzt: string): WochenCheck {
  if (!/^\d{4}-W\d{2}$/.test(op.woche)) throw new CheckFehler(400, 'Woche ungültig.');
  if (!Object.keys(op.werte).length) throw new CheckFehler(400, 'Bitte mindestens einen Bereich einschätzen.');
  const eintrag: CheckEintrag = { person, am: jetzt, werte: op.werte };
  const wunsch = text(op.wunsch, 'Wunsch');
  const dank = text(op.dank, 'Dank');
  if (wunsch) eintrag.wunsch = wunsch;
  if (dank) eintrag.dank = dank;
  const da = c.wochen.find(w => w.woche === op.woche);
  if (!da && c.wochen.length >= GRENZEN.wochen) throw new CheckFehler(413, `Höchstens ${GRENZEN.wochen} Wochen. Nichts gespeichert.`);
  const wochen = da
    ? c.wochen.map(w => w.woche === op.woche ? { ...w, eintraege: [...w.eintraege.filter(e => e.person !== person), eintrag] } : w)
    : [...c.wochen, { woche: op.woche, eintraege: [eintrag] }].sort((a, b) => a.woche.localeCompare(b.woche));
  return { wochen };
}

/** EINE Filterstelle: was die Person von einer Woche sieht. `teiltGesundheit(p)` = p teilt Gesundheit mit der fragenden Person. */
export function wocheFuerPerson(w: CheckWoche, person: string, teiltGesundheit: (p: string) => boolean): { woche: string; eintraege: CheckEintragSicht[] } {
  const selbst = w.eintraege.some(e => e.person === person);
  return {
    woche: w.woche,
    eintraege: w.eintraege.map(e => {
      if (e.person === person) return { ...e };
      if (!selbst) return { person: e.person, am: e.am, verborgen: true as const };
      const darf = teiltGesundheit(e.person);
      const werte: Werte = {};
      let ohne = false;
      for (const b of BEREICHE) {
        if (e.werte[b] == null) continue;
        if (GESUNDHEIT_BEREICHE.has(b) && !darf) { ohne = true; continue; }
        werte[b] = e.werte[b];
      }
      return { person: e.person, am: e.am, werte, ...(ohne ? { ohneGesundheit: true as const } : {}), ...(e.wunsch ? { wunsch: e.wunsch } : {}), ...(e.dank ? { dank: e.dank } : {}) };
    }),
  };
}

export function checkFuerPerson(c: WochenCheck, person: string, teiltGesundheit: (p: string) => boolean, letzte = 12) {
  return c.wochen.slice(-letzte).map(w => wocheFuerPerson(w, person, teiltGesundheit));
}

/** Makis Zusammenfassung einer Woche aus der Sicht (nur, was die Person sehen darf). Regeln, kein Modell. */
export function makiSaetze(w: { eintraege: CheckEintragSicht[] }, person: string, name: (p: string) => string, vorwoche?: { eintraege: CheckEintragSicht[] }): string[] {
  const eigen = w.eintraege.find(e => e.person === person);
  const andere = w.eintraege.filter(e => e.person !== person);
  if (!eigen) return andere.length ? [`${andere.map(e => name(e.person)).join(' und ')} hat schon eingetragen — trag deins ein, dann seht ihr beide.`] : ['Wie war eure Woche? Jede Person schätzt für sich ein, danach seht ihr euch gegenseitig.'];
  if (!andere.length) return ['Danke! Sobald dein Gegenüber eingetragen hat, seht ihr die Woche zusammen.'];
  const ew: Werte = eigen.werte ?? {};
  const saetze: string[] = [];
  const sichtbar = [eigen, ...andere.filter(e => !e.verborgen)];
  // Bereich mit dem niedrigsten Mittel
  const mittel = BEREICHE.map(b => {
    const v = sichtbar.map(e => e.werte?.[b]).filter((x): x is number => typeof x === 'number');
    return { b, m: v.length ? v.reduce((s, x) => s + x, 0) / v.length : null, n: v.length };
  }).filter(x => x.m != null) as { b: Bereich; m: number; n: number }[];
  if (mittel.length) {
    const tief = [...mittel].sort((a, b) => a.m - b.m)[0];
    const hoch = [...mittel].sort((a, b) => b.m - a.m)[0];
    if (hoch.m >= 4) saetze.push(`Stark diese Woche: ${BEREICH_NAME[hoch.b]}.`);
    if (tief.m <= 3 && tief.b !== hoch.b) saetze.push(`Mehr Aufmerksamkeit braucht ${BEREICH_NAME[tief.b]} — sucht euch eine kleine Sache für die nächste Woche.`);
  }
  // Beziehung unterschiedlich erlebt
  for (const a of andere) {
    const x = ew.beziehung, y = a.werte?.beziehung;
    if (typeof x === 'number' && typeof y === 'number' && Math.abs(x - y) >= 2) saetze.push(`Ihr habt die Beziehung unterschiedlich erlebt (${x} und ${y}) — ein guter Anlass für zehn Minuten Gespräch.`);
  }
  // Verlauf zur Vorwoche (nur eigene Werte)
  const vor = vorwoche?.eintraege.find(e => e.person === person);
  if (vor?.werte) {
    const besser = BEREICHE.filter(b => typeof ew[b] === 'number' && typeof vor.werte![b] === 'number' && ew[b]! > vor.werte![b]!);
    if (besser.length) saetze.push(`Bei dir besser als letzte Woche: ${besser.map(b => BEREICH_NAME[b]).join(', ')}.`);
  }
  if (andere.some(a => a.wunsch)) saetze.push('Schaut euch eure Wünsche an — einer davon passt bestimmt in die nächste Woche.');
  return saetze.length ? saetze : ['Eine ruhige, ausgeglichene Woche. Weiter so.'];
}

// ── Konto löschen / Export ───────────────────────────────────────────────────
export function checkOhnePerson(c: WochenCheck, person: string): { check: WochenCheck; anzahl: number } {
  let anzahl = 0;
  const wochen = c.wochen.map(w => {
    const rest = w.eintraege.filter(e => e.person !== person);
    anzahl += w.eintraege.length - rest.length;
    return { ...w, eintraege: rest };
  }).filter(w => w.eintraege.length);
  return { check: { wochen }, anzahl };
}

export const checkVonPerson = (c: WochenCheck, person: string): CheckEintrag[] =>
  c.wochen.flatMap(w => w.eintraege.filter(e => e.person === person).map(e => ({ ...e, woche: w.woche })));
