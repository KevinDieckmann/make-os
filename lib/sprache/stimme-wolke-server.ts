// ─── Mannis Stimme aus der Wolke — Server (21.12.) ─────────────────────────────────────────────────────────────────────────────
// EINE Stelle, die Text an den Sprachdienst gibt (Microsoft Azure Speech, Stimme aus der Umgebung). Regeln rein in ./stimme-wolke.ts.
// Bestand `stimme-verbrauch` (Instanz, nur Monat + Zeichenzahl, nie Text). Jeder Fehler → `{ rueckfall: true }`: der Browser liest dann mit der
// Stimme des Geräts — Manni verstummt nie wegen des Dienstes. Schlüssel nie in Antworten oder Logs.
import { NextResponse } from 'next/server';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { localDay } from '@/lib/zeit';
import { imBudget, monatVon, ssmlFuer, stimmeKurz, verbrauchNach, wolkenStimmeAus, type StimmeVerbrauch, type WolkenStimme } from './stimme-wolke';

export const STIMME_VERBRAUCH = 'stimme-verbrauch';
const ZEIT_MS = 8000;
const TON_MAX = 2 * 1024 * 1024;

export const wolkenStimme = (): WolkenStimme | null => wolkenStimmeAus(process.env);

const rueckfall = (grund: string, status = 503) => NextResponse.json({ ok: false, rueckfall: true, grund }, { status, headers: { 'Cache-Control': 'no-store' } });

/** GET: Gibt es die Stimme aus der Wolke? (Nur ja/nein und der Kurzname — nie Region oder Schlüssel.) */
export async function vorlesenMoeglichAntwort(): Promise<Response> {
  const w = wolkenStimme();
  if (!w) return NextResponse.json({ ok: true, moeglich: false }, { headers: { 'Cache-Control': 'no-store' } });
  const v = await loadJson<StimmeVerbrauch>(STIMME_VERBRAUCH).catch(() => null);
  const frei = imBudget(v, monatVon(localDay()), 1, w.monatsgrenze);
  return NextResponse.json({ ok: true, moeglich: frei, stimme: stimmeKurz(w.stimme), ...(frei ? {} : { grund: 'monatsgrenze' }) }, { headers: { 'Cache-Control': 'no-store' } });
}

/** POST: einen Satz vorlesen → MP3 oder Rückfall. `text` ist schon geprüft (vorlesenText). */
export async function vorlesenAntwort(text: string): Promise<Response> {
  const w = wolkenStimme();
  if (!w) return rueckfall('nicht-eingerichtet', 404);
  const monat = monatVon(localDay());
  // Fail-closed: ist der Zähler nicht lesbar, geht nichts raus.
  let v: StimmeVerbrauch | null;
  try { v = await loadJson<StimmeVerbrauch>(STIMME_VERBRAUCH); } catch { return rueckfall('zaehler'); }
  if (!imBudget(v, monat, text.length, w.monatsgrenze)) return rueckfall('monatsgrenze', 429);
  // 22.12. (Härtung 2, F4): VOR dem Aufruf zählen (reservieren) — kann der Zähler nicht schreiben, geht nichts raus (fail-closed).
  // Scheitert danach der Dienst, bleibt die Reservierung stehen: lieber etwas zu viel gezählt als über die Monatsgrenze.
  try { await updateJson<StimmeVerbrauch>(STIMME_VERBRAUCH, alt => verbrauchNach(alt, monat, text.length)); } catch { return rueckfall('zaehler'); }
  let ton: ArrayBuffer;
  try {
    const r = await fetch(`https://${w.region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': w.schluessel,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'make-os',
      },
      body: ssmlFuer(text, w.stimme),
      signal: AbortSignal.timeout(ZEIT_MS),
      cache: 'no-store',
    });
    if (!r.ok) return rueckfall(`dienst-${r.status}`);
    const laenge = Number(r.headers.get('content-length') ?? 0);
    if (laenge > TON_MAX) return rueckfall('zu-gross');
    ton = await r.arrayBuffer();
    if (!ton.byteLength || ton.byteLength > TON_MAX) return rueckfall('zu-gross');
  } catch {
    return rueckfall('dienst-nicht-erreichbar');
  }
  return new Response(ton, { status: 200, headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
