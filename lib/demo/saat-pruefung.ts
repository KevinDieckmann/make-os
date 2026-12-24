// ─── MAKE OS — Demo-Instanz: Ausgangslage der Manni-Prüfgespräche (Server, 24.12.) ────────────────────────────────────────────────────────────────────
// Die goldenen Prüfgespräche (lib/manni/pruefung/gespraeche.ts) fragen nach Dingen, die die übrige Saat nicht trägt — Manni antwortete dann ehrlich „nicht
// gefunden“ und der Fall fiel schwach aus. Dieser Teil sät sie ADDITIV nach dem Kreislauf (lib/demo/saat.ts ruft `pruefungSaeen`), über die ROUTEN in-process
// (`rufe`, Person im Kopf `x-make-user`) — dieselben Schreibwege wie die Oberfläche:
//   1. eine offene, gestellte Rechnung der Holding (kdv) an die Hafenkontor Beispiel GmbH (die „Beispiel GmbH“ der Fälle; Firma aus fulfillment-ablauf.ts)
//      — Fälle „Zahlung der Beispiel GmbH über 2.380 € an die Holding“ (Rechnungsbezug) und die Mahn-/Zahlungsfragen
//   2. ein Kontakt von der Messe (Herkunft Veranstaltung) — Fall „Such den Kontakt von der Messe … übergib ihn an den Vertrieb“
//   3. ein neuer Lead aus dem Netzwerk (Typ Netzwerk, Herkunft persönlich bekannt, Stufe neu) — Fall „erste Ansprache an einen neuen Lead aus dem Netzwerk“
//   4. ein heute fälliges Follow-up (Anruf) am Messe-Kontakt — damit startet die Follow-up-Runde (Fall „Halt im laufenden Follow-up fest …“)
//   6.–13. (24.12. abends, Ausbau-Fälle `pg-ausbau-*`): zwei eigene Abende „Netzwerkabend“ (einer kommend mit Checkliste/Budget/Gast, einer vorbei mit
//      einem Gast „da“ zum Nachfassen) und eine besuchte Messe · ein Rechnungs-Entwurf an die Beispiel GmbH samt doppelter Kopie · ein zweites Mandat der
//      Beispiel GmbH OHNE Liquiplan-Posten · Dossier + ungeprüfte Personenkarte zum Hafen-Mandat · eine Buchungsseite „Erstgespräch“ ohne Buchungen ·
//      Projekt „Jahresabschluss (Beispiel)“ in der Holding mit drei Listen und zwei Dateien (eine doppelt) · Meilenstein „Kundenstart“ · ein offener
//      Brain-Vorschlag (nur mit Demo-Vault). Ausnahmen von „nur über Routen“ (begründet): die Personenkarte über die EINE Schreibstelle
//      `fulfillmentAendern` wie in fulfillment-analyse.ts (Karten entstehen sonst nur aus einem Modell-Lauf), der Brain-Vorschlag über `vorschlagAblegen`
//      (Vorschläge legt sonst nur Manni selbst ab — kein Browser-Weg). Nicht gesät: ein ÄNDERBARER Termin — in der Demo kommen Termine nur aus dem
//      Mac-Stand (`calendar-cache`, nie bearbeitbar); änderbar wären nur Termine einer echten iCloud-/Google-Verbindung.
// Bewusst NICHT gesät: eine laufende Follow-up-Regel. Eine Regel entsteht nur aus dem Klick auf eine Karte der Stapel-Art `followup-regel` in der eigenen
// Sitzung (Absender = eigenes Business-Postfach, Freigabe-Nachweis im Stapel) — das ist eine Außen-Freigabe, die die Saat nicht vortäuschen darf.
// Nachnamen bewusst ohne „Beispiel“: sonst träfe die Suche „Beispiel GmbH“ der Prüffälle auch diese Personen (Grünfeld Bau GmbH).
// Alles erfunden: Namen, Firmen, Beträge (Wächter tests/demo.test.ts liest jede Datei der Demo). Nichts wird versendet. Feste Kennungen → Zurücksetzen gleich.

