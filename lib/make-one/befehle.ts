// ─── MAKE OS — Befehle der Schnellsuche (⌘K) (25.12., Befehlspalette) ─────────────────────────────────────────────────────────
// Die Schnellsuche findet nicht nur Treffer und Seiten, sie TUT auch etwas: „Aufgabe anlegen“, „Termin anlegen“, „Fokus starten“,
// „Zu Business wechseln“ … Die Befehle stehen NUR hier, als Daten (rein, client-sicher — Schnellsuche und Wächter lesen dieselbe Liste).
//
// Regeln:
// - Jeder Befehl führt über einen VORHANDENEN Weg: eine Adresse aus `WEG` (lib/wege.ts), ein vorhandenes Ereignis (`make-idee`,
//   Manni-Fenster) oder den Bereichs-Wechsel des Kopfs. Wo es keinen Anlege-Dialog von überall gibt, öffnet der Befehl die Seite, auf der
//   man direkt anlegt (Aufgaben: Schnelleingabe oben; Kalender: Taste N; Kontakte: „+ Person“) — und sagt das im Untertitel. Nichts erfunden.
// - Befehle des ANDEREN Bereichs erscheinen nie (`befehleFuer` filtert nach der Sicht des Kopf-Schalters; Wächter tests/befehle-palette.test.ts).
// - „Die häufigsten“ (leere Eingabe): je Gerät gezählt (Merker `BEFEHLE_MERKER`, nur Kennung → Anzahl), sonst die feste Reihenfolge `rang`.
// Neuer Befehl = eine Zeile in `VORLAGEN` (Kennung nie ändern — sie steht im Zähler-Merker) + ggf. ein Fall im Test.

import { WEG } from '@/lib/wege';
import { MANNI_FRAGEN_EREIGNIS } from '@/lib/manni/crm-bezug';
import { assistentName } from '@/lib/make-one/assistent';
import { instanzArt, bereichErlaubt, type InstanzArt } from '@/lib/instanz/art';
import { linkInArt } from '@/lib/instanz/routen-arten';
import { suchPasst } from '@/lib/text/such-norm';

export type BefehlSicht = 'privat' | 'business' | 'beide';
export type BefehlWirkung =
  | { art: 'weg'; href: string }
  | { art: 'ereignis'; name: string; detail?: Record<string, unknown> }
  /** Bereich wechseln wie der Schalter im Kopf (Merker + Gegenstück der Seite) — `href` ist der Rückfall (Heute des Ziels). */
  | { art: 'bereich'; nach: 'privat' | 'business'; href: string };

export interface Befehl {
  id: string;
  titel: string;
  /** Suchbegriffe (zusätzlich zum Titel). */
  worte: readonly string[];
  sicht: BefehlSicht;
  wirkung: BefehlWirkung;
  /** Ein Satz, was passiert (z. B. „dort N drücken“). */
  unter?: string;
  /** Tastenkürzel, das ÜBERALL gilt (rechts angezeigt). */
  kuerzel?: string;
  /** Feste Reihenfolge, solange auf diesem Gerät noch nichts gezählt ist (klein = weiter oben). */
  rang: number;
}

/** Ereignis „Problem oder Idee melden“ — dasselbe wie `IDEE_OEFFNEN` in components/os/bauplan/IdeeErfassen.tsx (der Test prüft es). */
export const IDEE_EREIGNIS = 'make-idee';
/** Merker je Gerät: wie oft welcher Befehl benutzt wurde (nur Kennungen und Zahlen). */
export const BEFEHLE_MERKER = 'make-befehle-zaehler';
/** So viele Befehle stehen bei leerer Eingabe oben. */
export const BEFEHLE_LEER = 5;

