// ─── Ablauf-Art „Lieferwoche“ (18.12., Vision Control, Paket A4) — Bereich Business ────────────────────────────────────────────────────────
// Die Lieferung der Woche nacheinander durchgehen — auf dem VORHANDENEN Bestand (Cockpit des Fulfillments, gelesen wie ein Klick der Person):
//   starten       friert je laufendem Fall den nächsten Schritt ein, wenn er überfällig ist, in den nächsten 7 Tagen fällig wird oder der Fall hängt
//                 (überfällig und Rotes zuerst). In `daten` stehen NUR Mandats- und Knoten-Kennungen, die Art des Handgriffs und Zahlen — nie Kunde,
//                 Titel, Hänger-Texte. Je Fall ein Schritt mit `ziel { seite: 'fall', kennung: <Mandat> }` (die Bühne öffnet die Lieferung), am Ende „Abschluss“.
//   erledigt      Ist der Schritt im Fall schon erledigt (nachgeschaut), ist der Ablauf-Schritt fertig. Sonst wird er abgehakt — aber nur, wenn das ein reines
//                 Abhaken ist (`knotenAktion` „abhaken“; Entscheidungen, Nachrichten, Bestätigungen und Onboarding gehen auf der Bühne): aus der eigenen
//                 Sitzung (Schritt-Leiste) direkt über PATCH /api/fulfillment/fall, sonst als Karte `fall_schritt` zum Ja (das Fulfillment schreibt nie über
//                 den Dienstweg). Der Schritt wartet dann auf das Ja; danach noch einmal „erledigt“.
//   ueberspringen zurückstellen (eine offene Karte bleibt im Stapel).
//   abschliessen  zählt nach (weitergekommen · weiter offen) — schreibt nichts.
// Antworten an Manni tragen nur Kennungen, Zahlen und feste Sätze (VISION_CONTROL_BAU.md › 4).

import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';

export const LIEFERWOCHE_ART = 'lieferwoche';
export const LW = { maxPosten: 20, tage: 7, abschluss: 'abschluss' } as const;
const TAG = /^\d{4}-\d{2}-\d{2}$/;

