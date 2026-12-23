// ─── Ablauf-Art „Woche planen“ (18.12., Vision Control, Paket A5a) — Bereich Business; dieselbe Mechanik für Privat in ./woche-privat.ts ───────
// Geführt durch die Woche — auf dem VORHANDENEN Wochenvorschlag (lib/planung/wochenvorschlag-server.ts `wochenvorschlagLesen`: Verfügbarkeit, freie
// Tage, Aufgaben und Meilensteine des Bereichs, Kapazität) — ohne zweite Rechnung und ohne zweiten Schreibweg:
//   starten     friert die Woche ein: Montag, Stunden-Bilanz (frei · Bedarf · geplant) und je vorgeschlagenem Fokus-Block NUR Kennung, Tag, Start,
//               Dauer, Aufgaben-Kennung. Schritte: „Bilanz“ (die Kapazität auf der Bühne), je Block ein Schritt (Ziel: der Kalender an dem Tag),
//               am Ende „Top 3“.
//   ergebnis    am Block: legt EINE Kalender-Karte in den Freigabe-Stapel (`legeKalenderVorschlaege` — Eiserne Regel 3: in den Kalender schreibt
//               erst das Ja). Der Schritt ist damit erledigt („Karte im Stapel“). An der Bilanz: weiter. Am Top-3-Schritt: mit `notiz` (die Worte der
//               Person) eine Karte „Fokus der Woche“ (`setze_fokus`, wie das Werkzeug: nur auf ein Ja).
//   ueberspringen  Block ohne Karte.
//   abschliessen   zählt (Karten · übersprungen) — schreibt nichts.
//   Plan-Check  (23.12. spät) zweiter Schritt: prüft Zeit · Geld · Umsatz · To-dos über den Lese-Weg von `plan_pruefen` (`planPruefenLesen`,
//               nur lesen) und legt aus den Vorschlägen Karten über die VORHANDENEN Werkzeuge (`planKarten`: create_task, setze_meilenstein) —
//               nie direkt. Was keine sichere Vorlage hat (Woche zu voll, Engpass, Umsatz-Lücke), steht nur in der Meldung. Kennungen der
//               Karten in `daten.planKarten` (wiederholt → nichts doppelt). Dieselbe Mechanik nutzt der Ziele-Review (`planCheckZug`).
// Antworten an Manni: Kennungen, Tage, Uhrzeiten, Stunden — keine Titel (die Titel der Blöcke sind Aufgaben-Titel; sie stehen nur an der Karte und
// auf der Bühne). Der Kalender der Karte ist der eigene der Person bzw. der gemeinsame, und er muss zum Bereich passen — sonst keine Karte.

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufBereich, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufStart, AblaufZug } from '../typen';
import type { PlanHorizont } from '@/lib/manni/plan-pruefen';

export const WOCHE_PLANEN_ART = 'woche-planen';
/** Kennung des Schritts „Plan-Check“ — dieselbe in Woche planen und Ziele-Review (steht in gespeicherten Abläufen, nie ändern). */
export const PLAN_CHECK = 'plancheck';
export const WP = { maxBloecke: 25, top3: 'top3', bilanz: 'bilanz', planCheck: PLAN_CHECK, fokusZeichen: 300 } as const;
const TAG = /^\d{4}-\d{2}-\d{2}$/;

