// ─── Termin-Brief per Regel (19.12., Vertrieb mit Manni) — rein, ohne Modell, nichts gespeichert ───────────────────────────────────────────
// Zu einem Business-Termin mit Bezug (Kontakt, Firma, Deal, Mandat) rechnet diese Datei aus dem Bestand einen kurzen Brief — jedes Mal beim Lesen:
//   anlass        woher wir uns kennen: Herkunft der Person (feste Kennung), Herkunftskanal, Art der Quellen (Event, Kampagne, Empfehlung …) mit Datum,
//                 „vorgestellt durch jemanden“ nur als ja/nein — nie Namen oder Event-Titel.
//   verlauf       Aktivitäten der beteiligten Personen gezählt (davon echte Gespräche, `echtesGespraech`) und die jüngsten drei als Art + Tag.
//   offeneFragen  die Qualifizierungsfragen der EIGENEN Einstellungen, die am Lead noch offen sind (`LeadScore.scoring.sales`, sonst `KRITERIEN` „unklar“).
//   einwaende     womit zu rechnen ist (`wahrscheinlicheEinwaende`, lib/crm/einwaende.ts) — aus Qualifizierung und Deal-Stufe.
//   ziel          qualifizieren · folgetermin · entscheidung · start — aus der Deal-Stufe (`STUFEN`), SQL und Mandat.
//   deal          der offene (bzw. benannte) Deal mit Stufe, „weiter, wenn“ und dem Tag des nächsten Schritts.
// Art. 18: Gelesen wird nur aus der Sicht ohne eingeschränkte Personen (`crmSicht`); hängt der Termin an einer eingeschränkten Person oder bleibt nach dem
// Ausblenden niemand übrig, gibt es KEINEN Brief (`ausgenommen`). Die Ausgabe trägt Kennungen, Zahlen, Tage und feste Arten — Namen erst in der Anzeige.

import type { Aktivitaet, Kontakt } from '@/lib/make-one/crm';
import { ereignisMs } from '@/lib/make-one/crm';
import type { Chance, ChancenStufe, CrmBestand } from './typen';
import { KRITERIEN, leadZeileFuer, leads, leereKriterien, type LeadZeile } from './leads';
import { STUFEN, OFFENE_STUFEN, echtesGespraech } from './pipeline';
import { personenDerFirma } from './stationen';
import { herkunftVon, type HerkunftArt } from './herkunft';
import { wahrscheinlicheEinwaende, type EinwandArt } from './einwaende';
import { tagVon } from '@/lib/zeit';

export type TerminZiel = 'qualifizieren' | 'folgetermin' | 'entscheidung' | 'start';
export const TERMIN_ZIEL_TEXT: Readonly<Record<TerminZiel, string>> = {
  qualifizieren: 'Qualifizieren — klären, ob es einen echten Bedarf, eine Entscheiderin bzw. einen Entscheider und einen Zeitpunkt gibt.',
  folgetermin: 'Folgetermin — den nächsten Termin mit der entscheidenden Person fest vereinbaren.',
  entscheidung: 'Entscheidung — Optionen besprechen und ein Entscheidungsdatum festhalten.',
  start: 'Start — Ablauf, Ansprechpartner und die ersten Schritte festhalten.',
};
export const TERMIN_BRIEF_GRENZEN = { juengste: 3, quellen: 5, fragen: 6, einwaende: 3 } as const;

export interface TerminBezug { kontaktId?: string; firmaId?: string; dealId?: string; mandatId?: string }

export interface TerminBrief {
  /** Die Personen, aus denen gerechnet wurde (Kennungen, ohne eingeschränkte). */
  personen: string[];
  firmaId?: string;
  anlass: { herkunft?: string; kanal?: string; quellen: { art: HerkunftArt; tag?: string }[]; vorgestellt: boolean; ersterKontakt?: string };
  verlauf: { anzahl: number; gespraeche: number; juengste: { art: string; tag: string }[] };
  lead?: { id: string; status: string; sql: boolean; punkte: number; temperatur: string };
  offeneFragen: { id: string; name: string }[];
  einwaende: EinwandArt[];
  ziel: TerminZiel;
  deal?: { id: string; stufe: ChancenStufe; offen: boolean; weiterWenn?: string; naechsterSchrittAm?: string };
  mandat?: { id: string; status: string };
}

