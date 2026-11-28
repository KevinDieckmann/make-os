// ─── Maki spielt mit uns — reine Spiel-Logik (28.11.) ───────────────────────
// Drei Spiele mit eigenem Bestand `maki-spiele--<haushalt>` (Server: lib/familie/spiele-server.ts):
//   • „Wie gut kennst du mich?“ — Frage mit vier Antworten; jede Person wählt ihre eigene UND tippt, was die andere wählt.
//     Die Wahl der anderen sieht man erst nach dem eigenen Eintrag (EINE Filterstelle `spieleFuerPerson`).
//   • „Kleine Mutprobe“ — eine kleine Aufgabe je Woche, jede Person hakt sie für sich ab.
//   • „Date-Glücksrad“ — Ideen auf dem Rad, der Server dreht (Zufall hier hereingereicht); eingeplant wird über den
//     vorhandenen Weg der Dates (`familie` › dates → Kalender-Spiegel), nie hier.
// Die Frage des Tages läuft weiter über die vorhandene Reihe (lib/familie/paar.ts `tagesfrageFuer`) — Maki führt nur hin.
// Nichts Persönliches im Code: Inhalte kommen von Maki (KI) oder aus den neutralen Vorräten unten.

export type RadDauer = 'abend' | 'halbtag' | 'tag' | 'wochenende';

export interface KennenEintrag { person: string; selbst: number; tipp: number; am: string }
export interface KennenRunde { id: string; frage: string; optionen: string[]; von: string; am: string; quelle: 'maki' | 'vorrat'; eintraege: KennenEintrag[] }
/** Eintrag der anderen Person, solange man selbst nicht gespielt hat: nur „hat gespielt“. */
export interface KennenVerborgen { person: string; am: string; verborgen: true }

export interface Mutprobe { woche: string; text: string; von: string; am: string; quelle: 'maki' | 'vorrat'; erledigt: { person: string; am: string }[] }
export interface RadIdee { id: string; titel: string; dauer: RadDauer }
export interface Rad { ideen: RadIdee[]; am: string; von: string; quelle: 'maki' | 'vorrat'; gedreht?: { ideeId: string; von: string; am: string } }

export interface MakiSpiele { kennen: KennenRunde[]; mutproben: Mutprobe[]; rad?: Rad }

export const LEER: MakiSpiele = { kennen: [], mutproben: [] };

export const GRENZEN = { runden: 400, offeneRunden: 3, mutproben: 260, radIdeen: 8, text: 200, frage: 240 } as const;

/** Fehler des Schreibwegs — Route übersetzt in den Status. */
export class SpielFehler extends Error { constructor(public status: 400 | 403 | 404 | 409 | 413, text: string) { super(text); } }

const RAD_DAUERN: readonly RadDauer[] = ['abend', 'halbtag', 'tag', 'wochenende'];
const kurz = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.normalize('NFC').replace(/\s+/g, ' ').trim();
  return t && t.length <= max ? t : null;
};

/** ISO-Kalenderwoche als „JJJJ-Www“ (Berliner Tag hineingeben). */
export function wocheVon(tag: string): string {
  const d = new Date(`${tag}T12:00:00Z`);
  const wt = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - wt + 3);
  const jahr = d.getUTCFullYear();
  const erster = new Date(Date.UTC(jahr, 0, 4));
  const kw = 1 + Math.round(((d.getTime() - erster.getTime()) / 864e5 - 3 + ((erster.getUTCDay() + 6) % 7)) / 7);
  return `${jahr}-W${String(kw).padStart(2, '0')}`;
}

/** Bestand säubern (beim Lesen) — fremde Formen fallen weg, nichts wird gekürzt. */
export function spieleSaeubern(roh: unknown): MakiSpiele {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Partial<MakiSpiele>;
  return {
    kennen: Array.isArray(r.kennen) ? r.kennen.filter(x => x && typeof x.id === 'string' && Array.isArray(x.optionen) && Array.isArray(x.eintraege)) : [],
    mutproben: Array.isArray(r.mutproben) ? r.mutproben.filter(x => x && typeof x.woche === 'string' && typeof x.text === 'string' && Array.isArray(x.erledigt)) : [],
    ...(r.rad && Array.isArray(r.rad.ideen) ? { rad: r.rad } : {}),
  };
}