import { tagPlus } from '@/lib/zeit/kalender-kern';
import { bauKennung, BAU_KOPF } from '@/lib/bau/kennung';
import { ABLAUF_DEMO_FIRMA, ABLAUF_DEMO_MANDAT } from './fulfillment-ablauf';
import type { DemoModul, DemoRufe, SaatSchritt } from './saat-fulfillment';

export const PRUEFUNG_ROUTEN = {
  kontakte: () => import('@/app/api/state/kontakte/route') as Promise<DemoModul>,
  finanzplanBestand: () => import('@/app/api/state/finanzplan/route') as Promise<DemoModul>,
  followup: () => import('@/app/api/crm/followup/route') as Promise<DemoModul>,
  crm: () => import('@/app/api/crm/bestand/route') as Promise<DemoModul>,
  rechnung: () => import('@/app/api/rechnung/route') as Promise<DemoModul>,
  dossier: () => import('@/app/api/fulfillment/dossier/route') as Promise<DemoModul>,
  buchung: () => import('@/app/api/kalender/buchung/route') as Promise<DemoModul>,
  aufgaben: () => import('@/app/api/state/tasks/route') as Promise<DemoModul>,
  dateien: () => import('@/app/api/aufgaben/dateien/route') as Promise<DemoModul>,
  meilensteine: () => import('@/app/api/state/meilensteine/route') as Promise<DemoModul>,
};

/** Feste Kennungen (Tests und Prüffälle finden sie wieder). */
export const PRUEFUNG_HOLDING_RECHNUNG = 're-demo-hafen-holding';
export const PRUEFUNG_HOLDING_BETRAG = 2380;
export const PRUEFUNG_MESSE = 'messe-kontakt';
export const PRUEFUNG_NETZWERK = 'netzwerk-lead';
/** Ausbau-Fälle (24.12. abends): feste Kennungen der neuen Einträge. */
export const PRUEFUNG_ABEND_KOMMEND = 'ev-demo-netzwerkabend-hafen';
export const PRUEFUNG_ABEND_VORBEI = 'ev-demo-netzwerkabend-altstadt';
export const PRUEFUNG_MESSE_EVENT = 'ev-demo-messe-logistik';
export const PRUEFUNG_MANDAT_OHNE_LIQUI = 'm-demo-hafen-betreuung';
export const PRUEFUNG_MANDAT_OHNE_LIQUI_TITEL = 'Betreuung Hafenkontor (Beispiel)';
export const PRUEFUNG_PROJEKT = 'p-demo-jahresabschluss';
export const PRUEFUNG_MEILENSTEIN = 'ms-demo-kundenstart';

export interface PruefungKontext {
  lena: string;
  heute: string;
  domain: string;
  rufe: DemoRufe;
  kontaktId: (schluessel: string) => string;
  /** Vault der Demo (nur, wenn er im Datenordner liegt) — sonst kein Brain-Vorschlag. */
  vaultDir?: string | null;
}

