// ─── Manni: Angebot als Folge — Entwurf → stellen → senden (19.12., Paket „Kette“) ───────────────────────────────────────────────────
// „Ich brauche ein Angebot für … und schick es raus“ sind drei Wirkungen — und drei Klicks. Diese Datei macht daraus EINE Folge von Karten:
//   1. Karte `crm_vorschlag` Art `angebot_entwurf` (wie bisher). Neu: das optionale Feld `danach: 'stellen' | 'senden'` — NUR, wenn die Person
//      das beim Vorbereiten ausdrücklich gewollt hat. Die Karte sagt sichtbar, was nach dem Ja folgt.
//   2. Nach dem Ja auf den Entwurf legt die Stapel-Art „crm“ die Karte „Angebot stellen“ (Aktion `angebot_stellen`, Klasse außen, mit Stand).
//   3. Nach dem Ja DARAUF (und nur bei `danach: 'senden'`) legt die Stapel-Art „manni“ die Karte zum Versenden.
// Vorbild: `rechnung_entwurf` mit `stellen: true` (lib/manni/aktion-werkzeug.ts). Eiserne Regeln:
//   · Diese Datei führt NICHTS aus — sie legt nur Karten über das vorhandene Werkzeug `aktion_vorbereiten` (Stand, Betrag, Empfänger an der Karte,
//     Rechteklasse außen: nur der Klick der Person in ihrer eigenen Sitzung, nie per Wort, nie über einen Kanal).
//   · Ohne Wunsch keine Folgekarte; ohne Ja auf die Karte davor keine Folgekarte.
//   · Stand im Gespräch Text Dritter, tragen auch die Folgekarten „Prüfen ·“.
//   · Scheitert das Vorbereiten einer Folgekarte, bleibt das Ja davor gültig — der Ergebnis-Satz nennt den Grund.
//
// VERSANDWEG AN EINER STELLE: `angebotSendenKarte` unten. Wer einen weiteren Weg baut (Postfach der Gesellschaft: lib/manni/angebot-versandweg.ts,
// `belegMailVorbereiten` in lib/manni/mail-neu.ts), erweitert NUR diese Funktion.

import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';

export const ANGEBOT_DANACH = ['stellen', 'senden'] as const;
export type AngebotDanach = typeof ANGEBOT_DANACH[number];

/** Das Feld `danach` prüfen (rein): fehlt → keine Folge; unbekannt → abgelehnt mit Satz (nie still etwas anderes). */
export function danachAus(v: unknown): { ok: true; danach?: AngebotDanach } | { ok: false; fehler: string } {
  if (v === undefined || v === null || v === '') return { ok: true };
  if ((ANGEBOT_DANACH as readonly unknown[]).includes(v)) return { ok: true, danach: v as AngebotDanach };
  return { ok: false, fehler: `Fehlgeschlagen: danach ist ${ANGEBOT_DANACH.join(' oder ')} — oder fehlt ganz (dann bleibt es beim Entwurf).` };
}

/** Der Satz an der Entwurfs-Karte: was nach dem Ja folgt (rein). */
export function danachSatz(d: AngebotDanach | undefined): string {
  if (d === 'stellen') return 'bleibt Entwurf — nach deinem Ja liegt die Karte „Angebot stellen“ bereit (eigener Klick), versendet wird damit nichts';
  if (d === 'senden') return 'bleibt Entwurf — nach deinem Ja liegt die Karte „Angebot stellen“ bereit, nach dem Ja darauf die Karte „Angebot versenden“ (jede ein eigener Klick)';
  return 'bleibt Entwurf — stellen und versenden sind eigene Klicks';
}

type Vorbereiten = (input: Record<string, unknown>, origin: string, person?: string, kontext?: { zoe?: { fremdGelesen?: boolean }; sicht?: 'privat' | 'business' }) => Promise<WerkzeugRueckgabe>;

/** Eine Karte über `aktion_vorbereiten` legen — dieselben Prüfungen wie im Gespräch (Haushalt, Stand, Betrag/Empfänger aus dem Bestand). */
async function karte(aktion: string, felder: Record<string, unknown>, begruendung: string, person: string, fremd: boolean): Promise<{ ok: true } | { ok: false; grund: string }> {
  const { AKTION_WERKZEUGE, AKTION_WERKZEUG } = await import('./aktion-werkzeug');
  const lauf = AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf as Vorbereiten;
  const r = await lauf({ aktion, felder, begruendung }, '', person, fremd ? { zoe: { fremdGelesen: true } } : undefined);
  if (typeof r !== 'string' && r.art === 'braucht_freigabe') return { ok: true };
  return { ok: false, grund: (typeof r === 'string' ? r : r.meldung).slice(0, 220) };
}

/**
 * DER Entscheid über den Versandweg der Folgekarte „Angebot versenden“ — die EINE Stelle (siehe Kopf):
 *   · Postfach der Gesellschaft, sobald es den Weg gibt (`belegMailVorbereiten` in lib/manni/mail-neu.ts) und GENAU eines angebunden ist;
 *   · mehrere Postfächer, nur Gmail oder gar kein Weg → KEINE Karte, der Satz nennt den Grund (die Person wählt bzw. richtet ein);
 *   · sonst die vorhandene Aktion `angebot_senden` (Brevo, wie „Senden“ am Angebot).
 * Legt höchstens EINE Karte, sendet nichts.
 */
