// ─── Ablauf-Art „Fristen-Durchgang Unternehmen“ (18.12., Vision Control, Paket A6) — Bereich Business ──────────────────────────────────────
// Die Pflichten & Fristen der eigenen Gesellschaften nacheinander durchgehen — auf dem VORHANDENEN Schild, ohne zweiten Schreibweg:
//   starten       friert die Pflichten ein, die jetzt zählen (dieselbe Auswahl wie `unternehmen_lage`: überfällig, fällig, offen mit Frist in ≤ 30 Tagen;
//                 früheste Frist zuerst). In `daten` stehen NUR Gesellschafts-Kennung, Regel-Kennung, Periode, Frist und Status beim Start.
//                 Je Pflicht ein Schritt mit `ziel { seite: 'pflichten', kennung: <Gesellschaft> }` (die Bühne öffnet den Pflichten-Kalender DIESER
//                 Gesellschaft), am Ende „Abschluss“. Zugang wie der Head of Recht (`rechtZugangFuer`: volles Mitglied im Haushalt der Inhaber).
//   erledigt      vermerkt „erledigt am“ (Vorgabe heute) über die EINE Schreibstelle des Schilds — PATCH /api/gesellschaften/schild `vermerk` über `innen()`
//                 im Namen der Person, mit dem Stand des Eintrags (409 bei gleichzeitiger Änderung). Ein interner Vermerk; nach fremdem Text nur als Karte.
//                 Wiederholbar: steht der Vermerk schon, wird nichts doppelt geschrieben.
//   ueberspringen zurückstellen.
//   abschliessen  zählt nach (erledigt · weiter offen) — schreibt nichts.
// Grenze RDG: Titel, Frist und Fundstelle kommen aus dem festen Katalog des Schilds — nie eine rechtliche Bewertung („keine Rechtsberatung“).

import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';

export const FRISTEN_DURCHGANG_ART = 'fristen-durchgang';
export const FD = { maxPosten: 30, abschluss: 'abschluss' } as const;
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const RDG = 'Keine Rechtsberatung — Fristen und Fundstellen anwaltlich bzw. steuerlich prüfen lassen.';

