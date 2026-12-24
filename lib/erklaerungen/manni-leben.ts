// ─── Erklärungen · Manni zeigt das ganze Privatleben (24.12.) ────────────────────────────────────────────────────────────────────────
// Das Lebensrad unter einer Antwort im Modus Privat (components/os/manni/AntwortBildLeben.tsx, gerechnet in lib/manni/antwort-bild-leben.ts).
// Beispiele erfunden und neutral — keine Namen, keine Beträge, keine Gesundheitsangaben. Eingehängt in lib/erklaerungen/index.ts.
import type { EinstellungsText } from './typen';

export const EINSTELLUNGEN_MANNI_LEBEN = {
  'manni.bildlebensrad': {
    was: 'Dein Privatleben auf einen Blick: das Rad hat sieben gleich große Stücke — Gesundheit & Körper, Routinen, Familie & Partnerschaft, Haushalt & Finanzen, Ziele & Meilensteine, Termine der Woche, Aufgaben privat. Grün heißt im Lot, Gelb braucht bald etwas, Rot nur, wenn wirklich etwas drängt. Grau heißt: noch nichts da oder nicht freigegeben (dann führt ein Klick zu Einstellungen › Datenschutz). Darunter höchstens drei Handgriffe — das Wichtigste jetzt.',
    beispiel: 'Aufgaben gelb mit „2 überfällig“, Familie grün mit „1 offene Vereinbarung“, Haushalt grün „Luft im Plus“, Gesundheit grau „nicht freigegeben“. Handgriff 1: Überfälliges neu planen. Ein Klick auf ein Stück öffnet den Bereich.',
  },
} satisfies Record<string, EinstellungsText>;
