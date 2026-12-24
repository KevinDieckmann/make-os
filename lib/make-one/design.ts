// ─── MAKE OS — Design-System ────────────────────────────────────────────────
// Härtung 06.09. nach Kevins UX-Analyse (Vorbilder Whoop & N26).
//
// Vorher: 34 Schriftgrößen, 37 verstreute Farbwerte, 19 Eckenradien,
// 182 Abstandswerte — kein System, sondern 3.360 Einzelentscheidungen.
//
// Ab hier gilt: wer eine Größe, Farbe oder einen Abstand braucht, nimmt sie
// HIER. Neue Werte kommen nur dazu, wenn eine echte Anforderung fehlt — nicht
// weil „13,5 px hier besser aussieht".
//
// Die Farben sind bewusst dieselben wie bisher (THEME) — nur ihre BEDEUTUNG
// ist jetzt festgelegt. Der wichtigste Satz des ganzen Systems:
// FARBE BEDEUTET ZUSTAND, NICHT DEKORATION.

import { ZUHAUSE_FADEN_TOENE, ZUHAUSE_FARBE, ZUHAUSE_FLAECHE, ZUHAUSE_LEUCHT, ZUHAUSE_SCHRIFT_TITEL, istZuhause } from './zuhause';
import { hauch } from './hauch';
import { ciSatz } from './ci-satz';

/** Private Instanz (28.11.): „Zuhause“ — helle, warme Werte aus lib/make-one/zuhause.ts. Sonst alles bit-gleich wie bisher. */
const ZUHAUSE = istZuhause();
/** Erscheinungsbild der Instanz (19.12., Entwurf — je Instanz über MAKE_OS_CI, lib/make-one/ci.ts): der Token-Satz, oder null = Vorgabe
 *  (dann ist alles bit-gleich wie bisher). Die private Instanz bekommt nie einen Satz. */
const SATZ = ciSatz();
/** Heller Grund: Zuhause oder ein helles Erscheinungsbild — dann sind Halbtöne Tinte mit Alpha (`hauch`), Glas ist aus. */
const HELL = ZUHAUSE || !!SATZ?.hell;

/** Sechs Stufen. Mehr braucht kein Bildschirm. */
export const TYP = {
  /** Die eine Heldenzahl je Bildschirm — der Score-Ring, der Kontostand. */
  held: 56,
  /** Kennzahl in einer Kachel. */
  zahl: 26,
  /** Überschrift, Bereichsname. */
  titel: 20,
  /** Fließtext. */
  body: 15,
  /** Bedienelemente, Listenzeilen. */
  bedien: 13,
  /** Beschriftung — GROSSBUCHSTABEN mit Sperrung. Nie kleiner. */
  mikro: 11,
} as const;

/** Vier Rollen im Text — mehr Abstufungen verwässern nur. */
export const SCHRIFT = {
  // Die Variablen setzt app/layout.tsx über next/font — dadurch werden die
  // Schriften mitgeliefert statt nachgeladen (kein Schriftsprung beim Öffnen).
  display: ZUHAUSE ? ZUHAUSE_SCHRIFT_TITEL : SATZ?.titelSchrift ? SATZ.titelSchrift : 'var(--schrift-display),-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif',
  text: 'var(--schrift-text),-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif',
  mono: 'ui-monospace,"SF Mono","JetBrains Mono",Menlo,monospace',
} as const;

/**
 * Zehn Farben. Getrennt nach Rolle:
 *   Flächen · Text · Interaktion · Zustand
 * Farben der Orte/Gesellschaften sind KEINE Systemfarben — sie leben in
 * lib/make-one/orte.ts und dürfen nur als kleiner Erkennungspunkt auftreten,
 * nie als Fläche.
 */
const FARBE_KLAR = {
  grund: '#0B0E10',
  flaeche: '#161B1F',
  flaecheHoch: '#1B2126',
  linie: '#1F262A',
  linieWeich: '#1A2023',

  ink: '#E8ECEA',
  inkDim: '#A2ADB0',
  inkLeise: '#86918F', // 03.10.: von #6E7A7D angehoben — ≥ 5:1 auf Grund und Fläche (WCAG AA), auch bei Hallenlicht lesbar

  /** Interaktiv: Links, aktive Schalter, Fokus. */
  aktiv: '#58D9CD',
  aktivSanft: 'rgba(88,217,205,.14)',
  /** Schlaf — eine Farbe je Kennzahl (23.09., nach Whoop). */
  lavendel: '#A79BFF',

  /** Zustand — und NUR Zustand. Seit 24.09. leuchtend (= LEUCHT), damit alte und neue Seiten dasselbe sagen. */
  gut: '#3DE28B',
  achtung: '#FFC93C',
  kritisch: '#FF5C5C',
} as const;
export const FARBE: { readonly [K in keyof typeof FARBE_KLAR]: string } = ZUHAUSE ? ZUHAUSE_FARBE : SATZ ? SATZ.farbe : FARBE_KLAR;