export type TerminBriefErgebnis =
  | { ok: true; brief: TerminBrief }
  | { ok: false; grund: 'ohne-bezug' | 'nicht-gefunden' | 'ausgenommen' };

/** Was der Brief aus dem Bestand braucht — die Sicht der Person (`crmSicht`: ohne eingeschränkte Kontakte, Kennungen der eingeschränkten). */
export interface BriefSicht { kontakte: readonly Kontakt[]; eingeschraenkt: ReadonlySet<string>; crm: CrmBestand; heute: string }

/** Ziel aus Deal-Stufe, SQL und Mandat (rein). */
export function terminZiel(e: { stufe?: ChancenStufe | null; sql?: boolean; mandatAktiv?: boolean }): TerminZiel {
  if (e.stufe === 'gewonnen') return 'start';
  if (e.stufe === 'angebot' || e.stufe === 'abschluss') return 'entscheidung';
  if (e.stufe === 'qualifiziert' || e.stufe === 'bedarf' || e.stufe === 'diagnose') return 'folgetermin';
  if (e.mandatAktiv) return 'start';
  return e.sql ? 'folgetermin' : 'qualifizieren';
}

const SYSTEM_ARTEN = new Set(['system', 'stufe', 'uebergabe']);
/** Tag einer Angabe: ein reiner Tag bleibt, ein Zeitpunkt wird zum Berliner Tag (`tagVon`). */
const tagAus = (x: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(x) ? x : tagVon(x));
const tagDer = (a: Aktivitaet): string => { const ms = ereignisMs(a); return Number.isFinite(ms) ? tagVon(new Date(ms).toISOString()) : tagVon(a.am); };

/** Verlauf der Personen: gezählt (ohne System-Einträge), davon echte Gespräche, die jüngsten drei als Art + Tag (rein). */
export function verlaufAus(personen: readonly Kontakt[]): TerminBrief['verlauf'] {
  const alle = personen.flatMap(k => (k.aktivitaeten ?? []).filter(a => a && a.von !== 'system' && !SYSTEM_ARTEN.has(a.art)));
  const sortiert = [...alle].sort((a, b) => ereignisMs(b) - ereignisMs(a));
  return {
    anzahl: alle.length,
    gespraeche: alle.filter(a => echtesGespraech(a)).length,
    juengste: sortiert.slice(0, TERMIN_BRIEF_GRENZEN.juengste).map(a => ({ art: a.art, tag: tagDer(a) })),
  };
}

/** Offene Qualifizierungsfragen (rein): aus dem Sales-Scoring der eigenen Einstellungen, sonst die alten Kernfragen „unklar“. */
export function offeneFragenAus(lead: LeadZeile | undefined): { id: string; name: string }[] {
  const sales = lead?.score.scoring?.sales;
  const raus = sales
    ? sales.teile.flatMap(t => t.kriterien).filter(k => k.quelle === 'frage' && k.offen).map(k => ({ id: k.id, name: k.name }))
    : KRITERIEN.filter(k => (lead?.kriterien ?? leereKriterien())[k.id] === 'unklar').map(k => ({ id: k.id as string, name: k.label }));
  return raus.slice(0, TERMIN_BRIEF_GRENZEN.fragen);
}

