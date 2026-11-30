// ─── Zuhause — die vier Räume der privaten Instanz (28.11., Entwurf „A · Unser Zuhause“) ──────────────────────────────────────
// Statt der Leiste links: vier Räume als Pillen oben — Heute · Wir · Zuhause · Ich —, alles Übrige ruhig hinter „Mehr“. Die Räume sind
// KEINE neuen Seiten: sie liegen auf der Startseite `/os` (`?raum=wir|zuhause|ich`, ohne = Heute). So bleibt jede bestehende Seite, jeder
// Link, die Suche und die volle Instanz unberührt (dort zeigt `/os` wie bisher Heute). Rein, ohne Abhängigkeiten außer der Leiste —
// Server UND Browser, getestet in tests/privat-zuhause.test.ts. Nichts Persönliches: Namen kommen aus den Konten des Haushalts.

import { PRIVAT_APP_LEISTE } from './spaces';

export type RaumId = 'heute' | 'wir' | 'reden' | 'zuhause' | 'ich';
export interface Raum { id: RaumId; name: string; href: string; /** Pfade, die zu diesem Raum gehören (Hervorhebung der Pille). */ pfade: string[] }

export const RAEUME: readonly Raum[] = [
  { id: 'heute', name: 'Heute', href: '/os', pfade: [] },
  { id: 'wir', name: 'Wir', href: '/os?raum=wir', pfade: ['/os/familie'] },
  // Raum „Reden“ (30.11., KOMMUNIKATION_PLAN.md): Kommunikation zu zweit groß im Vordergrund — Regeln, Anfrage, Pause, moderierte Runde.
  { id: 'reden', name: 'Reden', href: '/os?raum=reden', pfade: [] },
  { id: 'zuhause', name: 'Zuhause', href: '/os?raum=zuhause', pfade: ['/os/ernaehrung'] },
  { id: 'ich', name: 'Ich', href: '/os?raum=ich', pfade: ['/os/gesundheit', '/os/sport', '/os/journal', '/os/konto', '/os/ritual', '/os/energie', '/os/tageslauf'] },
];

/** Raum aus dem Parameter `raum` — Unbekanntes ist Heute. */
export function raumAus(param: string | null | undefined): RaumId {
  return RAEUME.some(r => r.id === param) ? (param as RaumId) : 'heute';
}

/** Welche Pille leuchtet: auf `/os` der Raum des Parameters, auf einer Unterseite der Raum, zu dem sie gehört — sonst keiner (null). */
export function aktiverRaum(pfad: string, raumParam: string | null | undefined): RaumId | null {
  if (pfad === '/os' || pfad === '/os/') return raumAus(raumParam);
  const r = RAEUME.find(x => x.pfade.some(p => pfad === p || pfad.startsWith(`${p}/`)));
  return r ? r.id : null;
}

/**
 * Was hinter „Mehr“ steht: die Punkte der privaten Leiste, die kein Raum trägt (Heute, Chat, Familie, Gesundheit stecken in den Räumen),
 * plus Einstellungen. Der Assistent bleibt als Punkt (seine Freigaben), das Gespräch öffnet die Pille unten.
 */
export interface MehrEintrag { href: string; label: string }
const IN_RAEUMEN = new Set(['/os?space=privat', '/os/familie/chat', '/os/familie', '/os/gesundheit']);
export const MEHR_EINTRAEGE: readonly MehrEintrag[] = [
  ...PRIVAT_APP_LEISTE.filter(e => !IN_RAEUMEN.has(e.href)).map(e => ({ href: e.href, get label() { return e.label; } })),
  { href: '/os/system', label: 'Einstellungen' },
];

/** Tageszeit-Gruß (Berliner Stunde). */
export function tageszeit(stunde: number): string {
  return stunde < 5 ? 'Gute Nacht' : stunde < 11 ? 'Guten Morgen' : stunde < 18 ? 'Guten Tag' : 'Guten Abend';
}

/**
 * Wen der Gruß anspricht — aus den Vornamen des Haushalts (nie fest im Code): zwei → „ihr zwei“, eine Person → ihr Name, mehr → „ihr“.
 * Ohne Namen: nur der Gruß.
 */
export function grussAn(vornamen: readonly string[]): string | null {
  const n = vornamen.map(v => v.trim()).filter(Boolean);
  if (!n.length) return null;
  if (n.length === 1) return n[0];
  return n.length === 2 ? 'ihr zwei' : 'ihr';
}
export function gruss(stunde: number, vornamen: readonly string[]): string {
  const an = grussAn(vornamen);
  return an ? `${tageszeit(stunde)}, ${an}.` : `${tageszeit(stunde)}.`;
}

/** Ein Eintrag der Liste „Der Abend“ (bzw. „Der Tag“). */
export interface AbendPunkt { id: string; titel: string; uhr: string | null; art: 'ritual' | 'aufgabe' | 'termin' | 'ruhe'; wer?: string; href?: string; erledigt?: boolean }

/** Sortiert: mit Uhrzeit nach Zeit, ohne Uhrzeit danach (Rituale vor Aufgaben), Erledigtes ans Ende. Höchstens `max`. */
export function abendOrdnen(punkte: readonly AbendPunkt[], max = 8): AbendPunkt[] {
  const rang = { ritual: 0, termin: 1, ruhe: 2, aufgabe: 3 } as const;
  return [...punkte].sort((a, b) =>
    Number(!!a.erledigt) - Number(!!b.erledigt)
    || (a.uhr ? 0 : 1) - (b.uhr ? 0 : 1)
    || (a.uhr && b.uhr ? a.uhr.localeCompare(b.uhr) : 0)
    || rang[a.art] - rang[b.art]
    || a.titel.localeCompare(b.titel, 'de')).slice(0, max);
}

/** Wochentage Montag–Sonntag der Woche von `heute` (YYYY-MM-DD, Kalendertage über UTC-Mittag). */
export function wocheVon(heute: string): { tag: string; kurz: string }[] {
  const d = new Date(`${heute}T12:00:00Z`);
  const wt = (d.getUTCDay() + 6) % 7; // Montag = 0
  const kurz = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  return kurz.map((k, i) => ({ tag: new Date(d.getTime() + (i - wt) * 864e5).toISOString().slice(0, 10), kurz: k }));
}

/** Kürzel (erster Buchstabe) eines Vornamens für die runden Zeichen oben. */
export const kuerzel = (name: string) => (name.trim().charAt(0) || '·').toUpperCase();
