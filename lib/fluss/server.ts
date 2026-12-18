// ─── Überblick „Für dich“ — Reihen serverseitig laden und filtern (04.10.2026 abends) ─
// EINE Stelle, die liest (nie schreibt, nie ein Netzaufruf): je Bereich die vorhandene Lesefunktion, die vorhandene Sicht-Regel
// und dann die reine Reihe aus lib/fluss/bereiche.ts. Plattform-Regel (Kevin 04.10.: „Trennung serverseitig, nie nur
// versteckt“): die Antwort enthält nur, was die Sicht sehen darf —
//   · Person aus der Sitzung (Route), nie ein Rückfall; Haushalt des Inhabers (`haushaltDesInhabers`).
//   · Privat nie im Business: Finanzen Business nur Gesellschaften (`istGesellschaft`, `ohnePrivat`), Privat nur Einheit
//     `privat`; Planung mit `space` nur Ziele/Meilensteine dieses Space.
//   · „nur ich“ nie bei der anderen Person: Aufgaben über `ladeAufgabenSicht(person)` (`sichtFuer`/`nurIchBesitzer`),
//     Familie über `sichtFuer`, eigene Ziele der anderen Person fallen weg, Kalender über `termineFuerZoe` (maskiert; „nur Business“ nur
//     Business-Kalender) und nur eigene/gemeinsame Termine, Gesundheit nur die eigene Person, Inbox nur das eigene Postfach.
// Wächter: tests/fluss.test.ts (je Bereich „Sicht X bekommt nichts aus Y“).

import { loadJson } from '@/lib/store/local-db';
import { speicherFuer } from '@/lib/manni/raum';
import { haushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { privatAusgeblendetFuer } from '@/lib/zugang/konto-sicht-server';
import { WEG } from '@/lib/wege';
import type { SpaceId } from '@/lib/make-one/space-regeln';
import { OFFENE_STUFEN, gesamtwert, wahrscheinlichkeit } from '@/lib/crm/pipeline';
import type { CrmBestand } from '@/lib/crm/typen';
import type { FlussBereich, FlussReihe } from './modell';
import {
  flussAufgaben, flussFamilie, flussFinanzenBusiness, flussFinanzenPrivat, flussGesundheit, flussInbox, flussKalender, flussMarkttraktion,
  flussNetzwerken, flussPlanung, type BekannteAusgabe, type MomentPunkt, type PlanPunkt,
} from './bereiche';

const BEIDE = 'beide';
const tagPlus = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const monatPlus = (d: string, n: number) => { const x = new Date(`${d.slice(0, 7)}-01T12:00:00Z`); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 10); };
const tag = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
/** Fenster der Reihen: 13 Wochen bzw. 3 Monate zurück und voraus (mit Rand). */
const ZURUECK = 100, VORAUS = 100;

export interface FlussAnfrage { bereich: FlussBereich; person: string; heute: string; space?: SpaceId | null }

/** Die Reihe eines Bereichs für eine Person — null, wenn der Bereich keine Daten hat bzw. die Person nicht im Haushalt ist. */
export async function flussLaden(a: FlussAnfrage): Promise<FlussReihe | null> {
  // EINE Konto-Sicht (09.10., E4-Rest — Kevin: „Ja, Privates bleibt privat“): ein Konto „nur Business“ bekommt die Reihen des Privat-Bereichs
  // des Haushalts nicht (Familie, private Finanzen) und in der Planung nur Business — vorher lieferte `?bereich=finanzen-privat|familie` dem
  // Partner die Haushaltsbuchungen und die Paar-Termine. Konten unlesbar → wie „nur Business“ (fail-closed).
  const ohnePrivat = await privatAusgeblendetFuer(a.person).catch(() => true);
  switch (a.bereich) {
    case 'markttraktion': return markttraktion(a.heute);
    case 'finanzen-privat': return ohnePrivat ? null : finanzenPrivat(a.heute);
    // Rolle „operativ“ (05.11.): keine Firmenfinanzen — die Liquiditäts-Reihe des Business fehlt.
    case 'finanzen-business': return (await import('@/lib/zugang/operativ')).firmenFinanzenGesperrtFuer(a.person).catch(() => true).then(g => g ? null : finanzenBusiness(a.heute));
    case 'planung': return ohnePrivat && a.space === 'privat' ? null : planung(a.person, a.heute, ohnePrivat ? 'business' : (a.space ?? null));
    case 'aufgaben': return aufgaben(a.person, a.heute, a.space ?? null);
    // Kalender (Nachprüfung 18.10., N1): „nur Business“ bekommt nur Business-Kalender (die Regel steckt in `termineFuerZoe`) — die Privat-Sicht gar nicht.
    case 'kalender': return ohnePrivat && a.space === 'privat' ? null : kalender(a.person, a.heute, ohnePrivat ? 'business' : (a.space ?? null));
    case 'gesundheit': return gesundheit(a.person, a.heute);
    case 'familie': return ohnePrivat ? null : familie(a.person, a.heute);
    case 'netzwerken': return netzwerken(a.heute);
    case 'inbox': return inbox(a.person, a.heute);
  }
}

