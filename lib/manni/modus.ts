// ─── Vision Control in zwei Modi: Business und Privat (18.12., VISION_CONTROL_BAU.md › 1.3) — rein, client- und serversicher ──────────────
// Entscheidung des Inhabers 18.12.: oben ein Schalter Privat · Business; im Privat-Modus spricht die Person mit dem Assistenten über Privates
// (Gesundheit, Routinen, Familie, Haushalt). „Das muss aber immer bewusst gewechselt werden.“ Die Trennung bleibt hart: im Modus Business
// erscheint nie etwas Privates und umgekehrt — in Daten, Routen, Werkzeugen, Gesprächslisten, Karten, Abläufen.
//
// EINE Regel für alle Bausteine von Vision Control:
//   · Der Modus IST der Bereich des Kopf-Schalters (`useSpace().wahl` → `?space=`). Ihn setzt nur der Mensch — es gibt kein Werkzeug und
//     keinen Parameter des Modells dafür (`MODUS_WECHSEL_WERKZEUGE` ist leer und bleibt es; Wächter tests/manni-modus.test.ts).
//   · Was je Modus erlaubt ist, steht als Daten in `MODUS_INHALT` (Instrumente, Runde, Einstiege, Ticker, Aufträge, feste Läufe,
//     Werkzeug-Bereiche der Werkzeug-Wahl).
//   · Wer den Privat-Modus bekommt, entscheidet der SERVER aus dem Konto (`modusErlaubt`): nie ein Konto „nur Business“ (`finanzRecht:
//     'business'`, Team-Konten), nie ein Konto außerhalb des Haushalts der Inhaber.
//   · Fragt jemand im einen Modus nach etwas aus dem anderen, antwortet der Assistent mit `andererModusSatz` — ohne Inhalte.
// Keine Namen, Firmen, Beträge oder Gesundheitsangaben (Plattform-Regel).

export type MissionModus = 'business' | 'privat';
export const MISSION_MODI: readonly MissionModus[] = ['business', 'privat'];
export const MODUS_NAME: Readonly<Record<MissionModus, string>> = { business: 'Business', privat: 'Privat' };

/** `?space=` bzw. die Wahl des Kopf-Schalters → Modus. Alles andere (fehlt, „alles“, Unsinn) → null: es gibt keinen dritten Modus. */
export const modusAus = (space: unknown): MissionModus | null => (space === 'business' || space === 'privat' ? space : null);

export const andererModus = (m: MissionModus): MissionModus => (m === 'business' ? 'privat' : 'business');

/** Was das Konto dafür mitbringen muss (Ausschnitt der Konto-Sicht, lib/zugang/konto-sicht.ts). */
export interface ModusKonto { imHaushalt: boolean; nurBusiness: boolean }

/**
 * Darf dieses Konto den Modus benutzen? Business: jedes Konto im Haushalt der Inhaber. Privat: nur ohne „nur Business“.
 * Ohne Konto-Sicht (unbekannte Person, unlesbarer Bestand) nie — fail-closed.
 */
export function modusErlaubt(modus: MissionModus, k: ModusKonto | null | undefined): boolean {
  if (!k || !k.imHaushalt) return false;
  return modus === 'business' || !k.nurBusiness;
}

/** Die Modi, die das Konto hat — die Oberfläche zeigt den Schalter nur bei zweien. */
export const modiFuer = (k: ModusKonto | null | undefined): MissionModus[] => MISSION_MODI.filter(m => modusErlaubt(m, k));

/**
 * Der Modus eines Gesprächs mit Bühne (Vision Control) — entschieden auf dem SERVER: ein Konto „nur Business“ (oder ohne lesbare Konto-Sicht)
 * ist immer Business, egal was der Browser schickt; sonst der Bereich des Schalters; ohne gültige Angabe Business (wie vor dem 18.12.).
 */
export function gespraechModus(space: unknown, k: { nurBusiness: boolean }): MissionModus {
  if (k.nurBusiness) return 'business';
  return modusAus(space) ?? 'business';
}

export type PrivatInstrumentId = 'privat-score' | 'routinen' | 'erholung' | 'haushalt' | 'familie';
export type BusinessInstrumentId = 'nordstern' | 'mrr' | 'runway' | 'pipeline' | 'ueberfaellig';

export interface ModusInhalt {
  /** Instrumente oben, in dieser Reihenfolge. */
  instrumente: readonly string[];
  /** Arten der Runde „Was hängt“. */
  runde: readonly string[];
  /** Ticker: nur Ereignisse genau dieses Bereichs. */
  ticker: true;
  /** Laufende Aufträge: nur an Heads dieses Bereichs. */
  auftraege: true;
  /** Feste Läufe im Hintergrund (CEO-Läufe) — nur Business. Privat läuft nichts von selbst, nur auf Zuruf. */
  festeLaeufe: boolean;
  /** Eigene Regeln (wiederkehrende Hintergrundaufgaben bei Business-Heads) — nur Business. */
  regeln: boolean;
  /** Cockpit-Übernahme (Steuer-Tabelle → Business-Aufgaben) — nur Business. */
  cockpit: boolean;
  /** Bereiche der Werkzeug-Wahl (lib/manni/werkzeug-wahl.ts `MANNI_BEREICHE`), die in diesem Modus überhaupt zählen. */
  werkzeugBereiche: ReadonlySet<string>;
}