export async function angebotSendenKarte(o: { angebotId: string; gesellschaft?: string; person: string; fremd?: boolean }): Promise<{ ok: true; ueber: 'postfach' | 'brevo' } | { ok: false; grund: string }> {
  const fremd = o.fremd === true;
  let weg: Awaited<ReturnType<typeof import('./angebot-versandweg').angebotVersandwegFuer>> | null = null;
  if (o.gesellschaft) { try { weg = await (await import('./angebot-versandweg')).angebotVersandwegFuer(o.person, o.gesellschaft); } catch { weg = null; } }
  if (weg?.weg === 'postfach') {
    // Der Weg über das Postfach der Gesellschaft gehört dem Versand-Paket — gibt es seine Karte schon, wird sie genommen (sonst wie bisher).
    const m = await import('./mail-neu') as unknown as { belegMailVorbereiten?: (person: string, beleg: { art: 'angebot'; id: string }, opt?: { postfach?: string; fremd?: boolean }) => Promise<{ ok: true } | { ok: false; fehler: string }> };
    if (typeof m.belegMailVorbereiten === 'function') {
      const r = await m.belegMailVorbereiten(o.person, { art: 'angebot', id: o.angebotId }, { postfach: weg.postfach.id, fremd });
      return r.ok ? { ok: true, ueber: 'postfach' } : { ok: false, grund: String(r.fehler).slice(0, 220) };
    }
  }
  if (weg && (weg.weg === 'postfach-wahl' || weg.weg === 'gmail-entwurf' || weg.weg === 'keiner')) return { ok: false, grund: weg.satz.slice(0, 260) };
  const r = await karte('angebot_senden', { id: o.angebotId }, 'Folgt auf das eben gestellte Angebot (so gewünscht).', o.person, fremd);
  return r.ok ? { ok: true, ueber: 'brevo' } : r;
}

/** Nach dem Ja auf den ENTWURF: die Karte „Angebot stellen“ dazulegen. Liefert den Zusatz für den Ergebnis-Satz; wirft nie. */
export async function folgeNachEntwurf(o: { angebotId: string; danach: AngebotDanach; person: string; fremd?: boolean }): Promise<string> {
  try {
    const r = await karte('angebot_stellen', { id: o.angebotId, ...(o.danach === 'senden' ? { danach: 'senden' } : {}) }, 'Folgt auf den eben gespeicherten Angebots-Entwurf (so gewünscht).', o.person, o.fremd === true);
    return r.ok ? ' · Die Karte „Angebot stellen“ liegt jetzt bereit (eigener Klick).' : ` · Die Karte zum Stellen konnte nicht vorbereitet werden: ${r.grund} — bitte den Entwurf prüfen.`;
  } catch { return ' · Die Karte zum Stellen konnte nicht vorbereitet werden — bitte den Entwurf prüfen.'; }
}

/** Nach dem Ja auf „Angebot STELLEN“ (nur mit dem Wunsch `danach: 'senden'`): die Karte zum Versenden dazulegen. Wirft nie. */
export async function folgeNachStellen(o: { angebotId: string; person: string; fremd?: boolean }): Promise<string> {
  try {
    // Nur ein GESTELLTES Angebot — und seine Gesellschaft für den Versandweg (aus dem Bestand, nie aus der Karte).
    const { ladeCrm } = await import('@/lib/crm/speicher');
    const a = ((await ladeCrm()).angebote ?? []).find(x => x.id === o.angebotId);
    if (!a || a.status !== 'gestellt') return ' · Keine Karte zum Versenden: das Angebot ist nicht (mehr) gestellt.';
    const r = await angebotSendenKarte({ angebotId: a.id, gesellschaft: a.gesellschaft, person: o.person, ...(o.fremd ? { fremd: true } : {}) });
    return r.ok ? ` · Die Karte „Angebot versenden“ liegt jetzt bereit (eigener Klick${r.ueber === 'postfach' ? ', aus dem Postfach der Gesellschaft' : ''}).` : ` · Keine Karte zum Versenden: ${r.grund}`;
  } catch { return ' · Die Karte zum Versenden konnte nicht vorbereitet werden — bitte am Angebot senden.'; }
}

/**
 * Empfänger eines ENTWURFS für die Karte „Angebot stellen“ — nur Anzeige. Ein Entwurf trägt noch keinen `empfaenger` (den schreibt erst das Stellen aus
 * Kontakt und Firma); ohne ihn legte Manni für KEINEN Entwurf eine Karte zum Stellen. Hier kommt derselbe Empfänger, den die Route beim Stellen nimmt
 * (`empfaengerAus`: Kontakt + Firma des Entwurfs) — gelesen über die EINE Sicht (`crmSicht`: Art. 18 fehlt, also bleibt es dann bei „Empfänger fehlt“).
 * Ändert nichts am Bestand; ein gestelltes Angebot bzw. ein Entwurf mit Empfänger bleibt, wie er ist.
 */
export async function mitEntwurfsEmpfaenger(eintrag: Record<string, unknown>, person: string): Promise<Record<string, unknown>> {
  if (eintrag.empfaenger || eintrag.status !== 'entwurf') return eintrag;
  try {
    const s = await (await import('./crm-sicht')).crmSicht(person);
    if (!s) return eintrag;
    const k = typeof eintrag.kontaktId === 'string' ? s.kontakt(eintrag.kontaktId) : undefined;
    const f = typeof eintrag.firmaId === 'string' ? s.crm.firmen.find(x => x.id === eintrag.firmaId) : undefined;
    if (!k && !f) return eintrag;
    const { empfaengerAus } = await import('@/lib/crm/angebot-dokument');
    const e = empfaengerAus(k, f);
    return e.name || e.firma ? { ...eintrag, empfaenger: { name: e.name, ...(e.firma ? { firma: e.firma } : {}) } } : eintrag;
  } catch { return eintrag; }
}
