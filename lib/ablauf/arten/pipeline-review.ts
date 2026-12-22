// ─── Ablauf-Art „Pipeline-Review“ (18.12., Vision Control, Paket A1 „Vertrieb komplett“) — Bereich Business ─────────────────────────────────
// „Lass uns die Pipeline durchgehen“: die offenen Deals der Person, nach Dringlichkeit (Deal-Ampel `gesundheit`: rot vor gelb vor grün, dann der
// fällige bzw. fehlende nächste Schritt). Gelesen NUR über `crmSicht`. Start friert je Deal nur Kennung, Stufe und Ampel ein; je Deal ein Schritt mit
// `ziel { seite: 'deal', kennung }`, am Ende „Abschluss“ mit Bilanz (Zahlen aus `prognose`).
//   naechster  nächster Schritt mit Datum (ab heute)            ┐ alle über PATCH /api/crm/bestand (Liste `chancen`, op `teil`, mit Stand) per `innen()` —
//   stufe      neue Stufe (offen → nächster Schritt Pflicht;     │ dieselben Deal-Regeln wie die Deal-Akte (der Server prüft: offene Stufe braucht einen
//              verloren → Grund; geparkt → Grund + Wiedervorlage)│ nächsten Schritt ab heute, verloren einen Grund, geparkt eine Wiedervorlage).
//   parken     = Stufe „geparkt“ mit Grund und Wiedervorlage    ┘ Interne Buchführung: direkt im eigenen Gespräch, nach fremdem Text nur als Karte.
//   ueberspringen · abschliessen (schreibt nichts).
// Antworten an Manni: nur Kennungen, Stufen, Ampelfarben, Daten, Zahlen — kein Deal-Titel, kein Name, kein Text des nächsten Schritts.

import { standVon } from '@/lib/crm/crm-stand';
import type { Chance } from '@/lib/crm/typen';
import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';
import { euroText } from '@/lib/finanzen/beleg-betrag';
import { localDay } from '@/lib/zeit';

export const PIPELINE_REVIEW_ART = 'pipeline-review';
export const PR = { anzahl: 15, anzahlMin: 1, anzahlMax: 40, schrittZeichen: 300, grundZeichen: 300, abschluss: 'abschluss' } as const;
export const PIPELINE_REVIEW_AKTIONEN = ['naechster', 'stufe', 'parken', 'ueberspringen', 'abschliessen'] as const;
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const AMPEL_RANG: Readonly<Record<string, number>> = { rot: 0, gelb: 1, gruen: 2 };

