// ─── Brevo — Einstellungen der Instanz (rein, client-sicher, 13.11.2026, Paket A) ────────────────────────────────────────
// Bestand `brevo-einstellungen` (je Instanz, nur der Inhaber schreibt; Server: einstellungen-server.ts). Brevo kennt keine Markierung
// „gewonnen/verloren“ an einer Stufe (belegt: GET /v3/crm/pipeline/details/all liefert nur `stages: [{ id, name }]`,
// https://developers.brevo.com/reference/get-all-pipelines) — deshalb ordnet der Inhaber jede Brevo-Stufe einer unserer Kategorien zu.
// Ohne Zuordnung rechnet keine Kennzahl, die eine Kategorie braucht (null mit Grund) — nie raten.
// Regeln: nie kürzen (über der Grenze → 413), ungültig → 400, Stand (Fingerabdruck) → 409 beim Speichern.

import { istGesellschaftId } from '@/lib/einheiten';
import { LEAD_FELD_SCHLUESSEL, LEAD_WERT_SCHLUESSEL } from './lead-plan';

export const BREVO_EINSTELLUNGEN = 'brevo-einstellungen';

export const STUFEN_KATEGORIEN = ['offen', 'erstgespraech', 'sql', 'angebot', 'gewonnen', 'verloren'] as const;
export type StufenKategorie = typeof STUFEN_KATEGORIEN[number];
export const KATEGORIE_NAME: Record<StufenKategorie, string> = {
  offen: 'Offen (vor dem Erstgespräch)', erstgespraech: 'Erstgespräch', sql: 'SQL', angebot: 'Angebot', gewonnen: 'Gewonnen', verloren: 'Verloren',
};
/** Vorgabe-Quote je Kategorie für die gewichtete Pipeline — dieselben Werte wie unsere Stufen SQL (30 %) und Angebot (75 %). */
export const QUOTE_VORGABE: Record<StufenKategorie, number> = { offen: 0, erstgespraech: 0, sql: 30, angebot: 75, gewonnen: 100, verloren: 0 };

export interface StufenZuordnung { kategorie: StufenKategorie; /** Abschlussquote in Prozent (0–100) — leer = Vorgabe der Kategorie. */ quote?: number }

