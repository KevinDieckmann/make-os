// ─── Ablauf-Art „Forderungs-Lauf“ (18.12., Vision Control, Paket A2) — Bereich Business ──────────────────────────────────────────────────────
// Die überfälligen Rechnungen des Business nacheinander durchgehen — auf dem VORHANDENEN Bestand, ohne zweiten Schreibweg:
//   starten       friert die gestellten, überfälligen Rechnungen ein (dieselbe Rechnung wie `rechnungen_lage`: gestellt, keine Stornorechnung,
//                 Fälligkeit vor heute; älteste zuerst). In `daten` stehen NUR Kennung, Mahnstufe und Tage beim Start — nie Kunde, Titel, Betrag.
//                 Je Rechnung ein Schritt mit `ziel { seite: 'rechnung', kennung }` (die Bühne öffnet sie), am Ende „Abschluss“.
//   mahnen        die nächste Mahnstufe — NUR als Karte (Außenwirkung) über den Weg von `aktion_vorbereiten` (`rechnung_mahnen`); der Schritt
//                 steht auf `wartet_ja` mit der Kennung der Karte. Vermerkt wird erst auf das Ja aus der eigenen Sitzung.
//   bezahlt       Zahlungseingang — NUR als Karte (Geld, `rechnung_bezahlt`), ebenso.
//   erledigt      schaut im Bestand nach, ob etwas geschehen ist (bezahlt · storniert · höhere Mahnstufe) — erst dann ist der Schritt fertig.
//   ueberspringen zurückstellen (eine offene Karte bleibt im Stapel).
//   abschliessen  zählt nach (bezahlt · gemahnt · weiter offen) — schreibt nichts.
// Antworten an Manni tragen nur Kennungen, Zahlen und feste Sätze — keinen Text Dritter (VISION_CONTROL_BAU.md › 4); Namen entstehen in `anzeige`.

import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';

export const FORDERUNGS_LAUF_ART = 'forderungs-lauf';
export const FL = { maxPosten: 30, abschluss: 'abschluss' } as const;
const TAG = /^\d{4}-\d{2}-\d{2}$/;