/** Ein eingefrorener Posten: Mandat, der nächste Knoten, die Ids zum Abhaken (Schritt + offene Bausteine), Art des Handgriffs, Zahlen beim Start. */
export interface LwPosten { mandat: string; knoten: string; ids: string[]; art: string; ueberfaellig: boolean; faellig?: string; haengt: number }
export interface LwDaten { start: string; posten: LwPosten[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

export function lwDaten(a: Pick<Ablauf, 'daten'>): LwDaten {
  const d = a.daten as Partial<LwDaten>;
  return { start: typeof d.start === 'string' ? d.start : '', posten: Array.isArray(d.posten) ? (d.posten as LwPosten[]).filter(p => p && typeof p.mandat === 'string' && typeof p.knoten === 'string') : [] };
}

function tagPlus(tag: string, n: number): string { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

/** Rein (getestet): welche Fälle die Lieferwoche einfriert — überfällig, bald fällig oder hängend; überfällig/Rotes zuerst; höchstens `LW.maxPosten`. */
export function lwPostenAus(zeilen: readonly import('@/lib/manni/lieferung-werkzeuge').LieferZeile[], heute: string, gewicht: (z: import('@/lib/manni/lieferung-werkzeuge').LieferZeile) => number): LwPosten[] {
  const bis = tagPlus(heute, LW.tage);
  return zeilen
    .filter(z => !!z.naechster && (z.naechster.aktion?.knotenId || z.naechster.id))
    .filter(z => {
      const f = z.schrittLage?.faelligAm;
      return !!z.schrittLage?.ueberfaellig || (typeof f === 'string' && TAG.test(f) && f <= bis) || (z.haengt ?? []).length > 0;
    })
    .sort((a, b) => gewicht(b) - gewicht(a) || String(a.schrittLage?.faelligAm ?? '9999').localeCompare(String(b.schrittLage?.faelligAm ?? '9999')) || a.mandatId.localeCompare(b.mandatId))
    .slice(0, LW.maxPosten)
    .map(z => {
      const a = z.naechster!.aktion;
      const knoten = String(a?.knotenId ?? z.naechster!.id);
      return {
        mandat: z.mandatId, knoten, ids: a?.art === 'abhaken' && Array.isArray(a.ids) ? a.ids.filter(x => typeof x === 'string').slice(0, 30) : [],
        art: String(a?.art ?? 'oeffnen'), ueberfaellig: !!z.schrittLage?.ueberfaellig,
        ...(z.schrittLage?.faelligAm ? { faellig: z.schrittLage.faelligAm } : {}), haengt: (z.haengt ?? []).length,
      };
    });
}

const HANDGRIFF: Readonly<Record<string, string>> = { abhaken: 'abhaken', 'ja-nein': 'Entscheidung', entwurf: 'Nachricht', starten: 'Fall starten', oeffnen: 'ansehen' };

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const L = await import('@/lib/manni/lieferung-werkzeuge');
  const c = await L.cockpitLesen(start.person);
  if (!c.ok) return nein(c.status, c.fehler);
  const posten = lwPostenAus(c.zeilen, start.heute, L.lieferGewicht);
  if (!posten.length) return nichtsZuTun('Diese Woche ist in der Lieferung nichts fällig, überfällig oder hängend — nichts gestartet.');
  const daten: LwDaten = { start: start.heute, posten };
  return {
    ok: true,
    titel: `Lieferwoche · ${posten.length} Fälle${posten.filter(p => p.ueberfaellig).length ? ` (${posten.filter(p => p.ueberfaellig).length} überfällig)` : ''}`,
    schritte: [
      ...posten.map((p, i) => ({
        id: `l${i + 1}`, titel: `Lieferung ${i + 1}`, ziel: { seite: 'fall', kennung: p.mandat },
        zusatz: [HANDGRIFF[p.art] ?? p.art, p.ueberfaellig ? 'überfällig' : p.faellig ? `fällig ${p.faellig}` : '', p.haengt ? `hängt ${p.haengt}` : ''].filter(Boolean).join(' · '),
      })),
      { id: LW.abschluss, titel: 'Abschluss', zusatz: 'Lieferwoche abschließen' },
    ],
    daten: daten as unknown as Record<string, unknown>,
  };
}

/** Rein-ish Helfer: Titel der Bühne je Kennung (nur Oberfläche; geprüft wie „öffne“ — Sicht, Art. 18, Haushalt). */
export async function buehnenTitel(person: string, art: string, kennungen: readonly string[]): Promise<Map<string, string>> {
  const { datensatzFund } = await import('@/lib/manni/buehne-datensatz-server');
  const je = new Map<string, string>();
  for (const k of [...new Set(kennungen)].slice(0, 60)) {
    const f = await datensatzFund(art, k, { person, sicht: 'business' }).catch(() => null);
    if (f?.titel) je.set(k, f.titel);
  }
  return je;
}

/** Anzeige: Titel des Mandats (nur die Oberfläche) über die Bühnen-Prüfung. */
async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const d = lwDaten(a);
  const je = await buehnenTitel(k.person, 'fall', d.posten.map(p => p.mandat)).catch(() => new Map<string, string>());
  return a.schritte.map((s, i) => {
    const p = d.posten[i];
    const t = p ? je.get(p.mandat) : undefined;
    return p && t ? { ...s, titel: String(t).slice(0, 120) } : s;
  });
}

/** Ist der eingefrorene Schritt im Fall erledigt? (nachgeschaut wie ein Klick) */
async function geschehen(person: string, p: LwPosten): Promise<{ ok: true; fertig: boolean; da: boolean } | { ok: false; status: number; fehler: string }> {
  const L = await import('@/lib/manni/lieferung-werkzeuge');
  const f = await L.fallLesenKlick(person, p.mandat);
  if (!f.ok) return f.status === 404 ? { ok: true, fertig: false, da: false } : f;
  const kn = f.fall?.knoten.find(x => x.id === p.knoten);
  return { ok: true, da: !!kn, fertig: !!kn && (kn.status === 'erledigt' || kn.status === 'entfaellt') };
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = lwDaten(a);

  if (e.aktion === 'abschliessen') {
    let weiter = 0, offen = 0;
    for (const p of d.posten) {
      const g = await geschehen(k.person, p);
      if (g.ok && g.fertig) weiter++; else offen++;
    }
    return { ok: true, fertig: true, abschlussSchritt: LW.abschluss, meldung: `Lieferwoche abgeschlossen: ${d.posten.length} Fälle — bei ${weiter} ist der Schritt erledigt, ${offen} weiter offen.` };
  }

  const i = a.stelle;
  const p = d.posten[i];
  const s = a.schritte[i];
  if (!p || !s) return nein(409, 'Alle Fälle sind durch — jetzt nur noch „abschliessen“.');
  if (typeof e.mandat === 'string' && e.mandat && e.mandat !== p.mandat) return nein(409, `Der aktuelle Fall ist Mandat ${p.mandat} (Schritt ${i + 1}) — die Angabe gehört zu einem anderen. Nichts geändert.`);
  const rest = Math.max(0, d.posten.length - i - 1);

  if (e.aktion === 'ueberspringen') {
    return { ok: true, schritt: 'uebersprungen', zusatz: s.zustand === 'wartet_ja' ? 'zurückgestellt — die Karte bleibt im Stapel' : 'zurückgestellt', meldung: `Lieferung ${i + 1} (Mandat ${p.mandat}) zurückgestellt — noch ${rest} offen.` };
  }
  if (e.aktion !== 'erledigt') return nein(400, 'Aktion unbekannt — hier gehen erledigt · ueberspringen · abschliessen.');

  const g = await geschehen(k.person, p);
  if (!g.ok) return nein(g.status, g.fehler);
  if (!g.da) return { ok: true, schritt: 'uebersprungen', zusatz: 'nicht mehr sichtbar', meldung: `Lieferung ${i + 1}: Schritt ${p.knoten} von Mandat ${p.mandat} ist nicht mehr da — übersprungen.` };
  if (g.fertig) return { ok: true, schritt: 'fertig', zusatz: 'erledigt', meldung: `Lieferung ${i + 1} (Mandat ${p.mandat}): Schritt ${p.knoten} ist erledigt. Noch ${rest} offen.` };
  if (s.zustand === 'wartet_ja' && s.vorschlagId) return nein(409, `Für diesen Schritt liegt schon die Karte ${s.vorschlagId} im Stapel — erst ihr Ja oder Nein, dann „erledigt“.`);
  if (p.art !== 'abhaken' || !p.ids.length) {
    return nein(409, `Schritt ${p.knoten} ist kein reines Abhaken (${HANDGRIFF[p.art] ?? p.art}) — das geht auf der Bühne im Fall (Art „fall“, Mandat ${p.mandat}); danach „erledigt“ oder „ueberspringen“.`);
  }
  const L = await import('@/lib/manni/lieferung-werkzeuge');
  if (k.sitzung && !k.fremdGelesen) {
    // Klick in der eigenen Sitzung (Schritt-Leiste) — wie der Haken im Fall.
    const r = await L.wieKlick('/api/fulfillment/fall', 'PATCH', k.person, { body: { mandatId: p.mandat, ops: p.ids.map(id => ({ op: 'knoten-status', id, status: 'erledigt' })) } });
    if (r.status >= 400 || r.json.ok === false) return nein(r.status >= 400 ? r.status : 409, `Nicht abgehakt (${r.status}) — die Bühne zeigt den Fall.`);
    return { ok: true, schritt: 'fertig', zusatz: 'abgehakt', meldung: `Lieferung ${i + 1} (Mandat ${p.mandat}): ${p.ids.length} Schritt(e) abgehakt. Noch ${rest} offen.` };
  }
  const karte = await L.lieferKarte('fall_schritt', { mandat: p.mandat, knoten: p.ids.join(',') }, k.person, { ...(k.fremdGelesen ? { fremdGelesen: true } : {}), begruendung: 'Aus der Lieferwoche' });
  if (!karte.ok) return nein(karte.status, karte.fehler);
  return {
    ok: true, schritt: 'wartet_ja', vorschlagId: karte.vorschlagId, zusatz: 'Abhaken wartet auf dein Ja',
    meldung: `VORGESCHLAGEN, NICHT AUSGEFÜHRT — Lieferung ${i + 1} (Mandat ${p.mandat}): Abhaken von ${p.ids.length} Schritt(en) liegt als Karte ${karte.vorschlagId} im Freigabe-Stapel; ausgeführt wird nur auf das Ja der Person in ihrer eigenen Sitzung. Danach „erledigt“.`,
  };
}

/** Der aktuelle Schritt für Manni — nur Kennungen und Zahlen. */
async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = lwDaten(a);
  const p = d.posten[a.stelle];
  if (!p) return { ok: true, text: 'Alle Fälle sind durch — es fehlt nur noch „abschliessen“.' };
  return {
    ok: true,
    text: `Aktueller Fall ${a.stelle + 1} von ${d.posten.length}: Mandat ${p.mandat} · nächster Schritt ${p.knoten} (${HANDGRIFF[p.art] ?? p.art}${p.ids.length > 1 ? `, mit ${p.ids.length - 1} Baustein(en)` : ''})${p.ueberfaellig ? ' · ÜBERFÄLLIG' : p.faellig ? ` · fällig ${p.faellig}` : ''}${p.haengt ? ` · hängt ${p.haengt}` : ''}. Kunde und Inhalt sieht die Person auf der Bühne; Einzelheiten: lieferung_lage mit mandat. Möglich: erledigt (nur reines Abhaken, sonst auf der Bühne) · ueberspringen · abschliessen.`,
  };
}

export const LIEFERWOCHE_AKTIONEN = ['erledigt', 'ueberspringen', 'abschliessen'] as const;

export const LIEFERWOCHE: AblaufArt = {
  art: LIEFERWOCHE_ART,
  bereich: 'business',
  titel: 'Lieferwoche',
  beschreibung: 'Die Lieferung der Woche nacheinander: je Fall mit fälligem, überfälligem oder hängendem nächsten Schritt den Fall ansehen und abhaken (aus dem Gespräch nur als Karte zum Ja) oder zurückstellen, am Ende nachzählen.',
  aktionen: LIEFERWOCHE_AKTIONEN,
  kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