/** Sieben Abstände auf dem 4-px-Raster. */
export const ABSTAND = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** Zwei Radien: Bauteil und Behälter. Dazu der Pillenradius für Chips. */
export const RADIUS = { bauteil: 8, behaelter: 14, pille: 999 } as const;

/** Kleinstes Klickziel. Darunter trifft man auf einem Laptop nicht sicher. */
export const ZIEL_MIN = 32;

/**
 * Zustandsfarbe zu einem Wert von 0–100.
 * Eine Wahrheit für Score, Säulen, Kennzahlen — vorher stand diese Schwelle
 * an fünf Stellen leicht unterschiedlich im Code.
 */
export function zustandFarbe(wert: number | null | undefined): string {
  if (wert == null) return FARBE.inkLeise;
  if (wert >= 60) return FARBE.gut;
  if (wert >= 35) return FARBE.achtung;
  return FARBE.kritisch;
}

/** Beschriftung: GROSSBUCHSTABEN, gesperrt, leise. Der einzige Ort für 11 px. */
export const MIKRO = {
  fontFamily: SCHRIFT.text,
  fontSize: TYP.mikro,
  fontWeight: 600,
  letterSpacing: '.1em',
  textTransform: 'uppercase' as const,
  color: FARBE.inkLeise,
};

/** Zahl mit gleicher Ziffernbreite — überall, wo Zahlen untereinanderstehen. */
export const ZIFFERN = {
  fontFamily: SCHRIFT.display,
  fontVariantNumeric: 'tabular-nums' as const,
  letterSpacing: '-.02em',
};

/**
 * Leuchtfarben (24.09., nach Kevins Ansage „das sieht tot aus"): Whoop lebt
 * von kräftigen, leuchtenden Kennzahlfarben auf dunklem Grund. FARBE bleibt
 * für Flächen und Text; die Kennzahlen der schlanken Seiten nehmen DIESE.
 * Weiter gilt: Farbe bedeutet Zustand — grün/gelb/rot — plus eine feste Farbe
 * je Kennzahl (Schlaf, Puls, Geld, Business, Planung, Beziehung).
 */
const LEUCHT_KLAR = {
  gut: '#3DE28B',
  achtung: '#FFC93C',
  kritisch: '#FF5C5C',
  schlaf: '#8F86FF',
  puls: '#4FC3F7',
  geld: '#58D9CD',
  business: '#FF9F43',
  planung: '#4FC3F7',
  beziehung: '#FF7EB6',
  agenten: '#C77DFF',
} as const;
export const LEUCHT: { readonly [K in keyof typeof LEUCHT_KLAR]: string } = ZUHAUSE ? ZUHAUSE_LEUCHT : SATZ ? SATZ.leucht : LEUCHT_KLAR;

/**
 * Tiefe Akzente (25.09., Kevin: „nicht diese Neonfarben, sondern diese schönen
 * tiefen Akzente — genau so muss das überall durchgezogen werden“). Vorbild
 * ist das Kürzel in der Kontakt-Akte: Die Farbe trägt die Aussage, aber nie
 * grell. EIN Rezept für alles, was groß ist (Ringe, Balken, Kürzel, Karten):
 *   fläche  — Akzent 9 % auf dem Grund (die getönte Scheibe)
 *   rand    — Akzent ~55 %, halbtransparent statt Vollfarbe (Ring, Balken, Kontur)
 *   schein  — weich und nach innen gezogen, kein Leuchtkranz
 *   schrift — der Akzent selbst (wie die Initialen)
 * Kleine Punkte und Chips bleiben farbig, aber ohne Leuchtkranz.
 * Farben als 6-stelliges Hex übergeben (#RRGGBB) — Alpha wird angehängt.
 */
export const TIEF = {
  flaeche: (f: string) => `${f}18`,
  rand: (f: string) => `${f}8C`,
  /** Balken/Ring-Füllung, etwas kräftiger als der Rand. */
  fuellung: (f: string) => `${f}A6`,
  schein: (f: string, px = 24) => `0 0 ${px}px -${Math.round(px / 4)}px ${f}`,
  /** Für SVG-Filter (drop-shadow kennt keinen negativen Rand): leise statt grell. */
  svgSchein: (f: string, px = 10) => `drop-shadow(0 0 ${px}px ${f}4D)`,
  /** Der tiefere Ton einer Akzentfarbe — für Verläufe (Ring, Balken): Farbe mit Tiefe statt flach oder grell. */
  tiefer: (f: string, anteil = 55) => `color-mix(in srgb, ${f} ${anteil}%, ${FARBE.grund})`,
  /** Balken-Füllung: vom tiefen Ton in die volle Farbe. */
  verlauf: (f: string) => `linear-gradient(90deg, color-mix(in srgb, ${f} 55%, ${FARBE.grund}), ${f})`,
  /** Hauptknopf: getönt, farbige Kontur und Schrift — statt Vollfarbe mit Leuchtschatten. */
  knopf: (f: string): { background: string; border: string; color: string; boxShadow?: string } => (SATZ ? SATZ.knopf(f) : { background: `${f}24`, border: `1px solid ${f}80`, color: f }),
} as const;

