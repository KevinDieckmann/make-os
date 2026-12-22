// ─── Vision Control am Handy — die Regeln (19.12., rein, client-sicher; Wächter tests/manni-handy.test.ts) ─────────────────────────────
// „Arbeite auch den Handymodus bestens aus … das Netzwerk-Thema und dass ich mit ihm spreche und ihm Aufgaben gebe wird wichtig sein;
// ab und zu soll er dann auch das Besprochene öffnen.“ Am Handy ist Vision Control EIN ruhiger Bildschirm (`/os/manni?chat=1`, ≤ 720 px):
// oben klein das Licht, das Gespräch füllt, unten das Feld mit dem großen Mikrofon. Hier stehen nur die Regeln — gezeichnet wird in
// HandyTeile.tsx / FreigabenBlatt.tsx, geschrieben wird weiter ausschließlich über die vorhandenen Routen (Stapel, Ablauf, /api/kimmi).
//   · Mikrofon: antippen startet, noch einmal antippen (oder Stille) beendet; halten und loslassen geht auch (am Handy gibt es keine Leertaste).
//   · Vorlage + Sprache: ein Vorschlag wie „Kontakt notieren“ legt einen Rahmen ins Feld — der gesprochene Satz kommt hinein, statt ihn zu ersetzen.
//   · Tastatur: verdeckt sie das Feld, rückt das Gespräch in den sichtbaren Teil (visualViewport) — Regel `tastaturLage`.
//   · Freigaben: eine Karte nach der anderen, entschieden wird NUR durch Tippen auf einen Knopf — nie durch Wischen (`blattStand`).
//   · Das Besprochene: Ansichten liegen als Blatt über dem Gespräch, mehrere als Reiter (`blattDazu`, höchstens vier wie am Rechner).

import type { Karte, StapelZeile } from './karte';

/** Dieselbe Grenze wie in app/globals.css › „Vision Control am Handy“ und in `handyGespraech()` (buehne-oeffnen.ts). */
export const HANDY_MAX = 720;
export const HANDY_MEDIEN = `(max-width: ${HANDY_MAX}px)`;

// ── Mikrofon ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** `aus` = der Server kann nicht zuhören · `unbekannt` = noch nicht gefragt. */
export type MikroLage = 'unbekannt' | 'aus' | 'bereit' | 'hoert' | 'spricht' | 'schreibt';

export function mikroLage(o: { moeglich: boolean | null; hoert: boolean; wach: boolean; spricht: boolean; schreibt: boolean }): MikroLage {
  if (o.moeglich === null) return 'unbekannt';
  if (!o.moeglich) return 'aus';
  if (o.schreibt) return 'schreibt';
  // Im Weckwort-Betrieb ist das Mikrofon dauernd offen — für den Knopf zählt nur die Einmal-Aufnahme.
  if (o.hoert && !o.wach) return o.spricht ? 'spricht' : 'hoert';
  return 'bereit';
}

/** Ab dieser Dauer gilt ein Druck als „halten“ — Loslassen beendet dann die Aufnahme. Kürzer = antippen: sie läuft weiter. */
export const HALTEN_AB_MS = 350;

/** Finger auf dem Knopf: starten, beenden (läuft schon) oder nichts (es wird gerade abgeschrieben, nicht möglich). */
export function mikroBeimDruecken(lage: MikroLage): 'starten' | 'beenden' | 'nichts' {
  if (lage === 'bereit') return 'starten';
  if (lage === 'hoert' || lage === 'spricht') return 'beenden';
  return 'nichts';
}

/** Finger hoch nach einem Start: kurz getippt → weiter zuhören (bis Stille oder zweites Tippen); gehalten → fertig, abschicken. */
export function mikroBeimLoslassen(dauerMs: number): 'weiter' | 'fertig' {
  return dauerMs >= HALTEN_AB_MS ? 'fertig' : 'weiter';
}

