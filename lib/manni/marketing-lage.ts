// ─── Marketing, Netzwerken, Events — reine Rechnungen für Manni (18.12., Vision Control, Paket A3) ─────────────────────────────────────────
// Rein und getestet (tests/manni-marketing-a3.test.ts). Genutzt vom Werkzeug `netzwerk_lage` (lib/manni/marketing-werkzeuge.ts) und von den Ablauf-Arten
// netzwerk-runde · event-vorbereiten · event-nachbereiten (lib/ablauf/arten/). Alles hier liefert NUR Kennungen, Zahlen, Zustände und Tage — nie Namen,
// Titel, Notizen oder Text Dritter (VISION_CONTROL_BAU.md › 4): die Inhalte sieht die Person auf der Bühne.
// Die Pflege-Regel ist DIESELBE wie „Wer ist heute dran?“ › Pflege (lib/crm/heute.ts, Abschnitt 5): Kreis A/B oder Multiplikator, Takt aus den Stammdaten
// (`taktVon`) bzw. `KREIS_TAKT`, Basis `kadenzBasis` (nie vor Import/Anlage) — keine zweite Rechnung.

import { KREIS_TAKT, type Kontakt } from '@/lib/make-one/crm';
import type { Beitrag, Event, Kampagne, Teilnahme, Wertelisten } from '@/lib/crm/typen';
import { kadenzBasis, taktVon } from '@/lib/crm/followup';
import { haeltBeziehung } from '@/lib/crm/team';
import { istBesuch } from '@/lib/crm/besuche-form';

const TAG_MS = 864e5;
const tage = (von: string, bis: string): number => Math.round((Date.parse(`${bis.slice(0, 10)}T12:00:00Z`) - Date.parse(`${von.slice(0, 10)}T12:00:00Z`)) / TAG_MS);
const plusTage = (tag: string, n: number): string => new Date(Date.parse(`${tag}T12:00:00Z`) + n * TAG_MS).toISOString().slice(0, 10);
const da = (x: object) => !(x as { geloeschtAm?: string }).geloeschtAm;
const KREIS_GEWICHT: Record<string, number> = { A: 3, B: 2, C: 1, D: 1 };

/** Ein Kontakt, dessen Pflege fällig ist — nur Kennung, Kreis, Tage, Takt, Rang. */
export interface PflegeKandidat { kontaktId: string; kreis: string; seit: number | null; takt: number; rang: number; multiplikator?: true }

/**
 * Wer ist lange nicht kontaktiert? Kreis A/B oder Multiplikator, Takt überschritten (oder noch nie ein Kontakt vermerkt), Beziehung hält die Person
 * (oder „beide“). Eingeschränkte (Art. 18) fehlen schon in der Sicht; Werbesperre schließt Pflege nicht aus (Beziehung halten ist keine Werbung).
 * Rang wie „Wer ist heute dran?“: Tage ÷ Takt × Kreis-Gewicht; Gleichstand nach Kennung (stabil).
 */
export function pflegeKandidaten(kontakte: readonly Kontakt[], wertelisten: Wertelisten | undefined, heute: string, person: string | null, n = 20): PflegeKandidat[] {
  const raus: PflegeKandidat[] = [];
  for (const k of kontakte) {
    if (k.kreis !== 'A' && k.kreis !== 'B' && k.lebensphase !== 'multiplikator') continue;
    if (person) { const h = haeltBeziehung(k); if (h !== person && h !== 'beide') continue; }
    const takt = taktVon(k, wertelisten) ?? KREIS_TAKT[k.kreis ?? 'B'];
    const basis = kadenzBasis(k, heute);
    const seit = basis ? tage(basis, heute) : null;
    if (seit !== null && seit < takt) continue;
    const rang = Math.round((seit === null ? 2 : seit / takt) * 10 * (KREIS_GEWICHT[k.kreis ?? 'B'] ?? 1));
    raus.push({ kontaktId: k.id, kreis: k.kreis ?? '–', seit, takt, rang, ...(k.lebensphase === 'multiplikator' ? { multiplikator: true as const } : {}) });
  }
  return raus.sort((a, b) => b.rang - a.rang || a.kontaktId.localeCompare(b.kontaktId)).slice(0, Math.max(0, n));
}

/** Gäste eines Events nach Status gezählt (ohne Namen). */
export interface GaesteZahlen { vorgemerkt: number; eingeladen: number; zugesagt: number; abgesagt: number; da: number; no_show: number; nachzufassen: number }
export function gaesteZahlen(eventId: string, teilnahmen: readonly Teilnahme[]): GaesteZahlen {
  const z: GaesteZahlen = { vorgemerkt: 0, eingeladen: 0, zugesagt: 0, abgesagt: 0, da: 0, no_show: 0, nachzufassen: 0 };
  for (const t of teilnahmen) {
    if (t.eventId !== eventId || !da(t)) continue;
    if (t.status in z) z[t.status as keyof GaesteZahlen] += 1;
    if (t.status === 'da' && !t.followUpAm && !t.nachfassenVerzichtet) z.nachzufassen += 1;
  }
  return z;
}