/** Wie `rufe`, nur mit einem multipart-Körper (Datei-Upload) — dieselben Köpfe (Person, Bau-Kennung). */
async function rufeMitDatei(modul: Promise<DemoModul>, pfad: string, person: string, form: FormData): Promise<Record<string, unknown>> {
  const fn = (await modul).POST as ((req: Request) => Promise<Response>) | undefined;
  if (!fn) throw new Error(`POST ${pfad}: Route kennt die Methode nicht.`);
  const kopf: Record<string, string> = { 'x-make-user': person };
  const bau = bauKennung();
  if (bau) kopf[BAU_KOPF] = bau;
  const r = await fn(new Request(`http://demo.invalid${pfad}`, { method: 'POST', headers: kopf, body: form }));
  const j = await r.json().catch(() => ({})) as Record<string, unknown>;
  if (!r.ok || j.ok === false) throw new Error(`POST ${pfad} → ${r.status}: ${String(j.error ?? j.fehler ?? '')}`);
  return j;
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

  // ── Ausbau-Fälle (24.12. abends) ─────────────────────────────────────────────────────────────────────────────────────────────────
  const geaendert = jetzt;
  // 6) Events: ein kommender eigener Abend (Checkliste, Budget, ein zugesagter Gast — der Messe-Kontakt), ein vergangener eigener Abend mit EINEM Gast „da“,
  //    noch nicht nachgefasst, und eine besuchte Messe (Reiter „Events“, Marke „Netzwerken“) ohne Zielliste. Der vergangene ist „durchgeführt“: Checkliste,
  //    Aufgaben und Liquiplan treffen so nur den kommenden, das Nachfassen nur den vergangenen.
  const marie = k.kontaktId('marie');
  await k.rufe(R.crm(), 'PATCH', '/api/crm/bestand', L, { ops: [
    { liste: 'events', op: 'upsert', eintrag: {
      id: PRUEFUNG_ABEND_KOMMEND, titel: 'Netzwerkabend Hafen (Beispiel)', format: 'stammtisch', ziel: 'Drei Gespräche mit Logistik-Entscheidern, die planbaren Vertrieb suchen (Beispiel)',
      datum: tagPlus(k.heute, 6), uhrzeit: '18:30', ort: 'Speicherhalle 3, Beispielstadt', kapazitaet: 24, status: 'einladung', geaendert,
      checkliste: [
        { id: 'cl-demo-raum', text: 'Raum bestätigen', tageVorher: 10, erledigt: true },
        { id: 'cl-demo-catering', text: 'Catering bestellen', tageVorher: 5, erledigt: false },
        { id: 'cl-demo-gaesteliste', text: 'Gästeliste abschließen', tageVorher: 3, erledigt: false },
      ],
      budget: [{ id: 'b-demo-raum', posten: 'Raummiete', betrag: 350 }, { id: 'b-demo-catering', posten: 'Catering', betrag: 480 }],
    } },
    { liste: 'events', op: 'upsert', eintrag: {
      id: PRUEFUNG_ABEND_VORBEI, titel: 'Netzwerkabend Altstadt (Beispiel)', format: 'stammtisch', ziel: 'Kennenlernen mit Hotel- und Gastro-Betrieben der Altstadt (Beispiel)',
      datum: tagPlus(k.heute, -5), uhrzeit: '19:00', ort: 'Altes Zollhaus, Beispielstadt', kapazitaet: 16, status: 'durchgefuehrt', geaendert,
    } },
    { liste: 'events', op: 'upsert', eintrag: {
      id: PRUEFUNG_MESSE_EVENT, titel: 'Messe Logistik Nord (Beispiel)', format: 'messe', ziel: 'Bestandskunden treffen und zwei neue Gespräche anbahnen (Beispiel)',
      datum: tagPlus(k.heute, 12), bisDatum: tagPlus(k.heute, 13), ort: 'Messehalle Beispielstadt', status: 'geplant', marke: 'Netzwerken', fuer: { art: 'make' }, anmeldung: 'angemeldet', geaendert,
    } },
    { liste: 'teilnahmen', op: 'upsert', eintrag: { id: 't-demo-abend-hafen-lars', eventId: PRUEFUNG_ABEND_KOMMEND, kontaktId: messe, status: 'zugesagt', rolle: 'gast', einladungsweg: 'persoenlich', eingeladenAm: k.heute, geaendert } },
    { liste: 'teilnahmen', op: 'upsert', eintrag: { id: 't-demo-abend-altstadt-marie', eventId: PRUEFUNG_ABEND_VORBEI, kontaktId: marie, status: 'da', rolle: 'gast', einladungsweg: 'persoenlich', geaendert } },
  ] });
  schritte.push({ name: 'Prüfgespräche: Events (zwei Netzwerkabende, eine Messe)', anzahl: 3 });

  // 7) Ein zweites Mandat der Beispiel GmbH OHNE Liquiplan-Posten (der Vorschlagsweg „Mandat → Liquiplan“ lief vorher — dieses bleibt bewusst offen).
  await k.rufe(R.crm(), 'PATCH', '/api/crm/bestand', L, { ops: [{ liste: 'mandate', op: 'upsert', eintrag: {
    id: PRUEFUNG_MANDAT_OHNE_LIQUI, kunde: 'Hafenkontor Beispiel GmbH', firmaId: ABLAUF_DEMO_FIRMA, kontaktIds: [k.kontaktId('hafen-ansprechperson')], titel: PRUEFUNG_MANDAT_OHNE_LIQUI_TITEL,
    art: 'retainer', gesellschaft: 'ug', status: 'aktiv', vertragUnterschrieben: true, start: k.heute, verlaengerung: 'manuell', honorar: { betrag: 600, basis: 'monat', netto: true }, ustSatz: 19,
    rechnungsrhythmus: 'monatlich', zahlungszielTage: 14, ziele: [], health: { beteiligung: null, umsetzung: null, wirkung: null, zahlung: null, stimmung: null }, leistungen: ['Betreuung'], offen: [], zustaendig: L,
  } }] });
  schritte.push({ name: 'Prüfgespräche: Mandat ohne Liquiplan', anzahl: 1 });

  // 8) Rechnungs-Entwurf der Monatsrechnung des Hafen-Mandats (wie der Morgenlauf) und eine versehentliche Kopie davon (der „doppelte“ Entwurf).
  const entwurf = (await k.rufe(R.rechnung(), 'POST', '/api/rechnung', L, { aktion: 'neu', quelle: 'mandat', mandatId: ABLAUF_DEMO_MANDAT, anfrageId: 'demo-pruefung-hafen-entwurf' })).rechnung as { id: string };
  await k.rufe(R.rechnung(), 'POST', '/api/rechnung', L, { aktion: 'kopie', id: entwurf.id, anfrageId: 'demo-pruefung-hafen-entwurf-kopie' });
  schritte.push({ name: 'Prüfgespräche: Rechnungs-Entwürfe (einer + Kopie)', anzahl: 2 });

  // 9) Dossier zum Hafen-Mandat (über die Route) und eine UNGEPRÜFTE Personenkarte ohne verknüpften Kontakt, Art.-14-Hinweis noch offen.
  await k.rufe(R.dossier(), 'POST', '/api/fulfillment/dossier', L, { aktion: 'anlegen', mandatId: ABLAUF_DEMO_MANDAT });
  {
    const [sp, { personenAnwenden }, { art14FaelligAm }] = await Promise.all([import('@/lib/fulfillment/speicher'), import('@/lib/fulfillment/analyse/personen-anwenden'), import('@/lib/fulfillment/analyse/dsgvo')]);
    const erfasst = tagPlus(k.heute, -2);
    const quelle = { id: 'dq-demo-hafen-team', url: 'https://hafen.example/team', titel: 'Team', domain: 'hafen.example', abgerufenAm: erfasst };
    await sp.fulfillmentAendern('personen', d => personenAnwenden(d, { op: 'karte-neu', karte: {
      id: 'pp-demo-hafen-gf', mandatId: ABLAUF_DEMO_MANDAT, funktion: 'Geschäftsführung', name: 'Mara Beispiel', rolleSeit: '03/2020',
      werdegang: [{ id: 'da-demo-hafen-1', text: 'Seit 2020 Geschäftsführung, vorher Leitung Disposition.', art: 'fakt', quellen: [quelle.id], stand: erfasst, agent: 'a4' }],
      themen: [{ id: 'da-demo-hafen-2', text: 'Interesse an festen Abläufen für Angebote.', art: 'hypothese', quellen: [quelle.id], stand: erfasst, agent: 'a4' }],
      auftritte: [], aufhaenger: [], identitaet: 'hoch', ausgelassen: ['Familie'], quellen: [quelle], art14: { faelligAm: art14FaelligAm(erfasst) }, erfasstAm: erfasst, status: 'entwurf',
    } }, { person: L, heute: k.heute, standVon: () => '' }), { art: 'system' });
  }
  schritte.push({ name: 'Prüfgespräche: Dossier + Personenkarte (Hafen)', anzahl: 2 });

  // 10) Eine alte Buchungsseite fürs Erstgespräch — ohne Buchungen, Zielkalender „Arbeit“ (Business).
  await k.rufe(R.buchung(), 'POST', '/api/kalender/buchung', L, { aktion: 'seite', seite: {
    titel: 'Erstgespräch (alt, Beispiel)', person: L, fenster: [{ tage: [2, 4], von: '10:00', bis: '12:00' }], dauerMin: 30, tageVoraus: 21, vorlaufMin: 1440, maxJeTag: 2, pufferMin: 15,
    rasterMin: 30, zielKalender: 'Arbeit', ort: 'Video', verantwortlich: 'Nordlicht Labs (Beispiel), datenschutz@example.invalid', aktiv: false,
  } });
  schritte.push({ name: 'Prüfgespräche: Buchungsseite ohne Buchungen', anzahl: 1 });

  // 11) Projekt „Jahresabschluss (Beispiel)“ in der Holding: drei Listen („Abgabe“ bewusst NICHT oben) und zwei kleine Dateien — dieselbe zweimal.
  await k.rufe(R.aufgaben(), 'PATCH', '/api/state/tasks', L, { struktur: {
    projekte: [{ op: 'upsert', eintrag: { id: PRUEFUNG_PROJEKT, title: 'Jahresabschluss (Beispiel)', spaceId: 'kdv', category: 'business', owner: 'both', color: '#DE9E63', tags: [], archived: false, start: k.heute, ende: tagPlus(k.heute, 90) } }],
    listen: [
      { op: 'upsert', eintrag: { id: 'l-demo-ja-belege', projektId: PRUEFUNG_PROJEKT, titel: 'Belege', sortOrder: 0 } },
      { op: 'upsert', eintrag: { id: 'l-demo-ja-pruefung', projektId: PRUEFUNG_PROJEKT, titel: 'Prüfung', sortOrder: 1 } },
      { op: 'upsert', eintrag: { id: 'l-demo-ja-abgabe', projektId: PRUEFUNG_PROJEKT, titel: 'Abgabe', sortOrder: 2 } },
    ],
  } });
  const csv = 'Datum;Text;Betrag\n01.12.;Beispielbuchung (erfunden);-10,00\n';
  for (const notiz of ['Kontoauszug (Beispiel)', 'Kontoauszug (Beispiel) — versehentlich zweimal hochgeladen']) {
    const form = new FormData();
    form.append('datei', new File([csv], 'kontoauszug-12.csv', { type: 'text/csv' }));
    form.append('meta', JSON.stringify({ projektId: PRUEFUNG_PROJEKT, bereich: 'business', notiz }));
    await rufeMitDatei(R.dateien(), '/api/aufgaben/dateien', L, form);
  }
  schritte.push({ name: 'Prüfgespräche: Projekt Jahresabschluss (Listen, Dateien)', anzahl: 1 + 3 + 2 });

  // 12) Meilenstein „Kundenstart“ (Business, am Hafen-Mandat).
  await k.rufe(R.meilensteine(), 'PATCH', '/api/state/meilensteine', L, { ops: [{ op: 'upsert', eintrag: {
    id: PRUEFUNG_MEILENSTEIN, titel: 'Kundenstart Hafenkontor', zielId: 'z-demo-umsatz', faellig: tagPlus(k.heute, 21), aufwand: 12, personen: [`konto-${L}`], fortschritt: 0,
    messlatte: 'Kick-off gehalten, Unterlagen vollständig', mandatId: ABLAUF_DEMO_MANDAT, space: 'business', erledigt: false, rang: 30,
  } }] });
  schritte.push({ name: 'Prüfgespräche: Meilenstein Kundenstart', anzahl: 1 });

  // 13) Ein offener Brain-Vorschlag (gemeinsam → in der Sicht Business sichtbar) — nur, wenn die Demo einen eigenen Vault hat.
  let brain = 0;
  if (k.vaultDir) {
    const { vorschlagAblegen } = await import('@/lib/brain/inbox');
    const r = await vorschlagAblegen({
      titel: 'Ablauf Erstgespräch (Beispiel)', ziel: 'neu', vertraulichkeit: 'gemeinsam', erstelltVon: 'zoe', quelle: 'Demo (erfunden)',
      begruendung: 'Kam in drei Gesprächen der letzten Wochen vor (Beispiel).',
      text: 'Erstgespräche laufen in vier Schritten: Ausgangslage, Ziel, Hindernisse, nächster Schritt. Am Ende steht immer ein Termin oder ein klares Nein. (Beispiel)',
    }, { tag: k.heute });
    if (r.ok) brain = 1;
  }
  schritte.push({ name: 'Prüfgespräche: Brain-Vorschlag', anzahl: brain });

  return schritte;
}
