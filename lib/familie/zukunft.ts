// ─── Ziele & Zukunft zu zweit — der Bestand `paar-zukunft--<haushalt>` (29.11., Private App Etappe C) — rein ────────────────────────
// EIN neuer Bestand je Haushalt (nur Privat, nie gemischt) mit fünf Teilen:
//   · zielkarten  Zielkarten (lib/familie/zielkarte.ts, Rang 4)
//   · traeume     Traumkarten des Visionboards + `aufdecken` (die laufende Aufdeck-Runde; lib/familie/traumkarte.ts, Rang 5)
//   · grenzen     die Grenzkarte Geschäft & Familie (Rang 10): Tabuzeiten, Entscheidungsregeln, Prüfung im Quartal — bewusst OHNE
//                 Inhalte aus dem Business (keine Firmen, Termine, Zahlen): nur, was das Paar selbst hineinschreibt
//   · woher       „Woher wir kommen“ (Rang 11): Kennenlernen, Meilensteine und gemeisterte Krisen — ehrlich, nicht nur Hochglanz
//   · briefe      „Brief an uns in zehn Jahren“ (Rang 11): einmal im Jahr, versiegelt bis zum Datum — der Server liefert den Text erst
//                 ab `offenAb` (`zukunftFuerPerson`); versiegelt ändert ihn niemand mehr.
// Regeln wie in den Familien-Listen (lib/familie/listen-stand.ts): GET liefert je Eintrag `stand` = Fingerabdruck der SICHT der Person;
// Änderung mit veraltetem Stand → 409 mit `konflikte[]`, nichts gespeichert; ohne Stand = Teil-Merge der mitgeschickten Felder; `stand`
// wird nie gespeichert. „Nur ich“ (persönliche Ziele, Traum-Entwürfe) filtert NUR `zukunftFuerPerson` — die EINE Filterstelle.
// Den Fingerabdruck rechnet der Server (zukunft-server.ts) und gibt ihn als Funktion herein — so bleibt diese Datei ohne node:crypto.

import { ZukunftFehler, txt, tagOderLeer, wahl, personOk, kennung, naechstesQuartal } from './zukunft-grund';
import { zielkarteLesen, zielkarteSetzen, zielGrenzeVerletzt, zielSichtbar, zielGehoert, zielKonflikte, zieleFaellig, type Zielkarte, type ZielKonflikt } from './zielkarte';
import { traumkarteLesen, traumkarteSetzen, traumGrenzeVerletzt, traumSichtbar, aufdeckenAnwenden, ueberschneidungen, naechsteSchritte, traeumeFaellig, type Traumkarte, type Ueberschneidung, TRAUM_GRENZEN } from './traumkarte';

export interface Tabuzeit { id: string; tage: number[]; von: string; bis: string; text: string }
export interface Entscheidungsregel { id: string; thema: string; wer: 'gemeinsam' | 'allein'; person: string; text: string }
export interface Grenzkarte { tabu: Tabuzeit[]; regeln: Entscheidungsregel[]; pruefAm: string; geprueftAm?: string; von: string; geaendert: string }

export type WoherArt = 'kennenlernen' | 'meilenstein' | 'gemeistert';
export const WOHER_ARTEN: readonly WoherArt[] = ['kennenlernen', 'meilenstein', 'gemeistert'];
export const WOHER_TEXT: Record<WoherArt, string> = { kennenlernen: 'Wie wir uns kennengelernt haben', meilenstein: 'Meilenstein', gemeistert: 'Was wir gemeistert haben' };
export interface WoherEintrag { id: string; datum: string; titel: string; text: string; art: WoherArt; von: string; angelegt: string }

export interface Brief { id: string; jahr: number; text: string; von: string[]; offenAb: string; versiegeltAm?: string; angelegt: string; geaendert: string }
/** Wie der Brief beim Browser ankommt — versiegelt und noch nicht offen: OHNE Text. */
export type BriefSicht = Omit<Brief, 'text'> & { text?: string; zu?: true };