// ── Markttraktion (Haushalt, Business) ───────────────────────────────────────
async function markttraktion(heute: string): Promise<FlussReihe> {
  const { ladeCrm } = await import('@/lib/crm/speicher');
  return flussAusCrm(await ladeCrm(), heute);
}
/** Der Fluss der Markttraktion aus dem schon geladenen CRM-Bestand (auch für GET /api/crm/traktion — kein zweites Laden). */
export function flussAusCrm(crm: Pick<CrmBestand, 'chancen' | 'wahrscheinlichkeiten'>, heute: string): FlussReihe {
  return flussMarkttraktion({
    heute,
    deals: crm.chancen.filter(c => OFFENE_STUFEN.includes(c.stufe) || c.stufe === 'gewonnen').map(c => {
      const wert = gesamtwert(c);
      // Gewonnen am: der letzte Stufenwechsel auf „gewonnen“ (dieselbe Regel wie `winRate`), sonst die letzte Änderung.
      const gewonnenAm = c.stufe === 'gewonnen' ? tag(c.historie.filter(h => h.stufe === 'gewonnen').pop()?.am ?? c.geaendert) : null;
      return {
        id: c.id, titel: c.titel, wert, gewichtet: Math.round(wert * wahrscheinlichkeit(c.stufe, crm.wahrscheinlichkeiten) / 100), stufe: c.stufe,
        erwartetAm: tag(c.erwartetAm), gewonnenAm, offen: OFFENE_STUFEN.includes(c.stufe), link: WEG.deal(c.id),
      };
    }),
  });
}

// ── Finanzen ─────────────────────────────────────────────────────────────────
async function finanzenPrivat(heute: string): Promise<FlussReihe | null> {
  const h = await haushaltDesInhabers();
  if (!h) return null;
  const [{ ladeHaushalt }, { wiederkehrend }, { katNamen }] = await Promise.all([
    import('@/lib/finanzen/haushalt/speicher'), import('@/lib/finanzen/haushalt/fixkosten'), import('@/lib/finanzen/haushalt/einordnung'),
  ]);
  const hh = await ladeHaushalt(h);
  // Privat und die Privat-Einheiten (05.10.: die Selbstständigkeit gehört zu Privat, `gehoertZuPrivat`) — Buchungen der Business-
  // Gesellschaften derselben Datei gehören ins Business.
  const { gehoertZuPrivat } = await import('@/lib/einheiten');
  const privat = hh.buchungen.filter(b => gehoertZuPrivat(b.einheit) && !b.ist_umbuchung);
  const ausgaben = privat.filter(b => b.betrag < 0 && b.datum >= tagPlus(heute, -ZURUECK)).map(b => ({ tag: b.datum, wert: -b.betrag / 100 }));
  const bis = monatPlus(heute, 4);
  const bekannt: BekannteAusgabe[] = [];
  for (const s of hh.schulden) {
    const ab = tag(s.naechste_faelligkeit);
    if (!gehoertZuPrivat(s.einheit) || !s.rate || !ab) continue;
    // Monatlich ab der nächsten Fälligkeit bis zum Ende (Tag im Monat höchstens 28 — jeder Monat hat ihn).
    const tagImMonat = String(Math.min(28, Number(ab.slice(8, 10)))).padStart(2, '0');
    for (let i = 0; i < 6; i++) {
      const d = `${monatPlus(ab, i).slice(0, 7)}-${tagImMonat}`;
      if (d >= bis || (s.endet_am && d > s.endet_am)) break;
      bekannt.push({ titel: s.bezeichnung || 'Rate', tag: d, wert: s.rate / 100, art: 'rate' });
    }
  }
  for (const b of hh.belege) {
    if (!gehoertZuPrivat(b.einheit) || b.erledigt || b.art !== 'rechnung' || !b.betrag || !tag(b.faellig_am)) continue;
    bekannt.push({ titel: b.bezeichnung, tag: b.faellig_am!.slice(0, 10), wert: b.betrag / 100, art: 'rechnung' });
  }
  // Feste Kosten: erkannte Rhythmen der eigenen Buchungen (≥ 3 Treffer, Schwankung ≤ 20 %) — je Monat ihr Monatsbetrag.
  for (const w of wiederkehrend(privat, katNamen(hh.stamm), heute).filter(x => !x.unsicher && x.proMonat > 0)) {
    for (let m = 0; m < 4; m++) bekannt.push({ titel: w.name, tag: `${monatPlus(heute, m).slice(0, 7)}-15`, wert: w.proMonat / 100, art: 'fix' });
  }
  return flussFinanzenPrivat({ heute, ausgaben, bekannt, link: WEG.privat() });
}

