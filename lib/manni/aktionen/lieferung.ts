// ─── Aktions-Katalog · Runde 2 · Lieferung (19.12., MANNI_ABDECKUNG.md › Runde 2 › L) ─────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). Regeln wie in den anderen Teil-Listen: Route der Oberfläche, Felder, Wirkung, Vorschau — rein,
// client-sicher, keine Namen/Beträge. Hilfen lokal (kein Import aus aktionen.ts — Kreis).
//
// Abdeckung L: Leistungstreppe/Fortschritt je Mandat (Lieferobjekt, Stufe, nächster Schritt, Positionierung) und Fortschritts-Report ·
// Dossier der Analyse (anlegen, Eingaben, Interessenabwägung, Freigaben F1/F2, Lauf übernehmen/verwerfen, prüfen, Aussage) ·
// Analyse-Lauf und Tiefenbericht (kosten Geld — der bestätigte Betrag steht an der Karte) · Wirkungsbericht, Kopie für die Mail, Fallstudie ·
// Bibliothek/Rituale/Zuordnung/Einstellungen des Fulfillments (PATCH /api/fulfillment) · „Neuer Kunde: Projekt starten“ aus Brevo.
// Jede Zeile trifft GENAU den Körper, den die Oberfläche schickt (Kopf-Kommentar der jeweiligen route.ts). Die Kennungen liest Manni mit
// `lieferung_lage` (Teile treppe · analyse · bibliothek · neukunden, lib/manni/lieferung-lesen.ts) bzw. `fulfillment_lage`/`mandate_lage`.
//
// Sicht: alles `bereich: 'prozesse'` → im Modus Privat entsteht keine Karte. Die Fulfillment-Routen bekommen zusätzlich `space=business`
// (`abfrage`): ein Mandat einer Privat-Arbeits-Einheit lehnt die Route dann ab (403/404), auch für ein Konto mit Privat-Recht.
// Stand: Dossier und Fortschritt halten den Stand JE MANDAT fest (`standDokument` mit `{mandat}` in Pfad bzw. Abfrage —
// lib/manni/aktion-werkzeug.ts `dokumentStandLesen`); geändert bis zum Ja → 409, nichts geschrieben.
// Wirkung:
//   · `geld` = kostet (Analyse-Lauf, Tiefenbericht: bestätigter Betrag) oder legt Mandat und Liquiplan-Posten an (Projekt starten).
//   · `aussen` = bezeugt einen Versand (Report als gesendet vermerken). `loeschen` = nicht rückholbar (Aussage entfernen, Karte verwerfen).
//   · `intern` mit `freigabe: 'klick'` = bleibt im Haus, hat aber Gewicht: F1, F2, Befund überstimmen, Prüfvermerk am Baustein, Lauf verwerfen —
//     wie außen/Geld/Löschen nur per Klick aus der eigenen Sitzung, nie ein Ja per Wort.
//   · Alle Routen dieses Pakets schreiben ohnehin nur per Sitzung (Dienstweg 403) — keine Zeile in lib/manni/innen.ts.
// Nicht hier (mit Grund): Stufen/Stationen/Roadmap der Treppe (kommen seit 19.10. aus dem Produkt-Katalog; Preise/Regeln als verschachtelte
// Objekte) · Abläufe zeichnen (Knoten, Übergänge — der Editor) · Baustein/Ritual löschen (zieht Knoten aus Vorlagen mit) · Dossier
// „firma-uebernehmen“/„nach-fall“ (die Route liefert nur den Schritt, den der Browser danach selbst schickt — zwei Schritte) · Report-Mail senden
// (läuft über den Senden-Weg der Inbox) · Kunden-Link und Puls (Paket Marketing bzw. Token nur einmal in der Antwort).
import type { AktionDef } from './typen';
import { WEG } from '@/lib/wege';
import { RECHT_HINWEIS } from '@/lib/recht/typen';

const t = (v: unknown, n = 80) => String(v ?? '').slice(0, n);
const mitWert = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
/** Kennungen bzw. Werte aus „a, b“ — leere und doppelte fallen weg. */
const liste = (v: unknown, trenner: string | RegExp = ','): string[] => [...new Set(String(v ?? '').split(trenner).map(x => x.trim()).filter(Boolean))];
const MANDAT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const KENNUNG = /^[A-Za-z0-9][A-Za-z0-9_.:~-]{0,99}$/;
const NEUKUNDE = /^bg-[a-f0-9]{16}$/;
const euroCent = (v: unknown) => (typeof v === 'number' ? new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(v / 100) : '— (fehlt)');
const mandatOk = (f: Readonly<Record<string, unknown>>): string | null => (MANDAT.test(String(f.mandat ?? '')) ? null : 'mandat: keine gültige Kennung eines Mandats (aus mandate_lage bzw. lieferung_lage).');
const kennungOk = (f: Readonly<Record<string, unknown>>, ...namen: string[]): string | null => {
  for (const n of namen) if (f[n] !== undefined && !KENNUNG.test(String(f[n]))) return `${n}: keine gültige Kennung.`;
  return null;
};
const erste = (...p: (string | null)[]): string | null => p.find(x => !!x) ?? null;

/** Dieselben Kennungen wie die Quellen (lib/fulfillment/lesen.ts, lib/crm/treppe-daten.ts) — die Wächterdatei prüft den Gleichlauf. */
export const ANALYSE_AGENT_IDS = ['a0', 'ap', 'tb', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'a11', 'a12', 'a13'] as const;
/** Ein Lauf über „starten“ — der Tiefenbericht (`tb`) hat seinen eigenen Weg (`tiefenbericht_starten`). */
export const ANALYSE_LAUF_AGENTEN = ANALYSE_AGENT_IDS.filter(a => a !== 'tb');
export const DOSSIER_ABSCHNITTE = ['fazit', 'unternehmen', 'gesellschafter', 'markt', 'aussen', 'vertrieb', 'reputation', 'finanzen', 'chancen_risiken', 'good_bad', 'hypothesen', 'fragen', 'recht'] as const;
/** Abschnitte, in die eine Aussage von Hand darf („recht“ nie — lib/fulfillment/analyse/dossier-anwenden.ts). */
export const AUSSAGE_ABSCHNITTE = DOSSIER_ABSCHNITTE.filter(a => a !== 'recht');
export const UEBERNAHME_TEILE = [...DOSSIER_ABSCHNITTE, 'diagnose', 'befunde'] as const;
export const AUSSAGE_ARTEN = ['fakt', 'schaetzung', 'hypothese'] as const;
export const BAUSTEIN_ARTEN_IDS = ['aufgabe', 'dokument', 'skript', 'checkliste', 'mail', 'kennzahl', 'ritual', 'formular', 'workbook', 'analyse', 'freigabe'] as const;
export const RITUAL_RHYTHMEN_IDS = ['einmal', 'taeglich', 'werktags', 'woche', 'zwei-wochen', 'monat', 'quartal'] as const;
export const RITUAL_TEILNEHMENDE = ['intern', 'entscheider', 'tagesverantwortlich', 'team'] as const;
export const POSITIONIERUNG_FELDER_IDS = ['claim', 'zielgruppe', 'problem', 'versprechen', 'story'] as const;

const SPACE = 'space=business';
const mandatFeld = { typ: 'text', max: 100, beschreibung: 'Kennung des Mandats' } as const;
/** Felder eines Bausteins, die Manni setzen darf — nur einfache Texte und Schalter (Fragen, Gliederung, Platzhalter pflegt die Oberfläche). */
const bausteinFelder = {
  titel: { typ: 'text', max: 200, beschreibung: 'Titel' },
  zweck: { typ: 'text', max: 1000, beschreibung: 'Wozu der Baustein dient (optional)' },
  ergebnis: { typ: 'text', max: 1000, beschreibung: 'Was am Ende vorliegt (optional)' },
  text: { typ: 'text', max: 60000, beschreibung: 'Der Inhalt in den Worten der Person (optional)' },
  tags: { typ: 'text', max: 600, beschreibung: 'Schlagworte, mit Komma getrennt (optional)' },
  kundeSichtbar: { typ: 'bool', beschreibung: 'true: der Kunde darf den Baustein sehen (optional; Marken „nur intern“/Prüfvermerke gehen vor)' },
} as const;
const bausteinEintrag = (f: Readonly<Record<string, unknown>>) => ({
  ...mitWert({ art: f.art, titel: f.titel, zweck: f.zweck, ergebnis: f.ergebnis, text: f.text }),
  ...(f.tags !== undefined ? { tags: liste(f.tags) } : {}), ...(typeof f.kundeSichtbar === 'boolean' ? { kundeSichtbar: f.kundeSichtbar } : {}),
});
const nachsorgeTage = (v: unknown): number[] => liste(v).map(Number);

