// ─── Brevo — EIN gemeinsames Stundenbudget für alle schreibenden Aufrufe (Prüfung 13.11.2026, Befund B5) ───────────────────────────
// Bisher hatte nur der Ausgang (lib/brevo/ausgang.ts, 20 je Stunde) ein Stundenfenster; Notiz bei „Projekt starten“ und der Newsletter-Entwurf
// zählten nur je Lauf. Zusammen konnten sie die Grenze von Brevo (100 Anfragen je Stunde für CRM/Kampagnen im General-Tarif,
// https://developers.brevo.com/docs/api-limits) mit den lesenden Abgleichen überschreiten. Jetzt nimmt `brevoSchreiben` (lib/brevo/api.ts)
// VOR jedem Aufruf einen Platz aus EINEM Fenster je Instanz; ist es voll, wird nichts gesendet und `BrevoSchreibGrenze` (= 429-Pause bis
// zum Fensterende) geworfen — die Aufrufer behandeln das wie eine Überlastung (Ausgang: Pause; Projekt starten: Hinweis; Newsletter: 429).
// Bestand `brevo-schreibbudget` (nur Zahlen und Zeitpunkte, keine Personendaten); sichtbar in der Brevo-Karte und im HOI (`brevoLage`).

import { loadJson, updateJson } from '@/lib/store/local-db';

export const BREVO_SCHREIBBUDGET = 'brevo-schreibbudget';
/** Höchstens so viele schreibende Aufrufe je Stunde — zusammen mit den lesenden Läufen (60 je Lauf) klar unter 100 + Puffer je Stunde. */
export const SCHREIBEN_JE_STUNDE = 30;
const STUNDE_MS = 3600_000;

export interface SchreibBudget {
  /** Beginn des laufenden Fensters (ISO). */
  beginn: string;
  /** Genommene Plätze im Fenster. */
  anfragen: number;
  /** Abgewiesene Versuche im Fenster (Budget voll). */
  abgewiesen: number;
}

export interface SchreibBudgetSicht { grenze: number; genutzt: number; frei: number; abgewiesen: number; neuAb: string | null }

/** Rein: das Fenster zum Zeitpunkt — abgelaufen oder fehlend = leer. */
export function fensterZu(b: SchreibBudget | null | undefined, jetztMs: number): SchreibBudget | null {
  if (!b || typeof b.beginn !== 'string' || !Number.isFinite(Date.parse(b.beginn))) return null;
  if (jetztMs - Date.parse(b.beginn) >= STUNDE_MS) return null;
  return { beginn: b.beginn, anfragen: Number(b.anfragen) || 0, abgewiesen: Number(b.abgewiesen) || 0 };
}

/** Rein: einen Platz nehmen. `ok: false` → `pauseSek` bis zum Ende des Fensters. */
export function platzNehmen(b: SchreibBudget | null | undefined, jetztMs: number, grenze = SCHREIBEN_JE_STUNDE): { neu: SchreibBudget; ok: boolean; pauseSek: number } {
  const f = fensterZu(b, jetztMs) ?? { beginn: new Date(jetztMs).toISOString(), anfragen: 0, abgewiesen: 0 };
  if (f.anfragen >= grenze) {
    const pauseSek = Math.max(1, Math.ceil((Date.parse(f.beginn) + STUNDE_MS - jetztMs) / 1000));
    return { neu: { ...f, abgewiesen: f.abgewiesen + 1 }, ok: false, pauseSek };
  }
  return { neu: { ...f, anfragen: f.anfragen + 1 }, ok: true, pauseSek: 0 };
}

/** Rein: Sicht für Karte und HOI (nur Zahlen). */
export function budgetSicht(b: SchreibBudget | null | undefined, jetztMs: number, grenze = SCHREIBEN_JE_STUNDE): SchreibBudgetSicht {
  const f = fensterZu(b, jetztMs);
  return {
    grenze, genutzt: f?.anfragen ?? 0, frei: Math.max(0, grenze - (f?.anfragen ?? 0)), abgewiesen: f?.abgewiesen ?? 0,
    neuAb: f ? new Date(Date.parse(f.beginn) + STUNDE_MS).toISOString() : null,
  };
}

/** Einen Platz im gemeinsamen Fenster nehmen (in der Sperre des Bestands). */
export async function schreibPlatzNehmen(jetztMs = Date.now()): Promise<{ ok: boolean; pauseSek: number }> {
  let ergebnis = { ok: true, pauseSek: 0 };
  await updateJson<SchreibBudget | null>(BREVO_SCHREIBBUDGET, b => {
    const r = platzNehmen(b, jetztMs);
    ergebnis = { ok: r.ok, pauseSek: r.pauseSek };
    return r.neu;
  });
  return ergebnis;
}

/** Lesen für Karte/HOI — wirft nie. */
export async function schreibBudgetLesen(jetztMs = Date.now()): Promise<SchreibBudgetSicht> {
  const b = await loadJson<SchreibBudget>(BREVO_SCHREIBBUDGET).catch(() => null);
  return budgetSicht(b, jetztMs);
}
