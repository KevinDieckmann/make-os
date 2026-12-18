// ─── Ablauf-Art „Freigaben-Durchgang“ (18.12., Vision Control, Paket A6) — Bereich Business ────────────────────────────────────────────────
// Die offenen Karten im Freigabe-Stapel (Fach Business) Karte für Karte durchgehen — Manni ZEIGT und ERKLÄRT, das Ja oder Nein ist IMMER der Klick der
// Person in ihrer eigenen Sitzung (Stapel bzw. die Karte, die Vision Control bei `wartet_ja` zeigt). Diese Art schreibt NICHTS und legt KEINE Karte:
//   starten       friert die offenen Karten der Person im Bereich ein (`vorschlaegeFuer` — dieselbe Filterstelle wie die Seite), älteste zuerst. In `daten`
//                 stehen NUR Kennung, Werkzeug, Rechteklasse der Wirkung — nie der Kartentitel (er kann Namen Dritter tragen). Je Karte ein Schritt mit
//                 `ziel { seite: 'stapel' }`, am Ende „Abschluss“. Karten dieses Ablaufs selbst (`ablauf_weiter`) zählen nicht mit.
//   zeigen        der Schritt steht auf `wartet_ja` mit der Kennung DIESER Karte — die Oberfläche legt sie zum Klick vor (`freigabeZeigen`). Ist sie schon
//                 entschieden, ist der Schritt fertig.
//   erledigt      sieht nach, ob die Person entschieden hat (freigegeben · abgelehnt · …) — erst dann ist der Schritt fertig; sonst 409.
//   ueberspringen zurückstellen (die Karte bleibt im Stapel).
//   abschliessen  zählt nach (freigegeben · abgelehnt · weiter offen) — schreibt nichts.
// Antworten an Manni: nur Kennung, Werkzeug, Wirkung, Alter, Status.

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';

export const FREIGABEN_DURCHGANG_ART = 'freigaben-durchgang';
export const FG = { maxKarten: 30, abschluss: 'abschluss', bereich: 'business' as const } as const;