async function finanzenBusiness(heute: string): Promise<FlussReihe> {
  const [{ vorschau, nurBusiness }, { istBusinessGesellschaft }] = await Promise.all([import('@/lib/make-one/liquiditaet'), import('@/lib/einheiten')]);
  type Plan = { firmen?: Parameters<typeof vorschau>[0]; rechnungen?: Parameters<typeof vorschau>[1]; zahlungen?: Parameters<typeof vorschau>[2]; merkposten?: Parameters<typeof vorschau>[3] };
  const [{ geltendeLaden }, { abEroeffnung, buchungVor }] = await Promise.all([import('@/lib/business/eroeffnung-server'), import('@/lib/business/eroeffnung')]);
  const [{ registerKasseLaden }, { mitRegister }] = await Promise.all([import('@/lib/finanzen/konten/server'), import('@/lib/finanzen/konten/register')]);
  const [roh, liqui, buch, eroeffnung, kasse] = await Promise.all([
    loadJson<Plan>('finanzplan').catch(() => null),
    loadJson<{ posten?: Parameters<typeof vorschau>[7] }>('liquiplan').catch(() => null),
    loadJson<{ buchungen?: { datum?: string; betrag?: number; ort?: string }[] }>('buchungen').catch(() => null),
    geltendeLaden(),
    registerKasseLaden(),
  ]);
  // 0-Punkt (05.10.): Konten, Posten und Buchungen ab der Eröffnung je Gesellschaft (lib/business/eroeffnung.ts) — ohne Eröffnung unverändert.
  // Konten-Register (08.10.): vorher die Kasse je Gesellschaft, die das Register führt (ohne Register unverändert).
  const plan = roh ? abEroeffnung(mitRegister({ ...roh, planposten: liqui?.posten ?? [] }, kasse), eroeffnung) : null;
  // Nur Business-Gesellschaften — eine Buchung ohne `ort` ist privat, eine der Selbstständigkeit gehört seit 05.10. zu Privat.
  const saldo = (buch?.buchungen ?? []).filter(b => istBusinessGesellschaft(b.ort) && tag(b.datum) && Number.isFinite(b.betrag) && !buchungVor(b, eroeffnung)).map(b => ({ tag: b.datum!, wert: b.betrag! }));
  const v = plan ? vorschau(plan.firmen ?? [], plan.rechnungen ?? [], plan.zahlungen ?? [], plan.merkposten ?? [], heute, 13, false, plan.planposten ?? [], 'real', undefined, true) : null;
  const rechnungen = nurBusiness((plan?.rechnungen ?? []) as (Parameters<typeof vorschau>[1][number] & { firmaId?: string })[]).filter(r => r.status !== 'bezahlt' && r.status !== 'storniert' && r.betrag > 0 && tag(r.faellig));
  const zahlungen = nurBusiness(plan?.zahlungen ?? []).filter(z => z.status === 'offen' && tag(z.faellig));
  return flussFinanzenBusiness({
    heute, saldo, link: WEG.liquiditaet(),
    vorschau: (v?.wochen ?? []).map(w => ({ tag: w.von, wert: Math.round(w.eingang - w.ausgang) })),
    faellig: [
      ...rechnungen.map(r => ({ id: `r:${r.id}`, titel: r.titel, tag: r.faellig!.slice(0, 10), wert: r.betrag, eingang: true, link: WEG.rechnung(r.id) })),
      ...zahlungen.map(z => ({ id: `z:${z.id}`, titel: z.titel, tag: z.faellig!.slice(0, 10), wert: z.betrag, eingang: false, link: WEG.zahlung(z.id) })),
    ].filter(f => f.tag <= tagPlus(heute, 30)),
  });
}