/** Das Wort am Knopf — sagt immer, was der nächste Tipp tut. */
export function mikroWort(lage: MikroLage): string {
  switch (lage) {
    case 'bereit': return 'Sprechen';
    case 'hoert': return 'Ich höre zu — tippen, wenn fertig';
    case 'spricht': return 'Ich höre zu — tippen, wenn fertig';
    case 'schreibt': return 'Ich schreibe mit …';
    case 'aus': return 'Sprechen geht hier nicht';
    default: return 'Mikrofon wird geprüft …';
  }
}

/** Vor dem ersten Sprechen: was gleich passiert (Berechtigung) und was mit dem Ton geschieht. Ohne Namen, ohne Technikwörter. */
export const MIKRO_ERSTES_MAL = 'Beim ersten Mal fragt dein Handy, ob das Mikrofon benutzt werden darf — bitte erlauben. Der Ton wird auf unserem eigenen Server abgeschrieben und sofort gelöscht.';

/** Kann der Server nicht zuhören: ehrlich sagen — und der Weg, der trotzdem geht (das Diktat der Handy-Tastatur schreibt ins Feld). */
export const MIKRO_AUS_TEXT = 'Zuhören ist auf diesem Server nicht eingerichtet. Das geht trotzdem: tipp ins Feld und nimm das Mikrofon auf der Tastatur deines Handys — der Text landet im Feld, dann „Senden“.';

export type Geraet = 'ios' | 'android' | 'sonst';
export function geraetAus(userAgent: string): Geraet {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  return 'sonst';
}

/** Ein Fehler des Mikrofons in einfachen Worten mit dem Weg, ihn zu beheben. Unbekannte Fehler bleiben, wie sie sind (nie verschluckt). */
export function mikroHilfe(fehler: string, geraet: Geraet): { titel: string; text: string } | null {
  const f = fehler.trim();
  if (!f) return null;
  if (/nicht erlaubt/i.test(f)) {
    const weg = geraet === 'ios'
      ? 'iPhone: Einstellungen › Apps › Safari › Mikrofon auf „Fragen“ oder „Erlauben“ stellen (bei der installierten App: Einstellungen › der Name der App › Mikrofon), dann die Seite neu laden.'
      : geraet === 'android'
        ? 'Android: auf das Symbol links neben der Adresse tippen › Berechtigungen › Mikrofon erlauben, dann die Seite neu laden.'
        : 'Im Browser auf das Symbol neben der Adresse klicken, das Mikrofon erlauben und die Seite neu laden.';
    return { titel: 'Das Mikrofon ist nicht erlaubt', text: `Ohne die Erlaubnis kann ich nicht zuhören — Tippen geht immer. ${weg}` };
  }
  if (/kann nicht aufnehmen/i.test(f)) return { titel: 'Dieses Gerät kann hier nicht aufnehmen', text: 'Der Browser gibt das Mikrofon nur auf einer sicheren Adresse (https) frei. Tippen geht immer — oder das Diktat der Tastatur.' };
  if (/nichts gehört/i.test(f)) return { titel: 'Ich habe nichts gehört', text: 'Tipp noch einmal auf „Sprechen“ und sprich gleich los — näher am Handy, wenn es laut ist.' };
  if (/nichts verstanden|nicht verstanden/i.test(f)) return { titel: 'Das habe ich nicht verstanden', text: 'Bitte noch einmal, etwas langsamer — oder tipp den Satz ins Feld.' };
  if (/keine verbindung/i.test(f)) return { titel: 'Keine Verbindung', text: 'Der Satz kam nicht beim Server an. Sobald das Netz wieder da ist: noch einmal sprechen oder tippen.' };
  return { titel: 'Sprechen ging gerade nicht', text: f };
}

// ── Vorlage im Feld + gesprochener Satz ────────────────────────────────────────────────────────────────────────────────────────────────

export interface FeldVorlage { anfang: string; ende: string }

/** Steht die Vorlage noch unberührt im Feld (nichts dazwischen getippt)? */
export const vorlageUnberuehrt = (v: FeldVorlage | null, feld: string): boolean => !!v && feld === `${v.anfang}${v.ende}`;

