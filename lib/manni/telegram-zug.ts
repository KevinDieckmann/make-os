// ─── Manni über Telegram gleichwertig (22.12., MANNI_5X_PLAN.md › A5) — rein, ohne Abhängigkeiten außer WEG ─────────────────────────────
// Telegram (Text und Sprachnachricht) geht denselben Weg wie Vision Control: `/api/kimmi` mit `buehne: true` und dem Modus als `space` — also dieselbe
// Werkzeug-Wahl (Modus, Befehle, Zusammenhänge, „öffne …“) und dieselben Freigabe-Regeln. Weil der Kontext „telegram“ nie leer ist, gilt jedes
// Telegram-Gespräch als „fremd gelesen“: alles Wirksame liegt als Karte im Stapel, nichts wirkt direkt.
// Hier stehen nur die reinen Teile: der Modus aus dem Satz (Standard Business; „privat:“ für eine Nachricht, „privat“/„business“ als ganzer Satz schaltet
// um), der Deep-Link in Vision Control und der NEUTRALE Antwortsatz an den Chat — ohne Antworttext, ohne Titel, ohne Namen oder Beträge (Telegram-Regel
// 05.10.). Den Wortlaut gibt es über Telegram nur mit der Ausnahme je Person (`voll`).

import { WEG } from '@/lib/wege';

export type TgModus = 'privat' | 'business';

export interface TgModusErgebnis {
  /** Modus DIESER Nachricht (Server-Entscheid — ein Konto „nur Business“ immer Business). */
  modus: TgModus;
  /** Die Nachricht ohne Präfix. */
  text: string;
  /** Gesetzt, wenn der ganze Satz ein Umschalt-Befehl war: der neue gemerkte Modus (an Manni geht dann nichts). */
  wechsel?: TgModus;
  /** Die Person wollte Privat, das Konto ist „nur Business“. */
  abgelehnt?: boolean;
}

const BEFEHL = /^\s*\/?(?:(?:modus|bereich|wechsel(?:e)?(?:\s+(?:zu|in|auf))?|schalt(?:e)?\s+(?:auf|zu|in))\s+)?(privat|business)(?:[-\s]?(?:modus|bereich))?\s*[.!]?\s*$/i;
const PRAEFIX = /^\s*(privat|business)\s*:\s*/i;

/** Modus einer Telegram-Nachricht. `gemerkt` = der an der Kopplung gemerkte Modus (ohne: Business). */
export function telegramModusAus(text: string, o: { gemerkt?: TgModus | null; nurBusiness: boolean }): TgModusErgebnis {
  const basis: TgModus = o.nurBusiness ? 'business' : o.gemerkt === 'privat' ? 'privat' : 'business';
  const b = BEFEHL.exec(text);
  if (b) {
    const will = b[1].toLowerCase() as TgModus;
    if (o.nurBusiness && will === 'privat') return { modus: 'business', text: '', wechsel: 'business', abgelehnt: true };
    return { modus: will, text: '', wechsel: will };
  }
  const p = PRAEFIX.exec(text);
  if (p) {
    const will = p[1].toLowerCase() as TgModus;
    const rest = text.slice(p[0].length).trim();
    if (o.nurBusiness && will === 'privat') return { modus: 'business', text: rest, abgelehnt: true };
    return { modus: will, text: rest };
  }
  return { modus: basis, text: text.trim() };
}

export const TG_MODUS_SATZ = {
  privat: 'Modus Privat — ich antworte jetzt im Bereich Privat. „business“ schaltet zurück, „business: …“ gilt für eine Nachricht.',
  business: 'Modus Business — ich antworte jetzt im Bereich Business. „privat“ schaltet um, „privat: …“ gilt für eine Nachricht.',
  nurBusiness: 'Dieses Konto hat nur den Bereich Business — ich bleibe dort.',
} as const;