// ── Planung ──────────────────────────────────────────────────────────────────
async function planung(person: string, heute: string, space: SpaceId | null): Promise<FlussReihe> {
  const [{ haushaltsZiele }, { meilensteinSpace }, { zielVonMeilenstein }, { spaceVonZiel, zielWurzeln }] = await Promise.all([
    import('@/lib/planung/ziel-farben-server'), import('@/lib/planung/meilensteine'), import('@/lib/planung/meilenstein-aufgaben'), import('@/lib/lichtfaeden/modell'),
  ]);
  // Gründungsfahrplan (15.10., Abnahme 2 A1): ohne Zugang zur Firmen-Akte weder sein Ziel noch seine Meilensteine — dieselbe Regel wie Ziele-/
  // Meilenstein-Route, Seil, Lichtfäden, Brain-Kugel (`ohneFahrplanFuer`, lib/planung/bereich-sicht-server.ts).
  const { ohneFahrplanFuer } = await import('@/lib/planung/bereich-sicht-server');
  const [ziele0, ms0] = await Promise.all([haushaltsZiele(), loadJson<{ meilensteine?: import('@/lib/planung/typen').Meilenstein[] }>('meilensteine').catch(() => null)]);
  const [ziele, msListe] = await Promise.all([ohneFahrplanFuer(ziele0, person, 'ziel'), ohneFahrplanFuer(ms0?.meilensteine ?? [], person, 'meilenstein')]);
  const ms = { meilensteine: msListe };
  // Eigene Ziele der ANDEREN Person gibt es für diese Person nicht (wie Lichtfäden `knotenFuerBetrachter`) — samt ihrer Meilensteine.
  const sichtbar = ziele.filter(z => z.person === BEIDE || z.person === person);
  const fremd = new Set(ziele.filter(z => !sichtbar.includes(z)).map(z => z.id));
  const wurzel = zielWurzeln(ziele);
  const zielSpace = new Map(ziele.map(z => [z.id, spaceVonZiel(z)]));
  const imSpace = (s: SpaceId) => !space || s === space;
  const punkte: PlanPunkt[] = [];
  for (const z of sichtbar) {
    if (!z.termin || z.abgeleitetVon || !imSpace(spaceVonZiel(z))) continue;
    punkte.push({ id: `ziel:${z.id}`, titel: z.titel, art: 'ziel', faellig: z.termin, erledigt: !!z.erledigt, erledigtAm: z.erledigtAm ?? null, link: WEG.ziel(z.id) });
  }
  for (const m of ms?.meilensteine ?? []) {
    const zid = zielVonMeilenstein(m);
    if (zid && (fremd.has(zid) || fremd.has(wurzel.get(zid) ?? ''))) continue;
    if (!imSpace(meilensteinSpace(m)) || (zid && zielSpace.has(zid) && !imSpace(zielSpace.get(zid)!) && !m.space)) continue;
    punkte.push({ id: `ms:${m.id}`, titel: m.titel, art: 'meilenstein', faellig: m.faellig ?? null, erledigt: !!m.erledigt, erledigtAm: m.erledigtAm ?? null, link: WEG.meilenstein(m.id) });
  }
  return flussPlanung({ heute, punkte });
}