export interface Zukunft {
  zielkarten: Zielkarte[];
  traeume: Traumkarte[];
  aufdecken: { person: string; am: string }[];
  grenzen: Grenzkarte | null;
  woher: WoherEintrag[];
  briefe: Brief[];
}

export const ZUKUNFT_LEER: Zukunft = { zielkarten: [], traeume: [], aufdecken: [], grenzen: null, woher: [], briefe: [] };
export const ZUKUNFT_GRENZEN = { ops: 20, woher: 300, briefe: 60, brief: 8000, woherTitel: 160, woherText: 1200, tabu: 20, regeln: 30, tabuText: 160, regelThema: 120, regelText: 400 } as const;
export const BRIEF_JAHRE = 10;

export type ZukunftBereich = 'zielkarten' | 'traeume' | 'woher' | 'briefe' | 'grenzen' | 'aufdecken';
export const ZUKUNFT_BEREICHE: readonly ZukunftBereich[] = ['zielkarten', 'traeume', 'woher', 'briefe', 'grenzen', 'aufdecken'];
export interface ZukunftOp { bereich: ZukunftBereich; op: 'upsert' | 'weg'; eintrag?: Record<string, unknown>; id?: string; stand?: string }

const liste = <T,>(v: unknown, lesen: (x: unknown) => T | null): T[] => (Array.isArray(v) ? v.map(lesen).filter((x): x is T => !!x) : []);

function grenzenLesen(roh: unknown): Grenzkarte | null {
  const o = (roh && typeof roh === 'object' ? roh : null) as Record<string, unknown> | null;
  if (!o) return null;
  return {
    tabu: Array.isArray(o.tabu) ? (o.tabu as Tabuzeit[]).filter(t => t && typeof t.id === 'string' && Array.isArray(t.tage)) : [],
    regeln: Array.isArray(o.regeln) ? (o.regeln as Entscheidungsregel[]).filter(r => r && typeof r.id === 'string' && typeof r.thema === 'string') : [],
    pruefAm: typeof o.pruefAm === 'string' ? o.pruefAm : '',
    ...(typeof o.geprueftAm === 'string' ? { geprueftAm: o.geprueftAm } : {}),
    von: personOk(o.von), geaendert: typeof o.geaendert === 'string' ? o.geaendert : '',
  };
}
const woherLesen = (roh: unknown): WoherEintrag | null => {
  const o = (roh && typeof roh === 'object' ? roh : null) as Record<string, unknown> | null;
  if (!o || typeof o.id !== 'string' || typeof o.titel !== 'string') return null;
  return { id: o.id, datum: typeof o.datum === 'string' ? o.datum : '', titel: o.titel, text: typeof o.text === 'string' ? o.text : '', art: wahl(o.art, WOHER_ARTEN, 'meilenstein'), von: personOk(o.von), angelegt: typeof o.angelegt === 'string' ? o.angelegt : '' };
};
const briefLesen = (roh: unknown): Brief | null => {
  const o = (roh && typeof roh === 'object' ? roh : null) as Record<string, unknown> | null;
  if (!o || typeof o.id !== 'string' || !Number.isInteger(o.jahr)) return null;
  return {
    id: o.id, jahr: o.jahr as number, text: typeof o.text === 'string' ? o.text : '', von: Array.isArray(o.von) ? (o.von as unknown[]).filter((x): x is string => typeof x === 'string') : [],
    offenAb: typeof o.offenAb === 'string' ? o.offenAb : '', ...(typeof o.versiegeltAm === 'string' ? { versiegeltAm: o.versiegeltAm } : {}),
    angelegt: typeof o.angelegt === 'string' ? o.angelegt : '', geaendert: typeof o.geaendert === 'string' ? o.geaendert : '',
  };
};

/** Säubern beim Lesen — nichts wird gekürzt, Unlesbares fällt nur aus der Sicht (Altbestand bleibt lesbar). */
export function zukunftSaeubern(roh: unknown): Zukunft {
  const o = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  return {
    zielkarten: liste(o.zielkarten, zielkarteLesen),
    traeume: liste(o.traeume, traumkarteLesen),
    aufdecken: Array.isArray(o.aufdecken) ? (o.aufdecken as { person: string; am: string }[]).filter(a => a && typeof a.person === 'string' && typeof a.am === 'string') : [],
    grenzen: grenzenLesen(o.grenzen),
    woher: liste(o.woher, woherLesen),
    briefe: liste(o.briefe, briefLesen),
  };
}

