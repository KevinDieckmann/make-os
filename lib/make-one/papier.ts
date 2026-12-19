// ─── Erscheinungsbild „Papier“ (19.12.2026, Entwurf zum Ansehen — MAKE_OS_CI=papier) ───────────────────────────────────────────────────
// Idee: der größte Bruch mit dem bisherigen Bild. Hell statt dunkel — Tinte auf warmem Papierweiß, Überschriften in einer Serifenschrift
// (Fraunces, mitgeliefert), weiße Karten mit einer feinen Linie statt leuchtender Flächen, keine Leuchtkränze. Farbe ist sparsam: das
// Violett der Dachmarke für Links und die eine Hauptaktion, Zustand in tiefen Tönen (auf Weiß lesbar). Wirkt wie ein gut gesetztes Magazin.
// Kontrast auf Papier und Weiß ≥ 4,5:1 für Text, Leitfarbe und Zustandsfarben (Wächter tests/ci-erscheinungsbild.test.ts).
import type { CiSatz } from './ci-satz';

const VIOLETT = '#6B2FDD';

export const PAPIER: CiSatz = {
  hell: true,
  hauchRgb: '21,23,28',
  titelSchrift: 'var(--schrift-zuhause),"Iowan Old Style",Georgia,serif',
  farbe: {
    grund: '#F6F5F1', flaeche: '#FFFFFF', flaecheHoch: '#FFFFFF', linie: '#E2DFD6', linieWeich: '#ECEAE3',
    ink: '#15171C', inkDim: '#4A4F5A', inkLeise: '#636975',
    aktiv: VIOLETT, aktivSanft: 'rgba(107,47,221,.10)',
    lavendel: '#4660CF',
    gut: '#1F7A4D', achtung: '#8A6100', kritisch: '#BF362C',
  },
  leucht: { gut: '#1F7A4D', achtung: '#8A6100', kritisch: '#BF362C', schlaf: '#4660CF', puls: '#1D6FA5', geld: '#0F766E', business: '#B4531A', planung: '#1D6FA5', beziehung: '#B03079', agenten: VIOLETT },
  ecke: { eingabe: 10, knopf: 10, flach: 12, karte: 14 },
  flaeche: {
    gehoben: { background: '#FFFFFF', boxShadow: '0 0 0 1px rgba(21,23,28,.08), 0 1px 2px rgba(21,23,28,.04), 0 16px 32px -24px rgba(21,23,28,.24)' },
    eingabe: '#FFFFFF', flach: 'rgba(255,255,255,.72)',
    glas: 'rgba(252,251,248,.92)', lichtGlas: 'rgba(252,251,248,.92)',
    lichtKarte: 'linear-gradient(165deg, #FFFFFF 0%, #F4F2EC 100%)',
    fokusGrund: 'linear-gradient(165deg, #FFFFFF 0%, #FAF9F6 100%)',
  },
  glasAn: false,
  fokusLicht: VIOLETT,
  fadenToene: { finanzen: '#9A5F2A', belegt: '#858A94' },
  /** Der Hauptknopf ist gefüllt, mit weißer Schrift — ohne Schein. */
  knopf: f => ({ background: f, border: `1px solid ${f}`, color: '#FFFFFF' }),
  visionBusiness: {
    akzent: VIOLETT, licht: ['#7C3AED', '#4660CF', '#C2410C', '#B88A1E', '#0F766E'],
    glas: 'rgba(252,251,248,.88)', buehne: 'rgba(250,249,246,.95)',
    himmel: 'radial-gradient(120% 90% at 50% 38%, rgba(124,58,237,.08) 0%, rgba(246,245,241,0) 55%), linear-gradient(180deg, #F1EFE8 0%, #F6F5F1 100%)',
    strom: '#7C3AED',
  },
  visionPrivat: {
    akzent: '#A5502F', licht: ['#C4704F', '#D9A066', '#B03079', '#B88A1E', '#4F8C7E'],
    glas: 'rgba(253,250,246,.88)', buehne: 'rgba(251,248,243,.95)',
    himmel: 'radial-gradient(120% 90% at 50% 38%, rgba(196,112,79,.10) 0%, rgba(246,245,241,0) 55%), linear-gradient(180deg, #F3EEE6 0%, #F6F5F1 100%)',
    strom: '#C4704F',
  },
  lese: { oben: 'rgba(255,255,255,.94)', unten: 'rgba(255,255,255,.86)' },
};