/** Zustandsfarbe in Leuchtstärke — dieselben Schwellen wie zustandFarbe. */
export function leuchtFarbe(wert: number | null | undefined): string {
  if (wert == null) return FARBE.inkLeise;
  if (wert >= 60) return LEUCHT.gut;
  if (wert >= 35) return LEUCHT.achtung;
  return LEUCHT.kritisch;
}


// ─── Der Standard (03.10., DESIGN_STANDARD.md) ──────────────────────────────
// Kevin: „Bei Netzwerken ist das Ganze edler gebaut — den Standard will ich überall.“ Was Netzwerken edel macht, steht hier als
// Token; gebaut wird es in components/os/ui. Neue Werte nur hier, nie als Literal in einer Seite.

/** Tippziele: Hauptaktion 48, alles andere am Handy mindestens 44, am Rechner 40 (dichte Listen bleiben lesbar). */
export const ZIEL = { haupt: 48, handy: 44, rechner: 40 } as const;
/** Werkzeug-Stil des Erscheinungsbilds (Graphit): freie Symbole, ruhige Flächen statt Ringen und Schein — siehe ci-satz.ts. */
export const WERKZEUG_STIL = !ZUHAUSE && !!SATZ?.werkzeug;
/** Die aktive Zeile im Werkzeug-Stil: eine leise Fläche, Schrift in voller Tinte. */
export const WERKZEUG_AKTIV = { background: 'rgba(255,255,255,.07)', color: FARBE.ink } as const;
/** Eine aktive Wahl (Chip, Segment, Reiter) im Werkzeug-Stil: hellere Fläche mit feiner Kante — kein Ring, kein Schein. */
export const WERKZEUG_WAHL = { border: '1px solid rgba(255,255,255,.14)', background: 'rgba(255,255,255,.09)', color: FARBE.ink } as const;
/** Gewählte Pille/Wahl in eigenen Bausteinen: im Werkzeug-Stil die ruhige helle Fläche, sonst die Farbe als Rand und Hauch (`alpha` = Hex-Alpha der Fläche). */
export const gewaehltStil = (farbe: string, alpha = '22'): { border: string; background: string; color: string } =>
  WERKZEUG_STIL ? { ...WERKZEUG_WAHL } : { border: `1px solid ${farbe}`, background: `${farbe}${alpha}`, color: farbe };

/** Ecken: Eingabe, Knopf, flache Fläche, gehobene Karte. Pillen bleiben RADIUS.pille. */
export const ECKE: { readonly eingabe: number; readonly knopf: number; readonly flach: number; readonly karte: number } = SATZ ? SATZ.ecke : { eingabe: 12, knopf: 14, flach: 16, karte: 20 };

/** Ränder: Haarlinie (Trenner), Rand einer flachen Fläche, kräftiger Rand (Eingabe, Chip), gestrichelt (Leerzustand). */
export const RAND = HELL
  ? { haar: hauch(0.08), flaeche: hauch(0.1), stark: hauch(0.18), leer: `1px dashed ${hauch(0.22)}` }
  : {
    haar: 'rgba(255,255,255,.07)',
    flaeche: 'rgba(255,255,255,.08)',
    stark: 'rgba(255,255,255,.14)',
    leer: '1px dashed rgba(255,255,255,.14)',
  } as const;

/**
 * Flächen-Hierarchie in drei Stufen: Grund → Fläche (flach, ein Weißhauch) → gehobene Karte (Verlauf, Lichtkante, Tiefenschatten).
 * `getoent(farbe)` = die Bereichsfarbe als Hauch in der Fläche (wie „Heute bei“ in Netzwerken): Verlauf, farbiger Rand, weicher Schein.
 */
