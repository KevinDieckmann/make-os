// ─── Reha mit Manni betreuen (24.12.) — rein, Server UND Browser ─────────────────────────────────────────────────────────────────
// Rechnet aus dem EIGENEN Erholungs-Bestand (`erholung--<person>`, lib/gesundheit/erholung.ts) drei Dinge — gespeichert wird davon nichts:
//   · Erinnerungen   ist eine der eingestellten Reha-Erinnerungen jetzt dran? (Übungen · Check-in · Termin morgen) — Text der Meldung FEST und neutral
//   · Rezept-Rest    je laufender Behandlungsserie offen = geplant − wahrgenommen; ≤ `REZEPT_REST_AB` → Hinweis „neues Rezept/Verordnung besorgen“
//   · Reha-Woche     Einheiten je Tag gegen das Soll, Check-in-Verlauf, aktuelle Stufe, nächster Termin, Rezept-Rest, Erinnerungen an/aus
// Kein Rat: hier steht nie, was die Person tun soll (keine Stufe, keine Belastung, keine Pause) — nur, was sie selbst eingetragen hat (`PLAN_HINWEIS`).

import { tagPlus, wochentag } from '@/lib/zeit/kalender-kern';
import { REHA_ERINNERUNG_ARTEN, type ErholungStand, type RehaErinnerungArt, type Schub, type SchubSeite } from './erholung';
import { heuteFaellig, wocheVon } from './erholung-lage';
import { naechsterCheckin, planLagen } from './plan-lage';
import { erinnerungFaellig } from './schlaf';

/** Feste, neutrale Titel der Meldung — keine Werte, keine Namen, keine Behandlungsart. */
export const REHA_ERINNERUNG_TITEL: Readonly<Record<RehaErinnerungArt, string>> = {
  uebungen: 'Zeit für deine Übungen',
  checkin: 'Check-in fällig',
  termin: 'Morgen Termin',
};
/** Wort je Art für Karte, Lage und Bild. */
export const REHA_ERINNERUNG_WORT: Readonly<Record<RehaErinnerungArt, string>> = { uebungen: 'Übungen', checkin: 'Check-in', termin: 'Termin am Vortag' };
/** Wohin die Glocke führt (wie WEG.erholung). */
export const REHA_LINK = '/os/gesundheit?s=erholung';
/** Wie lange nach der eingestellten Uhrzeit der Takt noch erinnert (verpasster Takt) — danach erst am nächsten Tag. */
export const REHA_ERINNERUNG_FENSTER_MIN = 60;
/** Ab wie vielen offenen Terminen (einschließlich) einer laufenden Serie der Hinweis „neues Rezept/Verordnung“ kommt. */
export const REZEPT_REST_AB = 2;
/** Titel der privaten Aufgabe (Karte `reha_rezept_aufgabe`). */
export const REZEPT_AUFGABE_TITEL = 'Neues Rezept/Verordnung besorgen';

// ── Erinnerungen ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Gibt es an `tag` etwas, woran die Art erinnert? (Übungen fällig und nicht erledigt · Check-in fällig/überfällig und heute keiner · Termin am Folgetag.) */
export function rehaAnlass(s: ErholungStand, art: RehaErinnerungArt, tag: string): boolean {
  if (art === 'uebungen') {
    const tage = s.einstellungen.erinnerungen?.uebungen?.tage ?? [];
    if (tage.length && !tage.includes(wochentag(tag))) return false;
    return heuteFaellig(s, tag).some(f => !f.erledigt);
  }
  if (art === 'checkin') {
    return (s.plaene ?? []).some(p => {
      if (p.status !== 'aktiv' || p.checkins.some(c => c.tag === tag)) return false;
      const n = naechsterCheckin(p, tag);
      return !!n && n <= tag;
    });
  }
  const morgen = tagPlus(tag, 1);
  return s.behandlungen.some(b => b.status === 'laeuft' && b.termine.some(t => !t.erledigt && t.tag === morgen));
}

/**
 * Welche Reha-Erinnerungen sind jetzt dran? `wand` = Berliner Wandzeit „YYYY-MM-DDTHH:MM…“. Je Art: eingeschaltet, Uhrzeit im Fenster, Riegel nicht
 * schon für diesen Tag gesetzt UND es gibt einen Anlass. `tag` = Kalendertag der Erinnerungszeit (der Riegel-Wert).
 */
