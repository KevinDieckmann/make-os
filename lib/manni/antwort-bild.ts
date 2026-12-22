// ─── Manni zeigt statt erzählt (22.12., Paket A3 aus MANNI_5X_PLAN.md) — rein, client-sicher ─────────────────────────────────────────
// Werkzeuge mit Zahlen geben neben ihrem Text EIN schlankes Bild-Objekt zurück (`erfolg(text, { bild })`); die Gesprächs-Route nimmt es aus
// `lauf.ergebnis.daten.bild`, schickt es NUR durch `antwortBildAus` (diese Datei) und reicht höchstens EINES je Antwort an die Oberfläche
// (`bild` im Antwort-Körper). Die Zeichner in components/os/manni/AntwortBild.tsx rechnen nichts — Wörter, Wege und Sätze kommen von hier.
//
// Regeln (Wächter `tests/manni-antwort-bild.test.ts`):
//   · NIE Fremdtext: keine Titel, Namen, Firmen, Notizen, Termintitel. Erlaubt sind nur Zahlen, Tage, feste Kennungen (Deal `ch-…`) und
//     Schlüssel aus festen Listen dieser Datei — die Wörter dazu stehen hier im Code. Was nicht passt, fällt weg (lieber kein Bild als ein falsches).
//   · Art.-18-Kontakte kommen gar nicht vor: die Bauer nehmen nur Zahlen/Deal-Kennungen aus der Sicht der Person (`crmSicht`, Art. 18 fehlt dort).
//   · Grenzen: Trichter ≤ 8 Stufen, Ampel-Liste ≤ 5 Punkte (Rest gezählt), Zeitstrahl ≤ 14 Tage, Beträge 0 … 1e10.
//   · Rot nur bei echter Dringlichkeit: in der Ampel-Liste die roten Deals; eine Ziel-Lücke ist gelb, ein Rückgang im Vergleich gelb.
// Neue Art = Typ + Bauer + Prüfung in `antwortBildAus` + Weg in `bildZiel` + Satz in `bildSatz` + Zeichner + Test.

import { WEG } from '@/lib/wege';

export const BILD_ARTEN = ['trichter', 'ampel', 'ziel', 'zeitstrahl', 'vergleich'] as const;
export type BildArt = (typeof BILD_ARTEN)[number];

export const BILD_GRENZEN = { stufen: 8, punkte: 5, tage: 14, betrag: 1e10, anzahl: 1_000_000 } as const;

/** Überschrift je Art — fest im Code. */
export const BILD_TITEL: Readonly<Record<BildArt, string>> = {
  trichter: 'Pipeline nach Stufen',
  ampel: 'Deals in Gefahr',
  ziel: 'Prognose gegen Ziel',
  zeitstrahl: 'Termine',
  vergleich: 'Vorher und jetzt',
};

/** Stufen der Pipeline — Schlüssel und Wort fest (dieselben Kennungen wie lib/crm/pipeline.ts `STUFEN`, offene Stufen). */
export const STUFE_WORT: Readonly<Record<string, string>> = {
  qualifiziert: 'Qualifiziert', bedarf: 'Bedarf', diagnose: 'Diagnose', angebot: 'Angebot', abschluss: 'Abschluss',
};

/** Gründe der Deal-Gesundheit (lib/crm/deal-gesundheit.ts `GesundheitGrund`) in kurzen eigenen Worten. */
export const GRUND_WORT: Readonly<Record<string, string>> = {
  still: 'still', ohneSchritt: 'ohne nächsten Schritt', schrittUeberfaellig: 'Schritt überfällig', keineAntwort: 'keine Antwort',
  einKontakt: 'nur ein Kontakt', angebotOhneAntwort: 'Angebot ohne Antwort', stufeZuLange: 'Stufe zu lange', abschlussVorbei: 'Abschlussdatum vorbei',
};

export type Ampel = 'rot' | 'gelb' | 'gruen';
export type Urteil = 'ohne_ziel' | 'geschafft' | 'auf_kurs' | 'knapp' | 'luecke';
export const URTEIL_WORT: Readonly<Record<Urteil, string>> = {
  ohne_ziel: 'ohne Ziel', geschafft: 'geschafft', auf_kurs: 'auf Kurs', knapp: 'knapp', luecke: 'Lücke zum Ziel',
};