/** Ein eingefrorener Block: nur Kennung, Zeit, Dauer und die Aufgaben-Kennung — nie der Titel. */
export interface WpBlock { id: string; date: string; startMin: number; dauerMin: number; taskId?: string; karte?: string }
export interface WpDaten { montag: string; freiMin: number; bedarfMin: number; geplantMin: number; bloecke: WpBlock[]; top3: string[]; fokusKarte?: string; planKarten?: string[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const uhr = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const stunden = (min: number) => `${Math.round((Number(min) || 0) / 6) / 10} h`;
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

export function wpDaten(a: Pick<Ablauf, 'daten'>): WpDaten {
  const d = a.daten as Partial<WpDaten>;
  return {
    montag: typeof d.montag === 'string' ? d.montag : '', freiMin: Number(d.freiMin) || 0, bedarfMin: Number(d.bedarfMin) || 0, geplantMin: Number(d.geplantMin) || 0,
    bloecke: Array.isArray(d.bloecke) ? (d.bloecke as WpBlock[]).filter(b => b && typeof b.id === 'string' && TAG.test(String(b.date))) : [],
    top3: Array.isArray(d.top3) ? (d.top3 as unknown[]).filter((x): x is string => typeof x === 'string') : [],
    ...(typeof d.fokusKarte === 'string' ? { fokusKarte: d.fokusKarte } : {}),
    ...(Array.isArray(d.planKarten) ? { planKarten: (d.planKarten as unknown[]).filter((x): x is string => typeof x === 'string') } : {}),
  };
}

/** Rein (getestet): Horizont des Plan-Checks der Wochenplanung — diese Woche = „woche“, eine kommende Woche = „monat“ (fünf Wochen ab heute). */
export const wpPlanHorizont = (montag: string, heute: string): PlanHorizont => (montag > heute ? 'monat' : 'woche');

/**
 * Der Schritt „Plan-Check“ (Woche planen, Ziele-Review): liest über `planPruefenLesen` (Bereich vom Server, nur lesen) und legt aus den Vorschlägen
 * Karten über die vorhandenen Werkzeuge in den Freigabe-Stapel. Schon gelegt (`schon`) → nichts doppelt. Meldung nur Ampeln, Zahlen, Kennungen.
 */
export async function planCheckZug(bereich: AblaufBereich, horizont: PlanHorizont, schon: readonly string[] | undefined, k: AblaufKontext):
  Promise<AblaufErgebnis<{ planKarten: string[]; zusatz: string; meldung: string }>> {
  if (schon?.length) return { ok: true, planKarten: [...schon], zusatz: `${schon.length} Karte${schon.length === 1 ? '' : 'n'} im Stapel`, meldung: `Plan-Check ist schon gelaufen — ${schon.length} Karte(n) im Freigabe-Stapel (${schon.join(', ')}). Weiter.` };
  const [{ planPruefenLesen, planKarten, planCheckKurz }, { lege }] = await Promise.all([import('@/lib/manni/plan-pruefen'), import('@/lib/manni/stapel')]);
  const l = await planPruefenLesen(k.person, { sicht: bereich }, { horizont });
  if (!l.ok) {
    const satz = typeof l.r === 'string' ? l.r : l.r.meldung;
    return nein(l.r && typeof l.r === 'object' && l.r.klasse === 'eingabe' ? 400 : 403, `Plan-Check nicht möglich: ${satz} — überspringen.`);
  }
  const { karten, ohneKarte } = planKarten(l.r.vorschlaege, l.meilensteine);
  const ids: string[] = [];
  for (const c of karten) {
    const v = await lege({
      werkzeug: c.werkzeug, gruppe: c.gruppe, titel: `${k.fremdGelesen ? 'Prüfen · ' : ''}${c.titel}`, nachher: c.nachher, eingabe: c.eingabe,
      person: k.person, quelle: 'gespraech', rechte: 'intern', ...(k.fremdGelesen ? { fremdGelesen: true as const } : {}),
    }, { gespraech: bereich });
    ids.push(v.id);
  }
  const rest = ohneKarte.map(v => v.art === 'woche_ueber' ? `woche_ueber ${v.woche} → entlasten (aktion_vorbereiten) oder Zeit blocken (plan_block)`
    : v.art === 'engpass' ? `engpass ${v.woche} → Zahlung/Einnahme als Karte über erfasse_planposten (Betrag nennt die Person)`
      : v.art === 'pipeline_luecke' ? `pipeline_luecke ${v.zeitraum} → Power Hour (ablauf_starten power-hour) und Hebel der prognose`
        : v.art === 'zusatz_festhalten' ? `zusatz_festhalten ${v.posten + 1} → erfasse_planposten` : `${v.art} meilenstein=${v.meilenstein} → planung_lage`);
  return {
    ok: true, planKarten: ids, zusatz: ids.length ? `${ids.length} Karte${ids.length === 1 ? '' : 'n'} im Stapel` : 'geprüft',
    meldung: [
      `PLAN-CHECK (${l.sicht === 'privat' ? 'Privat' : 'Business'}, Horizont ${horizont}, nur gelesen): ${planCheckKurz(l.r)}`,
      ids.length ? `VORGESCHLAGEN, NICHT ANGELEGT — ${ids.length} Karte(n) im Freigabe-Stapel (${ids.join(', ')}); es gilt erst das Ja.` : '',
      rest.length ? `Ohne Karte (Betrag oder Entscheidung der Person nötig): ${rest.join(' · ')}.` : '',
    ].filter(Boolean).join('\n'),
  };
}

/** Rein (getestet): aus dem Wochenvorschlag die eingefrorenen Daten — nur Kennungen und Zahlen, höchstens `WP.maxBloecke` Blöcke. */
export function wpDatenAus(v: { montag: string; freiMin: number; bedarfMin: number; geplantMin: number; bloecke: readonly { id: string; date: string; startMin: number; dauerMin: number; taskId?: string }[]; top3: readonly { id: string }[] }): WpDaten {
  return {
    montag: v.montag, freiMin: v.freiMin, bedarfMin: v.bedarfMin, geplantMin: v.geplantMin,
    bloecke: v.bloecke.slice(0, WP.maxBloecke).map(b => ({ id: b.id, date: b.date, startMin: b.startMin, dauerMin: b.dauerMin, ...(b.taskId ? { taskId: b.taskId } : {}) })),
    top3: v.top3.slice(0, 3).map(t => t.id),
  };
}

/** Rein (getestet): die Schritte — Bilanz, je Block einer (Ziel: der Kalender an seinem Tag), Top 3. */
export function wpSchritte(d: WpDaten): AblaufAnfang['schritte'] {
  return [
    { id: WP.bilanz, titel: 'Bilanz der Woche', zusatz: `frei ${stunden(d.freiMin)} · Bedarf ${stunden(d.bedarfMin)} · schon geplant ${stunden(d.geplantMin)}`, ziel: { seite: 'woche', kennung: d.montag } },
    { id: WP.planCheck, titel: 'Plan-Check', zusatz: 'Zeit · Geld · To-dos', ziel: { seite: 'woche', kennung: d.montag } },
    ...d.bloecke.map((b, i) => ({ id: `b${i + 1}`, titel: `Block ${i + 1}`, zusatz: `${b.date} ${uhr(b.startMin)} · ${b.dauerMin} Min.`, ziel: { seite: 'kalender-tag', kennung: b.date } })),
    { id: WP.top3, titel: 'Top 3 der Woche', zusatz: d.top3.length ? `${d.top3.length} Vorschläge` : 'eigene Wahl', ziel: { seite: 'woche', kennung: d.montag } },
  ];
}

async function vorschlag(person: string, montag: string, bereich: AblaufBereich) {
  const { wochenvorschlagLesen } = await import('@/lib/planung/wochenvorschlag-server');
  return wochenvorschlagLesen(person, montag, bereich);
}

function bauen(bereich: AblaufBereich, art: string, titel: string, beschreibung: string): AblaufArt {
  async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
    const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
    const k = await kontoSicht(start.person).catch(() => null);
    if (!k?.imHaushalt || k.operativ) return nein(403, 'Die Wochenplanung gibt es nur im Haushalt des Inhabers.');
    const { wocheAus } = await import('@/lib/planung/wochenvorschlag-server');
    const roh = start.eingabe.woche;
    if (roh !== undefined && roh !== null && (typeof roh !== 'string' || !TAG.test(roh))) return nein(400, 'woche als Tag JJJJ-MM-TT (ein Tag der gewünschten Woche).');
    const montag = wocheAus(roh, start.heute);
    if (!montag) return nein(400, 'Die Woche muss diese oder eine der nächsten acht sein.');
    const r = await vorschlag(start.person, montag, bereich);
    if (!r.ok) return nein(r.status, r.fehler);
    const offen = r.vorschlag.bloecke.filter(b => !r.uebernommen.includes(b.id));
    const d = wpDatenAus({ ...r.vorschlag, bloecke: offen });
    return { ok: true, titel: `${titel} · ab ${montag}`, schritte: wpSchritte(d), daten: d as unknown as Record<string, unknown> };
  }

  async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
    const d = wpDaten(a);
    const schritt = a.schritte[a.stelle];
    if (e.aktion === 'abschliessen') {
      const karten = d.bloecke.filter(b => b.karte).length;
      return { ok: true, fertig: true, abschlussSchritt: WP.top3, meldung: `Woche ab ${d.montag} durchgeplant: ${karten} von ${d.bloecke.length} Blöcken als Karte im Freigabe-Stapel${d.fokusKarte ? `, Fokus der Woche als Karte ${d.fokusKarte}` : ''}${d.planKarten?.length ? `, ${d.planKarten.length} Karte(n) aus dem Plan-Check` : ''}. In den Kalender kommt nur, was die Person freigibt.` };
    }
    if (!schritt) return nein(409, 'Alle Schritte sind durch — jetzt nur noch „abschliessen“.');
    if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `${schritt.titel} übersprungen.` };
    if (e.aktion !== 'ergebnis') return nein(400, 'Aktion unbekannt (ergebnis · ueberspringen · abschliessen · abbrechen).');

