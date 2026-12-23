// ─── Was soll ich als Nächstes im Vertrieb tun? (23.12., Manni führt den Vertrieb) — rein: Kandidaten, Punkte, Rangfolge, Karte ─────────────
// Vier Arten von Handgriffen aus dem Bestand (dieselben Rechnungen wie die Seiten: `leads`, `faellige`, Deals, Angebote), je mit einer vorbereiteten
// Karte (Eingabe für `crm_vorschlag` bzw. `followup_regel_vorbereiten` — gelegt wird erst im Werkzeug, freigegeben nur per Klick):
//   abschluss_nah         offener Deal in Angebot/Abschluss, Entscheidung in ≤ `abschlussTage` (bzw. überfällig), kein nächster Schritt in den nächsten 2 Tagen
//                         → Follow-up „Anruf: Abschluss klären“ heute
//   angebot_wartet        gestelltes Angebot ohne Reaktion seit ≥ `ANGEBOT_NACHFASSEN.nachTagen` Tagen (lib/crm/vertrieb-nachlauf.ts)
//                         → Follow-up-Regel mit Anker am Angebot (vorab freigegebener Text, Mail + Anruf)
//   heisser_lead          Lead „heiß“ (Score-Temperatur), ohne nächsten Schritt, ohne offenen Deal, ohne offenes Follow-up → Follow-up „Anruf“ heute
//   followup_ueberfaellig echtes oder virtuelles Follow-up mit Kontakt, ≥ 1 Tag überfällig → Mail: Text zum Kopieren (Vorlage) · sonst Anruf-Leitfaden
// Je Kontakt höchstens EIN Handgriff (der mit den meisten Punkten). Punkte nur aus Zahlen des Bestands — keine Schätzung, kein Modell.
// Gründe sind feste Sätze mit Kennungen und Zahlen (nie Namen); Karten-Texte sind Vorlagen.

import type { Chance } from './typen';
import type { Faellig } from './followup';
import type { LeadZeile } from './leads';
import { OFFENE_STUFEN, gesamtwert } from './pipeline';
import { ANGEBOT_NACHFASSEN, angebotNachfassStufen, type AngebotWartet } from './vertrieb-nachlauf';

/** Die Stellschrauben der Rangfolge — an EINER Stelle. */
export const NAECHSTE_AKTION = {
  /** So viele Handgriffe nennt Manni. */
  top: 3,
  /** Entscheidung in höchstens so vielen Tagen = „kurz vor Abschluss“. */
  abschlussTage: 7,
  /** Ein nächster Schritt in so vielen Tagen gilt als „schon geplant“. */
  geplantTage: 2,
  /** Grundpunkte je Art (höher = wichtiger). */
  basis: { abschluss_nah: 100, angebot_wartet: 90, heisser_lead: 80, followup_ueberfaellig: 60 },
  /** Höchstens so viele Zusatzpunkte für Wert (1 Punkt je `wertJePunkt` Euro). */
  wertMax: 30,
  wertJePunkt: 1000,
  /** Zusatzpunkte je Tag Warten bzw. Überfälligkeit (gedeckelt). */
  jeTag: { angebot: 1, followup: 3 },
  tageMax: { angebot: 20, followup: 30 },
} as const;

export type AktionArt = keyof typeof NAECHSTE_AKTION.basis;
export const AKTION_NAME: Readonly<Record<AktionArt, string>> = {
  abschluss_nah: 'Deal kurz vor Abschluss', angebot_wartet: 'Angebot wartet auf Antwort', heisser_lead: 'Heißer Lead ohne nächsten Schritt', followup_ueberfaellig: 'Follow-up überfällig',
};

/** Vorlage für die Nachfass-Mail eines überfälligen Mail-Follow-ups (Text zum Kopieren). */
export const NACHFASS_VORLAGE = {
  betreff: 'Kurze Rückfrage',
  text: 'Guten Tag,\n\nich wollte mich kurz wieder melden — passt es für Sie, wenn wir in den nächsten Tagen kurz sprechen? Nennen Sie mir gern einen Termin, der Ihnen passt.\n\nViele Grüße',
} as const;

export interface AktionKarte { werkzeug: 'crm_vorschlag' | 'followup_regel_vorbereiten'; eingabe: Record<string, unknown> }
export interface NaechsteAktion {
  art: AktionArt;
  /** Kennung des Bezugs (Deal, Angebot, Lead, Follow-up). */
  kennung: string;
  kontaktId?: string;
  dealId?: string;
  punkte: number;
  /** Fester Satz mit Kennungen und Zahlen — nie Namen. */
  grund: string;
  karte: AktionKarte;
}