/** Größen, die ein Vergleich zeigen darf — Wort und Einheit fest. */
export const GROESSE: Readonly<Record<string, { wort: string; einheit: 'punkte' | 'euro' | 'prozent' | 'anzahl' }>> = {
  'traktion-index': { wort: 'Traktions-Index', einheit: 'punkte' },
};
/** Wann der Vorher-Wert gilt — feste Wörter. */
export const WANN_WORT: Readonly<Record<string, string>> = { 'vor-30': 'vor 30 Tagen', 'vorwoche': 'Vorwoche', 'vormonat': 'Vormonat' };

export interface TrichterBild { art: 'trichter'; stufen: { stufe: string; anzahl: number; wert: number; gewichtet: number }[]; offen: number; gewichtet: number }
export interface AmpelBild { art: 'ampel'; zaehler: { rot: number; gelb: number }; punkte: { id: string; wert: number; ampel: Ampel; grund?: string }[]; weitere: number }
export interface ZielBild { art: 'ziel'; zeitraum: string; gewonnen: number; gewichtet: number; best: number; ziel: number | null; urteil: Urteil }
export interface ZeitstrahlBild { art: 'zeitstrahl'; von: string; tage: { tag: string; anzahl: number; belegt: number }[] }
export interface VergleichBild { art: 'vergleich'; groesse: string; wann: string; vorher: number; jetzt: number }
export type AntwortBild = TrichterBild | AmpelBild | ZielBild | ZeitstrahlBild | VergleichBild;

// ── Prüfbausteine ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const TAG = /^\d{4}-\d{2}-\d{2}$/;
const DEAL_ID = /^[a-z]{1,8}-[a-z0-9-]{1,80}$/i;
const ZEITRAUM = /^(\d{4}-\d{2}|Q[1-4] \d{4})$/;
const istObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const betrag = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= BILD_GRENZEN.betrag ? Math.round(x * 100) / 100 : null);
const zahl = (x: unknown, max: number = BILD_GRENZEN.anzahl): number | null => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= max ? x : null);
const ampelVon = (x: unknown): Ampel | null => (x === 'rot' || x === 'gelb' || x === 'gruen' ? x : null);
const URTEILE = Object.keys(URTEIL_WORT) as Urteil[];

/**
 * DIE Prüfstelle: alles, was aus einem Werkzeug-Ergebnis an die Oberfläche geht (und was die Oberfläche aus der Antwort liest), läuft hier durch.
 * Unbekannte Felder fallen weg, Texte gibt es nur als Schlüssel fester Listen; ein Verstoß an einer Pflichtstelle → `null` (kein Bild).
 */