/** Ein eingefrorener Posten: nur Kennung + Zahlen beim Start. */
export interface FlPosten { id: string; stufe: number; tage: number }
export interface FlDaten { start: string; posten: FlPosten[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const fertigText = (r: { status?: string }, stufeNeu: number, stufeAlt: number): string | null =>
  r.status === 'bezahlt' ? 'bezahlt' : r.status === 'storniert' ? 'storniert' : stufeNeu > stufeAlt ? `Mahnstufe ${stufeNeu} vermerkt` : null;

export function flDaten(a: Pick<Ablauf, 'daten'>): FlDaten {
  const d = a.daten as Partial<FlDaten>;
  return { start: typeof d.start === 'string' ? d.start : '', posten: Array.isArray(d.posten) ? (d.posten as FlPosten[]).filter(p => p && typeof p.id === 'string') : [] };
}

/** Rein (getestet): welche Rechnungen der Lauf einfriert — überfällig, älteste zuerst, höchstens `FL.maxPosten`. */
export function flPostenAus(liste: readonly import('@/lib/manni/finanz-lage').RechnungMonat[], heute: string, tageUeberfaellig: (r: import('@/lib/manni/finanz-lage').RechnungMonat, h: string) => number, stufe: (r: import('@/lib/manni/finanz-lage').RechnungMonat) => number): FlPosten[] {
  return liste.map(r => ({ r, t: tageUeberfaellig(r, heute) })).filter(x => x.t > 0).sort((x, y) => y.t - x.t || x.r.id.localeCompare(y.r.id))
    .slice(0, FL.maxPosten).map(x => ({ id: x.r.id, stufe: stufe(x.r), tage: x.t }));
}

async function lesen(person: string) {
  const f = await import('@/lib/manni/finanz-lage');
  const lage = await import('@/lib/manni/lage-werkzeuge');
  return { f, lage, re: await f.businessRechnungen(person) };
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const { f, lage, re } = await lesen(start.person);
  if (!re.ok) return nein(re.status, re.fehler);
  const alle = re.rechnungen.filter(r => r.status === 'gestellt' && r.art !== 'storno');
  const posten = flPostenAus(alle, start.heute, lage.tageUeberfaellig, f.mahnstufe);
  if (!posten.length) return nichtsZuTun('Keine Rechnung ist überfällig — nichts gestartet.');
  const mehr = alle.filter(r => lage.tageUeberfaellig(r, start.heute) > 0).length - posten.length;
  const daten: FlDaten = { start: start.heute, posten };
  return {
    ok: true,
    titel: `Forderungs-Lauf · ${posten.length} überfällig${mehr > 0 ? ` (+${mehr} später)` : ''}`,
    schritte: [
      ...posten.map((p, i) => ({ id: `f${i + 1}`, titel: `Rechnung ${i + 1}`, zusatz: `${p.tage} Tage überfällig · Mahnstufe ${p.stufe}`, ziel: { seite: 'rechnung', kennung: p.id } })),
      { id: FL.abschluss, titel: 'Abschluss', zusatz: 'Forderungs-Lauf abschließen' },
    ],
    daten: daten as unknown as Record<string, unknown>,
  };
}

/** Anzeige: Nummer · Kunde je Rechnung aus dem heutigen Bestand (nur für die Oberfläche). */
async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const { f, re } = await lesen(k.person);
  if (!re.ok) return a.schritte;
  const d = flDaten(a);
  const je = new Map(re.rechnungen.map(r => [r.id, r]));
  return a.schritte.map((s, i) => {
    const p = d.posten[i];
    if (!p || s.id === FL.abschluss) return s;
    const r = je.get(p.id);
    if (!r) return { ...s, titel: 'Rechnung nicht mehr sichtbar' };
    return { ...s, titel: f.rechnungAnzeige(r, re.namen), zusatz: [s.zusatz, typeof r.betrag === 'number' ? f.eur(r.betrag) : ''].filter(Boolean).join(' · ').slice(0, 200) };
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = flDaten(a);
  const { f, lage, re } = await lesen(k.person);
  if (!re.ok) return nein(re.status, re.fehler);
  const je = new Map(re.rechnungen.map(r => [r.id, r]));

  if (e.aktion === 'abschliessen') {
    let bezahlt = 0, gemahnt = 0, offen = 0;
    for (const p of d.posten) {
      const r = je.get(p.id);
      if (!r) continue;
      if (r.status === 'bezahlt') bezahlt++;
      else if (r.status === 'gestellt') { offen++; if (f.mahnstufe(r) > p.stufe) gemahnt++; }
    }
    return { ok: true, fertig: true, abschlussSchritt: FL.abschluss, meldung: `Forderungs-Lauf abgeschlossen: ${d.posten.length} Rechnungen — ${bezahlt} inzwischen bezahlt, ${gemahnt} mit neuer Mahnstufe, ${offen} weiter offen.` };
  }

  const i = a.stelle;
  const p = d.posten[i];
  const s = a.schritte[i];
  if (!p || !s) return nein(409, 'Alle Rechnungen sind durch — jetzt nur noch „abschliessen“.');
  if (e.rechnung !== undefined && e.rechnung !== null && e.rechnung !== p.id) return nein(409, `Die aktuelle Rechnung ist ${p.id} (Schritt ${i + 1}) — die Angabe gehört zu einer anderen. Nichts geändert.`);
  const rest = Math.max(0, d.posten.length - i - 1);

  if (e.aktion === 'ueberspringen') {
    return { ok: true, schritt: 'uebersprungen', zusatz: s.zustand === 'wartet_ja' ? 'zurückgestellt — die Karte bleibt im Stapel' : 'zurückgestellt', meldung: `Rechnung ${i + 1} (${p.id}) zurückgestellt — noch ${rest} offen.` };
  }

  const r = je.get(p.id);
  if (!r) return { ok: true, schritt: 'uebersprungen', zusatz: 'nicht mehr sichtbar', meldung: `Rechnung ${i + 1} (${p.id}) ist in dieser Sicht nicht mehr da — übersprungen.` };
  const stufe = f.mahnstufe(r);
  const geschehen = fertigText(r, stufe, p.stufe);

  if (e.aktion === 'erledigt') {
    if (geschehen) return { ok: true, schritt: 'fertig', zusatz: geschehen, meldung: `Rechnung ${i + 1} (${p.id}): ${geschehen} — erledigt. Noch ${rest} offen.` };
    if (s.zustand === 'wartet_ja') return nein(409, `Die Karte ${s.vorschlagId ?? ''} wartet noch auf das Ja der Person — im Bestand ist noch nichts geschehen.`.replace('  ', ' '));
    return nein(409, `Bei Rechnung ${p.id} ist noch nichts geschehen — „mahnen“, „bezahlt“ oder „ueberspringen“.`);
  }

  if (e.aktion !== 'mahnen' && e.aktion !== 'bezahlt') return nein(400, 'Aktion unbekannt.');
  if (geschehen) return { ok: true, schritt: 'fertig', zusatz: geschehen, meldung: `Rechnung ${i + 1} (${p.id}) ist schon ${geschehen} — nichts vorgeschlagen, Schritt erledigt. Noch ${rest} offen.` };
  if (s.zustand === 'wartet_ja' && s.vorschlagId) return nein(409, `Für Rechnung ${p.id} liegt schon die Karte ${s.vorschlagId} im Stapel — erst ihr Ja oder Nein, dann „erledigt“.`);
  if (!lage.rechnungOffen(r)) return nein(409, `Rechnung ${p.id} ist nicht mehr offen — „erledigt“ oder „ueberspringen“.`);

  let felder: Record<string, unknown>;
  let aktion: 'rechnung_mahnen' | 'rechnung_bezahlt';
  if (e.aktion === 'mahnen') {
    if (lage.tageUeberfaellig(r, k.heute) <= 0) return nein(400, `Rechnung ${p.id} ist nicht überfällig — keine Mahnung.`);
    if (stufe >= 3) return nein(409, `Rechnung ${p.id} hat schon Mahnstufe 3 — mehr Stufen gibt es nicht.`);
    aktion = 'rechnung_mahnen'; felder = { id: p.id };
  } else {
    const am = e.am === undefined || e.am === null || e.am === '' ? undefined : String(e.am);
    if (am !== undefined && (!TAG.test(am) || am > k.heute)) return nein(400, 'am ist ein Tag JJJJ-MM-TT, höchstens heute.');
    aktion = 'rechnung_bezahlt'; felder = { id: p.id, ...(am ? { am } : {}) };
  }
  const karte = await f.geldKarte(aktion, felder, k.person, { ...(k.fremdGelesen ? { fremdGelesen: true } : {}), begruendung: 'Aus dem Forderungs-Lauf' });
  if (!karte.ok) return nein(karte.status, karte.fehler);
  const was = aktion === 'rechnung_mahnen' ? `Mahnstufe ${stufe + 1}` : 'Zahlungseingang';
  return {
    ok: true, schritt: 'wartet_ja', vorschlagId: karte.vorschlagId, zusatz: `${was} wartet auf dein Ja`,
    meldung: `VORGESCHLAGEN, NICHT AUSGEFÜHRT — Rechnung ${i + 1} (${p.id}): ${was} liegt als Karte ${karte.vorschlagId} im Freigabe-Stapel; ausgeführt wird nur auf das Ja der Person in ihrer eigenen Sitzung. Danach „erledigt“. Behaupte NICHT, es sei gemahnt oder verbucht.`,
  };
}

/** Der aktuelle Schritt für Manni — nur eigene Angaben (Kennung, Nummer, Betrag, Fälligkeit, Mahnstufe), kein Kunde. */
async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
  const d = flDaten(a);
  const p = d.posten[a.stelle];
  if (!p) return { ok: true, text: 'Alle Rechnungen sind durch — es fehlt nur noch „abschliessen“.' };
  const { f, lage: l, re } = await lesen(k.person);
  if (!re.ok) return nein(re.status, re.fehler);
  const r = re.rechnungen.find(x => x.id === p.id);
  if (!r) return { ok: true, text: `Aktuelle Rechnung ${a.stelle + 1} von ${d.posten.length} (${p.id}): in dieser Sicht nicht mehr da — „ueberspringen“.` };
  const stufe = f.mahnstufe(r);
  return {
    ok: true,
    text: `Aktuelle Rechnung ${a.stelle + 1} von ${d.posten.length}: ${p.id}${r.nummer ? ` · Nr. ${r.nummer}` : ''} · ${f.eur(r.betrag ?? 0)} brutto · Status ${r.status ?? '—'}${r.faellig ? ` · fällig ${r.faellig}` : ''} · ${l.tageUeberfaellig(r, k.heute)} Tage überfällig · Mahnstufe ${stufe}${stufe < 3 ? ` (nächste ${stufe + 1})` : ''}. Kunde und Inhalt sieht die Person auf der Bühne. Möglich: mahnen · bezahlt (am) · ueberspringen · erledigt (nach dem Ja) · abschliessen.`,
  };
}

export const FORDERUNGS_LAUF_AKTIONEN = ['mahnen', 'bezahlt', 'erledigt', 'ueberspringen', 'abschliessen'] as const;

export const FORDERUNGS_LAUF: AblaufArt = {
  art: FORDERUNGS_LAUF_ART,
  bereich: 'business',
  titel: 'Forderungs-Lauf',
  beschreibung: 'Die überfälligen Rechnungen nacheinander: je Rechnung mahnen oder den Zahlungseingang vermerken (beides nur als Karte zum Ja) oder zurückstellen, am Ende nachzählen.',
  aktionen: FORDERUNGS_LAUF_AKTIONEN,
  kategorien: ['finanzen'],
  schritteFuer, weiter, anzeige, lage,
};
