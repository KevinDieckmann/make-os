// ─── Traumkarten — das Visionboard nach WOOP (29.11., Private App Etappe C, Forschungsbericht Rang 5) — rein, Server UND Browser ────
// Jede Person träumt ERST für sich („nur ich“, serverseitig), dann deckt das Paar gemeinsam auf: erst wenn alle im Haushalt „bereit“
// gesagt haben, werden die bereiten Karten für alle sichtbar (`aufdecken`). Danach sieht man Überschneidungen (beide genannt → gemeinsam,
// sonst deiner/meiner, „Spannung“ führt zum Gespräch). Die Karte nach Oettingen/Gollwitzer: Wunsch, ein Bild, das das TUN zeigt (eigenes
// Foto, verschlüsselt über lib/store/bild-ablage.ts — gesetzt nur über die Bild-Route), Warum je Person, „wie wahrscheinlich 1–10“ je
// Person, Hindernis in uns (Pflicht, bevor die Karte aktiv wird), Wenn-dann-Plan, die ersten (höchstens drei) Schritte mit wer/wann —
// Schritt 1 wird per Klick zur Aufgabe (offizieller Schreibweg /api/tasks/create, hier nur die Kennung), Prüftermin, Status
// Traum · aktiv · erlebt · umgebaut · losgelassen (Loslassen ist ein gültiges Ergebnis). Höchstens drei aktive Karten.
// Maki führt als Interviewer Frage für Frage (`INTERVIEW`, Regelwerk — kein Modellaufruf nötig) und schlägt bei niedriger Erwartung
// Umbauen oder Loslassen vor. Bewusst NICHT: eine reine Bildcollage, Karten ohne Prüftermin, Punkte, Vergleiche.

import { ZukunftFehler, txt, tagOderLeer, wahl, personOk, wennDannSaeubern, eigeneZeileSetzen, type WennDann } from './zukunft-grund';

export type TraumStatus = 'traum' | 'aktiv' | 'erlebt' | 'umgebaut' | 'losgelassen';
export const TRAUM_STATUS: readonly TraumStatus[] = ['traum', 'aktiv', 'erlebt', 'umgebaut', 'losgelassen'];
export const TRAUM_STATUS_TEXT: Record<TraumStatus, string> = { traum: 'Traum', aktiv: 'Wir gehen es an', erlebt: 'Erlebt', umgebaut: 'Umgebaut', losgelassen: 'Losgelassen' };

export interface TraumSchritt { id: string; text: string; wer: string; wann: string; aufgabeId?: string }

export interface Traumkarte {
  id: string;
  /** Wer geträumt hat — setzt nur der Server. */
  von: string;
  /** Die Anlegerin will die Karte beim nächsten Aufdecken zeigen. */
  bereit: boolean;
  /** Gesetzt, sobald gemeinsam aufgedeckt — erst dann sehen andere die Karte. */
  aufgedecktAm?: string;
  wunsch: string;
  /** Was auf dem Bild zu sehen ist bzw. was ihr dabei TUT. */
  tun: string;
  /** Eigenes Foto (Name in der Bild-Ablage) und wer es hochgeladen hat — nur über die Bild-Route gesetzt. */
  bild?: { name: string; von: string };
  warum: { person: string; text: string }[];
  wahrscheinlich: { person: string; wert: number }[];
  hindernis: string;
  wennDann: WennDann[];
  schritte: TraumSchritt[];
  pruefAm: string;
  status: TraumStatus;
  /** Wer den Traum (zusätzlich zur Anlegerin) mitträgt → gemeinsam. */
  auch: string[];
  /** Ihr seht hier eine Spannung — Anlass für ein ruhiges Gespräch, kein Urteil. */
  spannung: boolean;
  angelegt: string;
  geaendert: string;
}

export const TRAUM_GRENZEN = { karten: 40, aktiv: 3, wunsch: 200, tun: 200, warum: 400, hindernis: 300, schritt: 200, schritte: 3 } as const;

/** Sieht `person` die Karte? Eigene immer, fremde erst nach dem gemeinsamen Aufdecken. */
export const traumSichtbar = (k: Pick<Traumkarte, 'von' | 'aufgedecktAm'>, person: string) => k.von === person || !!k.aufgedecktAm;