export function rehaErinnerungenFaellig(s: ErholungStand, wand: string, fenster = REHA_ERINNERUNG_FENSTER_MIN): { art: RehaErinnerungArt; tag: string }[] {
  const e = s.einstellungen.erinnerungen;
  if (!e) return [];
  const aus: { art: RehaErinnerungArt; tag: string }[] = [];
  for (const art of REHA_ERINNERUNG_ARTEN) {
    const x = e[art];
    if (!x?.an) continue;
    const f = erinnerungFaellig(x.um, wand, s.erinnert?.[art], fenster);
    if (f.faellig && rehaAnlass(s, art, f.tag)) aus.push({ art, tag: f.tag });
  }
  return aus;
}

/** Ist überhaupt eine Reha-Erinnerung eingeschaltet? (Der Takt liest sonst nichts weiter.) */
export const rehaErinnerungAn = (s: ErholungStand | null | undefined): boolean => !!s && REHA_ERINNERUNG_ARTEN.some(a => s.einstellungen.erinnerungen?.[a]?.an === true);

// ── Rezept-Rest ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface RezeptRest { id: string; geplant: number; erledigt: number; offen: number; knapp: boolean }

/** Je laufender Serie mit geplanter Anzahl: offen = geplant − wahrgenommen (nie unter 0); `knapp` ab `REZEPT_REST_AB`. Ohne `geplant` kein Eintrag. */
export function rezeptReste(s: ErholungStand): RezeptRest[] {
  return s.behandlungen.filter(b => b.status === 'laeuft' && b.geplant).map(b => {
    const erledigt = b.termine.filter(t => t.erledigt).length;
    const offen = Math.max(0, b.geplant! - erledigt);
    return { id: b.id, geplant: b.geplant!, erledigt, offen, knapp: offen <= REZEPT_REST_AB };
  });
}

// ── Reha-Woche ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface RehaTag { tag: string; ist: number; soll: number }
export interface RehaWoche {
  von: string;
  heute: string;
  /** Je Tag Mo–So: erledigte Einheiten aktiver Programme gegen die Programme mit festem Tag an diesem Wochentag. */
  tage: RehaTag[];
  /** Woche gesamt: erledigt gegen Summe „je Woche“ der aktiven Programme. */
  woche: { ist: number; soll: number };
  programme: number;
  /** Erster aktiver Gesundheitsplan (sonst null): Kennung, Stufe n von m, Check-ins (zuletzt bis fünf), nächster Check-in. */
  plan: { id: string; stufe: number | null; stufen: number; checkins: { tag: string; befinden?: number; belastbar?: number }[]; naechsterCheckin: string | null; checkinUeberfaellig: boolean } | null;
  /** Nächster offener Behandlungstermin ab heute (nur Tag/Uhr/Kennung der Serie). */
  naechsterTermin: { tag: string; uhr?: string; behandlung: string } | null;
  /** Überfällig: Termine vor heute, nicht als wahrgenommen abgehakt (laufende Serien). */
  termineOffenVorbei: number;
  rezept: RezeptRest[];
  erinnerungen: Record<RehaErinnerungArt, boolean>;
  /** Wochen in Folge mit erfülltem Wochen-Soll — nur gezählt, nie bewertet. `laufend` = diese Woche ist schon erfüllt. */
  serie: { wochen: number; laufend: boolean };
  /** Eingetragener Schmerz dieser Woche (Mittel über Einheiten mit Angabe) und offene Schübe — nur Eingetragenes, nie bewertet. */
  koerper: { schmerzMittel: number | null; schmerzN: number; schubOffen: number; schubSeit: string | null; schubStaerke: number | null };
}

/** Höchstens so viele Wochen zählt die Serie zurück. */
export const REHA_SERIE_MAX = 52;