export const FLAECHE_STIL = {
  eingabe: { background: ZUHAUSE ? '#FFFFFF' : SATZ ? SATZ.flaeche.eingabe : 'rgba(255,255,255,.05)', border: `1px solid ${RAND.stark}` },
  flach: { background: ZUHAUSE ? 'rgba(255,255,255,.7)' : SATZ ? SATZ.flaeche.flach : 'rgba(255,255,255,.04)', border: `1px solid ${RAND.flaeche}` },
  leise: { background: HELL ? hauch(0.03) : 'rgba(255,255,255,.025)', border: `1px solid ${RAND.haar}` },
  gehoben: ZUHAUSE
    ? { background: ZUHAUSE_FLAECHE.gehoben, boxShadow: ZUHAUSE_FLAECHE.gehobenSchatten }
    : SATZ ? SATZ.flaeche.gehoben
    : { background: 'linear-gradient(165deg, #1A2024 0%, #12171A 100%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.06), 0 12px 32px rgba(0,0,0,.35)' },
  getoent: (f: string) => (!ZUHAUSE && SATZ?.werkzeug ? {
    // Werkzeug-Stil (Graphit, 24.12.): Farbe ist selten — nur ein leiser Hauch oben links und eine feine Kante, kein farbiger Schein.
    background: `linear-gradient(150deg, ${f}14 0%, rgba(255,255,255,.025) 42%, rgba(255,255,255,.02) 100%)`,
    border: `1px solid ${f}2E`,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,.05)',
  } : {
    background: `linear-gradient(150deg, ${f}26 0%, ${f}0D 46%, rgba(255,255,255,.02) 100%)`,
    border: `1px solid ${TIEF.rand(f)}`,
    boxShadow: `inset 0 1px 0 rgba(255,255,255,.07), 0 16px 36px -22px ${f}`,
  }),
} as const;

/** Bedeutung eines Hinweises: gut · achtung · kritisch · info (Bereichsakzent) · neutral. Farbe bedeutet Zustand. */
export type Bedeutung = 'gut' | 'achtung' | 'kritisch' | 'info' | 'neutral';
export const BEDEUTUNG_FARBE: Record<Bedeutung, string> = { gut: LEUCHT.gut, achtung: LEUCHT.achtung, kritisch: LEUCHT.kritisch, info: FARBE.aktiv, neutral: FARBE.inkDim };

// ─── Lichtfäden (03.10., DESIGN_STANDARD.md › Lichtfäden) ───────────────────
/**
 * Farben der Ziel-Bündel im Lichtfäden-Zeitstrahl, je Space in fester Reihenfolge (nach Rang): die erste ist zugleich die
 * Farbe des Space (Business orange, Privat grün), danach weitere Leuchtfarben. „Ohne Ziel“ = Zeit-Cyan. Nie eine Zustands-
 * farbe (achtung/kritisch): Gelb gehört den Engstellen (Review 03.10. — vorher trug das erste Business-Ziel die Warnfarbe).
 */
export const FADEN_FARBEN = {
  business: [LEUCHT.business, LEUCHT.agenten, LEUCHT.beziehung],
  privat: [LEUCHT.gut, LEUCHT.geld, LEUCHT.schlaf],
  ohne: LEUCHT.puls,
} as const;
/** Feste Töne der Lichtfäden außerhalb der Ziel-Reihen: Thema Finanzen (Kupfer) und anonyme „Belegt“-Stränge (neutrales Grau). */
export const FADEN_TOENE: { readonly finanzen: string; readonly belegt: string } = ZUHAUSE ? ZUHAUSE_FADEN_TOENE : SATZ ? SATZ.fadenToene : {
  finanzen: '#DE9E63',
  belegt: '#9AA7B2',
};
/** Glas der schwebenden Markierungen über dem Band (dunkel, leicht durchscheinend). */
export const LICHT_GLAS = {
  flaeche: ZUHAUSE ? ZUHAUSE_FLAECHE.glas : SATZ ? SATZ.flaeche.lichtGlas : 'rgba(11,14,16,.78)',
  rand: (f: string) => `${f}59`,
  schein: (f: string) => (HELL ? `0 0 6px ${f}40` : `0 0 10px ${f}80`),
  achse: HELL ? hauch(0.1) : 'rgba(255,255,255,.08)',
  /** Karte des Lichtfäden-Zeitstrahls: tiefer als `gehoben`, mit einem leisen Lichtschein unter dem Band. */
  karte: ZUHAUSE ? ZUHAUSE_FLAECHE.lichtKarte : SATZ ? SATZ.flaeche.lichtKarte : 'radial-gradient(90% 60% at 50% 70%, rgba(79,195,247,.07), transparent 70%), linear-gradient(165deg, #151A1E 0%, #0B0F12 100%)',
} as const;

