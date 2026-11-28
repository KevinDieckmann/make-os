// ─── Chat zu zweit — reine Logik (28.11., Kevin: „dass wir uns in der App schreiben können“) ─────────────────────────────────
// Nachrichten zwischen den Personen EINES Haushalts. Ablage je Monat `paar-chat--<haushalt>--<JJJJ-MM>` (Nachrichten) plus ein Kopf
// `paar-chat--<haushalt>` (Monate, gelesen-bis je Person) — Server: lib/familie/chat-server.ts, Route /api/familie/chat.
// Regeln:
//   • Nur Text (≤ 2.000 Zeichen, sonst 413 — nie gekürzt), keine Dateien, keine Links außer http(s) als Text.
//   • Jede Person ändert/entfernt nur EIGENE Nachrichten; entfernt = weich (Text weg, „Nachricht entfernt“ bleibt in der Reihe).
//   • Die Kennung kommt vom Browser (`ch-<uuid>`) — dieselbe Nachricht zweimal gesendet bleibt EINE (Wiederholung nach Funkloch).
//   • Nie an die KI, nie in Telegram-Texte (Glocke nennt nur „Neue Nachricht“), nie im Business.
// Nichts Persönliches im Code.

export interface ChatNachricht {
  id: string;
  von: string;
  text: string;
  am: string;
  antwortAuf?: string;
  bearbeitetAm?: string;
  entfernt?: { am: string };
  /** Dringend (28.11., Kevin: „die Nachrichten, die da kommen, sind extrem wichtig“): eigene Glocke, oben angeheftet, bis jemand bestätigt. */
  dringend?: true;
  /** Bestätigt von einer ANDEREN Person („Gesehen — ich kümmere mich“). Nur bei dringenden Nachrichten. */
  bestaetigt?: { am: string; von: string };
  /** Aus dieser Nachricht wurde eine Aufgabe (Kennung im Aufgaben-Bestand) — setzt nur der Server nach dem Anlegen. */
  aufgabeId?: string;
}
export interface ChatMonat { nachrichten: ChatNachricht[] }
export interface ChatKopf { monate: string[]; gelesen: Record<string, string> }

export const CHAT_GRENZEN = { text: 2_000, jeMonat: 10_000 } as const;
export const LEER_KOPF: ChatKopf = { monate: [], gelesen: {} };
const KENNUNG = /^ch-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MONAT = /^\d{4}-(0[1-9]|1[0-2])$/;

export class ChatFehler extends Error { constructor(public status: 400 | 403 | 404 | 409 | 413, text: string) { super(text); } }

export const istChatKennung = (id: unknown): id is string => typeof id === 'string' && KENNUNG.test(id);
export const istMonat = (m: unknown): m is string => typeof m === 'string' && MONAT.test(m);
/** Monat einer Zeit (Berliner Kalender — `am` ist ISO-UTC, der Monat folgt der Ortszeit). */
export const monatVon = (iso: string): string => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit' }).format(new Date(iso)).slice(0, 7);

export function textSaeubern(v: unknown): string {
  if (typeof v !== 'string') throw new ChatFehler(400, 'Bitte einen Text schreiben.');
  const t = v.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
  if (!t) throw new ChatFehler(400, 'Bitte einen Text schreiben.');
  if (t.length > CHAT_GRENZEN.text) throw new ChatFehler(413, `Höchstens ${CHAT_GRENZEN.text} Zeichen je Nachricht. Nichts gesendet.`);
  return t;
}

export function kopfSaeubern(roh: unknown): ChatKopf {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Partial<ChatKopf>;
  const monate = Array.isArray(r.monate) ? [...new Set(r.monate.filter(istMonat))].sort() : [];
  const gelesen: Record<string, string> = {};
  if (r.gelesen && typeof r.gelesen === 'object') for (const [p, v] of Object.entries(r.gelesen)) if (typeof v === 'string') gelesen[p] = v;
  return { monate, gelesen };
}

export function monatSaeubern(roh: unknown): ChatMonat {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Partial<ChatMonat>;
  return {
    nachrichten: Array.isArray(r.nachrichten)
      ? r.nachrichten.filter(n => n && istChatKennung(n.id) && typeof n.von === 'string' && typeof n.am === 'string' && typeof n.text === 'string')
      : [],
  };
}

export type ChatOp =
  | { aktion: 'senden'; id: string; text: unknown; antwortAuf?: unknown; dringend?: unknown }
  | { aktion: 'aendern'; id: string; text: unknown }
  | { aktion: 'entfernen'; id: string }
  | { aktion: 'bestaetigen'; id: string }
  | { aktion: 'aufgabe-vermerken'; id: string; aufgabeId: string };

