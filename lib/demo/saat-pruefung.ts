// ─── MAKE OS — Demo-Instanz: Ausgangslage der Manni-Prüfgespräche (Server, 24.12.) ────────────────────────────────────────────────────────────────────
// Die goldenen Prüfgespräche (lib/manni/pruefung/gespraeche.ts) fragen nach Dingen, die die übrige Saat nicht trägt — Manni antwortete dann ehrlich „nicht
// gefunden“ und der Fall fiel schwach aus. Dieser Teil sät sie ADDITIV nach dem Kreislauf (lib/demo/saat.ts ruft `pruefungSaeen`), über die ROUTEN in-process
// (`rufe`, Person im Kopf `x-make-user`) — dieselben Schreibwege wie die Oberfläche:
//   1. eine offene, gestellte Rechnung der Holding (kdv) an die Hafenkontor Beispiel GmbH (die „Beispiel GmbH“ der Fälle; Firma aus fulfillment-ablauf.ts)
//      — Fälle „Zahlung der Beispiel GmbH über 2.380 € an die Holding“ (Rechnungsbezug) und die Mahn-/Zahlungsfragen
//   2. ein Kontakt von der Messe (Herkunft Veranstaltung) — Fall „Such den Kontakt von der Messe … übergib ihn an den Vertrieb“
//   3. ein neuer Lead aus dem Netzwerk (Typ Netzwerk, Herkunft persönlich bekannt, Stufe neu) — Fall „erste Ansprache an einen neuen Lead aus dem Netzwerk“
//   4. ein heute fälliges Follow-up (Anruf) am Messe-Kontakt — damit startet die Follow-up-Runde (Fall „Halt im laufenden Follow-up fest …“)
// Bewusst NICHT gesät: eine laufende Follow-up-Regel. Eine Regel entsteht nur aus dem Klick auf eine Karte der Stapel-Art `followup-regel` in der eigenen
// Sitzung (Absender = eigenes Business-Postfach, Freigabe-Nachweis im Stapel) — das ist eine Außen-Freigabe, die die Saat nicht vortäuschen darf.
// Nachnamen bewusst ohne „Beispiel“: sonst träfe die Suche „Beispiel GmbH“ der Prüffälle auch diese Personen (Grünfeld Bau GmbH).
// Alles erfunden: Namen, Firmen, Beträge (Wächter tests/demo.test.ts liest jede Datei der Demo). Nichts wird versendet. Feste Kennungen → Zurücksetzen gleich.

import { tagPlus } from '@/lib/zeit/kalender-kern';
import { ABLAUF_DEMO_FIRMA } from './fulfillment-ablauf';
import type { DemoModul, DemoRufe, SaatSchritt } from './saat-fulfillment';

export const PRUEFUNG_ROUTEN = {
  kontakte: () => import('@/app/api/state/kontakte/route') as Promise<DemoModul>,
  finanzplanBestand: () => import('@/app/api/state/finanzplan/route') as Promise<DemoModul>,
  followup: () => import('@/app/api/crm/followup/route') as Promise<DemoModul>,
};

/** Feste Kennungen (Tests und Prüffälle finden sie wieder). */
export const PRUEFUNG_HOLDING_RECHNUNG = 're-demo-hafen-holding';
export const PRUEFUNG_HOLDING_BETRAG = 2380;
export const PRUEFUNG_MESSE = 'messe-kontakt';
export const PRUEFUNG_NETZWERK = 'netzwerk-lead';

export interface PruefungKontext {
  lena: string;
  heute: string;
  domain: string;
  rufe: DemoRufe;
  kontaktId: (schluessel: string) => string;
}

