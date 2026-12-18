// ─── Ablauf-Art „Monatsabschluss“ (18.12., Vision Control, Paket A2) — Bereich Business ─────────────────────────────────────────────────────
// Eine geführte Checkliste für den Abschluss des Vormonats — sie schreibt selbst NICHTS in Fach-Bestände (nur den Ablauf-Zustand):
//   Kontostände aktuell · Buchungen geprüft · Entwürfe gestellt · überfällige Forderungen · Liquidität angesehen · Monatszahlen eingetragen · Abschluss.
// Je Schritt öffnet die Bühne die passende Seite (`ziel.seite` = feste Seiten-Kennung aus lib/make-one/seiten.ts). Die Zahlen im Zusatz rechnet der Code
// (Finanzbild der Business-Sicht und Rechnungs-Route wie ein Klick, lib/manni/finanz-lage.ts) — nur Zahlen/Daten, kein Text Dritter.
// „Monatszahlen eingetragen“ ist erst erledigt, wenn der Abschluss des Vormonats wirklich vorliegt; eingetragen wird er über das vorhandene
// Werkzeug `monatsabschluss_erfassen` (Karte zum Ja) bzw. die Seite — nie aus diesem Ablauf.

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufStart, AblaufZug } from '../typen';

export const MONATSABSCHLUSS_ART = 'monatsabschluss';

/** Die Schritte (Kennungen fest — sie stehen in gespeicherten Abläufen). */
export const MA_SCHRITTE = [
  { id: 'kontostaende', titel: 'Kontostände aktuell', seite: 'konten-business' },
  { id: 'buchungen', titel: 'Buchungen geprüft', seite: 'buchungen' },
  { id: 'entwuerfe', titel: 'Rechnungsentwürfe gestellt', seite: 'rechnungen' },
  { id: 'forderungen', titel: 'Überfällige Forderungen angesehen', seite: 'rechnungen' },
  { id: 'liquiditaet', titel: 'Liquidität angesehen', seite: 'liquiditaet' },
  { id: 'zahlen', titel: 'Monatszahlen eingetragen', seite: 'finanzen-business' },
] as const;
export const MA_ABSCHLUSS = 'abschluss';
export type MaSchritt = typeof MA_SCHRITTE[number]['id'];

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

/** Rein: der Vormonat eines Tages (JJJJ-MM). */
export function vormonat(heute: string): string {
  const j = +heute.slice(0, 4), m = +heute.slice(5, 7);
  return m === 1 ? `${j - 1}-12` : `${j}-${String(m - 1).padStart(2, '0')}`;
}

/** Was die Checkliste an Zahlen zeigt — rein aufbereitet in `maZusatz`. */
export interface MaZahlen {
  kasse?: { betrag: number; konten: number; stand: string | null; alter_tage: number | null; quelle: string } | null;
  entwuerfe?: { anzahl: number; summe: number } | null;
  ueberfaellig?: { anzahl: number; summe: number } | null;
  liquiditaet?: { tiefpunkt: number; tiefpunkt_woche: string; engpass_woche: string | null } | null;
  /** Gesellschaften, deren Abschluss für den Vormonat fehlt (Anzeigenamen eigener Gesellschaften) — null = unbekannt. */
  fehlt?: string[] | null;
}

/** Rein (getestet): der Zusatz je Schritt — nur Zahlen, Daten, eigene Bezeichnungen. */
export function maZusatz(id: MaSchritt, z: MaZahlen, eur: (n: number) => string): string {
  switch (id) {
    case 'kontostaende': return !z.kasse ? 'Stand unbekannt' : z.kasse.quelle === 'keine' ? 'kein Kontostand hinterlegt'
      : `${eur(z.kasse.betrag)} · ${z.kasse.konten} Konten${z.kasse.stand ? ` · ältester Stand ${z.kasse.stand}` : ''}`;
    case 'buchungen': return 'Buchungen des Monats durchsehen und zuordnen';
    case 'entwuerfe': return z.entwuerfe ? `${z.entwuerfe.anzahl} Entwürfe (${eur(z.entwuerfe.summe)})` : 'Stand unbekannt';
    case 'forderungen': return z.ueberfaellig ? `${z.ueberfaellig.anzahl} überfällig (${eur(z.ueberfaellig.summe)})` : 'Stand unbekannt';
    case 'liquiditaet': return z.liquiditaet ? `Tiefpunkt ${eur(z.liquiditaet.tiefpunkt)} in ${z.liquiditaet.tiefpunkt_woche}${z.liquiditaet.engpass_woche ? ` · Engpass ${z.liquiditaet.engpass_woche}` : ''}` : 'Stand unbekannt';
    case 'zahlen': return z.fehlt == null ? 'Stand unbekannt' : z.fehlt.length ? `fehlt: ${z.fehlt.join(' · ')}` : 'vollständig';
  }
}