export interface BrevoEinstellungen {
  /** Die Pipeline in Brevo, deren Deals zählen (Kennung aus Brevo). Leer = keine Deal-Kennzahlen. */
  pipelineId?: string;
  /** Brevo-Stufe (Kennung) → unsere Kategorie. */
  stufen: Record<string, StufenZuordnung>;
  /** Name des Attributs am Deal, das die Herkunft trägt (z. B. ein eigenes Feld) — leer = kein Marketing-Anteil. */
  herkunftFeld?: string;
  /** Werte dieses Felds, die als Marketing zählen (Vergleich ohne Groß/klein). */
  marketingWerte: string[];
  /** Task-Typen (Kennung aus Brevo), die als echtes Gespräch zählen — leer = nach dem Titel des Typs (Anruf, Meeting, Lunch). */
  gespraechTypen: string[];
  /** Kennung der Newsletter-Liste in Brevo (für „Newsletter netto“). */
  newsletterListe?: number;
  /** Kennung der Liste, in der Anfragen landen (für „Anfragen · 90 Tage“). */
  anfragenListe?: number;
  /** Welches CRM führt — Vorgabe `make` (bis Kevin umstellt, Paket B). */
  crmQuelle: 'make' | 'brevo';
  /**
   * Seit wann „CRM in Brevo“ an ist (ISO, Prüfung 13.11., B7) — setzt NUR der Server beim Umschalten (`speichereBrevoEinstellungen`), der Browser-
   * Wert zählt nie. Netzwerken nimmt Erfassungen von VOR diesem Zeitpunkt noch an (Offline-Warteschlange); fehlt er, gilt keine Ausnahme.
   */
  crmQuelleSeit?: string;
  /** Brevo-Nutzer (Kennung) → Speichername des Kontos in MAKE OS (Beschäftigtendaten, nur Kennungen). */
  nutzer: Record<string, string>;
  /** Gesellschaft, für die „Projekt starten“ das Mandat vorschlägt (13.11., Paket C — optional; fehlt = „offen“, die Wahl im Klick gewinnt). */
  gesellschaft?: string;
  // ── Paket E (13.11.): Automatik MAKE OS → Brevo (lib/brevo/ausgang.ts). Alles optional; fehlt es, bleibt der Bestand (und sein Stand) wie vorher. ──
  /** Schalter je Automatik — Vorgabe aus. Nur `true` wird gespeichert (aus = Feld fehlt). */
  automatik?: Partial<Record<Automatik, true>>;
  /** Kontakt-Attribut in Brevo, das die Herkunft trägt (z. B. ein eigenes Feld „HERKUNFT“) — leer = keine Herkunft senden. */
  herkunftAttribut?: string;
  /** Kontakt-Attribute in Brevo für Vor- und Nachname (z. B. FIRSTNAME/LASTNAME bzw. VORNAME/NACHNAME — je Konto) — leer = nicht senden. */
  vornameAttribut?: string;
  nachnameAttribut?: string;
  /** Je Formular-Art: Liste in Brevo (nie die Newsletter-Liste) und Herkunfts-Wert. Fehlt die Liste, gilt `anfragenListe`. */
  formulare?: Partial<Record<FormularArt, FormularZuordnung>>;
  /** Brevo-Stufe für „Projekt abgeschlossen“ (in der Pipeline `pipelineId`) — leer = nur die Notiz am Deal. */
  abgeschlossenStufe?: string;
  /**
   * Newsletter über Brevo versenden (14.11.) — Vorgabe aus; nur `true` wird gespeichert. Aus: der Newsletter bleibt Entwurf in Brevo (wie bisher).
   * An: „Test-Mail senden“ und „Jetzt versenden“ per Klick (lib/brevo/newsletter-versand-server.ts), nie aus Takt, Manni oder Werkstatt.
   */
  newsletterVersand?: true;
  // ── P5 (14.11., Kevin: „Jede Änderung in Brevo bedarf der Freigabe.“): Änderungen in Brevo, die keine Mail sind (lib/brevo/aenderung-freigabe.ts). ──
  /** Schalter je Änderung — Vorgabe aus (dann nur Probelauf „würde an Brevo gehen“). Nur `true` wird gespeichert. */
  aenderungen?: Partial<Record<BrevoAenderung, true>>;
  /** Kontakt-Attribut für „Lead gewonnen“ (Annahme: ein eigenes Text-Attribut, Vorgabe `GEWONNEN_ATTRIBUT_VORGABE`). */
  gewonnenAttribut?: string;
  /** Kontakt-Attribut für das Datum „gewonnen am“ (Annahme: Datums-Attribut, YYYY-MM-DD, Vorgabe `GEWONNEN_DATUM_VORGABE`). */
  gewonnenDatumAttribut?: string;
  // ── Homepage-Leads → Brevo (15.11., lib/brevo/lead-daten.ts). Alles optional; fehlt es, gelten die Vorgaben aus lib/brevo/lead-plan.ts. ──
  /** Abweichende Namen der Kontakt-Attribute in Brevo: Feld-Schlüssel (`LEAD_FELD_SCHLUESSEL`) → Name in Brevo. */
  leadFelder?: Record<string, string>;
  /** Abweichende Auswahl-Werte in Brevo: Wert-Schlüssel (`LEAD_WERT_SCHLUESSEL`, z. B. `leadkanal.check`) → Bezeichnung bzw. Anfang der Bezeichnung in Brevo. */
  leadWerte?: Record<string, string>;
  /** Weitere Listen in Brevo für Homepage-Leads (nie die Newsletter-Liste): `events` = Nachricht mit Anlass „Events“, `kunden` = Baustein geliefert. */
  leadListen?: { events?: number; kunden?: number };
}

