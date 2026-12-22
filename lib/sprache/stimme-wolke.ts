// ─── Mannis Stimme aus der Wolke (21.12., Kevin: „wenn ich den ganzen Tag mit ihm spreche, sollte er eine gute Stimme haben“ — Wahl: Microsoft „Conrad“) ─────
// Rein, server-sicher. Leitplanken:
//   · NUR Business: was Manni im Bereich Privat vorliest (Gesundheit, Familie, Haushalt), geht nie an den Dienst — dort bleibt die Stimme des Geräts.
//     Die Route steht dafür in ROUTEN_BEREICH (Middleware 403 bei `?space=privat`) und verlangt `?space=business` ausdrücklich.
//   · Nur der vorzulesende Satz geht raus — kein Ton, keine Kennung der Person, kein Verlauf. Der Dienst speichert nach seinen Regeln (AVV im Register).
//   · Schlüssel, Region und Stimme NUR aus der Umgebung der Instanz (nie im Code, nie im Browser). Ohne Schlüssel gibt es den Weg nicht (bit-gleich wie vorher).
//   · Monatsgrenze in Zeichen (Vorgabe knapp unter dem Freikontingent) — darüber spricht Manni wieder mit der Stimme des Geräts, nie still teurer.

/** Längster Text je Aufruf (Manni liest satzweise vor; ein Satz ist weit kürzer). */
export const VORLESEN_MAX_ZEICHEN = 1500;
/** Vorgabe der Monatsgrenze: knapp unter dem Freikontingent des Dienstes (0,5 Mio. Zeichen). */
export const MONATSGRENZE_VORGABE = 450_000;
/** Höchstens so viele Aufrufe je Person und Minute (gegen Schleifen im Browser). */
export const VORLESEN_JE_MINUTE = 120;

export interface WolkenStimme { schluessel: string; region: string; stimme: string; monatsgrenze: number }

const REGION = /^[a-z0-9]{3,40}$/;
const STIMME = /^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9]+Neural$/;

/** Einstellung aus der Umgebung — null, wenn nicht (vollständig) eingerichtet. */
export function wolkenStimmeAus(env: Record<string, string | undefined>): WolkenStimme | null {
  const schluessel = (env.MAKE_OS_STIMME_AZURE_KEY ?? '').trim();
  if (schluessel.length < 16) return null;
  const region = (env.MAKE_OS_STIMME_AZURE_REGION ?? 'germanywestcentral').trim().toLowerCase();
  const stimme = (env.MAKE_OS_STIMME_NAME ?? 'de-DE-ConradNeural').trim();
  if (!REGION.test(region) || !STIMME.test(stimme)) return null;
  const g = Number(env.MAKE_OS_STIMME_MONATSGRENZE ?? MONATSGRENZE_VORGABE);
  const monatsgrenze = Number.isFinite(g) && g >= 0 ? Math.floor(g) : MONATSGRENZE_VORGABE;
  return { schluessel, region, stimme, monatsgrenze };
}

/** Kurzname für die Oberfläche: „de-DE-ConradNeural“ → „Conrad“. */
export const stimmeKurz = (stimme: string) => stimme.replace(/^[a-z]{2}-[A-Z]{2}-/, '').replace(/Neural$/, '');

const XML: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
/** Text für SSML: Steuerzeichen raus, Sonderzeichen maskiert — der Text kann nie eigenes Markup einschleusen. */
export function ssmlText(text: string): string {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ').replace(/[&<>"']/g, z => XML[z]);
}

/** SSML für einen Satz: ruhig, eine Spur langsamer als der Standard. */
export function ssmlFuer(text: string, stimme: string): string {
  const sprache = stimme.slice(0, 5);
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${sprache}"><voice name="${stimme}"><prosody rate="-4%">${ssmlText(text)}</prosody></voice></speak>`;
}

/** Text prüfen: leer → null, zu lang → 'zu-lang', sonst der bereinigte Text. */
export function vorlesenText(roh: unknown): string | null | 'zu-lang' {
  if (typeof roh !== 'string') return null;
  const t = roh.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (t.length > VORLESEN_MAX_ZEICHEN) return 'zu-lang';
  return t;
}

/** Monat (Berliner Wandzeit) eines Tages „JJJJ-MM-TT“ → „JJJJ-MM“. */
export const monatVon = (tag: string) => tag.slice(0, 7);

export interface StimmeVerbrauch { monat: string; zeichen: number }

/** Passt `n` Zeichen noch in die Monatsgrenze? Neuer Monat beginnt bei null. */
export function imBudget(v: StimmeVerbrauch | null, monat: string, n: number, grenze: number): boolean {
  const bisher = v && v.monat === monat ? v.zeichen : 0;
  return bisher + n <= grenze;
}

/** Verbrauch nach einem Aufruf (nur Zahlen, nie Text). */
export function verbrauchNach(v: StimmeVerbrauch | null, monat: string, n: number): StimmeVerbrauch {
  const bisher = v && v.monat === monat ? v.zeichen : 0;
  return { monat, zeichen: bisher + n };
}

// ── Vorlesen in Stücken (22.12., „Manni soll schneller antworten“) ──
// Der erste Satz geht allein raus (kurzer Abruf → Manni beginnt sofort), die folgenden werden zu Stücken bis `STUECK_MAX` gebündelt und
// abgerufen, während das vorige Stück noch läuft. Ein zu langer Satz wird an Komma bzw. Leerzeichen geteilt — nie mitten im Wort.

/** Längstes Stück je Abruf (Zeichen). */
export const STUECK_MAX = 280;
/** So viele fertige Stücke merkt sich der Browser (wiederkehrende Sätze wie „Ich höre.“ kommen dann ohne neuen Abruf). */
export const MERK_ANZAHL = 40;

function teilen(satz: string, max: number): string[] {
  const teile: string[] = [];
  let rest = satz;
  while (rest.length > max) {
    const fenster = rest.slice(0, max);
    let schnitt = Math.max(fenster.lastIndexOf(', '), fenster.lastIndexOf('; '), fenster.lastIndexOf(' – '));
    if (schnitt < max * 0.4) schnitt = fenster.lastIndexOf(' ');
    if (schnitt <= 0) schnitt = max;
    teile.push(rest.slice(0, schnitt + 1).trim());
    rest = rest.slice(schnitt + 1).trim();
  }
  if (rest) teile.push(rest);
  return teile;
}

/** Text → Stücke zum Vorlesen. Leer → []. Die Stücke ergeben zusammen wieder den ganzen Text (nur Leerraum vereinheitlicht). */
export function vorlesenStuecke(text: string, max = STUECK_MAX): string[] {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const saetze = (t.match(/[^.!?…]+(?:[.!?…]+["“”»)]*|$)\s*/g) ?? [t]).map(s => s.trim()).filter(Boolean).flatMap(s => teilen(s, max));
  const stuecke: string[] = [];
  for (const s of saetze) {
    const letztes = stuecke[stuecke.length - 1];
    // Das erste Stück bleibt allein (schneller Start); danach wird gebündelt, solange es passt.
    if (stuecke.length > 1 && letztes.length + 1 + s.length <= max) stuecke[stuecke.length - 1] = `${letztes} ${s}`;
    else stuecke.push(s);
  }
  return stuecke;
}