// ─── Fokus-Signatur (04.10., DESIGN_STANDARD.md › Fokus-Signatur) ──────────────
// Kevin (04.10.): „Diese Akzente will ich überall drauf haben, wo Fokus ist. Dezent, aber immer wichtig. Und der Strahl läuft
// im Grunde genommen immer von links nach rechts.“ Ein Akzent = das Licht der Lichtfäden im Kleinen: gläserne Fokus-Karte
// mit einem Lichtfaden an der Kante, Mini-Strahl (`FadenLinie`) über einer echten Zeitreihe, Segmentbalken für Anteile.
/** Das Fokus-Licht (cyan wie der Strahl im Vorbild) — Standard für Kante, FadenLinie und Netz-Motiv. Bereichsfarben bleiben erlaubt. */
export const FOKUS_LICHT = ZUHAUSE ? '#C4704F' : SATZ ? SATZ.fokusLicht : '#5AD7F2';
/** Flächen der Fokus-Signatur: gläserner, minimal hellerer Grund als `gehoben`, feine Kante in Lichtfarbe, weicher Schein darunter. */
export const FOKUS_STIL = {
  karte: (f: string = FOKUS_LICHT) => ({
    background: `linear-gradient(165deg, rgba(255,255,255,.055) 0%, rgba(255,255,255,.018) 52%, ${f}0B 100%), ${ZUHAUSE ? ZUHAUSE_FLAECHE.fokusGrund : SATZ ? SATZ.flaeche.fokusGrund : 'linear-gradient(165deg, #1A2125 0%, #11161A 100%)'}`,
    // Werkzeug-Stil (Graphit, 25.12.): kein farbiger Schein unter der Karte — der Lichtfaden an der Kante bleibt das Zeichen (Flow).
    border: `1px solid ${f}${!ZUHAUSE && SATZ?.werkzeug ? '24' : '38'}`,
    boxShadow: !ZUHAUSE && SATZ?.werkzeug ? 'inset 0 1px 0 rgba(255,255,255,.07), 0 12px 32px rgba(0,0,0,.35)' : `inset 0 1px 0 rgba(255,255,255,.08), 0 18px 40px -28px ${f}, 0 12px 32px rgba(0,0,0,.35)`,
  }),
  /** Die laufende Kante: Grundlinie (sehr leise) und das wandernde Licht. */
  kanteGrund: (f: string = FOKUS_LICHT) => `linear-gradient(90deg, transparent, ${f}2E 18%, ${f}2E 82%, transparent)`,
  kanteLicht: (f: string = FOKUS_LICHT) => `linear-gradient(90deg, transparent, ${f}B3 55%, #FFFFFF 78%, transparent)`,
  /** Unbelegte Segmente eines Segmentbalkens. */
  segmentLeer: HELL ? hauch(0.1) : 'rgba(255,255,255,.09)',
} as const;

// ─── Kugeln (05.10., Manni-Kugel + Brain-Kugel, DESIGN_STANDARD.md › Kugeln) ─────
// Vorlage „Solaris“ (UMBAU_ABEND_0410.md 1 + 3) — übernommen wird die Wirkung, nicht der Code: eine Punktwolken-Kugel in
// UNSERER CI (Granat und Smaragd auf dem dunklen Grund). 80/20: die Kugel ist der eine Akzent, alles andere bleibt ruhig.
/** Das Kugel-Paar (= die Logo-Farben der Website, website/css/seite.css): Verlauf kühl → warm über die Kugel. */
/** Schrift über dem Sternenhimmel (Brain als Sonnensystem, 22.12.): dunkler Hof, damit Namen auf hellen Sternen lesbar bleiben. */
export const HIMMEL_SCHRIFT = { schatten: '0 0 6px rgba(0,0,0,.9)', schattenStark: '0 0 4px rgba(0,0,0,.95), 0 0 12px rgba(0,0,0,.8)' } as const;

export const KUGEL = {
  smaragd: '#2FA878',
  granat: '#C9465C',
  /** Wohin ein Punkt beim Zeiger-Ausbruch glüht — unser Weiß, kein reines Weiß. */
  glut: FARBE.ink,
  /** Die leise Hülle der Brain-Kugel (nur Form, keine Daten). */
  huelle: FARBE.inkLeise,
} as const;

/** Mischt zwei Token-Farben (#RRGGBB) — für abgestufte Töne aus dem Kugel-Paar statt neuer Farben. */
export function mischHex(a: string, b: string, t: number): string {
  const k = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const x = (i: number) => Math.round(k(a, i) + (k(b, i) - k(a, i)) * Math.min(1, Math.max(0, t))).toString(16).padStart(2, '0');
  return `#${x(0)}${x(1)}${x(2)}`.toUpperCase();
}

/**
 * Bereichsfarben der Brain-Kugel — NUR aus dem Kugel-Paar und unserem Weiß abgeleitet (keine fremden Farben, Wächter
 * tests/kugeln.test.ts): Markttraktion Granat · Planung Smaragd · Kalender Smaragd hell · Unternehmen Granat hell · Wissen Silber.
 */