export interface EventKurz { eventId: string; datum: string; status: Event['status']; besuch: boolean; inTagen: number; kapazitaet?: number; gaeste: GaesteZahlen; offenePunkte: number; faelligePunkte: number }

/** Anstehende Events (heute bis +`tage`), nicht abgesagt — mit Anmeldestand und offenen Checklisten-Punkten (fällig = Vorlauf erreicht). */
export function eventsAnstehend(events: readonly Event[], teilnahmen: readonly Teilnahme[], heute: string, tageVoraus = 45): EventKurz[] {
  const bis = plusTage(heute, tageVoraus);
  return events
    .filter(e => da(e) && e.status !== 'abgesagt' && e.status !== 'durchgefuehrt' && e.datum >= heute && e.datum <= bis)
    .sort((a, b) => a.datum.localeCompare(b.datum) || a.id.localeCompare(b.id))
    .map(e => eventKurz(e, teilnahmen, heute));
}

export function eventKurz(e: Event, teilnahmen: readonly Teilnahme[], heute: string): EventKurz {
  const offen = (e.checkliste ?? []).filter(p => !p.erledigt);
  const inTagen = tage(heute, e.datum);
  return {
    eventId: e.id, datum: e.datum, status: e.status, besuch: istBesuch(e), inTagen,
    ...(e.kapazitaet ? { kapazitaet: e.kapazitaet } : {}),
    gaeste: gaesteZahlen(e.id, teilnahmen), offenePunkte: offen.length, faelligePunkte: offen.filter(p => inTagen <= p.tageVorher).length,
  };
}

/** Nachzubereiten: vergangene Events (≤ `tageZurueck`) mit Gästen, die da waren und noch nicht nachgefasst sind. */
export function eventsNachzubereiten(events: readonly Event[], teilnahmen: readonly Teilnahme[], heute: string, tageZurueck = 30): EventKurz[] {
  const ab = plusTage(heute, -tageZurueck);
  return events
    .filter(e => da(e) && e.status !== 'abgesagt' && e.datum < heute && e.datum >= ab)
    .map(e => eventKurz(e, teilnahmen, heute))
    .filter(e => e.gaeste.nachzufassen > 0)
    .sort((a, b) => b.datum.localeCompare(a.datum) || a.eventId.localeCompare(b.eventId));
}

export interface BeitragKurz { beitragId: string; datum?: string; kanal: string; status: Beitrag['status']; ueberfaellig: boolean }

/** Redaktionsplan: nicht veröffentlichte Beiträge mit Datum bis +`tage` (überfällige zuerst) und die Zahl der Ideen ohne Datum. */
export function redaktionsplan(beitraege: readonly Beitrag[], heute: string, tageVoraus = 28): { geplant: BeitragKurz[]; ohneDatum: number; veroeffentlicht30: number } {
  const bis = plusTage(heute, tageVoraus);
  const vor30 = plusTage(heute, -30);
  const offen = beitraege.filter(b => da(b) && b.status !== 'veroeffentlicht');
  const geplant = offen.filter(b => b.datum && b.datum <= bis)
    .sort((a, b) => (a.datum ?? '').localeCompare(b.datum ?? '') || a.id.localeCompare(b.id))
    .map(b => ({ beitragId: b.id, datum: b.datum, kanal: b.kanal, status: b.status, ueberfaellig: (b.datum ?? '') < heute }));
  return { geplant, ohneDatum: offen.filter(b => !b.datum).length, veroeffentlicht30: beitraege.filter(b => da(b) && b.status === 'veroeffentlicht' && (b.datum ?? '') >= vor30 && (b.datum ?? '') <= heute).length };
}

export interface KampagneKurz { kampagneId: string; status: Kampagne['status']; kanal: Kampagne['kanal']; kontakte: number; ergebnisse: number; schritteOffen: number; ende?: string }
/** Aktive Kampagnen (und Entwürfe) — nur Zahlen. */
export function kampagnenKurz(kampagnen: readonly Kampagne[]): KampagneKurz[] {
  return kampagnen.filter(k => da(k) && (k.status === 'aktiv' || k.status === 'entwurf'))
    .sort((a, b) => (a.status === b.status ? a.id.localeCompare(b.id) : a.status === 'aktiv' ? -1 : 1))
    .map(k => ({ kampagneId: k.id, status: k.status, kanal: k.kanal, kontakte: (k.kontaktIds ?? []).length, ergebnisse: (k.ergebnisse ?? []).length, schritteOffen: (k.schritte ?? []).filter(s => !s.erledigt).length, ...(k.ende ? { ende: k.ende } : {}) }));
}

