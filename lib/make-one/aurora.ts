// ─── Erscheinungsbild „Aurora“ (19.12.2026, Entwurf zum Ansehen — gewählt je Instanz über MAKE_OS_CI=aurora, lib/make-one/ci.ts) ────────
// Idee: die Software trägt die Farben der eigenen Markenfamilie statt Petrol. Tiefe Indigo-Nacht als Grund, das Violett der Dachmarke als
// Leitfarbe (Links, aktive Schalter, Hauptknopf), dazu Blau und Signal-Orange als Farben der Bereiche — und ein weiches Polarlicht im
// Hintergrund. Formen weicher (größere Ecken), der Hauptknopf als Verlauf. Dunkel: alle Weißhauch-Ränder der Bausteine gelten weiter.
// Kontrast: Text auf Grund ≥ 6:1 (inkLeise auf Grund), Leitfarbe auf Grund ≥ 7:1.
import type { CiSatz } from './ci-satz';

export const AURORA: CiSatz = {
  hell: false,
  hauchRgb: '255,255,255',
  farbe: {
    grund: '#080A14', flaeche: '#121528', flaecheHoch: '#181C33', linie: '#232842', linieWeich: '#1B2038',
    ink: '#EEF0FA', inkDim: '#AEB4CC', inkLeise: '#8E95B2',
    /** Interaktiv: Lavendel — das Violett der Dachmarke in der Nacht-Fassung. */
    aktiv: '#A78BFA', aktivSanft: 'rgba(167,139,250,.16)',
    lavendel: '#8FB8FF',
    gut: '#4BE3A0', achtung: '#FFCB57', kritisch: '#FF6B7A',
  },
  leucht: { gut: '#4BE3A0', achtung: '#FFCB57', kritisch: '#FF6B7A', schlaf: '#8FB8FF', puls: '#5CC8FF', geld: '#5EE0D2', business: '#FF8A4C', planung: '#7DB7FF', beziehung: '#FF7EB6', agenten: '#C4B5FD' },
  ecke: { eingabe: 14, knopf: 16, flach: 18, karte: 24 },
  flaeche: {
    gehoben: { background: 'linear-gradient(160deg, #1B1E3A 0%, #101327 100%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.07), 0 14px 36px rgba(3,4,14,.5), 0 30px 60px -44px rgba(124,58,237,.7)' },
    eingabe: 'rgba(255,255,255,.05)', flach: 'rgba(255,255,255,.04)',
    glas: 'rgba(16,18,38,.86)', lichtGlas: 'rgba(10,11,26,.8)',
    lichtKarte: 'radial-gradient(90% 60% at 50% 70%, rgba(125,183,255,.09), transparent 70%), linear-gradient(165deg, #171A33 0%, #0B0D1E 100%)',
    fokusGrund: 'linear-gradient(165deg, #1C1F3C 0%, #121428 100%)',
  },
  glasAn: true,
  fokusLicht: '#7DB7FF',
  fadenToene: { finanzen: '#E6A56A', belegt: '#9AA2C4' },
  /** Hauptknopf: gefüllter Verlauf von der Farbe ins Eisblau, dunkle Schrift, weicher Schein. */
  knopf: f => ({
    background: `linear-gradient(135deg, ${f} 0%, color-mix(in srgb, ${f} 58%, #7DB7FF) 100%)`,
    border: `1px solid color-mix(in srgb, ${f} 70%, #FFFFFF)`, color: '#0B0A1E', boxShadow: `0 10px 26px -14px ${f}`,
  }),
  visionBusiness: {
    akzent: '#A78BFA', licht: ['#A78BFA', '#7DB7FF', '#F472B6', '#FFD08A', '#5EE0D2'],
    glas: 'rgba(12,12,30,.72)', buehne: 'rgba(10,11,26,.9)',
    himmel: 'radial-gradient(120% 90% at 50% 38%, rgba(124,58,237,.18) 0%, rgba(8,10,20,0) 55%), linear-gradient(180deg, #06071A 0%, #080A14 100%)',
    strom: '#C4B5FD',
  },
  lese: { oben: 'rgba(10,10,28,.8)', unten: 'rgba(10,10,28,.64)' },
};