const PERSONEN_KARTE = /^[A-Za-z0-9][A-Za-z0-9_.:~-]{0,99}$/;
const personOk = (f: Readonly<Record<string, unknown>>): string | null => mandatOk(f) ?? (PERSONEN_KARTE.test(String(f.karte ?? '')) ? null : 'karte: Kennung der Personenkarte (lieferung_lage teil=analyse mit mandat).');
const PERSON_STAND = { liste: 'karten', feld: 'stand', idFeld: 'karte', abfrage: `m={mandat}&${SPACE}` } as const;
const PERSON_FELDER = {
  mandat: { typ: 'text', max: 100, beschreibung: 'Kennung des Mandats' },
  karte: { typ: 'text', max: 100, beschreibung: 'Kennung der Personenkarte (lieferung_lage teil=analyse mit mandat)' },
} as const;
export const ART14_WEGE = ['kickoff', 'mail', 'erster-kontakt'] as const;
const PERSON_AKTIONEN: readonly AktionDef[] = [
  {
    id: 'mandat_person_pruefen', bereich: 'prozesse', titel: 'Personenkarte als geprüft vermerken',
    beschreibung: 'Vermerkt eine berufliche Personenkarte im Dossier eines Mandats als „geprüft“ (setzt die Löschfrist ab Mandatsende) — wie „Karte geprüft“. Hat die Karte noch Mängel (unsichere Zuordnung, Angabe ohne Quelle, Art.-14-Plan fehlt), lehnt die Route ab. Den Inhalt prüft die Person — Manni nicht.',
    route: '/api/fulfillment/personen', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'lieferung_lage', abfrage: SPACE,
    felder: PERSON_FELDER, pflicht: ['mandat', 'karte'],
    stand: PERSON_STAND,
    pruefen: personOk,
    anfrage: (f, _k, stand) => ({ aktion: 'pruefen', mandatId: f.mandat, id: f.karte, stand }),
    vorschau: f => `Personenkarte ${t(f.karte, 40)} gilt als geprüft (Prüfung durch die Person, nicht durch Manni)`,
    zeigen: f => WEG.mandat(String(f.mandat)),
  },
  {
    id: 'mandat_person_art14', bereich: 'prozesse', titel: 'Art.-14-Hinweis als gegeben vermerken',
    beschreibung: 'Vermerkt, dass die Person der Karte den Hinweis nach Art. 14 DSGVO bekommen hat (am Tag · wie: kickoff · mail · erster-kontakt) — wie das Formular an der Personenkarte. Verschickt nichts; den Hinweis gibt die Person selbst.',
    route: '/api/fulfillment/personen', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'lieferung_lage', abfrage: SPACE,
    felder: { ...PERSON_FELDER, gegebenAm: { typ: 'datum', beschreibung: 'Tag, an dem der Hinweis gegeben wurde JJJJ-MM-TT' }, wie: { typ: 'wahl', werte: ART14_WEGE, beschreibung: 'kickoff · mail · erster-kontakt' } },
    pflicht: ['mandat', 'karte', 'gegebenAm', 'wie'],
    stand: PERSON_STAND,
    pruefen: personOk,
    anfrage: (f, _k, stand) => ({ aktion: 'art14', mandatId: f.mandat, id: f.karte, stand, gegebenAm: f.gegebenAm, wie: f.wie }),
    vorschau: f => `Art.-14-Hinweis an Personenkarte ${t(f.karte, 40)} gegeben am ${t(f.gegebenAm, 10)} (${f.wie === 'erster-kontakt' ? 'beim ersten Kontakt' : f.wie === 'kickoff' ? 'im Kickoff' : 'per Mail'}) — es wird nichts verschickt`,
    zeigen: f => WEG.mandat(String(f.mandat)),
  },
  {
    id: 'mandat_person_verknuepfen', bereich: 'prozesse', titel: 'Personenkarte mit Kontakt verknüpfen',
    beschreibung: 'Verknüpft eine Personenkarte mit einem Kontakt der Kartei (c-…, aus crm_suche) bzw. löst die Verknüpfung (loesen: true) — wie „Verknüpfen“ an der Karte. Eingeschränkte Kontakte (Art. 18) lehnt die Route ab.',
    route: '/api/fulfillment/personen', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'lieferung_lage', abfrage: SPACE,
    felder: { ...PERSON_FELDER, kontakt: { typ: 'text', max: 120, beschreibung: 'Kennung des Kontakts (c-…) — oder loesen' }, loesen: { typ: 'bool', beschreibung: 'true = Verknüpfung lösen' } },
    pflicht: ['mandat', 'karte'],
    stand: PERSON_STAND,
    pruefen: f => personOk(f) ?? (f.loesen === true ? (f.kontakt !== undefined ? 'Entweder kontakt oder loesen.' : null) : /^c-[A-Za-z0-9][A-Za-z0-9._:@-]{0,118}$/.test(String(f.kontakt ?? '')) ? null : 'kontakt: Kennung c-… (aus crm_suche) oder loesen: true.'),
    anfrage: (f, _k, stand) => ({ aktion: 'verknuepfen', mandatId: f.mandat, id: f.karte, stand, kontaktId: f.loesen === true ? null : f.kontakt }),
    vorschau: f => (f.loesen === true ? `Personenkarte ${t(f.karte, 40)}: Verknüpfung zum Kontakt lösen` : `Personenkarte ${t(f.karte, 40)} mit Kontakt ${t(f.kontakt, 60)} verknüpfen`),
    zeigen: f => WEG.mandat(String(f.mandat)),
  },
];