type Sicht = 'privat' | 'business';
interface Umfeld { sicht: Sicht; heute: string; name: string }
interface Vorlage extends Omit<Befehl, 'wirkung' | 'titel' | 'unter'> {
  titel: string | ((u: Umfeld) => string);
  unter?: string | ((u: Umfeld) => string);
  wirkung: (u: Umfeld) => BefehlWirkung;
  /** Nur volle Mitglieder (nicht für ein Konto „nur Business“). */
  nurVolle?: true;
}

const weg = (href: string): BefehlWirkung => ({ art: 'weg', href });

const VORLAGEN: readonly Vorlage[] = [
  { id: 'aufgabe-anlegen', rang: 1, sicht: 'beide', titel: 'Aufgabe anlegen', worte: ['neue aufgabe', 'todo', 'to-do', 'task', 'erstellen', 'neu'],
    unter: 'Öffnet die Aufgaben — oben in die Schnelleingabe tippen', wirkung: u => weg(WEG.aufgaben({ space: u.sicht })) },
  { id: 'termin-anlegen', rang: 2, sicht: 'beide', titel: 'Termin anlegen', worte: ['neuer termin', 'meeting', 'treffen', 'eintragen', 'erstellen', 'neu'],
    unter: 'Öffnet den Kalender — dort N für einen neuen Termin', wirkung: u => weg(WEG.kalender(u.heute)) },
  { id: 'fokus-starten', rang: 3, sicht: 'beide', titel: 'Fokus starten', worte: ['fokus', 'konzentrieren', 'timer', 'zeit messen', 'deep work'],
    unter: 'Fokus-Seite — Thema wählen und starten', wirkung: () => weg(WEG.fokus('fokus')) },
  { id: 'manni-oeffnen', rang: 4, sicht: 'beide', titel: u => `${u.name} öffnen`, worte: ['chat', 'assistent', 'fragen', 'gespraech', 'manni', 'zoe'],
    unter: 'Das Gespräch öffnen', wirkung: () => ({ art: 'ereignis', name: MANNI_FRAGEN_EREIGNIS, detail: { ziel: 'zoe' } }) },
  { id: 'kontakt-anlegen', rang: 5, sicht: 'business', titel: 'Kontakt anlegen', worte: ['person anlegen', 'neue person', 'kontakt', 'kartei', 'crm', 'neu'],
    unter: 'Markttraktion › Kontakte — dort „+ Person“', wirkung: () => weg(WEG.kontakt()) },
  { id: 'rechnung-schreiben', rang: 6, sicht: 'business', titel: 'Rechnung schreiben', worte: ['rechnung', 'abrechnen', 'faktura', 'neue rechnung', 'erstellen'],
    unter: 'Finanzen › Rechnungen & Zahlungen', wirkung: () => weg(WEG.rechnungen()) },
  { id: 'kalender-heute', rang: 7, sicht: 'beide', titel: 'Kalender heute', worte: ['kalender', 'termine', 'heute', 'tag'],
    wirkung: u => weg(WEG.kalender(u.heute)) },
  { id: 'heute', rang: 8, sicht: 'beide', titel: 'Heute', worte: ['start', 'startseite', 'uebersicht', 'dashboard', 'home'],
    unter: 'Die Startseite dieses Bereichs', wirkung: u => weg(WEG.heute(u.sicht)) },
  { id: 'idee-melden', rang: 9, sicht: 'beide', titel: 'Problem oder Idee melden', worte: ['fehler', 'bug', 'wunsch', 'feedback', 'melden', 'idee', 'bauplan'],
    wirkung: () => ({ art: 'ereignis', name: IDEE_EREIGNIS }) },
  { id: 'bereich-business', rang: 10, sicht: 'privat', nurVolle: true, titel: 'Zu Business wechseln', worte: ['bereich', 'wechseln', 'umschalten', 'space', 'business', 'arbeit'],
    wirkung: () => ({ art: 'bereich', nach: 'business', href: WEG.heute('business') }) },
  { id: 'bereich-privat', rang: 10, sicht: 'business', nurVolle: true, titel: 'Zu Privat wechseln', worte: ['bereich', 'wechseln', 'umschalten', 'space', 'privat', 'zuhause'],
    wirkung: () => ({ art: 'bereich', nach: 'privat', href: WEG.heute('privat') }) },
  { id: 'vision-control', rang: 11, sicht: 'business', titel: 'Vision Control', kuerzel: '⌘⇧M', worte: ['vision', 'control', 'ceo', 'cockpit', 'buehne'],
    unter: u => `Alles im Gespräch mit ${u.name}`, wirkung: () => weg(WEG.manni('business')) },
];