// ── Sicht ────────────────────────────────────────────────────────────────────

export type KennenSicht = Omit<KennenRunde, 'eintraege'> & { eintraege: (KennenEintrag | KennenVerborgen)[] };
export type SpieleSicht = Omit<MakiSpiele, 'kennen'> & { kennen: KennenSicht[] };

/**
 * Die EINE Filterstelle (Server, jede Antwort): Einträge der anderen Person in „Wie gut kennst du mich?“ nur, wenn die Person in
 * derselben Runde selbst gespielt hat — sonst ohne Wahl und Tipp. Mutproben und Rad sind gemeinsam (keine Geheimnisse).
 */
export function spieleFuerPerson(s: MakiSpiele, person: string): SpieleSicht {
  return {
    ...s,
    kennen: s.kennen.map(r => {
      const selbst = r.eintraege.some(e => e.person === person);
      return { ...r, eintraege: r.eintraege.map(e => (e.person === person || selbst ? e : { person: e.person, am: e.am, verborgen: true as const })) };
    }),
  };
}

// ── Auswertung ───────────────────────────────────────────────────────────────

export interface KennenErgebnis { fertig: boolean; treffer: { person: string; ueber: string; richtig: boolean }[] }

/** Wer hat wen richtig getippt? Fertig, sobald alle `personen` gespielt haben (bei zweien: je ein Tipp über die andere Person). */
export function kennenErgebnis(r: Pick<KennenRunde, 'eintraege'>, personen: readonly string[]): KennenErgebnis {
  const je = new Map(r.eintraege.map(e => [e.person, e]));
  const fertig = personen.length >= 2 && personen.every(p => je.has(p));
  if (!fertig) return { fertig, treffer: [] };
  const treffer = personen.flatMap(p => personen.filter(q => q !== p).slice(0, 1).map(q => ({ person: p, ueber: q, richtig: je.get(p)!.tipp === je.get(q)!.selbst })));
  return { fertig, treffer };
}

/** Wie gut kennt ihr euch — Anteil richtiger Tipps über alle fertigen Runden (null ohne Runde). */
export function kennenQuote(runden: readonly Pick<KennenRunde, 'eintraege'>[], personen: readonly string[]): { richtig: number; gesamt: number; runden: number } | null {
  let richtig = 0, gesamt = 0, n = 0;
  for (const r of runden) {
    const e = kennenErgebnis(r, personen);
    if (!e.fertig) continue;
    n++;
    for (const t of e.treffer) { gesamt++; if (t.richtig) richtig++; }
  }
  return n ? { richtig, gesamt, runden: n } : null;
}

export const offeneRunden = (s: Pick<MakiSpiele, 'kennen'>, personen: readonly string[]) => s.kennen.filter(r => !kennenErgebnis(r, personen).fertig);

// ── Vorschläge prüfen (KI oder Vorrat) ───────────────────────────────────────

export function kennenVorschlagPruefen(v: unknown): { frage: string; optionen: string[] } | null {
  const o = (v ?? {}) as { frage?: unknown; optionen?: unknown };
  const frage = kurz(o.frage, GRENZEN.frage);
  if (!frage || !Array.isArray(o.optionen)) return null;
  const optionen = o.optionen.map(x => kurz(x, 80)).filter((x): x is string => !!x);
  if (optionen.length !== 4 || new Set(optionen.map(x => x.toLowerCase())).size !== 4) return null;
  return { frage, optionen };
}

export function mutprobePruefen(v: unknown): string | null { return kurz((v as { text?: unknown })?.text ?? v, GRENZEN.text); }

export function radIdeenPruefen(v: unknown): Omit<RadIdee, 'id'>[] | null {
  if (!Array.isArray(v)) return null;
  const ideen = v.map(x => {
    const titel = kurz((x as { titel?: unknown })?.titel, 120);
    const dauer = (x as { dauer?: unknown })?.dauer;
    return titel ? { titel, dauer: (RAD_DAUERN as readonly unknown[]).includes(dauer) ? dauer as RadDauer : 'abend' } : null;
  }).filter((x): x is Omit<RadIdee, 'id'> => !!x);
  return ideen.length >= 3 && ideen.length <= GRENZEN.radIdeen ? ideen : null;
}

