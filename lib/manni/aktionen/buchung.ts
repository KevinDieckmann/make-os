// ─── Aktions-Katalog · Buchungsanfragen (22.12., Abdeckung „Inbound-Leads“) ──────────────────────────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). Was Kalender › Buchungsseiten per Klick kann — eine Terminanfrage der öffentlichen Buchungsseite
// annehmen (Kontakt + fester Termin + CRM-Eintrag, optional Einladung an den Gast), ablehnen (der Gast sieht den Status und den Grund) und eine
// verfallene Anfrage ins CRM übernehmen. EIN Weg: `POST /api/kalender/buchung` — dieselbe Route wie der Klick. Die Route nimmt `freigeben` und
// `anfrage-uebernehmen` NUR mit Sitzung (Dienstweg 403, CLAUDE.md › S1 „Nur von Hand“); ausgeführt wird deshalb ausschließlich auf den Klick der
// Person aus ihrer eigenen Sitzung (lib/manni/aktion-werkzeug.ts `wieKlick`: `x-make-user`, kein Dienstschlüssel). Ein Ja über Telegram/WhatsApp,
// den Takt oder per Wort führt nichts aus — die Karte bleibt offen.
// Kennungen liefert `buchungsanfragen_lage` (lib/manni/buchungsanfragen.ts). Rein, client-sicher, keine Namen/Beträge.
import type { AktionDef } from './typen';
import { WEG } from '@/lib/wege';

/** Kennung einer Buchung — dieselbe Form wie in der Route (`ID` in app/api/kalender/buchung/route.ts). */
export const BUCHUNG_ID = /^[a-z]{1,4}-[a-z0-9-]{8,80}$/;
/** 23.12. (Härtung 3): die Aktionen auf eine Buchungsanfrage — beim Vorbereiten UND beim Klick liest der Server die Anfrage (nur Business-Seiten,
 *  Status als Stand; lib/manni/buchungsanfragen.ts `buchungFuerKarte`). */
export const BUCHUNG_KARTEN: ReadonlySet<string> = new Set(['buchungsanfrage_annehmen', 'buchungsanfrage_ablehnen', 'buchungsanfrage_uebernehmen']);
/** Satz an der Karte, wenn die Einladung an eine nicht bestätigte Adresse gehen soll. */
export const ADRESSE_UNBESTAETIGT_SATZ = 'ACHTUNG: Die Einladung geht an eine NICHT bestätigte Adresse, die jemand im öffentlichen Formular eingetragen hat';
const idPruefen = (f: Readonly<Record<string, unknown>>) => (BUCHUNG_ID.test(String(f.id ?? '')) ? null : 'id als Kennung der Buchungsanfrage aus buchungsanfragen_lage (die Kennung in [ ]) — nie ein Name.');

export const AKTIONEN_BUCHUNG: readonly AktionDef[] = [
  {
    id: 'buchungsanfrage_annehmen', bereich: 'vertrieb', titel: 'Buchungsanfrage annehmen',
    beschreibung: 'Nimmt eine offene Terminanfrage der Buchungsseite an: legt Kontakt, festen Termin und CRM-Eintrag an; mit `einladen` bekommt der Gast eine echte Kalender-Einladung (geht nach außen). Ist der Platz inzwischen belegt, lehnt der Server ab — dann nur mit `trotzKonflikt`. An eine noch nicht bestätigte Adresse lädt er nur mit `adresseUnbestaetigt` ein.',
    route: '/api/kalender/buchung', methode: 'POST', wirkung: 'aussen', liestAus: 'buchungsanfragen_lage',
    felder: {
      id: { typ: 'text', max: 90, beschreibung: 'Kennung der Anfrage aus buchungsanfragen_lage' },
      einladen: { typ: 'bool', beschreibung: 'true = Gast bekommt eine Kalender-Einladung (Vorgabe: nein)' },
      adresseUnbestaetigt: { typ: 'bool', beschreibung: 'true = auch an eine noch nicht bestätigte Adresse einladen (nur mit einladen)' },
      trotzKonflikt: { typ: 'bool', beschreibung: 'true = annehmen, obwohl der Platz inzwischen belegt ist' },
    },
    pflicht: ['id'],
    pruefen: idPruefen,
    anfrage: f => ({
      aktion: 'freigeben', id: String(f.id),
      ...(f.einladen === true ? { einladen: true, einladungBestaetigt: true, ...(f.adresseUnbestaetigt === true ? { adresseUnbestaetigt: true } : {}) } : {}),
      ...(f.trotzKonflikt === true ? { trotzKonflikt: true } : {}),
    }),
    vorschau: f => `Terminanfrage ${String(f.id)} annehmen — Kontakt, fester Termin und CRM-Eintrag${f.einladen === true ? ', Einladung an den Gast' : ', ohne Einladung'}${f.trotzKonflikt === true ? ' (trotz belegtem Platz)' : ''}${f.einladen === true && f.adresseUnbestaetigt === true ? ` — ${ADRESSE_UNBESTAETIGT_SATZ}` : ''}`,
    zeigen: () => WEG.kalender(),
  },
  {
    id: 'buchungsanfrage_ablehnen', bereich: 'vertrieb', titel: 'Buchungsanfrage ablehnen',
    beschreibung: 'Lehnt eine offene Terminanfrage der Buchungsseite ab. Der Gast sieht auf seiner Seite den Status und — falls angegeben — den Grund (geht nach außen).',
    route: '/api/kalender/buchung', methode: 'POST', wirkung: 'aussen', liestAus: 'buchungsanfragen_lage',
    felder: {
      id: { typ: 'text', max: 90, beschreibung: 'Kennung der Anfrage aus buchungsanfragen_lage' },
      grund: { typ: 'text', max: 300, beschreibung: 'Grund für den Gast (optional, sachlich, ohne interne Angaben)' },
    },
    pflicht: ['id'],
    pruefen: idPruefen,
    anfrage: f => ({ aktion: 'ablehnen', id: String(f.id), ...(typeof f.grund === 'string' && f.grund.trim() ? { grund: f.grund.trim().slice(0, 300) } : {}) }),
    vorschau: f => `Terminanfrage ${String(f.id)} ablehnen${typeof f.grund === 'string' && f.grund.trim() ? ' — mit Grund für den Gast' : ' — ohne Grund'}`,
    zeigen: () => WEG.kalender(),
  },
  {
    id: 'buchungsanfrage_uebernehmen', bereich: 'vertrieb', titel: 'Verfallene Buchungsanfrage ins CRM übernehmen',
    beschreibung: 'Übernimmt eine VERFALLENE Terminanfrage (Wunschtermin verstrichen, ohne Antwort) als Anfrage ins CRM: Kontakt aus den Angaben des Gasts und ein Follow-up. Offene Anfragen bitte annehmen oder ablehnen. Nur per Klick aus der eigenen Sitzung.',
    route: '/api/kalender/buchung', methode: 'POST', wirkung: 'intern', freigabe: 'klick', liestAus: 'buchungsanfragen_lage',
    felder: { id: { typ: 'text', max: 90, beschreibung: 'Kennung der verfallenen Anfrage aus buchungsanfragen_lage' } },
    pflicht: ['id'],
    pruefen: idPruefen,
    anfrage: f => ({ aktion: 'anfrage-uebernehmen', id: String(f.id) }),
    vorschau: f => `Verfallene Terminanfrage ${String(f.id)} als Anfrage ins CRM übernehmen (Kontakt + Follow-up)`,
    zeigen: () => WEG.kalender(),
  },
];