// ── Aufgaben ─────────────────────────────────────────────────────────────────
async function aufgaben(person: string, heute: string, space: SpaceId | null = null): Promise<FlussReihe> {
  const [{ ladeAufgabenSicht }, { spaceVonAufgabe }] = await Promise.all([import('@/lib/aufgaben/sicht'), import('@/lib/make-one/space-regeln')]);
  // Die Sicht DIESER Person: fremde „nur ich“ (samt Unteraufgaben) sind schon heraus, Papierkorb auch. Mit `space` (05.10.) nur die
  // Aufgaben dieses Bereichs — serverseitig, damit der Business-Überblick die Arbeit der Selbstständigkeit (Privat) nicht ausliefert.
  const s0 = await ladeAufgabenSicht(person);
  const s = space ? { ...s0, tasks: s0.tasks.filter(t => spaceVonAufgabe(t) === space) } : s0;
  return flussAufgaben({
    heute, link: WEG.aufgaben(),
    aufgaben: s.tasks.filter(t => t.status !== 'cancelled').map(t => ({
      id: t.id, titel: t.title, erledigt: t.status === 'done', faellig: tag(t.dueDate), erledigtAm: tag(t.completedAt ?? (t.status === 'done' ? t.updatedAt : null)),
    })),
  });
}

// ── Kalender ─────────────────────────────────────────────────────────────────
async function kalender(person: string, heute: string, space: SpaceId | null): Promise<FlussReihe> {
  const [{ termineFuerManni }, { spaceVonKalender }] = await Promise.all([import('@/lib/kalender/manni-sicht-server'), import('@/lib/kalender/space')]);
  // `termineFuerZoe`: private/Gesundheit der anderen Person nur maskiert, Konto „nur Business“ nur Business-Kalender (wie GET /api/kalender).
  const k = await termineFuerManni(person, tagPlus(heute, -ZURUECK), tagPlus(heute, VORAUS));
  // Nur eigene und gemeinsame Termine — „Belegt“ der anderen Person ist ihre Zeit, nicht meine. Mit `space` (Sicht Privat · Business,
  // 18.10.) nur Termine aus Kalendern dieses Bereichs (`spaceVonKalender` — dieselbe Zuordnung wie GET /api/kalender?space=).
  const meine = k.termine.filter(t => !t.maskiert && (!t.wer || t.wer === person || t.wer === BEIDE) && (!space || spaceVonKalender(k.einstellungen, t.kalender) === space));
  return flussKalender({ heute, link: WEG.kalender(), termine: meine.map(t => ({ id: t.id, titel: t.titel, start: t.start, ende: t.ende, ganztags: t.ganztags, link: WEG.kalender(t.start.slice(0, 10)) })) });
}

// ── Gesundheit (nur die eigene Person) ───────────────────────────────────────
async function gesundheit(person: string, heute: string): Promise<FlussReihe> {
  // Routinen im Umfang der Person (09.10., E4-Rest — lib/planung/bereich-sicht-server.ts): „nur Business“ ohne Privat, außerhalb des Haushalts keine.
  const { routinenSichtbarFuer } = await import('@/lib/planung/bereich-sicht-server');
  const [{ saeubere }, { alleEinheiten, zaehlende }, { geplanteEinheiten }, { montagVon }] = await Promise.all([import('@/lib/sport/modell'), import('@/lib/sport/training'), import('@/lib/sport/plan-bau'), import('@/lib/sport/pace')]);
  const [roh, r] = await Promise.all([
    loadJson<unknown>(speicherFuer('sport', person)).catch(() => null),
    loadJson<import('@/lib/planung/typen').RoutinenDatei>('routinen').catch(() => null),
  ]);
  const sport = roh ? saeubere(roh) : null;
  // ALLE Einheiten (09.10.): auch die importierten Trainings (WHOOP), ohne Doppelte — EINE Stelle (lib/sport/training.ts `alleEinheiten`).
  const einheiten = sport ? zaehlende(alleEinheiten(sport)).map(e => e.datum) : [];
  // Plan der laufenden Woche (Block oder Standardwoche, mit Phase — lib/sport/plan-bau.ts).
  const planJeWoche = sport?.einstieg.fertig ? geplanteEinheiten(sport, montagVon(heute)).length : 0;
  const routinen = (await routinenSichtbarFuer(r?.routinen ?? [], person)).filter(x => x.aktiv && (x.kategorie === 'gesundheit' || x.kategorie === 'erholung') && tag(x.naechstesMal));
  return flussGesundheit({
    heute, planJeWoche, planAb: tag(sport?.planStart), link: WEG.gesundheit(),
    einheiten,
    termine: [
      ...(sport?.ziele ?? []).filter(z => tag(z.datum) && !z.erledigt).map(z => ({ id: `sport:${z.id}`, titel: z.titel, tag: z.datum!.slice(0, 10), link: WEG.sport() })),
      ...routinen.map(x => ({ id: `routine:${x.id}`, titel: x.label, tag: x.naechstesMal!.slice(0, 10), link: WEG.routinen() })),
    ],
  });
}