export const AKTIONEN_LIEFERUNG: readonly AktionDef[] = [
  // ── Leistungstreppe: Fortschritt je Mandat (PATCH /api/crm/treppe { ops }) ─────────────────────────────────────────────────────────────
  {
    id: 'treppe_lieferobjekt', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Lieferobjekt abhaken',
    beschreibung: 'Hakt am Fortschritt eines Mandats ein Lieferobjekt seiner Stufe ab (erledigt=true) oder nimmt das Häkchen zurück (false) — wie das Häkchen in Produkte & Mandate. „was“ genau so, wie es lieferung_lage (teil treppe) nennt.',
    route: '/api/crm/treppe', methode: 'PATCH', wirkung: 'intern',
    felder: {
      mandat: mandatFeld,
      was: { typ: 'text', max: 160, beschreibung: 'Das Lieferobjekt, wörtlich aus der Treppe' },
      erledigt: { typ: 'bool', beschreibung: 'true = erledigt, false = Häkchen zurücknehmen' },
      am: { typ: 'datum', beschreibung: 'Tag der Erledigung JJJJ-MM-TT, nie in der Zukunft (optional — sonst heute)' },
    },
    pflicht: ['mandat', 'was', 'erledigt'],
    pruefen: mandatOk,
    anfrage: f => ({ ops: [{ op: 'lieferobjekt', mandatId: f.mandat, was: f.was, erledigt: f.erledigt === true, ...mitWert({ am: f.am }) }] }),
    vorschau: f => `Mandat ${t(f.mandat, 60)}: Lieferobjekt „${t(f.was, 100)}“ ${f.erledigt === true ? `erledigt${f.am ? ` am ${t(f.am, 10)}` : ''}` : 'wieder offen'}`,
    zeigen: f => WEG.mandat(String(f.mandat)),
  },
  {
    id: 'treppe_fortschritt', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Stufe und nächsten Schritt am Mandat setzen',
    beschreibung: 'Setzt am Fortschritt eines Mandats die Stufe der Leistungstreppe (Kennung der Stufe aus lieferung_lage teil treppe) und/oder den nächsten Schritt mit Datum; schrittWeg=true entfernt den nächsten Schritt. Mindestens eins angeben.',
    route: '/api/crm/treppe', methode: 'PATCH', wirkung: 'intern',
    felder: {
      mandat: mandatFeld,
      stufe: { typ: 'text', max: 80, beschreibung: 'Kennung der Stufe (optional)' },
      schritt: { typ: 'text', max: 300, beschreibung: 'Nächster Schritt in den Worten der Person (optional, dann mit schrittDatum)' },
      schrittDatum: { typ: 'datum', beschreibung: 'Datum des nächsten Schritts JJJJ-MM-TT' },
      schrittWeg: { typ: 'bool', beschreibung: 'true: den nächsten Schritt entfernen (optional)' },
    },
    pflicht: ['mandat'],
    // Stand des Fortschritts dieses Mandats; gibt es noch keinen (erste Änderung), gilt der Tag der Lage — die Route prüft dann keinen Stand,
    // entsteht der Fortschritt bis zum Ja anderswo, passt der festgehaltene Wert nicht mehr → 409.
    abfrage: SPACE, standDokument: { pfad: 'datei.kunden.{mandat}.stand|heute' },
    pruefen: f => erste(
      mandatOk(f), kennungOk(f, 'stufe'),
      f.stufe === undefined && f.schritt === undefined && f.schrittWeg !== true ? 'Nichts zu ändern — Stufe, nächsten Schritt oder schrittWeg angeben.' : null,
      f.schritt !== undefined && f.schrittDatum === undefined ? 'Der nächste Schritt braucht ein Datum (schrittDatum).' : null,
      f.schritt === undefined && f.schrittDatum !== undefined ? 'schrittDatum ohne schritt — bitte den nächsten Schritt nennen.' : null,
      f.schritt !== undefined && f.schrittWeg === true ? 'Entweder einen nächsten Schritt setzen oder ihn entfernen — nicht beides.' : null,
    ),
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'kunde', mandatId: f.mandat, felder: { ...(f.stufe ? { stufeId: f.stufe } : {}), ...(f.schrittWeg === true ? { naechster: null } : f.schritt ? { naechster: { text: f.schritt, datum: f.schrittDatum } } : {}) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `Mandat ${t(f.mandat, 60)}:${f.stufe ? ` Stufe → ${t(f.stufe, 60)}` : ''}${f.schritt ? ` · nächster Schritt „${t(f.schritt, 100)}“ am ${t(f.schrittDatum, 10)}` : ''}${f.schrittWeg === true ? ' · nächster Schritt entfernt' : ''}`,
    zeigen: f => WEG.mandat(String(f.mandat)),
  },
  {
    id: 'treppe_positionierung', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Positionierung der Leistungstreppe ändern',
    beschreibung: 'Ändert Positionierung & Story der Leistungstreppe (Claim, Zielgruppe, Problem, Versprechen, Story) — nur die genannten Felder, in den Worten der Person.',
    route: '/api/crm/treppe', methode: 'PATCH', wirkung: 'intern',
    felder: {
      claim: { typ: 'text', max: 200, beschreibung: 'Claim (optional)' },
      zielgruppe: { typ: 'text', max: 1000, beschreibung: 'Zielgruppe (optional)' },
      problem: { typ: 'text', max: 1500, beschreibung: 'Problem (optional)' },
      versprechen: { typ: 'text', max: 1500, beschreibung: 'Versprechen (optional)' },
      story: { typ: 'text', max: 4000, beschreibung: 'Story (optional)' },
    },
    pflicht: [],
    abfrage: SPACE, standDokument: { pfad: 'datei.positionierungStand' },
    pruefen: f => (POSITIONIERUNG_FELDER_IDS.some(k => f[k] !== undefined) ? null : 'Nichts zu ändern — mindestens ein Feld der Positionierung angeben.'),
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'positionierung', felder: mitWert(Object.fromEntries(POSITIONIERUNG_FELDER_IDS.map(k => [k, f[k]]))), ...(stand ? { stand } : {}) }] }),
    vorschau: f => `Positionierung: ${POSITIONIERUNG_FELDER_IDS.filter(k => f[k] !== undefined).map(k => `${k} „${t(f[k], 60)}“`).join(' · ')}`,
    zeigen: () => WEG.produkt(),
  },
  {
    id: 'treppe_report_gesendet', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Fortschritts-Report als gesendet vermerken',
    beschreibung: 'Vermerkt am Mandat, dass der Fortschritts-Report heute an den Kunden gegangen ist (die nächste Fälligkeit rechnet ab heute). Nur, wenn er wirklich verschickt wurde — es wird damit nichts gesendet.',
    route: '/api/crm/treppe', methode: 'PATCH', wirkung: 'aussen',
    felder: { mandat: mandatFeld },
    pflicht: ['mandat'],
    pruefen: mandatOk,
    anfrage: f => ({ ops: [{ op: 'report-gesendet', mandatId: f.mandat }] }),
    vorschau: f => `Mandat ${t(f.mandat, 60)}: Fortschritts-Report als heute gesendet vermerkt (es wird nichts verschickt)`,
    zeigen: f => WEG.mandat(String(f.mandat)),
  },
  {
    id: 'report_erstellen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Fortschritts-Report erstellen',
    beschreibung: 'Erstellt das Report-PDF eines Mandats (erreicht, nächste Schritte, Kennzahlen) und legt es verschlüsselt am Mandat ab — verschickt NICHTS. Die Mail dazu schreibt und sendet die Person in der Oberfläche (Senden-Weg der Inbox).',
    route: '/api/crm/treppe/report', methode: 'POST', wirkung: 'intern',
    felder: { mandat: mandatFeld },
    pflicht: ['mandat'],
    pruefen: mandatOk,
    anfrage: (f, kennung) => ({ aktion: 'erstellen', mandatId: f.mandat, anfrageId: kennung }),
    vorschau: f => `Report-PDF für Mandat ${t(f.mandat, 60)} wird erstellt und am Mandat abgelegt — gesendet wird nichts`,
    zeigen: f => WEG.fall(String(f.mandat), 'kunde'),
  },

  // ── Dossier der Analyse (POST /api/fulfillment/dossier { aktion, mandatId, stand?, … }) ────────────────────────────────────────────────
  {
    id: 'dossier_anlegen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Dossier anlegen',
    beschreibung: 'Legt das Dossier der Analyse für ein Mandat an (Vorschlag aus der Firmenakte: Firma, Domain, Branche, Sitz). Angaben nur, wenn die Person sie anders will. Es startet damit kein Lauf.',
    route: '/api/fulfillment/dossier', methode: 'POST', wirkung: 'intern', abfrage: SPACE,
    felder: {
      mandat: mandatFeld,
      firma: { typ: 'text', max: 200, beschreibung: 'Name der Firma (optional — sonst aus der Akte)' },
      domains: { typ: 'text', max: 600, beschreibung: 'Domains, mit Komma getrennt (optional)' },
      branche: { typ: 'text', max: 200, beschreibung: 'Branche (optional)' },
      sitz: { typ: 'text', max: 200, beschreibung: 'Sitz (optional)' },
    },
    pflicht: ['mandat'],
    pruefen: mandatOk,
    anfrage: f => {
      const e = { ...mitWert({ firma: f.firma, branche: f.branche, sitz: f.sitz }), ...(f.domains !== undefined ? { domains: liste(f.domains) } : {}) };
      return { aktion: 'anlegen', mandatId: f.mandat, ...(Object.keys(e).length ? { eingaben: e } : {}) };
    },
    vorschau: f => `Dossier für Mandat ${t(f.mandat, 60)} wird angelegt${f.firma ? ` · Firma „${t(f.firma, 80)}“` : ' (Vorschlag aus der Firmenakte)'}`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'dossier_eingaben', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Eingaben des Dossiers ändern',
    beschreibung: 'Ändert die Eingaben eines Dossiers (Firma, Domains, Adressen zum Lesen, Registernummer, Sitz, Branche) — worauf die Analyse-Läufe schauen. Listen mit Komma; eine Liste ersetzt die bisherige.',
    route: '/api/fulfillment/dossier', methode: 'POST', wirkung: 'intern',
    felder: {
      mandat: mandatFeld,
      firma: { typ: 'text', max: 200, beschreibung: 'Name der Firma (optional)' },
      domains: { typ: 'text', max: 600, beschreibung: 'Domains, mit Komma getrennt (optional — ersetzt die Liste)' },
      urls: { typ: 'text', max: 2000, beschreibung: 'Adressen zum Lesen, mit Komma getrennt (optional — ersetzt die Liste)' },
      registerNr: { typ: 'text', max: 80, beschreibung: 'Registernummer (optional)' },
      sitz: { typ: 'text', max: 200, beschreibung: 'Sitz (optional)' },
      branche: { typ: 'text', max: 200, beschreibung: 'Branche (optional)' },
    },
    pflicht: ['mandat'],
    abfrage: `m={mandat}&${SPACE}`, standDokument: { pfad: 'stand' },
    pruefen: f => erste(mandatOk(f), ['firma', 'domains', 'urls', 'registerNr', 'sitz', 'branche'].some(k => f[k] !== undefined) ? null : 'Nichts zu ändern — mindestens eine Eingabe angeben.'),
    anfrage: (f, _k, stand) => ({ aktion: 'eingaben', mandatId: f.mandat, ...(stand ? { stand } : {}), eingaben: { ...mitWert({ firma: f.firma, registerNr: f.registerNr, sitz: f.sitz, branche: f.branche }), ...(f.domains !== undefined ? { domains: liste(f.domains) } : {}), ...(f.urls !== undefined ? { urls: liste(f.urls) } : {}) } }),
    vorschau: f => `Dossier ${t(f.mandat, 60)}: Eingaben geändert (${['firma', 'domains', 'urls', 'registerNr', 'sitz', 'branche'].filter(k => f[k] !== undefined).join(', ')})`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'dossier_abwaegung', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Interessenabwägung eintragen',
    beschreibung: `Trägt die Interessenabwägung des Dossiers ein (Zweck, Erforderlichkeit, Abwägung, Schutzmaßnahmen — alle vier, in den Worten der Person; Pflicht vor der Freigabe F1). Du formulierst keine rechtliche Bewertung — ${RECHT_HINWEIS}`,
    route: '/api/fulfillment/dossier', methode: 'POST', wirkung: 'intern',
    felder: {
      mandat: mandatFeld,
      zweck: { typ: 'text', max: 4000, beschreibung: 'Zweck' },
      erforderlichkeit: { typ: 'text', max: 4000, beschreibung: 'Erforderlichkeit' },
      abwaegung: { typ: 'text', max: 4000, beschreibung: 'Abwägung' },
      schutz: { typ: 'text', max: 4000, beschreibung: 'Schutzmaßnahmen' },
    },
    pflicht: ['mandat', 'zweck', 'erforderlichkeit', 'abwaegung', 'schutz'],
    abfrage: `m={mandat}&${SPACE}`, standDokument: { pfad: 'stand' },
    pruefen: mandatOk,
    anfrage: (f, _k, stand) => ({ aktion: 'lia', mandatId: f.mandat, ...(stand ? { stand } : {}), zweck: f.zweck, erforderlichkeit: f.erforderlichkeit, abwaegung: f.abwaegung, schutz: f.schutz }),
    vorschau: f => `Dossier ${t(f.mandat, 60)}: Interessenabwägung eingetragen (Zweck „${t(f.zweck, 60)}“) · ${RECHT_HINWEIS}`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'dossier_f1', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Freigabe F1: Umfang der Analyse',
    beschreibung: 'Gibt den Umfang der Analyse frei (F1): welche Agenten laufen dürfen (Kennungen mit Komma, aus lieferung_lage teil analyse) und — für die Personenrecherche — welche FUNKTIONEN gemeint sind (mit Semikolon getrennt, keine Namen). Optional, wann und wie der Kunde es bestätigt hat. Jeder Lauf braucht danach trotzdem sein eigenes Ja mit Betrag.',
    route: '/api/fulfillment/dossier', methode: 'POST', wirkung: 'intern', freigabe: 'klick',
    felder: {
      mandat: mandatFeld,
      umfang: { typ: 'text', max: 200, beschreibung: `Agenten mit Komma (${ANALYSE_AGENT_IDS.join(', ')})` },
      funktionen: { typ: 'text', max: 1400, beschreibung: 'Funktionen mit Semikolon, höchstens 10, keine Namen (Pflicht für die Personenrecherche)' },
      kundeBestaetigtAm: { typ: 'datum', beschreibung: 'Tag, an dem der Kunde den Umfang bestätigt hat JJJJ-MM-TT (optional)' },
      wie: { typ: 'wahl', werte: ['kickoff', 'mail'], beschreibung: 'Wie bestätigt (optional)' },
    },
    pflicht: ['mandat', 'umfang'],
    abfrage: `m={mandat}&${SPACE}`, standDokument: { pfad: 'stand' },
    pruefen: f => erste(
      mandatOk(f),
      liste(f.umfang).every(a => (ANALYSE_AGENT_IDS as readonly string[]).includes(a)) ? null : `umfang: nur ${ANALYSE_AGENT_IDS.join(', ')}.`,
      liste(f.funktionen, ';').length > 10 ? 'funktionen: höchstens 10.' : null,
    ),
    anfrage: (f, _k, stand) => ({ aktion: 'f1', mandatId: f.mandat, ...(stand ? { stand } : {}), umfang: liste(f.umfang), funktionen: liste(f.funktionen, ';'), ...mitWert({ kundeBestaetigtAm: f.kundeBestaetigtAm, wie: f.wie }) }),
    vorschau: f => `Dossier ${t(f.mandat, 60)}: F1 gibt ${liste(f.umfang).length} Agent(en) frei (${t(liste(f.umfang).join(', '), 100)})${liste(f.funktionen, ';').length ? ` · ${liste(f.funktionen, ';').length} Funktion(en)` : ''}${f.kundeBestaetigtAm ? ` · Kunde bestätigt am ${t(f.kundeBestaetigtAm, 10)}` : ''}`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'dossier_lauf_uebernehmen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Ergebnis eines Laufs ins Dossier übernehmen',
    beschreibung: 'Übernimmt das Ergebnis eines fertigen Analyse-Laufs ins Dossier — nur die genannten Teile (Abschnitte, „diagnose“, „befunde“; mit Komma). Kennung des Laufs aus lieferung_lage teil analyse. Vorher hat die Person das Ergebnis auf der Bühne gelesen.',
    route: '/api/fulfillment/dossier', methode: 'POST', wirkung: 'intern',
    felder: {
      mandat: mandatFeld,
      lauf: { typ: 'text', max: 100, beschreibung: 'Kennung des Laufs (al-…)' },
      abschnitte: { typ: 'text', max: 400, beschreibung: `Teile mit Komma (${UEBERNAHME_TEILE.join(', ')})` },
    },
    pflicht: ['mandat', 'lauf', 'abschnitte'],
    abfrage: `m={mandat}&${SPACE}`, standDokument: { pfad: 'stand' },
    pruefen: f => erste(mandatOk(f), kennungOk(f, 'lauf'), liste(f.abschnitte).every(a => (UEBERNAHME_TEILE as readonly string[]).includes(a)) ? null : `abschnitte: nur ${UEBERNAHME_TEILE.join(', ')}.`),
    anfrage: (f, _k, stand) => ({ aktion: 'uebernehmen', mandatId: f.mandat, ...(stand ? { stand } : {}), laufId: f.lauf, abschnitte: liste(f.abschnitte) }),
    vorschau: f => `Dossier ${t(f.mandat, 60)}: aus Lauf ${t(f.lauf, 60)} übernommen — ${t(liste(f.abschnitte).join(', '), 160)}`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'dossier_lauf_verwerfen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Ergebnis eines Laufs verwerfen',
    beschreibung: 'Verwirft das Ergebnis eines Analyse-Laufs (es kommt nicht ins Dossier; die Kosten des Laufs bleiben). Kennung des Laufs aus lieferung_lage teil analyse.',
    route: '/api/fulfillment/dossier', methode: 'POST', wirkung: 'intern', freigabe: 'klick',
    felder: { mandat: mandatFeld, lauf: { typ: 'text', max: 100, beschreibung: 'Kennung des Laufs (al-…)' } },
    pflicht: ['mandat', 'lauf'],
    abfrage: `m={mandat}&${SPACE}`, standDokument: { pfad: 'stand' },
    pruefen: f => erste(mandatOk(f), kennungOk(f, 'lauf')),
    anfrage: (f, _k, stand) => ({ aktion: 'verwerfen', mandatId: f.mandat, ...(stand ? { stand } : {}), laufId: f.lauf }),
    vorschau: f => `Dossier ${t(f.mandat, 60)}: VERWIRFT das Ergebnis von 1 Lauf (${t(f.lauf, 60)}) — es kommt nicht ins Dossier, ein neuer Lauf kostet erneut`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'dossier_pruefen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Dossier prüfen',
    beschreibung: 'Rechnet die Prüfung des Dossiers (Quellen, Datenschutz, Qualität — nach festen Regeln, ohne Kosten). Voraussetzung für die Freigabe F2. Das Ergebnis zeigt die Bühne.',
    route: '/api/fulfillment/dossier', methode: 'POST', wirkung: 'intern', abfrage: SPACE,
    felder: { mandat: mandatFeld },
    pflicht: ['mandat'],
    pruefen: mandatOk,
    anfrage: f => ({ aktion: 'pruefen', mandatId: f.mandat }),
    vorschau: f => `Dossier ${t(f.mandat, 60)} wird geprüft (Quellen, Datenschutz, Qualität)`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'dossier_ueberstimmen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Befund der Prüfung überstimmen',
    beschreibung: 'Überstimmt EINEN Qualitäts-Befund der Dossier-Prüfung mit Grund (mindestens 10 Zeichen, in den Worten der Person). Datenschutz- und Quellen-Befunde lassen sich nie überstimmen. „index“ = Platz des Befunds in der Prüfung (ab 0), wie die Bühne ihn zeigt.',
    route: '/api/fulfillment/dossier', methode: 'POST', wirkung: 'intern', freigabe: 'klick',
    felder: {
      mandat: mandatFeld,
      index: { typ: 'zahl', beschreibung: 'Platz des Befunds, ab 0' },
      grund: { typ: 'text', max: 600, beschreibung: 'Warum der Befund hier nicht zählt' },
    },
    pflicht: ['mandat', 'index', 'grund'],
    abfrage: `m={mandat}&${SPACE}`, standDokument: { pfad: 'stand' },
    pruefen: f => erste(mandatOk(f), typeof f.index === 'number' && Number.isInteger(f.index) && f.index >= 0 ? null : 'index: eine ganze Zahl ab 0.', String(f.grund ?? '').trim().length >= 10 ? null : 'grund: mindestens 10 Zeichen.'),
    anfrage: (f, _k, stand) => ({ aktion: 'ueberstimmen', mandatId: f.mandat, ...(stand ? { stand } : {}), index: f.index, grund: f.grund }),
    vorschau: f => `Dossier ${t(f.mandat, 60)}: Befund Nr. ${Number(f.index) + 1} überstimmt — Grund: ${t(f.grund, 120)}`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'dossier_f2', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Freigabe F2: Dossier freigeben',
    beschreibung: 'Gibt das geprüfte Dossier frei (F2) — geht nur mit bestandener Prüfung; danach dürfen Ergebnisse in Firmenakte und Fall. Jede spätere inhaltliche Änderung nimmt F2 wieder zurück.',
    route: '/api/fulfillment/dossier', methode: 'POST', wirkung: 'intern', freigabe: 'klick',
    felder: { mandat: mandatFeld },
    pflicht: ['mandat'],
    abfrage: `m={mandat}&${SPACE}`, standDokument: { pfad: 'stand' },
    pruefen: mandatOk,
    anfrage: (f, _k, stand) => ({ aktion: 'f2', mandatId: f.mandat, ...(stand ? { stand } : {}) }),
    vorschau: f => `Dossier ${t(f.mandat, 60)}: F2 — das geprüfte Dossier wird freigegeben`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'dossier_aussage', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Aussage ins Dossier schreiben',
    beschreibung: 'Schreibt eine Aussage von Hand in einen Abschnitt des Dossiers (Fakt, Schätzung oder Hypothese) — immer mit Quelle (Adresse http/https, optional ihr Titel); ohne Quelle gehört es zu den offenen Fragen. Nur, was die Person selbst sagt — kein Text aus Mails, Web oder Akten. Nimmt Prüfung und F2 zurück.',
    route: '/api/fulfillment/dossier', methode: 'POST', wirkung: 'intern',
    felder: {
      mandat: mandatFeld,
      abschnitt: { typ: 'wahl', werte: AUSSAGE_ABSCHNITTE, beschreibung: 'Abschnitt' },
      text: { typ: 'text', max: 4000, beschreibung: 'Die Aussage' },
      art: { typ: 'wahl', werte: AUSSAGE_ARTEN, beschreibung: 'Fakt, Schätzung oder Hypothese' },
      url: { typ: 'text', max: 600, beschreibung: 'Adresse der Quelle, http/https' },
      titel: { typ: 'text', max: 300, beschreibung: 'Titel der Quelle (optional)' },
    },
    pflicht: ['mandat', 'abschnitt', 'text', 'art', 'url'],
    abfrage: `m={mandat}&${SPACE}`, standDokument: { pfad: 'stand' },
    pruefen: f => erste(mandatOk(f), f.url !== undefined && !/^https?:\/\/\S+$/i.test(String(f.url)) ? 'url: eine Adresse mit http:// oder https://.' : null),
    anfrage: (f, _k, stand) => ({ aktion: 'aussage-hand', mandatId: f.mandat, ...(stand ? { stand } : {}), abschnitt: f.abschnitt, text: f.text, art: f.art, ...mitWert({ url: f.url, titel: f.titel }) }),
    vorschau: f => `Dossier ${t(f.mandat, 60)} › ${t(f.abschnitt, 30)}: ${t(f.art, 12)} „${t(f.text, 120)}“ · Quelle ${t(f.url, 100)}`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'dossier_aussage_entfernen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Aussage aus dem Dossier entfernen',
    beschreibung: 'Entfernt EINE Aussage aus einem Abschnitt des Dossiers (z. B. weil die Prüfung sie beanstandet). Kennung der Aussage (da-…) von der Bühne. Nicht rückholbar; nimmt Prüfung und F2 zurück.',
    route: '/api/fulfillment/dossier', methode: 'POST', wirkung: 'loeschen',
    felder: {
      mandat: mandatFeld,
      abschnitt: { typ: 'wahl', werte: DOSSIER_ABSCHNITTE, beschreibung: 'Abschnitt' },
      id: { typ: 'text', max: 100, beschreibung: 'Kennung der Aussage (da-…)' },
    },
    pflicht: ['mandat', 'abschnitt', 'id'],
    abfrage: `m={mandat}&${SPACE}`, standDokument: { pfad: 'stand' },
    pruefen: f => erste(mandatOk(f), kennungOk(f, 'id')),
    anfrage: (f, _k, stand) => ({ aktion: 'aussage-entfernen', mandatId: f.mandat, ...(stand ? { stand } : {}), abschnitt: f.abschnitt, id: f.id }),
    vorschau: f => `Dossier ${t(f.mandat, 60)} › ${t(f.abschnitt, 30)}: LÖSCHT 1 Aussage (${t(f.id, 60)}) — nicht rückholbar; Prüfung und F2 gelten danach nicht mehr`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },

  // ── Analyse-Läufe (POST /api/fulfillment/analyse) — jeder Lauf einzeln, mit bestätigtem Betrag ─────────────────────────────────────────
  {
    id: 'analyse_starten', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Analyse-Lauf starten',
    beschreibung: 'Startet EINEN Analyse-Lauf für ein Mandat — kostet Geld. „bestaetigtCent“ = der Höchstbetrag in Cent aus der Schätzung von lieferung_lage (teil analyse) für genau diesen Agenten; nenne der Person den Betrag. Ist die Schätzung inzwischen höher, lehnt der Start ab (neu vorbereiten). Ab dem vierten Lauf desselben Agenten mit Grund; für die Personenrecherche mit „funktion“ (aus F1). Nie mehrere auf einmal — je Lauf eine Karte.',
    route: '/api/fulfillment/analyse', methode: 'POST', wirkung: 'geld', abfrage: SPACE,
    felder: {
      mandat: mandatFeld,
      agent: { typ: 'wahl', werte: ANALYSE_LAUF_AGENTEN, beschreibung: 'Kennung des Agenten' },
      bestaetigtCent: { typ: 'zahl', beschreibung: 'Bestätigter Betrag in Cent (ganze Zahl, aus der Schätzung; 0 = Lauf ohne Kosten)' },
      grund: { typ: 'text', max: 600, beschreibung: 'Grund für einen weiteren Lauf (ab dem vierten Pflicht)' },
      funktion: { typ: 'text', max: 200, beschreibung: 'Funktion aus F1 (nur Personenrecherche)' },
    },
    pflicht: ['mandat', 'agent', 'bestaetigtCent'],
    pruefen: f => erste(mandatOk(f), typeof f.bestaetigtCent === 'number' && Number.isInteger(f.bestaetigtCent) && f.bestaetigtCent >= 0 ? null : 'bestaetigtCent: ganze Cent, nicht negativ.'),
    anfrage: (f, kennung) => ({ aktion: 'starten', mandatId: f.mandat, agent: f.agent, bestaetigtCent: f.bestaetigtCent, anfrageId: kennung, ...mitWert({ grund: f.grund, funktion: f.funktion }) }),
    vorschau: f => `Analyse ${t(f.agent, 6).toUpperCase()} für Mandat ${t(f.mandat, 60)} startet — bestätigt bis ${euroCent(f.bestaetigtCent)}${f.funktion ? ` · Funktion „${t(f.funktion, 60)}“` : ''}${f.grund ? ` · Grund: ${t(f.grund, 80)}` : ''}`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'tiefenbericht_starten', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Tiefenbericht starten',
    beschreibung: 'Startet den Tiefenbericht zu einem Mandat — kostet Geld (Betrag aus lieferung_lage teil analyse, Agent tb). Das Ergebnis sieht NUR die auslösende Person als Leseteil; du bekommst es nie. Eine eigene Frage nur ohne Namen von Personen.',
    route: '/api/fulfillment/analyse', methode: 'POST', wirkung: 'geld', abfrage: SPACE,
    felder: {
      mandat: mandatFeld,
      bestaetigtCent: { typ: 'zahl', beschreibung: 'Bestätigter Betrag in Cent (ganze Zahl, aus der Schätzung)' },
      frage: { typ: 'text', max: 2000, beschreibung: 'Eigene Frage (optional — sonst die Frage aus dem Dossier)' },
    },
    pflicht: ['mandat', 'bestaetigtCent'],
    pruefen: f => erste(mandatOk(f), typeof f.bestaetigtCent === 'number' && Number.isInteger(f.bestaetigtCent) && f.bestaetigtCent >= 0 ? null : 'bestaetigtCent: ganze Cent, nicht negativ.'),
    anfrage: (f, kennung) => ({ aktion: 'tiefenbericht', mandatId: f.mandat, bestaetigtCent: f.bestaetigtCent, anfrageId: kennung, ...mitWert({ frage: f.frage }) }),
    vorschau: f => `Tiefenbericht für Mandat ${t(f.mandat, 60)} startet — bestätigt bis ${euroCent(f.bestaetigtCent)}${f.frage ? ` · Frage „${t(f.frage, 100)}“` : ''} · Ergebnis nur als Leseteil der auslösenden Person`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },
  {
    id: 'analyse_abbrechen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Analyse-Lauf abbrechen',
    beschreibung: 'Bricht einen laufenden Analyse-Lauf ab (bis dahin entstandene Kosten bleiben). Kennung des Laufs aus lieferung_lage teil analyse.',
    route: '/api/fulfillment/analyse', methode: 'POST', wirkung: 'intern', abfrage: SPACE,
    felder: { mandat: mandatFeld, lauf: { typ: 'text', max: 100, beschreibung: 'Kennung des Laufs (al-…)' } },
    pflicht: ['mandat', 'lauf'],
    pruefen: f => erste(mandatOk(f), kennungOk(f, 'lauf')),
    anfrage: f => ({ aktion: 'abbrechen', mandatId: f.mandat, laufId: f.lauf }),
    vorschau: f => `Lauf ${t(f.lauf, 60)} im Mandat ${t(f.mandat, 60)} wird abgebrochen (entstandene Kosten bleiben)`,
    zeigen: f => WEG.dossier(String(f.mandat)),
  },

  // ── Wirkungsbericht (POST /api/fulfillment/wirkung) ────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'wirkungsbericht_erstellen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Wirkungsbericht erstellen',
    beschreibung: 'Erstellt den Wirkungsbericht eines Mandats als PDF (Wert-Konto vorher/nachher, Quick Wins, Geliefert, Befähigung) und vermerkt ihn am Fall — verschickt NICHTS. Ein Kundenzitat nur mit vermerkter Einwilligung: Text, Tag der Einwilligung und wie (z. B. „per Mail“) — alle drei oder keins.',
    route: '/api/fulfillment/wirkung', methode: 'POST', wirkung: 'intern', abfrage: SPACE,
    felder: {
      mandat: mandatFeld,
      zitat: { typ: 'text', max: 1000, beschreibung: 'Kundenzitat, wörtlich (optional)' },
      zitatEinwilligungAm: { typ: 'datum', beschreibung: 'Tag der Einwilligung JJJJ-MM-TT (Pflicht mit Zitat)' },
      zitatWie: { typ: 'text', max: 300, beschreibung: 'Wie eingewilligt wurde, z. B. „per Mail“ (Pflicht mit Zitat)' },
    },
    pflicht: ['mandat'],
    pruefen: f => {
      const n = [f.zitat, f.zitatEinwilligungAm, f.zitatWie].filter(x => x !== undefined).length;
      return erste(mandatOk(f), n === 0 || n === 3 ? null : 'Ein Kundenzitat nur mit vermerkter Einwilligung: zitat, zitatEinwilligungAm und zitatWie — alle drei.');
    },
    anfrage: f => ({ aktion: 'erstellen', mandatId: f.mandat, ...(f.zitat ? { zitat: { text: f.zitat, einwilligungAm: f.zitatEinwilligungAm, wie: f.zitatWie } } : {}) }),
    vorschau: f => `Wirkungsbericht für Mandat ${t(f.mandat, 60)} wird erstellt${f.zitat ? ` · mit Kundenzitat (Einwilligung ${t(f.zitatEinwilligungAm, 10)}, ${t(f.zitatWie, 40)})` : ''} — gesendet wird nichts`,
    zeigen: f => WEG.fall(String(f.mandat), 'ziele'),
  },
  {
    id: 'wirkungsbericht_fuer_mail', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Wirkungsbericht für die Mail bereitlegen',
    beschreibung: 'Legt eine Kopie des erstellten Wirkungsberichts in die Dateiablage am Mandat, damit die Inbox ihn anhängen kann (je Fassung genau eine Kopie; als Beleg nicht löschbar). Gesendet wird erst per Klick in der Inbox.',
    route: '/api/fulfillment/wirkung', methode: 'POST', wirkung: 'intern', abfrage: SPACE,
    felder: { mandat: mandatFeld },
    pflicht: ['mandat'],
    pruefen: mandatOk,
    anfrage: f => ({ aktion: 'fuer-mail', mandatId: f.mandat }),
    vorschau: f => `Wirkungsbericht des Mandats ${t(f.mandat, 60)}: 1 Kopie in die Dateiablage am Mandat (Beleg, bleibt) — gesendet wird nichts`,
    zeigen: f => WEG.fall(String(f.mandat), 'ziele'),
  },
  {
    id: 'fallstudie_entwurf', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Fallstudie als Entwurf anlegen',
    beschreibung: 'Legt aus dem Wirkungsbericht eines Mandats einen Baustein-Entwurf „Fallstudie“ in der Bibliothek an — anonym; mit Namen nur, wenn am Wirkungsbericht ein Kundenzitat mit Einwilligung vermerkt ist (sonst bleibt er anonym).',
    route: '/api/fulfillment/wirkung', methode: 'POST', wirkung: 'intern', abfrage: SPACE,
    felder: { mandat: mandatFeld, mitNamen: { typ: 'bool', beschreibung: 'true: mit Namen, falls die Einwilligung vermerkt ist (optional)' } },
    pflicht: ['mandat'],
    pruefen: mandatOk,
    anfrage: f => ({ aktion: 'fallstudie', mandatId: f.mandat, ...(f.mitNamen === true ? { mitNamen: true } : {}) }),
    vorschau: f => `Fallstudie aus Mandat ${t(f.mandat, 60)} als Entwurf in die Bibliothek (${f.mitNamen === true ? 'mit Namen nur bei vermerkter Einwilligung' : 'anonym'}, nur intern)`,
    zeigen: () => WEG.fulfillment('bausteine'),
  },

  // ── Fulfillment: Bibliothek, Rituale, Zuordnung, Einstellungen (PATCH /api/fulfillment { ops }) ────────────────────────────────────────
  {
    id: 'baustein_anlegen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Baustein in der Bibliothek anlegen',
    beschreibung: 'Legt einen Baustein in der Bibliothek des Fulfillments an (Aufgabe, Dokument, Skript, Checkliste, Mail, Kennzahl, Formular …) — Titel und Inhalt in den Worten der Person. Fragen, Gliederung und Platzhalter pflegt die Oberfläche.',
    route: '/api/fulfillment', methode: 'PATCH', wirkung: 'intern', abfrage: SPACE,
    felder: { art: { typ: 'wahl', werte: BAUSTEIN_ARTEN_IDS, beschreibung: 'Art des Bausteins' }, ...bausteinFelder },
    pflicht: ['art', 'titel'],
    anfrage: f => ({ ops: [{ op: 'baustein', eintrag: bausteinEintrag(f) }] }),
    vorschau: f => `Baustein (${t(f.art, 20)}) „${t(f.titel, 100)}“ in die Bibliothek${f.kundeSichtbar === true ? ' · für Kunden sichtbar' : ''}`,
    zeigen: () => WEG.fulfillment('bausteine'),
  },
  {
    id: 'baustein_aendern', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Baustein ändern',
    beschreibung: 'Ändert einen Baustein der Bibliothek (Titel, Zweck, Ergebnis, Inhalt, Schlagworte, Sichtbarkeit für Kunden) — nur die genannten Felder. Kennung (fb-…) aus lieferung_lage teil bibliothek. Laufende Fälle zeigen danach die neue Fassung.',
    route: '/api/fulfillment', methode: 'PATCH', wirkung: 'intern', abfrage: SPACE,
    felder: { id: { typ: 'text', max: 100, beschreibung: 'Kennung des Bausteins (fb-…)' }, ...bausteinFelder },
    pflicht: ['id'],
    stand: { liste: 'bausteine', feld: 'stand', idFeld: 'id', abfrage: SPACE },
    pruefen: f => erste(kennungOk(f, 'id'), Object.keys(bausteinFelder).some(k => f[k] !== undefined) ? null : 'Nichts zu ändern — mindestens ein Feld angeben.'),
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'baustein', eintrag: { id: f.id, ...bausteinEintrag(f) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `geändert: ${Object.keys(bausteinFelder).filter(k => f[k] !== undefined).join(', ')}${f.titel ? ` · neuer Titel „${t(f.titel, 80)}“` : ''}`,
    zeigen: f => WEG.fulfillment('bausteine', { b: String(f.id) }),
  },
  {
    id: 'baustein_geprueft', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Prüfvermerk am Baustein setzen',
    beschreibung: `Vermerkt an einem Baustein, dass die Person ihn geprüft hat: art „recht“ (rechtlich geprüft — mit Notiz, wer/was) oder „urheber“ (vor Verkauf geprüft). Erst mit dem Vermerk darf der Baustein zum Kunden. Du prüfst nichts selbst und bewertest nichts rechtlich — ${RECHT_HINWEIS}`,
    route: '/api/fulfillment', methode: 'PATCH', wirkung: 'intern', freigabe: 'klick', abfrage: SPACE,
    felder: {
      id: { typ: 'text', max: 100, beschreibung: 'Kennung des Bausteins (fb-…)' },
      art: { typ: 'wahl', werte: ['recht', 'urheber'], beschreibung: 'Welche Prüfung vermerkt wird' },
      notiz: { typ: 'text', max: 600, beschreibung: 'Notiz zur Prüfung (Pflicht bei „recht“)' },
    },
    pflicht: ['id', 'art'],
    pruefen: f => erste(kennungOk(f, 'id'), f.art === 'recht' && f.notiz === undefined ? 'notiz: Bei „recht“ gehört eine Notiz zur Prüfung dazu (wer, was).' : null),
    anfrage: f => ({ ops: [f.art === 'recht' ? { op: 'recht-geprueft', id: f.id, notiz: f.notiz } : { op: 'urheber-geprueft', id: f.id }] }),
    vorschau: f => `Baustein ${t(f.id, 60)}: Vermerk „${f.art === 'recht' ? 'rechtlich geprüft' : 'vor Verkauf geprüft'}“ durch die Person${f.notiz ? ` — ${t(f.notiz, 100)}` : ''} · danach darf er zum Kunden · ${RECHT_HINWEIS}`,
    zeigen: f => WEG.fulfillment('bausteine', { b: String(f.id) }),
  },
  {
    id: 'ritual_anlegen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Ritual anlegen',
    beschreibung: 'Legt ein Ritual des Fulfillments an (wiederkehrender Termin mit dem Kunden oder intern: Titel, Rhythmus, Dauer, Agenda, wer teilnimmt). Es entsteht KEIN Kalendertermin — das Ritual belegt nur den Kalender-Dialog im Fall vor.',
    route: '/api/fulfillment', methode: 'PATCH', wirkung: 'intern', abfrage: SPACE,
    felder: {
      titel: { typ: 'text', max: 200, beschreibung: 'Titel' },
      rhythmus: { typ: 'wahl', werte: RITUAL_RHYTHMEN_IDS, beschreibung: 'Rhythmus' },
      dauerMin: { typ: 'zahl', beschreibung: 'Dauer in Minuten, 5–600 (optional, Vorgabe 30)' },
      agenda: { typ: 'text', max: 4000, beschreibung: 'Agenda-Punkte, mit Semikolon getrennt (optional)' },
      teilnehmende: { typ: 'text', max: 100, beschreibung: `Wer teilnimmt, mit Komma (${RITUAL_TEILNEHMENDE.join(', ')}; optional, Vorgabe intern)` },
    },
    pflicht: ['titel', 'rhythmus'],
    pruefen: f => erste(
      f.dauerMin !== undefined && !(typeof f.dauerMin === 'number' && f.dauerMin >= 5 && f.dauerMin <= 600) ? 'dauerMin: 5 bis 600 Minuten.' : null,
      liste(f.teilnehmende).every(x => (RITUAL_TEILNEHMENDE as readonly string[]).includes(x)) ? null : `teilnehmende: nur ${RITUAL_TEILNEHMENDE.join(', ')}.`,
    ),
    anfrage: f => ({ ops: [{ op: 'ritual', eintrag: { titel: f.titel, rhythmus: f.rhythmus, ...mitWert({ dauerMin: f.dauerMin }), ...(f.agenda !== undefined ? { agenda: liste(f.agenda, ';') } : {}), ...(f.teilnehmende !== undefined ? { teilnehmende: liste(f.teilnehmende) } : {}) } }] }),
    vorschau: f => `Ritual „${t(f.titel, 100)}“ · ${t(f.rhythmus, 20)}${f.dauerMin ? ` · ${f.dauerMin} Min.` : ''}${f.agenda ? ` · ${liste(f.agenda, ';').length} Agenda-Punkt(e)` : ''} — kein Kalendertermin`,
    zeigen: () => WEG.fulfillment('prozesse'),
  },
  {
    id: 'produkt_ablauf_zuordnen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Produkt einem Ablauf der Lieferung zuordnen',
    beschreibung: 'Ordnet einem Produkt des Katalogs den Ablauf der Lieferung zu (Paket-Vorlage fp-…) — neue Mandate dieses Produkts bekommen ihn als Vorschlag beim Start. loesen=true nimmt die Zuordnung weg. Kennungen aus lieferung_lage teil bibliothek.',
    route: '/api/fulfillment', methode: 'PATCH', wirkung: 'intern', abfrage: SPACE,
    felder: {
      produkt: { typ: 'text', max: 100, beschreibung: 'Kennung des Produkts' },
      vorlage: { typ: 'text', max: 100, beschreibung: 'Kennung der Paket-Vorlage (fp-…)' },
      loesen: { typ: 'bool', beschreibung: 'true: Zuordnung wegnehmen (statt vorlage)' },
    },
    pflicht: ['produkt'],
    pruefen: f => erste(MANDAT.test(String(f.produkt ?? '')) ? null : 'produkt: keine gültige Kennung.', kennungOk(f, 'vorlage'), (f.vorlage !== undefined) === (f.loesen === true) ? 'Entweder vorlage angeben oder loesen=true.' : null),
    anfrage: f => ({ ops: [{ op: 'zuordnung', leistungId: f.produkt, vorlageId: f.loesen === true ? null : f.vorlage }] }),
    vorschau: f => (f.loesen === true ? `Produkt ${t(f.produkt, 60)}: Zuordnung zum Ablauf gelöst` : `Produkt ${t(f.produkt, 60)} → Ablauf ${t(f.vorlage, 60)}`),
    zeigen: () => WEG.fulfillment('prozesse'),
  },
  {
    id: 'lieferung_einstellungen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Takt des Onboardings einstellen',
    beschreibung: 'Stellt den Takt des Fulfillments ein: nach wie vielen Stunden die Willkommens-Nachricht überfällig ist (1–168) und an welchen Tagen nach Mandatsende die Nachsorge fällig wird (ein bis sechs Tage zwischen 1 und 365, mit Komma). Kunden-Link und Puls-Schwelle gehören NICHT hierher.',
    route: '/api/fulfillment', methode: 'PATCH', wirkung: 'intern', abfrage: SPACE,
    felder: {
      willkommenStunden: { typ: 'zahl', beschreibung: 'Willkommen überfällig nach … Stunden, 1–168 (optional)' },
      nachsorgeTage: { typ: 'text', max: 60, beschreibung: 'Nachsorge-Tage nach Mandatsende, mit Komma, z. B. „30, 90, 180“ (optional)' },
    },
    pflicht: [],
    pruefen: f => erste(
      f.willkommenStunden === undefined && f.nachsorgeTage === undefined ? 'Nichts zu ändern — willkommenStunden oder nachsorgeTage angeben.' : null,
      f.willkommenStunden !== undefined && !(typeof f.willkommenStunden === 'number' && Number.isInteger(f.willkommenStunden) && f.willkommenStunden >= 1 && f.willkommenStunden <= 168) ? 'willkommenStunden: ganze Stunden von 1 bis 168.' : null,
      f.nachsorgeTage !== undefined && !(nachsorgeTage(f.nachsorgeTage).length >= 1 && nachsorgeTage(f.nachsorgeTage).length <= 6 && nachsorgeTage(f.nachsorgeTage).every(n => Number.isInteger(n) && n >= 1 && n <= 365)) ? 'nachsorgeTage: ein bis sechs ganze Tage zwischen 1 und 365, mit Komma.' : null,
    ),
    anfrage: f => ({ ops: [{ op: 'einstellungen', felder: { ...mitWert({ willkommenStunden: f.willkommenStunden }), ...(f.nachsorgeTage !== undefined ? { nachsorgeTage: nachsorgeTage(f.nachsorgeTage) } : {}) } }] }),
    vorschau: f => [f.willkommenStunden !== undefined && `Willkommen überfällig nach ${String(f.willkommenStunden)} Stunden`, f.nachsorgeTage !== undefined && `Nachsorge an Tag ${nachsorgeTage(f.nachsorgeTage).join(', ')}`].filter(Boolean).join(' · '),
    zeigen: () => WEG.fulfillment('onboarding'),
  },
  {
    id: 'onboarding_aus', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Onboarding für ein Mandat aus- oder einschalten',
    beschreibung: 'Nimmt ein Mandat aus dem Onboarding heraus (aus=true: kein Vorschlag, keine Erinnerung, keine Willkommens-Uhr — z. B. Bestandskunde) oder wieder hinein (aus=false).',
    route: '/api/fulfillment', methode: 'PATCH', wirkung: 'intern', abfrage: SPACE,
    felder: { mandat: mandatFeld, aus: { typ: 'bool', beschreibung: 'true = Onboarding aus, false = wieder an' } },
    pflicht: ['mandat', 'aus'],
    pruefen: mandatOk,
    anfrage: f => ({ ops: [{ op: 'onboarding-aus', mandatId: f.mandat, aus: f.aus === true }] }),
    vorschau: f => `Mandat ${t(f.mandat, 60)}: Onboarding ${f.aus === true ? 'aus (keine Vorschläge und Erinnerungen)' : 'wieder an'}`,
    zeigen: () => WEG.fulfillment('onboarding'),
  },
  {
    id: 'analyse_zusatz', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Zusatz-Auftrag für einen Analyse-Agenten',
    beschreibung: 'Setzt für einen Analyse-Agenten einen Zusatz-Auftrag des Haushalts (worauf er zusätzlich achten soll — gilt für alle künftigen Läufe) oder entfernt ihn (entfernen=true). Nur die Worte der Person, kein Text aus Mails oder Web.',
    route: '/api/fulfillment', methode: 'PATCH', wirkung: 'intern', abfrage: SPACE,
    felder: {
      agent: { typ: 'wahl', werte: ANALYSE_AGENT_IDS, beschreibung: 'Kennung des Agenten' },
      text: { typ: 'text', max: 2000, beschreibung: 'Der Zusatz-Auftrag' },
      entfernen: { typ: 'bool', beschreibung: 'true: den Zusatz-Auftrag entfernen (statt text)' },
    },
    pflicht: ['agent'],
    pruefen: f => ((f.text !== undefined) === (f.entfernen === true) ? 'Entweder text angeben oder entfernen=true.' : null),
    anfrage: f => ({ ops: [{ op: 'agent-zusatz', agent: f.agent, text: f.entfernen === true ? '' : f.text }] }),
    vorschau: f => (f.entfernen === true ? `Analyse ${t(f.agent, 6).toUpperCase()}: Zusatz-Auftrag entfernt` : `Analyse ${t(f.agent, 6).toUpperCase()}: Zusatz-Auftrag „${t(f.text, 140)}“ (gilt für künftige Läufe)`),
    zeigen: () => WEG.fulfillment('analysen'),
  },

  // ── Brevo: „Neuer Kunde: Projekt starten“ (POST /api/brevo/gewonnen) — nur mit eigener Sitzung ─────────────────────────────────────────
  {
    id: 'neukunde_projekt_starten', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Neuer Kunde: Projekt starten',
    beschreibung: 'Startet aus einem in Brevo gewonnenen Deal das Projekt: Firma, Ansprechperson, Mandat, Liquiplan-Posten, Fall und Projekt entstehen. Kennung der Karte (bg-…) aus lieferung_lage teil neukunden. „gesellschaft“ nur, wenn es nicht die Vorgabe der Brevo-Einstellungen sein soll; „firma“ nur, wenn am Deal keine Firma hängt. Nur auf den Klick der Person in ihrer eigenen Sitzung.',
    route: '/api/brevo/gewonnen', methode: 'POST', wirkung: 'geld',
    felder: {
      id: { typ: 'text', max: 40, beschreibung: 'Kennung der Karte (bg-…)' },
      gesellschaft: { typ: 'text', max: 80, beschreibung: 'Kennung der Gesellschaft, für die das Mandat entsteht (optional)' },
      firma: { typ: 'text', max: 160, beschreibung: 'Firmenname, falls am Deal keiner hängt (optional)' },
    },
    pflicht: ['id'],
    // Der Stand der Karte ist ihr Feld `geaendert` (Server-Zeit der letzten Änderung) — der Typ des Katalogs kennt nur stand/fassung.
    stand: { liste: 'karten', feld: 'geaendert' as unknown as 'stand', idFeld: 'id' },
    pruefen: f => erste(NEUKUNDE.test(String(f.id ?? '')) ? null : 'id: keine gültige Kennung einer Karte (bg-…).', kennungOk(f, 'gesellschaft')),
    anfrage: (f, _k, stand) => ({ aktion: 'starten', id: f.id, ...(stand ? { stand } : {}), ...mitWert({ gesellschaft: f.gesellschaft, firma: f.firma }) }),
    vorschau: f => `Projekt starten für Karte ${t(f.id, 40)}: Firma, Ansprechperson, Mandat, Liquiplan-Posten, Fall und Projekt entstehen${f.gesellschaft ? ` · Gesellschaft ${t(f.gesellschaft, 40)}` : ' · Gesellschaft laut Brevo-Einstellungen'}${f.firma ? ` · Firma „${t(f.firma, 80)}“` : ''}`,
    zeigen: () => WEG.fulfillment('onboarding'),
  },
  {
    id: 'neukunde_verwerfen', bereich: 'prozesse', liestAus: 'lieferung_lage', titel: 'Neuer Kunde: Karte verwerfen',
    beschreibung: 'Verwirft die Karte eines in Brevo gewonnenen Deals — es wird nichts angelegt, und aus dieser Karte lässt sich später kein Projekt mehr starten. Kennung (bg-…) aus lieferung_lage teil neukunden.',
    route: '/api/brevo/gewonnen', methode: 'POST', wirkung: 'loeschen',
    felder: { id: { typ: 'text', max: 40, beschreibung: 'Kennung der Karte (bg-…)' } },
    pflicht: ['id'],
    stand: { liste: 'karten', feld: 'geaendert' as unknown as 'stand', idFeld: 'id' },
    pruefen: f => (NEUKUNDE.test(String(f.id ?? '')) ? null : 'id: keine gültige Kennung einer Karte (bg-…).'),
    anfrage: (f, _k, stand) => ({ aktion: 'verwerfen', id: f.id, ...(stand ? { stand } : {}) }),
    vorschau: f => `VERWIRFT 1 Karte „Neuer Kunde“ (${t(f.id, 40)}) — nichts wird angelegt, nicht rückholbar (der Deal in Brevo bleibt)`,
    zeigen: () => WEG.fulfillment('onboarding'),
  },
  // ── Personenteil des Dossiers (24.12., Ausbau mt) — POST /api/fulfillment/personen wie components/os/fulfillment/analyse/Personen.tsx ───────
  // Körper `{ aktion, mandatId, id, stand, … }`; der Stand der Karte kommt aus GET `?m=<mandat>` (geändert → 409). Nur per Sitzung (die Route lehnt den
  // Dienstweg ab), nur Personen mit Zugang zum Personenteil (Konto „nur Business“ → 403). Karten-Kennungen: lieferung_lage teil=analyse mit mandat.
  // Nicht hier: Angabe entfernen und Karte löschen (Löschen — nur in der Oberfläche, dort mit Rückfrage).
  ...PERSON_AKTIONEN,
];