// ── Schreibweg ───────────────────────────────────────────────────────────────

export type SpielOp =
  | { art: 'kennen-neu'; id: string; frage: string; optionen: string[]; quelle: 'maki' | 'vorrat' }
  | { art: 'kennen-spielen'; id: string; selbst: number; tipp: number }
  | { art: 'mutprobe-neu'; woche: string; text: string; quelle: 'maki' | 'vorrat' }
  | { art: 'mutprobe-erledigt'; woche: string; erledigt: boolean }
  | { art: 'rad-neu'; ideen: RadIdee[]; quelle: 'maki' | 'vorrat' }
  | { art: 'rad-drehen'; zufall: number };

const istIndex = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 4;

/** Eine Änderung anwenden (rein). `person` aus der Sitzung, `jetzt` ISO-Zeit des Servers. Wirft `SpielFehler`. */
export function spielAnwenden(s: MakiSpiele, op: SpielOp, person: string, personen: readonly string[], jetzt: string): MakiSpiele {
  switch (op.art) {
    case 'kennen-neu': {
      const v = kennenVorschlagPruefen(op);
      if (!v || !/^kr-[a-z0-9-]{8,60}$/.test(op.id)) throw new SpielFehler(400, 'Die Frage passt nicht (Frage + vier verschiedene Antworten).');
      if (s.kennen.some(r => r.id === op.id)) return s;
      if (offeneRunden(s, personen).length >= GRENZEN.offeneRunden) throw new SpielFehler(409, 'Spielt erst die offenen Runden zu Ende.');
      if (s.kennen.length >= GRENZEN.runden) throw new SpielFehler(413, `Höchstens ${GRENZEN.runden} Runden — ältere bitte archivieren.`);
      return { ...s, kennen: [...s.kennen, { id: op.id, ...v, von: person, am: jetzt, quelle: op.quelle, eintraege: [] }] };
    }
    case 'kennen-spielen': {
      const r = s.kennen.find(x => x.id === op.id);
      if (!r) throw new SpielFehler(404, 'Diese Runde gibt es nicht mehr.');
      if (!istIndex(op.selbst) || !istIndex(op.tipp)) throw new SpielFehler(400, 'Bitte je eine Antwort wählen.');
      if (r.eintraege.some(e => e.person === person)) throw new SpielFehler(409, 'Du hast in dieser Runde schon gespielt.');
      const neu = { ...r, eintraege: [...r.eintraege, { person, selbst: op.selbst, tipp: op.tipp, am: jetzt }] };
      return { ...s, kennen: s.kennen.map(x => (x.id === r.id ? neu : x)) };
    }
    case 'mutprobe-neu': {
      const text = mutprobePruefen(op.text);
      if (!text || !/^\d{4}-W\d{2}$/.test(op.woche)) throw new SpielFehler(400, 'Die Mutprobe passt nicht.');
      const alt = s.mutproben.find(m => m.woche === op.woche);
      if (alt?.erledigt.length) throw new SpielFehler(409, 'Diese Woche hat schon jemand die Mutprobe geschafft — sie bleibt.');
      if (!alt && s.mutproben.length >= GRENZEN.mutproben) throw new SpielFehler(413, `Höchstens ${GRENZEN.mutproben} Mutproben.`);
      const m: Mutprobe = { woche: op.woche, text, von: person, am: jetzt, quelle: op.quelle, erledigt: [] };
      return { ...s, mutproben: alt ? s.mutproben.map(x => (x.woche === op.woche ? m : x)) : [...s.mutproben, m] };
    }
    case 'mutprobe-erledigt': {
      const m = s.mutproben.find(x => x.woche === op.woche);
      if (!m) throw new SpielFehler(404, 'Für diese Woche gibt es keine Mutprobe.');
      const ohne = m.erledigt.filter(e => e.person !== person);
      const erledigt = op.erledigt ? [...ohne, { person, am: jetzt }] : ohne;
      return { ...s, mutproben: s.mutproben.map(x => (x.woche === m.woche ? { ...m, erledigt } : x)) };
    }
    case 'rad-neu': {
      const ideen = radIdeenPruefen(op.ideen);
      if (!ideen || op.ideen.some(i => !/^ri-[a-z0-9-]{4,60}$/.test(i?.id))) throw new SpielFehler(400, 'Das Rad braucht drei bis acht Ideen.');
      return { ...s, rad: { ideen: op.ideen.map((i, n) => ({ id: i.id, ...ideen[n] })), am: jetzt, von: person, quelle: op.quelle } };
    }
    case 'rad-drehen': {
      if (!s.rad?.ideen.length) throw new SpielFehler(409, 'Erst Ideen aufs Rad legen.');
      const z = Number.isFinite(op.zufall) ? Math.min(Math.max(op.zufall, 0), 0.999999) : 0;
      const idee = s.rad.ideen[Math.floor(z * s.rad.ideen.length)];
      return { ...s, rad: { ...s.rad, gedreht: { ideeId: idee.id, von: person, am: jetzt } } };
    }
  }
}