export const KUGEL_BEREICH_FARBE = {
  markttraktion: KUGEL.granat,
  planung: KUGEL.smaragd,
  kalender: mischHex(KUGEL.smaragd, FARBE.ink, 0.5),
  unternehmen: mischHex(KUGEL.granat, FARBE.ink, 0.5),
  wissen: FARBE.inkDim,
} as const;

/**
 * Sternfarben nach Temperatur (Spektralklassen O … M, Schwarzkörper-Näherung nach M. Charity „What color are the stars?“) — Naturfarben des
 * Himmels im Brain-System (components/os/kugel/system-layout.ts), keine Farben der Oberfläche. `anteil` = wie oft die Klasse unter den
 * sichtbaren Sternen vorkommt (grob, Summe 1).
 */
export const STERN_FARBEN = [
  { klasse: 'O', farbe: '#9BB0FF', anteil: 0.02 },
  { klasse: 'B', farbe: '#AABFFF', anteil: 0.10 },
  { klasse: 'A', farbe: '#CAD7FF', anteil: 0.22 },
  { klasse: 'F', farbe: '#F8F7FF', anteil: 0.18 },
  { klasse: 'G', farbe: '#FFF4EA', anteil: 0.15 },
  { klasse: 'K', farbe: '#FFD2A1', anteil: 0.25 },
  { klasse: 'M', farbe: '#FFCC6F', anteil: 0.08 },
] as const;

// ─── Welt (18.12., Vision Control F3a — components/os/welt) ─────────────────────────────────────────────────────
/**
 * Was ÜBER der Erde liegt (Orte, Bögen, Grundnetz) — abgeleitet aus den vorhandenen Farben, keine neuen: `ruhig` ist unser Akzent,
 * zum Licht aufgehellt (auf dem dunklen Meer und über hellen Wolken lesbar); `achtung` der Warnton, ebenso aufgehellt; das Netz
 * bleibt leise; der Kern eines Punkts ist unser Weiß. Das Bild der Erde selbst trägt Naturfarben (im Shader), keine Token.
 * `rueckfall*`: die ruhige Scheibe ohne WebGL.
 */
/** Die Erde steht immer im Dunkeln (Weltraum) — aufgehellt wird deshalb mit dem Weiß der dunklen Oberfläche, auch im hellen Zuhause-Stil. */
const WELT_LICHT = FARBE_KLAR.ink;
export const WELT = {
  ruhig: mischHex(FARBE.aktiv, WELT_LICHT, 0.35),
  achtung: mischHex(LEUCHT.kritisch, WELT_LICHT, 0.3),
  netz: mischHex(FARBE.aktiv, WELT_LICHT, 0.55),
  kern: WELT_LICHT,
  rueckfallMitte: mischHex(FARBE_KLAR.flaecheHoch, FARBE.aktiv, 0.22),
  rueckfallRand: FARBE_KLAR.grund,
  rueckfallSchein: `${FARBE.aktiv}33`,
} as const;

// ─── Vision Control · Stadt-Blick (19.12. — components/os/manni/StadtBlick.tsx) ────────────────────────────────────────────────────────
/** Die Luftbilder liegen auf fast schwarzem Grund; Orte leuchten warm (wie Lichter einer Stadt bei Nacht), der gewählte im Akzent des Modus. */
export const STADT_BLICK = {
  grund: '#03060A',
  pin: '#FFD27A',
  pinKern: '#FFF4DC',
  glas: 'rgba(5,9,13,.80)',
  glasLeicht: 'rgba(5,9,13,.55)',
  rand: 'rgba(255,255,255,.14)',
  schatten: 'rgba(0,0,0,.55)',
  schleierOben: 'linear-gradient(180deg, rgba(3,6,10,.86) 0%, rgba(3,6,10,0) 100%)',
  schleierUnten: 'linear-gradient(0deg, rgba(3,6,10,.92) 0%, rgba(3,6,10,0) 100%)',
  vignette: 'radial-gradient(120% 100% at 50% 50%, rgba(3,6,10,0) 55%, rgba(3,6,10,.55) 100%)',
} as const;

// ─── Vision Control · die Hülle (18.12., Paket F3b — components/os/manni/VisionHuelle.tsx, LichtManni.tsx) ───────────────────────────
/**
 * Die Stimmung je Modus: Business = unser Petrol (kühl, klar), Privat = warm und ruhig (Bernstein, Rosé, Gold). `licht` sind die fünf Farben
 * des Licht-Manni (Shader): Grund · Mitte · Gegenton · Glanz · Tiefe — das Violett ist bewusst tiefer als Lavendel (wirkt vor der Erde nicht milchig).
 * `glas` = Flächen über der Erde (Gespräch, rechte Spalte, Bühne), `himmel` = der Verlauf über dem Weltraum, `strom` = Lichtstrom zur Bühne.
 */