/** Änderungen in Brevo, die keine Mail sind (P5) — je ein Schalter, Vorgabe aus. */
export const BREVO_AENDERUNGEN = ['gewonnen', 'sperre', 'leadCheck', 'leadTermin', 'leadVorlage', 'leadBaustein', 'leadNewsletter', 'leadNachricht', 'leadSperre'] as const;
export type BrevoAenderung = typeof BREVO_AENDERUNGEN[number];
export const AENDERUNG_NAME: Record<BrevoAenderung, string> = {
  gewonnen: 'Angebot angenommen / Deal gewonnen → Kontakt in Brevo auf „gewonnen“',
  sperre: 'Werbesperre / Einschränkung (Art. 18) → Kontakt in Brevo sperren',
  // Homepage-Leads (15.11., Kevin: „alles, was an Daten möglich ist“ — lib/brevo/lead-daten.ts): je Kanal Kontaktfelder, Liste und ein Ereignis.
  leadCheck: 'Homepage-Lead · Check abgeschlossen → Felder, Liste und Ereignis in Brevo',
  leadTermin: 'Homepage-Lead · Termin angefragt, bestätigt, abgesagt → Felder und Ereignis in Brevo',
  leadVorlage: 'Homepage-Lead · Vorlage angefordert → Felder, Liste und Ereignis in Brevo',
  leadBaustein: 'Homepage-Lead · Baustein bestellt, geliefert → Felder und Ereignis in Brevo',
  leadNewsletter: 'Homepage-Lead · Newsletter bestätigt → Opt-in-Felder, Liste und Ereignis in Brevo',
  leadNachricht: 'Homepage-Lead · Nachricht eingegangen → Felder, Liste und Ereignis in Brevo',
  leadSperre: 'Werbesperre gesetzt → Feld „Werbesperre“ und Ereignis in Brevo',
};
/** Die Funktionen der Homepage-Leads (15.11.) — Teilmenge von `BREVO_AENDERUNGEN`. */
export const LEAD_AENDERUNGEN = ['leadCheck', 'leadTermin', 'leadVorlage', 'leadBaustein', 'leadNewsletter', 'leadNachricht', 'leadSperre'] as const satisfies readonly BrevoAenderung[];
export type LeadAenderung = typeof LEAD_AENDERUNGEN[number];
export const istLeadAenderung = (a: unknown): a is LeadAenderung => (LEAD_AENDERUNGEN as readonly unknown[]).includes(a);
/**
 * ANNAHME (nicht belegt, je Brevo-Konto anzulegen): ein eigenes Kontakt-Attribut für den Status und eines für das Datum. Brevo legt eigene
 * Attribute in Großbuchstaben an (Kontakte › Einstellungen › Attribute); die Namen sind in den Brevo-Einstellungen änderbar.
 */
export const GEWONNEN_ATTRIBUT_VORGABE = 'MAKE_STATUS';
export const GEWONNEN_DATUM_VORGABE = 'MAKE_GEWONNEN_AM';
/** Wert des Status-Attributs bei „gewonnen“. */
export const GEWONNEN_WERT = 'gewonnen';

/** Die drei Automatiken nach Brevo (Paket E) — je ein Schalter, Vorgabe aus. */
export const AUTOMATIKEN = ['eingang', 'ergebnis', 'fulfillment'] as const;
export type Automatik = typeof AUTOMATIKEN[number];
export const AUTOMATIK_NAME: Record<Automatik, string> = {
  eingang: 'Formular/Check → Kontakt in Brevo', ergebnis: 'Ergebnis verschickt / Termin gebucht → Ereignis in Brevo', fulfillment: 'Projekt abgeschlossen → Notiz am Deal',
};
/** Woher ein Eingang kommt — je Art eine Liste und ein Herkunfts-Wert (Einstellung der Instanz). */
export const FORMULAR_ARTEN = ['kontaktformular', 'angebot', 'website', 'check', 'buchung', 'newsletter'] as const;
export type FormularArt = typeof FORMULAR_ARTEN[number];
export const FORMULAR_NAME: Record<FormularArt, string> = {
  kontaktformular: 'Kontaktformular', angebot: 'Angebot anfordern', website: 'Website (Vorlagen, Bausteine)', check: 'Check', buchung: 'Buchungsseite', newsletter: 'Newsletter',
};
export interface FormularZuordnung { liste?: number; herkunft?: string }