export function antwortBildAus(x: unknown): AntwortBild | null {
  if (!istObj(x) || !BILD_ARTEN.includes(x.art as BildArt)) return null;
  switch (x.art as BildArt) {
    case 'trichter': {
      if (!Array.isArray(x.stufen) || !x.stufen.length || x.stufen.length > BILD_GRENZEN.stufen) return null;
      const stufen: TrichterBild['stufen'] = [];
      for (const s of x.stufen) {
        if (!istObj(s) || typeof s.stufe !== 'string' || !STUFE_WORT[s.stufe]) return null;
        const anzahl = zahl(s.anzahl), wert = betrag(s.wert), gewichtet = betrag(s.gewichtet);
        if (anzahl === null || wert === null || gewichtet === null) return null;
        stufen.push({ stufe: s.stufe, anzahl, wert, gewichtet });
      }
      const offen = betrag(x.offen), gewichtet = betrag(x.gewichtet);
      return offen === null || gewichtet === null ? null : { art: 'trichter', stufen, offen, gewichtet };
    }
    case 'ampel': {
      if (!istObj(x.zaehler) || !Array.isArray(x.punkte) || x.punkte.length > BILD_GRENZEN.punkte) return null;
      const rot = zahl(x.zaehler.rot), gelb = zahl(x.zaehler.gelb), weitere = zahl(x.weitere ?? 0);
      if (rot === null || gelb === null || weitere === null) return null;
      const punkte: AmpelBild['punkte'] = [];
      for (const p of x.punkte) {
        if (!istObj(p) || typeof p.id !== 'string' || !DEAL_ID.test(p.id)) return null;
        const wert = zahl(p.wert, 100), ampel = ampelVon(p.ampel);
        if (wert === null || !ampel) return null;
        punkte.push({ id: p.id, wert, ampel, ...(typeof p.grund === 'string' && GRUND_WORT[p.grund] ? { grund: p.grund } : {}) });
      }
      return { art: 'ampel', zaehler: { rot, gelb }, punkte, weitere };
    }
    case 'ziel': {
      if (typeof x.zeitraum !== 'string' || !ZEITRAUM.test(x.zeitraum) || !URTEILE.includes(x.urteil as Urteil)) return null;
      const gewonnen = betrag(x.gewonnen), gewichtet = betrag(x.gewichtet), best = betrag(x.best);
      const ziel = x.ziel === null ? null : betrag(x.ziel);
      if (gewonnen === null || gewichtet === null || best === null || (x.ziel !== null && ziel === null)) return null;
      return { art: 'ziel', zeitraum: x.zeitraum, gewonnen, gewichtet, best, ziel: ziel && ziel > 0 ? ziel : null, urteil: x.urteil as Urteil };
    }
    case 'zeitstrahl': {
      if (typeof x.von !== 'string' || !TAG.test(x.von) || !Array.isArray(x.tage) || !x.tage.length || x.tage.length > BILD_GRENZEN.tage) return null;
      const tage: ZeitstrahlBild['tage'] = [];
      for (const t of x.tage) {
        if (!istObj(t) || typeof t.tag !== 'string' || !TAG.test(t.tag)) return null;
        const anzahl = zahl(t.anzahl, 500), belegt = zahl(t.belegt ?? 0, 500);
        if (anzahl === null || belegt === null) return null;
        tage.push({ tag: t.tag, anzahl, belegt });
      }
      return { art: 'zeitstrahl', von: x.von, tage };
    }
    case 'vergleich': {
      if (typeof x.groesse !== 'string' || !GROESSE[x.groesse] || typeof x.wann !== 'string' || !WANN_WORT[x.wann]) return null;
      const vorher = betrag(x.vorher), jetzt = betrag(x.jetzt);
      return vorher === null || jetzt === null ? null : { art: 'vergleich', groesse: x.groesse, wann: x.wann, vorher, jetzt };
    }
  }
  return null;
}

/** Höchstens EIN Bild je Antwort: das zuletzt gelieferte gültige (die jüngste Frage zählt). */
export function bildDerAntwort(kandidaten: readonly unknown[]): AntwortBild | null {
  for (let i = kandidaten.length - 1; i >= 0; i--) { const b = antwortBildAus(kandidaten[i]); if (b) return b; }
  return null;
}

/** Das Bild aus `WerkzeugErgebnis.daten` (Feld `bild`) — nie wirft es. */
export function bildAusDaten(daten: unknown): AntwortBild | null {
  return istObj(daten) ? antwortBildAus(daten.bild) : null;
}

// ── Bauer: nehmen NUR Zahlen, Tage, Kennungen — die Typen lassen keinen Titel zu ────────────────────────────────────────────────────

/** Trichter aus `prognose(…).jeStufe` (lib/crm/pipeline.ts). Leere Pipeline → kein Bild. */
export function trichterBild(jeStufe: readonly { stufe: string; anzahl: number; wert: number; gewichtet: number }[]): TrichterBild | null {
  const stufen = jeStufe.filter(s => STUFE_WORT[s.stufe]).slice(0, BILD_GRENZEN.stufen).map(s => ({ stufe: s.stufe, anzahl: s.anzahl, wert: s.wert, gewichtet: s.gewichtet }));
  if (!stufen.some(s => s.anzahl > 0)) return null;
  return antwortBildAus({ art: 'trichter', stufen, offen: stufen.reduce((a, s) => a + s.wert, 0), gewichtet: stufen.reduce((a, s) => a + s.gewichtet, 0) }) as TrichterBild | null;
}