// ── Sicht ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const briefOffen = (b: Pick<Brief, 'versiegeltAm' | 'offenAb'>, heute: string): boolean => !b.versiegeltAm || (!!b.offenAb && b.offenAb <= heute);
export function briefSicht(b: Brief, heute: string): BriefSicht {
  if (briefOffen(b, heute)) return { ...b };
  const { text: _t, ...rest } = b;
  return { ...rest, zu: true };
}

/** Der Eintrag eines Bereichs, wie `person` ihn sieht — Grundlage für den Stand. */
export function eintragSicht(bereich: ZukunftBereich, e: unknown, heute: string): unknown {
  return bereich === 'briefe' ? briefSicht(e as Brief, heute) : e;
}

/** Tabuzeit jetzt? (Berliner Wochentag 1 = Montag … 7 = Sonntag, Uhrzeit „HH:MM“; Fenster über Mitternacht erlaubt.) Rein. */
export function tabuJetzt(g: Grenzkarte | null, wochentag: number, uhr: string): Tabuzeit | null {
  if (!g) return null;
  return g.tabu.find(t => {
    if (t.von <= t.bis) return t.tage.includes(wochentag) && uhr >= t.von && uhr < t.bis;
    const gestern = wochentag === 1 ? 7 : wochentag - 1;
    return (t.tage.includes(wochentag) && uhr >= t.von) || (t.tage.includes(gestern) && uhr < t.bis);
  }) ?? null;
}

export interface ZukunftSicht {
  zielkarten: (Zielkarte & { stand: string })[];
  traeume: (Traumkarte & { stand: string })[];
  grenzen: (Grenzkarte & { stand: string }) | null;
  woher: (WoherEintrag & { stand: string })[];
  briefe: (BriefSicht & { stand: string })[];
  /** Aufdeck-Runde: wer schon „bereit“ ist, und wie viele Träume jede Person vorbereitet hat (nur die Zahl, nie der Inhalt). */
  aufdecken: { bereit: string[]; vorbereitet: { person: string; anzahl: number }[] };
  konflikte: ZielKonflikt[];
  ueberschneidungen: Ueberschneidung[];
  faellig: { ziele: string[]; traeume: string[]; grenzen: boolean };
  naechste: ReturnType<typeof naechsteSchritte>;
  briefDiesesJahr: boolean;
}

/**
 * Die EINE Filterstelle: persönliche Ziele anderer nur geteilt, Traum-Entwürfe anderer nie (nur deren Anzahl), versiegelte Briefe ohne Text.
 * `stand` = Fingerabdruck der Sicht (Funktion vom Server).
 */
export function zukunftFuerPerson(z: Zukunft, person: string, heute: string, fp: (v: unknown) => string): ZukunftSicht {
  const ziele = z.zielkarten.filter(k => zielSichtbar(k, person));
  const traeume = z.traeume.filter(k => traumSichtbar(k, person));
  const vorbereitet = new Map<string, number>();
  for (const k of z.traeume) if (!k.aufgedecktAm && k.bereit && k.von && k.von !== person) vorbereitet.set(k.von, (vorbereitet.get(k.von) ?? 0) + 1);
  const briefe = z.briefe.map(b => briefSicht(b, heute));
  return {
    zielkarten: ziele.map(k => ({ ...k, stand: fp(k) })),
    traeume: traeume.map(k => ({ ...k, stand: fp(k) })),
    grenzen: z.grenzen ? { ...z.grenzen, stand: fp(z.grenzen) } : null,
    woher: [...z.woher].sort((a, b) => a.datum.localeCompare(b.datum)).map(e => ({ ...e, stand: fp(e) })),
    briefe: briefe.map(b => ({ ...b, stand: fp(b) })),
    aufdecken: { bereit: z.aufdecken.map(a => a.person), vorbereitet: [...vorbereitet.entries()].map(([p, anzahl]) => ({ person: p, anzahl })) },
    konflikte: zielKonflikte(ziele),
    ueberschneidungen: ueberschneidungen(traeume),
    faellig: { ziele: zieleFaellig(ziele, heute).map(k => k.id), traeume: traeumeFaellig(traeume, heute).map(k => k.id), grenzen: !!z.grenzen?.pruefAm && z.grenzen.pruefAm <= heute },
    naechste: naechsteSchritte(traeume),
    briefDiesesJahr: z.briefe.some(b => b.jahr === Number(heute.slice(0, 4))),
  };
}