    if (schritt.id === WP.bilanz) return { ok: true, schritt: 'fertig', zusatz: 'angesehen', meldung: `Bilanz: frei ${stunden(d.freiMin)}, Bedarf ${stunden(d.bedarfMin)}, schon geplant ${stunden(d.geplantMin)} — ${d.bloecke.length} Blöcke vorgeschlagen. Weiter mit dem Plan-Check (Zeit · Geld · To-dos).` };

    if (schritt.id === WP.planCheck) {
      const p = await planCheckZug(bereich, wpPlanHorizont(d.montag, k.heute), d.planKarten, k);
      if (!p.ok) return p;
      return { ok: true, schritt: 'fertig', zusatz: p.zusatz, daten: { ...d, planKarten: p.planKarten } as unknown as Record<string, unknown>, meldung: `${p.meldung}\nWeiter mit Block 1.` };
    }

    if (schritt.id === WP.top3) {
      const fokus = text(e.notiz);
      if (!fokus) return { ok: true, schritt: 'fertig', zusatz: 'ohne Fokus-Satz', meldung: `Top 3: ${d.top3.length ? d.top3.map(id => `aufgabe=${id}`).join(', ') : 'keine Vorschläge'} — ein Fokus-Satz für die Woche kommt mit „notiz“ (die Worte der Person) als Karte. Dann „abschliessen“.` };
      if (fokus.length > WP.fokusZeichen) return nein(413, `Der Fokus-Satz ist zu lang (höchstens ${WP.fokusZeichen} Zeichen) — nichts vorgeschlagen.`);
      const { lege } = await import('@/lib/manni/stapel');
      const v = await lege({
        werkzeug: 'setze_fokus', gruppe: 'fokus', titel: 'Fokus der Woche setzen', nachher: `Woche ab ${d.montag}: „${fokus.slice(0, 120)}“`,
        eingabe: { horizont: 'woche', space: bereich, fuer: 'ich', text: fokus }, person: k.person, quelle: 'gespraech', rechte: 'intern',
        ...(k.fremdGelesen ? { fremdGelesen: true as const } : {}),
      }, { gespraech: bereich });
      return { ok: true, schritt: 'fertig', zusatz: 'Fokus als Karte', daten: { ...d, fokusKarte: v.id } as unknown as Record<string, unknown>, meldung: `VORGESCHLAGEN — der Fokus der Woche liegt als Karte ${v.id} im Freigabe-Stapel und gilt erst nach dem Ja. Dann „abschliessen“.` };
    }