export const GRENZEN = { stufen: 60, marketingWerte: 30, gespraechTypen: 20, nutzer: 50, text: 80 } as const;

export const einstellungenLeer = (): BrevoEinstellungen => ({ stufen: {}, marketingWerte: [], gespraechTypen: [], crmQuelle: 'make', nutzer: {} });

/** Fingerabdruck (FNV-1a 32 Bit über die sortierte Form) — der Stand für 409. Rein, ohne Node-Krypto. */
export function einstellungenStand(e: BrevoEinstellungen): string {
  const s = JSON.stringify(ordnen(e));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `b${h.toString(36)}`;
}
function ordnen(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(ordnen);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v as object).sort().map(k => [k, ordnen((v as Record<string, unknown>)[k])]));
  return v;
}

export type Pruefung = { ok: true; wert: BrevoEinstellungen } | { ok: false; status: 400 | 413; fehler: string };

const KENNUNG = /^[A-Za-z0-9_.:@-]{1,80}$/;
const SPEICHER = /^[a-z0-9][a-z0-9-]{0,40}$/;
const FELD = /^[A-Za-z0-9_.-]{1,80}$/;
/** Brevo-Attribute: Großbuchstaben, Ziffern, `_` (Brevo legt sie so an); klein geschriebene nehmen wir an und senden sie wie eingegeben. */
const ATTRIBUT = /^[A-Za-z][A-Za-z0-9_]{0,59}$/;
const fehl = (fehler: string, status: 400 | 413 = 400): Pruefung => ({ ok: false, status, fehler });
const listenNr = (v: unknown): number | undefined | null => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  return Number.isInteger(n) && n > 0 && n < 1e9 ? n : null;
};

/**
 * Prüfen und säubern (Schreibweg). Nie kürzen: zu viele Einträge → 413, Ungültiges → 400 mit Satz. Leere Felder fallen weg.
 * `konten` (optional): erlaubte Speichernamen für die Nutzer-Zuordnung — unbekannt → 400.
 */