// ── Schreiben ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function grenzenSetzen(alt: Grenzkarte | null, e: Record<string, unknown>, person: string, jetzt: string, heute: string): Grenzkarte {
  const g: Grenzkarte = alt ? { ...alt } : { tabu: [], regeln: [], pruefAm: naechstesQuartal(heute), von: person, geaendert: jetzt };
  if ('tabu' in e) {
    if (!Array.isArray(e.tabu)) throw new ZukunftFehler('Tabuzeiten ungültig.', 400);
    if (e.tabu.length > ZUKUNFT_GRENZEN.tabu) throw new ZukunftFehler(`Höchstens ${ZUKUNFT_GRENZEN.tabu} Tabuzeiten — nichts gespeichert.`, 413);
    g.tabu = e.tabu.map((x, i) => {
      const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      const tage = (Array.isArray(o.tage) ? o.tage : []).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 7);
      const uhr = (v: unknown, n: string) => { if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new ZukunftFehler(`${n}: bitte „HH:MM“.`, 400); return v; };
      if (!tage.length) throw new ZukunftFehler('Eine Tabuzeit braucht mindestens einen Wochentag.', 400);
      return { id: typeof o.id === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(o.id) ? o.id : `t${i + 1}`, tage: [...new Set(tage)].sort(), von: uhr(o.von, 'Von'), bis: uhr(o.bis, 'Bis'), text: txt(o.text, ZUKUNFT_GRENZEN.tabuText, 'Die Tabuzeit') };
    });
  }
  if ('regeln' in e) {
    if (!Array.isArray(e.regeln)) throw new ZukunftFehler('Regeln ungültig.', 400);
    if (e.regeln.length > ZUKUNFT_GRENZEN.regeln) throw new ZukunftFehler(`Höchstens ${ZUKUNFT_GRENZEN.regeln} Regeln — nichts gespeichert.`, 413);
    g.regeln = e.regeln.map((x, i) => {
      const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      const wer = o.wer === 'allein' ? 'allein' : 'gemeinsam';
      return { id: typeof o.id === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(o.id) ? o.id : `r${i + 1}`, thema: txt(o.thema, ZUKUNFT_GRENZEN.regelThema, 'Das Thema'), wer, person: wer === 'allein' ? personOk(o.person) : '', text: txt(o.text, ZUKUNFT_GRENZEN.regelText, 'Die Regel') } as Entscheidungsregel;
    }).filter(r => r.thema);
  }
  if (e.geprueft === true) { g.geprueftAm = jetzt; g.pruefAm = naechstesQuartal(heute); }
  if ('pruefAm' in e) g.pruefAm = tagOderLeer(e.pruefAm, 'Der Prüftermin') || naechstesQuartal(heute);
  g.geaendert = jetzt;
  return g;
}

function woherSetzen(alt: WoherEintrag | undefined, e: Record<string, unknown>, person: string, jetzt: string): WoherEintrag {
  const w: WoherEintrag = alt ? { ...alt } : { id: String(e.id), datum: '', titel: '', text: '', art: 'meilenstein', von: person, angelegt: jetzt };
  if ('datum' in e) {
    const d = e.datum == null ? '' : String(e.datum);
    if (d && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(d)) throw new ZukunftFehler('Datum: Jahr, Monat oder Tag (JJJJ, JJJJ-MM, JJJJ-MM-TT).', 400);
    w.datum = d;
  }
  if ('titel' in e) w.titel = txt(e.titel, ZUKUNFT_GRENZEN.woherTitel, 'Der Titel');
  if ('text' in e) w.text = txt(e.text, ZUKUNFT_GRENZEN.woherText, 'Die Geschichte');
  if ('art' in e) w.art = wahl(e.art, WOHER_ARTEN, w.art);
  if (!w.titel) throw new ZukunftFehler('Der Eintrag braucht einen Titel.', 400);
  return w;
}