export interface AktionEingang {
  heute: string;
  chancen: readonly Chance[];
  leads: readonly LeadZeile[];
  faellige: readonly Faellig[];
  angeboteWarten: readonly AngebotWartet[];
  /** Kontakte mit offenem echtem Follow-up (für „heißer Lead ohne nächsten Schritt“). */
  mitOffenemFollowup: ReadonlySet<string>;
  /** Angebote mit schon vorhandener Follow-up-Regel bzw. Karte (dann kein `angebot_wartet`). */
  angeboteMitRegel?: ReadonlySet<string>;
  /** Kontakte, die die Sicht zeigt (ohne Art. 18) — andere fallen weg. */
  kontaktFrei: (id: string | undefined) => boolean;
}

const tage = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const wertPunkte = (wert: number) => Math.min(NAECHSTE_AKTION.wertMax, Math.max(0, Math.floor(wert / NAECHSTE_AKTION.wertJePunkt)));
const offen = (c: Chance) => (OFFENE_STUFEN as readonly string[]).includes(c.stufe);

/** Alle Kandidaten mit Punkten (rein, ungekürzt — die Rangfolge macht `naechsteAktionen`). */
export function aktionsKandidaten(e: AktionEingang): NaechsteAktion[] {
  const { heute } = e;
  const raus: NaechsteAktion[] = [];
  const deals = new Map(e.chancen.map(c => [c.id, c]));

  // 1 · Deals kurz vor Abschluss
  for (const c of e.chancen) {
    if (!offen(c) || (c.stufe !== 'angebot' && c.stufe !== 'abschluss')) continue;
    const bis = c.erwartetAm;
    const nah = bis ? tage(heute, bis) <= NAECHSTE_AKTION.abschlussTage : c.stufe === 'abschluss';
    if (!nah) continue;
    const ns = c.naechsterSchritt?.datum;
    if (ns && ns >= heute && tage(heute, ns) <= NAECHSTE_AKTION.geplantTage) continue;
    const kontakt = c.kontaktIds.find(id => e.kontaktFrei(id));
    if (!kontakt) continue;
    const ueber = bis ? Math.max(0, tage(bis, heute)) : 0;
    raus.push({
      art: 'abschluss_nah', kennung: c.id, kontaktId: kontakt, dealId: c.id,
      punkte: NAECHSTE_AKTION.basis.abschluss_nah + wertPunkte(gesamtwert(c)) + Math.min(10, ueber),
      grund: `Deal ${c.id} in Stufe ${c.stufe}${bis ? ` · Entscheidung ${bis < heute ? `seit ${ueber} Tagen überfällig (${bis})` : `bis ${bis}`}` : ''} · ${ns ? `nächster Schritt erst ${ns}` : 'ohne nächsten Schritt'}`,
      karte: { werkzeug: 'crm_vorschlag', eingabe: { art: 'followup', deal: c.id, kontakt, followup_art: 'anruf', faellig: heute, text: bis ? `Abschluss klären — Entscheidung bis ${bis}` : 'Abschluss klären — Entscheidung festhalten' } },
    });
  }

  // 2 · Angebote ohne Antwort
  for (const a of e.angeboteWarten) {
    if (e.angeboteMitRegel?.has(a.angebotId) || !e.kontaktFrei(a.kontaktId)) continue;
    const d = a.dealId ? deals.get(a.dealId) : undefined;
    raus.push({
      art: 'angebot_wartet', kennung: a.angebotId, kontaktId: a.kontaktId, ...(a.dealId ? { dealId: a.dealId } : {}),
      punkte: NAECHSTE_AKTION.basis.angebot_wartet + Math.min(NAECHSTE_AKTION.tageMax.angebot, a.tage * NAECHSTE_AKTION.jeTag.angebot) + (d ? wertPunkte(gesamtwert(d)) : 0),
      grund: `Angebot ${a.nummer ?? a.angebotId} seit ${a.tage} Tagen ohne Antwort (Versand ${a.basis}, ab ${ANGEBOT_NACHFASSEN.nachTagen} Tagen nachfassen)`,
      karte: { werkzeug: 'followup_regel_vorbereiten', eingabe: { kontakt: a.kontaktId, ab: `angebot:${a.angebotId}`, stufen: angebotNachfassStufen(a.basis, heute) } },
    });
  }

  // 3 · Heiße Leads ohne nächsten Schritt
  for (const l of e.leads) {
    if (l.score.temperatur !== 'heiss' || l.ohnePerson) continue;
    if (l.status === 'kunde' || l.status === 'kein_fit' || l.status === 'ruht') continue;
    if (l.naechsterSchritt || l.deal?.offen) continue;
    const kontakt = [l.hauptKontaktId, ...l.personen.map(p => p.id)].find(id => e.kontaktFrei(id));
    if (!kontakt || e.mitOffenemFollowup.has(kontakt)) continue;
    raus.push({
      art: 'heisser_lead', kennung: l.id, kontaktId: kontakt,
      punkte: NAECHSTE_AKTION.basis.heisser_lead + Math.max(0, Math.floor((l.score.punkte - 75) / 2)),
      grund: `Lead ${l.id} heiß (Score ${l.score.punkte}) · Status ${l.status} · kein nächster Schritt, kein offener Deal`,
      karte: { werkzeug: 'crm_vorschlag', eingabe: { art: 'followup', kontakt, followup_art: 'anruf', faellig: heute, text: 'Heißen Lead anrufen — nächsten Schritt mit Datum vereinbaren' } },
    });
  }

  // 4 · Überfällige Follow-ups
  for (const f of e.faellige) {
    if (f.tageUeber < 1 || !f.kontaktId || !e.kontaktFrei(f.kontaktId)) continue;
    const mail = f.art === 'mail' || f.art === 'nachricht';
    raus.push({
      art: 'followup_ueberfaellig', kennung: f.id, kontaktId: f.kontaktId, ...(f.bezug.art === 'chance' ? { dealId: f.bezug.id } : {}),
      punkte: NAECHSTE_AKTION.basis.followup_ueberfaellig + Math.min(NAECHSTE_AKTION.tageMax.followup, f.tageUeber * NAECHSTE_AKTION.jeTag.followup) + (f.bezug.art === 'chance' ? 10 : 0),
      grund: `Follow-up ${f.id} (${f.art}) seit ${f.tageUeber} Tagen überfällig (fällig ${f.faellig})${f.bezug.art === 'chance' ? ` · Deal ${f.bezug.id}` : ''}`,
      karte: mail
        ? { werkzeug: 'crm_vorschlag', eingabe: { art: 'nachricht_entwurf', kontakt: f.kontaktId, kanal: 'mail', betreff: NACHFASS_VORLAGE.betreff, text: NACHFASS_VORLAGE.text } }
        // Der Leitfaden-Text kommt aus der Anruf-Vorbereitung (Server setzt `text`); fehlt sie, bleibt es ein Anruf-Follow-up für heute.
        : { werkzeug: 'crm_vorschlag', eingabe: { art: 'anruf_leitfaden', kontakt: f.kontaktId } },
    });
  }
  return raus;
}

