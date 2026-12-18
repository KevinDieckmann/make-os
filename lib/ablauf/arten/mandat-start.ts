// ─── Ablauf-Art „Mandat starten“ (Onboarding; 18.12., Vision Control, Paket A4) — Bereich Business ─────────────────────────────────────────
// Ein Mandat von „angenommen“ bis „Onboarding durch“ führen — auf dem VORHANDENEN Fulfillment (Fall, Onboarding-Stand), gelesen wie ein Klick der Person:
//   starten (Ablauf)  `mandat` Pflicht, `vorlage` (fp-… bzw. pz-…) optional — sonst die vorgeschlagene Vorlage des Mandats (Fulfillment › Kandidaten). In `daten`
//                     nur Kennungen. Schritte: „Lieferung starten“ · die acht Onboarding-Punkte (feste Kennungen aus `ONBOARDING_SPRUNG`) · „Abschluss“; jeder mit
//                     `ziel { seite: 'fall', kennung: <Mandat> }` — die Bühne öffnet den Fall.
//   starten           Schritt 1: Fall anlegen — aus der eigenen Sitzung (Schritt-Leiste) direkt über POST /api/fulfillment/fall, sonst Karte `fall_starten` zum Ja
//                     (das Fulfillment schreibt nie über den Dienstweg). Wiederholbar (`anfrageId` aus dem Ablauf; ein Mandat hat höchstens einen Fall).
//   erledigt          Schritt 1: steht der Fall? Onboarding-Punkte: NUR nachgeschaut (`OnboardingStand.erfuellt`/`entfaellt`) — das Onboarding wird aus dem
//                     Fall abgeleitet, nie von Hand abgehakt; fehlt er, sagt die Antwort, wo er auf der Bühne erledigt wird.
//   ueberspringen · abschliessen (zählt x/8 erfüllt) — schreibt nichts.
// Antworten an Manni: Kennungen, Zahlen und feste Sätze (VISION_CONTROL_BAU.md › 4); Kunde/Firma nur in `anzeige` über die Bühnen-Prüfung.

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';

export const MANDAT_START_ART = 'mandat-start';
export const MS = { start: 'start', abschluss: 'abschluss' } as const;
/** Die acht Onboarding-Punkte in fester Reihenfolge (Kennungen wie `OnboardingSchluessel` — nie ändern). */
export const MS_ONBOARDING = ['willkommen', 'kickoff', 'vereinbarung', 'playbook', 'stakeholder', 'wertkonto', 'entscheidungslog', 'f0'] as const;
const MANDAT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const VORLAGE = /^(fp|pz)-[A-Za-z0-9_-]{2,90}$/;

export interface MsDaten { mandat: string; vorlage: string }
const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

export function msDaten(a: Pick<Ablauf, 'daten'>): MsDaten {
  const d = a.daten as Partial<MsDaten>;
  return { mandat: typeof d.mandat === 'string' ? d.mandat : '', vorlage: typeof d.vorlage === 'string' ? d.vorlage : '' };
}

