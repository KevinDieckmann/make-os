// ─── Erscheinungsbild „Aurora“ (19.12.2026, Entwurf zum Ansehen — gewählt je Instanz über MAKE_OS_CI=aurora, lib/make-one/ci.ts) ────────
// Idee: die Software trägt die Farben der eigenen Markenfamilie statt Petrol. Tiefe Indigo-Nacht als Grund, das Violett der Dachmarke als
// Leitfarbe (Links, aktive Schalter, Hauptknopf), dazu Blau und Signal-Orange als Farben der Bereiche — und ein weiches Polarlicht im
// Hintergrund. Formen weicher (größere Ecken), der Hauptknopf als Verlauf. Gleiche ROLLEN wie FARBE/LEUCHT in design.ts — eine Ansicht
// liest nie einen Wert von hier direkt. Dunkel wie Klar·DARK: alle Weißhauch-Ränder der Bausteine gelten weiter.
// Kontrast: Text auf Grund ≥ 6:1 (inkLeise #8E95B2 auf #080A14), Leitfarbe auf Grund ≥ 7:1.

/** Flächen und Text — gleiche Rollen wie FARBE. */
export const AURORA_FARBE = {
  grund: '#080A14',
  flaeche: '#121528',
  flaecheHoch: '#181C33',
  linie: '#232842',
  linieWeich: '#1B2038',

  ink: '#EEF0FA',
  inkDim: '#AEB4CC',
  inkLeise: '#8E95B2',

  /** Interaktiv: Lavendel — das Violett der Dachmarke in der Nacht-Fassung. */
  aktiv: '#A78BFA',
  aktivSanft: 'rgba(167,139,250,.16)',
  /** Schlaf — eigene Farbe je Kennzahl, klar getrennt von der Leitfarbe. */
  lavendel: '#8FB8FF',

  gut: '#4BE3A0',
  achtung: '#FFCB57',
  kritisch: '#FF6B7A',
} as const;

/** Leuchtfarben der Kennzahlen: Zustand bleibt grün/gelb/rot; die Bereiche tragen die Farben der Markenfamilie. */
export const AURORA_LEUCHT = {
  gut: '#4BE3A0',
  achtung: '#FFCB57',
  kritisch: '#FF6B7A',
  schlaf: '#8FB8FF',
  puls: '#5CC8FF',
  geld: '#5EE0D2',
  business: '#FF8A4C',
  planung: '#7DB7FF',
  beziehung: '#FF7EB6',
  agenten: '#C4B5FD',
} as const;

/** Ecken: eine Stufe weicher als der Standard. */
export const AURORA_ECKE = { eingabe: 14, knopf: 16, flach: 18, karte: 24 } as const;

/** Gehobene Karte: Indigo-Verlauf mit Lichtkante und einem leisen violetten Schein darunter. */
export const AURORA_FLAECHE = {
  gehoben: {
    background: 'linear-gradient(160deg, #1B1E3A 0%, #101327 100%)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,.07), 0 14px 36px rgba(3,4,14,.5), 0 30px 60px -44px rgba(124,58,237,.7)',
  },
  /** Fallback des Glases, solange keine Stimmung gilt. */
  glas: 'rgba(16,18,38,.86)',
  lichtGlas: 'rgba(10,11,26,.8)',
  lichtKarte: 'radial-gradient(90% 60% at 50% 70%, rgba(125,183,255,.09), transparent 70%), linear-gradient(165deg, #171A33 0%, #0B0D1E 100%)',
  fokusGrund: 'linear-gradient(165deg, #1C1F3C 0%, #121428 100%)',
} as const;

/** Das Fokus-Licht (Kante, FadenLinie): Eisblau — hebt sich von der violetten Leitfarbe ab. */
export const AURORA_FOKUS_LICHT = '#7DB7FF';
/** Töne der Lichtfäden außerhalb der Ziel-Reihen (Finanzen bleibt Kupfer). */
export const AURORA_FADEN_TOENE = { finanzen: '#E6A56A', belegt: '#9AA2C4' } as const;

/** Hauptknopf: gefüllter Verlauf von der Farbe ins Eisblau, dunkle Schrift, weicher Schein — die eine Hauptaktion ist sofort zu sehen. */
export const auroraKnopf = (f: string) => ({
  background: `linear-gradient(135deg, ${f} 0%, color-mix(in srgb, ${f} 58%, #7DB7FF) 100%)`,
  border: `1px solid color-mix(in srgb, ${f} 70%, #FFFFFF)`,
  color: '#0B0A1E',
  boxShadow: `0 10px 26px -14px ${f}`,
});

/** Vision Control im Modus Business: Licht, Glas und Himmel in Indigo/Violett (der Modus Privat behält seinen warmen Ton). */
export const AURORA_VISION_BUSINESS = {
  akzent: '#A78BFA',
  licht: ['#A78BFA', '#7DB7FF', '#F472B6', '#FFD08A', '#5EE0D2'] as const,
  glas: 'rgba(12,12,30,.72)',
  buehne: 'rgba(10,11,26,.9)',
  himmel: 'radial-gradient(120% 90% at 50% 38%, rgba(124,58,237,.18) 0%, rgba(8,10,20,0) 55%), linear-gradient(180deg, #06071A 0%, #080A14 100%)',
  strom: '#C4B5FD',
} as const;
/** Lesefläche über der hellen Erde. */
export const AURORA_LESE = { oben: 'rgba(10,10,28,.8)', unten: 'rgba(10,10,28,.64)' } as const;