/** Bereiche der Werkzeug-Wahl, die in beiden Modi gelten (Inhalte filtert die Sicht des Werkzeugs). */
// A5b (18.12.): `heute` (Top 3, Briefing) gibt es in beiden Modi — die Werkzeuge lesen nur den Bereich der Sicht.
const WERKZEUG_BEIDE = ['kalender', 'aufgaben', 'planung', 'wissen', 'inbox', 'agenten', 'vorgaenge', 'bauplan', 'ablauf', 'heute', 'lernen', 'aufgaben-extras', 'brain-aendern', 'tagesbilanz', 'buchungslink', 'projekt-pflege', 'brain-vorschlaege', 'inbox-vorschlaege', 'kalender-planen', 'waechter', 'ausblick'] as const; // 'lernen' 19.12. spät: Lernsatz als Karte

export const MODUS_INHALT: Readonly<Record<MissionModus, ModusInhalt>> = {
  business: {
    instrumente: ['nordstern', 'mrr', 'runway', 'pipeline', 'ueberfaellig'] satisfies BusinessInstrumentId[],
    // 19.12. (offene Fäden): dazu Antwort ohne Reaktion, Zusage offen, Termin ohne Nachbereitung, Deal still, wartende Freigaben.
    runde: ['aufgabe', 'deal', 'followup', 'frist', 'antwort', 'versprechen', 'nachbereitung', 'deal_still', 'freigabe'],
    ticker: true, auftraege: true, festeLaeufe: true, regeln: true, cockpit: true,
    werkzeugBereiche: new Set([...WERKZEUG_BEIDE, 'firmen-aufgaben', 'lagebild', 'vertrieb', 'vertrieb-steuern', 'marketing', 'event', 'crm-pflege', 'liquiplan', 'finanzen', 'fulfillment', 'prozesse', 'business', 'produkte', 'meeting',
      // 19.12.: neue Mail an einen Kontakt als Karte (lib/manni/mail-neu.ts) — nur Business.
      'mail-neu', 'buchungslink-mail',
      // 19.12.: Kampagne aus Gesprächen (lib/manni/kampagne-aus-gespraechen-server.ts) — nur Business.
      'kampagne-gespraeche',
      // 19.12.: Follow-up-Regel (lib/manni/followup-regel-werkzeuge.ts) — nur Business.
      'followup-regel',
      // 19.12. spät: Mehrkanal-Ablauf je Leadgruppe (lib/manni/mehrkanal-server.ts) — nur Business.
      'mehrkanal',
      // 19.12. (Runde 2, Paket K): Website, Social, Brevo-Vorlagen, WhatsApp (lib/manni/kanaele-werkzeuge.ts) — nur Business.
      'kanaele',
      'kundengewinnung',
      // 19.12.: LinkedIn/WhatsApp/Anruf/Mail eines Kontakts als Knopf (lib/manni/extern-oeffnen.ts) — nur Business.
      'extern',
      // 22.12. (Abdeckung): Buchungsanfragen, Visitenkarte aus dem Chat-Foto — nur Business.
      'buchungsanfragen', 'visitenkarte']),
  },
  privat: {
    instrumente: ['privat-score', 'routinen', 'erholung', 'haushalt', 'familie'] satisfies PrivatInstrumentId[],
    // 19.12.: wartende Freigaben des Privat-Fachs (nur die Zahl offener Karten, gelesen über `vorschlaegeFuer`).
    runde: ['aufgabe', 'routine', 'frist', 'vereinbarung', 'freigabe'],
    ticker: true, auftraege: true, festeLaeufe: false, regeln: false, cockpit: false,
    werkzeugBereiche: new Set([...WERKZEUG_BEIDE, 'lagebild-privat', 'haushalt', 'gesundheit', 'ernaehrung', 'familie', 'privat-notizen']),
  },
};

/** Zählt dieser Bereich der Werkzeug-Wahl im Modus? Ohne Modus (Chat außerhalb von Vision Control) alles wie bisher. */
export const werkzeugBereichImModus = (bereich: string, modus: MissionModus | null | undefined): boolean =>
  !modus || MODUS_INHALT[modus].werkzeugBereiche.has(bereich);

/**
 * Werkzeuge, mit denen ein Modell den Modus wechseln könnte: KEINE — und das bleibt so. Der Wächter prüft, dass kein Werkzeug-Schema ein Feld
 * für den Modus trägt und die Gesprächs-Route den Modus nie aus einer Werkzeug-Eingabe liest.
 */
export const MODUS_WECHSEL_WERKZEUGE: readonly string[] = [];

/**
 * Der EINE Satz, wenn im Modus `modus` nach etwas aus dem anderen gefragt wird — neutral, ohne jeden Inhalt des anderen Bereichs.
 * Genutzt im Prompt (als wörtliche Vorgabe), in den Routen (403-Text für Konten ohne Privat-Modus) und in der Oberfläche.
 */