export interface PrEintrag { dealId: string; stufe: string; ampel: string; ergebnis?: 'naechster' | 'stufe' | 'geparkt' | 'verloren' | 'gewonnen'; neueStufe?: string }
export interface PrDaten { datum: string; eintraege: PrEintrag[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

export function prDaten(a: Pick<Ablauf, 'daten'>): PrDaten {
  const d = a.daten as Partial<PrDaten>;
  return { datum: typeof d.datum === 'string' ? d.datum : '', eintraege: Array.isArray(d.eintraege) ? (d.eintraege as PrEintrag[]).filter(x => x && typeof x.dealId === 'string') : [] };
}

/** Die Deals der Runde (rein): offen, der Person (oder „beide“), nach Ampel, dann fehlender/frühester nächster Schritt. */
export function dealsDerRunde(chancen: readonly Chance[], person: string, ampelVon: (c: Chance) => string, offen: readonly string[], n: number): { c: Chance; ampel: string }[] {
  return chancen
    .filter(c => offen.includes(c.stufe) && (c.besitzer === person || c.besitzer === 'beide') && !(c as { geloeschtAm?: string }).geloeschtAm)
    .map(c => ({ c, ampel: ampelVon(c) }))
    .sort((a, b) => (AMPEL_RANG[a.ampel] ?? 3) - (AMPEL_RANG[b.ampel] ?? 3) || (a.c.naechsterSchritt?.datum ?? '').localeCompare(b.c.naechsterSchritt?.datum ?? '') || a.c.id.localeCompare(b.c.id))
    .slice(0, n);
}

/** Bilanz des Reviews (rein; nur Zahlen und Deal-Kennungen) — und was morgen zuerst dran ist. */
export interface PrBilanz {
  deals: number; naechster: number; stufe: number; geparkt: number; verloren: number; gewonnen: number; offen: number;
  pipeline?: { offen: number; gewichtet: number; ohneSchritt: number };
  morgen: { ohneSchritt: string[]; ueberfaellig: string[]; offen: string[] };
}
export function prBilanz(d: Pick<PrDaten, 'eintraege'>, jetzt: { offeneDeals: readonly Chance[]; heute: string; pipeline?: PrBilanz['pipeline'] }): PrBilanz {
  const n = (y: string) => d.eintraege.filter(z => z.ergebnis === y).length;
  return {
    deals: d.eintraege.length, naechster: n('naechster'), stufe: n('stufe'), geparkt: n('geparkt'), verloren: n('verloren'), gewonnen: n('gewonnen'),
    offen: d.eintraege.filter(z => !z.ergebnis).length, ...(jetzt.pipeline ? { pipeline: jetzt.pipeline } : {}),
    morgen: {
      ohneSchritt: jetzt.offeneDeals.filter(c => !c.naechsterSchritt?.datum).map(c => c.id),
      ueberfaellig: jetzt.offeneDeals.filter(c => !!c.naechsterSchritt?.datum && c.naechsterSchritt.datum < jetzt.heute).map(c => c.id),
      offen: d.eintraege.filter(z => !z.ergebnis).map(z => z.dealId),
    },
  };
}
export function prBilanzText(b: PrBilanz): string {
  const p = b.pipeline ? ` Pipeline der Person jetzt: ${euroText(Math.round(b.pipeline.offen * 100) / 100)} offen, ${euroText(Math.round(b.pipeline.gewichtet * 100) / 100)} gewichtet, ${b.pipeline.ohneSchritt} Deals ohne nächsten Schritt.` : '';
  const morgen = [
    b.morgen.ohneSchritt.length && `${b.morgen.ohneSchritt.length} Deals ohne nächsten Schritt festlegen (${b.morgen.ohneSchritt.join(', ')})`,
    b.morgen.ueberfaellig.length && `${b.morgen.ueberfaellig.length} überfällige Schritte klären (${b.morgen.ueberfaellig.join(', ')})`,
    b.morgen.offen.length && `${b.morgen.offen.length} heute nicht bearbeitete Deals (${b.morgen.offen.join(', ')})`,
  ].filter(Boolean);
  return `Bilanz: ${b.deals} Deals — ${b.naechster} mit neuem nächsten Schritt, ${b.stufe} Stufe geändert, ${b.geparkt} geparkt, ${b.verloren} verloren, ${b.gewonnen} gewonnen, ${b.offen} ohne Änderung.${p}${morgen.length ? ` Für morgen: ${morgen.join('; ')}.` : ' Für morgen: jeder offene Deal hat einen nächsten Schritt.'}`;
}

/** Ziel des Gesprächs über den Deal (rein, eigene Worte + Ausstiegskriterium der Stufe aus der eigenen Pipeline) — was am Schritt zu tun ist. */
export function dealZiel(c: Pick<Chance, 'stufe' | 'naechsterSchritt' | 'erwartetAm'>, heute: string, weiterWenn: string): string {
  const was = !c.naechsterSchritt?.datum ? 'Es fehlt der nächste Schritt — mit Datum festlegen'
    : c.naechsterSchritt.datum < heute ? 'Der nächste Schritt ist überfällig — klären: neues Datum, Stufe weiter oder parken/verloren'
      : c.erwartetAm && c.erwartetAm < heute ? 'Das Entscheidungsdatum ist vorbei — Entscheidung einholen oder neu terminieren'
        : 'Läuft — prüfen, ob die Stufe noch stimmt';
  return `${was}${weiterWenn ? ` · weiter in die nächste Stufe, wenn: ${weiterWenn}` : ''}`;
}

async function sicht(person: string) {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  return crmSicht(person);
}
const KEIN_CRM = 'Das Pipeline-Review gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.';

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const roh = start.eingabe.anzahl;
  if (roh !== undefined && roh !== null && (!Number.isInteger(roh) || Number(roh) < PR.anzahlMin || Number(roh) > PR.anzahlMax)) return nein(400, `anzahl ist eine ganze Zahl von ${PR.anzahlMin} bis ${PR.anzahlMax}.`);
  const s = await sicht(start.person);
  if (!s) return nein(403, KEIN_CRM);
  const { gesundheit, OFFENE_STUFEN } = await import('@/lib/crm/pipeline');
  const runde = dealsDerRunde(s.crm.chancen, start.person, c => gesundheit(c, start.heute, s.crm.wertelisten).ampel, OFFENE_STUFEN, typeof roh === 'number' ? roh : PR.anzahl);
  if (!runde.length) return nichtsZuTun('Es gibt keinen offenen Deal der Person — nichts gestartet.');
  const eintraege: PrEintrag[] = runde.map(x => ({ dealId: x.c.id, stufe: x.c.stufe, ampel: x.ampel }));
  return {
    ok: true,
    schritte: [
      ...eintraege.map((e, i) => ({ id: `d${i + 1}`, titel: `Deal ${i + 1}`, zusatz: `${e.stufe} · ${e.ampel}`, ziel: { seite: 'deal', kennung: e.dealId } })),
      { id: PR.abschluss, titel: 'Abschluss', zusatz: 'Pipeline-Review abschließen' },
    ],
    daten: { datum: start.heute, eintraege } as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const s = await sicht(k.person);
  if (!s) return a.schritte;
  const d = prDaten(a);
  const { STUFEN } = await import('@/lib/crm/pipeline');
  // 22.12.: Deal-Gesundheit (lib/crm/deal-gesundheit.ts) — der schwerste Grund und sein Schritt stehen am Auftrag (eigene Worte, ohne Namen).
  const { dealsInGefahr } = await import('@/lib/crm/deal-gesundheit');
  const heute = localDay();
  const gefahr = new Map(dealsInGefahr({ chancen: s.crm.chancen.filter(c => d.eintraege.some(e => e.dealId === c.id)), kontakte: s.kontakte, angebote: s.crm.angebote, heute }).map(g => [g.id, g]));
  return a.schritte.map((x, i) => {
    const e = d.eintraege[i];
    const c = e ? s.crm.chancen.find(y => y.id === e.dealId) : undefined;
    if (!e || !c || x.id === PR.abschluss) return x;
    const ziel = dealZiel(c, heute, STUFEN.find(st => st.id === c.stufe)?.weiterWenn ?? '');
    const g = gefahr.get(c.id);
    const warn = g ? ` · ${g.ampel === 'rot' ? 'in Gefahr' : 'wackelt'} (${g.wert}/100): ${g.gruende[0] ?? ''}${g.schritte[0] ? ` → ${g.schritte[0]}` : ''}` : '';
    return { ...x, titel: c.titel.slice(0, 120), zusatz: [c.stufe, c.firma].filter(Boolean).join(' · ').slice(0, 200), auftrag: `${ziel.charAt(0).toUpperCase()}${ziel.slice(1)}${warn}`.slice(0, 400) };
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = prDaten(a);
  const i = a.stelle;
  const x = d.eintraege[i];
  const rest = Math.max(0, d.eintraege.length - i - 1);

  if (e.aktion === 'abschliessen') {
    const s = await sicht(k.person);
    let b = prBilanz(d, { offeneDeals: [], heute: k.heute });
    if (s) {
      const { prognose, OFFENE_STUFEN } = await import('@/lib/crm/pipeline');
      const eigene = s.crm.chancen.filter(c => c.besitzer === k.person || c.besitzer === 'beide');
      const p = prognose(eigene, k.heute, s.crm.wahrscheinlichkeiten);
      b = prBilanz(d, { offeneDeals: eigene.filter(c => (OFFENE_STUFEN as readonly string[]).includes(c.stufe)), heute: k.heute, pipeline: { offen: p.offen, gewichtet: p.gewichtet, ohneSchritt: p.ohneSchritt } });
    }
    return { ok: true, fertig: true, abschlussSchritt: PR.abschluss, daten: { ...a.daten, bilanz: b } as Record<string, unknown>, meldung: `Pipeline-Review abgeschlossen. ${prBilanzText(b)}` };
  }
  if (!x) return nein(409, 'Alle Deals sind durch — jetzt nur noch „abschliessen“.');
  if (e.deal !== undefined && e.deal !== null && e.deal !== x.dealId) return nein(409, `Der aktuelle Deal ist ${x.dealId} (Schritt ${i + 1}) — nichts geändert.`);
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Deal ${i + 1} übersprungen — noch ${rest} offen.` };

  // Eingabe prüfen (die Deal-Regeln prüft der Server noch einmal — hier nur, damit nichts Halbes als Karte liegt).
  const { STUFEN, OFFENE_STUFEN } = await import('@/lib/crm/pipeline');
  const nRoh = (e.naechster && typeof e.naechster === 'object' ? e.naechster : null) as { text?: unknown; datum?: unknown } | null;
  const naechster = nRoh ? { text: text(nRoh.text), datum: String(nRoh.datum ?? '') } : null;
  if (naechster && (!naechster.text || !TAG.test(naechster.datum))) return nein(400, 'naechster braucht text und datum (JJJJ-MM-TT).');
  if (naechster && naechster.text.length > PR.schrittZeichen) return nein(413, `Der nächste Schritt ist zu lang (höchstens ${PR.schrittZeichen} Zeichen) — nichts geändert.`);
  if (naechster && naechster.datum < k.heute) return nein(400, 'Der nächste Schritt braucht ein Datum ab heute.');
  const grund = text(e.grund);
  if (grund.length > PR.grundZeichen) return nein(413, `Der Grund ist zu lang (höchstens ${PR.grundZeichen} Zeichen) — nichts geändert.`);
  const wv = e.wiedervorlage === undefined || e.wiedervorlage === null ? '' : String(e.wiedervorlage);
  if (wv && (!TAG.test(wv) || wv < k.heute)) return nein(400, 'wiedervorlage ist ein Tag ab heute (JJJJ-MM-TT).');

  let felder: Record<string, unknown>;
  let ergebnis: PrEintrag['ergebnis'];
  let neueStufe: string | undefined;
  if (e.aktion === 'naechster') {
    if (!naechster) return nein(400, 'naechster braucht „naechster“ mit text und datum.');
    felder = { naechsterSchritt: naechster }; ergebnis = 'naechster';
  } else if (e.aktion === 'parken' || e.aktion === 'stufe') {
    const stufe = e.aktion === 'parken' ? 'geparkt' : String(e.stufe ?? '');
    if (!STUFEN.some(st => st.id === stufe)) return nein(400, `stufe ist eine von: ${STUFEN.map(st => st.id).join(' · ')}.`);
    if (stufe === 'verloren' && !grund) return nein(400, '„verloren“ braucht einen Grund (grund) — frag die Person danach.');
    if (stufe === 'geparkt' && (!grund || !wv)) return nein(400, 'Parken braucht Grund (grund) und Wiedervorlage (wiedervorlage, JJJJ-MM-TT).');
    if ((OFFENE_STUFEN as readonly string[]).includes(stufe) && !naechster) return nein(400, 'Eine offene Stufe braucht einen nächsten Schritt mit Datum (naechster) — frag die Person danach.');
    felder = { stufe, ...(naechster ? { naechsterSchritt: naechster } : {}), ...(grund ? { grund } : {}), ...(wv ? { wiedervorlage: wv } : {}) };
    neueStufe = stufe;
    ergebnis = stufe === 'geparkt' ? 'geparkt' : stufe === 'verloren' ? 'verloren' : stufe === 'gewonnen' ? 'gewonnen' : 'stufe';
  } else return nein(400, 'Aktion unbekannt.');

  if (brauchtKarte(k)) return zugAlsKarte(k, {
    ablaufId: a.id, titel: `Pipeline-Review · ${neueStufe ? `Stufe ${neueStufe}` : 'nächster Schritt'}`,
    nachher: `Deal ${x.dealId}: ${neueStufe ? `Stufe ${neueStufe}` : ''}${naechster ? `${neueStufe ? ' · ' : ''}nächster Schritt am ${naechster.datum}` : ''}${wv ? ` · Wiedervorlage ${wv}` : ''}${grund ? ' · mit Grund' : ''}.`,
    eingabe: { aktion: e.aktion, deal: x.dealId, ...(e.aktion === 'stufe' ? { stufe: neueStufe } : {}), ...(naechster ? { naechster } : {}), ...(grund ? { grund } : {}), ...(wv ? { wiedervorlage: wv } : {}) },
    zusatz: 'Änderung wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT GEÄNDERT — Deal ${x.dealId} liegt als Karte ${v} im Freigabe-Stapel und wartet auf das Ja der Person.`,
  });

  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  const { ladeCrm } = await import('@/lib/crm/speicher');
  const roh = (await ladeCrm()).chancen.find(c => c.id === x.dealId);
  if (!roh || !s.crm.chancen.some(c => c.id === x.dealId)) return { ok: true, schritt: 'uebersprungen', zusatz: 'Deal gibt es nicht mehr', meldung: `Deal ${i + 1} übersprungen: den Deal gibt es nicht mehr — nichts geändert.` };
  // Wiederholung nach einem Abbruch: steht die Änderung schon, nichts doppelt.
  const schon = (neueStufe ? roh.stufe === neueStufe : true) && (!naechster || (roh.naechsterSchritt?.datum === naechster.datum && roh.naechsterSchritt?.text === naechster.text));
  if (!schon) {
    const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
    const r = await innen('/api/crm/bestand', 'PATCH', { ops: [{ liste: 'chancen', op: 'teil', id: x.dealId, stand: standVon(roh), felder }] }, k.person);
    if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht geändert: ${innenFehler(r)}`);
    if (Array.isArray(r.json.fehler) && r.json.fehler.length) return nein(409, `Nicht geändert: ${(r.json.fehler as unknown[]).map(String).join(' · ')}`);
  }
  const daten = { ...d, eintraege: d.eintraege.map((y, j) => (j === i ? { ...y, ergebnis, ...(neueStufe ? { neueStufe } : {}) } : y)) };
  return { ok: true, schritt: 'fertig', zusatz: neueStufe ? `→ ${neueStufe}` : `nächster Schritt ${naechster?.datum}`, daten: daten as unknown as Record<string, unknown>,
    // Direkt gewirkt → der Kern merkt sich den Zug (dieselbe Eingabe gleich noch einmal trifft nie den nächsten Deal).
    ...(schon ? {} : { wirkt: true as const }),
    meldung: `${schon ? 'Stand schon so — nichts doppelt' : 'Geändert'} — Deal ${x.dealId}${neueStufe ? `: Stufe ${neueStufe}` : ''}${naechster ? `, nächster Schritt am ${naechster.datum}` : ''}. Noch ${rest} offen.` };
}

/** Lage für Manni — nur Kennung, Stufe, Ampelfarbe mit Grund-Anzahl, Fälligkeit, Wert, Zähler. Kein Titel, kein Name, kein Text des Schritts. */
async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
  const d = prDaten(a);
  const n = (y: string) => d.eintraege.filter(z => z.ergebnis === y).length;
  const stand = `Zähler: ${d.eintraege.filter(z => z.ergebnis).length} von ${d.eintraege.length} bearbeitet · ${n('geparkt')} geparkt · ${n('verloren')} verloren · ${n('gewonnen')} gewonnen`;
  const x = d.eintraege[a.stelle];
  if (!x) return { ok: true, text: `Alle Deals sind durch — es fehlt nur noch „abschliessen“. ${stand}` };
  const { werkzeugSperreFuer } = await import('@/lib/datenschutz/ki-werkzeuge');
  const sperre = await werkzeugSperreFuer('crm', k.person);
  if (sperre) return nein(403, sperre);
  const s = await sicht(k.person);
  const c = s?.crm.chancen.find(y => y.id === x.dealId);
  if (!s || !c) return { ok: true, text: `Aktueller Deal ${a.stelle + 1} von ${d.eintraege.length}: den Deal gibt es nicht mehr — mit „ueberspringen“ weiter. ${stand}` };
  const { gesundheit, gesamtwert, STUFEN } = await import('@/lib/crm/pipeline');
  const g = gesundheit(c, k.heute, s.crm.wertelisten);
  const ziel = dealZiel(c, k.heute, STUFEN.find(st => st.id === c.stufe)?.weiterWenn ?? '');
  return { ok: true, text: [
    `Aktueller Deal ${a.stelle + 1} von ${d.eintraege.length} · ${c.id} · Stufe ${c.stufe} · Ampel ${g.ampel} (${g.gruende.length} Gründe, auf der Bühne) · Wert ${euroText(Math.round(gesamtwert(c) * 100) / 100)}${c.naechsterSchritt ? ` · nächster Schritt fällig ${c.naechsterSchritt.datum}${c.naechsterSchritt.datum < k.heute ? ' (überfällig)' : ''}` : ' · KEIN nächster Schritt'}${c.erwartetAm ? ` · Entscheidung bis ${c.erwartetAm}` : ''}${c.wiedervorlage ? ` · Wiedervorlage ${c.wiedervorlage}` : ''} · ${c.kontaktIds.length} Personen`,
    `Ziel: ${ziel}`,
    stand,
    'Titel, Firma und Text des Schritts sieht die Person auf der Bühne. Aktionen: naechster (naechster) · stufe (stufe, naechster bei offener Stufe, grund bei verloren) · parken (grund, wiedervorlage) · ueberspringen.',
  ].join('\n') };
}

export const PIPELINE_REVIEW: AblaufArt = {
  art: PIPELINE_REVIEW_ART, bereich: 'business', titel: 'Pipeline-Review',
  beschreibung: 'Die offenen Deals der Person nach Dringlichkeit: nächsten Schritt mit Datum setzen, Stufe ändern, parken (Grund und Wiedervorlage) oder als verloren mit Grund schließen.',
  aktionen: PIPELINE_REVIEW_AKTIONEN, kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
