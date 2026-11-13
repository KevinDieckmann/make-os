// ─── Heads im Kennzahlen-Modus — wenn Brevo das CRM führt (rein, getestet; Paket B, 13.11.) ──────────────────────────────────────
// Kevin 13.11.: „Die Heads Sales, Marketing und Event arbeiten nur noch mit Kennzahlen — bei Rot oder Gelb schlagen sie eine Verbesserung
// vor, angenommen wird daraus per Klick eine Maßnahme. Die Heads sehen nie Personen.“ Unter dem Schalter `crmQuelle = brevo` ersetzt dieser
// Modus JEDEN Modus der drei Heads (lib/heads/lauf.ts `kennzahlenLauf`):
//   · Datenpaket: NUR die Kennzahlen der eigenen Welt aus dem Traktions-Index (Kennung, Name, Wert, Anzeige, Ampel, Schwellen) und je
//     Kennzahl die Zahl offener Maßnahmen — nie Details (die können Namen tragen), nie Kontakte, Deals, Mandate, Events, Notizen.
//   · Grundlauf: je roter/gelber Kennzahl OHNE offene Maßnahme EIN Vorschlag „<Kennzahl> verbessern“ (Art `kennzahl_verbessern`), Text und
//     Marke wie „Verbesserung planen“ (lib/brevo/massnahme.ts) — angenommen wird daraus eine Aufgabe im Bereich Business mit derselben Marke.
//   · Prüfer: streicht jeden Vorschlag mit Bezug auf Personen oder Kennungen (Kontakt, Deal, Mandat, Event), mit Entwurf, Kampagne, Inhalt,
//     fremder Art oder unbekannter Kennzahl, und jeden Text mit Mail-Adresse, Telefonnummer oder Kontakt-Kennung.
// Kein Modellaufruf: aus Zahlen allein plant das Regelwerk (wie der Modus „netzwerk“). Ohne Schalter läuft kein Wort davon.

import type { Antwort, Pruefung, Vorschlag } from './pruefer';
import type { HeadId } from './prompt';
import type { Ampel, IndexErgebnis } from '@/lib/kennzahlen/kern';
import { massnahmeText, massnahmeTitel, verbesserbar, type MassnahmeKennzahl } from '@/lib/brevo/massnahme';

/** Die Art eines Kennzahlen-Vorschlags — angenommen = Aufgabe mit Marke `[kennzahl:<id>]` (app/api/heads/[head]). */
export const KENNZAHL_ART = 'kennzahl_verbessern';
/** Riegel und Modus-Name im Bericht — EIN Lauf je Head, egal welcher Modus ausgelöst wurde. */
export const KENNZAHLEN_MODUS = 'kennzahlen';

export interface KennzahlKurz {
  id: string; label: string; wert: number | null; anzeige: string | null; ampel: Ampel;
  gruen: number; rot: number; richtung: string; einheit: string; massnahmen_offen: number;
}
export interface KennzahlenPaket {
  meta: { head: HeadId; modus: typeof KENNZAHLEN_MODUS; heute: string; quelle: 'brevo'; stand: string | null };
  welt: { score: number | null; abdeckung: number } | null;
  kennzahlen: KennzahlKurz[];
}

/** Das Datenpaket — nur Zahlen der eigenen Welt (Säule = Head). */
export function kennzahlenPaket(head: HeadId, index: Pick<IndexErgebnis, 'saeulen'>, massnahmen: Record<string, number>, heute: string, stand?: string | null): KennzahlenPaket {
  const s = index.saeulen.find(x => x.id === head);
  return {
    meta: { head, modus: KENNZAHLEN_MODUS, heute, quelle: 'brevo', stand: stand ?? null },
    welt: s ? { score: s.score, abdeckung: s.abdeckung } : null,
    kennzahlen: (s?.kennzahlen ?? []).map(k => ({
      id: k.id, label: k.label, wert: k.wert, anzeige: k.anzeige, ampel: k.ampel, gruen: k.gruen, rot: k.rot,
      richtung: String(k.richtung), einheit: String(k.einheit), massnahmen_offen: massnahmen[k.id] ?? 0,
    })),
  };
}

const leer = (): Pick<Vorschlag, 'kontakt_id' | 'chance_id' | 'mandat_id' | 'event_id' | 'frist' | 'entwurf' | 'kampagne'> =>
  ({ kontakt_id: null, chance_id: null, mandat_id: null, event_id: null, frist: null, entwurf: null, kampagne: null });

/** Die Kennzahl, die ein Vorschlag verbessern will (setzt nur der Code). */
export type KennzahlVorschlag = Vorschlag & { kennzahl: MassnahmeKennzahl };