export function einstellungenPruefen(roh: unknown, konten?: readonly string[]): Pruefung {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return fehl('Einstellungen fehlen.');
  const r = roh as Record<string, unknown>;
  const e = einstellungenLeer();

  if (r.pipelineId !== undefined && r.pipelineId !== null && r.pipelineId !== '') {
    if (typeof r.pipelineId !== 'string' || !KENNUNG.test(r.pipelineId.trim())) return fehl('Pipeline-Kennung ungültig.');
    e.pipelineId = r.pipelineId.trim();
  }

  const st = r.stufen ?? {};
  if (typeof st !== 'object' || Array.isArray(st)) return fehl('Stufen-Zuordnung ungültig.');
  const stEintraege = Object.entries(st as Record<string, unknown>);
  if (stEintraege.length > GRENZEN.stufen) return fehl(`Höchstens ${GRENZEN.stufen} Stufen — nichts gespeichert.`, 413);
  for (const [id, z] of stEintraege) {
    if (!KENNUNG.test(id)) return fehl('Stufen-Kennung ungültig.');
    if (!z || typeof z !== 'object') return fehl('Stufen-Zuordnung ungültig.');
    const zz = z as Record<string, unknown>;
    if (!STUFEN_KATEGORIEN.includes(zz.kategorie as StufenKategorie)) return fehl('Unbekannte Kategorie einer Stufe.');
    const eintrag: StufenZuordnung = { kategorie: zz.kategorie as StufenKategorie };
    if (zz.quote !== undefined && zz.quote !== null && zz.quote !== '') {
      const q = Number(zz.quote);
      if (!Number.isFinite(q) || q < 0 || q > 100) return fehl('Abschlussquote muss zwischen 0 und 100 liegen.');
      eintrag.quote = Math.round(q * 10) / 10;
    }
    e.stufen[id] = eintrag;
  }

  if (r.herkunftFeld !== undefined && r.herkunftFeld !== null && r.herkunftFeld !== '') {
    if (typeof r.herkunftFeld !== 'string' || !FELD.test(r.herkunftFeld.trim())) return fehl('Name des Herkunfts-Felds ungültig (Buchstaben, Ziffern, _ . -).');
    e.herkunftFeld = r.herkunftFeld.trim();
  }

  for (const [schluessel, max] of [['marketingWerte', GRENZEN.marketingWerte], ['gespraechTypen', GRENZEN.gespraechTypen]] as const) {
    const l = r[schluessel] ?? [];
    if (!Array.isArray(l)) return fehl(`${schluessel} muss eine Liste sein.`);
    if (l.length > max) return fehl(`Höchstens ${max} Einträge in ${schluessel} — nichts gespeichert.`, 413);
    const sauber: string[] = [];
    for (const x of l) {
      if (typeof x !== 'string') return fehl(`Ungültiger Eintrag in ${schluessel}.`);
      const t = x.normalize('NFC').trim();
      if (!t) continue;
      if (t.length > GRENZEN.text) return fehl(`Eintrag in ${schluessel} zu lang (höchstens ${GRENZEN.text} Zeichen) — nichts gespeichert.`, 413);
      if (/[\u0000-\u001f]/.test(t)) return fehl(`Ungültiger Eintrag in ${schluessel}.`);
      if (schluessel === 'gespraechTypen' && !KENNUNG.test(t)) return fehl('Task-Typ-Kennung ungültig.');
      if (!sauber.includes(t)) sauber.push(t);
    }
    e[schluessel] = sauber;
  }

  for (const schluessel of ['newsletterListe', 'anfragenListe'] as const) {
    const n = listenNr(r[schluessel]);
    if (n === null) return fehl('Listen-Kennung muss eine positive ganze Zahl sein.');
    if (n !== undefined) e[schluessel] = n;
  }
  // Anfragen nie auf die Newsletter-Liste (Prüfung 13.11.) — dorthin kommt ein Kontakt nur mit Einwilligung.
  if (e.anfragenListe && e.anfragenListe === e.newsletterListe) return fehl('Die Anfragen-Liste darf nicht die Newsletter-Liste sein — dorthin kommt ein Kontakt nur mit Einwilligung.');

  if (r.crmQuelle !== undefined) {
    if (r.crmQuelle !== 'make' && r.crmQuelle !== 'brevo') return fehl('CRM-Quelle ist „make“ oder „brevo“.');
    e.crmQuelle = r.crmQuelle;
  }
  // Nur lesen (gespeicherter Stand); beim Speichern setzt der Server den Wert neu (einstellungen-server.ts).
  if (e.crmQuelle === 'brevo' && typeof r.crmQuelleSeit === 'string' && r.crmQuelleSeit.length <= 30 && Number.isFinite(Date.parse(r.crmQuelleSeit))) e.crmQuelleSeit = r.crmQuelleSeit;

  const nu = r.nutzer ?? {};
  if (typeof nu !== 'object' || Array.isArray(nu)) return fehl('Nutzer-Zuordnung ungültig.');
  const nuEintraege = Object.entries(nu as Record<string, unknown>);
  if (nuEintraege.length > GRENZEN.nutzer) return fehl(`Höchstens ${GRENZEN.nutzer} Nutzer — nichts gespeichert.`, 413);
  for (const [id, sp] of nuEintraege) {
    if (!KENNUNG.test(id)) return fehl('Brevo-Nutzer-Kennung ungültig.');
    if (typeof sp !== 'string' || !SPEICHER.test(sp)) return fehl('Konto der Nutzer-Zuordnung ungültig.');
    if (konten && !konten.includes(sp)) return fehl('Die Nutzer-Zuordnung nennt ein Konto, das es nicht gibt.');
    e.nutzer[id] = sp;
  }
  if (r.gesellschaft !== undefined && r.gesellschaft !== null && r.gesellschaft !== '' && r.gesellschaft !== 'offen') {
    if (!istGesellschaftId(r.gesellschaft)) return fehl('Gesellschaft für „Projekt starten“ ungültig.');
    e.gesellschaft = r.gesellschaft;
  }
  const auto = automatikPruefen(r, e);
  if (auto) return auto;
  return { ok: true, wert: e };
}

