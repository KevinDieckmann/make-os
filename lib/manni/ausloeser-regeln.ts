// ─── Manni-Auslöser im Takt — die reinen Regeln (22.12., „Was Manni von selbst vorbereitet“) ─────────────────────────────────────────────
// Vier Auslöser, die Manni im Takt OHNE Modell prüft und die NUR eine Karte im Freigabe-Stapel bzw. eine Meldung (Glocke) erzeugen — nie Versand an
// Dritte, keine neue Ausnahme von Regel 3:
//   1. termin   — ein eigener Business-Termin mit Bezug (Kontakt/Firma/Deal/Mandat) beginnt in ≤ `terminVorMin` Minuten → Meldung „Brief liegt bereit“
//   2. angebot  — Ereignis `angebot-gestellt` → Karte `followup_regel_vorbereiten` mit `ab: 'angebot:<id>'` (Vorlage: Mail nach 3 Werktagen, Anruf eine Woche später)
//   3. antwort  — Ereignis `neue-mail` eines Kontakts mit offenem Deal → Karte `crm_vorschlag` `deal_aendern` (nächster Schritt „Antwort bearbeiten“, heute)
//   4. lead     — Ereignis `neuer-lead` von der Website (Stufe `webseite…`) → Karte `crm_vorschlag` `nachricht_entwurf` (Vorlage V02) + Meldung
// Idempotenz: jede Karte trägt eine feste Kennung je Bezug (`einmalig`, `ausloeserKennung`); die Termin-Meldung erkennt sich an ihrem Link (Termin + Tag).
// Hier steht NUR Reines (Zeiten, Kennungen, Texte, Filter) — gelesen und abgelegt wird in lib/manni/ausloeser-server.ts.

import { tagPlus, wandzeitZahl } from '@/lib/kalender/zeit';

export const AUSLOESER = {
  /** Termin-Push: so viele Minuten vor Beginn (Vorgabe; je Instanz über `MAKE_OS_TERMIN_PUSH_MIN`, 5–120). */
  terminVorMin: 30,
  terminVorMinGrenzen: { min: 5, max: 120 },
  /** Ereignisse älter als diese Stunden werden nicht mehr angefasst (wie `EREIGNIS_GRENZEN.hoechstalterStunden`). */
  ereignisStunden: 72,
  /** Follow-up nach dem Angebot: erste Mail nach so vielen Werktagen, der Anruf so viele Tage danach. */
  angebotMailWerktage: 3,
  angebotAnrufNachTagen: 7,
  /** Höchstens so viele Karten je Lauf (Rest beim nächsten Lauf — nie still verworfen, die Ereignisse bleiben 72 h). */
  kartenJeLauf: 20,
  /** Der Lauf prüft höchstens alle so viele Minuten (Takt fragt jede Minute). */
  taktMin: 5,
} as const;

export type AusloeserArt = 'termin' | 'angebot' | 'antwort' | 'lead';

/** Feste Kennung je Bezug (`Vorschlag.einmalig`). Rein. */
export const ausloeserKennung = (art: AusloeserArt, ...teile: string[]): string => `ausl:${art}:${teile.join(':')}`;

/** Minuten vor dem Termin aus der Umgebung der Instanz — ungültig oder außerhalb der Grenzen → Vorgabe. Rein. */
export function terminVorMinAus(roh: string | undefined): number {
  const n = Number(roh);
  const { min, max } = AUSLOESER.terminVorMinGrenzen;
  return Number.isInteger(n) && n >= min && n <= max ? n : AUSLOESER.terminVorMin;
}

/** Beginnt der Termin (Berliner Wandzeit `tag` + `uhr`) in (jetzt, jetzt + vorMin]? Rein. */
export function terminImFenster(t: { tag: string; uhr: string }, jetztWand: string, vorMin: number): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.tag) || !/^\d{2}:\d{2}$/.test(t.uhr)) return false;
  const diff = wandzeitZahl(`${t.tag}T${t.uhr}:00`) - wandzeitZahl(jetztWand.slice(0, 19));
  return diff > 0 && diff <= vorMin * 60_000;
}

/** Ist das Ereignis jung genug? `am` ISO, `jetzt` ms. Rein. */
export const ereignisFrisch = (am: string, jetzt: number, stunden: number = AUSLOESER.ereignisStunden): boolean => {
  const t = Date.parse(am);
  return Number.isFinite(t) && t <= jetzt + 60_000 && jetzt - t <= stunden * 3600_000;
};