/** Eine Änderung auf einen Monat anwenden. Liefert den neuen Monat und die betroffene Nachricht (`schonDa` = Wiederholung). */
export function chatAnwenden(m: ChatMonat, op: ChatOp, person: string, jetzt: string): { monat: ChatMonat; nachricht: ChatNachricht; schonDa?: true } {
  if (!istChatKennung(op.id)) throw new ChatFehler(400, 'Kennung ungültig.');
  const da = m.nachrichten.find(n => n.id === op.id);
  if (op.aktion === 'senden') {
    const text = textSaeubern(op.text);
    if (da) {
      if (da.von !== person) throw new ChatFehler(409, 'Diese Kennung ist schon vergeben.');
      return { monat: m, nachricht: da, schonDa: true };
    }
    if (m.nachrichten.length >= CHAT_GRENZEN.jeMonat) throw new ChatFehler(413, `Höchstens ${CHAT_GRENZEN.jeMonat} Nachrichten je Monat. Nichts gesendet.`);
    const n: ChatNachricht = { id: op.id, von: person, text, am: jetzt };
    if (istChatKennung(op.antwortAuf)) n.antwortAuf = op.antwortAuf;
    if (op.dringend === true) n.dringend = true;
    return { monat: { nachrichten: [...m.nachrichten, n] }, nachricht: n };
  }
  if (!da) throw new ChatFehler(404, 'Nachricht nicht gefunden.');
  const ersetze = (neu: ChatNachricht) => ({ monat: { nachrichten: m.nachrichten.map(n => (n.id === da.id ? neu : n)) }, nachricht: neu });
  if (op.aktion === 'bestaetigen') {
    if (da.entfernt || !da.dringend) throw new ChatFehler(409, 'Bestätigen gibt es nur für dringende Nachrichten.');
    if (da.von === person) throw new ChatFehler(403, 'Die eigene Nachricht bestätigt die andere Person.');
    if (da.bestaetigt) return { monat: m, nachricht: da, schonDa: true };
    return ersetze({ ...da, bestaetigt: { am: jetzt, von: person } });
  }
  if (op.aktion === 'aufgabe-vermerken') {
    if (da.entfernt) throw new ChatFehler(409, 'Diese Nachricht ist entfernt.');
    if (typeof op.aufgabeId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(op.aufgabeId)) throw new ChatFehler(400, 'Aufgabe ungültig.');
    return ersetze({ ...da, aufgabeId: op.aufgabeId });
  }
  if (da.von !== person) throw new ChatFehler(403, 'Nur eigene Nachrichten lassen sich ändern oder entfernen.');
  if (da.entfernt) throw new ChatFehler(409, 'Diese Nachricht ist schon entfernt.');
  const neu: ChatNachricht = op.aktion === 'aendern'
    ? { ...da, text: textSaeubern(op.text), bearbeitetAm: jetzt }
    : { id: da.id, von: da.von, am: da.am, text: '', entfernt: { am: jetzt }, ...(da.antwortAuf ? { antwortAuf: da.antwortAuf } : {}) };
  return ersetze(neu);
}

/** Wie viele Nachrichten anderer Personen sind neuer als „gelesen bis“ der Person? */
export function ungelesen(nachrichten: readonly ChatNachricht[], person: string, gelesenBis?: string): number {
  return nachrichten.filter(n => n.von !== person && !n.entfernt && (!gelesenBis || n.am > gelesenBis)).length;
}

/** Dringende Nachrichten anderer, die die Person noch nicht bestätigt hat (oben angeheftet, Zähler in der Leiste). */
export function dringendOffen(nachrichten: readonly ChatNachricht[], person: string): ChatNachricht[] {
  return nachrichten.filter(n => n.dringend && !n.entfernt && !n.bestaetigt && n.von !== person);
}

/** Fingerabdruck für das Warten auf Neues (Kurz-Zeichen, kein Inhalt). */
export function chatStand(kopf: ChatKopf, nachrichten: readonly ChatNachricht[]): string {
  const letzte = nachrichten.at(-1);
  const g = Object.entries(kopf.gelesen).sort().map(([p, v]) => `${p}=${v}`).join(',');
  let h = 2166136261;
  for (const n of nachrichten) { const s = `${n.id}|${n.bearbeitetAm ?? ''}|${n.entfernt ? 1 : 0}|${n.bestaetigt?.am ?? ''}|${n.aufgabeId ?? ''}`; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } }
  return `${kopf.monate.at(-1) ?? '-'}:${nachrichten.length}:${letzte?.am ?? '-'}:${h.toString(36)}:${g.length}:${g ? hash(g) : '0'}`;
}
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

// ── Konto löschen / Export ───────────────────────────────────────────────────
/** Nachrichten der Person fallen ganz weg (Text und Zeitpunkt), Antworten darauf verlieren nur den Verweis. */
export function monatOhnePerson(m: ChatMonat, person: string): { monat: ChatMonat; anzahl: number } {
  const weg = new Set(m.nachrichten.filter(n => n.von === person).map(n => n.id));
  if (!weg.size) return { monat: m, anzahl: 0 };
  return {
    monat: { nachrichten: m.nachrichten.filter(n => !weg.has(n.id)).map(n => (n.antwortAuf && weg.has(n.antwortAuf) ? (({ antwortAuf: _a, ...r }) => r)(n) : n)) },
    anzahl: weg.size,
  };
}
export const kopfOhnePerson = (k: ChatKopf, person: string): ChatKopf => ({ monate: k.monate, gelesen: Object.fromEntries(Object.entries(k.gelesen).filter(([p]) => p !== person)) });
export const nachrichtenVonPerson = (m: ChatMonat, person: string) => m.nachrichten.filter(n => n.von === person && !n.entfernt);