/** Paket E: Schalter, Attribute, Formular-Zuordnung, Abschluss-Stufe — schreibt in `e`, liefert nur einen Fehler. Leeres fällt weg (Stand bleibt). */
function automatikPruefen(r: Record<string, unknown>, e: BrevoEinstellungen): Pruefung | null {
  if (r.automatik !== undefined && r.automatik !== null) {
    if (typeof r.automatik !== 'object' || Array.isArray(r.automatik)) return fehl('Schalter der Automatik ungültig.');
    const an: Partial<Record<Automatik, true>> = {};
    for (const [k, v] of Object.entries(r.automatik as Record<string, unknown>)) {
      if (!AUTOMATIKEN.includes(k as Automatik)) return fehl('Unbekannte Automatik.');
      if (v !== true && v !== false) return fehl('Schalter der Automatik ist an oder aus.');
      if (v) an[k as Automatik] = true;
    }
    if (Object.keys(an).length) e.automatik = an;
  }
  for (const k of ['herkunftAttribut', 'vornameAttribut', 'nachnameAttribut'] as const) {
    const v = r[k];
    if (v === undefined || v === null || v === '') continue;
    if (typeof v !== 'string' || !ATTRIBUT.test(v.trim())) return fehl('Name eines Brevo-Attributs ungültig (Buchstaben, Ziffern, _ — wie in Brevo angelegt).');
    e[k] = v.trim();
  }
  if (r.formulare !== undefined && r.formulare !== null) {
    if (typeof r.formulare !== 'object' || Array.isArray(r.formulare)) return fehl('Zuordnung der Formulare ungültig.');
    const f: Partial<Record<FormularArt, FormularZuordnung>> = {};
    for (const [art, z] of Object.entries(r.formulare as Record<string, unknown>)) {
      if (!FORMULAR_ARTEN.includes(art as FormularArt)) return fehl('Unbekannte Formular-Art.');
      if (!z || typeof z !== 'object' || Array.isArray(z)) return fehl('Zuordnung eines Formulars ungültig.');
      const zz = z as Record<string, unknown>;
      const eintrag: FormularZuordnung = {};
      const n = listenNr(zz.liste);
      if (n === null) return fehl('Listen-Kennung muss eine positive ganze Zahl sein.');
      if (n !== undefined) {
        // Werbung nur mit Einwilligung: in die Newsletter-Liste kommt ein Kontakt NUR über die Einwilligung mit vollem Nachweis (lib/brevo/ausgang.ts).
        if (n === e.newsletterListe) return fehl('Die Liste eines Formulars darf nicht die Newsletter-Liste sein — dorthin kommt ein Kontakt nur mit Einwilligung.');
        eintrag.liste = n;
      }
      if (zz.herkunft !== undefined && zz.herkunft !== null && zz.herkunft !== '') {
        if (typeof zz.herkunft !== 'string') return fehl('Herkunfts-Wert ungültig.');
        const t = zz.herkunft.normalize('NFC').trim();
        if (t.length > GRENZEN.text) return fehl(`Herkunfts-Wert zu lang (höchstens ${GRENZEN.text} Zeichen) — nichts gespeichert.`, 413);
        if (/[\u0000-\u001f]/.test(t)) return fehl('Herkunfts-Wert ungültig.');
        if (t) eintrag.herkunft = t;
      }
      if (Object.keys(eintrag).length) f[art as FormularArt] = eintrag;
    }
    if (Object.keys(f).length) e.formulare = f;
  }
  if (r.abgeschlossenStufe !== undefined && r.abgeschlossenStufe !== null && r.abgeschlossenStufe !== '') {
    if (typeof r.abgeschlossenStufe !== 'string' || !KENNUNG.test(r.abgeschlossenStufe.trim())) return fehl('Stufe für „abgeschlossen“ ungültig.');
    e.abgeschlossenStufe = r.abgeschlossenStufe.trim();
  }
  if (r.newsletterVersand !== undefined && r.newsletterVersand !== null) {
    if (r.newsletterVersand !== true && r.newsletterVersand !== false) return fehl('Schalter „Newsletter über Brevo versenden“ ist an oder aus.');
    if (r.newsletterVersand) e.newsletterVersand = true;
  }
  if (r.aenderungen !== undefined && r.aenderungen !== null) {
    if (typeof r.aenderungen !== 'object' || Array.isArray(r.aenderungen)) return fehl('Schalter der Brevo-Änderungen ungültig.');
    const an: Partial<Record<BrevoAenderung, true>> = {};
    for (const [k, v] of Object.entries(r.aenderungen as Record<string, unknown>)) {
      if (!BREVO_AENDERUNGEN.includes(k as BrevoAenderung)) return fehl('Unbekannte Brevo-Änderung.');
      if (v !== true && v !== false) return fehl('Schalter einer Brevo-Änderung ist an oder aus.');
      if (v) an[k as BrevoAenderung] = true;
    }
    if (Object.keys(an).length) e.aenderungen = an;
  }
  for (const k of ['gewonnenAttribut', 'gewonnenDatumAttribut'] as const) {
    const v = r[k];
    if (v === undefined || v === null || v === '') continue;
    if (typeof v !== 'string' || !ATTRIBUT.test(v.trim())) return fehl('Name eines Brevo-Attributs ungültig (Buchstaben, Ziffern, _ — wie in Brevo angelegt).');
    e[k] = v.trim();
  }
  return leadPlanPruefen(r, e);
}