/** Eine eingefrorene Karte: nur Kennung, Werkzeug und Wirkung. */
export interface FgKarte { id: string; werkzeug: string; rechte?: string }
export interface FgDaten { start: string; karten: FgKarte[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

export function fgDaten(a: Pick<Ablauf, 'daten'>): FgDaten {
  const d = a.daten as Partial<FgDaten>;
  return { start: typeof d.start === 'string' ? d.start : '', karten: Array.isArray(d.karten) ? (d.karten as FgKarte[]).filter(k => k && typeof k.id === 'string' && typeof k.werkzeug === 'string') : [] };
}

/** Rein (getestet): welche Karten der Durchgang einfriert — offen, nicht die eigenen Ablauf-Karten, älteste zuerst, höchstens `FG.maxKarten`. */
export function fgKartenAus(karten: readonly { id: string; werkzeug: string; rechte?: string; zeit: string }[]): FgKarte[] {
  return [...karten].filter(k => k.werkzeug !== 'ablauf_weiter').sort((a, b) => a.zeit.localeCompare(b.zeit) || a.id.localeCompare(b.id))
    .slice(0, FG.maxKarten).map(k => ({ id: k.id, werkzeug: k.werkzeug, ...(k.rechte ? { rechte: k.rechte } : {}) }));
}

/** Alle Karten der Person im Bereich (jeder Status) — dieselbe Sicht wie die Seite. */
async function kartenDerPerson(person: string) {
  const { vorschlaegeFuer } = await import('@/lib/manni/stapel');
  return new Map((await vorschlaegeFuer(person, undefined, FG.bereich)).map(v => [v.id, v]));
}

const STATUS_WORT: Record<string, string> = { offen: 'offen', in_arbeit: 'in Arbeit', freigegeben: 'freigegeben', abgelehnt: 'abgelehnt', fehlgeschlagen: 'fehlgeschlagen' };
const entschieden = (s?: string) => !!s && s !== 'offen' && s !== 'in_arbeit';

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const { offeneKartenKurz } = await import('@/lib/manni/unternehmen-werkzeuge');
  const offen = await offeneKartenKurz(start.person, FG.bereich);
  const karten = fgKartenAus(offen);
  if (!karten.length) return nein(409, 'Im Freigabe-Stapel (Business) liegt keine offene Karte — nichts gestartet.');
  const mehr = offen.filter(k => k.werkzeug !== 'ablauf_weiter').length - karten.length;
  const { rechteWort } = await import('@/lib/manni/unternehmen-werkzeuge');
  const daten: FgDaten = { start: start.heute, karten };
  return {
    ok: true,
    titel: `Freigaben-Durchgang · ${karten.length} Karte${karten.length === 1 ? '' : 'n'}${mehr > 0 ? ` (+${mehr} später)` : ''}`,
    schritte: [
      ...karten.map((k, i) => ({ id: `k${i + 1}`, titel: `Karte ${i + 1}`, zusatz: rechteWort(k.rechte), ziel: { seite: 'stapel' } })),
      { id: FG.abschluss, titel: 'Abschluss', zusatz: 'Freigaben-Durchgang abschließen' },
    ],
    daten: daten as unknown as Record<string, unknown>,
  };
}

/** Anzeige: der Kartentitel aus dem Stapel (nur für die Oberfläche, nie an Manni). */
async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const je = await kartenDerPerson(k.person);
  const d = fgDaten(a);
  return a.schritte.map((s, i) => {
    const c = d.karten[i];
    if (!c || s.id === FG.abschluss) return s;
    const v = je.get(c.id);
    if (!v) return { ...s, titel: 'Karte nicht mehr sichtbar' };
    return { ...s, titel: String(v.titel ?? s.titel).slice(0, 160), zusatz: [s.zusatz, entschieden(v.status) ? STATUS_WORT[v.status] : ''].filter(Boolean).join(' · ') };
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = fgDaten(a);
  const je = await kartenDerPerson(k.person);

  if (e.aktion === 'abschliessen') {
    let frei = 0, ab = 0, offen = 0;
    for (const c of d.karten) {
      const s = je.get(c.id)?.status;
      if (s === 'freigegeben') frei++; else if (s === 'abgelehnt') ab++; else if (!entschieden(s)) offen++;
    }
    return { ok: true, fertig: true, abschlussSchritt: FG.abschluss, meldung: `Freigaben-Durchgang abgeschlossen: ${d.karten.length} Karten — ${frei} freigegeben, ${ab} abgelehnt, ${offen} weiter offen.` };
  }

  const i = a.stelle;
  const c = d.karten[i];
  const s = a.schritte[i];
  if (!c || !s) return nein(409, 'Alle Karten sind durch — jetzt nur noch „abschliessen“.');
  const rest = Math.max(0, d.karten.length - i - 1);

  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'zurückgestellt — die Karte bleibt im Stapel', meldung: `Karte ${i + 1} (${c.id}) zurückgestellt — noch ${rest} offen.` };

  const v = je.get(c.id);
  if (!v) return { ok: true, schritt: 'uebersprungen', zusatz: 'nicht mehr sichtbar', meldung: `Karte ${i + 1} (${c.id}) ist in dieser Sicht nicht mehr da — übersprungen.` };
  if (entschieden(v.status)) return { ok: true, schritt: 'fertig', zusatz: STATUS_WORT[v.status] ?? v.status, meldung: `Karte ${i + 1} (${c.id}) ist ${STATUS_WORT[v.status] ?? v.status} — erledigt. Noch ${rest} offen.` };

  if (e.aktion === 'erledigt') return nein(409, `Die Karte ${c.id} wartet noch auf den Klick der Person — Freigeben oder Ablehnen kann nur sie.`);
  if (e.aktion !== 'zeigen') return nein(400, 'Aktion unbekannt — im Freigaben-Durchgang: zeigen · erledigt · ueberspringen · abschliessen.');
  // Keine neue Karte, keine Wirkung: der Schritt zeigt auf die VORHANDENE Karte; die Oberfläche legt sie zum Klick vor.
  return {
    ok: true, schritt: 'wartet_ja', vorschlagId: c.id, zusatz: 'wartet auf deinen Klick',
    meldung: `Karte ${i + 1} (${c.id}, ${c.werkzeug}) liegt zum Klick vor — erkläre, was sie bewirkt, und frag nach dem Ja oder Nein. Du kannst NICHT freigeben; danach „erledigt“.`,
  };
}

/** Der aktuelle Schritt für Manni — Kennung, Werkzeug, Wirkung, Alter; der Kartentitel steht nur auf der Bühne. */
async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
  const d = fgDaten(a);
  const c = d.karten[a.stelle];
  if (!c) return { ok: true, text: 'Alle Karten sind durch — es fehlt nur noch „abschliessen“.' };
  const { rechteWort } = await import('@/lib/manni/unternehmen-werkzeuge');
  const v = (await kartenDerPerson(k.person)).get(c.id);
  const alt = v ? Math.max(0, Math.floor((Date.now() - new Date(v.zeit).getTime()) / 86_400_000)) : null;
  return {
    ok: true,
    text: `Aktuelle Karte ${a.stelle + 1} von ${d.karten.length}: ${c.id} · ${c.werkzeug} · ${rechteWort(c.rechte)}${alt !== null ? ` · seit ${alt} Tagen` : ''} · ${v ? STATUS_WORT[v.status] ?? v.status : 'nicht mehr sichtbar'}${v?.fremdGelesen ? ' · nach fremdem Text entstanden' : ''}. Titel und Vorher/Nachher sieht die Person auf der Karte. Möglich: zeigen · erledigt (nach ihrem Klick) · ueberspringen · abschliessen. Freigeben kann nur die Person.`,
  };
}

export const FREIGABEN_DURCHGANG_AKTIONEN = ['zeigen', 'erledigt', 'ueberspringen', 'abschliessen'] as const;

export const FREIGABEN_DURCHGANG: AblaufArt = {
  art: FREIGABEN_DURCHGANG_ART,
  bereich: 'business',
  titel: 'Freigaben-Durchgang',
  beschreibung: 'Die offenen Karten im Freigabe-Stapel nacheinander: Manni legt jede zum Klick vor und erklärt sie — freigeben oder ablehnen kann nur die Person; zurückstellen geht, am Ende nachzählen.',
  aktionen: FREIGABEN_DURCHGANG_AKTIONEN,
  kategorien: [],
  schritteFuer, weiter, anzeige, lage,
};