// ── Familie ──────────────────────────────────────────────────────────────────
/**
 * Der feste Termin fürs Paar-Gespräch (Einstellung Wochentag) ist Geplantes (16.10., Abnahme 2 · C9: „Für dich — Noch nichts eingetragen“
 * stand über „Nächstes Paar-Gespräch in 3 Tagen“): das nächste Gespräch nach Einstellung (`naechstesGespraech`, dieselbe Regel wie die
 * Karte darunter) und die Wochen danach — außer ein Gespräch ist für diese Woche schon geplant (dann zählt es selbst) oder es ist Ausnahmezeit.
 */
function gespraechsRhythmus(f: import('@/lib/familie/typen').Familie, heute: string, naechstesGespraech: typeof import('@/lib/familie/logik').naechstesGespraech): MomentPunkt[] {
  if (!f.einstellungen?.gespraech) return [];
  const n = naechstesGespraech(f.einstellungen, heute, f.gespraeche ?? []);
  const aus: MomentPunkt[] = [];
  for (let w = 0, d = n.datum; d <= tagPlus(heute, VORAUS); w++, d = tagPlus(n.datum, 7 * w)) {
    if (w === 0 && n.laufend) continue;
    if (f.einstellungen.ausnahmeBis && d <= f.einstellungen.ausnahmeBis) continue;
    aus.push({ id: `gespraech-rhythmus:${d}`, titel: 'Paar-Gespräch', tag: d, art: 'gespraech' });
  }
  return aus;
}

async function familie(person: string, heute: string): Promise<FlussReihe | null> {
  const h = await haushaltDesInhabers();
  if (!h) return null;
  const [{ familieName }, { sichtFuer, naechstes, naechstesGespraech }] = await Promise.all([import('@/lib/familie/speicher'), import('@/lib/familie/logik')]);
  // Nur lesen (ladeFamilie legte bei fehlender Datei einen Start-Bestand an); „nur ich“ der anderen Person fällt über `sichtFuer` heraus.
  const f = await loadJson<import('@/lib/familie/typen').Familie>(familieName(h)).catch(() => null);
  if (!f) return flussFamilie({ heute, gewesen: [], geplant: [] });
  const gewesen: MomentPunkt[] = [
    ...sichtFuer(f.dates ?? [], person).filter(d => d.status === 'stattgefunden').map(d => ({ id: `date:${d.id}`, titel: d.titel, tag: d.datum, art: 'date' as const })),
    ...sichtFuer(f.gespraeche ?? [], person).filter(g => g.status === 'gehalten').map(g => ({ id: `gespraech:${g.id}`, titel: 'Paar-Gespräch', tag: g.datum, art: 'gespraech' as const })),
    ...sichtFuer(f.wertschaetzungen ?? [], person).map(w => ({ id: `ws:${w.id}`, titel: 'Wertschätzung', tag: w.datum, art: 'wertschaetzung' as const })),
  ].filter(m => tag(m.tag));
  const geplant: MomentPunkt[] = [
    ...sichtFuer(f.dates ?? [], person).filter(d => d.status === 'geplant').map(d => ({ id: `date:${d.id}`, titel: d.titel, tag: d.datum, art: 'date' as const })),
    ...sichtFuer(f.gespraeche ?? [], person).filter(g => g.status === 'geplant').map(g => ({ id: `gespraech:${g.id}`, titel: 'Paar-Gespräch', tag: g.datum, art: 'gespraech' as const })),
    ...sichtFuer(f.vereinbarungen ?? [], person).filter(v => v.status === 'offen' && v.faellig).map(v => ({ id: `v:${v.id}`, titel: v.text, tag: v.faellig!, art: 'vereinbarung' as const })),
    ...sichtFuer(f.tage ?? [], person).map(t => ({ id: `tag:${t.id}`, titel: t.titel, tag: naechstes(t.datum, heute) ?? '', art: 'tag' as const })),
    ...gespraechsRhythmus(f, heute, naechstesGespraech),
  ].filter(m => tag(m.tag) && m.tag <= tagPlus(heute, VORAUS));
  return flussFamilie({ heute, gewesen, geplant, link: WEG.familie() });
}