/** Homepage-Leads (15.11.): abweichende Attributnamen, Auswahl-Werte und Listen — schreibt in `e`, liefert nur einen Fehler. Leeres fällt weg. */
function leadPlanPruefen(r: Record<string, unknown>, e: BrevoEinstellungen): Pruefung | null {
  for (const [feld, erlaubt, was] of [['leadFelder', LEAD_FELD_SCHLUESSEL, 'Feld'], ['leadWerte', LEAD_WERT_SCHLUESSEL, 'Wert']] as const) {
    const v = r[feld];
    if (v === undefined || v === null) continue;
    if (typeof v !== 'object' || Array.isArray(v)) return fehl('Zuordnung der Lead-Felder ungültig.');
    const sauber: Record<string, string> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (!erlaubt.includes(k)) return fehl(`Unbekanntes Lead-${was} in der Zuordnung.`);
      if (x === undefined || x === null || x === '') continue;
      if (typeof x !== 'string') return fehl('Zuordnung der Lead-Felder ungültig.');
      const t = x.normalize('NFC').trim();
      if (t.length > GRENZEN.text) return fehl(`Eintrag der Lead-Zuordnung zu lang (höchstens ${GRENZEN.text} Zeichen) — nichts gespeichert.`, 413);
      // Attributnamen wie in Brevo (dort gibt es auch `DOUBLE_OPT-IN`); Werte: eine Zeile ohne Steuerzeichen.
      if (feld === 'leadFelder' ? !/^[A-Za-z][A-Za-z0-9_-]{0,59}$/.test(t) : /[\u0000-\u001f]/.test(t)) return fehl('Eintrag der Lead-Zuordnung ungültig.');
      if (t) sauber[k] = t;
    }
    if (Object.keys(sauber).length) e[feld] = sauber;
  }
  if (r.leadListen !== undefined && r.leadListen !== null) {
    if (typeof r.leadListen !== 'object' || Array.isArray(r.leadListen)) return fehl('Listen der Homepage-Leads ungültig.');
    const l: { events?: number; kunden?: number } = {};
    for (const [k, x] of Object.entries(r.leadListen as Record<string, unknown>)) {
      if (k !== 'events' && k !== 'kunden') return fehl('Unbekannte Liste der Homepage-Leads.');
      const n = listenNr(x);
      if (n === null) return fehl('Listen-Kennung muss eine positive ganze Zahl sein.');
      if (n === undefined) continue;
      if (n === e.newsletterListe) return fehl('Eine Liste der Homepage-Leads darf nicht die Newsletter-Liste sein — dorthin kommt ein Kontakt nur mit Einwilligung.');
      l[k] = n;
    }
    if (Object.keys(l).length) e.leadListen = l;
  }
  return null;
}