    const i = d.bloecke.findIndex((_, j) => schritt.id === `b${j + 1}`);
    const block = d.bloecke[i];
    if (!block) return nein(409, 'Dieser Schritt gehört zu keinem Block mehr.');
    if (block.karte) return { ok: true, schritt: 'fertig', zusatz: 'Karte im Stapel', meldung: `Block ${i + 1} liegt schon als Karte ${block.karte} im Stapel.` };
    if (block.date < k.heute) return nein(409, `Block ${i + 1} liegt in der Vergangenheit (${block.date}) — überspringen.`);
    // Der Titel kommt frisch aus dem Wochenvorschlag (Aufgaben-Titel stehen nie im Ablauf); gibt es den Block nicht mehr, nichts vorschlagen.
    const r = await vorschlag(k.person, d.montag, bereich);
    if (!r.ok) return nein(r.status, r.fehler);
    const frisch = r.vorschlag.bloecke.find(b => b.id === block.id);
    if (!frisch) return nein(409, `Block ${i + 1} passt nicht mehr in die Woche (der Kalender hat sich geändert) — überspringen oder den Ablauf neu starten.`);
    const [{ vorschlagsKalenderFuer, legeKalenderVorschlaege }, { ladeEinstellungen }, { spaceVonKalender }] = await Promise.all([
      import('@/lib/manni/kalender-vorschlag'), import('@/lib/kalender/einstellungen'), import('@/lib/kalender/space'),
    ]);
    const einst = await ladeEinstellungen().catch(() => null);
    const kal = await vorschlagsKalenderFuer(k.person, einst);
    const kalender = [kal.eigen, kal.gemeinsam].find(n => !!n && spaceVonKalender(einst, n) === bereich);
    if (!kalender) return nein(409, `Kein Kalender im Bereich ${bereich === 'privat' ? 'Privat' : 'Business'} zugeordnet (Kalender › Einstellungen) — keine Karte gelegt.`);
    const [id] = await legeKalenderVorschlaege([{ title: frisch.titel, date: frisch.date, startHour: Math.floor(frisch.startMin / 60), startMin: frisch.startMin % 60, durationMin: frisch.dauerMin, calendar: kalender, grund: `Woche planen ab ${d.montag}` }], k.person, 'gespraech');
    if (!id) return nein(400, `Block ${i + 1} ließ sich nicht als Termin fassen — überspringen.`);
    return {
      ok: true, schritt: 'fertig', zusatz: 'Karte im Stapel',
      daten: { ...d, bloecke: d.bloecke.map((b, j) => (j === i ? { ...b, karte: id } : b)) } as unknown as Record<string, unknown>,
      meldung: `VORGESCHLAGEN, NICHT EINGETRAGEN — Block ${i + 1} (${block.date} ${uhr(block.startMin)}, ${block.dauerMin} Min.) liegt als Kalender-Karte ${id} im Freigabe-Stapel; eingetragen wird erst auf das Ja. Noch ${d.bloecke.length - i - 1} Blöcke.`,
    };
  }

  /** Lage für Manni: nur Zahlen, Tage, Uhrzeiten, Kennungen. */
  async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
    const d = wpDaten(a);
    const s = a.schritte[a.stelle];
    const karten = d.bloecke.filter(b => b.karte).length;
    return { ok: true, text: [
      `Woche ab ${d.montag} · frei ${stunden(d.freiMin)} · Bedarf ${stunden(d.bedarfMin)} · geplant ${stunden(d.geplantMin)} · ${d.bloecke.length} Blöcke, davon ${karten} als Karte`,
      s ? `Aktueller Schritt: ${s.titel}${s.zusatz ? ` (${s.zusatz})` : ''} — „ergebnis“ ${s.id === WP.top3 ? 'mit notiz = Fokus-Satz (Karte)' : s.id === WP.bilanz ? 'weiter' : s.id === WP.planCheck ? 'prüft Zeit · Geld · Umsatz · To-dos und legt Karten über create_task/setze_meilenstein (nur zum Ja)' : 'legt die Kalender-Karte'}, „ueberspringen“ lässt aus.` : 'Alle Schritte durch — „abschliessen“.',
      d.planKarten?.length ? `Plan-Check: ${d.planKarten.length} Karte(n) im Stapel (${d.planKarten.join(', ')}).` : '',
      d.top3.length ? `Top-3-Vorschläge: ${d.top3.map(id => `aufgabe=${id}`).join(', ')} (Titel auf der Bühne).` : '',
    ].filter(Boolean).join('\n') };
  }

  // Der Plan-Check gibt Geld (und im Business den Umsatz der Markttraktion) als Zahlen an das Modell — das Etikett trägt es.
  const kategorien = bereich === 'business' ? ['kalender', 'aufgaben', 'finanzen', 'crm'] : ['kalender', 'aufgaben', 'finanzen-privat'];
  return { art, bereich, titel, beschreibung, aktionen: ['ergebnis', 'ueberspringen', 'abschliessen'], kategorien, schritteFuer, weiter, lage };
}

export const wochePlanenFuer = bauen;

export const WOCHE_PLANEN: AblaufArt = bauen('business', WOCHE_PLANEN_ART, 'Woche planen',
  'Die Woche im Business durchgehen: Stunden-Bilanz, Plan-Check (Zeit · Geld · Umsatz · To-dos, Vorschläge als Karten), vorgeschlagene Fokus-Blöcke einzeln als Kalender-Karte zum Ja, am Ende der Fokus der Woche.');