/** Wochen in Folge, in denen die aktiven Programme ihr Wochen-Soll erreicht haben (ab der Vorwoche rückwärts, die laufende zählt erst, wenn erfüllt). */
export function rehaSerie(s: ErholungStand, heute: string): { wochen: number; laufend: boolean } {
  const aktiv = s.programme.filter(p => p.status === 'aktiv');
  const erfuellt = (tage: string[]) => {
    const ende = tage[tage.length - 1];
    const gilt = aktiv.filter(p => !p.angelegt || p.angelegt.slice(0, 10) <= ende);
    const soll = gilt.reduce((a, p) => a + p.proWoche, 0);
    if (soll <= 0) return false;
    const ids = new Set(gilt.map(p => p.id));
    const set = new Set(tage);
    const ist = s.einheiten.filter(e => set.has(e.tag) && e.programmId && ids.has(e.programmId)).length;
    return ist >= soll;
  };
  const diese = wocheVon(heute);
  const laufend = erfuellt(diese);
  let wochen = 0;
  let tag = tagPlus(diese[0], -1);
  while (wochen < REHA_SERIE_MAX) {
    const w = wocheVon(tag);
    if (!erfuellt(w)) break;
    wochen++;
    tag = tagPlus(w[0], -1);
  }
  return { wochen: Math.min(REHA_SERIE_MAX, wochen + (laufend ? 1 : 0)), laufend };
}

export function rehaWoche(s: ErholungStand, heute: string): RehaWoche {
  const tage = wocheVon(heute);
  const aktiv = s.programme.filter(p => p.status === 'aktiv');
  const ids = new Set(aktiv.map(p => p.id));
  const zaehlt = (tag: string) => s.einheiten.filter(e => e.tag === tag && e.programmId && ids.has(e.programmId)).length;
  const jeTag = tage.map(tag => ({ tag, ist: zaehlt(tag), soll: aktiv.filter(p => p.tage.includes(wochentag(tag))).length }));
  const lage = planLagen(s.plaene, heute).find(l => l.status === 'aktiv') ?? null;
  const offen = s.behandlungen.filter(b => b.status === 'laeuft').flatMap(b => b.termine.filter(t => !t.erledigt).map(t => ({ ...t, behandlung: b.id })));
  const naechster = offen.filter(t => t.tag >= heute).sort((a, b) => a.tag.localeCompare(b.tag) || (a.uhr ?? '').localeCompare(b.uhr ?? ''))[0];
  const er = s.einstellungen.erinnerungen ?? {};
  return {
    von: tage[0], heute, tage: jeTag,
    woche: { ist: jeTag.reduce((a, t) => a + t.ist, 0), soll: aktiv.reduce((a, p) => a + p.proWoche, 0) },
    programme: aktiv.length,
    plan: lage ? {
      id: lage.id, stufe: lage.aktuell === null ? null : lage.aktuell + 1, stufen: lage.stufen.length, checkins: lage.verlauf,
      naechsterCheckin: lage.naechsterCheckin, checkinUeberfaellig: lage.checkinUeberfaellig,
    } : null,
    naechsterTermin: naechster ? { tag: naechster.tag, ...(naechster.uhr ? { uhr: naechster.uhr } : {}), behandlung: naechster.behandlung } : null,
    termineOffenVorbei: offen.filter(t => t.tag < heute).length,
    rezept: rezeptReste(s),
    erinnerungen: { uebungen: er.uebungen?.an === true, checkin: er.checkin?.an === true, termin: er.termin?.an === true },
    serie: rehaSerie(s, heute),
    koerper: rehaKoerper(s, tage),
  };
}

/** Schmerz der Woche (nur Einheiten mit Angabe) und offene Schübe (jüngster zuerst) — eine Zahl, kein Urteil. */
export function rehaKoerper(s: ErholungStand, tage: string[]): RehaWoche['koerper'] {
  const set = new Set(tage);
  const werte = s.einheiten.filter(e => set.has(e.tag) && typeof e.schmerz === 'number').map(e => e.schmerz as number);
  const offen = [...(s.schuebe ?? [])].filter(x => !x.ende).sort((a, b) => b.beginn.localeCompare(a.beginn));
  return {
    schmerzMittel: werte.length ? Math.round((werte.reduce((a, b) => a + b, 0) / werte.length) * 10) / 10 : null,
    schmerzN: werte.length,
    schubOffen: offen.length,
    schubSeit: offen[0]?.beginn ?? null,
    schubStaerke: offen[0]?.staerke ?? null,
  };
}

// ─── Gesprächszettel & Tagebuchzeile (24.12., Block C) — rein ──────────────────────────────────────────────────
// Der Zettel vor einem Arzt-/Therapietermin fasst NUR eigene Einträge seit dem letzten wahrgenommenen Termin zusammen (sonst 28 Tage): Check-ins,
// Übungen je Programm, Stufe, Termine. Kein Rat, keine Bewertung — am Ende eine leere Liste „Fragen für den Termin“, die die Person füllt.