export function traumkarteLesen(roh: unknown): Traumkarte | null {
  const o = (roh && typeof roh === 'object' ? roh : null) as Record<string, unknown> | null;
  if (!o || typeof o.id !== 'string' || typeof o.wunsch !== 'string') return null;
  const arr = <T,>(v: unknown, ok: (x: T) => boolean): T[] => (Array.isArray(v) ? (v as T[]).filter(x => x && ok(x)) : []);
  const bild = o.bild && typeof o.bild === 'object' && typeof (o.bild as { name?: unknown }).name === 'string'
    ? { name: (o.bild as { name: string }).name, von: personOk((o.bild as { von?: unknown }).von) } : undefined;
  return {
    id: o.id, von: personOk(o.von), bereit: o.bereit === true,
    ...(typeof o.aufgedecktAm === 'string' ? { aufgedecktAm: o.aufgedecktAm } : {}),
    wunsch: o.wunsch, tun: typeof o.tun === 'string' ? o.tun : '',
    ...(bild ? { bild } : {}),
    warum: arr<{ person: string; text: string }>(o.warum, x => typeof x.person === 'string' && typeof x.text === 'string'),
    wahrscheinlich: arr<{ person: string; wert: number }>(o.wahrscheinlich, x => typeof x.person === 'string' && Number.isInteger(x.wert)),
    hindernis: typeof o.hindernis === 'string' ? o.hindernis : '',
    wennDann: arr<WennDann>(o.wennDann, x => typeof x.wenn === 'string' && typeof x.dann === 'string'),
    schritte: arr<TraumSchritt>(o.schritte, x => typeof x.id === 'string' && typeof x.text === 'string'),
    pruefAm: typeof o.pruefAm === 'string' ? o.pruefAm : '',
    status: wahl(o.status, TRAUM_STATUS, 'traum'),
    auch: arr<string>(o.auch, x => typeof x === 'string'),
    spannung: o.spannung === true,
    angelegt: typeof o.angelegt === 'string' ? o.angelegt : '',
    geaendert: typeof o.geaendert === 'string' ? o.geaendert : '',
  };
}

function schritteSaeubern(roh: unknown): TraumSchritt[] {
  if (!Array.isArray(roh)) throw new ZukunftFehler('Die Schritte sind ungültig.', 400);
  if (roh.length > TRAUM_GRENZEN.schritte) throw new ZukunftFehler(`Höchstens ${TRAUM_GRENZEN.schritte} erste Schritte — der Rest kommt später. Nichts gespeichert.`, 413);
  return roh.map((x, i) => {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const id = typeof o.id === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(o.id) ? o.id : `s${i + 1}`;
    const aufgabe = typeof o.aufgabeId === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(o.aufgabeId) ? o.aufgabeId : '';
    return {
      id, text: txt(o.text, TRAUM_GRENZEN.schritt, 'Ein Schritt'),
      wer: o.wer === 'beide' ? 'beide' : personOk(o.wer) || 'beide',
      wann: tagOderLeer(o.wann, 'Das „Wann“'),
      ...(aufgabe ? { aufgabeId: aufgabe } : {}),
    };
  }).filter(s => s.text);
}

/**
 * Traumkarte anlegen oder ändern (Teil-Merge der mitgeschickten Felder). Vor dem Aufdecken ändert nur die Anlegerin; danach gehört die Karte
 * beiden (Warum, Wahrscheinlichkeit und „trage ich mit“ je Person nur die eigene Zeile). `bild`, `von`, `aufgedecktAm` nie aus dem Browser.
 */