/**
 * Was im Feld der Vorlage schon eingetragen ist — oder null, wenn die Vorlage nicht mehr passt (Rahmen verändert, anderes getippt).
 */
function vorlageInhalt(v: FeldVorlage, feld: string): string | null {
  if (!feld.startsWith(v.anfang) || !feld.endsWith(v.ende) || feld.length < v.anfang.length + v.ende.length) return null;
  return feld.slice(v.anfang.length, feld.length - v.ende.length);
}

/**
 * Ein gesprochener Satz, während eine Vorlage im Feld steht: er kommt an die Stelle zwischen Anfang und Ende (hinter schon Getipptes), und das
 * Ganze geht als EIN Satz los. Passt die Vorlage nicht mehr zum Feld (oder gibt es keine), gilt der Satz allein → null.
 */
export function vorlageMitSatz(v: FeldVorlage | null, feld: string, satz: string): string | null {
  const s = satz.trim();
  if (!v || !s) return null;
  const drin = vorlageInhalt(v, feld);
  if (drin === null) return null;
  const vorher = drin.trim();
  return `${v.anfang}${vorher ? `${vorher} ` : ''}${s}${v.ende}`;
}

// ── Tastatur ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Ab so vielen Pixeln Unterschied zwischen Fenster und sichtbarem Teil gilt die Tastatur als offen (Adressleisten sind kleiner). */
export const TASTATUR_AB_PX = 120;

/**
 * Ist die Bildschirm-Tastatur offen — und wie groß ist der Teil, den man noch sieht? `fensterHoehe` = Höhe des Fensters ohne Tastatur,
 * `sichtHoehe`/`sichtOben` = visualViewport. Offen → das Gespräch bekommt genau diesen Teil (Kopf oben, Feld direkt über der Tastatur).
 */
export function tastaturLage(m: { fensterHoehe: number; sichtHoehe: number; sichtOben: number }): { offen: boolean; hoehe: number; oben: number } {
  const ok = [m.fensterHoehe, m.sichtHoehe, m.sichtOben].every(x => Number.isFinite(x)) && m.sichtHoehe > 0;
  if (!ok || m.fensterHoehe - m.sichtHoehe < TASTATUR_AB_PX) return { offen: false, hoehe: 0, oben: 0 };
  return { offen: true, hoehe: Math.round(m.sichtHoehe), oben: Math.max(0, Math.round(m.sichtOben)) };
}

// ── Freigaben: eine nach der anderen ───────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Am Handy wird eine Karte NUR durch Tippen auf „Ja, freigeben“ bzw. „Nein“ entschieden — nie durch Wischen, auch nicht bei internen Karten
 * (ein Wisch passiert beim Rollen aus Versehen; Geld und Außenwirkung dürfen daran nie hängen). Der Wächter prüft, dass das Blatt keine
 * Wisch-Gesten kennt.
 */
export const FREIGABE_NUR_TIPPEN = true;

export interface BlattStand<K> { karte: K | null; nr: number; von: number; naechste: string | null; vorige: string | null }

/**
 * Welche Karte das Blatt zeigt: die gewählte, solange es sie gibt (auch frisch entschieden — Ergebnis und „Rückgängig“ bleiben stehen), sonst die
 * erste offene. `nr`/`von` zählen die Karten des Durchgangs; `naechste` = die nächste OFFENE danach (reihum), `vorige` = die Karte davor.
 */
export function blattStand<K extends Pick<Karte, 'id' | 'zustand'>>(karten: readonly K[], aktuell: string | null): BlattStand<K> {
  const offen = (k: K) => k.zustand === 'offen' || k.zustand === 'arbeit';
  const i0 = aktuell ? karten.findIndex(k => k.id === aktuell) : -1;
  const i = i0 >= 0 ? i0 : karten.findIndex(offen);
  if (i < 0) return { karte: null, nr: 0, von: karten.length, naechste: null, vorige: null };
  const reihe = [...karten.slice(i + 1), ...karten.slice(0, i)];
  return { karte: karten[i], nr: i + 1, von: karten.length, naechste: reihe.find(offen)?.id ?? null, vorige: i > 0 ? karten[i - 1].id : null };
}