/** Rein (getestet): die Schritte — Start, acht Onboarding-Punkte, Abschluss. */
export function msSchritte(mandat: string, texte: Readonly<Record<string, { text: string }>>): AblaufAnfang['schritte'] {
  const ziel = { seite: 'fall', kennung: mandat };
  return [
    { id: MS.start, titel: 'Lieferung starten', zusatz: 'Fall anlegen — auf ein Ja', ziel },
    ...MS_ONBOARDING.map(s => ({ id: `ob-${s}`, titel: String(texte[s]?.text ?? s).slice(0, 120), zusatz: 'Onboarding', ziel })),
    { id: MS.abschluss, titel: 'Abschluss' },
  ];
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const mandat = typeof start.eingabe.mandat === 'string' ? start.eingabe.mandat.trim() : '';
  if (!MANDAT.test(mandat)) return nein(400, 'Welches Mandat? (mandat — Kennung aus mandate_lage bzw. lieferung_lage)');
  let vorlage = typeof start.eingabe.vorlage === 'string' ? start.eingabe.vorlage.trim() : '';
  if (vorlage && !VORLAGE.test(vorlage)) return nein(400, 'vorlage: Kennung einer Paket-Vorlage (fp-…) oder eines Prozesses (pz-…).');
  const L = await import('@/lib/manni/lieferung-werkzeuge');
  const f = await L.fallLesenKlick(start.person, mandat);
  if (!f.ok) return nein(f.status, f.fehler);
  if (f.fall?.vorlageId) vorlage = vorlage || f.fall.vorlageId;
  if (!vorlage) {
    const k = await L.fulfillmentKurz(start.person);
    const v = k.ok ? k.kandidaten.find(x => x.mandatId === mandat) : undefined;
    vorlage = v?.vorlage ?? v?.prozess ?? '';
  }
  if (!vorlage) return nein(409, `Für Mandat ${mandat} ist keine Vorlage vorgeschlagen — bitte „vorlage“ (fp-…) angeben (lieferung_lage nennt die Vorlagen). Nichts gestartet.`);
  const { ONBOARDING_SPRUNG } = await import('@/lib/fulfillment/prozesse/reise');
  const daten: MsDaten = { mandat, vorlage };
  return { ok: true, titel: `Mandat starten · Onboarding`, schritte: msSchritte(mandat, ONBOARDING_SPRUNG), daten: daten as unknown as Record<string, unknown> };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const d = msDaten(a);
  const { buehnenTitel } = await import('./lieferwoche');
  const t = (await buehnenTitel(k.person, 'fall', [d.mandat]).catch(() => new Map<string, string>())).get(d.mandat);
  return t ? a.schritte.map(s => (s.id === MS.start ? { ...s, titel: `Lieferung starten · ${t}`.slice(0, 120) } : s)) : a.schritte;
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = msDaten(a);
  const L = await import('@/lib/manni/lieferung-werkzeuge');
  if (typeof e.mandat === 'string' && e.mandat && e.mandat !== d.mandat) return nein(409, `Dieser Ablauf startet Mandat ${d.mandat} — die Angabe gehört zu einem anderen. Nichts geändert.`);

  if (e.aktion === 'abschliessen') {
    const f = await L.fallLesenKlick(k.person, d.mandat);
    const s = f.ok ? f.onboarding?.schritte ?? [] : [];
    const erf = s.filter(x => x.erfuellt || x.entfaellt).length;
    return { ok: true, fertig: true, abschlussSchritt: MS.abschluss, meldung: `Mandat ${d.mandat}: ${f.ok && f.fall ? 'Lieferung läuft' : 'Lieferung nicht gestartet'} · Onboarding ${erf}/${s.length || MS_ONBOARDING.length} erfüllt.` };
  }
  const i = a.stelle;
  const s = a.schritte[i];
  if (!s) return nein(409, 'Alle Schritte sind durch — jetzt nur noch „abschliessen“.');
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: s.zustand === 'wartet_ja' ? 'zurückgestellt — die Karte bleibt im Stapel' : 'zurückgestellt', meldung: `Schritt ${i + 1} zurückgestellt.` };

  const f = await L.fallLesenKlick(k.person, d.mandat);
  if (!f.ok) return nein(f.status, f.fehler);

  if (s.id === MS.start) {
    if (f.fall) return { ok: true, schritt: 'fertig', zusatz: 'Fall läuft', meldung: `Mandat ${d.mandat}: die Lieferung steht (Vorlage ${f.fall.vorlageId ?? d.vorlage}). Weiter mit dem Onboarding.` };
    if (e.aktion === 'erledigt') return nein(409, s.zustand === 'wartet_ja' ? `Der Start wartet noch auf das Ja (Karte ${s.vorschlagId ?? '—'}).` : 'Noch kein Fall — „starten“ oder „ueberspringen“.');
    if (e.aktion !== 'starten') return nein(400, 'Hier gehen starten · erledigt · ueberspringen · abschliessen.');
    if (s.zustand === 'wartet_ja' && s.vorschlagId) return nein(409, `Für den Start liegt schon die Karte ${s.vorschlagId} im Stapel — erst ihr Ja oder Nein.`);
    if (k.sitzung && !k.fremdGelesen) {
      const r = await L.wieKlick('/api/fulfillment/fall', 'POST', k.person, { body: { aktion: 'starten', mandatId: d.mandat, vorlageId: d.vorlage, anfrageId: `${a.id}-start`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) } });
      if (r.status >= 400 || r.json.ok === false) return nein(r.status >= 400 ? r.status : 409, `Nicht gestartet (${r.status}) — die Bühne zeigt das Mandat.`);
      return { ok: true, schritt: 'fertig', zusatz: 'Fall angelegt', meldung: `Mandat ${d.mandat}: Lieferung mit Vorlage ${d.vorlage} gestartet. Weiter mit dem Onboarding.` };
    }
    const karte = await L.lieferKarte('fall_starten', { mandat: d.mandat, vorlage: d.vorlage }, k.person, { ...(k.fremdGelesen ? { fremdGelesen: true } : {}), begruendung: 'Aus „Mandat starten“' });
    if (!karte.ok) return nein(karte.status, karte.fehler);
    return {
      ok: true, schritt: 'wartet_ja', vorschlagId: karte.vorschlagId, zusatz: 'Start wartet auf dein Ja',
      meldung: `VORGESCHLAGEN, NICHT AUSGEFÜHRT — der Start der Lieferung für Mandat ${d.mandat} (Vorlage ${d.vorlage}) liegt als Karte ${karte.vorschlagId} im Freigabe-Stapel; angelegt wird nur auf das Ja der Person in ihrer eigenen Sitzung. Danach „erledigt“.`,
    };
  }

  if (e.aktion !== 'erledigt') return nein(400, 'Hier gehen erledigt · ueberspringen · abschliessen (das Onboarding wird im Fall erledigt, nie von Hand abgehakt).');
  if (!f.fall) return nein(409, 'Erst die Lieferung starten (Schritt 1) — ohne Fall gibt es kein Onboarding.');
  const schluessel = s.id.replace(/^ob-/, '');
  const ob = f.onboarding?.schritte?.find(x => x.schluessel === schluessel);
  if (ob?.erfuellt || ob?.entfaellt) return { ok: true, schritt: 'fertig', zusatz: ob.erfuellt ? 'erfüllt' : 'entfällt', meldung: `Onboarding „${schluessel}“ ${ob.erfuellt ? 'erfüllt' : 'entfällt'}.` };
  const { ONBOARDING_SPRUNG } = await import('@/lib/fulfillment/prozesse/reise');
  const wo = (ONBOARDING_SPRUNG as Record<string, { text: string; reiter: string }>)[schluessel];
  return nein(409, `Onboarding „${schluessel}“ ist noch offen — das geht auf der Bühne im Fall (${wo ? `${wo.text}, Reiter ${wo.reiter}` : 'Reiter Reise'}); danach „erledigt“ oder „ueberspringen“.`);
}