/** Gehört ein Befehl in diese Sicht? `beide` überall, sonst nur in seiner. Rein. */
export const befehlInSicht = (b: Pick<Befehl, 'sicht'>, sicht: Sicht): boolean => b.sicht === 'beide' || b.sicht === sicht;

/**
 * Die Befehle für die Sicht des Kopf-Schalters — konkret (Titel, Weg), ohne die des anderen Bereichs. `nurBusiness` (Konto „nur Business“):
 * kein Wechsel nach Privat und nie die Sicht Privat. `art`: nur, was es in dieser Instanz gibt (Bereich und Seite).
 */
export function befehleFuer(o: { sicht: Sicht; heute: string; nurBusiness?: boolean | null; name?: string; art?: InstanzArt }): Befehl[] {
  const art = o.art ?? instanzArt();
  if (o.nurBusiness && o.sicht === 'privat') return [];
  const u: Umfeld = { sicht: o.sicht, heute: o.heute, name: o.name ?? assistentName() };
  const raus: Befehl[] = [];
  for (const v of VORLAGEN) {
    if (!befehlInSicht(v, o.sicht)) continue;
    if (v.nurVolle && o.nurBusiness !== false) continue;
    const wirkung = v.wirkung(u);
    if (wirkung.art === 'bereich' && !bereichErlaubt(wirkung.nach, art)) continue;
    if ((wirkung.art === 'weg' || wirkung.art === 'bereich') && !linkInArt(wirkung.href, art)) continue;
    const unter = typeof v.unter === 'function' ? v.unter(u) : v.unter;
    raus.push({
      id: v.id, titel: typeof v.titel === 'function' ? v.titel(u) : v.titel, worte: v.worte, sicht: v.sicht, wirkung, rang: v.rang,
      ...(unter ? { unter } : {}), ...(v.kuerzel ? { kuerzel: v.kuerzel } : {}),
    });
  }
  return raus;
}

/** Zähler aus dem Merker lesen — alles Unlesbare zählt nicht (nie werfen). */
export function zaehlerAus(roh: string | null | undefined): Record<string, number> {
  try {
    const o = JSON.parse(roh ?? '{}') as unknown;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    const raus: Record<string, number> = {};
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) if (/^[a-z0-9-]{1,40}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) raus[k] = Math.floor(v);
    return raus;
  } catch { return {}; }
}

/** Einen Befehl als benutzt zählen (neues Objekt; höchstens 9999 je Befehl). */
export const befehlGezaehlt = (z: Readonly<Record<string, number>>, id: string): Record<string, number> => ({ ...z, [id]: Math.min(9999, (z[id] ?? 0) + 1) });

/**
 * Was die Palette zeigt: leere Eingabe → die `BEFEHLE_LEER` häufigsten (Zähler absteigend, sonst `rang`); mit Eingabe → alle, deren Titel
 * oder Worte passen (gleiche Reihenfolge). Rein.
 */
export function befehleZeigen(liste: readonly Befehl[], frage: string, zaehler: Readonly<Record<string, number>> = {}): Befehl[] {
  const sortiert = [...liste].sort((a, b) => (zaehler[b.id] ?? 0) - (zaehler[a.id] ?? 0) || a.rang - b.rang);
  if (!frage.trim()) return sortiert.slice(0, BEFEHLE_LEER);
  return sortiert.filter(b => suchPasst([b.titel, ...b.worte], frage));
}
