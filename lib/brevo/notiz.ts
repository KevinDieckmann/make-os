// ─── Brevo — Notiz an einem Deal genau EINMAL (Prüfung 13.11.2026, Befund B4) ──────────────────────────────────────────────────────
// Eine Notiz entsteht aus einem Vorgang, der wiederholt laufen kann (Absichtsprotokoll „gewonnen“, Ausgang „abschluss“). Bricht der Lauf
// nach dem POST, aber vor dem Abhaken ab, legte der nächste Versuch die Notiz ein zweites Mal an. Deshalb: jede Notiz trägt eine feste
// Marke `[MAKE OS <kennung>]` im Text, und VOR dem Anlegen werden die Notizen des Deals gelesen — steht die Marke schon da, wird nichts
// geschrieben. Die Marke trägt nur eine technische Kennung (nie Namen, Adressen, Beträge).
//
// API: POST /crm/notes — https://developers.brevo.com/reference/post-a-note (belegt, im Code schon genutzt).
// GET /crm/notes — https://developers.brevo.com/reference/get-all-notes. ANNAHME (nicht gegen ein echtes Konto geprüft): Filter über
// `entity=deals` + `entityIds=<id>`, `limit`/`sort`; Antwort ist ein Array von Notizen mit Feld `text` (wir lesen zur Sicherheit auch
// `{ items: [...] }`). Kann die Liste nicht gelesen werden (Fehler ≠ 404), wird NICHT geschrieben — lieber später erneut als doppelt.

import { brevoAnfrage, brevoSchreiben, brevoSchreibenAn, type Zaehler } from './api';
import type { Umgebung } from './konfig';

/** Wie viele Notizen eines Deals wir höchstens durchsehen (neueste zuerst). */
export const NOTIZEN_PRUEFEN = 50;

/** Marke im Text — nur `[a-z0-9-]`, damit kein Text Dritter hineinkommt. */
export function notizMarke(kennung: string): string {
  const k = kennung.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60);
  return `[MAKE OS ${k || 'notiz'}]`;
}

/** Text der Notizen aus der Antwort (Array oder `{ items }`), alles andere leer. */
export function notizTexte(json: unknown): string[] {
  const liste = Array.isArray(json) ? json : Array.isArray((json as { items?: unknown })?.items) ? (json as { items: unknown[] }).items : [];
  return liste.map(n => (n as { text?: unknown })?.text).filter((t): t is string => typeof t === 'string');
}

export type NotizErgebnis = 'gesetzt' | 'schonDa' | 'aus';

/**
 * Setzt die Notiz `text` + Marke am Deal, wenn sie dort noch nicht steht. 'aus' = Schreiben ausgeschaltet (kein Aufruf an Brevo).
 * Wirft wie `brevoAnfrage`/`brevoSchreiben` (Budget, Überlastung, Fehler) — der Aufrufer entscheidet über Wiederholen.
 */
export async function notizEinmal(o: { dealId: string; text: string; kennung: string; zaehler?: Zaehler; env?: Umgebung }): Promise<NotizErgebnis> {
  if (!brevoSchreibenAn(o.env)) return 'aus';
  const marke = notizMarke(o.kennung);
  const r = await brevoAnfrage('/crm/notes', { entity: 'deals', entityIds: o.dealId, limit: NOTIZEN_PRUEFEN, sort: 'desc' }, { zaehler: o.zaehler, env: o.env });
  if (r.status !== 404 && notizTexte(r.json).some(t => t.includes(marke))) return 'schonDa';
  const w = await brevoSchreiben('/crm/notes', { text: `${o.text} ${marke}`, dealIds: [o.dealId] }, { zaehler: o.zaehler, env: o.env });
  return w ? 'gesetzt' : 'aus';
}