export const VISION = {
  business: SATZ ? SATZ.visionBusiness : {
    akzent: '#21B5AA',
    licht: ['#21B5AA', '#4FE0C8', '#6A4DFF', '#F2C879', '#2F6FF0'] as const,
    glas: 'rgba(8,13,16,.72)',
    buehne: 'rgba(10,14,17,.9)',
    himmel: 'radial-gradient(120% 90% at 50% 38%, rgba(33,181,170,.10) 0%, rgba(6,10,14,0) 55%), linear-gradient(180deg, #05080C 0%, #070B10 100%)',
    strom: '#4FE0C8',
  },
  privat: SATZ?.visionPrivat ? SATZ.visionPrivat : {
    akzent: '#E8835F',
    licht: ['#E8835F', '#F6C08A', '#D9668F', '#FFE2A8', '#7FC8B8'] as const,
    glas: 'rgba(16,11,10,.72)',
    buehne: 'rgba(17,13,12,.9)',
    himmel: 'radial-gradient(120% 90% at 50% 38%, rgba(232,131,95,.12) 0%, rgba(12,8,8,0) 55%), linear-gradient(180deg, #0B0807 0%, #0D0A09 100%)',
    strom: '#F6C08A',
  },
  /** Rand der Glasflächen und der Ton „wartet auf dein Ja“ bzw. „ging nicht“ der Schritt-Leiste (Zustandsfarben, nicht neu). */
  rand: HELL ? hauch(0.1) : 'rgba(255,255,255,.08)',
  /** Grund eines Schalters auf Glas und die noch nicht gegangene Linie der Schritt-Leiste. */
  hauch: HELL ? hauch(0.04) : 'rgba(255,255,255,.04)',
  linie: HELL ? hauch(0.14) : 'rgba(255,255,255,.12)',
  /** Lesefläche über der hellen Erde (Morgen-Briefing): oben dichter, unten etwas offener — und ihr Schatten (19.12., aus den Literalen der Bausteine). */
  lese: SATZ ? SATZ.lese : { oben: 'rgba(8,12,15,.78)', unten: 'rgba(8,12,15,.62)' },
  schatten: HELL ? hauch(0.14) : 'rgba(0,0,0,.35)',
  /** Schatten schwebender Listen über dem Gespräch (Befehls-Auswahl im Dock). */
  schattenTief: HELL ? hauch(0.22) : 'rgba(0,0,0,.7)',
  ja: LEUCHT.achtung,
  fehler: LEUCHT.kritisch,
} as const;

/** Der Ton des gewählten Modus für Knöpfe und Links in Vision Control (19.12.): die Hülle setzt `--vision-akzent` am <html>, außerhalb gilt Petrol.
 *  Nur für Handlungen (Senden, Ja, Links) — Zustandsfarben (erledigt, Achtung) bleiben die festen Töne. Nie mit angehängtem Alpha benutzen. */
export const AKZENT_MODUS = `var(--vision-akzent, ${FARBE.aktiv})`;

/** Die Ebene der Erde im Modus Privat von Vision Control (19.12.): dieselbe Rechnung wie WELT, nur aus dem warmen Ton des Modus. */
export const WELT_PRIVAT = {
  ruhig: mischHex(VISION.privat.akzent, WELT_LICHT, 0.35),
  achtung: WELT.achtung,
  netz: mischHex(VISION.privat.akzent, WELT_LICHT, 0.55),
  kern: WELT_LICHT,
} as const;

// ─── Vision-Stil für die ganze Software (18.12., Paket D1 — DESIGN_STANDARD.md › Vision-Stil) ─────────────────────────────────────
// Kevin 18.12.: „Denk dran, dass wir die Software mit angleichen.“ Die Formensprache von Vision Control (Glas, Ruhe, eine große Zahl, die Stimmung
// des Modus) gilt über die gemeinsamen Bausteine (components/os/ui: Karte, Kennzahl, Zahl, Knopf, Hinweis, Seite-Kopf, Leerzustand, EineZahl) —
// nie Seite für Seite. Die Stimmung kommt als CSS-Variable (`--ui-akzent`, `--ui-glas`), gesetzt von `Stimmung` (components/os/ui/stimmung.tsx) aus
// VISION, sobald Vision Control an ist oder eine Seite in der Bühne steht. Ohne Stimmung gelten die Vorgaben unten (unser Akzent, dunkles Glas) —
// eine Seite sieht dann aus wie vorher, nur ruhiger. Zuhause (private Instanz, hell) bleibt bit-gleich bei FLAECHE_STIL.