export function traumkarteSetzen(alt: Traumkarte | undefined, e: Record<string, unknown>, person: string, jetzt: string): Traumkarte {
  // Vor dem Aufdecken sieht und ändert nur die Anlegerin (traumSichtbar) — eine fremde Karte im Entwurf ist für andere „nicht da“.
  if (alt && !traumSichtbar(alt, person)) throw new ZukunftFehler('Nicht gefunden.', 404);
  const b: Traumkarte = alt ? { ...alt } : {
    id: String(e.id ?? ''), von: person, bereit: false, wunsch: '', tun: '', warum: [], wahrscheinlich: [], hindernis: '', wennDann: [],
    schritte: [], pruefAm: '', status: 'traum', auch: [], spannung: false, angelegt: jetzt, geaendert: jetzt,
  };
  if ('wunsch' in e) b.wunsch = txt(e.wunsch, TRAUM_GRENZEN.wunsch, 'Der Wunsch');
  if ('tun' in e) b.tun = txt(e.tun, TRAUM_GRENZEN.tun, 'Das Bild');
  if ('hindernis' in e) b.hindernis = txt(e.hindernis, TRAUM_GRENZEN.hindernis, 'Das Hindernis');
  if ('wennDann' in e) b.wennDann = wennDannSaeubern(e.wennDann, 1);
  if ('schritte' in e) b.schritte = schritteSaeubern(e.schritte);
  if ('pruefAm' in e) b.pruefAm = tagOderLeer(e.pruefAm, 'Der Prüftermin');
  if ('status' in e) b.status = wahl(e.status, TRAUM_STATUS, b.status);
  if ('spannung' in e) b.spannung = e.spannung === true;
  if ('bereit' in e) {
    if (b.von !== person) throw new ZukunftFehler('Nur wer geträumt hat, entscheidet, wann der Traum aufgedeckt wird.', 403);
    b.bereit = e.bereit === true;
  }
  if ('warum' in e) {
    const t = txt(typeof e.warum === 'string' ? e.warum : (e.warum as { text?: unknown } | null)?.text, TRAUM_GRENZEN.warum, 'Das Warum');
    b.warum = eigeneZeileSetzen(b.warum, t ? { person, text: t } : null, person);
  }
  if ('wahrscheinlich' in e) {
    if (e.wahrscheinlich == null || e.wahrscheinlich === '') b.wahrscheinlich = eigeneZeileSetzen(b.wahrscheinlich, null, person);
    else {
      const n = Number(e.wahrscheinlich);
      if (!Number.isInteger(n) || n < 1 || n > 10) throw new ZukunftFehler('Wie wahrscheinlich: 1 bis 10.', 400);
      b.wahrscheinlich = eigeneZeileSetzen(b.wahrscheinlich, { person, wert: n }, person);
    }
  }
  if ('auch' in e) {
    if (b.von === person) throw new ZukunftFehler('Den eigenen Traum trägst du ohnehin — „trage ich mit“ ist für die andere Person.', 400);
    b.auch = e.auch === true ? [...new Set([...b.auch, person])] : b.auch.filter(p => p !== person);
  }
  if (!b.wunsch) throw new ZukunftFehler('Der Traum braucht einen Wunsch.', 400);
  if (b.status === 'aktiv' && !b.hindernis) throw new ZukunftFehler('Bevor ihr den Traum angeht: Was in euch könnte im Weg stehen? Das Hindernis ist der Schlüssel — bitte zuerst eintragen.', 400);
  b.geaendert = jetzt;
  return b;
}

/** Höchstens drei aktive Karten (sichtbare und eigene zählen gleich — die Grenze gilt für den Haushalt). */
export function traumGrenzeVerletzt(karten: readonly Traumkarte[], neu: Traumkarte): string | null {
  if (neu.status !== 'aktiv') return null;
  return karten.filter(k => k.id !== neu.id && k.status === 'aktiv').length >= TRAUM_GRENZEN.aktiv
    ? `Höchstens ${TRAUM_GRENZEN.aktiv} Träume geht ihr gleichzeitig an — lasst einen ruhen oder los, dann ist Platz.` : null;
}

// ── Aufdecken ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Eine Person sagt „bereit“. Sind danach ALLE Personen des Haushalts bereit, werden alle bereiten Karten aufgedeckt und die Runde beginnt neu.
 * `personen` = Speichernamen der Konten des Haushalts. Rein.
 */
