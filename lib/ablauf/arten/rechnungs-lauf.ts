// ─── Ablauf-Art „Rechnungs-Lauf“ (18.12., Vision Control, Paket A2) — Bereich Business ──────────────────────────────────────────────────────
// Die Rechnungsentwürfe des Business nacheinander durchgehen — auf dem VORHANDENEN Bestand, ohne zweiten Schreibweg:
//   starten       friert die Entwürfe (Status „geplant“, keine Stornorechnung) ein — älteste Fälligkeit zuerst. In `daten` nur Kennungen.
//   stellen       NUR als Karte (Geld: feste Nummer, PDF, Buchung — danach unveränderlich) über den Weg von `aktion_vorbereiten`
//                 (`rechnung_stellen`); der Schritt wartet auf das Ja aus der eigenen Sitzung. Verschickt wird damit nichts.
//   erledigt      schaut nach: gestellt (oder inzwischen weg) → fertig; sonst 409.
//   ueberspringen zurückstellen.  abschliessen  zählt nach (gestellt · weiter Entwurf) — schreibt nichts.
// Antworten an Manni nur Kennungen, Zahlen, feste Sätze; Kunde/Titel entstehen nur in `anzeige` (Oberfläche).

import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';

export const RECHNUNGS_LAUF_ART = 'rechnungs-lauf';
export const RL = { maxPosten: 30, abschluss: 'abschluss' } as const;

export interface RlDaten { start: string; posten: string[] }
const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

export function rlDaten(a: Pick<Ablauf, 'daten'>): RlDaten {
  const d = a.daten as Partial<RlDaten>;
  return { start: typeof d.start === 'string' ? d.start : '', posten: Array.isArray(d.posten) ? d.posten.filter((x): x is string => typeof x === 'string') : [] };
}

/** Rein (getestet): Entwürfe, älteste Fälligkeit zuerst (ohne Fälligkeit zuletzt), höchstens `RL.maxPosten`. */
export function rlPostenAus(liste: readonly { id: string; status?: string; art?: string; faellig?: string }[]): string[] {
  return liste.filter(r => r.status === 'geplant' && r.art !== 'storno')
    .sort((a, b) => String(a.faellig ?? '9999').localeCompare(String(b.faellig ?? '9999')) || a.id.localeCompare(b.id))
    .slice(0, RL.maxPosten).map(r => r.id);
}