/** Eine eingefrorene Pflicht: nur Kennungen und Zahlen beim Start. */
export interface FdPosten { g: string; regel: string; periode: string; frist: string; status: string }
export interface FdDaten { start: string; posten: FdPosten[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

export function fdDaten(a: Pick<Ablauf, 'daten'>): FdDaten {
  const d = a.daten as Partial<FdDaten>;
  return { start: typeof d.start === 'string' ? d.start : '', posten: Array.isArray(d.posten) ? (d.posten as FdPosten[]).filter(p => p && typeof p.g === 'string' && typeof p.regel === 'string' && typeof p.periode === 'string') : [] };
}

type LageG = { id: string; pflichten: readonly { regelId: string; periode: string; frist: string; status: string; inTagen: number; schluessel: string; titel: string; periodeLabel: string; norm: string }[] };

/** Rein (getestet): die Pflichten, die der Durchgang einfriert — dieselbe Auswahl wie `unternehmen_lage`, höchstens `FD.maxPosten`. */
export function fdPostenAus(gesellschaften: readonly LageG[], horizontTage = 30): FdPosten[] {
  return gesellschaften.flatMap(g => g.pflichten
    .filter(p => p.status === 'ueberfaellig' || p.status === 'faellig' || (p.status === 'offen' && p.inTagen <= horizontTage))
    .map(p => ({ g: g.id, regel: p.regelId, periode: p.periode, frist: p.frist, status: p.status, s: p.schluessel })))
    .sort((a, b) => a.frist.localeCompare(b.frist) || a.g.localeCompare(b.g) || a.s.localeCompare(b.s))
    .slice(0, FD.maxPosten).map(({ s: _s, ...p }) => p);
}

async function lesen(person: string, heute: string) {
  const { rechtZugangFuer } = await import('@/lib/recht/server');
  const z = await rechtZugangFuer(person);
  if (!z) return null;
  const { unternehmenLage } = await import('@/lib/gesellschaften/schild-server');
  return { z, lage: await unternehmenLage(z.haushalt, heute) };
}
const KEIN_ZUGANG = 'Den Fristen-Durchgang gibt es nur für volle Mitglieder im Haushalt des Inhabers (Firmen-Akte).';

const pflichtVon = (lage: { gesellschaften: readonly LageG[] }, p: FdPosten) =>
  lage.gesellschaften.find(g => g.id === p.g)?.pflichten.find(x => x.regelId === p.regel && x.periode === p.periode) ?? null;
const STATUS_WORT: Record<string, string> = { ueberfaellig: 'überfällig', faellig: 'fällig', offen: 'offen', erledigt: 'erledigt', 'nicht-zutreffend': 'nicht zutreffend' };
const fertigStatus = (s: string) => s === 'erledigt' || s === 'nicht-zutreffend';

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const l = await lesen(start.person, start.heute);
  if (!l) return nein(403, KEIN_ZUGANG);
  const posten = fdPostenAus(l.lage.gesellschaften);
  if (!posten.length) return nichtsZuTun('Keine Pflicht ist überfällig, fällig oder in den nächsten 30 Tagen offen — nichts gestartet.');
  const daten: FdDaten = { start: start.heute, posten };
  return {
    ok: true,
    titel: `Fristen-Durchgang · ${posten.length} Pflicht${posten.length === 1 ? '' : 'en'}`,
    schritte: [
      ...posten.map((p, i) => ({ id: `p${i + 1}`, titel: `Pflicht ${i + 1}`, zusatz: `${STATUS_WORT[p.status] ?? p.status} · Frist ${p.frist}`, ziel: { seite: 'pflichten', kennung: p.g } })),
      { id: FD.abschluss, titel: 'Abschluss', zusatz: 'Fristen-Durchgang abschließen' },
    ],
    daten: daten as unknown as Record<string, unknown>,
  };
}

/** Anzeige: Titel und Periode der Pflicht aus dem festen Katalog, dazu die Gesellschaft (eigene Angabe) — nur für die Oberfläche. */
async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const { localDay } = await import('@/lib/zeit');
  const l = await lesen(k.person, localDay());
  if (!l) return a.schritte;
  const d = fdDaten(a);
  return a.schritte.map((s, i) => {
    const p = d.posten[i];
    if (!p || s.id === FD.abschluss) return s;
    const g = l.lage.gesellschaften.find(x => x.id === p.g);
    const x = pflichtVon(l.lage, p);
    if (!g || !x) return { ...s, titel: 'Pflicht nicht mehr im Kalender' };
    return { ...s, titel: `${x.titel} (${x.periodeLabel})`.slice(0, 160), zusatz: [g.name, s.zusatz].filter(Boolean).join(' · ').slice(0, 200) };
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = fdDaten(a);
  const l = await lesen(k.person, k.heute);
  if (!l) return nein(403, KEIN_ZUGANG);

  if (e.aktion === 'abschliessen') {
    let erledigt = 0, offen = 0;
    for (const p of d.posten) {
      const x = pflichtVon(l.lage, p);
      if (!x) continue;
      if (fertigStatus(x.status)) erledigt++; else offen++;
    }
    return { ok: true, fertig: true, abschlussSchritt: FD.abschluss, meldung: `Fristen-Durchgang abgeschlossen: ${d.posten.length} Pflichten — ${erledigt} erledigt bzw. nicht zutreffend, ${offen} weiter offen. ${RDG}` };
  }

  const i = a.stelle;
  const p = d.posten[i];
  const s = a.schritte[i];
  if (!p || !s) return nein(409, 'Alle Pflichten sind durch — jetzt nur noch „abschliessen“.');
  const rest = Math.max(0, d.posten.length - i - 1);

  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'zurückgestellt', meldung: `Pflicht ${i + 1} (${p.regel}|${p.periode}) zurückgestellt — noch ${rest} offen.` };
  if (e.aktion !== 'erledigt') return nein(400, 'Aktion unbekannt — im Fristen-Durchgang: erledigt · ueberspringen · abschliessen.');

  const x = pflichtVon(l.lage, p);
  if (!x) return { ok: true, schritt: 'uebersprungen', zusatz: 'nicht mehr im Kalender', meldung: `Pflicht ${i + 1} (${p.regel}|${p.periode}) steht nicht mehr im Pflichten-Kalender — übersprungen.` };
  if (fertigStatus(x.status)) return { ok: true, schritt: 'fertig', zusatz: STATUS_WORT[x.status], meldung: `Pflicht ${i + 1} (${p.regel}|${p.periode}) ist schon ${STATUS_WORT[x.status]} vermerkt — nichts doppelt geschrieben. Noch ${rest} offen.` };

  const am = e.am === undefined || e.am === null || e.am === '' ? undefined : String(e.am);
  if (am !== undefined && (!TAG.test(am) || am > k.heute)) return nein(400, 'am ist ein Tag JJJJ-MM-TT, höchstens heute.');

  // Nach fremdem Text im Gespräch: nur als Karte (das Ja führt genau diesen Zug aus).
  if (brauchtKarte(k)) {
    return zugAlsKarte(k, {
      ablaufId: a.id, gruppe: 'business', titel: 'Pflicht als erledigt vermerken', nachher: `Fristen-Durchgang: Pflicht ${i + 1} wird als erledigt${am ? ` am ${am}` : ''} vermerkt (Unternehmen › Pflichten).`,
      eingabe: { aktion: 'erledigt', ...(am ? { am } : {}) }, zusatz: 'Vermerk wartet auf dein Ja',
      meldung: v => `VORGESCHLAGEN, NICHT VERMERKT — Pflicht ${i + 1} (${p.regel}|${p.periode}): der Vermerk liegt als Karte ${v} im Freigabe-Stapel. Behaupte NICHT, er sei gesetzt.`,
    });
  }

  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
  const lesenR = await innen('/api/gesellschaften/schild', 'GET', null, k.person);
  if (innenNein(lesenR)) return nein(lesenR.status, innenFehler(lesenR));
  const eintrag = (lesenR.json.eintraege as { id: string; stand: string }[] | undefined)?.find(x2 => x2.id === p.g);
  if (!eintrag) return nein(404, `Die Gesellschaft ${p.g} führt das Schild nicht mehr — „ueberspringen“.`);
  const r = await innen('/api/gesellschaften/schild', 'PATCH', { id: p.g, stand: eintrag.stand, vermerk: { regelId: p.regel, periode: p.periode, status: 'erledigt', ...(am ? { am } : {}) } }, k.person);
  if (innenNein(r)) return nein(r.status, innenFehler(r));
  return { ok: true, schritt: 'fertig', zusatz: `erledigt am ${am ?? k.heute}`, wirkt: true, meldung: `Pflicht ${i + 1} (${p.regel}|${p.periode}) als erledigt am ${am ?? k.heute} vermerkt. Noch ${rest} offen.` };
}

/** Der aktuelle Schritt für Manni — Titel, Frist und Fundstelle aus dem festen Katalog, keine Angaben Dritter. */
async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
  const d = fdDaten(a);
  const p = d.posten[a.stelle];
  if (!p) return { ok: true, text: 'Alle Pflichten sind durch — es fehlt nur noch „abschliessen“.' };
  const l = await lesen(k.person, k.heute);
  if (!l) return nein(403, KEIN_ZUGANG);
  const x = pflichtVon(l.lage, p);
  if (!x) return { ok: true, text: `Aktuelle Pflicht ${a.stelle + 1} von ${d.posten.length} (${p.regel}|${p.periode}, Gesellschaft ${p.g}): nicht mehr im Kalender — „ueberspringen“.` };
  return {
    ok: true,
    text: `Aktuelle Pflicht ${a.stelle + 1} von ${d.posten.length}: ${x.titel} (${x.periodeLabel}) · Gesellschaft ${p.g} · Frist ${x.frist} (${x.inTagen < 0 ? `seit ${-x.inTagen} Tagen überfällig` : `in ${x.inTagen} Tagen`}) · ${STATUS_WORT[x.status] ?? x.status} · ${x.norm}. Möglich: erledigt (optional am) · ueberspringen · abschliessen. ${RDG}`,
  };
}

export const FRISTEN_DURCHGANG_AKTIONEN = ['erledigt', 'ueberspringen', 'abschliessen'] as const;

export const FRISTEN_DURCHGANG: AblaufArt = {
  art: FRISTEN_DURCHGANG_ART,
  bereich: 'business',
  titel: 'Fristen-Durchgang Unternehmen',
  beschreibung: 'Die überfälligen, fälligen und bald fälligen Pflichten der Gesellschaften nacheinander: je Pflicht als erledigt vermerken oder zurückstellen, am Ende nachzählen. Keine Rechtsberatung.',
  aktionen: FRISTEN_DURCHGANG_AKTIONEN,
  kategorien: ['finanzen'],
  schritteFuer, weiter, anzeige, lage,
};
