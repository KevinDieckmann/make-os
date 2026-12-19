// ─── Markttraktion — Muster aus den letzten Gesprächen lesen (Server, 19.12.) ───────────────────────────────────────────────────────
// Liest über die EINE CRM-Sicht von Manni (lib/manni/crm-sicht.ts: nur Haushalt des Inhabers, Art. 18 fehlt ganz, fremde private Notizen weg),
// zählt ohne Modell (lib/crm/gespraeche-muster.ts) und macht — wenn die KI frei ist — EINEN Aufruf für die Synthese:
//   · Vorverdichtung je Gespräch OHNE Modell (die vorhandenen Felder Bedarf · Signale · Erkenntnisse, sonst ein kurzer Auszug der Notiz),
//   · Namen von Personen und Firmen, Adressen und Nummern vorher herausgenommen (`namenEntferner`), die Auszüge stehen in `fremd()`,
//   · KI-Tor mit Kategorie `crm`, im Namen der fragenden Person; gesperrt/ohne Guthaben → nur die gezählten Muster (kein Fehlschlag).
// Die Antwort des Modells wird gesäubert (`syntheseSaeubern`: nur kurze Sätze, keine Namen, keine Preise) — und bleibt trotzdem abgeleitet aus
// Text Dritter: der Aufrufer kapselt sie (lib/manni/kampagne-aus-gespraechen-server.ts).

import { auszuege, gespraecheSammeln, GESPRAECHE_MAX, GESPRAECHE_VORGABE, musterZaehlen, namenEntferner, syntheseSaeubern, type GespraechKurz, type GespraechsMuster, type MusterSynthese } from './gespraeche-muster';

export interface MusterErgebnis {
  muster: GespraechsMuster;
  gespraeche: GespraechKurz[];
  synthese: MusterSynthese | null;
  /** Warum es keine Synthese gibt (KI gesperrt, kein Text, Antwort nicht lesbar) — ein Satz ohne Inhalte. */
  ohneSynthese?: string;
  eingeschraenkt: number;
  ohneText: number;
  nichtImAuszug: number;
}

const SYSTEM = [
  'Du wertest kurze, anonymisierte Auszüge aus Vertriebsgesprächen eines Unternehmens aus. Personen heißen „Person 1“, „[K3]“, Firmen „[F2]“ — nenne NIE einen Namen, auch keinen Platzhalter.',
  'Finde MUSTER über mehrere Gespräche hinweg, in eigenen kurzen Formulierungen (je höchstens 20 Wörter), keine Zitate.',
  'Nenne KEINE Preise, Beträge, Rabatte oder Prozente — Angebote benennst du nur dem Inhalt nach („Einstieg ohne lange Laufzeit“).',
  'Antworte nur als JSON: {"bedarfe": [..], "einwaende": [..], "kaufsignale": [..], "segmente": [..], "angebotsIdeen": [..]} — je Liste höchstens 6 Einträge, häufigstes zuerst; leere Liste, wenn die Auszüge nichts hergeben.',
].join('\n');

/**
 * Die Muster der letzten `n` Gespräche für eine Person. `null` = kein Zugang (kein Konto im Haushalt des Inhabers).
 * `ohneKi: true` zählt nur (für Tests und für den Weg ohne Synthese).
 */
export async function gespraecheMusterFuer(person: string | undefined, o: { n?: number; ohneKi?: boolean } = {}): Promise<MusterErgebnis | null> {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  const s = await crmSicht(person);
  if (!s) return null;
  const n = Number.isInteger(o.n) ? Math.min(GESPRAECHE_MAX, Math.max(1, Number(o.n))) : GESPRAECHE_VORGABE;
  const firmen = s.crm.firmen.filter(f => !(f as { geloeschtAm?: string }).geloeschtAm);
  const gespraeche = gespraecheSammeln(s.kontakte, s.heute, n);
  const muster = musterZaehlen(gespraeche, { kontakte: s.kontakte, firmen, leistungen: s.crm.leistungen ?? [] });
  const ohneNamen = namenEntferner(s.kontakte, firmen);
  const a = auszuege(gespraeche, ohneNamen);
  const basis = { muster, gespraeche, eingeschraenkt: s.eingeschraenkt.size, ohneText: a.ohneText, nichtImAuszug: a.nichtImAuszug };
  if (o.ohneKi) return { ...basis, synthese: null, ohneSynthese: 'Nur gezählt (ohne Modell).' };
  if (a.zeilen.length < 3) return { ...basis, synthese: null, ohneSynthese: 'Zu wenige Gespräche mit Notiz für eine Auswertung im Wortlaut — es bleiben die gezählten Muster.' };
  const { askText, extractJson, fremd, FREMD_REGEL, kiGesperrt, kiSperrText } = await import('@/lib/anthropic');
  const { MODEL_BY_TIER } = await import('@/lib/agent-config');
  // EIN Aufruf: die Synthese über alle Auszüge (das größere Modell der Stufe „ausgewogen“; die Vorverdichtung brauchte keins).
  const r = await askText({
    system: `${FREMD_REGEL}\n${SYSTEM}`,
    user: fremd('markttraktion', a.zeilen.join('\n')),
    maxTokens: 1800, timeoutMs: 75_000, retries: 1, effort: 'medium', model: MODEL_BY_TIER.ausgewogen, zweck: 'gespraeche-muster',
    ki: { lauf: 'gespraech', person: s.person, kategorien: ['crm'], anzahl: a.zeilen.length },
  });
  if (!r.ok) return { ...basis, synthese: null, ohneSynthese: kiGesperrt(r) ? kiSperrText(r) : 'Die Auswertung im Wortlaut ist gerade nicht verfügbar — es bleiben die gezählten Muster.' };
  const synthese = syntheseSaeubern(extractJson<Record<string, unknown>>(r.text), ohneNamen);
  return synthese ? { ...basis, synthese } : { ...basis, synthese: null, ohneSynthese: 'Die Auswertung im Wortlaut war nicht lesbar — es bleiben die gezählten Muster.' };
}