/** Ist eine Brevo-Änderung (P5) eingeschaltet? Vorgabe aus. */
export const aenderungAn = (e: BrevoEinstellungen, a: BrevoAenderung): boolean => e.aenderungen?.[a] === true;
/** Die wirksamen Attributnamen für „gewonnen“ (Einstellung, sonst Annahme-Vorgabe). */
export const gewonnenAttribute = (e: BrevoEinstellungen): { status: string; datum: string } => ({
  status: e.gewonnenAttribut ?? GEWONNEN_ATTRIBUT_VORGABE, datum: e.gewonnenDatumAttribut ?? GEWONNEN_DATUM_VORGABE,
});

/** Newsletter über Brevo versenden (14.11.)? Vorgabe aus. */
export const newsletterVersandAn = (e: BrevoEinstellungen): boolean => e.newsletterVersand === true;

/** Ist eine Automatik eingeschaltet? */
export const automatikAn = (e: BrevoEinstellungen, a: Automatik): boolean => e.automatik?.[a] === true;

/** Einen gespeicherten (evtl. älteren oder beschädigten) Bestand lesen — Unbekanntes fällt auf die Vorgabe zurück. */
export function einstellungenLesen(roh: unknown): BrevoEinstellungen {
  const p = einstellungenPruefen(roh);
  return p.ok ? p.wert : einstellungenLeer();
}

/** Die wirksame Quote einer Brevo-Stufe in Prozent (Zuordnung, sonst Vorgabe der Kategorie); unbekannte Stufe → null. */
export function quoteVon(e: BrevoEinstellungen, stufe: string): number | null {
  const z = e.stufen[stufe];
  if (!z) return null;
  return z.quote ?? QUOTE_VORGABE[z.kategorie];
}

/** Gibt es mindestens eine Stufe dieser Kategorie? */
export const hatKategorie = (e: BrevoEinstellungen, k: StufenKategorie): boolean => Object.values(e.stufen).some(z => z.kategorie === k);

/** Konto gelöscht: Zuordnungen „Brevo-Nutzer → dieses Konto“ fallen weg (Konto löschen, lib/datenschutz/konto-daten.ts). Rein. */
export function einstellungenOhneKonto(e: BrevoEinstellungen, speicher: string): { neu: BrevoEinstellungen; n: number } {
  const bleibt = Object.entries(e.nutzer).filter(([, sp]) => sp !== speicher);
  const n = Object.keys(e.nutzer).length - bleibt.length;
  return { neu: n ? { ...e, nutzer: Object.fromEntries(bleibt) } : e, n };
}

/**
 * Rein (Prüfung 13.11., B7): gilt für eine Netzwerken-Erfassung „läuft jetzt in Brevo“? `seit` aus `brevoAktivSeit` — `null` = Brevo führt nicht
 * (nie gesperrt), `''` = Zeitpunkt unbekannt (Altbestand: immer gesperrt). Sonst gesperrt, außer die Erfassung entstand VOR dem Umschalten.
 */
export function erfassungInBrevo(erfasstAm: string, seit: string | null): boolean {
  if (seit === null) return false;
  const s = Date.parse(seit), e = Date.parse(erfasstAm);
  return !(Number.isFinite(s) && Number.isFinite(e) && e < s);
}
