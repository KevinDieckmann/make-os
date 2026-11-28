// ─── Maki — Aussehen und Zustände (rein, ohne React) ─────────────────────────────────────────────────────────────────────────────
// Übernommen aus Kevins Charakter-Studio (~/Claude/ki-charaktere/studio.html, Vorlage „Maki · Orb mit Ring“): weißer Orb, dunkles Visier,
// cyanfarbene ^-Augen, rosa Wangen, D-Lächeln, Ring mit Mond. Nur der Orb-Kopf — die anderen Köpfe des Studios braucht die App nicht.
// Die Zustände heißen wie im Studio (Bereit · Hört zu · Denkt nach · Spricht · Freut sich · Fehler · Schläft).

export type MakiZustand = 'bereit' | 'hoert' | 'denkt' | 'spricht' | 'freut' | 'fehler' | 'schlaeft';
export const MAKI_ZUSTAENDE: readonly MakiZustand[] = ['bereit', 'hoert', 'denkt', 'spricht', 'freut', 'fehler', 'schlaeft'];

/** Maki aus dem Studio — die Farben gehören zur Figur, nicht zum Design der App (deshalb hier, nicht in design.ts). */
export const MAKI = { akzent: '#7ff3ee', schale: '#f4f1ea', visier: '#0a1020', wange: '#ff6b8a' } as const;

export type MakiAugen = 'bogen' | 'lachen' | 'kneifen' | 'zu';
export type MakiMund = 'd' | 'oh' | 'punkte' | 'reden' | 'grinsen' | 'wackel' | 'klein';

export interface ZustandDef {
  label: string;
  augen?: MakiAugen;
  mund?: MakiMund;
  augenGroesse?: number;
  ringe?: boolean;
  /** fester Blick (x, y in −1 … 1) statt Zeiger */
  blick?: [number, number];
  neigung?: number;
  huepfen?: boolean;
  schuetteln?: boolean;
  zzz?: boolean;
  matt?: boolean;
  /** Was Maki in diesem Zustand sagt, wenn nichts anderes gesagt wird. */
  sagt: string;
}

export const ZUSTAND: Record<MakiZustand, ZustandDef> = {
  bereit: { label: 'Bereit', sagt: 'Hi, ich bin Maki. Was machen wir heute?' },
  hoert: { label: 'Hört zu', mund: 'oh', augenGroesse: 1.12, ringe: true, neigung: -0.15, sagt: 'Ich höre zu …' },
  denkt: { label: 'Denkt nach', mund: 'punkte', blick: [0.55, -0.65], sagt: 'Moment, ich denke nach …' },
  spricht: { label: 'Spricht', mund: 'reden', sagt: '' },
  freut: { label: 'Freut sich', augen: 'lachen', mund: 'grinsen', huepfen: true, sagt: 'Juhu!' },
  fehler: { label: 'Fehler', augen: 'kneifen', mund: 'wackel', schuetteln: true, sagt: 'Hoppla — das hat nicht geklappt.' },
  schlaeft: { label: 'Schläft', augen: 'zu', mund: 'klein', zzz: true, matt: true, sagt: 'Zzz … tipp mich an.' },
};

/** Farbe mischen (#rrggbb) — wie `mix` im Studio. */
export function mische(hex: string, zu: string, a: number): string {
  const teile = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = teile(hex), B = teile(zu);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * a).toString(16).padStart(2, '0')).join('');
}

export const begrenzen = (v: number, a = -1, b = 1) => Math.max(a, Math.min(b, v));
/** Weich nachziehen, unabhängig von der Bildrate. */
export const daempfen = (c: number, t: number, l: number, dt: number) => c + (t - c) * (1 - Math.exp(-l * dt));
/** Ein weicher Puls um `bei` mit Länge `len` (0 … 1 … 0) — fürs Blinzeln. */
export function puls(t: number, bei: number, len: number): number {
  const x = Math.abs(t - bei) / (len / 2);
  return x >= 1 ? 0 : 1 - x * x * (3 - 2 * x);
}

/**
 * Was Maki aus dem Stand des Chats ableitet: hört (Mikrofon), spricht (Vorlesen oder Antwort entsteht), denkt (wartet auf das Modell),
 * sonst bereit. Fehler und Freude setzt der Aufrufer kurz von Hand.
 */
export function zustandAus(s: { hoert?: boolean; spricht?: boolean; denkt?: boolean; schreibt?: boolean }): MakiZustand {
  if (s.hoert) return 'hoert';
  if (s.spricht || s.schreibt) return 'spricht';
  if (s.denkt) return 'denkt';
  return 'bereit';
}

/** Kleine Spiel-Sätze, wenn man Maki antippt — neutral, ohne Namen oder private Inhalte. */
export const MAKI_SPIEL: readonly string[] = [
  'Hihi, das kitzelt!',
  'Wer von euch hat heute schon gelacht?',
  'Kleine Mutprobe: Sagt euch heute eine Sache, die ihr am anderen mögt.',
  'Was war diese Woche euer schönster Moment?',
  'Ich hätte Lust auf einen Spaziergang. Ihr auch?',
  'Wenn ihr morgen frei hättet — was würdet ihr zusammen machen?',
  'Erzählt euch heute Abend eine Sache, die keiner vom anderen weiß.',
  'Ich drehe noch eine Runde um meinen Ring. Ruft mich, wenn ihr mich braucht!',
];

/** Gruß nach Tageszeit (Berliner Stunde) — Maki sagt immer zuerst „Hi, ich bin Maki.“, dann einen Satz zur Zeit. */
export function makiGruss(stunde: number): string {
  if (!Number.isFinite(stunde)) return 'Hi, ich bin Maki. Schön, dass ihr reinschaut.';
  if (stunde < 5) return 'Hi, ich bin Maki. Noch wach? Dann aber leise.';
  if (stunde < 11) return 'Hi, ich bin Maki. Guten Morgen! Was steht heute bei euch an?';
  if (stunde < 17) return 'Hi, ich bin Maki. Schön, dass ihr reinschaut.';
  if (stunde < 22) return 'Hi, ich bin Maki. Feierabend? Ich hätte da eine Idee für euch zwei.';
  return 'Hi, ich bin Maki. Schon spät — morgen ist auch noch ein Tag.';
}