// ── Netzwerken (Haushalt, Business) ──────────────────────────────────────────
async function netzwerken(heute: string): Promise<FlussReihe> {
  const [{ ladeCrm }, { kontakteFuerVerarbeitung }] = await Promise.all([import('@/lib/crm/speicher'), import('@/lib/crm/verarbeitung')]);
  const crm = await ladeCrm();
  // Eingeschränkte Kontakte (Art. 18) zählen mit, erscheinen aber nie mit Namen.
  const kontakte = new Map((await kontakteFuerVerarbeitung().catch(() => [])).map(k => [k.id, k]));
  const erfasst = crm.teilnahmen.filter(t => t.netzwerken && tag(t.netzwerken.erfasstAm)).map(t => t.netzwerken!.erfasstAm.slice(0, 10));
  const nachfassen = crm.teilnahmen.filter(t => t.netzwerken && tag(t.followUpAm) && !t.nachfassenVerzichtet).map(t => {
    const k = kontakte.get(t.kontaktId);
    return { id: `nf:${t.id}`, titel: k ? [k.vorname, k.nachname].filter(Boolean).join(' ') || 'Kontakt' : 'Kontakt', tag: t.followUpAm!.slice(0, 10), ...(k ? { link: WEG.akte(k.id) } : {}) };
  });
  return flussNetzwerken({ heute, erfasst, nachfassen, link: WEG.netzwerken() });
}

// ── Inbox (nur die eigenen Postfächer, Inbox 2 seit 06.10.) ──────────────────
async function inbox(person: string, heute: string): Promise<FlussReihe> {
  const [{ ladeGmailStand }, { ladeImapStand }, { ladePostfaecher }, { ladeInboxZustand }] = await Promise.all([
    import('@/lib/gmail/stand'), import('@/lib/postfach/spiegel'), import('@/lib/postfach/register'), import('@/lib/inbox/zustand'),
  ]);
  const [g, imap, register, zustand] = await Promise.all([ladeGmailStand(person).catch(() => null), ladeImapStand(person).catch(() => null), ladePostfaecher(person).catch(() => []), ladeInboxZustand(person).catch(() => null)]);
  const eigeneImap = new Set(register.filter(p => p.quelle === 'imap').map(p => p.id));
  // Eingang = Nachrichten von außen (Gmail: Posteingang; IMAP: Posteingang/Archiv) — je Tag gezählt, ohne Inhalte.
  const eingang = [
    ...Object.values(g?.koepfe ?? {}).filter(k => !k.labels.includes('SENT')).map(k => tag(k.am)),
    ...Object.values(imap?.koepfe ?? {}).filter(k => eigeneImap.has(k.postfachId) && k.ordner !== 'g').map(k => tag(k.am)),
  ].filter((t): t is string => !!t);
  // Wiedervorlagen: die eigenen (Inbox-Zustand der Person) — nie die einer anderen Person.
  const wiedervorlagen = Object.values(zustand?.gespraeche ?? {}).filter(x => x.spaeter && tag(x.spaeter.bis)).map(x => x.spaeter!.bis.slice(0, 10));
  const verbunden = !!g || eigeneImap.size > 0;
  // Offen = ungelesen im Posteingang (Köpfe, ohne den Strom neu zu bauen).
  const offen = Object.values(g?.koepfe ?? {}).filter(k => k.labels.includes('INBOX') && k.labels.includes('UNREAD')).length
    + Object.values(imap?.koepfe ?? {}).filter(k => eigeneImap.has(k.postfachId) && k.ordner === 'e' && k.labels.includes('UNREAD')).length;
  return flussInbox({ heute, eingang, wiedervorlagen, offen, verbunden, link: WEG.inbox() });
}

