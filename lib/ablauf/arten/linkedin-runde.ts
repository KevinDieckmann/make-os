// ─── Ablauf-Art „LinkedIn-Runde“ (22.12., Vertrieb geschärft; Logik der Prozess-Vorlage V05 + Mehrkanal-Schritte) — Bereich Business ──────────────
// LinkedIn bleibt Handarbeit: MAKE OS öffnet nur (Manni `extern_oeffnen`), die Person klickt in LinkedIn selbst und hakt hier ab. Zwei Quellen, beide aus den
// Rechnungen der Seiten und NUR über `crmSicht` gelesen:
//   (a) die Vernetzen-Runde der Person (`netzRunde` für IHR Profil: schreiben · nachfassen · anfragen · zurückziehen; „anreichern“ bleibt auf der Seite),
//   (b) fällige Follow-ups der Art „linkedin“ (Mehrkanal-Schritte des Kampagnen-Motors, `faellige`), zuständig die Person.
// Je Person ein Schritt (Follow-up vor Vernetzen-Schritt). In `daten` nur Kontakt-Kennung, Quelle, Stufe bzw. Follow-up-Kennung.
//   erledigen    (b) → POST /api/crm/followup `erledigen` (Aktivität am Kontakt, der Motor rückt weiter); (a) → nur in der Runde abgehakt — den Stand der Vernetzung
//                hält Manni über die Aktion `netzwerk_status` fest (Karte; `/api/crm/netzwerk` hat keinen Dienstweg-Zugang über `innen()`).
//   ueberspringen · abschliessen (schreibt nichts). Gesendet wird NIE etwas.

import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import type { NetzStufe } from '@/lib/crm/netzwerk';
import { anzeigename } from '@/lib/make-one/crm';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';

export const LINKEDIN_RUNDE_ART = 'linkedin-runde';
export const LR = { anzahl: 15, anzahlMin: 1, anzahlMax: 40, abschluss: 'abschluss' } as const;
export const LINKEDIN_RUNDE_AKTIONEN = ['erledigen', 'ueberspringen', 'abschliessen'] as const;
/** Vernetzen-Stufen, die heute eine Handlung in LinkedIn brauchen — in dieser Reihenfolge. */
export const LR_STUFEN: readonly NetzStufe[] = ['schreiben', 'nachfassen', 'anfragen', 'zurueckziehen'];
/** Was die Person in LinkedIn tut und welcher Vermerk (`netzwerk_status` schritt) danach passt. */
export const LR_TUN: Record<string, { tun: string; vermerk: string }> = {
  schreiben: { tun: 'die Nachricht nach der Vernetzung schreiben', vermerk: 'geschrieben' },
  nachfassen: { tun: 'auf Antwort schauen und nachfassen', vermerk: 'antwort' },
  anfragen: { tun: 'Vernetzungsanfrage senden', vermerk: 'angefragt' },
  zurueckziehen: { tun: 'die offene Anfrage zurückziehen', vermerk: 'zurueckgezogen' },
  followup: { tun: 'den LinkedIn-Schritt der Reihe erledigen', vermerk: '' },
};