/** Ampel-Liste aus `dealsInGefahr` (schlechteste zuerst) — je Deal nur Kennung, Wert, Ampel und der schwerste Grund als Schlüssel. */
export function ampelBild(liste: readonly { id: string; wert: number; ampel: Ampel; arten?: readonly string[] }[]): AmpelBild | null {
  const gefahr = liste.filter(d => d.ampel !== 'gruen');
  if (!gefahr.length) return null;
  const punkte = gefahr.slice(0, BILD_GRENZEN.punkte).map(d => ({ id: d.id, wert: Math.max(0, Math.min(100, Math.round(d.wert))), ampel: d.ampel, ...(d.arten?.[0] ? { grund: d.arten[0] } : {}) }));
  return antwortBildAus({ art: 'ampel', zaehler: { rot: gefahr.filter(d => d.ampel === 'rot').length, gelb: gefahr.filter(d => d.ampel === 'gelb').length }, punkte, weitere: gefahr.length - punkte.length }) as AmpelBild | null;
}

/** Balken gegen Ziel aus `prognoseZeitraum` (lib/crm/prognose.ts). */
export function zielBild(p: { name: string; gewonnen: number; gewichtet: number; bestCase: number; ziel: number | null; urteil: Urteil }): ZielBild | null {
  return antwortBildAus({ art: 'ziel', zeitraum: p.name, gewonnen: p.gewonnen, gewichtet: p.gewichtet, best: p.bestCase, ziel: p.ziel, urteil: p.urteil }) as ZielBild | null;
}

