// ─── Prozess-Vorlage per Satz finden (22.12.; Aktion `prozess_aus_vorlage`) — rein, client-sicher ─────────────────────────────────
// „Übernimm die Vorlage V09“ / „schalte den hängenden Deal ein“: die Vorlage kommt NUR aus der Bibliothek der Kundengewinnung (V01–V18,
// lib/prozesse/kundengewinnung/bibliothek.ts) — Kennung (kg-v09), Nummer (V09, v9, 9) oder Name (unscharf über `suchPasst`). Mehrere Treffer → Rückfrage
// mit Nummer und Titel; keiner → Ablehnung. Die Übernahme selbst läuft über den vorhandenen Weg der Werkstatt (`aus-vorlage`, lib/prozesse/kundengewinnung/uebernehmen.ts).

import { KUNDENGEWINNUNG_VORLAGEN } from '@/lib/prozesse/kundengewinnung/bibliothek';
import { suchPasst } from '@/lib/text/such-norm';

export interface VorlageTreffer { id: string; nr: string; titel: string }
export type VorlageAufloesung = { ok: true; vorlage: VorlageTreffer } | { ok: false; satz: string };

const kurz = (v: { id: string; nr: string; titel: string }): VorlageTreffer => ({ id: v.id, nr: v.nr, titel: v.titel });

/** Nummer aus „V09“, „v9“, „9“, „Vorlage 9“ → „V09“ (Varianten wie „V09a“ bleiben erhalten). */
export function vorlageNummer(text: string): string | null {
  const m = /^(?:vorlage\s*)?v?\s*0*(\d{1,2})([a-z]?)$/i.exec(text.trim());
  return m ? `V${m[1].padStart(2, '0')}${m[2].toLowerCase()}` : null;
}

export function vorlageAufloesen(eingabe: unknown, liste: readonly { id: string; nr: string; titel: string; zweck?: string }[] = KUNDENGEWINNUNG_VORLAGEN): VorlageAufloesung {
  const s = String(eingabe ?? '').trim().slice(0, 120);
  if (!s) return { ok: false, satz: 'Nicht vorbereitet: nenne die Vorlage (Nummer V01–V18 oder ihren Namen) — die Liste zeigt automatik_lage.' };
  const genau = liste.find(v => v.id === s.toLowerCase());
  if (genau) return { ok: true, vorlage: kurz(genau) };
  const nr = vorlageNummer(s);
  if (nr) {
    const n = liste.find(v => v.nr.toLowerCase() === nr.toLowerCase());
    return n ? { ok: true, vorlage: kurz(n) } : { ok: false, satz: `Nicht vorbereitet: eine Vorlage ${nr} gibt es nicht — die Liste zeigt automatik_lage.` };
  }
  const titel = liste.filter(v => suchPasst([v.titel], s));
  const treffer = titel.length ? titel : liste.filter(v => suchPasst([v.titel, v.zweck], s));
  if (treffer.length === 1) return { ok: true, vorlage: kurz(treffer[0]) };
  if (treffer.length > 1) return { ok: false, satz: `Rückfrage nötig: mehrere Vorlagen passen — ${treffer.slice(0, 6).map(v => `${v.nr} ${v.titel}`).join(' · ')}. Welche (Nummer)?` };
  return { ok: false, satz: 'Nicht vorbereitet: keine Vorlage passt zu dieser Angabe — die Liste zeigt automatik_lage.' };
}