export interface LrEintrag { kontaktId: string; quelle: 'netz' | 'followup'; stufe?: string; followupId?: string; ergebnis?: 'erledigt'; entfallen?: boolean }
export interface LrDaten { datum: string; eintraege: LrEintrag[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

export function lrDaten(a: Pick<Ablauf, 'daten'>): LrDaten {
  const d = a.daten as Partial<LrDaten>;
  return { datum: typeof d.datum === 'string' ? d.datum : '', eintraege: Array.isArray(d.eintraege) ? (d.eintraege as LrEintrag[]).filter(x => x && typeof x.kontaktId === 'string') : [] };
}

/**
 * Die Runde (rein): LinkedIn-Follow-ups der Person (nur echte, fällig bis heute) zuerst, dann die Vernetzen-Karten der Handlungs-Stufen; je Person einer,
 * nie eingeschränkte Kontakte.
 */
export function lrRunde(
  followups: readonly { id: string; art: string; virtuell?: boolean; kontaktId?: string; zustaendig: string; tageUeber: number }[],
  netz: readonly { kontaktId: string; stufe: string }[],
  person: string, eingeschraenkt: ReadonlySet<string>, n: number,
): LrEintrag[] {
  const raus: LrEintrag[] = [];
  const schon = new Set<string>();
  for (const f of followups) {
    if (f.art !== 'linkedin' || f.virtuell || !f.kontaktId || f.tageUeber < 0) continue;
    if (f.zustaendig && f.zustaendig !== person && f.zustaendig !== 'beide') continue;
    if (eingeschraenkt.has(f.kontaktId) || schon.has(f.kontaktId)) continue;
    schon.add(f.kontaktId); raus.push({ kontaktId: f.kontaktId, quelle: 'followup', followupId: f.id });
  }
  for (const st of LR_STUFEN) for (const k of netz) {
    if (k.stufe !== st || eingeschraenkt.has(k.kontaktId) || schon.has(k.kontaktId)) continue;
    schon.add(k.kontaktId); raus.push({ kontaktId: k.kontaktId, quelle: 'netz', stufe: st });
  }
  return raus.slice(0, n);
}

async function sicht(person: string) {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  return crmSicht(person);
}
const KEIN_CRM = 'Die LinkedIn-Runde gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.';

/** Die Runde der Person gerechnet aus der Sicht (dieselben Rechnungen wie die Seiten). */
export async function linkedinRundeFuer(s: NonNullable<Awaited<ReturnType<typeof sicht>>>, person: string, n: number): Promise<LrEintrag[]> {
  const [{ faellige }, { netzRunde }] = await Promise.all([import('@/lib/crm/followup'), import('@/lib/crm/netzwerk')]);
  const fus = faellige(s.kontakte, s.crm, s.heute, { wertelisten: s.crm.wertelisten });
  const netz = netzRunde(s.kontakte, person, s.heute).karten.map(k => ({ kontaktId: k.kontakt.id, stufe: k.stufe }));
  return lrRunde(fus, netz, person, s.eingeschraenkt, n);
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const roh = start.eingabe.anzahl;
  if (roh !== undefined && roh !== null && (!Number.isInteger(roh) || Number(roh) < LR.anzahlMin || Number(roh) > LR.anzahlMax)) return nein(400, `anzahl ist eine ganze Zahl von ${LR.anzahlMin} bis ${LR.anzahlMax}.`);
  const s = await sicht(start.person);
  if (!s) return nein(403, KEIN_CRM);
  const eintraege = await linkedinRundeFuer(s, start.person, typeof roh === 'number' ? roh : LR.anzahl);
  if (!eintraege.length) return nichtsZuTun('Heute steht auf LinkedIn nichts an — nichts gestartet.');
  return {
    ok: true,
    schritte: [
      ...eintraege.map((e, i) => ({ id: `li${i + 1}`, titel: `LinkedIn ${i + 1}`, zusatz: LR_TUN[e.quelle === 'followup' ? 'followup' : e.stufe!]?.tun ?? 'LinkedIn', ziel: { seite: 'kontakt' as const, kennung: e.kontaktId } })),
      { id: LR.abschluss, titel: 'Abschluss', zusatz: 'LinkedIn-Runde abschließen' },
    ],
    daten: { datum: start.heute, eintraege } as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const s = await sicht(k.person);
  if (!s) return a.schritte;
  const d = lrDaten(a);
  return a.schritte.map((x, i) => {
    const e = d.eintraege[i];
    if (!e || x.id === LR.abschluss) return x;
    if (s.eingeschraenkt.has(e.kontaktId)) return { ...x, titel: 'Eingeschränkter Kontakt' };
    const kt = s.kontakt(e.kontaktId);
    return kt ? { ...x, titel: anzeigename(kt).slice(0, 120), zusatz: [x.zusatz, kt.firma].filter(Boolean).join(' · ').slice(0, 200) } : x;
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = lrDaten(a);
  const i = a.stelle;
  const x = d.eintraege[i];
  const rest = Math.max(0, d.eintraege.length - i - 1);
  const mit = (patch: Partial<LrEintrag>) => ({ ...d, eintraege: d.eintraege.map((y, j) => (j === i ? { ...y, ...patch } : y)) }) as unknown as Record<string, unknown>;

  if (e.aktion === 'abschliessen') {
    const erledigt = d.eintraege.filter(y => y.ergebnis === 'erledigt').length;
    const offen = d.eintraege.filter(y => !y.ergebnis && !y.entfallen).length;
    return { ok: true, fertig: true, abschlussSchritt: LR.abschluss, daten: { ...a.daten, bilanz: { schritte: d.eintraege.length, erledigt, offen } } as Record<string, unknown>,
      meldung: `LinkedIn-Runde abgeschlossen. Bilanz: ${d.eintraege.length} Schritte — ${erledigt} erledigt, ${offen} offen geblieben.` };
  }
  if (!x) return nein(409, 'Alle LinkedIn-Schritte sind durch — jetzt nur noch „abschliessen“.');
  if (e.kontakt !== undefined && e.kontakt !== null && e.kontakt !== x.kontaktId) return nein(409, `Der aktuelle Schritt gehört zu Kontakt ${x.kontaktId} (Schritt ${i + 1}) — nichts geändert.`);
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `LinkedIn-Schritt ${i + 1} übersprungen — noch ${rest} offen.` };
  if (e.aktion !== 'erledigen') return nein(400, 'Aktion unbekannt.');

  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  if (s.eingeschraenkt.has(x.kontaktId) || !s.kontakt(x.kontaktId)) return { ok: true, schritt: 'uebersprungen', zusatz: 'Kontakt nicht mehr da', daten: mit({ entfallen: true }), meldung: `LinkedIn-Schritt ${i + 1} übersprungen: der Kontakt ist nicht mehr ansprechbar — nichts geändert. Noch ${rest} offen.` };

  if (x.quelle === 'netz') {
    // Nur in der Runde abgehakt — der Vernetzen-Stand gehört der Vernetzen-Runde (Aktion netzwerk_status als Karte).
    const vermerk = LR_TUN[x.stufe ?? '']?.vermerk;
    return { ok: true, schritt: 'fertig', zusatz: 'abgehakt', daten: mit({ ergebnis: 'erledigt' }),
      meldung: `Abgehakt — LinkedIn-Schritt ${i + 1}.${vermerk ? ` Den Stand der Vernetzung (${vermerk}) hält Manni über aktion_vorbereiten „netzwerk_status“ fest (Karte) — oder die Person klickt ihn in der Vernetzen-Runde.` : ''} Noch ${rest} offen.` };
  }

  if (brauchtKarte(k)) return zugAlsKarte(k, {
    ablaufId: a.id, titel: 'LinkedIn-Runde · erledigt', nachher: `Follow-up ${x.followupId} erledigt (LinkedIn) — die Reihe rückt weiter.`,
    eingabe: { aktion: 'erledigen', kontakt: x.kontaktId }, zusatz: 'Erledigt wartet auf dein Ja',
    meldung: v => `VORGESCHLAGEN, NICHT ERLEDIGT — LinkedIn-Schritt ${i + 1} liegt als Karte ${v} im Freigabe-Stapel.`,
  });
  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
  const echt = (s.crm.followups ?? []).find(f => f.id === x.followupId);
  if (!echt || echt.status === 'abgesagt') return { ok: true, schritt: 'uebersprungen', zusatz: 'Follow-up nicht mehr da', daten: mit({ entfallen: true }), meldung: `LinkedIn-Schritt ${i + 1} übersprungen: das Follow-up gibt es nicht mehr. Noch ${rest} offen.` };
  if (echt.status === 'erledigt') return { ok: true, schritt: 'fertig', zusatz: 'war schon erledigt', daten: mit({ ergebnis: 'erledigt' }), meldung: `War schon erledigt — nichts doppelt. Noch ${rest} offen.` };
  const r = await innen('/api/crm/followup', 'POST', { aktion: 'erledigen', id: x.followupId }, k.person);
  if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht erledigt: ${innenFehler(r)}`);
  return { ok: true, schritt: 'fertig', zusatz: 'erledigt', wirkt: true, daten: mit({ ergebnis: 'erledigt' }), meldung: `Erledigt — LinkedIn-Schritt ${i + 1}, die Reihe rückt weiter. Noch ${rest} offen.` };
}

async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = lrDaten(a);
  const x = d.eintraege[a.stelle];
  const stand = `Zähler: ${d.eintraege.filter(y => y.ergebnis === 'erledigt').length} erledigt · ${d.eintraege.length} in der Runde`;
  if (!x) return { ok: true, text: `Alle LinkedIn-Schritte sind durch — es fehlt nur noch „abschliessen“. ${stand}` };
  const tun = LR_TUN[x.quelle === 'followup' ? 'followup' : x.stufe ?? '']?.tun ?? 'LinkedIn';
  return { ok: true, text: [
    `Aktuell LinkedIn-Schritt ${a.stelle + 1} von ${d.eintraege.length} · Kontakt ${x.kontaktId} · ${x.quelle === 'followup' ? `Follow-up ${x.followupId}` : `Vernetzen-Stufe ${x.stufe}`} · zu tun: ${tun}`,
    stand,
    'LinkedIn bleibt Handarbeit: öffnen mit extern_oeffnen (ohne kontakt = dieser Schritt), die Person klickt dort selbst. Aktionen: erledigen · ueberspringen. Nie etwas senden.',
  ].join('\n') };
}

export const LINKEDIN_RUNDE: AblaufArt = {
  art: LINKEDIN_RUNDE_ART, bereich: 'business', titel: 'LinkedIn-Runde',
  beschreibung: 'Die LinkedIn-Schritte des Tages nacheinander — Vernetzen-Runde und fällige LinkedIn-Schritte aus Reihen: öffnen, in LinkedIn selbst klicken, hier abhaken. Gesendet wird nie etwas.',
  aktionen: LINKEDIN_RUNDE_AKTIONEN, kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