/** Der Brief zu einem Bezug (rein). Eingeschränkte Personen (Art. 18) → kein Brief; nichts wird gespeichert. */
export function terminBrief(s: BriefSicht, bezug: TerminBezug): TerminBriefErgebnis {
  const { crm } = s;
  if (!bezug.kontaktId && !bezug.firmaId && !bezug.dealId && !bezug.mandatId) return { ok: false, grund: 'ohne-bezug' };
  if (bezug.kontaktId && s.eingeschraenkt.has(bezug.kontaktId)) return { ok: false, grund: 'ausgenommen' };
  const nachId = new Map(s.kontakte.map(k => [k.id, k]));
  const deal = bezug.dealId ? crm.chancen.find(c => c.id === bezug.dealId) : undefined;
  const mandat = bezug.mandatId ? crm.mandate.find(m => m.id === bezug.mandatId) : undefined;
  if ((bezug.dealId && !deal) || (bezug.mandatId && !mandat)) return { ok: false, grund: 'nicht-gefunden' };
  const haupt = bezug.kontaktId ? nachId.get(bezug.kontaktId) : undefined;
  if (bezug.kontaktId && !haupt) return { ok: false, grund: 'nicht-gefunden' };
  const firmaId = bezug.firmaId ?? deal?.firmaId ?? mandat?.firmaId ?? haupt?.firmaId;
  const firma = firmaId ? crm.firmen.find(f => f.id === firmaId) : undefined;
  if (bezug.firmaId && !firma) return { ok: false, grund: 'nicht-gefunden' };

  // Beteiligte Kennungen; eingeschränkte fallen weg — bleibt niemand übrig, obwohl Personen benannt sind, gibt es keinen Brief.
  const benannt = [...new Set([bezug.kontaktId, ...(deal?.kontaktIds ?? []), ...(mandat?.kontaktIds ?? [])].filter((x): x is string => !!x))];
  const frei = benannt.filter(id => !s.eingeschraenkt.has(id));
  if (benannt.length && !frei.length) return { ok: false, grund: 'ausgenommen' };
  const personen: Kontakt[] = frei.map(id => nachId.get(id)).filter((k): k is Kontakt => !!k);
  if (!personen.length && firma) personen.push(...personenDerFirma(s.kontakte, firma.id, { nurAktiv: true }));

  const lead: LeadZeile | undefined = haupt
    ? leadZeileFuer(haupt, s.kontakte, crm, s.heute)
    : firma ? leads(personenDerFirma(s.kontakte as Kontakt[], firma.id), { ...crm, firmen: [firma] }, s.heute).find(z => z.id === firma.id)
      : personen[0] ? leadZeileFuer(personen[0], s.kontakte, crm, s.heute) : undefined;

  // Deal: benannt, sonst der offene Deal des Leads, sonst ein offener Deal an Person oder Firma.
  const ids = new Set(personen.map(k => k.id));
  const offenerDeal = (): Chance | undefined => {
    if (lead?.deal) { const c = crm.chancen.find(x => x.id === lead.deal!.id); if (c) return c; }
    return crm.chancen.filter(c => OFFENE_STUFEN.includes(c.stufe) && ((firmaId && c.firmaId === firmaId) || c.kontaktIds.some(id => ids.has(id))))
      .sort((a, b) => (a.naechsterSchritt?.datum ?? '9999').localeCompare(b.naechsterSchritt?.datum ?? '9999'))[0];
  };
  const d = deal ?? offenerDeal();
  const mandatAktiv = mandat ? mandat.status === 'aktiv'
    : crm.mandate.some(m => m.status === 'aktiv' && ((firmaId && m.firmaId === firmaId) || m.kontaktIds.some(id => ids.has(id))));
  const sql = lead ? lead.status === 'sql' : false;
  const ziel = terminZiel({ stufe: d?.stufe, sql, mandatAktiv });
  const verlauf = verlaufAus(personen);

  const hk = herkunftVon(personen, crm);
  const quellen: TerminBrief['anlass']['quellen'] = [];
  for (const t of hk.teile) {
    if (quellen.length >= TERMIN_BRIEF_GRENZEN.quellen) break;
    const tag = t.datum ? tagAus(t.datum) : undefined;
    if (!quellen.some(q => q.art === t.art && q.tag === tag)) quellen.push({ art: t.art, ...(tag ? { tag } : {}) });
  }
  const tage = personen.flatMap(k => (k.aktivitaeten ?? []).filter(a => a && a.von !== 'system' && !SYSTEM_ARTEN.has(a.art)).map(tagDer)).sort();
  const hauptPerson = haupt ?? personen[0];
  const anlass: TerminBrief['anlass'] = {
    ...(hauptPerson?.herkunft ? { herkunft: hauptPerson.herkunft } : {}),
    ...(lead?.kanal ? { kanal: lead.kanal } : hk.kanal ? { kanal: hk.kanal } : {}),
    quellen,
    vorgestellt: personen.some(k => !!k.vorgestelltDurch?.trim()),
    ...(tage[0] ? { ersterKontakt: tage[0] } : {}),
  };

  const stufeInfo = d ? STUFEN.find(x => x.id === d.stufe) : undefined;
  return {
    ok: true,
    brief: {
      personen: personen.map(k => k.id),
      ...(firma ? { firmaId: firma.id } : {}),
      anlass, verlauf,
      ...(lead ? { lead: { id: lead.id, status: lead.status, sql, punkte: lead.score.punkte, temperatur: lead.score.temperatur } } : {}),
      offeneFragen: ziel === 'start' ? [] : offeneFragenAus(lead),
      einwaende: ziel === 'start' ? [] : wahrscheinlicheEinwaende({ kriterien: lead?.kriterien, stufe: d?.stufe, gespraeche: verlauf.gespraeche }, TERMIN_BRIEF_GRENZEN.einwaende),
      ziel,
      ...(d ? { deal: { id: d.id, stufe: d.stufe, offen: OFFENE_STUFEN.includes(d.stufe), ...(stufeInfo?.weiterWenn ? { weiterWenn: stufeInfo.weiterWenn } : {}), ...(d.naechsterSchritt?.datum ? { naechsterSchrittAm: d.naechsterSchritt.datum } : {}) } } : {}),
      ...(mandat ? { mandat: { id: mandat.id, status: mandat.status } } : {}),
    },
  };
}

