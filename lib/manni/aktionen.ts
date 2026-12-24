// ─── Manni handelt — der Aktions-Katalog (13.12., MANNI_PLAN.md › 12, Paket F1) ──────────────────────────────────────
// Auftrag 13.12.: alles im Dialog steuern — auf ein Ja anlegen, stellen und versenden.
//
// EINE Liste von Aktionen als DATEN statt eines eigenen Werkzeugs je Fähigkeit: Kennung, Route der Oberfläche, Methode, Felder,
// Wirkung, Anfrage-Körper, Vorschau-Satz. Manni ruft nur `aktion_vorbereiten` (lib/manni/aktion-werkzeug.ts) — das prüft die Felder
// HIER und legt eine Karte in den Freigabe-Stapel. Ausgeführt wird erst auf ein Ja, und zwar über DIESELBE Route, die ein Klick in
// der Oberfläche trifft (Rechte, Stand/409, Grenzen, Protokoll — lib/manni/aktion-werkzeug.ts). Neue Fähigkeit = eine Zeile hier.
// `stand`: Aktionen auf einem bestehenden Eintrag (Angebot, Rechnung) halten beim VORBEREITEN den Stand fest — geändert bis zum Ja → 409,
// es wird nie ein anderer Stand freigegeben, als die Karte zeigt.
//
// Wirkung: `intern` (bleibt in MAKE OS) · `aussen` (geht an Dritte — Mail, Mahnung, Einladung) · `geld` (Rechnung, Zahlung, Storno) ·
// `loeschen` (19.12.: nimmt etwas unwiederbringlich weg — Teilnahme, Link/Zugang). `aussen`, `geld` und `loeschen` laufen NUR mit einem Ja aus der eigenen Sitzung (eiserne Regel 3) — nie über den Dienstweg, nie aus fremdem Text.
// Rein und client-sicher (Vision Control zeigt Titel und Vorschau). Keine Namen, Firmen, Beträge — Werte kommen aus der Eingabe.
// Nicht hier: was ein eigenes Werkzeug schon kann (Aufgaben anlegen/ändern: create_task, aufgabe_aendern; Kontakte, neue Deals) — ein Weg statt zwei.
// Wächter: tests/manni-aktionen.test.ts (jede Route im Routen-Register, Methode erlaubt, außen/Geld nie ohne Sitzung).

export type { AktionWirkung, AktionFeld, AktionDef } from './aktionen/typen';
import type { AktionDef } from './aktionen/typen';
import { liestAusVon } from './aktionen/liest-aus';
// Teil-Listen je Bereich (19.12.): neue Aktionen stehen in lib/manni/aktionen/<bereich>.ts — jede Datei gehört einem Bereich, damit
// mehrere gleichzeitig daran bauen können. Die Liste unten bleibt der Bestand; der Katalog ist die Summe. Kennungen sind über alle eindeutig
// (Wächter tests/manni-aktionen.test.ts läuft über `AKTIONEN`).
import { AKTIONEN_VERTRIEB } from './aktionen/vertrieb';
import { AKTIONEN_MARKETING } from './aktionen/marketing';
import { AKTIONEN_FINANZEN } from './aktionen/finanzen';
import { AKTIONEN_PLANUNG } from './aktionen/planung';
import { AKTIONEN_UNTERNEHMEN } from './aktionen/unternehmen';
import { AKTIONEN_PRIVAT } from './aktionen/privat';
import { AKTIONEN_LIEFERUNG } from './aktionen/lieferung';
import { AKTIONEN_PROZESSE } from './aktionen/prozesse';
import { AKTIONEN_KANAELE } from './aktionen/kanaele';
import { AKTIONEN_DATEIEN } from './aktionen/dateien';
// 22.12. (Abdeckung): Buchungsanfragen der Buchungsseiten, Mandat beenden.
import { AKTIONEN_BUCHUNG } from './aktionen/buchung';
import { AKTIONEN_MANDATE } from './aktionen/mandate';

import { WEG } from '@/lib/wege';
import { bereichVonGesellschaft } from '@/lib/einheiten';
import { RECHT_HINWEIS } from '@/lib/recht/typen';

/** Deal-Stufen — dieselben Kennungen wie `STUFEN` in lib/crm/pipeline.ts (Wächter prüft den Gleichlauf). */
export const DEAL_STUFEN = ['qualifiziert', 'bedarf', 'diagnose', 'angebot', 'abschluss', 'gewonnen', 'verloren', 'geparkt'] as const;
/** Beschluss-Arten und Gremien — dieselben Kennungen wie `BESCHLUSS_ARTEN`/`GREMIEN` in lib/gesellschaften/modell.ts (Wächter prüft den Gleichlauf). */
export const BESCHLUSS_ARTEN_IDS = ['gesellschafterbeschluss', 'umlaufbeschluss', 'gf-beschluss', 'satzungsaenderung', 'kapitalmassnahme', 'gf-bestellung', 'gewinnverwendung', 'jahresabschluss', 'beiratsbeschluss', 'sonstiges'] as const;
export const BESCHLUSS_GREMIEN_IDS = ['gesellschafterversammlung', 'alleingesellschafter', 'geschaeftsfuehrung', 'beirat', 'aufsichtsrat', 'sonstiges'] as const;
/** Antwort, wenn ein Beschluss für eine Privat-Einheit vorbereitet werden soll (das Beschluss-Buch im Gespräch gibt es nur für Business-Gesellschaften). */
export const BESCHLUSS_NUR_BUSINESS = 'Beschlüsse bereite ich nur für Business-Gesellschaften vor — diese Kennung gehört zu einer Privat-Einheit.';


const ISO = /^\d{4}-\d{2}-\d{2}$/;
const t = (v: unknown, n = 80) => String(v ?? '').slice(0, n);
const mitWert = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;

