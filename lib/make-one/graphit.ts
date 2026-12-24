// ─── Erscheinungsbild „Graphit“ (19.12.2026, Entwurf zum Ansehen — MAKE_OS_CI=graphit) ─────────────────────────────────────────────────
// Idee: das Gegenteil von leuchtend. Neutrales Graphit ohne Farbstich, flache Karten mit einer feinen Linie statt Verlauf und Schein,
// kantige Ecken, gedämpfte Zustandsfarben — Farbe ist selten und zählt dann. Die eine Hauptaktion ist ein WEISSER Knopf mit dunkler Schrift;
// Links und aktive Schalter tragen ein ruhiges Blau. Wirkt wie ein Werkzeug für Vielnutzer: schnell, exakt, ohne Dekoration.
import type { CiSatz } from './ci-satz';
import { AURORA } from './aurora';

const BLAU = '#8FB4FF';

export const GRAPHIT: CiSatz = {
  hell: false,
  hauchRgb: '255,255,255',
  farbe: {
    grund: '#0A0A0B', flaeche: '#131315', flaecheHoch: '#19191C', linie: '#27272B', linieWeich: '#1E1E22',
    ink: '#F4F4F5', inkDim: '#A1A1AA', inkLeise: '#8A8A94',
    aktiv: BLAU, aktivSanft: 'rgba(143,180,255,.14)',
    lavendel: '#B4A7FF',
    gut: '#5FCF96', achtung: '#E3B95B', kritisch: '#F07171',
  },
  leucht: { gut: '#5FCF96', achtung: '#E3B95B', kritisch: '#F07171', schlaf: '#B4A7FF', puls: BLAU, geld: '#7FD1C4', business: '#E3A06B', planung: BLAU, beziehung: '#E592B8', agenten: '#C3A6F0' },
  ecke: { eingabe: 8, knopf: 8, flach: 10, karte: 12 },
  flaeche: {
    gehoben: { background: '#131315', boxShadow: '0 0 0 1px rgba(255,255,255,.08)' },
    eingabe: 'rgba(255,255,255,.04)', flach: 'rgba(255,255,255,.03)',
    glas: 'rgba(14,14,16,.92)', lichtGlas: 'rgba(10,10,11,.86)',
    lichtKarte: '#101012', fokusGrund: '#151518',
  },
  glasAn: false,
  werkzeug: true,
  spaceFarbe: { privat: '#E8835F', business: BLAU },
  fokusLicht: BLAU,
  fadenToene: { finanzen: '#D9A66E', belegt: '#8A8A94' },
  /** Die Hauptaktion in der Leitfarbe wird weiß gefüllt; farbige Knöpfe (gut, Achtung) bleiben getönt. */
  knopf: f => (f === BLAU
    ? { background: '#F4F4F5', border: '1px solid #F4F4F5', color: '#0A0A0B' }
    : { background: `${f}1F`, border: `1px solid ${f}66`, color: f }),
  // Vision Control = die Welt im Hintergrund, unverändert wie unter Aurora (Kevin 24.12.); nur die Software-Seiten sind Graphit.
  visionBusiness: AURORA.visionBusiness,
  lese: { oben: 'rgba(10,10,12,.84)', unten: 'rgba(10,10,12,.7)' },
};