export function aufdeckenAnwenden(karten: readonly Traumkarte[], runde: readonly { person: string; am: string }[], person: string, personen: readonly string[], jetzt: string, an = true): { karten: Traumkarte[]; runde: { person: string; am: string }[]; aufgedeckt: number } {
  const neu = an ? [...runde.filter(r => r.person !== person), { person, am: jetzt }] : runde.filter(r => r.person !== person);
  const alleBereit = personen.length > 0 && personen.every(p => neu.some(r => r.person === p));
  if (!alleBereit) return { karten: [...karten], runde: neu, aufgedeckt: 0 };
  let aufgedeckt = 0;
  const k2 = karten.map(k => {
    if (k.aufgedecktAm || !k.bereit || !personen.includes(k.von)) return k;
    aufgedeckt++;
    return { ...k, aufgedecktAm: jetzt, bereit: false };
  });
  return { karten: k2, runde: [], aufgedeckt };
}

// ── Überschneidungen (nur sichtbare, aufgedeckte Karten verschiedener Personen) ───────────────────────────────────────────────────
const FUELL = new Set(['und', 'oder', 'aber', 'eine', 'einen', 'einem', 'einer', 'der', 'die', 'das', 'dem', 'den', 'des', 'mit', 'ohne', 'für', 'fuer', 'von', 'zum', 'zur', 'auf', 'aus', 'bei', 'nach', 'über', 'unter', 'wir', 'uns', 'unser', 'unsere', 'unseren', 'ich', 'mich', 'mein', 'meine', 'mehr', 'viel', 'ganz', 'immer', 'jeden', 'jede', 'jahr', 'jahre', 'jahren', 'haben', 'sein', 'werden', 'machen', 'können', 'wollen', 'endlich', 'gemeinsam', 'zusammen', 'leben']);
export const traumWoerter = (t: string): string[] =>
  [...new Set(t.toLowerCase().normalize('NFC').split(/[^a-zäöüß]+/).filter(w => w.length >= 4 && !FUELL.has(w)).map(w => w.replace(/(en|er|e|n|s)$/, '')).filter(w => w.length >= 4))];

export interface Ueberschneidung { a: string; b: string; woerter: string[] }
/** Karten zweier Personen, die ähnlich klingen — ein Anstoß („Ist das auch deiner?“), kein Urteil. */
export function ueberschneidungen(karten: readonly Traumkarte[]): Ueberschneidung[] {
  const offen = karten.filter(k => k.aufgedecktAm && k.status !== 'losgelassen');
  const aus: Ueberschneidung[] = [];
  for (let i = 0; i < offen.length; i++) for (let j = i + 1; j < offen.length; j++) {
    const a = offen[i], b = offen[j];
    if (!a.von || !b.von || a.von === b.von) continue;
    const wb = new Set(traumWoerter(`${b.wunsch} ${b.tun}`));
    const gleich = traumWoerter(`${a.wunsch} ${a.tun}`).filter(w => wb.has(w));
    if (gleich.length) aus.push({ a: a.id, b: b.id, woerter: gleich });
  }
  return aus;
}

/** Wie gehört der Traum zu euch — gemeinsam · deiner/meiner · Spannung. */
export function traumArt(k: Traumkarte, person: string): 'gemeinsam' | 'spannung' | 'meiner' | 'deiner' {
  if (k.spannung) return 'spannung';
  if (k.auch.length) return 'gemeinsam';
  return k.von === person ? 'meiner' : 'deiner';
}