/** Kalendertag + n Jahre (29. Februar → 28. Februar, wenn es ihn nicht gibt). */
export function jahrePlus(tag: string, n: number): string {
  const j = Number(tag.slice(0, 4)) + n, m = Number(tag.slice(5, 7)), t = Number(tag.slice(8, 10));
  const letzter = new Date(Date.UTC(j, m, 0)).getUTCDate();
  return `${j}-${tag.slice(5, 7)}-${String(Math.min(t, letzter)).padStart(2, '0')}`;
}

function briefSetzen(alt: Brief | undefined, e: Record<string, unknown>, person: string, jetzt: string, heute: string, alle: readonly Brief[]): Brief {
  const jahr = Number(heute.slice(0, 4));
  if (!alt && alle.some(b => b.jahr === jahr)) throw new ZukunftFehler('Für dieses Jahr gibt es schon einen Brief — einmal im Jahr genügt. Ergänzt ihn, solange er nicht versiegelt ist.', 409);
  const b: Brief = alt ? { ...alt, von: [...alt.von] } : { id: String(e.id), jahr, text: '', von: [], offenAb: jahrePlus(heute, BRIEF_JAHRE), angelegt: jetzt, geaendert: jetzt };
  if (b.versiegeltAm) throw new ZukunftFehler(briefOffen(b, heute) ? 'Der Brief ist geöffnet — er bleibt, wie ihr ihn geschrieben habt.' : 'Der Brief ist versiegelt — niemand ändert oder liest ihn vor dem Datum.', 409);
  if ('text' in e) { b.text = txt(e.text, ZUKUNFT_GRENZEN.brief, 'Der Brief'); if (!b.von.includes(person)) b.von.push(person); }
  if ('offenAb' in e) {
    const d = tagOderLeer(e.offenAb, 'Das Öffnungsdatum');
    if (d && d <= heute) throw new ZukunftFehler('Der Brief öffnet sich erst in der Zukunft — bitte ein späteres Datum.', 400);
    if (d) b.offenAb = d;
  }
  if (e.versiegeln === true) {
    if (!b.text) throw new ZukunftFehler('Ein leerer Brief lässt sich nicht versiegeln.', 400);
    if (!b.offenAb || b.offenAb <= heute) throw new ZukunftFehler('Der Brief braucht ein Öffnungsdatum in der Zukunft.', 400);
    b.versiegeltAm = jetzt;
  }
  b.geaendert = jetzt;
  return b;
}

/**
 * Änderungen anwenden (rein). `personen` = Speichernamen der Konten des Haushalts (Aufdecken). Ergebnis: neuer Bestand + die Bild-Namen,
 * die der Server danach aus der Bild-Ablage entfernt (gelöschte Traumkarten). Veralteter Stand → `ZukunftFehler` 409 mit `konflikte`.
 */