/** Der Brief als kurze Zeilen OHNE Namen — für das Modell und die Lage eines Ablaufs (nur Kennungen, Zahlen, Tage, feste Arten). */
export function briefZeilen(b: TerminBrief, einwandName: (a: EinwandArt) => string): string[] {
  const q = b.anlass.quellen.map(x => `${x.art}${x.tag ? ` ${x.tag}` : ''}`).join(', ');
  return [
    `Ziel: ${b.ziel} — ${TERMIN_ZIEL_TEXT[b.ziel]}`,
    `Anlass: ${[b.anlass.herkunft && `Herkunft ${b.anlass.herkunft}`, b.anlass.kanal && `Kanal ${b.anlass.kanal}`, q && `Quellen ${q}`, b.anlass.vorgestellt && 'vorgestellt durch jemanden', b.anlass.ersterKontakt && `erster Kontakt ${b.anlass.ersterKontakt}`].filter(Boolean).join(' · ') || 'nichts im Bestand'}`,
    `Verlauf: ${b.verlauf.anzahl} Aktivitäten, davon ${b.verlauf.gespraeche} Gespräche${b.verlauf.juengste.length ? ` · zuletzt ${b.verlauf.juengste.map(x => `${x.art} ${x.tag}`).join(', ')}` : ''}`,
    b.lead ? `Lead ${b.lead.id} · Status ${b.lead.status}${b.lead.sql ? ' (SQL)' : ''} · Score ${b.lead.punkte} (${b.lead.temperatur})` : 'Lead: keiner',
    b.deal ? `Deal ${b.deal.id} · Stufe ${b.deal.stufe}${b.deal.offen ? '' : ' (beendet)'}${b.deal.naechsterSchrittAm ? ` · nächster Schritt ${b.deal.naechsterSchrittAm}` : ' · ohne nächsten Schritt'}${b.deal.weiterWenn ? ` · weiter, wenn: ${b.deal.weiterWenn}` : ''}` : 'Deal: keiner offen',
    b.mandat ? `Mandat ${b.mandat.id} · ${b.mandat.status}` : '',
    `Offene Fragen: ${b.offeneFragen.map(f => `${f.id} (${f.name})`).join(' · ') || 'keine'}`,
    `Wahrscheinliche Einwände: ${b.einwaende.map(a => `${a} (${einwandName(a)})`).join(' · ') || 'keine'}`,
  ].filter(Boolean);
}