async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = msDaten(a);
  const s = a.schritte[a.stelle];
  if (!s) return { ok: true, text: 'Alle Schritte sind durch — es fehlt nur noch „abschliessen“.' };
  return {
    ok: true,
    text: `Mandat ${d.mandat} (Vorlage ${d.vorlage}) · Schritt ${a.stelle + 1} von ${a.schritte.length}: ${s.id === MS.start ? 'Lieferung starten — „starten“ (aus dem Gespräch als Karte zum Ja) oder „erledigt“, wenn der Fall schon steht' : `Onboarding „${s.id.replace(/^ob-/, '')}“ — wird im Fall erledigt, dann „erledigt“ (nachgeschaut)`}. Einzelheiten: lieferung_lage mit mandat. Möglich: ${s.id === MS.start ? 'starten · ' : ''}erledigt · ueberspringen · abschliessen.`,
  };
}

export const MANDAT_START_AKTIONEN = ['starten', 'erledigt', 'ueberspringen', 'abschliessen'] as const;

export const MANDAT_START: AblaufArt = {
  art: MANDAT_START_ART,
  bereich: 'business',
  titel: 'Mandat starten',
  beschreibung: 'Ein Mandat in die Lieferung bringen: Fall starten (aus dem Gespräch nur als Karte zum Ja), dann die acht Onboarding-Punkte nacheinander — jeder wird im Fall erledigt und hier nur nachgeschaut.',
  aktionen: MANDAT_START_AKTIONEN,
  kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