const g = (z: GaesteZahlen) => `zugesagt ${z.zugesagt} · eingeladen ${z.eingeladen} · vorgemerkt ${z.vorgemerkt} · abgesagt ${z.abgesagt}`;
export const eventZeile = (e: EventKurz): string =>
  `event=${e.eventId} · ${e.datum} (in ${e.inTagen} Tagen) · ${e.besuch ? 'besucht' : 'eigen'} · Status ${e.status} · ${g(e.gaeste)}${e.kapazitaet ? ` · Plätze ${e.kapazitaet}` : ''} · Checkliste offen ${e.offenePunkte} (fällig ${e.faelligePunkte})`;
export const nachbereitenZeile = (e: EventKurz): string => `event=${e.eventId} · ${e.datum} · da ${e.gaeste.da} · noch nachzufassen ${e.gaeste.nachzufassen}`;
export const pflegeZeile = (p: PflegeKandidat): string =>
  `kontakt=${p.kontaktId} · Kreis ${p.kreis}${p.multiplikator ? ' · Multiplikator' : ''} · ${p.seit === null ? 'noch kein Kontakt vermerkt' : `${p.seit} Tage still`} (Takt ${p.takt})`;
export const beitragZeile = (b: BeitragKurz): string => `beitrag=${b.beitragId} · ${b.datum ?? 'ohne Datum'}${b.ueberfaellig ? ' (überfällig)' : ''} · ${b.kanal} · ${b.status}`;
export const kampagneZeile = (k: KampagneKurz): string =>
  `kampagne=${k.kampagneId} · ${k.status} · Kanal ${k.kanal} · ${k.kontakte} Kontakte · ${k.ergebnisse} Ergebnisse · ${k.schritteOffen} Schritte offen${k.ende ? ` · bis ${k.ende}` : ''}`;

// ── Kalt-Mails heute (23.12.; „Wie viele Kaltmails sind heute noch drin?“) ──────────────────────────────────────────────────────────────
// Nur Zahlen: gesendet heute je Kampagne mit Kalt-Freigabe und gesamt gegen die Tagesgrenzen der Motor-Einstellungen (KALT_TAGESGRENZEN,
// `kaltJeKampagneVon`/`kaltGesamtVon`). Die Zähler schreibt allein der Versand des Kampagnen-Motors (`tage[<tag>|kalt|<kampagne>]`, `…|kalt|*`).

export interface KaltStand { gesamt: { gesendet: number; grenze: number; rest: number }; kampagnen: { id: string; gesendet: number; grenze: number; rest: number }[] }

/** Kalt-Zähler von heute. `kalt` = Kennungen der Kampagnen mit Kalt-Freigabe (nicht zurückgenommen). Rein. */
export function kaltStand(e: { tage: Readonly<Record<string, number>>; heute: string; jeKampagne: number; gesamt: number; kalt: readonly string[] }): KaltStand {
  const n = (s: string) => (Number.isInteger(e.tage[s]) ? e.tage[s] : 0);
  const g = n(`${e.heute}|kalt|*`);
  const gesamtRest = Math.max(0, e.gesamt - g);
  return {
    gesamt: { gesendet: g, grenze: e.gesamt, rest: gesamtRest },
    kampagnen: [...new Set(e.kalt)].sort().map(id => { const x = n(`${e.heute}|kalt|${id}`); return { id, gesendet: x, grenze: e.jeKampagne, rest: Math.min(gesamtRest, Math.max(0, e.jeKampagne - x)) }; }),
  };
}

/** Der Text dazu — nur Kennungen und Zahlen. Rein. */
export function kaltStandText(s: KaltStand, heute: string): string {
  return [
    `KALT-MAILS HEUTE (${heute}) — nur Zahlen. Gesamt: ${s.gesamt.gesendet} von ${s.gesamt.grenze} gesendet · noch ${s.gesamt.rest} möglich.`,
    s.kampagnen.length ? `Je Kampagne (Grenze ${s.kampagnen[0].grenze} je Tag): ${s.kampagnen.map(k => `kampagne=${k.id}: ${k.gesendet} gesendet · noch ${k.rest}`).join(' · ')}` : 'Keine Kampagne mit Kalt-Freigabe.',
    'Gesendet wird nur werktags 8–18 Uhr; die Grenze je Postfach gilt zusätzlich. Grenzen ändern: Kampagnen-Einstellungen (Inhaber).',
  ].join('\n');
}