/** Die `n` wertvollsten Handgriffe — je Kontakt einer, Gleichstand nach Art-Rang, dann Kennung (stabil). Rein. */
export function naechsteAktionen(e: AktionEingang, n: number = NAECHSTE_AKTION.top): NaechsteAktion[] {
  const rang = (a: AktionArt) => NAECHSTE_AKTION.basis[a];
  const sortiert = aktionsKandidaten(e).sort((a, b) => b.punkte - a.punkte || rang(b.art) - rang(a.art) || a.kennung.localeCompare(b.kennung));
  const gesehen = new Set<string>();
  const raus: NaechsteAktion[] = [];
  for (const a of sortiert) {
    const k = a.kontaktId ?? a.kennung;
    if (gesehen.has(k)) continue;
    gesehen.add(k);
    raus.push(a);
    if (raus.length >= n) break;
  }
  return raus;
}

/** Rückfall, wenn der Anruf-Leitfaden nicht rechenbar ist: ein Anruf-Follow-up heute. Rein. */
export const anrufRueckfall = (kontaktId: string, heute: string): AktionKarte => ({
  werkzeug: 'crm_vorschlag', eingabe: { art: 'followup', kontakt: kontaktId, followup_art: 'anruf', faellig: heute, text: 'Überfälliges Follow-up: anrufen und nächsten Schritt festhalten' },
});

