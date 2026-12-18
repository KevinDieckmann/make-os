'use client';

// ─── Vision Control › eine Karte entscheiden (Audit 18.12.) — EIN Weg für Dock und Freigaben ──────────────────────────────────────────
// Über dieselbe Route wie die Seite Freigaben (`POST /api/manni/stapel`), aus der Sitzung, IMMER mit Stand und `per`. Liefert, wie die Karte danach
// aussieht (Endstand, Meldung, kurz „Rückgängig“ bei interner Wirkung) — nie zurück auf „offen“, wenn der Server schon entschieden hat.

import { darfRueckgaengig, entscheidKoerper, perKlickNoetig, PER_KLICK_TEXT, KARTE_RUECKNAHME_MS, type Karte, type KartenZustand, type Per } from './karte';

/** Endstand eines entschiedenen Vorschlags — `in_arbeit`/`offen` sind kein Endstand. */
export const ENDSTAND: Readonly<Record<string, KartenZustand>> = { freigegeben: 'frei', abgelehnt: 'nein', fehlgeschlagen: 'fehlgeschlagen' };

export interface Entschieden { gut: boolean; patch: Partial<Karte>; perKlick: boolean }

export async function karteEntscheiden(k: Karte, entscheidung: 'freigeben' | 'ablehnen', per: Per): Promise<Entschieden> {
  const d = await fetch('/api/manni/stapel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entscheidKoerper(k, entscheidung, per)) })
    .then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) }))
    .catch(() => ({ status: 0, ok: false, error: 'nicht erreichbar' })) as { status: number; ok?: boolean; error?: string; code?: string; nurKlick?: boolean; ergebnis?: string; vorschlag?: { status?: string } | null };
  const gut = d.status >= 200 && d.status < 300 && d.ok !== false && !d.error;
  if (gut) {
    return entscheidung === 'freigeben'
      ? { gut, perKlick: false, patch: { zustand: 'frei', meldung: d.ergebnis ?? 'Erledigt.', ...(darfRueckgaengig(k) ? { rueckgaengigBis: Date.now() + KARTE_RUECKNAHME_MS } : {}) } }
      : { gut, perKlick: false, patch: { zustand: 'nein', meldung: 'Abgelehnt.' } };
  }
  // Geld/Außen/Löschen per Wort: der Server will den Klick — Karte bleibt offen, der Knopf bekommt den Fokus.
  if (perKlickNoetig(d.status, per, d)) return { gut: false, perKlick: true, patch: { zustand: 'offen', meldung: PER_KLICK_TEXT } };
  const schon = d.status === 409 && /schon entschieden \((\w+)\)/i.exec(d.error ?? '');
  const endstand = schon ? ENDSTAND[schon[1]] : d.vorschlag?.status && d.vorschlag.status !== 'offen' ? ENDSTAND[d.vorschlag.status] ?? 'fehlgeschlagen' : undefined;
  if (schon) return { gut: false, perKlick: false, patch: { zustand: endstand ?? 'fehlgeschlagen', meldung: 'Schon entschieden.' } };
  // Freigegeben, aber das Werkzeug ist gescheitert (200 `ok: false` mit `ergebnis`): Endstand „fehlgeschlagen“ mit dem Grund.
  if (endstand) return { gut: false, perKlick: false, patch: { zustand: endstand, meldung: `Fehlgeschlagen: ${d.error ?? d.ergebnis ?? 'unbekannt'}` } };
  const veraltet = d.status === 409 && /stand|veraltet|geändert/i.test(d.error ?? '');
  return { gut: false, perKlick: false, patch: { zustand: 'offen', meldung: veraltet ? 'Die Karte hat sich inzwischen geändert — bitte prüf sie noch einmal.' : `Nicht entschieden: ${d.error ?? d.ergebnis ?? (d.status === 0 ? 'nicht erreichbar' : 'unbekannt')}` } };
}