const lesen = async (person: string) => { const f = await import('@/lib/manni/finanz-lage'); return { f, re: await f.businessRechnungen(person) }; };

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const { re } = await lesen(start.person);
  if (!re.ok) return nein(re.status, re.fehler);
  const alle = re.rechnungen.filter(r => r.status === 'geplant' && r.art !== 'storno').length;
  const posten = rlPostenAus(re.rechnungen);
  if (!posten.length) return nichtsZuTun('Es gibt keinen Rechnungsentwurf — nichts gestartet.');
  return {
    ok: true,
    titel: `Rechnungs-Lauf · ${posten.length} Entwürfe${alle > posten.length ? ` (+${alle - posten.length} später)` : ''}`,
    schritte: [
      ...posten.map((id, i) => ({ id: `r${i + 1}`, titel: `Entwurf ${i + 1}`, zusatz: 'prüfen und stellen', ziel: { seite: 'rechnung', kennung: id } })),
      { id: RL.abschluss, titel: 'Abschluss', zusatz: 'Rechnungs-Lauf abschließen' },
    ],
    daten: { start: start.heute, posten } satisfies RlDaten as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const { f, re } = await lesen(k.person);
  if (!re.ok) return a.schritte;
  const d = rlDaten(a);
  const je = new Map(re.rechnungen.map(r => [r.id, r]));
  return a.schritte.map((s, i) => {
    const id = d.posten[i];
    if (!id || s.id === RL.abschluss) return s;
    const r = je.get(id);
    if (!r) return { ...s, titel: 'Entwurf nicht mehr sichtbar' };
    return { ...s, titel: f.rechnungAnzeige(r, re.namen), zusatz: [typeof r.betrag === 'number' ? f.eur(r.betrag) : '', r.faellig ? `fällig ${r.faellig}` : '', s.zusatz].filter(Boolean).join(' · ').slice(0, 200) };
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = rlDaten(a);
  const { f, re } = await lesen(k.person);
  if (!re.ok) return nein(re.status, re.fehler);
  const je = new Map(re.rechnungen.map(r => [r.id, r]));

  if (e.aktion === 'abschliessen') {
    const gestellt = d.posten.filter(id => { const r = je.get(id); return !!r && r.status !== 'geplant'; }).length;
    const offen = d.posten.filter(id => je.get(id)?.status === 'geplant').length;
    return { ok: true, fertig: true, abschlussSchritt: RL.abschluss, meldung: `Rechnungs-Lauf abgeschlossen: ${d.posten.length} Entwürfe — ${gestellt} gestellt, ${offen} weiter Entwurf.` };
  }

  const i = a.stelle;
  const id = d.posten[i];
  const s = a.schritte[i];
  if (!id || !s) return nein(409, 'Alle Entwürfe sind durch — jetzt nur noch „abschliessen“.');
  if (e.rechnung !== undefined && e.rechnung !== null && e.rechnung !== id) return nein(409, `Der aktuelle Entwurf ist ${id} (Schritt ${i + 1}) — die Angabe gehört zu einem anderen. Nichts geändert.`);
  const rest = Math.max(0, d.posten.length - i - 1);
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: s.zustand === 'wartet_ja' ? 'zurückgestellt — die Karte bleibt im Stapel' : 'zurückgestellt', meldung: `Entwurf ${i + 1} (${id}) zurückgestellt — noch ${rest} offen.` };

  const r = je.get(id);
  if (!r) return { ok: true, schritt: 'uebersprungen', zusatz: 'nicht mehr sichtbar', meldung: `Entwurf ${i + 1} (${id}) ist in dieser Sicht nicht mehr da — übersprungen.` };
  const gestellt = r.status !== 'geplant';

  if (e.aktion === 'erledigt') {
    if (gestellt) return { ok: true, schritt: 'fertig', zusatz: r.status === 'storniert' ? 'storniert' : 'gestellt', meldung: `Entwurf ${i + 1} (${id}) ist ${r.status === 'storniert' ? 'storniert' : 'gestellt'} — erledigt. Noch ${rest} offen.` };
    if (s.zustand === 'wartet_ja') return nein(409, `Die Karte ${s.vorschlagId ?? ''} wartet noch auf das Ja der Person — der Entwurf ist noch nicht gestellt.`);
    return nein(409, `Entwurf ${id} ist noch nicht gestellt — „stellen“ oder „ueberspringen“.`);
  }
  if (e.aktion !== 'stellen') return nein(400, 'Aktion unbekannt.');
  if (gestellt) return { ok: true, schritt: 'fertig', zusatz: 'schon gestellt', meldung: `Entwurf ${i + 1} (${id}) ist schon gestellt — Schritt erledigt. Noch ${rest} offen.` };
  if (s.zustand === 'wartet_ja' && s.vorschlagId) return nein(409, `Für Entwurf ${id} liegt schon die Karte ${s.vorschlagId} im Stapel — erst ihr Ja oder Nein, dann „erledigt“.`);
  const karte = await f.geldKarte('rechnung_stellen', { id }, k.person, { ...(k.fremdGelesen ? { fremdGelesen: true } : {}), begruendung: 'Aus dem Rechnungs-Lauf' });
  if (!karte.ok) return nein(karte.status, karte.fehler);
  return {
    ok: true, schritt: 'wartet_ja', vorschlagId: karte.vorschlagId, zusatz: 'Stellen wartet auf dein Ja',
    meldung: `VORGESCHLAGEN, NICHT AUSGEFÜHRT — Entwurf ${i + 1} (${id}): „Rechnung stellen“ liegt als Karte ${karte.vorschlagId} im Freigabe-Stapel; gestellt wird nur auf das Ja der Person in ihrer eigenen Sitzung (verschickt wird damit nichts). Danach „erledigt“.`,
  };
}

async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
  const d = rlDaten(a);
  const id = d.posten[a.stelle];
  if (!id) return { ok: true, text: 'Alle Entwürfe sind durch — es fehlt nur noch „abschliessen“.' };
  const { f, re } = await lesen(k.person);
  if (!re.ok) return nein(re.status, re.fehler);
  const r = re.rechnungen.find(x => x.id === id);
  if (!r) return { ok: true, text: `Aktueller Entwurf ${a.stelle + 1} von ${d.posten.length} (${id}): in dieser Sicht nicht mehr da — „ueberspringen“.` };
  return { ok: true, text: `Aktueller Entwurf ${a.stelle + 1} von ${d.posten.length}: ${id} · ${f.eur(r.betrag ?? 0)} brutto · Status ${r.status === 'geplant' ? 'Entwurf' : r.status ?? '—'}${r.faellig ? ` · fällig ${r.faellig}` : ''}. Kunde und Positionen sieht die Person auf der Bühne. Möglich: stellen · ueberspringen · erledigt (nach dem Ja) · abschliessen.` };
}

export const RECHNUNGS_LAUF_AKTIONEN = ['stellen', 'erledigt', 'ueberspringen', 'abschliessen'] as const;

export const RECHNUNGS_LAUF: AblaufArt = {
  art: RECHNUNGS_LAUF_ART,
  bereich: 'business',
  titel: 'Rechnungs-Lauf',
  beschreibung: 'Die Rechnungsentwürfe nacheinander: ansehen, stellen (nur als Karte zum Ja — feste Nummer, danach nur Storno) oder zurückstellen, am Ende nachzählen.',
  aktionen: RECHNUNGS_LAUF_AKTIONEN,
  kategorien: ['finanzen'],
  schritteFuer, weiter, anzeige, lage,
};