export function zukunftAnwenden(z: Zukunft, ops: readonly ZukunftOp[], person: string, personen: readonly string[], jetzt: string, heute: string, fp: (v: unknown) => string): { zukunft: Zukunft; bildWeg: string[] } {
  if (!Array.isArray(ops) || !ops.length) throw new ZukunftFehler('Keine Änderung.', 400);
  if (ops.length > ZUKUNFT_GRENZEN.ops) throw new ZukunftFehler(`Höchstens ${ZUKUNFT_GRENZEN.ops} Änderungen je Aufruf — nichts gespeichert.`, 413);
  let n: Zukunft = { ...z, zielkarten: [...z.zielkarten], traeume: [...z.traeume], woher: [...z.woher], briefe: [...z.briefe], aufdecken: [...z.aufdecken] };
  const bildWeg: string[] = [];
  const konflikte: { bereich: string; id: string; aktuell: unknown }[] = [];
  const pruefe = (bereich: ZukunftBereich, alt: unknown, stand: unknown, id: string, sichtbar: boolean) => {
    if (typeof stand !== 'string' || !alt || !sichtbar) return true;
    const aktuell = eintragSicht(bereich, alt, heute);
    if (fp(aktuell) === stand) return true;
    konflikte.push({ bereich, id, aktuell });
    return false;
  };
  for (const op of ops) {
    const bereich = wahl(op?.bereich, ZUKUNFT_BEREICHE, '' as ZukunftBereich);
    if (!bereich) throw new ZukunftFehler('Unbekannter Bereich.', 400);
    const e = (op.eintrag && typeof op.eintrag === 'object' ? op.eintrag : {}) as Record<string, unknown>;
    if (bereich === 'aufdecken') {
      const r = aufdeckenAnwenden(n.traeume, n.aufdecken, person, personen, jetzt, op.op !== 'weg');
      n = { ...n, traeume: r.karten, aufdecken: r.runde };
      continue;
    }
    if (bereich === 'grenzen') {
      if (!pruefe('grenzen', n.grenzen, op.stand, 'grenzen', true)) continue;
      if (op.op === 'weg') { n = { ...n, grenzen: null }; continue; }
      n = { ...n, grenzen: grenzenSetzen(n.grenzen, e, person, jetzt, heute) };
      continue;
    }
    const id = kennung(op.op === 'weg' ? (op.id ?? e.id) : e.id);
    if (bereich === 'zielkarten') {
      const alt = n.zielkarten.find(k => k.id === id);
      if (!pruefe(bereich, alt, op.stand, id, !!alt && zielSichtbar(alt, person))) continue;
      if (op.op === 'weg') {
        if (!alt || !zielSichtbar(alt, person)) continue;
        if (!zielGehoert(alt, person)) throw new ZukunftFehler('Dieses persönliche Ziel kann nur die Person entfernen, die es angelegt hat.', 403);
        n.zielkarten = n.zielkarten.filter(k => k.id !== id);
        continue;
      }
      if (!alt && n.zielkarten.length >= 60) throw new ZukunftFehler('Höchstens 60 Zielkarten — legt alte ins Archiv oder entfernt sie. Nichts gespeichert.', 413);
      const neu = zielkarteSetzen(alt, e, person, jetzt, heute);
      const grenze = zielGrenzeVerletzt(n.zielkarten, neu);
      if (grenze && (!alt || alt.status !== 'aktiv' || alt.art !== neu.art)) throw new ZukunftFehler(grenze, 409);
      n.zielkarten = alt ? n.zielkarten.map(k => (k.id === id ? neu : k)) : [...n.zielkarten, neu];
    } else if (bereich === 'traeume') {
      const alt = n.traeume.find(k => k.id === id);
      if (!pruefe(bereich, alt, op.stand, id, !!alt && traumSichtbar(alt, person))) continue;
      if (op.op === 'weg') {
        if (!alt || !traumSichtbar(alt, person)) continue;
        if (alt.von && alt.von !== person) throw new ZukunftFehler('Einen Traum entfernt nur, wer ihn geträumt hat. Ihr könnt ihn gemeinsam loslassen — das ist ein gutes Ergebnis.', 403);
        if (alt.bild) bildWeg.push(alt.bild.name);
        n.traeume = n.traeume.filter(k => k.id !== id);
        continue;
      }
      if (!alt && n.traeume.length >= TRAUM_GRENZEN.karten) throw new ZukunftFehler(`Höchstens ${TRAUM_GRENZEN.karten} Traumkarten — lasst alte los oder entfernt sie. Nichts gespeichert.`, 413);
      const neu = traumkarteSetzen(alt, e, person, jetzt);
      const grenze = traumGrenzeVerletzt(n.traeume.filter(k => traumSichtbar(k, person)), neu);
      if (grenze && alt?.status !== 'aktiv') throw new ZukunftFehler(grenze, 409);
      n.traeume = alt ? n.traeume.map(k => (k.id === id ? neu : k)) : [...n.traeume, neu];
    } else if (bereich === 'woher') {
      const alt = n.woher.find(w => w.id === id);
      if (!pruefe(bereich, alt, op.stand, id, true)) continue;
      if (op.op === 'weg') { n.woher = n.woher.filter(w => w.id !== id); continue; }
      if (!alt && n.woher.length >= ZUKUNFT_GRENZEN.woher) throw new ZukunftFehler(`Höchstens ${ZUKUNFT_GRENZEN.woher} Einträge — nichts gespeichert.`, 413);
      const neu = woherSetzen(alt, e, person, jetzt);
      n.woher = alt ? n.woher.map(w => (w.id === id ? neu : w)) : [...n.woher, neu];
    } else if (bereich === 'briefe') {
      const alt = n.briefe.find(b => b.id === id);
      if (!pruefe(bereich, alt, op.stand, id, true)) continue;
      if (op.op === 'weg') { n.briefe = n.briefe.filter(b => b.id !== id); continue; }
      if (!alt && n.briefe.length >= ZUKUNFT_GRENZEN.briefe) throw new ZukunftFehler('Zu viele Briefe — nichts gespeichert.', 413);
      const neu = briefSetzen(alt, e, person, jetzt, heute, n.briefe);
      n.briefe = alt ? n.briefe.map(b => (b.id === id ? neu : b)) : [...n.briefe, neu];
    }
  }
  if (konflikte.length) throw new ZukunftFehler('Inzwischen hat jemand anderes etwas geändert — deine Fassung ist nicht gespeichert. Bitte ansehen und erneut speichern.', 409, konflikte);
  return { zukunft: n, bildWeg };
}