export const ZETTEL_TAGE_OHNE_TERMIN = 28;
export const REHA_TAGEBUCH_PFAD = 'Gesundheit/Reha-Tagebuch.md';
export const zettelPfad = (tag: string) => `Gesundheit/Gesprächszettel ${tag}.md`;

export interface Gespraechszettel { seit: string; bis: string; text: string; checkins: number; einheiten: number; schuebe: number }

// ── Schmerz je Einheit und Schübe (24.12.) — nur Eingetragenes, nie eine Schwelle, die bewertet ──────────────────────────────────

/** Seite in Worten (Zettel, Lage). */
export const SCHUB_SEITE_WORT: Readonly<Record<SchubSeite, string>> = { links: 'links', rechts: 'rechts', beidseits: 'beidseits' };
/** Wie viele Tage ein beendeter Schub in der Lage noch als „kürzlich“ zählt. */
export const SCHUB_KUERZLICH_TAGE = 28;
/** Höchstens so viele Schmerz-Angaben je Programm in der Lage. */
export const SCHMERZ_ZULETZT_MAX = 5;

/** Die letzten Einheiten eines Programms mit Schmerz-Angabe (älteste zuerst) — `n` höchstens. */
export function schmerzZuletzt(s: ErholungStand, programmId: string, n = SCHMERZ_ZULETZT_MAX): { tag: string; schmerz: number; schwierigkeit?: number }[] {
  return s.einheiten.filter(e => e.programmId === programmId && e.schmerz !== undefined).sort((a, b) => a.tag.localeCompare(b.tag)).slice(-n)
    .map(e => ({ tag: e.tag, schmerz: e.schmerz!, ...(e.schwierigkeit !== undefined ? { schwierigkeit: e.schwierigkeit } : {}) }));
}

/** Offene Schübe (ohne Ende) und solche, die in den letzten `tage` Tagen endeten — jüngste zuerst. */
export function schuebeAktuell(s: ErholungStand, heute: string, tage = SCHUB_KUERZLICH_TAGE): { offen: Schub[]; kuerzlich: Schub[] } {
  const ab = tagPlus(heute, -tage);
  const l = [...(s.schuebe ?? [])].sort((a, b) => b.beginn.localeCompare(a.beginn));
  return { offen: l.filter(x => !x.ende), kuerzlich: l.filter(x => !!x.ende && x.ende >= ab) };
}

/** Ein Schub in einer Zeile — Tage, Bereich und Worte der Person, Stärke als Zahl. */
export function schubZeile(x: Schub, opt: { mitWorten?: boolean } = {}): string {
  const teile = [`${x.beginn} bis ${x.ende ?? 'offen'}`, `${x.bereich}${x.seite ? ` (${SCHUB_SEITE_WORT[x.seite]})` : ''}`, `Stärke ${x.staerke}/10`];
  if (opt.mitWorten !== false && x.ausloeser) teile.push(`Auslöser (eigene Worte): ${x.ausloeser}`);
  return `${teile.join(' · ')}${opt.mitWorten !== false && x.notiz ? ` — ${x.notiz}` : ''}`;
}

/** Letzter wahrgenommener Termin (erledigt) vor `heute` über alle Serien — der Beginn des Zettels. */
function letzterTermin(s: ErholungStand, heute: string): string | null {
  let best: string | null = null;
  for (const b of s.behandlungen) for (const t of b.termine) if (t.erledigt && t.tag < heute && (!best || t.tag > best)) best = t.tag;
  return best;
}

