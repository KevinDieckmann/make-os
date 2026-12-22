// ─── Datenschutz-Einrichtung der Instanz (05.10., Paket „DSGVO-Grundlagen im Code“) — rein, client-sicher, getestet ──
// Kevin 05.10.: „Die Software muss auf allen Standards der DSGVO sein, damit wir auch Kundendaten aufnehmen können.“
// EINE Quelle für das, was bisher fest im Code stand oder fehlte:
//   · Verantwortlicher (Art. 13 Abs. 1 lit. a, Art. 30 Abs. 1 lit. a): Name/Firma, Anschrift, Kontakt-Mail, optional Telefon,
//     Vertretung, Datenschutzbeauftragter. Gepflegt unter System › Datenschutz NUR vom Inhaber, serverseitig im Bestand
//     `datenschutz-einrichtung` (lib/datenschutz/einrichtung-server.ts). Rückfall: Umgebungsvariablen
//     (`MAKE_OS_VERANTWORTLICHER_*`, `MAKE_OS_DSB_*`). Steht nichts da, zeigen Auskunft, Verzeichnis und Selbstprüfung
//     deutlich `VERANTWORTLICHER_FEHLT` — nie ein Name aus dem Code (Plattform-Regel: Instanz-fähig, repo-sauber).
//   · Empfänger und Auftragsverarbeiter (Art. 28, 30 Abs. 1 lit. d/e, 44 ff.): Vorgabe-Liste (`EMPFAENGER_START`), danach
//     bearbeitbar; je Eintrag Rolle, Zweck, Datenkategorien, Drittland + Garantie, AVV-Status (offen / bestätigt am + Unterlage).
//     Speist das Verzeichnis (Export), die Auskunft (Art. 15 Abs. 1 lit. c) und die Selbstprüfung.
// Hinweis, keine Rechtsberatung — die Startwerte einmal anwaltlich gegenlesen.

/** Name des Bestands (Server, verschlüsselt wie jeder Bestand). */
export const EINRICHTUNG_SPEICHER = 'datenschutz-einrichtung';

export interface Datenschutzbeauftragter { name?: string; mail?: string }
export interface Verantwortlicher {
  /** Name bzw. Firma (mit Rechtsform). */
  name: string;
  /** Postanschrift (eine Zeile oder mehrere, Zeilenumbruch erlaubt). */
  anschrift: string;
  /** Kontakt für Datenschutzanfragen. */
  mail: string;
  telefon?: string;
  /** Vertretungsberechtigte Person(en), z. B. Geschäftsführung. */
  vertretung?: string;
  dsb?: Datenschutzbeauftragter;
  /** Adresse des Datenschutzhinweises (z. B. „example.de/datenschutz“) — steht in der Danke-Mail (Art. 13). Ohne: Standard der Instanz. */
  seite?: string;
  /**
   * Zuständige Datenschutz-Aufsichtsbehörde (optional, 05.10. „Betroffenenrechte v2“) — steht in jeder Auskunft nach Art. 15 Abs. 1 lit. f
   * neben dem allgemeinen Hinweis auf das Beschwerderecht (Art. 77). Ohne Eintrag nur der allgemeine Hinweis.
   */
  aufsicht?: string;
  /** Wann/wer zuletzt geändert (setzt nur der Server). */
  geaendert?: string;
  von?: string;
}

export type EmpfaengerRolle = 'auftragsverarbeiter' | 'eigener-verantwortlicher' | 'gemeinsam' | 'empfaenger';
export const ROLLEN: { id: EmpfaengerRolle; label: string }[] = [
  { id: 'auftragsverarbeiter', label: 'Auftragsverarbeiter (Art. 28)' },
  { id: 'eigener-verantwortlicher', label: 'eigener Verantwortlicher' },
  { id: 'gemeinsam', label: 'gemeinsam Verantwortliche (Art. 26)' },
  { id: 'empfaenger', label: 'Empfänger (Übermittlung)' },
];
/** Garantie für eine Übermittlung in ein Drittland (Kap. V DSGVO). `eu` = kein Drittland (EU/EWR). */
export type Garantie = 'eu' | 'angemessenheit' | 'dpf' | 'scc' | 'dpf-scc' | 'pruefen' | 'keine';
export const GARANTIEN: { id: Garantie; label: string }[] = [
  { id: 'eu', label: 'kein Drittland (EU/EWR)' },
  { id: 'angemessenheit', label: 'Angemessenheitsbeschluss (Art. 45)' },
  { id: 'dpf', label: 'EU-US Data Privacy Framework' },
  { id: 'scc', label: 'Standardvertragsklauseln (Art. 46)' },
  { id: 'dpf-scc', label: 'Data Privacy Framework + Standardvertragsklauseln' },
  { id: 'pruefen', label: 'zu prüfen (nicht belegt)' },
  { id: 'keine', label: 'keine Garantie' },
];
export type AvvStatus = 'offen' | 'bestaetigt' | 'nicht-noetig';
export interface AvvNachweis {
  status: AvvStatus;
  /** Tag der Bestätigung (JJJJ-MM-TT) — Pflicht bei `bestaetigt`. */
  am?: string;
  /** Wo der Nachweis liegt: Dateiname, Ablage-Kennung oder Link. */
  unterlage?: string;
}
export interface Empfaenger {
  id: string;
  name: string;
  rolle: EmpfaengerRolle;
  zweck: string;
  /** Datenkategorien, die dort ankommen. */
  daten: string;
  /** Drittland (leer = EU/EWR). */
  drittland: string;
  garantie: Garantie;
  avv: AvvNachweis;
  notiz?: string;
  /** Kommen dort Daten Dritter (Kontakte, Gäste, Absender) an? → steht in der Auskunft nach Art. 15 Abs. 1 lit. c. */
  dritte: boolean;
  /** Nicht (mehr) in Gebrauch — bleibt als Nachweis sichtbar, zählt nicht in die Selbstprüfung und nicht in die Auskunft. */
  archiviert?: boolean;
  /** Aus der Vorgabe-Liste (Startwert). */
  start?: boolean;
  geaendert?: string;
}

export interface DatenschutzEinrichtung {
  verantwortlicher?: Verantwortlicher;
  /**
   * Vorlage der Information nach Art. 14 (05.10., optional): Betreff und Text mit Platzhaltern (`ART14_PLATZHALTER`, lib/datenschutz/art14.ts).
   * Fehlt das Feld, gilt die Vorlage aus dem Code (`ART14_STANDARD`). Schreibt nur der Inhaber.
   */
  art14?: { betreff: string; text: string; geaendert?: string; von?: string };
  /** Fehlt das Feld, gilt die Vorgabe-Liste (`EMPFAENGER_START`); eine leere Liste ist eine bewusste Entscheidung. */
  empfaenger?: Empfaenger[];
}

// ── Verantwortlicher ────────────────────────────────────────────────────────