/** Die Variablen der Stimmung (gesetzt am <html> von `Stimmung`, gelesen über `var(…)` in den Bausteinen). */
export const STIMMUNG_VARIABLEN = { akzent: '--ui-akzent', glas: '--ui-glas', schein: '--ui-schein' } as const;
/** Die Werte der Stimmung je Modus — NUR aus VISION (keine neuen Farben). */
export function stimmungWerte(modus: 'business' | 'privat'): Record<string, string> {
  const v = VISION[modus];
  return { [STIMMUNG_VARIABLEN.akzent]: v.akzent, [STIMMUNG_VARIABLEN.glas]: v.glas, [STIMMUNG_VARIABLEN.schein]: v.licht[1] };
}
/** Der Akzent der Bausteine: die Stimmung des Modus, sonst unser Akzent wie bisher (Zuhause: Terrakotta). */
export const AKZENT = `var(${STIMMUNG_VARIABLEN.akzent}, ${FARBE.aktiv})`;
/** Eine Farbe (auch `var(…)`) als Anteil über durchsichtig — das TIEF-Rezept für Variablen (Hex-Alpha anhängen geht dort nicht). */
export function toenung(f: string, anteil: number): string {
  return `color-mix(in srgb, ${f} ${Math.max(0, Math.min(100, Math.round(anteil)))}%, transparent)`;
}

/**
 * Glasflächen: halbtransparent, feiner Rand, Lichtkante oben, ein sanfter Schein in der Stimmung darunter. `karte` ersetzt in `Karte` die
 * gehobene Stufe, `flach` die flache (Kennzahl, Karte in der Karte), `hinweis` ist der Grund unter der Tönung eines Hinweises.
 * Die Unschärfe hinter dem Glas (backdrop-filter) setzt globals.css nur, wenn eine Stimmung gilt (über der Erde) — auf dem ruhigen Grund kostet
 * sie nur Rechenzeit.
 */
export const GLAS = ZUHAUSE || (SATZ && !SATZ.glasAn)
  ? { an: false, karte: FLAECHE_STIL.gehoben, flach: FLAECHE_STIL.flach, hinweis: { background: hauch(0.03) }, leer: {} }
  : {
    /** Gilt der Vision-Stil? (Zuhause nicht — dort bleiben die Bausteine bit-gleich.) */
    an: true,
    karte: {
      background: `linear-gradient(165deg, rgba(255,255,255,.06) 0%, rgba(255,255,255,.022) 48%, rgba(255,255,255,.012) 100%), var(${STIMMUNG_VARIABLEN.glas}, ${SATZ ? SATZ.flaeche.glas : 'rgba(15,20,23,.86)'})`,
      border: `1px solid ${VISION.rand}`,
      boxShadow: `inset 0 1px 0 rgba(255,255,255,.07), 0 18px 44px -22px rgba(0,0,0,.65), 0 30px 64px -48px ${toenung(AKZENT, 70)}`,
    },
    flach: {
      background: 'linear-gradient(165deg, rgba(255,255,255,.05) 0%, rgba(255,255,255,.025) 100%)',
      border: `1px solid ${VISION.rand}`,
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,.05)',
    },
    hinweis: { background: 'rgba(255,255,255,.03)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.05)' },
    leer: { background: 'linear-gradient(165deg, rgba(255,255,255,.035) 0%, rgba(255,255,255,.015) 100%)' },
  } as const;

/**
 * Schrift-Stufen des Vision-Stils (ergänzt TYP, ersetzt es nicht): die große Zahl „Halo“ (dünn, groß, gleiche Ziffernbreite) als Antwort zuerst,
 * die Zahl einer Kachel, die Beschriftung in Großbuchstaben. Leichte Schnitte nur ab 40 px — darunter bleibt die Zahl kräftig (Lesbarkeit).
 */
export const STUFE = {
  halo: { fontSize: 'clamp(48px, 6vw, 96px)', fontWeight: 300, letterSpacing: '-.035em', lineHeight: 1 },
  gross: { fontSize: 'clamp(40px, 5.2vw, 56px)', fontWeight: 400, letterSpacing: '-.03em', lineHeight: 1.02 },
  zahl: { fontSize: 'clamp(22px, 2.8vw, 28px)', fontWeight: 600, letterSpacing: '-.025em', lineHeight: 1.05 },
  wort: { fontSize: 12, fontWeight: 600, letterSpacing: '.14em', textTransform: 'uppercase' as const },
} as const;

/** Bewegung: ruhig. Ein Wechsel der Stimmung gleitet (Farbe, Glas), alles andere ist kurz; „weniger Bewegung“ schaltet beides ab (globals.css). */
export const BEWEGUNG = { kurve: 'cubic-bezier(.22,1,.36,1)', kurz: '.2s', ruhig: '.45s', stimmung: '.9s' } as const;