export function gespraechszettel(s: ErholungStand, heute: string, opt: { seit?: string } = {}): Gespraechszettel {
  const seit = opt.seit ?? letzterTermin(s, heute) ?? tagPlus(heute, -ZETTEL_TAGE_OHNE_TERMIN);
  const imZeitraum = (tag: string) => tag >= seit && tag <= heute;
  const zeilen: string[] = [`# Gesprächszettel ${heute}`, '', `Eigene Einträge vom ${seit} bis ${heute} — zum Mitnehmen, keine Bewertung.`, ''];
  const plaene = (s.plaene ?? []).filter(p => p.status === 'aktiv');
  let checkins = 0;
  for (const p of plaene) {
    const erledigt = p.stufen.filter(st => st.erledigtAm).length;
    const cs = p.checkins.filter(c => imZeitraum(c.tag));
    checkins += cs.length;
    zeilen.push(`## Plan: ${p.titel}`, `- Stufe: ${Math.min(erledigt + 1, Math.max(p.stufen.length, 1))} von ${p.stufen.length || '–'}${p.abgestimmt ? ' (mit Therapie abgestimmt)' : ''}`);
    if (cs.length) {
      zeilen.push('- Check-ins:');
      for (const c of cs) zeilen.push(`  - ${c.tag}: ${[c.befinden !== undefined && `Befinden ${c.befinden}/5`, c.belastbar !== undefined && `belastbar ${c.belastbar}/5`].filter(Boolean).join(' · ') || 'ohne Zahl'}${c.notiz ? ` — ${c.notiz}` : ''}`);
    } else zeilen.push('- Check-ins: keine im Zeitraum');
    zeilen.push('');
  }
  const einheiten = s.einheiten.filter(e => imZeitraum(e.tag)).sort((a, b) => a.tag.localeCompare(b.tag));
  const jeProgramm = new Map<string, typeof einheiten>();
  for (const e of einheiten) { const n = (e.programmId && s.programme.find(p => p.id === e.programmId)?.name) || 'ohne Programm'; jeProgramm.set(n, [...(jeProgramm.get(n) ?? []), e]); }
  // 24.12.: je Einheit Schmerz (0–10), Schwierigkeit (1–5), Umfang — nur, was eingetragen ist.
  const einheitWerte = (e: (typeof einheiten)[number]) => [e.schmerz !== undefined && `Schmerz ${e.schmerz}/10`, e.schwierigkeit !== undefined && `Schwierigkeit ${e.schwierigkeit}/5`, e.umfang].filter(Boolean).join(' · ');
  zeilen.push('## Übungen', einheiten.length ? [...jeProgramm].map(([n, es]) => {
    const mitWerten = es.filter(e => einheitWerte(e));
    return [`- ${n}: ${es.length}×`, ...mitWerten.map(e => `  - ${e.tag}: ${einheitWerte(e)}`)].join('\n');
  }).join('\n') : '- keine eingetragen', '');
  // 24.12.: Schübe, die in den Zeitraum fallen (Beginn bis heute, Ende — oder offen — nach dem Beginn des Zettels).
  const schuebe = (s.schuebe ?? []).filter(x => x.beginn <= heute && (x.ende ?? heute) >= seit).sort((a, b) => a.beginn.localeCompare(b.beginn));
  zeilen.push('## Schübe im Zeitraum', schuebe.length ? schuebe.map(x => `- ${schubZeile(x)}`).join('\n') : '- keine eingetragen', '');
  const termine = s.behandlungen.flatMap(b => b.termine.filter(t => imZeitraum(t.tag)).map(t => `- ${t.tag}${t.uhr ? ` ${t.uhr}` : ''} · ${b.art}${t.erledigt ? ' · wahrgenommen' : ''}`));
  zeilen.push('## Termine im Zeitraum', termine.length ? termine.join('\n') : '- keine', '');
  zeilen.push('## Fragen für den Termin', '- ', '');
  return { seit, bis: heute, text: zeilen.join('\n'), checkins, einheiten: einheiten.length, schuebe: schuebe.length };
}

/** Eine Tagebuchzeile aus einer freigegebenen Karte `reha_tagebuch` — Zahlen, feste Wörter, Notiz in den Worten der Person. */
export function tagebuchZeile(f: { tag: string; befinden?: number; belastbar?: number; notiz?: string; programme?: string[]; schmerz?: number; schwierigkeit?: number }, programmName: (id: string) => string | undefined): string {
  const teile = [
    f.befinden !== undefined && `Befinden ${f.befinden}/5`,
    f.belastbar !== undefined && `belastbar ${f.belastbar}/5`,
    f.programme?.length ? `Übungen: ${f.programme.map(id => programmName(id) ?? 'Programm').join(', ')}` : '',
    f.schmerz !== undefined && `Schmerz ${f.schmerz}/10`,
    f.schwierigkeit !== undefined && `Schwierigkeit ${f.schwierigkeit}/5`,
  ].filter(Boolean);
  return `- **${f.tag}** ${teile.join(' · ') || 'Eintrag'}${f.notiz ? ` — ${f.notiz.replace(/\s+/g, ' ').trim()}` : ''}`;
}
