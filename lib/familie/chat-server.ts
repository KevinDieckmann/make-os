// ─── Chat zu zweit — EINE Lese-/Schreibstelle (28.11.) ───────────────────────────────────────────────────────────────────────
// Kopf `paar-chat--<haushalt>` (Monate, gelesen bis) + je Monat `paar-chat--<haushalt>--<JJJJ-MM>` (Nachrichten).
// Schreiben: Kopf außen (updateJsonAsync), Monat innen (updateJson) — immer in dieser Reihenfolge.
// Warten auf Neues: Wecker je Haushalt im Prozess (globalThis), damit die Route lange warten kann, ohne den Speicher abzufragen.
import { EventEmitter } from 'node:events';
import { loadJson, updateJson, updateJsonAsync } from '@/lib/store/local-db';
import {
  chatAnwenden, chatStand, kopfSaeubern, monatSaeubern, monatVon, istMonat, kopfOhnePerson, monatOhnePerson, nachrichtenVonPerson,
  type ChatKopf, type ChatMonat, type ChatNachricht, type ChatOp,
} from './chat';

export const chatKopfName = (haushalt: string) => `paar-chat--${haushalt}`;
export const chatMonatName = (haushalt: string, monat: string) => `paar-chat--${haushalt}--${monat}`;

const g = globalThis as unknown as { __makeChatWecker?: EventEmitter };
const wecker = (g.__makeChatWecker ??= new EventEmitter());
wecker.setMaxListeners(200);

export const chatGeaendert = (haushalt: string) => { wecker.emit(haushalt); };
/** Wartet höchstens `ms` auf eine Änderung im Haushalt (oder den Abbruch der Anfrage). */
export function chatWarten(haushalt: string, ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise(res => {
    const fertig = () => { clearTimeout(t); wecker.off(haushalt, fertig); signal?.removeEventListener('abort', fertig); res(); };
    const t = setTimeout(fertig, ms);
    wecker.on(haushalt, fertig);
    signal?.addEventListener('abort', fertig);
  });
}

export async function ladeKopf(haushalt: string): Promise<ChatKopf> {
  return kopfSaeubern(await loadJson<ChatKopf>(chatKopfName(haushalt)));
}
export async function ladeMonat(haushalt: string, monat: string): Promise<ChatMonat> {
  if (!istMonat(monat)) return { nachrichten: [] };
  return monatSaeubern(await loadJson<ChatMonat>(chatMonatName(haushalt, monat)));
}

export interface ChatSicht { kopf: ChatKopf; monate: string[]; nachrichten: ChatNachricht[]; aelter: string | null; stand: string }

/** Die jüngsten zwei Monate (bzw. zwei Monate vor `vor`) — Nachrichten aufsteigend nach Zeit. */
export async function chatLesen(haushalt: string, vor?: string): Promise<ChatSicht> {
  const kopf = await ladeKopf(haushalt);
  const alle = kopf.monate;
  const bis = vor && istMonat(vor) ? alle.filter(m => m < vor) : alle;
  const monate = bis.slice(-2);
  const nachrichten = (await Promise.all(monate.map(m => ladeMonat(haushalt, m)))).flatMap(m => m.nachrichten).sort((a, b) => a.am.localeCompare(b.am));
  // `aelter` = frühester geladener Monat — `?vor=<aelter>` holt die Monate davor.
  const aelter = bis.length > monate.length ? monate[0] : null;
  return { kopf, monate, nachrichten, aelter, stand: chatStand(kopf, nachrichten) };
}

/** Eine Änderung schreiben. Senden: Monat aus der Serverzeit; ändern/entfernen: Monat aus `monat` (vom Browser, geprüft) oder Suche. */
export async function chatSchreiben(haushalt: string, op: ChatOp, person: string, monatHinweis?: unknown, jetzt = new Date().toISOString()) {
  let ergebnis: ReturnType<typeof chatAnwenden> | null = null;
  await updateJsonAsync<ChatKopf>(chatKopfName(haushalt), async cur => {
    const kopf = kopfSaeubern(cur);
    let monat = op.aktion === 'senden' ? monatVon(jetzt) : (istMonat(monatHinweis) && kopf.monate.includes(monatHinweis) ? monatHinweis : null);
    if (!monat) {
      for (const m of [...kopf.monate].reverse()) if ((await ladeMonat(haushalt, m)).nachrichten.some(n => n.id === op.id)) { monat = m; break; }
      monat ??= kopf.monate.at(-1) ?? monatVon(jetzt);
    }
    const ziel = monat;
    await updateJson<ChatMonat>(chatMonatName(haushalt, ziel), m => { ergebnis = chatAnwenden(monatSaeubern(m), op, person, jetzt); return ergebnis.monat; });
    const monate = kopf.monate.includes(ziel) ? kopf.monate : [...kopf.monate, ziel].sort();
    // Wer sendet, hat alles davor gelesen.
    const gelesen = op.aktion === 'senden' && !ergebnis!.schonDa ? { ...kopf.gelesen, [person]: jetzt } : kopf.gelesen;
    return { monate, gelesen };
  });
  chatGeaendert(haushalt);
  return ergebnis!;
}

/** Eine Nachricht über alle Monate suchen (jüngste zuerst). */
export async function chatNachrichtFinden(haushalt: string, id: string): Promise<ChatNachricht | undefined> {
  const kopf = await ladeKopf(haushalt);
  for (const m of [...kopf.monate].reverse()) {
    const n = (await ladeMonat(haushalt, m)).nachrichten.find(x => x.id === id);
    if (n) return n;
  }
  return undefined;
}

/** „Gelesen bis“ der Person setzen (nur vorwärts). */
export async function chatGelesen(haushalt: string, person: string, bis: string) {
  let geaendert = false;
  await updateJson<ChatKopf>(chatKopfName(haushalt), cur => {
    const k = kopfSaeubern(cur);
    if (k.gelesen[person] && k.gelesen[person] >= bis) return k;
    geaendert = true;
    return { ...k, gelesen: { ...k.gelesen, [person]: bis } };
  });
  if (geaendert) chatGeaendert(haushalt);
}

// ── Konto löschen / Export ───────────────────────────────────────────────────
export async function chatVonPerson(haushalt: string, person: string): Promise<ChatNachricht[]> {
  const kopf = await ladeKopf(haushalt);
  const je = await Promise.all(kopf.monate.map(m => ladeMonat(haushalt, m)));
  return je.flatMap(m => nachrichtenVonPerson(m, person));
}

export async function chatOhnePerson(haushalt: string, person: string): Promise<number> {
  let anzahl = 0;
  await updateJsonAsync<ChatKopf>(chatKopfName(haushalt), async cur => {
    const kopf = kopfSaeubern(cur);
    for (const m of kopf.monate) {
      const roh = await loadJson<ChatMonat>(chatMonatName(haushalt, m));
      if (!roh) continue;
      await updateJson<ChatMonat>(chatMonatName(haushalt, m), x => { const r = monatOhnePerson(monatSaeubern(x), person); anzahl += r.anzahl; return r.monat; });
    }
    return kopfOhnePerson(kopf, person);
  });
  if (anzahl) chatGeaendert(haushalt);
  return anzahl;
}