/**
 * Der ganze Text einer Karte zum Ausklappen — was vorher galt, was danach gilt, und bei Entwürfen (Mail, Nachricht) Betreff und Wortlaut.
 * Nur Felder, die der Stapel ohnehin liefert; alles mit `_` (Server-Angaben) bleibt weg. Leer → es gibt nichts auszuklappen.
 */
export function kartenVolltext(v: Pick<StapelZeile, 'vorher' | 'nachher' | 'eingabe'>, schonGezeigt = ''): { wort: string; text: string }[] {
  const raus: { wort: string; text: string }[] = [];
  const nimm = (wort: string, x: unknown) => { if (typeof x === 'string' && x.trim() && x.trim() !== schonGezeigt.trim() && !raus.some(r => r.text === x.trim())) raus.push({ wort, text: x.trim() }); };
  nimm('Vorher', v.vorher);
  nimm('Nachher', v.nachher);
  nimm('Betreff', v.eingabe?.betreff);
  nimm('Text', v.eingabe?.text);
  nimm('Begründung', v.eingabe?.begruendung);
  return raus;
}

// ── Das Besprochene als Blatt ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export const BLATT_MAX = 4;
export interface BlattSeite { href: string; titel: string }

/**
 * Die Seiten im Blatt: `dazu` hängt eine weitere als Reiter an (Manni öffnet in einer Antwort mehrere Ansichten — am Rechner das Raster),
 * sonst ersetzt die neue alles. Schon offen → nur nach vorn. Höchstens vier; die älteste fällt weg.
 */
export function blattDazu(liste: readonly BlattSeite[], neu: BlattSeite, dazu: boolean): { seiten: BlattSeite[]; vorn: number } {
  if (!dazu || !liste.length) return { seiten: [neu], vorn: 0 };
  const da = liste.findIndex(s => s.href === neu.href);
  if (da >= 0) return { seiten: [...liste], vorn: da };
  const seiten = [...liste, neu].slice(-BLATT_MAX);
  return { seiten, vorn: seiten.length - 1 };
}

/**
 * Wischen zwischen den Reitern des Blatts (rein; 22.12., A2 Zusammenhänge): waagerecht ≥ `BLATT_WISCH_PX` und deutlich mehr waagerecht als senkrecht —
 * nach links = nächste Ansicht, nach rechts = vorige; am Rand bleibt es stehen. Gewischt wird nur über der Kopf- und Reiterzeile (nie über der Seite selbst,
 * die rollt). Entschieden wird damit nie etwas — es wechselt nur, welche Ansicht vorn liegt.
 */
export const BLATT_WISCH_PX = 48;
export function blattGewischt(vorn: number, anzahl: number, dx: number, dy: number): number {
  if (anzahl < 2 || Math.abs(dx) < BLATT_WISCH_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return vorn;
  return Math.min(anzahl - 1, Math.max(0, vorn + (dx < 0 ? 1 : -1)));
}

// ── Direkt erledigt → „Rückgängig“ erreichbar ──────────────────────────────────────────────────────────────────────────────────────────

/**
 * Lief in einer Antwort etwas DIREKT (ohne Karte) und gelungen — z. B. eine eigene Aufgabe? Dann zeigt das Handy darunter den Weg zum
 * Zurücknehmen (Protokoll der Freigaben). Reine Lese-Werkzeuge zählen nicht: nur Namen aus der kleinen Liste der Werkzeuge, die frei schreiben.
 */
export const SCHREIBT_DIREKT: ReadonlySet<string> = new Set(['create_task']);
export function direktGetan(ran: readonly { agent: string; ok: boolean; gestapelt?: boolean }[] | undefined): boolean {
  return !!ran?.some(x => x.ok && !x.gestapelt && SCHREIBT_DIREKT.has(x.agent));
}