/** Konto gelöscht: Einträge der Person fallen weg, „von“ wird „[gelöscht]“ (Runden, Mutproben und Rad bleiben dem Haushalt). */
export function spieleOhnePerson(s: MakiSpiele, person: string): { spiele: MakiSpiele; anzahl: number } {
  let anzahl = 0;
  const von = (v: string) => (v === person ? (anzahl++, '[gelöscht]') : v);
  const spiele: MakiSpiele = {
    kennen: s.kennen.map(r => {
      const eintraege = r.eintraege.filter(e => e.person !== person);
      anzahl += r.eintraege.length - eintraege.length;
      return { ...r, von: von(r.von), eintraege };
    }),
    mutproben: s.mutproben.map(m => {
      const erledigt = m.erledigt.filter(e => e.person !== person);
      anzahl += m.erledigt.length - erledigt.length;
      return { ...m, von: von(m.von), erledigt };
    }),
    ...(s.rad ? { rad: { ...s.rad, von: von(s.rad.von), ...(s.rad.gedreht ? { gedreht: { ...s.rad.gedreht, von: von(s.rad.gedreht.von) } } : {}) } } : {}),
  };
  return { spiele, anzahl };
}

/** Was eine Person selbst eingetragen hat (Konto-Export). */
export function spieleVonPerson(s: MakiSpiele, person: string) {
  return {
    kennen: s.kennen.flatMap(r => r.eintraege.filter(e => e.person === person).map(e => ({ frage: r.frage, eigene: r.optionen[e.selbst], tipp: r.optionen[e.tipp], am: e.am }))),
    mutproben: s.mutproben.flatMap(m => m.erledigt.filter(e => e.person === person).map(e => ({ woche: m.woche, text: m.text, am: e.am }))),
  };
}

// ── Vorrat (wenn Maki gerade nicht erfinden darf/kann) ───────────────────────
// Bewusst leicht: keine Gesundheit, kein Körper, keine Bewertung der Beziehung.