// ── Maki als Interviewer (Regelwerk) ─────────────────────────────────────────────────────────────────────────────────────────────
export interface InterviewSchritt { feld: 'wunsch' | 'tun' | 'warum' | 'wahrscheinlich' | 'hindernis' | 'wennDann' | 'schritte' | 'pruefAm'; frage: string; hilfe: string }
export const INTERVIEW: readonly InterviewSchritt[] = [
  { feld: 'wunsch', frage: 'Stell dir euer Leben in fünf Jahren vor — an seinem besten. Was wünschst du dir?', hilfe: 'Ein Satz genügt. Du träumst erst für dich, niemand sieht es, bevor ihr gemeinsam aufdeckt.' },
  { feld: 'tun', frage: 'Was tut ihr da? Beschreib das Bild — gern mit einem eigenen Foto.', hilfe: 'Ein Bild vom Tun trägt weiter als eines vom Haben: ihr beim Segeln, nicht die Yacht.' },
  { feld: 'warum', frage: 'Warum ist dir das wichtig?', hilfe: 'Ein ehrlicher Satz. Dein Gegenüber schreibt später seinen eigenen dazu.' },
  { feld: 'wahrscheinlich', frage: 'Wie wahrscheinlich ist es, dass es klappt — von 1 bis 10?', hilfe: 'Ehrlich ist besser als optimistisch. Ein niedriger Wert ist kein Scheitern, sondern ein Hinweis.' },
  { feld: 'hindernis', frage: 'Was in dir — oder in euch — könnte im Weg stehen?', hilfe: 'Nicht die Umstände, sondern das Innere: Gewohnheit, Müdigkeit, Bequemlichkeit, Angst.' },
  { feld: 'wennDann', frage: 'Wenn dieses Hindernis kommt — was tut ihr dann?', hilfe: '„Wenn …, dann …“ mit Ort und Zeit. So entscheidet ihr einmal, statt jedes Mal neu.' },
  { feld: 'schritte', frage: 'Was ist der allererste Schritt? Wer macht ihn, und wann?', hilfe: 'So klein, dass er diese Woche passt. Später könnt ihr ihn mit einem Tipp als Aufgabe anlegen.' },
  { feld: 'pruefAm', frage: 'Wann schaut ihr wieder auf diesen Traum?', hilfe: 'Meist am Ende des Quartals — dann frischt ihr auf, baut um oder lasst los.' },
];

/** Der nächste offene Interview-Schritt einer Karte aus Sicht von `person` (Warum/Wahrscheinlichkeit: die eigene Zeile). */
export function naechsteFrage(k: Traumkarte | null, person: string): InterviewSchritt | null {
  if (!k) return INTERVIEW[0];
  const offen: Record<InterviewSchritt['feld'], boolean> = {
    wunsch: !k.wunsch, tun: !k.tun && !k.bild, warum: !k.warum.some(w => w.person === person),
    wahrscheinlich: !k.wahrscheinlich.some(w => w.person === person), hindernis: !k.hindernis, wennDann: !k.wennDann.length,
    schritte: !k.schritte.length, pruefAm: !k.pruefAm,
  };
  return INTERVIEW.find(s => offen[s.feld]) ?? null;
}

/** Was Maki zur Karte sagt — höchstens ein ruhiger Satz, nie eine Bewertung der Person. */
export function makiZurKarte(k: Traumkarte, person: string): string | null {
  const eigen = k.wahrscheinlich.find(w => w.person === person)?.wert;
  const min = k.wahrscheinlich.length ? Math.min(...k.wahrscheinlich.map(w => w.wert)) : null;
  if (k.status === 'losgelassen') return 'Losgelassen ist ein gutes Ergebnis — der Platz ist frei für etwas, das jetzt besser passt.';
  if (min !== null && min <= 3) return `${eigen !== undefined && eigen <= 3 ? 'Du schätzt es' : 'Es wird'} gerade eher unwahrscheinlich eingeschätzt. Was müsste passieren, damit es wahrscheinlicher wird? Ihr könnt den Traum auch kleiner umbauen — oder ihn bewusst loslassen.`;
  if (k.status === 'aktiv' && !k.schritte.length) return 'Was ist der allererste Schritt — so klein, dass er diese Woche passt?';
  if (k.bild && !k.tun) return 'Zeigt euer Bild das Tun? Ein Satz dazu, was ihr dort macht, hilft beim Dranbleiben.';
  return null;
}

/** Der nächste Schritt der aktiven Karten (für „Heute“): nur EIN Satz je Karte, nur sichtbare, ohne erledigte Aufgabe. */
export function naechsteSchritte(karten: readonly Traumkarte[]): { karteId: string; wunsch: string; schritt: TraumSchritt }[] {
  return karten.filter(k => k.status === 'aktiv' && k.schritte.length).map(k => ({ karteId: k.id, wunsch: k.wunsch, schritt: k.schritte[0] }));
}

/** Fällige Prüftermine (heute oder früher) — für den Rückblick. */
export const traeumeFaellig = (karten: readonly Traumkarte[], heute: string): Traumkarte[] =>
  karten.filter(k => (k.status === 'traum' || k.status === 'aktiv') && k.pruefAm && k.pruefAm <= heute);