/** Kalendertage, bis `n` Werktage (Mo–Fr) nach `basis` vergangen sind. Rein. */
export function werktageAlsTage(basis: string, n: number): number {
  let tage = 0, gezaehlt = 0;
  while (gezaehlt < n) {
    tage += 1;
    const wt = new Date(`${tagPlus(basis, tage)}T12:00:00Z`).getUTCDay();
    if (wt !== 0 && wt !== 6) gezaehlt += 1;
  }
  return tage;
}

/** Vorlage (kein Platzhalter — am Stichtag wird nichts eingesetzt): neutrale Nachfrage zum Angebot. */
export const ANGEBOT_NACHFASS = {
  betreff: 'Kurze Nachfrage zu unserem Angebot',
  text: 'Guten Tag,\n\nich wollte kurz nachfragen, ob unser Angebot gut angekommen ist und ob noch Fragen offen sind. Gern bespreche ich die nächsten Schritte mit Ihnen.\n\nViele Grüße',
  anrufNotiz: 'Zum Angebot nachfassen',
} as const;

/** Die Stufen der Follow-up-Regel nach einem gestellten Angebot (Vorlage zuerst — die Person ändert sie an der Karte). Rein. */
export function angebotStufen(basis: string): { tage: number; art: 'mail' | 'anruf'; betreff?: string; text: string }[] {
  const mail = werktageAlsTage(basis, AUSLOESER.angebotMailWerktage);
  return [
    { tage: mail, art: 'mail', betreff: ANGEBOT_NACHFASS.betreff, text: ANGEBOT_NACHFASS.text },
    { tage: mail + AUSLOESER.angebotAnrufNachTagen, art: 'anruf', text: ANGEBOT_NACHFASS.anrufNotiz },
  ];
}

/** Antwort kam: der nächste Schritt am Deal. */
export const ANTWORT_SCHRITT = 'Antwort bearbeiten';

/** 23.12. (Entscheidung: „alles aus der WhatsApp-Inbox geht rein und wird bei Manni sortiert“): Antworten kommen per Mail ODER WhatsApp — dieselbe
 *  Einordnung, nur Name und Entwurfs-Werkzeug je Kanal. Rein. */
export const ANTWORT_ARTEN = ['neue-mail', 'neue-whatsapp'] as const;
export function antwortKanal(art: string): { name: string; entwurf: string } | null {
  if (art === 'neue-mail') return { name: 'Mail', entwurf: 'mail_antwort_vorbereiten' };
  if (art === 'neue-whatsapp') return { name: 'WhatsApp-Nachricht', entwurf: 'kanal_nachricht_vorbereiten (kanal whatsapp)' };
  return null;
}

/**
 * Vorlage V02 der Kundengewinnung (lib/prozesse/kundengewinnung/welle2.ts, „Erste Antwort entwerfen“) — der Gruß ohne Platzhalter, weil die Karte
 * „Text zum Kopieren“ nichts einsetzt. Nur Mail; WhatsApp/Telefon der V02 bleiben dem Prozess.
 */
export const LEAD_ANTWORT = {
  betreff: 'Ihre Anfrage',
  text: 'Guten Tag,\n\nvielen Dank für Ihre Anfrage — wir melden uns mit einem Vorschlag für die nächsten Schritte.\n\nViele Grüße',
} as const;

/** Neue Mail aus dem Website-Formular bzw. -Check? (Quelle `anfrage`, Stufe beginnt mit `webseite`.) Rein. */
export const istWebsiteLead = (e: { art: string; quelle: string; stufe?: string }): boolean =>
  e.art === 'neuer-lead' && e.quelle === 'anfrage' && typeof e.stufe === 'string' && e.stufe.startsWith('webseite');

/** Feste, neutrale Sätze der Glocke (keine Namen, keine Beträge, kein Betreff — Telegram/Push lesen sie). */
export const AUSLOESER_TITEL = {
  termin: (uhr: string, min: number) => `Termin um ${uhr} (in höchstens ${min} Minuten) — der Brief liegt bereit`,
  lead: 'Neuer Lead über die Website — Antwort-Entwurf liegt zur Freigabe bereit',
} as const;

/** Wer aus einer Kandidatenliste zuständig ist: der erste, der im Haushalt ist; sonst der Rückfall. Rein. */
export function zustaendigAus(kandidaten: readonly (string | undefined | null)[], haushalt: ReadonlySet<string>, rueckfall: string | null): string | null {
  for (const k of kandidaten) if (k && haushalt.has(k)) return k;
  return rueckfall && haushalt.has(rueckfall) ? rueckfall : null;
}