const AKTIONEN_BESTAND: readonly AktionDef[] = [
  {
    id: 'deal_stufe', bereich: 'vertrieb', titel: 'Deal weiterschieben',
    beschreibung: 'Setzt die Stufe eines bestehenden Deals (Regeln des Servers: offene Stufe braucht nächsten Schritt mit Datum ab heute, „verloren“ einen Grund, „geparkt“ eine Wiedervorlage). Neue Deals legt chance_anlegen an.',
    route: '/api/crm/bestand', methode: 'PATCH', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des Deals' },
      stufe: { typ: 'wahl', werte: DEAL_STUFEN, beschreibung: 'Neue Stufe' },
      schritt: { typ: 'text', max: 300, beschreibung: 'Nächster Schritt (Pflicht für offene Stufen, falls keiner mit Datum ab heute steht)' },
      schrittDatum: { typ: 'datum', beschreibung: 'Datum des nächsten Schritts JJJJ-MM-TT' },
      grund: { typ: 'text', max: 200, beschreibung: 'Grund (Pflicht bei „verloren“)' },
      wiedervorlage: { typ: 'datum', beschreibung: 'Wiedervorlage JJJJ-MM-TT (Pflicht bei „geparkt“)' },
    },
    pflicht: ['id', 'stufe'],
    stand: { liste: 'stand.chancen', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _kennung, stand) => ({ ops: [{ liste: 'chancen', op: 'teil', id: f.id, felder: { stufe: f.stufe, ...(f.schritt && f.schrittDatum ? { naechsterSchritt: { text: f.schritt, datum: f.schrittDatum } } : {}), ...mitWert({ grund: f.grund, wiedervorlage: f.wiedervorlage }) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `→ ${t(f.stufe, 20)}${f.schritt ? ` · nächster Schritt „${t(f.schritt, 80)}“${f.schrittDatum ? ` am ${f.schrittDatum}` : ''}` : ''}${f.grund ? ` · Grund: ${t(f.grund, 80)}` : ''}${f.wiedervorlage ? ` · Wiedervorlage ${f.wiedervorlage}` : ''}`,
    zeigen: f => WEG.deal(String(f.id)),
  },
  {
    id: 'ziel_anlegen', bereich: 'planung', titel: 'Ziel anlegen',
    beschreibung: 'Legt ein Ziel im Bereich des Modus an (Jahr, Quartal, Monat, Woche) — optional mit Zielwert (Zahl), Messgröße (mrr = wiederkehrender Umsatz je Monat), Planungsjahr und Termin. Zahlenziele des laufenden Jahres verteilt die Planung selbst auf Quartal, Monat und Woche.',
    route: '/api/state/ziele', methode: 'PATCH', wirkung: 'intern',
    felder: {
      horizont: { typ: 'wahl', werte: ['jahr', 'quartal', 'monat', 'woche'], beschreibung: 'Ebene des Ziels' },
      titel: { typ: 'text', max: 200, beschreibung: 'Kurzer Titel' },
      zielwert: { typ: 'zahl', beschreibung: 'Zahlenziel (optional)' },
      messgroesse: { typ: 'wahl', werte: ['mrr'], beschreibung: 'Womit der Zielwert gemessen wird (optional)' },
      jahr: { typ: 'zahl', beschreibung: 'Planungsjahr eines Jahresziels (optional)' },
      termin: { typ: 'datum', beschreibung: 'Ziel mit Datum JJJJ-MM-TT (optional)' },
      notiz: { typ: 'text', max: 400, beschreibung: 'Woran es gemessen wird / Quelle (optional)' },
      space: { typ: 'wahl', werte: ['business', 'privat'], beschreibung: 'Setzt das System aus dem Modus — nicht angeben' },
    },
    pflicht: ['horizont', 'titel'],
    anfrage: (f, kennung) => ({
      horizont: f.horizont,
      ops: [{ op: 'upsert', eintrag: { id: kennung, titel: f.titel, fortschritt: 0, erledigt: false, space: f.space === 'privat' ? 'privat' : 'business', ...mitWert({ zielwert: f.zielwert, messgroesse: f.messgroesse, jahr: f.jahr, termin: f.termin, notiz: f.notiz }) } }],
    }),
    vorschau: f => `${t(f.horizont, 10)}: „${t(f.titel)}“${typeof f.zielwert === 'number' ? ` · Ziel ${f.zielwert}` : ''}${f.jahr ? ` · ${f.jahr}` : ''}`,
    zeigen: f => (f.horizont === 'jahr' ? WEG.jahr() : `/os/planung/${String(f.horizont)}`),
  },
  {
    id: 'meilenstein_anlegen', bereich: 'planung', titel: 'Meilenstein anlegen',
    beschreibung: 'Legt einen Meilenstein im Bereich des Modus an — fester Tag oder Zeitfenster („Q1 2027“), optional an ein Ziel gehängt und mit Messlatte.',
    route: '/api/state/meilensteine', methode: 'PATCH', wirkung: 'intern',
    felder: {
      titel: { typ: 'text', max: 200, beschreibung: 'Kurzer Titel' },
      faellig: { typ: 'datum', beschreibung: 'Fester Tag JJJJ-MM-TT (optional)' },
      zeitfenster: { typ: 'text', max: 40, beschreibung: 'Freies Zeitfenster statt Tag, z. B. „Q1 2027“ (optional)' },
      zielId: { typ: 'text', max: 80, beschreibung: 'Kennung des Ziels, auf das er einzahlt (optional)' },
      messlatte: { typ: 'text', max: 300, beschreibung: 'Woran „fertig“ gemessen wird (optional)' },
      space: { typ: 'wahl', werte: ['business', 'privat'], beschreibung: 'Setzt das System aus dem Modus — nicht angeben' },
    },
    pflicht: ['titel'],
    anfrage: (f, kennung) => ({
      ops: [{ op: 'upsert', eintrag: { id: kennung, titel: f.titel, fortschritt: 0, erledigt: false, space: f.space === 'privat' ? 'privat' : 'business', ...mitWert({ faellig: f.faellig, zeitfenster: f.zeitfenster, zielId: f.zielId, messlatte: f.messlatte }) } }],
    }),
    vorschau: f => `„${t(f.titel)}“${f.faellig ? ` · bis ${f.faellig}` : f.zeitfenster ? ` · ${t(f.zeitfenster, 40)}` : ''}`,
    zeigen: (_f, kennung) => WEG.meilenstein(kennung),
  },
  {
    id: 'rechnung_entwurf', bereich: 'finanzen', titel: 'Rechnungsentwurf anlegen',
    beschreibung: 'Legt einen Rechnungsentwurf an — aus einem Mandat (Monat JJJJ-MM), einem angenommenen Angebot oder für eine Firma. Mandat und Angebot darfst du mit Namen bzw. Nummer nennen (wird nachgeschlagen; mehrdeutig → nachfragen). Betrag und Empfänger kommen aus Mandat bzw. Angebot, nie von dir. Nur ein Entwurf: gestellt wird erst mit eigenem Ja — mit stellen=true liegt danach die Karte „Rechnung stellen“ bereit.',
    route: '/api/rechnung', methode: 'POST', wirkung: 'intern',
    felder: {
      mandatId: { typ: 'text', max: 80, beschreibung: 'Mandat: Kennung oder Name (optional)' },
      monat: { typ: 'text', max: 7, beschreibung: 'Leistungsmonat JJJJ-MM beim Mandat (optional)' },
      angebotId: { typ: 'text', max: 80, beschreibung: 'Angenommenes Angebot: Kennung oder Nummer (optional)' },
      firmaId: { typ: 'text', max: 80, beschreibung: 'Kennung der Firma (optional)' },
      // 18.12. („per Satz“): „Stell die Rechnung für Mandat X“ ohne vorhandenen Entwurf — nach dem Ja legt Manni die Karte „Rechnung stellen“ dazu.
      stellen: { typ: 'bool', beschreibung: 'true: nach dem Ja liegt die Karte „Rechnung stellen“ bereit (optional)' },
    },
    pflicht: [],
    // 18.12.: `quelle` mitgeben — ohne sie legte die Route einen LEEREN freien Entwurf an statt der Rechnung aus Mandat bzw. Angebot.
    anfrage: (f, kennung) => ({ aktion: 'neu', anfrageId: kennung, quelle: f.angebotId ? 'angebot' : f.mandatId ? 'mandat' : 'frei', ...mitWert({ mandatId: f.mandatId, monat: f.monat, angebotId: f.angebotId, firmaId: f.firmaId }) }),
    vorschau: f => [f.mandatId && `Mandat ${t(f.mandatId, 40)}`, f.monat && `Monat ${f.monat}`, f.angebotId && `Angebot ${t(f.angebotId, 40)}`, f.firmaId && `Firma ${t(f.firmaId, 40)}`].filter(Boolean).join(' · ') || 'neuer Entwurf',
    zeigen: () => WEG.rechnungen(),
  },
  {
    id: 'rechnung_mahnen', bereich: 'finanzen', titel: 'Mahnung vermerken',
    beschreibung: 'Vermerkt an einer gestellten, überfälligen Rechnung die nächste Mahnstufe (1, 2 oder 3 — der Reihe nach); danach liegt die Mahn-Mail an den Kontakt der Rechnung als zweite Karte bereit (gesendet erst mit eigenem Klick; ohne Kontakt mit Mail-Adresse bleibt der Mahntext an der Rechnung). Die Rechnung darfst du mit Kennung oder Nummer nennen; stufe weglassen = die nächste. Nur auf ausdrückliches Ja aus der eigenen Sitzung.',
    route: '/api/rechnung', methode: 'POST', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 40, beschreibung: 'Rechnung: Kennung oder Nummer' },
      stufe: { typ: 'wahl', werte: ['1', '2', '3'], beschreibung: 'Mahnstufe (ohne Angabe: die nächste)' },
    },
    // 18.12.: `stufe` ist nicht mehr Pflicht der Eingabe — das Vorbereiten setzt die nächste Stufe aus dem Bestand (lib/manni/geld-satz.ts).
    pflicht: ['id'],
    // 18.12. (Bank-Härtung): Stand der Rechnung festhalten — die Karte zeigt Betrag/Empfänger/Nummer genau dieses Stands. Die Route nimmt ihn
    // (noch) nicht; doppelt wirkt trotzdem nichts: `einmalig` je Karte (`anfrageId`) und dieselbe oder eine niedrigere Stufe bleibt unverändert.
    stand: { liste: 'rechnungen', feld: 'fassung', idFeld: 'id' },
    anfrage: (f, kennung) => ({ aktion: 'mahnung', id: f.id, stufe: Number(f.stufe), anfrageId: kennung }),
    vorschau: f => `Rechnung ${t(f.id, 40)} · Mahnstufe ${f.stufe ? t(f.stufe, 1) : '— (fehlt)'}`,
    zeigen: f => WEG.rechnung(String(f.id)),
  },
  {
    id: 'rechnung_stellen', bereich: 'finanzen', titel: 'Rechnung stellen',
    beschreibung: 'Stellt einen Rechnungsentwurf: feste Nummer, PDF, Buchung im Finanzplan — danach unveränderlich (nur Storno). Verschickt wird damit noch nichts. „Stell die Rechnung für Mandat X / Angebot Y“: statt id einfach mandatId (Kennung oder Name, optional monat) bzw. angebotId (Kennung oder Nummer) angeben — der Entwurf wird nachgeschlagen bzw. zuerst als Entwurf vorbereitet.',
    route: '/api/rechnung', methode: 'POST', wirkung: 'geld',
    felder: {
      id: { typ: 'text', max: 40, beschreibung: 'Rechnungsentwurf: Kennung (oder statt dessen mandatId/angebotId)' },
      // 18.12. („per Satz“): nur zum Nachschlagen des Entwurfs beim Vorbereiten — in die Anfrage an die Route geht allein die Kennung.
      mandatId: { typ: 'text', max: 80, beschreibung: 'Mandat: Kennung oder Name (statt id)' },
      monat: { typ: 'text', max: 7, beschreibung: 'Leistungsmonat JJJJ-MM beim Mandat (optional)' },
      angebotId: { typ: 'text', max: 80, beschreibung: 'Angenommenes Angebot: Kennung oder Nummer (statt id)' },
    },
    pflicht: ['id'],
    stand: { liste: 'rechnungen', feld: 'fassung', idFeld: 'id' },
    anfrage: (f, kennung, stand) => ({ aktion: 'stellen', id: f.id, anfrageId: kennung, ...(stand ? { stand } : {}) }),
    vorschau: f => `Entwurf ${t(f.id, 40)} wird gestellt (Nummer, PDF, Buchung)`,
    zeigen: f => WEG.rechnung(String(f.id)),
  },
  {
    id: 'angebot_stellen', bereich: 'vertrieb', titel: 'Angebot stellen',
    beschreibung: 'Stellt einen Angebotsentwurf: feste Nummer und PDF, Deal und Nachfassen werden gesetzt. Verschickt wird damit noch nichts (dafür angebot_gmail_entwurf).',
    route: '/api/crm/angebot', methode: 'POST', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des Angebotsentwurfs' },
      nachfassenAm: { typ: 'datum', beschreibung: 'Wann nachgefasst wird, JJJJ-MM-TT (optional)' },
      // 19.12. (Paket „Kette“, lib/manni/angebot-kette.ts): geht NICHT an die Route — nach dem Ja legt die Stapel-Art die Karte zum Versenden dazu (eigener Klick).
      danach: { typ: 'wahl', werte: ['senden'], beschreibung: 'Nur wenn die Person das Angebot danach ausdrücklich auch verschicken will: senden — nach dem Ja liegt die Karte „Angebot versenden“ bereit (eigener Klick)' },
    },
    pflicht: ['id'],
    stand: { liste: 'angebote', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _kennung, stand) => ({ aktion: 'stellen', id: f.id, ...(stand ? { stand } : {}), ...mitWert({ nachfassenAm: f.nachfassenAm }) }),
    vorschau: f => `Angebot ${t(f.id, 40)} wird gestellt${f.nachfassenAm ? ` · nachfassen am ${f.nachfassenAm}` : ''}${f.danach === 'senden' ? ' · danach liegt die Karte „Angebot versenden“ bereit (eigener Klick)' : ''}`,
  },
  {
    id: 'angebot_gmail_entwurf', bereich: 'vertrieb', titel: 'Angebot als Mail-Entwurf',
    beschreibung: 'Legt die Mail mit dem PDF eines GESTELLTEN Angebots als Entwurf im eigenen Gmail an — abgeschickt wird dort.',
    route: '/api/crm/angebot', methode: 'POST', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des gestellten Angebots' },
      an: { typ: 'text', max: 200, beschreibung: 'Empfänger-Adresse (optional, sonst die der Ansprechperson)' },
      betreff: { typ: 'text', max: 200, beschreibung: 'Betreff (optional)' },
      text: { typ: 'text', max: 4000, beschreibung: 'Mailtext (optional, sonst die Vorlage)' },
    },
    pflicht: ['id'],
    anfrage: f => ({ aktion: 'gmail-entwurf', id: f.id, ...mitWert({ an: f.an, betreff: f.betreff, text: f.text }) }),
    vorschau: f => `Mail-Entwurf zu Angebot ${t(f.id, 40)}${f.an ? ` an ${t(f.an, 80)}` : ''}`,
  },
  {
    id: 'angebot_annehmen', bereich: 'vertrieb', titel: 'Angebot als angenommen vermerken',
    beschreibung: 'Vermerkt ein gestelltes Angebot als angenommen — der Deal wird gewonnen, Mandat und Liquiplan-Posten entstehen automatisch.',
    route: '/api/crm/angebot', methode: 'POST', wirkung: 'geld',
    felder: { id: { typ: 'text', max: 80, beschreibung: 'Kennung des gestellten Angebots' } },
    pflicht: ['id'],
    stand: { liste: 'angebote', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _kennung, stand) => ({ aktion: 'annehmen', id: f.id, ...(stand ? { stand } : {}) }),
    vorschau: f => `Angebot ${t(f.id, 40)} angenommen → Mandat und Liquiplan`,
  },
  // V2 (13.12. Nacht): Zahlungseingang und Absage — dieselben Wege wie die Knöpfe an Rechnung bzw. Angebot.
  {
    id: 'rechnung_bezahlt', bereich: 'finanzen', titel: 'Rechnung als bezahlt vermerken',
    beschreibung: 'Vermerkt den Zahlungseingang einer gestellten Rechnung (Status bezahlt + Buchung im Finanzplan). Nur, wenn das Geld wirklich da ist — z. B. von der Person genannt oder auf dem Konto gesehen.',
    route: '/api/rechnung', methode: 'POST', wirkung: 'geld',
    felder: {
      id: { typ: 'text', max: 40, beschreibung: 'Kennung der Rechnung' },
      am: { typ: 'datum', beschreibung: 'Tag des Zahlungseingangs JJJJ-MM-TT (ohne: heute)' },
    },
    pflicht: ['id'],
    stand: { liste: 'rechnungen', feld: 'fassung', idFeld: 'id' },
    anfrage: (f, _kennung, stand) => ({ aktion: 'bezahlt', id: f.id, ...(f.am ? { am: f.am } : {}), ...(stand ? { stand } : {}) }),
    vorschau: f => `Rechnung ${t(f.id, 40)} bezahlt${f.am ? ` am ${t(f.am, 10)}` : ''} → Status und Buchung`,
    zeigen: f => WEG.rechnung(String(f.id)),
  },
  {
    // 14.12. (MANNI_PLAN.md › 14 V2): Kampagne pausieren/fortsetzen/beenden — derselbe Schreibweg wie die Oberfläche (Kampagnen.tsx `api.teil`).
    // „aussen“: „aktiv“ lässt schon freigegebene Sendungen wieder laufen (lib/crm/kampagnen-motor.ts `sendeSperre`) — darum nur aus der Sitzung.
    id: 'kampagne_status', bereich: 'vertrieb', titel: 'Kampagne pausieren, fortsetzen oder beenden',
    beschreibung: 'Setzt den Status einer bestehenden Kampagne: „entwurf“ = pausiert (nichts geht raus, Freigaben bleiben), „aktiv“ = läuft weiter (schon freigegebene Sendungen gehen raus), „abgeschlossen“, „abgebrochen“. Kennung aus der Kampagnen-Übersicht.',
    route: '/api/crm/bestand', methode: 'PATCH', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung der Kampagne' },
      status: { typ: 'wahl', werte: ['entwurf', 'aktiv', 'abgeschlossen', 'abgebrochen'], beschreibung: 'Neuer Status (entwurf = pausiert)' },
    },
    pflicht: ['id', 'status'],
    stand: { liste: 'stand.kampagnen', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _kennung, stand) => ({ ops: [{ liste: 'kampagnen', op: 'teil', id: f.id, felder: { status: f.status }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `→ ${f.status === 'entwurf' ? 'pausiert' : t(f.status, 20)}`,
    zeigen: f => WEG.kampagne(String(f.id)),
  },
  {
    // 18.12.: einen Prozess von Hand starten — derselbe Weg wie „Starten“ in der Werkstatt (POST /api/prozesse/laeufe `starten`, nur aus der Sitzung;
    // Rechte, Modell-Schranke, `anfrageId` = Karten-Kennung → ein wiederholtes Ja startet nur einmal). Was ein Lauf nach außen tut, hält der Prozess selbst an.
    id: 'prozess_starten', bereich: 'prozesse', titel: 'Prozess starten',
    beschreibung: 'Startet einen Prozess von Hand (Auslöser „von Hand“), wie der Knopf in der Werkstatt. Kennung pz-… aus prozesse_lage. Schritte, die nach außen gehen, warten im Prozess weiter auf ihre eigene Freigabe.',
    route: '/api/prozesse/laeufe', methode: 'POST', wirkung: 'intern',
    felder: {
      prozess: { typ: 'text', max: 80, beschreibung: 'Kennung des Prozesses (pz-…)' },
      grund: { typ: 'text', max: 300, beschreibung: 'Warum jetzt — steht am Lauf (optional)' },
    },
    pflicht: ['prozess'],
    anfrage: (f, kennung) => ({ aktion: 'starten', prozess: f.prozess, anfrageId: kennung, ...mitWert({ grund: f.grund }) }),
    vorschau: f => `Prozess ${t(f.prozess, 80)} startet${f.grund ? ` · ${t(f.grund, 80)}` : ''}`,
    zeigen: f => WEG.prozesse({ p: String(f.prozess) }),
  },
  {
    id: 'angebot_ablehnen', bereich: 'vertrieb', titel: 'Angebot als abgelehnt vermerken',
    beschreibung: 'Vermerkt ein gestelltes Angebot als abgelehnt (Deal verloren bzw. Wiedervorlage). Intern — es geht nichts an den Kunden.',
    route: '/api/crm/angebot', methode: 'POST', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des gestellten Angebots' },
      grund: { typ: 'text', max: 300, beschreibung: 'Grund der Absage, so wie die Person ihn nennt' },
      wiedervorlage: { typ: 'datum', beschreibung: 'Optional: wann wieder anfragen JJJJ-MM-TT' },
    },
    pflicht: ['id'],
    stand: { liste: 'angebote', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _kennung, stand) => ({ aktion: 'ablehnen', id: f.id, ...(f.grund ? { grund: f.grund } : {}), ...(f.wiedervorlage ? { wiedervorlage: f.wiedervorlage } : {}), ...(stand ? { stand } : {}) }),
    vorschau: f => `Angebot ${t(f.id, 40)} abgelehnt${f.grund ? ` · ${t(f.grund, 80)}` : ''}${f.wiedervorlage ? ` · wieder ab ${t(f.wiedervorlage, 10)}` : ''}`,
  },
  // ── 18.12. (A4, Vision Control): Lieferung im Fulfillment — dieselben Wege wie die Knöpfe im Fall (POST/PATCH /api/fulfillment/fall). Die Route schreibt
  // nur per Sitzung (Dienstweg 403): ein Ja über Telegram/WhatsApp läuft deshalb nie durch — die Karte bleibt offen. Onboarding-Schritte (fk-ob-*) und
  // Schritte mit Bestätigung lehnt die Route ab (die werden abgeleitet bzw. über „Bestätigung vermerken“ gesetzt).
  {
    id: 'fall_starten', bereich: 'prozesse', titel: 'Lieferung starten (Fall)',
    beschreibung: 'Startet den Fall eines Mandats im Fulfillment mit einer Vorlage (fp-… bzw. Werkstatt-Prozess pz-…) — wie „Fall starten“. Kennungen aus lieferung_lage. Der Start ist wiederholbar (es entsteht nie ein zweiter Fall).',
    route: '/api/fulfillment/fall', methode: 'POST', wirkung: 'intern',
    felder: {
      mandat: { typ: 'text', max: 100, beschreibung: 'Kennung des Mandats' },
      vorlage: { typ: 'text', max: 100, beschreibung: 'Kennung der Vorlage (fp-…) oder des Prozesses (pz-…)' },
      start: { typ: 'datum', beschreibung: 'Optional: Starttag JJJJ-MM-TT (Vorgabe heute)' },
    },
    pflicht: ['mandat', 'vorlage'],
    anfrage: (f, kennung) => ({ aktion: 'starten', mandatId: f.mandat, vorlageId: f.vorlage, anfrageId: kennung, ...mitWert({ start: f.start }) }),
    vorschau: f => `Lieferung für Mandat ${t(f.mandat, 60)} startet mit ${t(f.vorlage, 60)}${f.start ? ` ab ${t(f.start, 10)}` : ''}`,
    zeigen: f => WEG.fall(String(f.mandat)),
  },
  {
    id: 'fall_schritt', bereich: 'prozesse', titel: 'Lieferschritt abhaken',
    beschreibung: 'Hakt einen Schritt im Fall eines Mandats ab (samt seiner offenen Bausteine) — wie „abhaken“ in der Lieferung. Kennungen des Schritts aus lieferung_lage (mandat); mehrere mit Komma. Keine Onboarding-Schritte und keine Bestätigungen.',
    route: '/api/fulfillment/fall', methode: 'PATCH', wirkung: 'intern',
    felder: {
      mandat: { typ: 'text', max: 100, beschreibung: 'Kennung des Mandats' },
      knoten: { typ: 'text', max: 800, beschreibung: 'Kennung(en) der Schritte, mit Komma getrennt' },
    },
    pflicht: ['mandat', 'knoten'],
    anfrage: f => ({ mandatId: f.mandat, ops: knotenListe(f.knoten).map(id => ({ op: 'knoten-status', id, status: 'erledigt' })) }),
    vorschau: f => `Im Fall ${t(f.mandat, 60)} erledigt: ${knotenListe(f.knoten).length} Schritt(e) (${t(f.knoten, 120)})`,
    zeigen: f => WEG.fall(String(f.mandat)),
  },
  {
    id: 'fall_notiz', bereich: 'prozesse', titel: 'Mitschrift zum Mandat',
    beschreibung: 'Hält eine Mitschrift im Fall eines Mandats fest (Anlass · Ergebnis · nächster Schritt, optional Frist) — wie „Mitschrift“ im Reiter Menschen & Termine. Nur die Worte der Person, kein Text aus Mails oder Akten.',
    route: '/api/fulfillment/fall', methode: 'PATCH', wirkung: 'intern',
    felder: {
      mandat: { typ: 'text', max: 100, beschreibung: 'Kennung des Mandats' },
      anlass: { typ: 'text', max: 300, beschreibung: 'Anlass (z. B. Abstimmung, Telefonat)' },
      ergebnis: { typ: 'text', max: 1000, beschreibung: 'Was herauskam' },
      naechster: { typ: 'text', max: 300, beschreibung: 'Nächster Schritt' },
      frist: { typ: 'datum', beschreibung: 'Optional: bis wann JJJJ-MM-TT' },
    },
    pflicht: ['mandat', 'anlass', 'ergebnis', 'naechster'],
    anfrage: f => ({ mandatId: f.mandat, ops: [{ op: 'mitschrift', eintrag: { anlass: f.anlass, ergebnis: f.ergebnis, naechster: f.naechster, ...mitWert({ frist: f.frist }) } }] }),
    vorschau: f => `Mitschrift im Fall ${t(f.mandat, 60)}: ${t(f.anlass, 60)} → ${t(f.naechster, 80)}`,
    zeigen: f => WEG.fall(String(f.mandat), 'menschen'),
  },
  {
    // 19.12. (Funktions-Check „Was kann Manni“): einen Beschluss als ENTWURF ins Beschluss-Buch legen — derselbe Weg wie „+ Beschluss“ der Oberfläche
    // (PATCH /api/gesellschaften, Liste `beschluesse`, mit dem Stand der Gesellschaft → geändert bis zum Ja = 409). Der Status ist IMMER „entwurf“
    // (steht fest in der Anfrage, nie aus der Eingabe), die Nummer vergibt NUR der Server — erst, wenn der Beschluss in der Oberfläche gefasst wird.
    // Zugang wie die Firmen-Akte: die Route nimmt nur volle Mitglieder im Haushalt der Inhaber (Konto „nur Business“, Team-Konto, fremder Haushalt → 403)
    // und nur per Sitzung dieser Aktion (kein Dienstweg-Eintrag in lib/manni/innen.ts). Keine rechtliche Bewertung — nur der Entwurf zum Prüfen.
    id: 'beschluss_entwurf', bereich: 'unternehmen', titel: 'Beschluss-Entwurf anlegen',
    beschreibung: 'Legt im Beschluss-Buch einer Business-Gesellschaft einen Beschluss als ENTWURF an (noch nicht gefasst, ohne Nummer — fassen, abstimmen und anmelden macht die Person in der Oberfläche). Kennung der Gesellschaft aus unternehmen_lage bzw. gesellschaften_lesen. Titel und Inhalt nur in den Worten der Person; du bewertest nichts rechtlich und versprichst keine Wirksamkeit — keine Rechtsberatung.',
    route: '/api/gesellschaften', methode: 'PATCH', wirkung: 'intern',
    felder: {
      gesellschaft: { typ: 'text', max: 80, beschreibung: 'Kennung der Gesellschaft' },
      titel: { typ: 'text', max: 160, beschreibung: 'Worum es geht — kurzer Titel' },
      art: { typ: 'wahl', werte: BESCHLUSS_ARTEN_IDS, beschreibung: 'Art des Beschlusses' },
      datum: { typ: 'datum', beschreibung: 'Tag des (geplanten) Beschlusses JJJJ-MM-TT — nennt die Person keinen: heute' },
      inhalt: { typ: 'text', max: 6000, beschreibung: 'Wortlaut des Entwurfs, so wie die Person ihn will (optional)' },
      gremium: { typ: 'wahl', werte: BESCHLUSS_GREMIEN_IDS, beschreibung: 'Wer beschließt (optional — sonst aus der Art abgeleitet)' },
    },
    pflicht: ['gesellschaft', 'titel', 'art', 'datum'],
    stand: { liste: 'gesellschaften', feld: 'stand', idFeld: 'gesellschaft' },
    pruefen: f => (bereichVonGesellschaft(String(f.gesellschaft)) === 'privat' ? BESCHLUSS_NUR_BUSINESS : null),
    anfrage: (f, _kennung, stand) => ({ id: f.gesellschaft, ...(stand ? { stand } : {}), liste: 'beschluesse', eintrag: { status: 'entwurf', datum: f.datum, art: f.art, titel: f.titel, ...mitWert({ inhalt: f.inhalt, gremium: f.gremium }) } }),
    vorschau: f => `Beschluss-Entwurf „${t(f.titel, 100)}“ (${t(f.art, 40)}) zum ${t(f.datum, 10)} · noch nicht gefasst, die Nummer vergibt das Beschluss-Buch · ${RECHT_HINWEIS}`,
    zeigen: f => WEG.beschluss(String(f.gesellschaft)),
  },
];

/** Kennungen aus „a, b“ — leere fallen weg, doppelte auch (Reihenfolge bleibt). */
export function knotenListe(v: unknown): string[] {
  return [...new Set(String(v ?? '').split(',').map(x => x.trim()).filter(Boolean))];
}

export const AKTIONEN: readonly AktionDef[] = [...AKTIONEN_BESTAND, ...AKTIONEN_VERTRIEB, ...AKTIONEN_MARKETING, ...AKTIONEN_FINANZEN, ...AKTIONEN_PLANUNG, ...AKTIONEN_UNTERNEHMEN, ...AKTIONEN_PRIVAT, ...AKTIONEN_LIEFERUNG, ...AKTIONEN_PROZESSE, ...AKTIONEN_KANAELE, ...AKTIONEN_DATEIEN, ...AKTIONEN_BUCHUNG, ...AKTIONEN_MANDATE];
export const AKTION = new Map(AKTIONEN.map(a => [a.id, a]));
/**
 * Aktionen, die nie über den Dienstweg (und damit nie über einen Kanal) laufen — nur mit einem Ja aus der eigenen Sitzung: alles, was nach außen geht,
 * Geld betrifft oder löscht, und (19.12., Runde 2) jede Aktion mit `freigabe` („klick“ bzw. „sitzung“).
 */
export const nurMitSitzung = (a: Pick<AktionDef, 'wirkung' | 'freigabe'>) => a.wirkung !== 'intern' || !!a.freigabe;
/** Aktionen, die nur der KLICK aus der eigenen Sitzung freigibt (nie ein Ja per Wort oder Taste): außen · Geld · Löschen · `freigabe: 'klick'`. */
export const nurPerKlick = (a: Pick<AktionDef, 'wirkung' | 'freigabe'>) => a.wirkung !== 'intern' || a.freigabe === 'klick';

export type AktionPruefung =
  | { ok: true; def: AktionDef; felder: Record<string, unknown> }
  | { ok: false; fehler: string };

/** Felder gegen den Katalog prüfen und säubern — unbekannte fallen weg, nichts wird still gekürzt (zu lang → Fehler). */
export function aktionPruefen(id: unknown, roh: unknown): AktionPruefung {
  const def = typeof id === 'string' ? AKTION.get(id) : undefined;
  if (!def) return { ok: false, fehler: `Unbekannte Aktion. Bekannt: ${AKTIONEN.map(a => a.id).join(', ')}.` };
  const ein = roh && typeof roh === 'object' && !Array.isArray(roh) ? roh as Record<string, unknown> : {};
  const felder: Record<string, unknown> = {};
  for (const [name, f] of Object.entries(def.felder)) {
    const v = ein[name];
    if (v === undefined || v === null || v === '') continue;
    switch (f.typ) {
      case 'text': {
        if (typeof v !== 'string') return { ok: false, fehler: `${name}: Text erwartet.` };
        const s = v.trim();
        if (f.max && s.length > f.max) return { ok: false, fehler: `${name}: höchstens ${f.max} Zeichen.` };
        if (s) felder[name] = s;
        break;
      }
      case 'zahl': {
        const n = typeof v === 'number' ? v : Number(String(v).replace(/\./g, '').replace(',', '.'));
        if (!Number.isFinite(n)) return { ok: false, fehler: `${name}: Zahl erwartet.` };
        felder[name] = n;
        break;
      }
      case 'datum':
        if (typeof v !== 'string' || !ISO.test(v)) return { ok: false, fehler: `${name}: Datum JJJJ-MM-TT erwartet.` };
        felder[name] = v;
        break;
      case 'bool':
        if (typeof v !== 'boolean') return { ok: false, fehler: `${name}: true oder false.` };
        felder[name] = v;
        break;
      case 'wahl': {
        const s = String(v);
        if (!f.werte?.includes(s)) return { ok: false, fehler: `${name}: eins von ${f.werte?.join(', ')}.` };
        felder[name] = s;
        break;
      }
    }
  }
  const fehlt = def.pflicht.filter(p => felder[p] === undefined);
  if (fehlt.length) return { ok: false, fehler: `Es fehlt: ${fehlt.join(', ')}.` };
  const fachlich = def.pruefen?.(felder);
  if (fachlich) return { ok: false, fehler: fachlich };
  return { ok: true, def, felder };
}

/** EINE volle Katalog-Zeile: Kennung, Wirkung, Beschreibung, Felder (Pflicht mit *), dazu das Lese-Werkzeug für die Kennungen. */
export function katalogZeile(a: AktionDef): string {
  const felder = Object.entries(a.felder).map(([n, f]) => `${n}${a.pflicht.includes(n) ? '*' : ''}${f.werte ? `(${f.werte.join('|')})` : ''}`).join(', ');
  const lese = liestAusVon(a);
  return `- ${a.id} [${a.wirkung}${a.freigabe === 'klick' ? ', nur Klick' : ''}]: ${a.beschreibung} Felder: ${felder}${lese ? ` · Kennungen: ${lese}` : ''}`;
}

/** Der ganze Katalog in vollen Zeilen (Wächter, Doku) — ans Modell geht je Zug nur `katalogFuer`. */
export function katalogText(): string {
  return AKTIONEN.map(katalogZeile).join('\n');
}

/** Die Sicht eines Zugs auf den Katalog. `alle` = ohne Modus-Schnitt (Register/Vertrag — dort wird nichts angeboten, nur geprüft). */
export type KatalogSicht = 'privat' | 'business' | 'alle' | null | undefined;

/**
 * 19.12. (Runde 2 „Schärfen“): welche Aktionen es in dieser Sicht überhaupt gibt — dieselbe Regel, mit der `aktion_vorbereiten` ablehnt
 * (lib/manni/aktion-werkzeug.ts): Privat sieht nur Planung + Privat, jede andere Sicht nie Privat.
 */
export function aktionenFuerSicht(sicht: KatalogSicht): readonly AktionDef[] {
  if (sicht === 'alle') return AKTIONEN;
  return sicht === 'privat' ? AKTIONEN.filter(a => a.bereich === 'planung' || a.bereich === 'privat') : AKTIONEN.filter(a => a.bereich !== 'privat');
}

/**
 * Bereiche der Werkzeug-Wahl (lib/manni/werkzeug-wahl.ts `MANNI_BEREICHE`) → Aktions-Bereiche, deren Aktionen dann mit VOLLER Zeile im Katalog stehen.
 * `immer`: alle Aktionen des Bereichs. `ohneLeser`: nur Aktionen OHNE Lese-Werkzeug (`liestAus`) — die mit Lese-Werkzeug erscheinen voll, sobald der
 * Bereich trifft, in dem ihr Lese-Werkzeug wohnt (so zeigt „Familie“ nicht den ganzen Privat-Katalog und „Event“ nicht den Newsletter).
 */
export const KATALOG_BEREICHE: Readonly<Record<string, { immer?: readonly AktionDef['bereich'][]; ohneLeser?: readonly AktionDef['bereich'][] }>> = {
  vertrieb: { immer: ['vertrieb'] }, 'crm-pflege': { ohneLeser: ['vertrieb'] }, produkte: { ohneLeser: ['vertrieb'] },
  marketing: { immer: ['marketing'] }, event: { ohneLeser: ['marketing'] },
  finanzen: { immer: ['finanzen'] },
  planung: { immer: ['planung'] }, heute: { ohneLeser: ['planung'] },
  business: { immer: ['unternehmen'] },
  prozesse: { immer: ['prozesse'] }, fulfillment: { ohneLeser: ['prozesse'] },
  kalender: { immer: ['kalender'] }, 'kalender-planen': { immer: ['kalender', 'planung'] }, aufgaben: { immer: ['aufgaben'] }, inbox: { immer: ['postfach'] }, 'mail-neu': { ohneLeser: ['postfach'] },
  haushalt: { ohneLeser: ['privat'] }, gesundheit: { ohneLeser: ['privat'] }, ernaehrung: { ohneLeser: ['privat'] }, familie: { ohneLeser: ['privat'] },
};

/** Bereiche der Werkzeug-Wahl, die nie volle Katalog-Zeilen und nie Lese-Werkzeuge für Aktionen nachziehen (der Überblick handelt nicht). */
export const OHNE_KATALOG: ReadonlySet<string> = new Set(['lagebild', 'lagebild-privat']);

export interface KatalogWahl {
  /** Sicht des Gesprächs (Modus bzw. Space der Seite). */
  sicht?: KatalogSicht;
  /** Die in diesem Zug getroffenen Bereiche der Werkzeug-Wahl (`manniWerkzeugWahl(...).bereiche`). */
  bereiche?: readonly string[];
  /** Je getroffenem Bereich seine Werkzeuge — daraus ergibt sich, wo ein Lese-Werkzeug wohnt (übergibt lib/manni/aktion-werkzeug.ts). */
  werkzeugeJeBereich?: Readonly<Record<string, readonly string[]>>;
}

/** Steht diese Aktion in diesem Zug mit voller Zeile im Katalog? (rein) */
export function aktionVoll(a: AktionDef, w: KatalogWahl): boolean {
  const lese = liestAusVon(a);
  for (const b of w.bereiche ?? []) {
    const k = KATALOG_BEREICHE[b];
    if (k?.immer?.includes(a.bereich)) return true;
    if (!lese && k?.ohneLeser?.includes(a.bereich)) return true;
    // Das Lese-Werkzeug der Aktion wohnt in diesem Bereich — außer im Lagebild (dort stehen viele Lese-Werkzeuge; es zieht nie volle Zeilen).
    if (lese && !OHNE_KATALOG.has(b) && w.werkzeugeJeBereich?.[b]?.includes(lese)) return true;
  }
  return false;
}

/**
 * Der Katalog fürs Modell in DIESEM Zug (19.12., Runde 2 „Schärfen“ — vorher gingen immer alle Zeilen hinaus, rund 44.600 Zeichen, auch die des anderen
 * Modus): nach Sicht geschnitten; volle Zeile nur für die Aktionen der getroffenen Bereiche, alle übrigen der Sicht als „Kennung: Titel“. Braucht Manni
 * eine kurz genannte Aktion, fragt er ihre Felder mit `nur_felder` ab (keine Karte); auch ein Fehlersatz der Feld-Prüfung trägt die volle Zeile.
 */
export function katalogFuer(w: KatalogWahl = {}): { text: string; ids: string[]; voll: string[] } {
  const sichtbar = aktionenFuerSicht(w.sicht);
  const voll = sichtbar.filter(a => aktionVoll(a, w));
  const vollSet = new Set(voll.map(a => a.id));
  const kurz = sichtbar.filter(a => !vollSet.has(a.id));
  const teile: string[] = [];
  if (voll.length) teile.push(`Passend zu diesem Zug (Felder mit * sind Pflicht; „Kennungen: …“ = das Lese-Werkzeug, das die Kennung liefert — erst dort nachsehen, nie raten):\n${voll.map(katalogZeile).join('\n')}`);
  if (kurz.length) teile.push(`${voll.length ? 'Außerdem möglich' : 'Möglich'} (Kennung: Titel — für die Felder rufe das Werkzeug zuerst mit nur_felder=true auf; dabei entsteht keine Karte):\n${kurz.map(a => `- ${a.id}: ${a.titel}${a.wirkung !== 'intern' ? ` [${a.wirkung}]` : ''}`).join('\n')}`);
  return { text: teile.join('\n\n'), ids: sichtbar.map(a => a.id), voll: voll.map(a => a.id) };
}