/** Liest die Zahlen (jeder Teil für sich — fällt einer aus, bleibt er „unbekannt“). */
async function zahlenLesen(person: string, heute: string): Promise<{ z: MaZahlen; eur: (n: number) => string; rechteFehlen: string | null }> {
  const f = await import('@/lib/manni/finanz-lage');
  const z: MaZahlen = {};
  const re = await f.businessRechnungen(person);
  if (!re.ok && re.status === 403) return { z, eur: f.eur, rechteFehlen: re.fehler };
  if (re.ok) {
    const m = f.monatsStand(re.rechnungen, heute);
    z.entwuerfe = m.entwuerfe; z.ueberfaellig = { anzahl: m.ueberfaellig.anzahl, summe: m.ueberfaellig.summe };
  }
  try {
    const { ladeFinanzbild } = await import('@/lib/finanzen/chef/lauf');
    const b = f.lageBildAus((await ladeFinanzbild(null, heute)).bild);
    z.kasse = b.kasse; z.liquiditaet = b.liquiditaet ? { tiefpunkt: b.liquiditaet.tiefpunkt, tiefpunkt_woche: b.liquiditaet.tiefpunkt_woche, engpass_woche: b.liquiditaet.engpass_woche } : null;
  } catch { z.kasse = null; z.liquiditaet = null; }
  z.fehlt = await abschlussFehlt(heute);
  return { z, eur: f.eur, rechteFehlen: null };
}

async function abschlussFehlt(heute: string): Promise<string[] | null> {
  try {
    const [{ sichtenFuerChef }, { finanzOrtName }] = await Promise.all([import('@/lib/business/fuer-chef'), import('@/lib/einheiten')]);
    const monat = vormonat(heute);
    return (await sichtenFuerChef(heute)).abschlussFehlt.filter(x => x.monat === monat).map(x => finanzOrtName(x.firma as never));
  } catch { return null; }
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const { z, eur, rechteFehlen } = await zahlenLesen(start.person, start.heute);
  if (rechteFehlen) return nein(403, rechteFehlen);
  const monat = vormonat(start.heute);
  return {
    ok: true,
    titel: `Monatsabschluss ${monat}`,
    schritte: [
      ...MA_SCHRITTE.map(s => ({ id: s.id, titel: s.titel, zusatz: maZusatz(s.id, z, eur), ziel: { seite: s.seite } })),
      { id: MA_ABSCHLUSS, titel: 'Abschluss', zusatz: `Monatsabschluss ${monat} abschließen` },
    ],
    daten: { monat, start: start.heute },
  };
}

const monatVon = (a: Pick<Ablauf, 'daten'>) => typeof (a.daten as { monat?: unknown }).monat === 'string' ? String((a.daten as { monat: string }).monat) : '';

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const monat = monatVon(a);
  if (e.aktion === 'abschliessen') {
    const erledigt = a.schritte.filter(s => s.id !== MA_ABSCHLUSS && s.zustand === 'fertig').length;
    const fehlt = await abschlussFehlt(k.heute);
    return { ok: true, fertig: true, abschlussSchritt: MA_ABSCHLUSS, meldung: `Monatsabschluss ${monat} abgeschlossen: ${erledigt} von ${MA_SCHRITTE.length} Punkten erledigt${fehlt && fehlt.length ? ` — Monatszahlen fehlen noch für ${fehlt.length} Gesellschaft(en)` : ''}.` };
  }
  const s = a.schritte[a.stelle];
  if (!s || s.id === MA_ABSCHLUSS) return nein(409, 'Alle Punkte sind durch — jetzt nur noch „abschliessen“.');
  const rest = Math.max(0, MA_SCHRITTE.length - a.stelle - 1);
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'später', meldung: `Punkt „${s.titel}“ zurückgestellt — noch ${rest} offen.` };
  if (e.aktion !== 'erledigt') return nein(400, 'Aktion unbekannt.');
  if (s.id === 'zahlen') {
    const fehlt = await abschlussFehlt(k.heute);
    if (fehlt === null) return nein(503, 'Ob die Monatszahlen vorliegen, lässt sich gerade nicht lesen — später noch einmal.');
    if (fehlt.length) return nein(409, `Für ${monat} fehlen noch die Monatszahlen von ${fehlt.length} Gesellschaft(en) — eintragen über monatsabschluss_erfassen (Karte zum Ja) oder auf der Seite, dann „erledigt“.`);
  }
  return { ok: true, schritt: 'fertig', zusatz: 'erledigt', meldung: `Punkt „${s.titel}“ erledigt — noch ${rest} offen.` };
}

async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
  const s = a.schritte[a.stelle];
  if (!s || s.id === MA_ABSCHLUSS) return { ok: true, text: `Monatsabschluss ${monatVon(a)}: alle Punkte durch — es fehlt nur noch „abschliessen“.` };
  const { z, eur, rechteFehlen } = await zahlenLesen(k.person, k.heute);
  if (rechteFehlen) return nein(403, rechteFehlen);
  const def = MA_SCHRITTE.find(x => x.id === s.id);
  return { ok: true, text: `Monatsabschluss ${monatVon(a)} — Punkt ${a.stelle + 1} von ${MA_SCHRITTE.length}: ${s.titel} (heute: ${def ? maZusatz(def.id, z, eur) : '—'}). Möglich: erledigt · ueberspringen · abschliessen.` };
}

export const MONATSABSCHLUSS_AKTIONEN = ['erledigt', 'ueberspringen', 'abschliessen'] as const;

export const MONATSABSCHLUSS: AblaufArt = {
  art: MONATSABSCHLUSS_ART,
  bereich: 'business',
  titel: 'Monatsabschluss',
  beschreibung: 'Der Abschluss des Vormonats als Checkliste: Kontostände, Buchungen, Entwürfe, überfällige Forderungen, Liquidität, Monatszahlen — je Punkt die Seite auf der Bühne, die Zahlen gerechnet.',
  aktionen: MONATSABSCHLUSS_AKTIONEN,
  kategorien: ['finanzen'],
  schritteFuer, weiter, lage,
};