const plusTage = (tag: string, n: number) => new Date(Date.parse(`${tag}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** Zeitstrahl: je Tag die Zahl der Termine (und der nur „Belegt“-Zeiten) — aus den Starttagen, nie aus Titeln. Mehr als 14 Tage → die ersten 14. */
export function zeitstrahlBild(von: string, tageAnzahl: number, termine: readonly { start: string; belegt?: boolean }[]): ZeitstrahlBild | null {
  if (!TAG.test(von) || !termine.length) return null;
  const n = Math.max(1, Math.min(BILD_GRENZEN.tage, Math.floor(tageAnzahl)));
  const tage = Array.from({ length: n }, (_, i) => ({ tag: plusTage(von, i), anzahl: 0, belegt: 0 }));
  const je = new Map(tage.map(t => [t.tag, t]));
  for (const t of termine) {
    const d = je.get(String(t.start).slice(0, 10));
    if (d) { if (t.belegt) d.belegt++; else d.anzahl++; }
  }
  if (!tage.some(t => t.anzahl + t.belegt > 0)) return null;
  return antwortBildAus({ art: 'zeitstrahl', von, tage }) as ZeitstrahlBild | null;
}

/** Vergleich zweier Werte derselben Größe (z. B. Traktions-Index heute gegen vor 30 Tagen). Ohne Vorher-Wert → kein Bild. */
export function vergleichBild(groesse: string, wann: string, vorher: number | null | undefined, jetzt: number | null | undefined): VergleichBild | null {
  if (vorher === null || vorher === undefined || jetzt === null || jetzt === undefined) return null;
  return antwortBildAus({ art: 'vergleich', groesse, wann, vorher, jetzt }) as VergleichBild | null;
}

/** Der gemerkte Tageswert „vor 30 Tagen“ (wie lib/kennzahlen/speicher.ts `verlaufAus`: jüngster Tag ≤ heute − 30, sonst der älteste vor heute). */
export function vorDreissig(tage: Readonly<Record<string, { index: number | null }>>, heute: string): number | null {
  const frueher = Object.keys(tage).filter(t => t < heute).sort();
  const t30 = frueher.filter(t => t <= plusTage(heute, -30)).at(-1) ?? frueher[0];
  return t30 ? tage[t30].index ?? null : null;
}

// ── Für die Zeichner: Wege, Sätze, Zahlen in Worten (die Zeichner rechnen nichts) ────────────────────────────────────────────────────

export function euroKurz(n: number): string {
  if (n >= 1_000_000) return `${(Math.round(n / 100_000) / 10).toLocaleString('de-DE')} Mio. €`;
  if (n >= 10_000) return `${Math.round(n / 1000).toLocaleString('de-DE')} Tsd. €`;
  return `${Math.round(n).toLocaleString('de-DE')} €`;
}
const tagKurz = (tag: string) => `${tag.slice(8, 10)}.${tag.slice(5, 7)}.`;
const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const wochentag = (tag: string): string => WOCHENTAG[new Date(`${tag}T12:00:00Z`).getUTCDay()];
export const tagText = tagKurz;
export function zeitraumText(z: string): string {
  if (/^Q/.test(z)) return z;
  const m = Number(z.slice(5, 7));
  return `${['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][m - 1] ?? z} ${z.slice(0, 4)}`;
}
export function wertText(groesse: string, n: number): string {
  const e = GROESSE[groesse]?.einheit;
  return e === 'euro' ? euroKurz(n) : e === 'prozent' ? `${Math.round(n)} %` : e === 'punkte' ? `${Math.round(n)} Punkte` : String(Math.round(n));
}

/** Wohin ein Klick auf die Karte (bzw. einen Punkt) führt — nur über WEG. */
export function bildZiel(b: AntwortBild, punktId?: string): { href: string; titel: string } {
  switch (b.art) {
    case 'trichter': return { href: WEG.deals(), titel: 'Pipeline' };
    case 'ampel': return punktId && b.punkte.some(p => p.id === punktId) ? { href: WEG.deal(punktId), titel: 'Deal' } : { href: WEG.deals(), titel: 'Deals' };
    case 'ziel': return { href: WEG.deals(), titel: 'Pipeline' };
    case 'zeitstrahl': return { href: WEG.kalender(b.von), titel: 'Kalender' };
    case 'vergleich': return { href: WEG.markttraktion(), titel: 'Markttraktion' };
  }
}

/** Überschrift mit Zeitraum, wo es einen gibt. */
export function bildTitel(b: AntwortBild): string {
  if (b.art === 'ziel') return `${BILD_TITEL.ziel} · ${zeitraumText(b.zeitraum)}`;
  if (b.art === 'zeitstrahl') return `${BILD_TITEL.zeitstrahl} · ${b.tage.length} Tage ab ${tagKurz(b.von)}`;
  if (b.art === 'vergleich') return GROESSE[b.groesse].wort;
  return BILD_TITEL[b.art];
}

/** „Was sehe ich?“ — ein Satz, jede Zahl mit ihrem Wort (auch für Vorleser als Beschriftung der Grafik). */
export function bildSatz(b: AntwortBild): string {
  switch (b.art) {
    case 'trichter': {
      const n = b.stufen.reduce((a, s) => a + s.anzahl, 0);
      return `${n} offene Deals über ${b.stufen.filter(s => s.anzahl).length} Stufen, zusammen ${euroKurz(b.offen)}, gewichtet ${euroKurz(b.gewichtet)}. Je breiter der Balken, desto mehr Wert liegt in der Stufe.`;
    }
    case 'ampel':
      return `${b.zaehler.rot} rot und ${b.zaehler.gelb} gelb. Jeder Punkt ist ein Deal mit Gesundheit 0–100 und seinem schwersten Grund${b.weitere ? `; ${b.weitere} weitere in der Liste` : ''}.`;
    case 'ziel':
      return b.ziel
        ? `Gewonnen ${euroKurz(b.gewonnen)} plus gewichtet offen ${euroKurz(b.gewichtet)} gegen das Ziel ${euroKurz(b.ziel)} — ${URTEIL_WORT[b.urteil]}. Der helle Strich ist der beste Fall.`
        : `Gewonnen ${euroKurz(b.gewonnen)}, gewichtet offen ${euroKurz(b.gewichtet)}, bester Fall ${euroKurz(b.best)} — ohne Vertriebsziel kein Vergleich.`;
    case 'zeitstrahl': {
      const n = b.tage.reduce((a, t) => a + t.anzahl, 0), bel = b.tage.reduce((a, t) => a + t.belegt, 0);
      return `${n} Termine${bel ? ` und ${bel} belegte Zeiten` : ''} an ${b.tage.filter(t => t.anzahl + t.belegt).length} von ${b.tage.length} Tagen. Je höher der Strich, desto voller der Tag.`;
    }
    case 'vergleich': {
      const d = Math.round(b.jetzt - b.vorher);
      return `${WANN_WORT[b.wann]} ${wertText(b.groesse, b.vorher)}, heute ${wertText(b.groesse, b.jetzt)} — ${d === 0 ? 'unverändert' : d > 0 ? `${d} mehr` : `${-d} weniger`}.`;
    }
  }
}

/** Anteil 0–1 für Balken (rein, damit die Zeichner nur zeichnen). */
export function anteil(wert: number, max: number): number {
  return max > 0 ? Math.max(0, Math.min(1, wert / max)) : 0;
}

// ── Zeichen-Werte je Art (rein): Anteile 0–1 und fertige Wörter — die Zeichner setzen sie nur ein ────────────────────────────────────

export function trichterZeilen(b: TrichterBild): { stufe: string; wort: string; anteil: number; text: string }[] {
  const max = Math.max(0, ...b.stufen.map(s => s.wert));
  return b.stufen.map(s => ({ stufe: s.stufe, wort: STUFE_WORT[s.stufe], anteil: s.anzahl ? Math.max(0.06, anteil(s.wert, max)) : 0, text: `${s.anzahl} · ${euroKurz(s.wert)}` }));
}

export function ampelZeilen(b: AmpelBild): { id: string; ampel: Ampel; anteil: number; wort: string; text: string }[] {
  return b.punkte.map(p => ({ id: p.id, ampel: p.ampel, anteil: Math.max(0.04, p.wert / 100), wort: p.grund ? GRUND_WORT[p.grund] : 'ohne Grund', text: `${p.wert} von 100` }));
}

export type Ton = 'gut' | 'achtung' | 'neutral';
export function zielTeile(b: ZielBild): { gewonnen: number; offen: number; ziel: number | null; best: number; ton: Ton; urteil: string; zeilen: { wort: string; text: string }[] } {
  const max = Math.max(b.ziel ?? 0, b.best, b.gewonnen + b.gewichtet) * 1.05 || 1;
  const ton: Ton = b.urteil === 'geschafft' || b.urteil === 'auf_kurs' ? 'gut' : b.urteil === 'knapp' || b.urteil === 'luecke' ? 'achtung' : 'neutral';
  return {
    gewonnen: anteil(b.gewonnen, max), offen: anteil(b.gewichtet, max), ziel: b.ziel ? anteil(b.ziel, max) : null, best: anteil(b.best, max), ton, urteil: URTEIL_WORT[b.urteil],
    zeilen: [
      { wort: 'gewonnen', text: euroKurz(b.gewonnen) },
      { wort: 'gewichtet offen', text: euroKurz(b.gewichtet) },
      ...(b.ziel ? [{ wort: 'Ziel', text: euroKurz(b.ziel) }] : [{ wort: 'bester Fall', text: euroKurz(b.best) }]),
    ],
  };
}

export function zeitstrahlSaeulen(b: ZeitstrahlBild): { tag: string; wt: string; datum: string; anteil: number; belegt: number; text: string; heute: boolean }[] {
  const max = Math.max(1, ...b.tage.map(t => t.anzahl + t.belegt));
  return b.tage.map((t, i) => ({
    tag: t.tag, wt: wochentag(t.tag), datum: tagKurz(t.tag), anteil: anteil(t.anzahl, max), belegt: anteil(t.belegt, max), heute: i === 0,
    text: t.anzahl + t.belegt ? `${t.anzahl}${t.belegt ? ` + ${t.belegt} belegt` : ''}` : 'frei',
  }));
}

export function vergleichTeile(b: VergleichBild): { vorher: number; jetzt: number; vorherText: string; jetztText: string; wann: string; richtung: 'auf' | 'ab' | 'gleich'; ton: Ton; delta: string } {
  const max = Math.max(b.vorher, b.jetzt) || 1;
  const d = Math.round(b.jetzt - b.vorher);
  return {
    vorher: Math.max(0.03, anteil(b.vorher, max)), jetzt: Math.max(0.03, anteil(b.jetzt, max)), vorherText: wertText(b.groesse, b.vorher), jetztText: wertText(b.groesse, b.jetzt), wann: WANN_WORT[b.wann],
    richtung: d > 0 ? 'auf' : d < 0 ? 'ab' : 'gleich', ton: d > 0 ? 'gut' : d < 0 ? 'achtung' : 'neutral', delta: d === 0 ? 'unverändert' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`,
  };
}
