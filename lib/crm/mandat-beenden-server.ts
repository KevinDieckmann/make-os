// ─── Mandat beenden: Ende setzen UND den Liquiditätsplan angleichen (22.12., Manni-Abdeckung; nur Server) ───────────────────────────────
// Die Mandatsakte (components/os/crm/Kunden.tsx „Mandat beenden“) macht zwei Schritte nacheinander: das Mandat bekommt `status: 'beendet'` und
// das Ende (PATCH /api/crm/bestand, Regeln `wendeCrmAn`), danach enden seine Posten im Liquiditätsplan mit dem Mandat (POST /api/crm/liquiplan
// `beenden`). Das sind ZWEI Bestände nacheinander — deshalb hier EIN Vorgang über das Absichtsprotokoll (Art `mandat-beenden`, CLAUDE.md ›
// Absichtsprotokoll): bricht er nach dem Mandat ab, gleicht die Wiederaufnahme (Start, Takt, Durchsicht) die Posten nach. Jeder Schritt idempotent.
//
//   liquiplanAnsEnde    die EINE Stelle „Posten enden mit dem Mandat“ (der letzte Monat anteilig wie die Rechnung; am Monatsposten ändern sich
//                       nur Beginn und Ende) — auch für POST /api/crm/liquiplan `beenden`.
//   mandatBeenden       der ganze Vorgang (POST /api/crm/liquiplan `mandat-beenden`; Manni-Aktion `mandat_beenden` über dieselbe Route).
//   mandatBeendenFortsetzen   Wiederaufnahme (lib/store/absichten-fortsetzen.ts).
// Ohne Posten im Plan ist der zweite Schritt ein Nichts (kein Fehler) — die Antwort sagt es.

import { loadJson, updateJson } from '@/lib/store/local-db';
import type { Wer } from '@/lib/store/aenderungsprotokoll';
import type { Planposten } from '@/lib/make-one/liquiditaet';
import { absichtAbschliessen, absichtBeginnen, laeuftGerade, mitVorgang, type Absicht } from '@/lib/store/absichten';
import { ladeCrm, aendereCrm, wendeCrmAn, type CrmAnwendung } from './speicher';
import { karteiHaushalt } from './sperrliste';
import { beendenHinweise, mandatLiquiLage, mandatPosten, postenAngleichen, postenVomMandat } from './kunden';
import { anrechnungBestand } from './mandat-automatik-server';
import type { CrmBestand, Mandat } from './typen';

export const ABSICHT_MANDAT_BEENDEN = 'mandat-beenden' as const;
export const BEENDEN_SCHRITTE = ['mandat', 'liquiplan'] as const;

/** Posten des (beendeten) Mandats an sein Ende angleichen — `gefunden: false`, wenn keiner im Plan steht (nichts geschrieben). */
export async function liquiplanAnsEnde(m: Mandat, crm: CrmBestand, heute: string): Promise<{ gefunden: boolean; letzteZahlung?: string }> {
  const anrechnung = await anrechnungBestand(crm);
  const soll = mandatPosten(m, heute, { beendet: true, katalog: crm.leistungen, anrechnung });
  let gefunden = false;
  await updateJson<{ posten: Planposten[] }>('liquiplan', cur => {
    const l = cur?.posten ?? [];
    gefunden = l.some(x => postenVomMandat(x.id, m));
    return gefunden ? { ...(cur ?? {}), posten: postenAngleichen(l, m, soll, heute, { nurZeit: true }) } : cur ?? { posten: [] };
  });
  if (!gefunden) return { gefunden };
  const lage = mandatLiquiLage(m, (await loadJson<{ posten: Planposten[] }>('liquiplan'))?.posten ?? [], heute, crm.leistungen, anrechnung);
  return { gefunden, ...(lage.letzteZahlung ? { letzteZahlung: lage.letzteZahlung } : {}) };
}

interface BeendenDaten { mandatId: string; ende: string; heute: string; person: string; wer?: Wer }

export type BeendenErgebnis =
  | { ok: true; mandatId: string; ende: string; hinweise: string[]; posten: boolean; letzteZahlung?: string; schon?: true }
  | { ok: false; status: number; fehler: string };