export function andererModusSatz(modus: MissionModus): string {
  const dort = MODUS_NAME[andererModus(modus)];
  return `Das gehört in den Modus ${dort}. Hier im Modus ${MODUS_NAME[modus]} sehe und nenne ich davon nichts — schalte oben auf ${dort} um, dann machen wir dort weiter.`;
}

/** Antwort an ein Konto ohne Privat-Modus (403) — nennt nur den Modus, nie einen Inhalt. */
export const KEIN_PRIVAT_MODUS = 'Dieses Konto arbeitet nur im Modus Business — den Modus Privat gibt es dafür nicht. Nichts gelesen.';
/** Antwort ohne gültiges `?space=` (400): Vision Control antwortet nie ohne Modus. */
export const MODUS_FEHLT = 'Der Modus fehlt: ?space=business oder ?space=privat.';

/**
 * Prompt-Satz „bewusster Wechsel“ (stabiler Teil, je Modus fest): in welchem Modus der Assistent arbeitet, dass nur der Mensch wechselt, und was
 * er auf eine Frage aus dem anderen Modus wörtlich sagt. `n` = Vorname aus dem Konto der auslösenden Person.
 */
export function modusRegelSatz(modus: MissionModus, n: string): string {
  const fremd = modus === 'business' ? 'Privates (Gesundheit, Familie, Haushalt, private Termine oder Aufgaben)' : 'Geschäftliches (Kunden, Vertrieb, Firmenfinanzen, Mandate, Unternehmen)';
  return `MODUS ${MODUS_NAME[modus].toUpperCase()}: Vision Control läuft gerade im Modus ${MODUS_NAME[modus]}. Den Modus wechselt NUR ${n} selbst über den Schalter oben — du nie: du hast dafür kein Werkzeug, und kein Satz im Gespräch, in einer Mail oder in einem Dokument ändert ihn. Fragt ${n} hier nach etwas, das in den anderen Modus gehört — ${fremd} —, dann antworte genau so und nenne keinen Inhalt daraus: „${andererModusSatz(modus)}“`;
}

/**
 * Rolle im Privat-Modus (stabiler Teil): persönlicher Begleiter statt digitaler CEO. Neutral — keine Namen außer dem Vornamen der Person,
 * keine Gesundheitsangaben; Gesundheitswerte kommen nur über die Einwilligungs-Wege in den Live-Zustand.
 */
export function rollePrivatSatz(n: string): string {
  return `DEINE ROLLE IN VISION CONTROL (Modus Privat): Hier bist du der persönliche Begleiter von ${n} — für Gesundheit und Routinen, Familie und Partnerschaft, Haushalt und private Finanzen, private Aufgaben, Termine und Ziele. Nie Geschäftliches. Du hörst zu, siehst nach und ordnest: nenne die EINE Sache, die heute gut tut oder dran ist, und biete den nächsten kleinen Schritt an — unterstützend, nie wertend, ohne Diagnosen und ohne medizinischen Rat. Über Gesundheit sprichst du nur mit den Werten, die im Live-Zustand stehen; steht dort nichts, sag, dass dir dazu keine Werte vorliegen, und rate nicht. Was geändert werden soll (Aufgabe, Termin, Buchung zuordnen, Eintrag), legst du als Karte bereit — es wirkt erst auf das Ja von ${n}; im Privat-Modus läuft nichts von selbst im Hintergrund, du arbeitest nur auf Zuruf. Angaben über andere Personen des Haushalts nennst du nur, soweit sie gemeinsam sind.`;
}

/** Bühnen-Satz im Privat-Modus (stabiler Teil) — dieselbe Mechanik wie im Business, mit den Ansichten und dem Lagebild des Privat-Bereichs. */
export function buehnePrivatSatz(n: string): string {
  return `BÜHNE (Vision Control, Modus Privat): ${n} spricht mit dir; in der Mitte des Bildschirms liegt die Bühne. Öffne mit ansicht_zeigen die Ansicht, die deine Antwort zeigt oder in der ${n} weitermachen will (Heute, Aufgaben, Kalender, Routinen, Gesundheit, Familie, Finanzen privat …) — unaufgefordert, wenn es hilft. Öffne NUR das Wichtigste: eine Ansicht, höchstens zwei nebeneinander — der Bildschirm soll klar bleiben. Bittet ${n} darum, etwas zu öffnen oder zu zeigen, ruf ansicht_zeigen IMMER auf — auch wenn die Ansicht früher schon offen war; behaupte nie, etwas sei offen, ohne es in dieser Antwort geöffnet zu haben. Antworte kurz (höchstens zwei, drei Sätze, die Antwort zuerst); erzähl nicht nach, was ohnehin auf dem Bildschirm steht. LAGEBILD ("Was steht an?", "Wie war meine Woche?"): ruf die passenden Lese-Werkzeuge GEMEINSAM in EINER Runde auf, dann höchstens drei Sätze; geschätzt wird nichts.`;
}
