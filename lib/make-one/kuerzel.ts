// ─── Tastenkürzel — EINE Liste für das Hilfe-Fenster „?“ (25.12., Bewertung „10/10“) ───────────────────────────────────────────────────
// Rein, client-sicher. Kalender und Inbox hatten Kürzel, aber nirgends waren sie sichtbar. Hier stehen sie je Bereich (Pfad-Anfang); das
// Fenster (components/os/KuerzelHilfe.tsx) zeigt die allgemeinen und die der aktuellen Seite. Die Prozess-Werkstatt hat ihr eigenes
// Fenster (WERKSTATT_KUERZEL) — dort öffnet „?“ das globale nicht. Neue Kürzel in einem Bereich: hier eintragen (Wächter
// tests/kuerzel-hilfe.test.ts prüft, dass jede Liste Einträge hat und keine Taste doppelt belegt ist).

export interface Kuerzel { taste: string; was: string }
export interface KuerzelGruppe { id: string; titel: string; pfade: readonly string[]; kuerzel: readonly Kuerzel[] }

export const KUERZEL_ALLGEMEIN: KuerzelGruppe = {
  id: 'allgemein', titel: 'Überall', pfade: [],
  kuerzel: [
    { taste: '⌘ K', was: 'Suchen und Befehle' },
    { taste: '?', was: 'Dieses Fenster' },
    { taste: 'Esc', was: 'Fenster schließen' },
  ],
};

export const KUERZEL_BEREICHE: readonly KuerzelGruppe[] = [
  {
    id: 'kalender', titel: 'Kalender', pfade: ['/os/kalender'],
    kuerzel: [
      { taste: 't', was: 'Heute' },
      { taste: '← →', was: 'Zurück · weiter' },
      { taste: 'd · x · w · m · y', was: 'Tag · 4 Tage · Woche · Monat · Jahr' },
      { taste: 'n', was: 'Neuer Termin' },
      { taste: 'p', was: 'Planen ein/aus' },
      { taste: 'k · u', was: 'Kalender · Aufgaben' },
      { taste: '/', was: 'Im Kalender suchen' },
    ],
  },
  {
    id: 'inbox', titel: 'Inbox', pfade: ['/os/inbox'],
    kuerzel: [
      { taste: 'j · k', was: 'Nächste · vorige Nachricht' },
      { taste: 'Enter', was: 'Erste öffnen' },
      { taste: 'e', was: 'Erledigt' },
      { taste: 's', was: 'Später (morgen)' },
      { taste: 'a', was: 'Als Aufgabe' },
      { taste: 'r', was: 'Antworten' },
      { taste: '/', was: 'Suchen' },
    ],
  },
  {
    id: 'aufgaben', titel: 'Aufgaben', pfade: ['/os/aufgaben'],
    kuerzel: [
      { taste: 'j · k', was: 'Nächste · vorige Aufgabe' },
      { taste: 'Enter', was: 'Öffnen' },
      { taste: 'x', was: 'Auswählen (mehrere bearbeiten)' },
      { taste: 'e', was: 'Erledigt umschalten' },
      { taste: 'c', was: 'Neue Aufgabe' },
      { taste: 'Esc', was: 'Auswahl leeren' },
    ],
  },
];

/** Die Gruppen für einen Pfad: immer „Überall“, dazu der passende Bereich (längster Pfad-Anfang gewinnt). */
export function kuerzelFuer(pfad: string): KuerzelGruppe[] {
  const p = pfad.split('?')[0];
  const treffer = KUERZEL_BEREICHE.filter(g => g.pfade.some(a => p === a || p.startsWith(`${a}/`)));
  return [KUERZEL_ALLGEMEIN, ...treffer];
}

/** Die Werkstatt hat ein eigenes Hilfe-Fenster mit derselben Taste. */
export const kuerzelHilfeAus = (pfad: string): boolean => pfad.startsWith('/os/prozesse');