/** Grundlauf: je roter/gelber Kennzahl ohne offene Maßnahme ein Vorschlag. Rot zuerst. */
export function kennzahlenGrundlauf(p: KennzahlenPaket): Antwort {
  const vs: KennzahlVorschlag[] = [];
  const befunde: Antwort['befunde'] = [];
  p.kennzahlen.forEach((k, i) => {
    if (!verbesserbar(k.ampel)) return;
    const kz: MassnahmeKennzahl = { id: k.id, label: k.label, ampel: k.ampel, anzeige: k.anzeige };
    if (k.massnahmen_offen > 0) { befunde.push({ titel: `${k.label}: Maßnahme läuft`, text: `${k.label} steht auf ${k.ampel === 'rot' ? 'Rot' : 'Gelb'} — ${k.massnahmen_offen} offen geplant.`, quelle: [`kennzahlen[${i}]`] }); return; }
    vs.push({ ...leer(), art: KENNZAHL_ART, titel: massnahmeTitel(k.label), begruendung: massnahmeText(kz), dedup_schluessel: `kennzahl:${k.id}`, quelle: [`kennzahlen[${i}]`], prioritaet: k.ampel === 'rot' ? 'hoch' : 'mittel', herkunft: 'regelwerk', kennzahl: kz });
  });
  vs.sort((a, b) => (a.prioritaet === b.prioritaet ? 0 : a.prioritaet === 'hoch' ? -1 : 1));
  const rot = p.kennzahlen.filter(k => k.ampel === 'rot').length, gelb = p.kennzahlen.filter(k => k.ampel === 'gelb').length;
  const zusammenfassung = !p.kennzahlen.length ? 'Noch keine Kennzahlen aus Brevo.'
    : !rot && !gelb ? 'Alle Kennzahlen im grünen Bereich.'
    : `${rot} rot, ${gelb} gelb — ${vs.length ? `${vs.length} Verbesserung${vs.length === 1 ? '' : 'en'} vorgeschlagen` : 'für alle läuft schon eine Maßnahme'}.`;
  return {
    status: vs.length ? 'handeln' : rot || gelb ? 'beobachten' : 'ruhig', zusammenfassung, befunde, vorschlaege: vs, fragen: [],
    datenluecken: p.kennzahlen.filter(k => k.ampel === 'grau').map(k => `${k.label}: noch keine Daten aus Brevo`), antwort: zusammenfassung,
  };
}

// Was im Kennzahlen-Modus nie in einem Text stehen darf: Mail-Adressen, Telefonnummern, Kontakt-Kennungen.
const PERSONENSPUR = /[^\s@]+@[^\s@]+\.[a-z]{2,}|\+\d[\d ]{7,}\d|\b0\d{2,5}[ /-]?\d{4,}|\bc-[a-z0-9]{3,}/i;

/** Prüfer des Kennzahlen-Modus: lässt nur Kennzahl-Vorschläge ohne Personenbezug durch (auch für Befunde). */
export function kennzahlenPruefen(a: Antwort, p: KennzahlenPaket): { antwort: Antwort; pruefung: Pruefung } {
  const bekannt = new Map(p.kennzahlen.map(k => [k.id, k]));
  const gestrichen: Pruefung['gestrichen'] = [];
  const texte = (v: Vorschlag) => [v.titel, v.begruendung, ...(v.quelle ?? []), ...(v.belege ?? [])].join(' ');
  const vorschlaege = a.vorschlaege.filter(v => {
    const kz = (v as Partial<KennzahlVorschlag>).kennzahl;
    const grund = v.art !== KENNZAHL_ART ? 'nur Kennzahl-Vorschläge'
      : v.kontakt_id || v.chance_id || v.mandat_id || v.event_id ? 'Bezug auf Personen oder Kennungen'
      : v.entwurf || v.kampagne || v.inhalt ? 'Entwurf, Kampagne oder Inhalt'
      : !kz || !bekannt.has(kz.id) ? 'unbekannte Kennzahl'
      : PERSONENSPUR.test(texte(v)) ? 'Personenangaben im Text'
      : null;
    if (grund) gestrichen.push({ titel: v.titel.slice(0, 120), grund });
    return !grund;
  });
  const befunde = a.befunde.filter(b => !PERSONENSPUR.test(`${b.titel} ${b.text}`));
  return { antwort: { ...a, vorschlaege, befunde }, pruefung: { gestrichen, unbelegt: [], verstoesse: [], geprueft: a.vorschlaege.length } };
}

/** Die Aufgabe zu einem angenommenen Kennzahl-Vorschlag — Titel, Text und Bereich wie „Verbesserung planen“ (POST /api/tasks/create). */
export function kennzahlAufgabe(v: Pick<Vorschlag, 'titel' | 'begruendung' | 'prioritaet'> & { kennzahl?: MassnahmeKennzahl }): { title: string; description: string; space: 'business'; priority: 'high' | 'medium' | 'low' } | null {
  if (!v.kennzahl) return null;
  return { title: massnahmeTitel(v.kennzahl.label), description: massnahmeText(v.kennzahl), space: 'business', priority: v.prioritaet === 'hoch' ? 'high' : v.prioritaet === 'niedrig' ? 'low' : 'medium' };
}