export const KENNEN_VORRAT: { frage: string; optionen: string[] }[] = [
  { frage: 'Was wäre mein perfekter freier Sonntagmorgen?', optionen: ['Ausschlafen', 'Langes Frühstück', 'Raus an die Luft', 'Etwas Neues ausprobieren'] },
  { frage: 'Welche Superkraft hätte ich am liebsten?', optionen: ['Fliegen', 'Gedanken lesen', 'Zeit anhalten', 'Überall sofort sein'] },
  { frage: 'Wohin würde ich spontan für ein Wochenende fahren?', optionen: ['Ans Meer', 'In die Berge', 'In eine große Stadt', 'Irgendwohin, wo uns keiner kennt'] },
  { frage: 'Was bestelle ich am liebsten, wenn wir essen gehen?', optionen: ['Pasta oder Pizza', 'Etwas Asiatisches', 'Das Gericht, das ich nicht kenne', 'Immer das Gleiche'] },
  { frage: 'Womit kann man mir nach einem langen Tag die größte Freude machen?', optionen: ['In Ruhe gelassen werden', 'Zuhören', 'Etwas Leckeres', 'Ein Plan für den Abend'] },
  { frage: 'Welches Geschenk würde mich am meisten berühren?', optionen: ['Etwas Selbstgemachtes', 'Ein gemeinsames Erlebnis', 'Ein Brief', 'Etwas, das ich mal nebenbei erwähnt habe'] },
  { frage: 'Was mache ich, wenn ich einen Abend ganz für mich habe?', optionen: ['Film oder Serie', 'Lesen', 'Sport oder raus', 'Etwas bauen oder basteln'] },
  { frage: 'Welche Jahreszeit mag ich am liebsten?', optionen: ['Frühling', 'Sommer', 'Herbst', 'Winter'] },
  { frage: 'Was würde ich mit einem unerwarteten freien Tag anfangen?', optionen: ['Nichts — und das genießen', 'Endlich Liegengebliebenes', 'Ein kleiner Ausflug', 'Freunde treffen'] },
  { frage: 'Welche Musik läuft bei mir, wenn ich gute Laune habe?', optionen: ['Alte Lieblingslieder', 'Etwas zum Tanzen', 'Ruhige Musik', 'Gar keine — ich singe selbst'] },
  { frage: 'Was wäre für mich ein richtig guter Urlaubstag?', optionen: ['Strand und Buch', 'Eine Stadt entdecken', 'Wandern', 'Gut essen, viel reden'] },
  { frage: 'Wofür würde ich am ehesten früh aufstehen?', optionen: ['Sonnenaufgang', 'Ein Flug in den Urlaub', 'Frische Brötchen', 'Für gar nichts'] },
];

export const MUTPROBEN_VORRAT: string[] = [
  'Schreibt euch heute je einen kleinen Zettel und versteckt ihn, wo die andere Person ihn findet.',
  'Kocht diese Woche ein Gericht, das ihr beide noch nie gekocht habt.',
  'Erzählt euch je eine Erinnerung, die die andere Person noch nicht kennt.',
  'Ein Abend ganz ohne Handy — ab 20 Uhr liegen beide in einer Schublade.',
  'Macht ein Foto von etwas, das euch heute an die andere Person erinnert hat, und zeigt es abends.',
  'Lernt zusammen fünf Wörter in einer Sprache, die keiner von euch spricht.',
  'Geht einen Weg, den ihr noch nie gegangen seid — egal wie kurz.',
  'Sagt euch je drei Dinge, die ihr diese Woche an der anderen Person bemerkt habt.',
  'Plant zusammen in zehn Minuten einen Mini-Ausflug für nächsten Monat.',
  'Tanzt zu einem Lied in der Küche — ganz egal wie.',
  'Ruft gemeinsam jemanden an, von dem ihr lange nichts gehört habt.',
  'Bereitet der anderen Person ein Frühstück vor, ohne vorher zu fragen, was.',
];

export const RAD_VORRAT: Omit<RadIdee, 'id'>[] = [
  { titel: 'Picknick im Park mit Lieblingsessen', dauer: 'halbtag' },
  { titel: 'Kochabend mit einer Küche, die ihr nicht kennt', dauer: 'abend' },
  { titel: 'Sterne schauen mit Decke und Tee', dauer: 'abend' },
  { titel: 'Fahrradtour ohne Ziel', dauer: 'halbtag' },
  { titel: 'Kleines Konzert oder Kleinkunst', dauer: 'abend' },
  { titel: 'Museum, das keiner von euch ausgesucht hätte', dauer: 'halbtag' },
];

/** Deterministische Auswahl aus einem Vorrat, die bereits Gespieltes überspringt. */
export function ausVorrat<T>(vorrat: readonly T[], schluessel: (t: T) => string, schonDa: readonly string[], zufall: number): T {
  const frei = vorrat.filter(v => !schonDa.includes(schluessel(v)));
  const liste = frei.length ? frei : vorrat;
  return liste[Math.floor(Math.min(Math.max(zufall, 0), 0.999999) * liste.length)];
}