const KARTE = /^[A-Za-z0-9_-]{1,80}$/;
/** Nur eigene Adressen (`/os…`, ohne `//`, ohne Steuerzeichen) — dieselbe Regel wie `buehneOeffnen` (components/os/manni/buehne-oeffnen.ts). */
export function eigenerPfad(href: unknown): href is string {
  // Härtung 22.12.: keine Punkt-Segmente („..“, auch kodiert %2e) — der Browser löste „/os/../api/…“ sonst zu einem Pfad AUSSERHALB von /os auf.
  return typeof href === 'string' && href.length <= 400 && /^\/os(?:[/?#]|$)/.test(href) && !href.includes('//') && !/[\s\\\u0000-\u001f]/.test(href)
    && !/(?:^|\/)(?:\.|%2e){1,2}(?:[/?#]|$)/i.test(href.split(/[?#]/)[0]);
}
export function istKartenKennung(id: unknown): id is string {
  return typeof id === 'string' && KARTE.test(id);
}

/** Was aus der Antwort von /api/kimmi gelesen wird — nur Kennungen, Pfade, Zahlen. Titel (`buehne.titel`) und `reply` bleiben hier draußen. */
export interface TgKimmiAntwort {
  vorschlagIds?: unknown;
  buehne?: unknown;
  buehnen?: unknown;
  ablauf?: unknown;
}

export interface TgSprung {
  /** Pfad in die App (ohne Adresse). */
  pfad: string;
  karten: number;
  ansichten: number;
  ablauf: boolean;
}

/** Wohin der Link führt: zuerst die Karte(n) dieses Zugs, sonst die geöffnete Ansicht, sonst Vision Control im Modus. */
export function telegramSprung(a: TgKimmiAntwort, modus: TgModus): TgSprung {
  const karten = Array.isArray(a.vorschlagIds) ? [...new Set(a.vorschlagIds.filter(istKartenKennung))] : [];
  const liste = Array.isArray(a.buehnen) ? a.buehnen : a.buehne ? [a.buehne] : [];
  const hrefs = liste.map(z => (z && typeof z === 'object' ? (z as { href?: unknown }).href : undefined)).filter(eigenerPfad);
  // Bei einer Gruppe (Zusammenhang) steht das Hauptfenster vorn; sonst zählt die zuletzt geöffnete Ansicht.
  const haupt = Array.isArray(a.buehnen) ? hrefs[0] : hrefs[hrefs.length - 1];
  const oeffne = eigenerPfad((a.buehne as { href?: unknown } | undefined)?.href) ? (a.buehne as { href: string }).href : haupt;
  const ablauf = typeof a.ablauf === 'string' && !!a.ablauf;
  const pfad = WEG.manniSprung(modus, { ...(karten.length ? { karte: karten[0] } : {}), ...(oeffne ? { oeffne } : {}) });
  return { pfad, karten: karten.length, ansichten: hrefs.length, ablauf };
}

/**
 * Der Satz an den Chat. Ohne Ausnahme NEUTRAL: nur Zahlen (Karten, Ansichten) und der Link — nie der Antworttext, nie ein Titel, nie ein Name/Betrag.
 * Mit der Ausnahme `voll` der Wortlaut (Verstanden-Zeile + Antwort) und darunter derselbe Link.
 */
export function telegramAntwortSatz(o: { sprung: TgSprung; link: string; voll: boolean; wortlaut: string; modus: TgModus }): string {
  const { sprung: s, link } = o;
  const teile: string[] = [];
  if (s.karten) teile.push(s.karten === 1 ? '1 Karte wartet auf dich' : `${s.karten} Karten warten auf dich`);
  if (s.ansichten) teile.push(s.ansichten === 1 ? 'eine Ansicht ist vorbereitet' : `${s.ansichten} Ansichten sind vorbereitet`);
  if (s.ablauf) teile.push('die Runde läuft');
  const kopf = teile.length ? `${teile[0][0].toUpperCase()}${teile[0].slice(1)}${teile.slice(1).map(t => ` · ${t}`).join('')}` : 'Neue Nachricht in MAKE OS';
  const neutral = `${kopf} — ${link}`;
  if (!o.voll) return neutral;
  return `${o.wortlaut}\n\n${teile.length ? neutral : `In MAKE OS: ${link}`}`;
}