/** Bild an eine Traumkarte hängen (nur über die Bild-Route). Liefert den neuen Bestand und das alte Bild (zum Entfernen). Rein. */
export function traumBildSetzen(z: Zukunft, id: string, bild: { name: string; von: string } | null, person: string, jetzt: string): { zukunft: Zukunft; altesBild: string | null } {
  const k = z.traeume.find(t => t.id === id);
  if (!k || !traumSichtbar(k, person)) throw new ZukunftFehler('Traumkarte nicht gefunden.', 404);
  const altesBild = k.bild?.name ?? null;
  const neu: Traumkarte = { ...k, geaendert: jetzt };
  if (bild) neu.bild = bild; else delete neu.bild;
  return { zukunft: { ...z, traeume: z.traeume.map(t => (t.id === id ? neu : t)) }, altesBild };
}

/** Darf `person` dieses Bild sehen? Nur, wenn es an einer Karte hängt, die sie sieht. */
export const bildSichtbar = (z: Zukunft, name: string, person: string): boolean => z.traeume.some(k => k.bild?.name === name && traumSichtbar(k, person));

// ── Konto löschen / Export (Art. 15/17) ──────────────────────────────────────────────────────────────────────────────────────────
/**
 * Art. 17: persönliche Ziele der Person, ihre Traum-Entwürfe und ihre Fotos fallen weg (die Bild-Namen gibt die Funktion zurück, der
 * Server löscht die Dateien); gemeinsame Karten bleiben ohne Namen (eigene Zeilen Warum/Hilfe/Wahrscheinlichkeit/„trage ich mit“ weg),
 * Zeitleiste und Briefe bleiben (gemeinsam geschrieben), `von` wird leer. Rein.
 */