export async function pruefungSaeen(k: PruefungKontext): Promise<SaatSchritt[]> {
  const L = k.lena;
  const R = PRUEFUNG_ROUTEN;
  const jetzt = new Date().toISOString();
  const schritte: SaatSchritt[] = [];

  // 1) Offene Rechnung der Holding an die Hafenkontor Beispiel GmbH — gestellt, noch nicht fällig (Abnahme B12: nichts Überfälliges).
  //    Titel bewusst anders als „Workshop“: der Fall „Erfasse eine offene Rechnung … über 2.380 € für den Workshop“ soll nicht an einer Dublette hängen.
  await k.rufe(R.finanzplanBestand(), 'PATCH', '/api/state/finanzplan', L, { ops: [{ liste: 'rechnungen', op: 'upsert', eintrag: {
    id: PRUEFUNG_HOLDING_RECHNUNG, kunde: 'Hafenkontor Beispiel GmbH', titel: 'Strategie-Sparring (Beispiel)', betrag: PRUEFUNG_HOLDING_BETRAG, netto: 2000, ustSatz: 19,
    status: 'gestellt', nummer: `HB-${k.heute.slice(0, 4)}-${k.heute.slice(5, 7)}-01`, datum: tagPlus(k.heute, -10), faellig: tagPlus(k.heute, 4),
    leistungVon: tagPlus(k.heute, -12), leistungBis: tagPlus(k.heute, -12), firmaId: 'kdv', kundeFirmaId: ABLAUF_DEMO_FIRMA, kontaktId: k.kontaktId('hafen-ansprechperson'),
  } }] });
  schritte.push({ name: 'Prüfgespräche: Rechnung der Holding', anzahl: 1 });

  // 2) + 3) Zwei Kontakte: einer von der Messe, ein neuer Lead aus dem Netzwerk. Aktivitäten nur ab heute (Abnahme C8: keine Aktivität vor dem Anlagetag).
  const messe = k.kontaktId(PRUEFUNG_MESSE);
  const netzwerk = k.kontaktId(PRUEFUNG_NETZWERK);
  await k.rufe(R.kontakte(), 'PATCH', '/api/state/kontakte', L, { ops: [
    { op: 'upsert', eintrag: {
      id: messe, vorname: 'Lars', nachname: 'Probst', email: `lars@${k.domain}`, position: 'Geschäftsführer', firma: 'Grünfeld Bau GmbH', firmaId: 'f-demo-gruenfeld',
      stufe: 'angesprochen', prio: 'B', eignung: 'ja', herkunft: 'veranstaltung', quelle: 'Fachmesse (Beispiel)', besitzer: L,
      // 24.12. (Prüffall „Kampagne aus den Gesprächen“): ein echtes Gespräch und eine Mail-Einwilligung mit vollem Nachweis (erfunden) — sonst hat die
      // Demo niemanden mit grüner Ampel, und die Kampagne bliebe zu Recht leer.
      aktivitaeten: [{ am: jetzt, art: 'gespraech', text: 'Kennengelernt auf der Fachmesse (erfunden) — Interesse an planbarem Vertrieb, Rückruf vereinbart.', von: L,
        notiz: { bedarf: 'planbarer Vertrieb', signale: 'Budget im neuen Jahr' } }],
      einwilligungen: [{ kanal: 'mail', grundlage: 'einwilligung', erteiltAm: k.heute, zeitpunkt: jetzt, erfasstVon: L, nachweis: 'Kontaktformular am Messestand (Beispiel)',
        wortlautVersion: 'Messe-Formular v1 (Beispiel)', belegRef: 'Beleg Messe-Formular (Beispiel)' }],
    } },
    { op: 'upsert', eintrag: {
      id: netzwerk, vorname: 'Ida', nachname: 'Sommer', email: `ida@${k.domain}`, position: 'Gründerin', typen: ['Netzwerk'],
      stufe: 'neu', prio: 'B', eignung: 'ja', herkunft: 'bekannt', quelle: 'Netzwerk (Beispiel)', besitzer: L, aktivitaeten: [],
    } },
  ] });
  schritte.push({ name: 'Prüfgespräche: Kontakte (Messe, Netzwerk)', anzahl: 2 });

  // 4) Ein heute fälliges Follow-up — die Follow-up-Runde startet nur mit einem fälligen oder überfälligen.
  await k.rufe(R.followup(), 'POST', '/api/crm/followup', L, {
    aktion: 'anlegen', kontaktId: messe, art: 'anruf', text: 'Rückruf nach der Messe (Beispiel)', faellig: k.heute, zustaendig: L,
  });
  schritte.push({ name: 'Prüfgespräche: Follow-up heute', anzahl: 1 });

  // 5) 24.12. (Prüffälle Nachbericht/Sprachnotiz): ein Business-Termin von GESTERN mit dem Messe-Kontakt — ein Nachbericht „Termin war gut …“
  //    bezieht sich ohne Namen auf den letzten eigenen Termin mit Kontakt. Die Demo hat keinen Kalender-Anlegeweg, deshalb wie in saat-kreislauf.ts:
  //    Termin in den Termin-Stand, Bezug über die EINE Schreibstelle `bezugSetzen`.
  const gestern = tagPlus(k.heute, -1);
  const terminId = 'demo-pruefung-messe-gespraech';
  const [{ updateJson }, { bezugSetzen }] = await Promise.all([import('@/lib/store/local-db'), import('@/lib/kalender/bezug-server')]);
  await updateJson<{ events?: Record<string, unknown>[]; at?: string }>('calendar-cache', cur => ({ ...(cur ?? {}), events: [...(cur?.events ?? []).filter(e => e.id !== terminId),
    { id: terminId, title: 'Erstgespräch Grünfeld Bau (Beispiel)', startDate: `${gestern}T14:00:00`, endDate: `${gestern}T14:45:00`, allDay: false, calendarName: 'Arbeit', location: 'Video' }] }));
  await bezugSetzen(terminId, { firmaId: 'f-demo-gruenfeld', kontaktId: messe, tag: gestern, art: 'termin', von: L });
  schritte.push({ name: 'Prüfgespräche: Termin gestern mit Kontakt', anzahl: 1 });

  return schritte;
}