/** Was Auskunft, Verzeichnis und Selbstprüfung zeigen, solange niemand eingetragen ist. */
export const VERANTWORTLICHER_FEHLT = 'Verantwortlicher fehlt — unter Einstellungen › Datenschutz eintragen';
/**
 * Platzhalter im Verzeichnis (Feld `verantwortlich` einer Verarbeitung): „wie in der Einrichtung“. So steht der Name an EINER
 * Stelle; Anzeige und Export lösen ihn mit `verantwortlichAufloesen` auf. Von Hand Eingetragenes bleibt, wie es ist.
 */
export const VERANTWORTLICH_EINRICHTUNG = 'laut Einrichtung (System › Datenschutz)';

const MAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,180}\.[a-z]{2,}$/i;
const PFLICHT: (keyof Pick<Verantwortlicher, 'name' | 'anschrift' | 'mail'>)[] = ['name', 'anschrift', 'mail'];
const PFLICHT_LABEL: Record<(typeof PFLICHT)[number], string> = { name: 'Name/Firma', anschrift: 'Anschrift', mail: 'Kontakt-Mail' };

const zeile = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u0009\u000B-\u001F]/g, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, n + 1);
const mehrzeilig = (v: unknown, n: number) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F]/g, ' ').split('\n').map(z => z.replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n').slice(0, n + 1);

/** Welche Pflichtangaben fehlen (leer = vollständig). */
export function verantwortlicherLuecken(v: Partial<Verantwortlicher> | null | undefined): string[] {
  if (!v) return PFLICHT.map(k => PFLICHT_LABEL[k]);
  return PFLICHT.filter(k => !String(v[k] ?? '').trim()).map(k => PFLICHT_LABEL[k]);
}

/** Eingabe prüfen und säubern (Server und Formular). Leere optionale Felder fallen weg. */
export function verantwortlicherPruefen(roh: unknown): { ok: true; v: Verantwortlicher } | { ok: false; fehler: string } {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return { ok: false, fehler: 'Verantwortlicher: Objekt erwartet.' };
  const r = roh as Record<string, unknown>;
  const name = zeile(r.name, 200), anschrift = mehrzeilig(r.anschrift, 300), mail = zeile(r.mail, 160).toLowerCase();
  const telefon = zeile(r.telefon, 40), vertretung = zeile(r.vertretung, 200), seite = zeile(r.seite, 200).replace(/^https?:\/\//i, ''), aufsicht = mehrzeilig(r.aufsicht, 300);
  if (seite && (seite.length > 200 || /\s/.test(seite) || !/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(seite))) return { ok: false, fehler: 'Datenschutzhinweis: eine Adresse wie „example.de/datenschutz“.' };
  const d = r.dsb && typeof r.dsb === 'object' ? r.dsb as Record<string, unknown> : {};
  const dsbName = zeile(d.name, 200), dsbMail = zeile(d.mail, 160).toLowerCase();
  if (aufsicht.length > 300) return { ok: false, fehler: 'Aufsichtsbehörde: höchstens 300 Zeichen.' };
  if (name.length > 200 || anschrift.length > 300 || mail.length > 160 || telefon.length > 40 || vertretung.length > 200 || dsbName.length > 200 || dsbMail.length > 160) return { ok: false, fehler: 'Eine Angabe ist zu lang (Name 200, Anschrift 300, Mail 160, Telefon 40 Zeichen).' };
  const luecken = verantwortlicherLuecken({ name, anschrift, mail });
  if (luecken.length) return { ok: false, fehler: `Es fehlt: ${luecken.join(', ')}.` };
  if (!MAIL.test(mail)) return { ok: false, fehler: 'Die Kontakt-Mail sieht nicht wie eine Adresse aus.' };
  if (dsbMail && !MAIL.test(dsbMail)) return { ok: false, fehler: 'Die Mail des Datenschutzbeauftragten sieht nicht wie eine Adresse aus.' };
  if (telefon && !/^[+\d][\d\s/()-]{3,39}$/.test(telefon)) return { ok: false, fehler: 'Telefon: nur Ziffern, Leerzeichen, +, /, ( ) und -.' };
  const dsb = dsbName || dsbMail ? { ...(dsbName ? { name: dsbName } : {}), ...(dsbMail ? { mail: dsbMail } : {}) } : undefined;
  return { ok: true, v: { name, anschrift, mail, ...(telefon ? { telefon } : {}), ...(vertretung ? { vertretung } : {}), ...(dsb ? { dsb } : {}), ...(seite ? { seite } : {}), ...(aufsicht ? { aufsicht } : {}) } };
}

/** Rückfall aus der Umgebung (Instanz ohne Einrichtung, z. B. Kunden-Instanz per Deploy) — nur, wenn die Pflichtangaben da sind. */
export function verantwortlicherAusUmgebung(env: Record<string, string | undefined> = process.env): Verantwortlicher | null {
  const r = verantwortlicherPruefen({
    name: env.MAKE_OS_VERANTWORTLICHER_NAME, anschrift: (env.MAKE_OS_VERANTWORTLICHER_ANSCHRIFT ?? '').replace(/\\n/g, '\n'), mail: env.MAKE_OS_VERANTWORTLICHER_MAIL,
    telefon: env.MAKE_OS_VERANTWORTLICHER_TELEFON, vertretung: env.MAKE_OS_VERANTWORTLICHER_VERTRETUNG, seite: env.MAKE_OS_VERANTWORTLICHER_SEITE,
    aufsicht: (env.MAKE_OS_AUFSICHTSBEHOERDE ?? '').replace(/\\n/g, '\n'),
    dsb: { name: env.MAKE_OS_DSB_NAME, mail: env.MAKE_OS_DSB_MAIL },
  });
  return r.ok ? r.v : null;
}

export interface VerantwortlicherWirksam { v: Verantwortlicher | null; quelle: 'einrichtung' | 'umgebung' | null; luecken: string[] }
/** Der wirksame Verantwortliche: Einrichtung (vollständig) → Umgebung → keiner. */
export function verantwortlicherWirksam(e: DatenschutzEinrichtung | null | undefined, env: Record<string, string | undefined> = process.env): VerantwortlicherWirksam {
  const eigen = e?.verantwortlicher;
  if (eigen && !verantwortlicherLuecken(eigen).length) return { v: eigen, quelle: 'einrichtung', luecken: [] };
  const u = verantwortlicherAusUmgebung(env);
  if (u) return { v: u, quelle: 'umgebung', luecken: [] };
  return { v: null, quelle: null, luecken: verantwortlicherLuecken(eigen) };
}

/** Eine Zeile für Verzeichnis, Hinweise und Auskunft: „Name, Anschrift (einzeilig), Mail“. */
export function verantwortlicherText(v: Verantwortlicher | null | undefined): string {
  if (!v) return VERANTWORTLICHER_FEHLT;
  return [v.name, v.anschrift.replace(/\n/g, ', '), v.mail].filter(Boolean).join(', ');
}

/** Das Feld `verantwortlich` einer Verarbeitung zur Anzeige: Platzhalter → Einrichtung (oder „fehlt“), sonst wie eingetragen. */
export function verantwortlichAufloesen(feld: string | undefined, v: Verantwortlicher | null | undefined): string {
  const f = (feld ?? '').trim();
  return !f || f === VERANTWORTLICH_EINRICHTUNG ? verantwortlicherText(v) : f;
}

/** Für die Auskunft nach Art. 15 (Datei an die Person): die Angaben — oder ein deutlicher Vermerk, dass sie fehlen. */
export function verantwortlicherAuskunft(v: Verantwortlicher | null | undefined): Record<string, unknown> {
  if (!v) return { fehlt: true, hinweis: VERANTWORTLICHER_FEHLT };
  return {
    name: v.name, anschrift: v.anschrift, kontakt: v.mail, ...(v.telefon ? { telefon: v.telefon } : {}), ...(v.vertretung ? { vertretung: v.vertretung } : {}),
    ...(v.dsb?.name || v.dsb?.mail ? { datenschutzbeauftragter: { ...(v.dsb.name ? { name: v.dsb.name } : {}), ...(v.dsb.mail ? { kontakt: v.dsb.mail } : {}) } } : {}),
  };
}

// ── Empfänger und Auftragsverarbeiter ───────────────────────────────────────

const start = (e: Omit<Empfaenger, 'start' | 'avv'> & { avv?: AvvNachweis }): Empfaenger => ({ ...e, avv: e.avv ?? { status: 'offen' }, start: true });

/** Anthropic (09.10. korrigiert): Drittland und Notiz der Vorgabe — die alten Fassungen stehen in `ALTE_EMPFAENGER_FASSUNGEN`. */
export const ANTHROPIC_DRITTLAND = 'USA (Anthropic PBC); Vertragspartner in der EU: Anthropic Ireland, Ltd.';
export const ANTHROPIC_NOTIZ = 'Data Processing Addendum der kommerziellen Bedingungen (API) mit Standardvertragsklauseln (Modul 2/3) — gilt automatisch; Anthropic ist nicht im EU-US Data Privacy Framework (Liste abgefragt 08.10.2026). Annahme mit Tag und Unterlage hier bestätigen. Für Gesundheit, Privat-Finanzen und Familie: Claude über Google Vertex in der EU (Eintrag „Google Cloud Vertex AI“).';

/**
 * Hetzner (09.10., Nachzug Medien): der Object Storage für Fotos und Videos (lib/medien/speicher-s3.ts) ist ein eigenes Produkt beim selben
 * Auftragsverarbeiter — Zweck, Daten und Notiz nennen ihn; die alten Fassungen stehen in `ALTE_EMPFAENGER_FASSUNGEN`.
 */
export const HETZNER_ZWECK = 'Betrieb des Servers in Deutschland, nächtliche Sicherungen, Server-Abbilder; Object Storage für Fotos und Videos (Medien), sobald eingerichtet';
export const HETZNER_DATEN = 'alle Bestände der Instanz (auf der Platte verschlüsselt), Sicherungen (verschlüsselt), Server-Protokolle (IP-Adressen); Object Storage (Medien): Fotos, Videos, Lizenz-Nachweise und Unterschriften nur als Chiffrat unter zufälligen Namen — ohne Dateinamen, ohne Metadaten, Schlüssel bleiben auf dem Server';
export const HETZNER_NOTIZ = 'AVV in der Hetzner-Konsole abschließen und als PDF ablegen — prüfen, dass er auch den Object Storage (Medien; Standort Nürnberg bzw. Falkenstein) abdeckt.';

/** Brevo (13.11.): Zweck und Daten seit Paket C („Deal gewonnen“) — die Fassung von Paket A steht in `ALTE_EMPFAENGER_FASSUNGEN`. */
const BREVO_ZWECK_ALT = 'CRM der Kundengewinnung (Kontakte, Deals, Aufgaben, Kampagnen) — MAKE OS holt stündlich nur Kennzahlen (Summen je Tag) über die API';
const BREVO_ZWECK_C = 'CRM der Kundengewinnung (Kontakte, Deals, Aufgaben, Kampagnen) — MAKE OS holt stündlich Kennzahlen (Summen je Tag) und je gewonnenem Deal Firma und Ansprechpartner über die API (Karte „Neuer Kunde: Projekt starten“)';
const BREVO_DATEN_ALT = 'In Brevo: Kontakte (Name, E-Mail, Telefon, Firma), Deals, Aufgaben, Kampagnen samt Öffnungen/Abmeldungen. An MAKE OS: nur Zahlen, Kennungen und Bezeichnungen der Pipelines/Stufen — keine Personen';
const BREVO_DATEN_C = 'In Brevo: Kontakte (Name, E-Mail, Telefon, Firma), Deals, Aufgaben, Kampagnen samt Öffnungen/Abmeldungen. An MAKE OS: Zahlen, Kennungen und Bezeichnungen der Pipelines/Stufen; je gewonnenem Deal Deal-Name, Betrag, Firma und ein Ansprechpartner (Name, E-Mail, Telefon, Position). Nach Brevo (nur wenn eingeschaltet): eine Notiz am Deal ohne Personendaten';
// Paket E (13.11.): Automatik MAKE OS → Brevo (nur mit Schaltern der Instanz) — Kontakte aus Formularen, Ereignisse, Notiz/Stufe bei Abschluss.
const BREVO_ZWECK_E = 'CRM der Kundengewinnung (Kontakte, Deals, Aufgaben, Kampagnen). MAKE OS holt stündlich Kennzahlen und je gewonnenem Deal Firma und Ansprechpartner (Karte „Projekt starten“); wenn eingeschaltet, legt MAKE OS Personen aus eigenen Formularen, Checks und Buchungen als Kontakt an und meldet Ereignisse (Ergebnis verschickt, Termin gebucht) und Projekt-Abschlüsse am Deal';
const BREVO_DATEN_E = 'In Brevo: Kontakte (Name, E-Mail, Telefon, Firma), Deals, Aufgaben, Kampagnen samt Öffnungen/Abmeldungen. An MAKE OS: Zahlen, Stufen, je gewonnenem Deal Name, Betrag, Firma, ein Ansprechpartner. Nach Brevo (nur wenn eingeschaltet): E-Mail, Name, Herkunft und Liste (Newsletter nur mit Einwilligung), Ereignisse mit Check-Art, Datum, Link-Art (nie Antworten oder Ergebnisse), Notiz/Stufe am Deal';
// 13.11. „Inhalte bleiben in MAKE OS“: Newsletter-Ausgaben gehen auf Klick als Kampagnen-ENTWURF nach Brevo.
const BREVO_ZWECK_G = 'CRM der Kundengewinnung (Kontakte, Deals, Aufgaben) und Versand der Newsletter. MAKE OS holt Kennzahlen und je gewonnenem Deal Firma und Ansprechpartner; wenn eingeschaltet, legt es Personen aus eigenen Formularen, Checks und Buchungen als Kontakt an, meldet Ereignisse und Projekt-Abschlüsse am Deal und legt Newsletter-Ausgaben auf Klick als Kampagnen-Entwurf an (versendet wird nur in Brevo)';
const BREVO_DATEN_G = 'In Brevo: Kontakte (Name, E-Mail, Telefon, Firma), Deals, Aufgaben, Kampagnen samt Öffnungen/Abmeldungen. An MAKE OS: Zahlen, Stufen, je gewonnenem Deal Name, Betrag, Firma, ein Ansprechpartner. Nach Brevo (nur wenn eingeschaltet): E-Mail, Name, Herkunft, Liste, Ereignisse (nie Antworten/Ergebnisse), Notiz/Stufe am Deal; Newsletter-Text (Titel, Text, Links) als Kampagnen-Entwurf';
// 13.11. spät (Kevin: „Brevo ist nur noch Versand über die Schnittstelle“): Mails aus Brevo-Vorlagen an EINEN Kontakt — per Klick, Bestätigungen,
// die die Person selbst auslöst (Double-Opt-in, Termin), automatisch. Eigenständig (Zweck/Daten ≤ 400 Zeichen, `empfaengerPruefen`).
const BREVO_ZWECK = 'Kundengewinnung (Kontakte, Deals) und E-Mail-Versand. MAKE OS holt Kennzahlen und gewonnene Deals; wenn eingeschaltet, legt es Personen aus eigenen Formularen, Checks und Buchungen als Kontakt an, meldet Ereignisse und Abschlüsse am Deal, legt Newsletter-Entwürfe an und sendet E-Mails aus Brevo-Vorlagen an einen Kontakt (per Klick; Bestätigungen, die die Person selbst auslöst, automatisch)';
const BREVO_DATEN = 'In Brevo: Kontakte (Name, E-Mail, Telefon, Firma), Deals, Kampagnen-Ereignisse, Mail-Vorlagen. An MAKE OS: Zahlen, Stufen, gewonnene Deals (Name, Betrag, Firma, ein Ansprechpartner), Vorlagen-Angaben (nie Text), messageId je Mail. Nach Brevo (wenn eingeschaltet): E-Mail, Name, Herkunft, Liste, Ereignisse, Notiz/Stufe am Deal, Newsletter-Entwurf; je Vorlagen-Mail Empfänger, Platzhalter-Werte';

/**
 * Vorgabe-Liste (Startwerte) — so, wie MAKE OS heute Dienste anbindet. Jede Instanz pflegt danach ihre eigene Liste
 * (bearbeiten, archivieren = nicht in Gebrauch, löschen). AVV-Status startet immer „offen“: bestätigt wird von Hand mit Tag
 * und Unterlage. Hinweis, keine Rechtsberatung — Rollen und Garantien einmal anwaltlich gegenlesen.
 */
export const EMPFAENGER_START: readonly Empfaenger[] = [
  start({ id: 'hetzner', name: 'Hetzner (Hosting)', rolle: 'auftragsverarbeiter', zweck: HETZNER_ZWECK, daten: HETZNER_DATEN, drittland: '', garantie: 'eu', dritte: true, notiz: HETZNER_NOTIZ }),
  start({ id: 'google-workspace', name: 'Google Workspace (Kalender, Gmail)', rolle: 'auftragsverarbeiter', zweck: 'Business-Kalender und E-Mail-Postfach, Abgleich mit MAKE OS', daten: 'Termine samt Teilnehmer-Adressen, E-Mails (Absender, Empfänger, Text), Zugriffstoken', drittland: 'USA (Konzern, Unterauftragsverarbeiter)', garantie: 'dpf-scc', dritte: true, notiz: 'Datenverarbeitungszusatz (Cloud Data Processing Addendum) in der Admin-Konsole bestätigen.' }),
  start({ id: 'microsoft-365', name: 'Microsoft 365 (Postfach, Kalender)', rolle: 'auftragsverarbeiter', zweck: 'Postfach und Firmenkalender (Zulieferung über den Rechner des Inhabers bzw. Graph)', daten: 'E-Mails (Absender, Betreff, Vorschau), Termine samt Teilnehmern', drittland: 'USA (Konzern, Unterauftragsverarbeiter)', garantie: 'dpf-scc', dritte: true, archiviert: true, notiz: 'Nicht in Gebrauch, solange kein Microsoft-Konto angebunden ist (seit Inbox 2 kein Outlook-Weg). Wird es angebunden: „Zurückholen“ und den Data Protection Addendum (DPA) des Microsoft-Kundenvertrags ablegen.' }),
  start({ id: 'apple-icloud', name: 'Apple iCloud (Kalender, Erinnerungen, Kontakte)', rolle: 'auftragsverarbeiter', zweck: 'Privat- und Altkalender, Erinnerungen, Adressbuch (Abgleich alle 5 Minuten)', daten: 'Termine samt Teilnehmern, Erinnerungen, Kontakte des Adressbuchs', drittland: 'USA (Konzern)', garantie: 'dpf', dritte: true, notiz: 'Für private iCloud-Konten bietet Apple keinen AVV an — Geschäftsdaten möglichst über Google Workspace bzw. Microsoft 365 führen; Entscheidung hier vermerken.' }),
  // Inbox 2 (06.10.): eigene Postfächer per IMAP/SMTP.
  start({ id: 'ionos', name: 'IONOS (E-Mail-Postfach)', rolle: 'auftragsverarbeiter', zweck: 'E-Mail-Postfach einer Gesellschaft bzw. Person — MAKE OS holt die Post per IMAP ab und sendet Antworten per SMTP (nur auf Klick)', daten: 'E-Mails (Absender, Empfänger, Betreff, Text, Anhänge), Zugangsdaten des Postfachs', drittland: '', garantie: 'eu', dritte: true, notiz: 'AVV im IONOS-Kundenbereich abschließen und als PDF ablegen.' }),
  start({ id: 'apple-icloud-mail', name: 'Apple iCloud Mail', rolle: 'auftragsverarbeiter', zweck: 'Privates E-Mail-Postfach — MAKE OS holt die Post per IMAP ab (App-spezifisches Passwort) und sendet Antworten 1:1 per SMTP (nur auf Klick)', daten: 'E-Mails (Absender, Empfänger, Betreff, Text, Anhänge)', drittland: 'USA (Konzern)', garantie: 'dpf', dritte: true, notiz: 'Für private iCloud-Konten bietet Apple keinen AVV an — nur private Post über iCloud führen; Entscheidung hier vermerken.' }),
  // Korrigiert 09.10. (Kevin 08.10.: „Register korrigieren (SCC statt DPF)“): Anthropic ist nicht im EU-US Data Privacy Framework (Liste
  // abgefragt 08.10.2026); das Data Processing Addendum mit Standardvertragsklauseln gilt automatisch, Vertragspartner in der EU ist
  // Anthropic Ireland (research/agenten/MODELLE.md 2.1, A4–A7). Gespeicherte, unveränderte Altfassungen hebt `empfaengerHeben`.
  start({ id: 'anthropic', name: 'Anthropic (KI, Manni)', rolle: 'auftragsverarbeiter', zweck: 'KI-Auswertung und Entwürfe (Manni, Heads, automatische Läufe) — nur gekapselte Arbeitsfelder', daten: 'Ausschnitte aus Aufgaben, Kalender, CRM-Arbeitsfeldern, Mails (nie private Notizen, nie gesperrte Personen, IBAN maskiert)', drittland: ANTHROPIC_DRITTLAND, garantie: 'scc', dritte: true, notiz: ANTHROPIC_NOTIZ }),
  // Anbieter-Tor (09.10., Paket 6a): archiviert („nicht in Gebrauch“), bis der Zugang eingerichtet und der AVV abgelegt ist — dann
  // „Zurückholen“ und AVV bestätigen (das Tor lässt neue Anbieter erst mit bestätigtem AVV durch). UPDATES.md 09.10. › KI-Anbieter.
  start({ id: 'google-vertex', name: 'Google Cloud Vertex AI (Claude in der EU, Bilder, Video, Tiefenbericht)', rolle: 'auftragsverarbeiter', zweck: 'KI über das eigene Google-Cloud-Projekt (Dienstkonto): Claude in der EU-Region für Gesundheit, Privat-Finanzen und Familie; Bilder, Video und Tiefenberichte nur auf Klick bzw. im Budget', daten: 'Claude in der EU: dieselben gekapselten Ausschnitte wie bei Anthropic, auch Gesundheitswerte der Person selbst (nur mit Einwilligung und nur mit bestätigter Zero Data Retention); Bilder/Video/Tiefenbericht: nur Motiv- bzw. Themenbeschreibungen ohne Personendaten', drittland: 'Claude: keines (Region EU); Bilder/Tiefenbericht: global, Video: USA (Google LLC)', garantie: 'dpf-scc', dritte: true, archiviert: true, notiz: 'Cloud Data Processing Addendum in der Google-Cloud-Konsole annehmen und ablegen; Zero Data Retention für Vertex beantragen und den 24-Stunden-Cache abschalten (MODELLE.md 4.7). Erst dann „Zurückholen“ und AVV bestätigen.' }),
  start({ id: 'mistral', name: 'Mistral AI (Voxtral, Transkription)', rolle: 'auftragsverarbeiter', zweck: 'Sprachaufnahmen in Text umwandeln (Transkription in der EU) — erst nach dem deutschen Vergleichstest und nur auf Schalter', daten: 'Sprachaufnahmen (Stimme der aufgenommenen Personen) und der erkannte Text', drittland: '', garantie: 'eu', dritte: true, archiviert: true, notiz: 'Data Processing Addendum von Mistral annehmen und ablegen; im Admin-Panel das Training mit Ein- und Ausgaben ABSCHALTEN (Opt-out) und Zero Data Retention beantragen — vorher keine echten Aufnahmen. Erst dann „Zurückholen“ und AVV bestätigen.' }),
  start({ id: 'azure-speech', name: 'Microsoft Azure Speech (Mannis Stimme)', rolle: 'auftragsverarbeiter', zweck: 'Sprachausgabe: Manni liest seine Antworten im Bereich Business mit einer Server-Stimme vor — nur wenn eingerichtet; im Bereich Privat bleibt die Stimme des Geräts', daten: 'Der vorzulesende Satz von Manni (Text, der Namen von Kontakten oder Firmen enthalten kann) — kein Ton, keine Kennung der Person, kein Verlauf', drittland: '', garantie: 'eu', dritte: true, archiviert: true, notiz: 'Region Germany West Central wählen; Datenschutz-Nachtrag (DPA) von Microsoft annehmen und ablegen, dann „Zurückholen“ und AVV bestätigen. Eine Monatsgrenze in Zeichen hält die Kosten im Rahmen.' }),
  start({ id: 'telegram', name: 'Telegram (Hinweise aufs Telefon)', rolle: 'eigener-verantwortlicher', zweck: 'Neutrale Hinweise an die Personen des Haushalts („Eine Vertragsfrist naht — Details in MAKE OS“)', daten: 'Chat-Kennung der Person, neutrale Hinweistexte ohne Namen Dritter', drittland: 'außerhalb der EU', garantie: 'keine', dritte: false, avv: { status: 'nicht-noetig' }, archiviert: true, notiz: 'Nicht in Gebrauch (08.10.: Manni meldet sich künftig über eine eigene WhatsApp-Business-Nummer). Kein AVV möglich — wird Telegram doch genutzt, nie Daten Dritter in Telegram-Texten (im Code erzwungen).' }),
  // Web-Push (18.12., Vision Control als Handy-App): archiviert („nicht in Gebrauch“), bis die Instanz Push-Schlüssel trägt — dann „Zurückholen“.
  start({ id: 'push-dienste', name: 'Push-Dienste der Browser-Hersteller (Hinweise aufs Gerät)', rolle: 'eigener-verantwortlicher', zweck: 'Neutrale Hinweise an die Geräte der Personen des Haushalts, die Push dort selbst eingeschaltet haben („Eine Freigabe wartet.“)', daten: 'Adresse des Geräts beim Push-Dienst; der Hinweis selbst geht für das Gerät verschlüsselt durch und trägt nur einen festen neutralen Satz ohne Namen, Werte oder Beträge', drittland: 'USA möglich (Dienst des jeweiligen Browser-Herstellers)', garantie: 'pruefen', dritte: false, avv: { status: 'nicht-noetig' }, archiviert: true, notiz: 'Nicht in Gebrauch, solange die Instanz keine Push-Schlüssel hat. Welcher Dienst zustellt, bestimmt der Browser des Geräts (Chrome/Android, Safari/iOS, Firefox, Edge); kein AVV möglich — deshalb nie Inhalte, nie Daten Dritter im Hinweis (im Code erzwungen).' }),
  start({ id: 'github', name: 'GitHub (Code, Brain-Vault, Außenprüfung)', rolle: 'auftragsverarbeiter', zweck: 'Quellcode, privates Repository des Brain-Vaults (Notizen), Außenprüfung per Actions', daten: 'Notizen des Vaults (können Personen nennen), Erreichbarkeit der App', drittland: 'USA', garantie: 'dpf-scc', dritte: true, notiz: 'GitHub Data Protection Agreement (Teil der Kundenbedingungen) — Nachweis ablegen.' }),
  start({ id: 'healthchecks', name: 'Healthchecks (Wächter der Sicherung)', rolle: 'auftragsverarbeiter', zweck: 'Alarm, wenn die nächtliche Sicherung ausbleibt (Dead-Man-Ping)', daten: 'Zeitpunkt des Pings, IP-Adresse des Servers — keine Inhalte', drittland: '', garantie: 'eu', dritte: false, notiz: 'Anbieter in der EU; AVV über die Kontoeinstellungen.' }),
  start({ id: 'newsletter', name: 'Newsletter-Werkzeug (Massenversand)', rolle: 'auftragsverarbeiter', zweck: 'Versand von Newslettern und Kampagnen an Personen mit Einwilligung (Double-Opt-in)', daten: 'Name, E-Mail, Einwilligungs-Nachweis, Öffnungen/Klicks', drittland: '', garantie: 'eu', dritte: true, archiviert: true, notiz: 'Noch nicht in Gebrauch: Anbieter wählen (EU bevorzugt), AVV vor dem ersten Versand — dann „Zurückholen“.' }),
  // WhatsApp Business (07.10.): archiviert („nicht in Gebrauch“), bis die Nummer läuft — dann „Zurückholen“ (UPDATES.md 07.10.).
  start({ id: 'meta-whatsapp', name: 'WhatsApp Business (Meta, Cloud API)', rolle: 'auftragsverarbeiter', zweck: 'Nachrichten der eigenen WhatsApp-Business-Nummer empfangen und senden (Inbox, nur auf Klick)', daten: 'Telefonnummer, Profilname, Nachrichten (Text, Medien, Standort, Kontakte), Zustellstand', drittland: 'Meta-Konzern; mit Local Storage „DE“ gespeichert in Deutschland, Verarbeitung bis zu 60 Min. weltweit', garantie: 'scc', dritte: true, archiviert: true, notiz: 'WhatsApp Business Data Processing Terms gelten automatisch (Vertragspartner EU: WhatsApp Ireland Limited, Data Transfer Addendum) — Fassung/Datum ablegen. Vor der Registrierung der Nummer Local Storage „DE“ oder „No Storage“ wählen.' }),
  // Manni auf WhatsApp (08.10.): eigene Manni-Nummer — archiviert („nicht in Gebrauch“), bis sie läuft; dann „Zurückholen“ (UPDATES.md 08.10.).
  start({ id: 'meta-zoe-kanal', name: 'Meta (Manni-Kanal)', rolle: 'auftragsverarbeiter', zweck: 'Manni erreicht die Personen des Haushalts über die eigene Manni-Nummer (Hinweise, Antworten) und nimmt ihre Nachrichten an', daten: 'Handynummer der Person, Hinweistexte (ohne Ausnahme ohne Inhalte), Nachrichten und Sprachnachrichten der Person an Manni', drittland: 'Meta-Konzern; mit Local Storage „DE“ gespeichert in Deutschland, Verarbeitung bis zu 60 Min. weltweit', garantie: 'scc', dritte: false, archiviert: true, notiz: 'Wie WhatsApp Business: WhatsApp Business Data Processing Terms gelten automatisch (Vertragspartner EU: WhatsApp Ireland Limited, Data Transfer Addendum) — Fassung/Datum ablegen. Eigene Nummer und eigene Meta-App; vor der Registrierung Local Storage „DE“ oder „No Storage“ wählen. Keine Daten Dritter.' }),
  // Social (26.–28.10., Markttraktion › Social; nachgetragen 30.10.): archiviert („nicht in Gebrauch“), bis ein Kanal verbunden ist — dann
  // „Zurückholen“. Rolle und Garantie bewusst „zu prüfen“: Veröffentlichen/Nachrichten verantwortet die Plattform selbst, für Statistiken
  // (Insights) gilt gemeinsame Verantwortung (Art. 26) — anwaltlich gegenlesen (DATEN_NACHT_3010.md).
  start({ id: 'meta-instagram', name: 'Instagram (Meta, Graph-API)', rolle: 'gemeinsam', zweck: 'Beiträge und Reels des verbundenen Instagram-Professional-Kontos veröffentlichen, Zahlen abholen, Kommentare und Direktnachrichten lesen und beantworten (nur per Klick bzw. nach Freigabe des Kanals)', daten: 'Beiträge (Bild, Video, Text — auch Personen im Bild mit Freigabe), Kennung und Benutzername von Personen, die kommentieren oder schreiben, deren Texte, Zugriffstoken', drittland: 'Meta-Konzern (USA)', garantie: 'pruefen', dritte: true, archiviert: true, notiz: 'Vertragspartner EU: Meta Platforms Ireland. Für Statistiken die Vereinbarung zur gemeinsamen Verantwortung (Page Insights Controller Addendum) ablegen; DPF-Teilnahme auf dataprivacyframework.gov prüfen und hier eintragen.' }),
  start({ id: 'linkedin', name: 'LinkedIn (Beiträge)', rolle: 'gemeinsam', zweck: 'Beiträge (Text, Bild, Dokument) auf dem verbundenen LinkedIn-Profil bzw. der Unternehmensseite veröffentlichen und Zahlen abholen', daten: 'Beiträge (auch Personen im Bild mit Freigabe), Anzeige-Name des verbundenen Kontos, Zugriffstoken', drittland: 'LinkedIn-Konzern (USA)', garantie: 'pruefen', dritte: true, archiviert: true, notiz: 'Vertragspartner EU: LinkedIn Ireland. Für Seiten-Statistiken die Vereinbarung zur gemeinsamen Verantwortung (Page Insights Joint Controller Addendum) ablegen; DPF-Teilnahme auf dataprivacyframework.gov prüfen und hier eintragen.' }),
  // Brevo (13.11., Paket A, lib/brevo/): das CRM der Kundengewinnung; MAKE OS liest daraus nur Summen je Tag (nie Personen). Archiviert
  // („nicht in Gebrauch“), bis der Schlüssel am Server liegt — dann „Zurückholen“ und den AVV ablegen (UPDATES.md 13.11.). Sitz und
  // Unterauftragsverarbeiter sind hier NICHT belegt (Annahme: Anbieter in der EU) — deshalb Garantie „zu prüfen“, nie „EU“ behauptet.
  start({ id: 'brevo', name: 'Brevo (CRM, E-Mail-Marketing)', rolle: 'auftragsverarbeiter', zweck: BREVO_ZWECK, daten: BREVO_DATEN, drittland: 'nicht belegt (Annahme: Anbieter in der EU) — Sitz, Speicherort und Unterauftragsverarbeiter im AVV prüfen', garantie: 'pruefen', dritte: true, archiviert: true, notiz: 'Den Datenverarbeitungsvertrag (DPA) im Brevo-Konto abschließen und als PDF ablegen; Sitz und Unterauftragsverarbeiter (Drittländer?) daraus hier eintragen.' }),
  start({ id: 'whoop', name: 'WHOOP (Gesundheitswerte)', rolle: 'eigener-verantwortlicher', zweck: 'Die Person verbindet ihr eigenes WHOOP-Konto; MAKE OS holt ihre Werte ab', daten: 'Gesundheitsdaten der Person selbst (Art. 9): Erholung, Schlaf, Belastung', drittland: 'USA', garantie: 'pruefen', dritte: false, avv: { status: 'nicht-noetig' }, notiz: 'Eigener Vertrag der Person mit WHOOP; Abholen nur mit ihrer eigenen Verbindung (Einwilligung, Art. 9 Abs. 2 lit. a). Ob WHOOP unter dem EU-US Data Privacy Framework zertifiziert ist, ist nicht belegt — auf dataprivacyframework.gov prüfen und hier eintragen (08.10.).' }),
];

/**
 * Fassungen der Vorgabe-Liste, die eine neuere ersetzt — nur, solange das Feld in der gespeicherten Liste noch GENAU die alte Fassung trägt
 * (Muster wie `ALTE_FASSUNGEN` des Verzeichnisses, lib/crm/datenschutz.ts). Was die Instanz selbst geändert hat, bleibt.
 */
type EmpfaengerTextFeld = 'garantie' | 'drittland' | 'notiz' | 'zweck' | 'daten';
export const ALTE_EMPFAENGER_FASSUNGEN: Record<string, Partial<Record<EmpfaengerTextFeld, { alt: string[]; neu: string }>>> = {
  // 09.10.: Anthropic SCC statt DPF (Kevin 08.10.).
  anthropic: {
    garantie: { alt: ['dpf-scc'], neu: 'scc' },
    drittland: { alt: ['USA'], neu: ANTHROPIC_DRITTLAND },
    notiz: { alt: ['Data Processing Addendum der kommerziellen Bedingungen (API) — Annahme mit Tag und Unterlage hier bestätigen.'], neu: ANTHROPIC_NOTIZ },
  },
  // 13.11. (Brevo Paket C): Firma und Ansprechpartner gewonnener Deals; Paket E: Automatik MAKE OS → Brevo.
  brevo: {
    zweck: { alt: [BREVO_ZWECK_ALT, BREVO_ZWECK_C, BREVO_ZWECK_E, BREVO_ZWECK_G], neu: BREVO_ZWECK },
    daten: { alt: [BREVO_DATEN_ALT, BREVO_DATEN_C, BREVO_DATEN_E, BREVO_DATEN_G], neu: BREVO_DATEN },
  },
  // 09.10. (Nachzug Medien): Object Storage für Fotos und Videos beim selben Auftragsverarbeiter.
  hetzner: {
    zweck: { alt: ['Betrieb des Servers in Deutschland, nächtliche Sicherungen, Server-Abbilder'], neu: HETZNER_ZWECK },
    daten: { alt: ['alle Bestände der Instanz (auf der Platte verschlüsselt), Sicherungen (verschlüsselt), Server-Protokolle (IP-Adressen)'], neu: HETZNER_DATEN },
    notiz: { alt: ['AVV in der Hetzner-Konsole abschließen und als PDF ablegen.'], neu: HETZNER_NOTIZ },
  },
};
/** Neue Startwerte, die eine gespeicherte Liste beim Lesen bekommt (nach `id`, archiviert wie in der Vorgabe). */
export const EMPFAENGER_NACHTRAG_IDS: readonly string[] = ['google-vertex', 'mistral', 'meta-instagram', 'linkedin', 'brevo', 'azure-speech'];

// ── Startwerte je Instanz (15.10., Abnahme 2 C22 — Kevin: „Betreiber-Inhalte nur in der eigenen Instanz“) ──────────────────────────
// Die Vorgabe oben ist die Infrastruktur des Betreibers (Hosting beim Rechenzentrum, Code und Brain-Vault auf GitHub, Wächter der
// Sicherung). Eine andere Instanz startet neutral: Hosting als Platzhalter „Betreiber der Instanz“ (dieselbe Kennung `hetzner`, damit die
// Verweise des Verzeichnisses tragen), ohne GitHub und Healthchecks (dort nicht in Gebrauch), Notizen ohne Repo-Dokumente. Gespeicherte
// Listen bleiben, wie sie sind — das gilt nur, solange die Instanz keine eigene Liste gespeichert hat.
/** Startwerte, die nur die Betreiber-Instanz hat (Code, Vault, Wächter der Sicherung). */
export const NUR_BETREIBER_EMPFAENGER: readonly string[] = ['github', 'healthchecks'];
export const HOSTING_NEUTRAL: Pick<Empfaenger, 'name' | 'zweck' | 'daten' | 'notiz'> = {
  name: 'Betreiber der Instanz (Hosting)',
  zweck: 'Betrieb des Servers, nächtliche Sicherungen, Speicher für Fotos und Videos (sobald eingerichtet)',
  daten: 'alle Bestände der Instanz (auf der Platte verschlüsselt), Sicherungen (verschlüsselt), Server-Protokolle (IP-Adressen)',
  notiz: 'Name, Sitz und Vertrag zur Auftragsverarbeitung des Betreibers eintragen; das Rechenzentrum nennt der Vertrag als Unterauftragsverarbeiter.',
};
/** Ein Startwert für eine Instanz ohne Betreiber-Wissen (Repo-Dokumente in Klammern fallen weg). Rein. */
const ohneRepo = (t: string | undefined): string | undefined => (t ? t.replace(/\s*\([^()]*\b[A-Z][A-Z0-9_]+\.md\b[^()]*\)/g, '') : t);
/** Die Startwerte dieser Instanz. Rein. */
export function empfaengerStartFuer(betreiber: boolean): Empfaenger[] {
  if (betreiber) return EMPFAENGER_START.map(x => ({ ...x }));
  return EMPFAENGER_START.filter(x => !NUR_BETREIBER_EMPFAENGER.includes(x.id))
    .map(x => (x.id === 'hetzner' ? { ...x, ...HOSTING_NEUTRAL } : { ...x, ...(x.notiz ? { notiz: ohneRepo(x.notiz) } : {}) }));
}

/** Unveränderte alte Fassungen heben (rein; gibt dieselbe Liste zurück, wenn nichts zu tun ist). */
export function empfaengerHeben(liste: readonly Empfaenger[]): Empfaenger[] {
  let gehoben = false;
  const neu = liste.map(x => {
    const f = ALTE_EMPFAENGER_FASSUNGEN[x.id];
    if (!f) return x;
    let y = x;
    for (const [k, w] of Object.entries(f) as [EmpfaengerTextFeld, { alt: string[]; neu: string }][]) {
      if (w.alt.includes(String(y[k] ?? ''))) { y = { ...y, [k]: w.neu } as Empfaenger; gehoben = true; }
    }
    return y;
  });
  return gehoben ? neu : (liste as Empfaenger[]);
}
/** Fehlende neue Startwerte ergänzen (rein, nach `id`) — nie in eine bewusst leere Liste. Wer einen nachgetragenen Eintrag löscht, bekommt ihn beim nächsten Lesen wieder (archiviert), wie beim Verzeichnis. */
export function empfaengerNachtragen(liste: readonly Empfaenger[], betreiber = true): Empfaenger[] {
  if (!liste.length) return liste as Empfaenger[]; // eine bewusst leere Liste bleibt leer
  const da = new Set(liste.map(x => x.id));
  const dazu = empfaengerStartFuer(betreiber).filter(x => EMPFAENGER_NACHTRAG_IDS.includes(x.id) && !da.has(x.id));
  return dazu.length ? [...liste, ...dazu] : (liste as Empfaenger[]);
}

/**
 * Die wirksame Liste: gespeichert (alte Fassungen gehoben, neue Startwerte ergänzt) oder die Vorgabe dieser Instanz (`empfaengerStartFuer`).
 * `betreiber` liest der Server über `istBetreiberInstanz` (lib/betrieb/betreiber-server.ts) — fehlt er, gilt die Vorgabe wie bisher.
 */
export const empfaengerWirksam = (e: DatenschutzEinrichtung | null | undefined, betreiber = true): Empfaenger[] =>
  (Array.isArray(e?.empfaenger) ? empfaengerNachtragen(empfaengerHeben(e!.empfaenger!), betreiber) : empfaengerStartFuer(betreiber));

const ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const ROLLE_IDS = new Set(ROLLEN.map(r => r.id));
const GARANTIE_IDS = new Set(GARANTIEN.map(g => g.id));

/** Einen Eintrag prüfen und säubern. */
export function empfaengerPruefen(roh: unknown): { ok: true; e: Empfaenger } | { ok: false; fehler: string } {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return { ok: false, fehler: 'Empfänger: Objekt erwartet.' };
  const r = roh as Record<string, unknown>;
  const id = zeile(r.id, 41);
  if (!ID.test(id)) return { ok: false, fehler: 'Kennung: 2–41 Zeichen a–z, 0–9, Bindestrich.' };
  const name = zeile(r.name, 120);
  if (name.length < 2 || name.length > 120) return { ok: false, fehler: 'Name: 2–120 Zeichen.' };
  const rolle = String(r.rolle ?? '') as EmpfaengerRolle;
  if (!ROLLE_IDS.has(rolle)) return { ok: false, fehler: 'Rolle unbekannt.' };
  const garantie = String(r.garantie ?? 'eu') as Garantie;
  if (!GARANTIE_IDS.has(garantie)) return { ok: false, fehler: 'Garantie unbekannt.' };
  const zweck = zeile(r.zweck, 400), daten = zeile(r.daten, 400), drittland = zeile(r.drittland, 120), notiz = zeile(r.notiz, 600);
  if (zweck.length > 400 || daten.length > 400 || drittland.length > 120 || notiz.length > 600) return { ok: false, fehler: 'Ein Text ist zu lang (Zweck/Daten 400, Drittland 120, Notiz 600 Zeichen).' };
  const a = r.avv && typeof r.avv === 'object' ? r.avv as Record<string, unknown> : {};
  const status = (['offen', 'bestaetigt', 'nicht-noetig'] as const).find(s => s === a.status) ?? 'offen';
  const am = zeile(a.am, 10), unterlage = zeile(a.unterlage, 300);
  if (status === 'bestaetigt' && !TAG.test(am)) return { ok: false, fehler: 'AVV bestätigt: Tag der Bestätigung (JJJJ-MM-TT) fehlt.' };
  if (am && !TAG.test(am)) return { ok: false, fehler: 'AVV: Tag als JJJJ-MM-TT.' };
  if (unterlage.length > 300) return { ok: false, fehler: 'Unterlage: höchstens 300 Zeichen.' };
  if (rolle === 'auftragsverarbeiter' && status === 'nicht-noetig') return { ok: false, fehler: 'Ein Auftragsverarbeiter braucht einen AVV (Art. 28 Abs. 3) — Status „offen“ oder „bestätigt“.' };
  const avv: AvvNachweis = { status, ...(status === 'bestaetigt' && am ? { am } : {}), ...(status === 'bestaetigt' && unterlage ? { unterlage } : {}) };
  return { ok: true, e: { id, name, rolle, zweck, daten, drittland, garantie: drittland ? garantie : 'eu', avv, ...(notiz ? { notiz } : {}), dritte: r.dritte === true, ...(r.archiviert === true ? { archiviert: true } : {}), ...(r.start === true ? { start: true } : {}) } };
}

/** Text des AVV-Status: „bestätigt am 05.10.2026 (Unterlage)“ · „offen“ · „nicht nötig“. */
export function avvText(a: AvvNachweis): string {
  if (a.status === 'bestaetigt') return `bestätigt am ${a.am ? `${a.am.slice(8, 10)}.${a.am.slice(5, 7)}.${a.am.slice(0, 4)}` : '?'}${a.unterlage ? ` (${a.unterlage})` : ''}`;
  return a.status === 'nicht-noetig' ? 'nicht nötig' : 'offen';
}
export const garantieText = (g: Garantie): string => GARANTIEN.find(x => x.id === g)?.label ?? g;
export const rolleText = (r: EmpfaengerRolle): string => ROLLEN.find(x => x.id === r)?.label ?? r;

/** Auftragsverarbeiter in Gebrauch, deren AVV noch nicht bestätigt ist. */
export const avvOffen = (liste: readonly Empfaenger[]): Empfaenger[] => liste.filter(e => !e.archiviert && e.rolle === 'auftragsverarbeiter' && e.avv.status !== 'bestaetigt');
/** In Gebrauch, mit Daten Dritter, in einem Drittland ohne Garantie. */
export const drittlandOhneGarantie = (liste: readonly Empfaenger[]): Empfaenger[] => liste.filter(e => !e.archiviert && e.dritte && !!e.drittland && (e.garantie === 'keine' || e.garantie === 'eu' || e.garantie === 'pruefen'));

/** Für die Auskunft nach Art. 15 Abs. 1 lit. c: Empfänger in Gebrauch, bei denen Daten Dritter ankommen (ohne interne Notizen). */
export function empfaengerAuskunft(liste: readonly Empfaenger[]): { name: string; rolle: string; zweck: string; drittland: string | null; garantie: string | null }[] {
  return liste.filter(e => !e.archiviert && e.dritte).map(e => ({ name: e.name, rolle: rolleText(e.rolle), zweck: e.zweck, drittland: e.drittland || null, garantie: e.drittland ? garantieText(e.garantie) : null }));
}

/** Einen Eintrag einfügen oder ersetzen (nach `id`); die Reihenfolge bleibt. */
export function empfaengerSetzen(liste: readonly Empfaenger[], e: Empfaenger, jetzt: string): Empfaenger[] {
  const neu = { ...e, geaendert: jetzt };
  const i = liste.findIndex(x => x.id === e.id);
  if (i < 0) return [...liste, neu];
  const raus = [...liste]; raus[i] = { ...neu, ...(liste[i].start ? { start: true } : {}) };
  return raus;
}

/** Archivieren (nicht in Gebrauch) bzw. zurückholen — ohne `archiviert: false` im Bestand. */
export function empfaengerArchivieren(liste: readonly Empfaenger[], id: string, an: boolean, jetzt: string): Empfaenger[] {
  return liste.map(x => {
    if (x.id !== id) return x;
    const { archiviert: _alt, ...rest } = x;
    return { ...rest, ...(an ? { archiviert: true } : {}), geaendert: jetzt };
  });
}