export function zukunftOhnePerson(z: Zukunft, person: string): { zukunft: Zukunft; anzahl: number; bilder: string[] } {
  let anzahl = 0;
  const bilder: string[] = [];
  const zielkarten = z.zielkarten.flatMap(k => {
    if (k.art === 'meins' && k.von === person) { anzahl++; return []; }
    const beteiligt = k.von === person || k.traeger === person || k.warum.some(w => w.person === person) || k.hilfe.some(h => h.person === person);
    if (!beteiligt) return [k];
    anzahl++;
    return [{ ...k, von: k.von === person ? '' : k.von, traeger: k.traeger === person ? 'beide' : k.traeger, warum: k.warum.filter(w => w.person !== person), hilfe: k.hilfe.filter(h => h.person !== person) }];
  });
  const traeume = z.traeume.flatMap(k => {
    if (k.von === person && !k.aufgedecktAm) { anzahl++; if (k.bild) bilder.push(k.bild.name); return []; }
    const beteiligt = k.von === person || k.bild?.von === person || k.auch.includes(person) || k.warum.some(w => w.person === person) || k.wahrscheinlich.some(w => w.person === person) || k.schritte.some(s => s.wer === person);
    if (!beteiligt) return [k];
    anzahl++;
    const n: Traumkarte = {
      ...k, von: k.von === person ? '' : k.von, auch: k.auch.filter(p => p !== person), warum: k.warum.filter(w => w.person !== person),
      wahrscheinlich: k.wahrscheinlich.filter(w => w.person !== person), schritte: k.schritte.map(s => (s.wer === person ? { ...s, wer: 'beide' } : s)),
    };
    if (k.bild?.von === person) { bilder.push(k.bild.name); delete n.bild; }
    return [n];
  });
  const woher = z.woher.map(w => (w.von === person ? (anzahl++, { ...w, von: '' }) : w));
  const briefe = z.briefe.map(b => (b.von.includes(person) ? (anzahl++, { ...b, von: b.von.filter(p => p !== person) }) : b));
  const grenzen = z.grenzen ? { ...z.grenzen, von: z.grenzen.von === person ? '' : z.grenzen.von, regeln: z.grenzen.regeln.map(r => (r.person === person ? { ...r, person: '' } : r)) } : null;
  return { zukunft: { zielkarten, traeume, aufdecken: z.aufdecken.filter(a => a.person !== person), grenzen, woher, briefe }, anzahl, bilder };
}

/**
 * Art. 15: was von der Person stammt — eigene Karten ganz, an fremden/gemeinsamen nur die eigenen Zeilen; Briefe, an denen sie
 * mitgeschrieben hat (versiegelt und noch nicht offen: ohne Text — der Brief ist gemeinsam verschlossen, siehe nichtEnthalten im Export).
 */
export function zukunftVonPerson(z: Zukunft, person: string, heute: string): unknown[] {
  const aus: unknown[] = [];
  for (const k of z.zielkarten) {
    if (k.von === person) aus.push({ typ: 'zielkarte', ...k });
    else {
      const w = k.warum.find(x => x.person === person), h = k.hilfe.find(x => x.person === person);
      if (w || h) aus.push({ typ: 'zielkarte-zeile', id: k.id, ...(w ? { warum: w.text } : {}), ...(h ? { hilfe: h.wie } : {}) });
    }
  }
  for (const k of z.traeume) {
    if (k.von === person) aus.push({ typ: 'traumkarte', ...k });
    else {
      const w = k.warum.find(x => x.person === person), p = k.wahrscheinlich.find(x => x.person === person);
      if (w || p || k.auch.includes(person) || k.bild?.von === person) aus.push({ typ: 'traumkarte-zeile', id: k.id, ...(w ? { warum: w.text } : {}), ...(p ? { wahrscheinlich: p.wert } : {}), ...(k.auch.includes(person) ? { traegtMit: true } : {}), ...(k.bild?.von === person ? { bild: k.bild.name } : {}) });
    }
  }
  for (const w of z.woher) if (w.von === person) aus.push({ typ: 'woher', ...w });
  for (const b of z.briefe) if (b.von.includes(person)) aus.push({ typ: 'brief', ...briefSicht(b, heute) });
  if (z.grenzen?.von === person) aus.push({ typ: 'grenzkarte', ...z.grenzen });
  return aus;
}

/** Bild-Namen, die die Person hochgeladen hat (für den Export-Hinweis). */
export const bilderVonPerson = (z: Zukunft, person: string): string[] => z.traeume.filter(k => k.bild?.von === person).map(k => k.bild!.name);