/** Die Schritte — idempotent (ein schon beendetes Mandat mit diesem Ende bleibt, wie es ist). */
async function ausfuehren(h: string, absicht: Absicht): Promise<{ posten: boolean; letzteZahlung?: string }> {
  return mitVorgang(h, absicht, async v => {
    const D = v.absicht.daten as unknown as BeendenDaten;
    await v.schritt('mandat', async () => {
      const halter: { r?: CrmAnwendung } = {};
      await aendereCrm(cur => {
        const m = cur.mandate.find(x => x.id === D.mandatId);
        if (!m || (m.status === 'beendet' && (m.ende ?? '').slice(0, 10) === D.ende)) return cur;
        halter.r = wendeCrmAn(cur, [{ liste: 'mandate', op: 'teil', id: D.mandatId, felder: { status: 'beendet', ende: D.ende } }], new Date().toISOString(), D.person);
        return halter.r.bestand;
      }, D.wer);
      const r = halter.r;
      if (r && (r.konflikte.length || r.sperren.length || r.grenze.length || r.abgelehnt?.length || r.ungueltig?.length || r.fehler.length)) {
        throw new Error([...r.fehler, ...(r.abgelehnt ?? []), ...(r.ungueltig ?? []), ...r.grenze, ...r.sperren.map(s => s.text)].join(' · ').slice(0, 300) || 'Mandat nicht geändert.');
      }
    });
    const l = await v.schritt('liquiplan', async () => {
      const crm = await ladeCrm();
      const m = crm.mandate.find(x => x.id === D.mandatId);
      if (!m || m.status !== 'beendet') return { posten: false };
      const r = await liquiplanAnsEnde(m, crm, D.heute);
      return { posten: r.gefunden, ...(r.letzteZahlung ? { letzteZahlung: r.letzteZahlung } : {}) };
    }, r => r);
    return l ?? { posten: !!v.daten<boolean>('posten'), ...(v.daten<string>('letzteZahlung') ? { letzteZahlung: v.daten<string>('letzteZahlung') } : {}) };
  });
}

/**
 * Mandat beenden (Ende-Datum) und den Liquiditätsplan angleichen — ein Vorgang. Prüft vorher dieselben Regeln wie die Mandatsakte (`beendenHinweise`:
 * kein Tag bzw. Ende vor dem Beginn → 400; Hinweise zu Mindestlaufzeit/Kündigungsfrist kommen mit). `nurBusiness`: ein Mandat einer Privat-Einheit → 403.
 */
export async function mandatBeenden(o: { mandatId: string; ende: string; heute: string; person: string; wer?: Wer; nurBusiness?: boolean; istBusiness?: (m: Mandat) => boolean }): Promise<BeendenErgebnis> {
  const crm = await ladeCrm();
  const m = crm.mandate.find(x => x.id === o.mandatId);
  if (!m) return { ok: false, status: 404, fehler: 'Mandat nicht gefunden.' };
  if (o.nurBusiness && o.istBusiness && !o.istBusiness(m)) return { ok: false, status: 403, fehler: 'Dieses Mandat gehört zu einer Privat-Einheit — hier werden nur Business-Mandate beendet.' };
  const h0 = beendenHinweise(m, o.ende, o.heute);
  if (h0.fehler) return { ok: false, status: 400, fehler: h0.fehler };
  const h = await karteiHaushalt();
  const { absicht } = await absichtBeginnen(h, {
    art: ABSICHT_MANDAT_BEENDEN, schluessel: o.mandatId, schritte: BEENDEN_SCHRITTE, person: o.person,
    daten: { mandatId: o.mandatId, ende: o.ende, heute: o.heute, person: o.person, ...(o.wer ? { wer: o.wer } : {}) } satisfies BeendenDaten as unknown as Record<string, unknown>,
  });
  if (laeuftGerade(absicht.id)) return { ok: false, status: 409, fehler: 'Das Beenden läuft gerade — bitte gleich noch einmal nachsehen.' };
  const schon = m.status === 'beendet' && (m.ende ?? '').slice(0, 10) === o.ende;
  try {
    const r = await ausfuehren(h, absicht);
    await absichtAbschliessen(h, absicht.id, 'fertig', ['mandatId']);
    return { ok: true, mandatId: o.mandatId, ende: o.ende, hinweise: h0.hinweise, posten: r.posten, ...(r.letzteZahlung ? { letzteZahlung: r.letzteZahlung } : {}), ...(schon ? { schon: true as const } : {}) };
  } catch (e) {
    // Die Absicht bleibt offen (die Wiederaufnahme versucht es erneut); ein abgelehntes Mandat (Regeln) meldet den Grund.
    return { ok: false, status: 409, fehler: e instanceof Error ? e.message.slice(0, 300) : 'Mandat nicht beendet.' };
  }
}

/** Wiederaufnahme: Daten fehlen → verworfen; sonst die offenen Schritte nachholen. */
export async function mandatBeendenFortsetzen(h: string, a: Absicht): Promise<void> {
  const D = a.daten as Partial<BeendenDaten>;
  if (!D.mandatId || !D.ende || !D.person) { await absichtAbschliessen(h, a.id, 'verworfen'); return; }
  if (!D.heute) D.heute = D.ende;
  // Ist das Mandat inzwischen weg, gibt es nichts zu beenden.
  if (!a.schritte.find(s => s.name === 'mandat')?.erledigt && !(await ladeCrm()).mandate.some(x => x.id === D.mandatId)) { await absichtAbschliessen(h, a.id, 'verworfen'); return; }
  await ausfuehren(h, a);
  await absichtAbschliessen(h, a.id, 'fertig', ['mandatId']);
}
