// ─── CRM — Datenschutz als Code (rein, getestet) ───────────────────────────
// Konzept aus KEMARIS Operations (Stammdaten: Selbstprüfung, Pflichtangaben,
// Löschkonzept, Verarbeitungsverzeichnis, Betroffenenrechte), eigener Code:
// - Pflichtangaben: Herkunft (Art. 14) und Rechtsgrundlage (Art. 6) werden
//   per Regel VORGESCHLAGEN — erste passende Regel gewinnt, im Zweifel die
//   schwächere Grundlage (nie „Einwilligung“ raten). Übernommen wird per Klick.
// - Selbstprüfung aus den echten Beständen gerechnet, nicht abgehakt.
// Keine Rechtsberatung — einmal anwaltlich gegenlesen.

import type { Kontakt, Herkunft, Rechtsgrundlage } from '@/lib/make-one/crm';
import type { CrmBestand, Verarbeitung } from './typen';
import { art14Frist } from '@/lib/datenschutz/art14';
import { speicherbegrenzung } from './kennzahlen';
import { SICHERUNG_GENERATIONEN, SICHERUNG_SATZ } from './loeschfristen';

import { tagVon } from '@/lib/zeit';
import { hatTyp, kategorienVon } from './mehrfach';
import { informationOffen, INFO_FRIST_TAGE } from './netzwerken-recht';
import { UG_NAME } from '@/lib/einheiten';
import { createHash } from 'node:crypto';
import { VERANTWORTLICH_EINRICHTUNG, NUR_BETREIBER_EMPFAENGER, avvOffen, avvText, drittlandOhneGarantie, type Empfaenger } from '@/lib/datenschutz/einrichtung';
import { WEG } from '@/lib/wege';
export interface PflichtVorschlag { id: string; herkunft?: Herkunft; rechtsgrundlage?: Rechtsgrundlage; fremddaten?: boolean; grund: string }

export function pflichtangaben(kontakte: Kontakt[], crm: CrmBestand): PflichtVorschlag[] {
  const mandat = new Set(crm.mandate.flatMap(m => m.kontaktIds));
  const raus: PflichtVorschlag[] = [];
  for (const k of kontakte) {
    const v: PflichtVorschlag = { id: k.id, grund: '' };
    const gruende: string[] = [];
    if (!k.herkunft) {
      const q = `${k.quelle ?? ''} ${kategorienVon(k).join(' ')}`.toLowerCase();
      if (mandat.has(k.id) || k.lebensphase === 'kunde' || k.lebensphase === 'ex_kunde') { v.herkunft = 'vertrag'; gruende.push('Kunde/Mandat'); }
      else if (/apple|adressbuch/.test(q) || hatTyp(k, 'Netzwerk')) { v.herkunft = 'bekannt'; gruende.push('persönliches Adressbuch'); }
      else if (k.vorgestelltDurch) { v.herkunft = 'empfehlung'; gruende.push('vorgestellt'); }
      else if (/leadliste|recherche|explorium|vibe|liste/.test(q)) { v.herkunft = 'recherche'; gruende.push('aus Recherche/Liste'); }
      else if (/hubspot/.test(q)) { v.herkunft = 'hubspot'; gruende.push('aus dem früheren CRM'); }
    }
    if (!k.rechtsgrundlage) {
      if ((k.einwilligungen ?? []).some(e => !e.widerrufenAm && e.grundlage === 'einwilligung')) { v.rechtsgrundlage = 'einwilligung'; gruende.push('Einwilligung liegt vor'); }
      else if (mandat.has(k.id) || k.lebensphase === 'kunde') { v.rechtsgrundlage = 'vertrag'; gruende.push('Vertrag'); }
      else { v.rechtsgrundlage = 'berechtigt'; gruende.push('im Zweifel berechtigtes Interesse (B2B-Anbahnung)'); }
    }
    const h = v.herkunft ?? k.herkunft;
    if ((h === 'recherche' || h === 'empfehlung') && !k.fremddaten && !k.art14InformiertAm) v.fremddaten = true;
    if (v.herkunft || v.rechtsgrundlage || v.fremddaten) { v.grund = gruende.join(' · '); raus.push(v); }
  }
  return raus;
}

export type PruefStatus = 'erfuellt' | 'teilweise' | 'offen';
/** `weg`: wohin der Knopf „Beheben“ führt (05.10.: jede Prüfung mit Weg zum Beheben). */
export interface Pruefpunkt { id: string; titel: string; status: PruefStatus; befund: string; norm: string; weg?: { text: string; href: string } }

/**
 * Was die Selbstprüfung außerhalb des CRM braucht (05.10., Paket „DSGVO-Grundlagen im Code“) — der Server sammelt es
 * (`datenschutzUmfeld`, lib/datenschutz/umfeld.ts). Fehlt es (alte Aufrufer, Tests), prüfen die betroffenen Punkte ehrlich
 * „nicht geprüft“ statt „erfüllt“.
 */
export interface DatenschutzUmfeld {
  verantwortlicher: { gesetzt: boolean; quelle: 'einrichtung' | 'umgebung' | null; luecken: string[] };
  empfaenger: readonly Empfaenger[];
  /** Zweiter Faktor der Konten im Haushalt des Inhabers (die Konten, die an die Daten kommen). */
  zweiterFaktor: { konten: number; mit: number };
  /** Letzte Nachtsicherung laut Statusdatei vom Server (`system/sicherung.json`); null = keine Datei (lokal, oder Server meldet nicht). */
  sicherung: { verfahren: 'age' | 'openssl' | null; zeit?: string } | null;
  /** Agenten (automatische KI-Läufe), je einzeln abschaltbar unter Agenten (agents-config). */
  agenten: { aktiv: number; gesamt: number };
  /** Pannen-Register (05.10., Zusatz): offene Pannen und davon dringende (Meldung/Benachrichtigung fällig). Optional. */
  pannen?: { offen: number; dringend: number };
  /** Medien (09.10., Nachzug): Zähler über Freigaben und Einwilligungen — fehlt/null, wenn es keine Business-Medien gibt (dann kein Prüfpunkt). */
  medien?: import('@/lib/medien/datenschutz').MedienPruefZahlen | null;
  /**
   * Betreiber-Instanz (15.10., Abnahme 2 A2): nur dort nennen Prüfpunkte den Weg am Server (Skripte, Repo-Dokumente). `false` → neutral
   * („richtet der Betreiber ein“); fehlt die Angabe, gilt das Verhalten von vorher.
   */
  betreiber?: boolean;
}

const W = {
  stammdaten: { text: 'Stammdaten › Datenschutz', href: WEG.stammdaten('datenschutz') },
  qualitaet: { text: 'Stammdaten › Datenqualität', href: WEG.stammdaten('qualitaet') },
  verantwortlicher: { text: 'Verantwortlichen eintragen', href: WEG.datenschutz('verantwortlicher') },
  empfaenger: { text: 'AVV-Nachweise eintragen', href: WEG.datenschutz('empfaenger') },
  verzeichnis: { text: 'Verzeichnis öffnen', href: WEG.datenschutz('verzeichnis') },
  konto: { text: 'Konto › Zweiter Faktor', href: WEG.konto() },
  agenten: { text: 'Agenten einzeln abschalten', href: WEG.agenten() },
  hoi: { text: 'Head of IT › Sicherung (age einrichten, DEPLOY.md)', href: '/os/hoi' },
  hoiNeutral: { text: 'Head of IT › Sicherung', href: '/os/hoi' },
  medienFrei: { text: 'Fotos & Videos › Freigegeben', href: WEG.medien({ filter: 'freigegeben' }) },
  medienGesperrt: { text: 'Fotos & Videos › Gesperrt', href: WEG.medien({ filter: 'gesperrt' }) },
  medienRoh: { text: 'Fotos & Videos › Rohmaterial', href: WEG.medien({ filter: 'roh' }) },
} as const;

/** Prüfpunkt „Medien: Einwilligungen und Freigaben“ (09.10., Nachzug) — nur Zähler, nie Namen. Rein. */
export function medienPruefpunkt(m: NonNullable<DatenschutzUmfeld['medien']>): Pruefpunkt {
  const n = (x: number, eins: string, viele: string) => `${x} ${x === 1 ? eins : viele}`;
  const teile = [
    n(m.medien, 'Business-Medium', 'Business-Medien'), `${m.freigegeben} freigegeben`,
    ...(m.angefragt ? [`${m.angefragt} angefragt`] : []),
    `${n(m.einwilligungen, 'Einwilligung', 'Einwilligungen')}${m.widerrufen ? ` (${m.widerrufen} widerrufen)` : ''}`,
    ...(m.personenOffen ? [`${m.personenOffen} mit ungeklärter Personenfrage (gehen nicht hinaus)`] : []),
  ];
  const probleme = [
    ...(m.ohneDeckung ? [`${n(m.ohneDeckung, 'Freigabe trägt', 'Freigaben tragen')} nicht mehr (z. B. Einwilligung deckt einen Kanal nicht) — zurücknehmen oder Einwilligung ergänzen`] : []),
    ...(m.gesperrtFreigegeben ? [`${m.gesperrtFreigegeben} freigegeben, aber gesperrt (Widerruf, Löschung, Einschränkung, Werbesperre) — aus Website, Social Media und Newsletter entfernen`] : []),
    ...(m.abgelaufen ? [`${m.abgelaufen} Freigabe(n) abgelaufen — aus den Kanälen nehmen`] : []),
    ...(m.roh ? [`${m.roh} Rohmaterial mit erkennbaren Personen über der Prüffrist — löschen oder begründen`] : []),
  ];
  const status: PruefStatus = m.ohneDeckung ? 'offen' : probleme.length ? 'teilweise' : 'erfuellt';
  const weg = m.ohneDeckung ? W.medienFrei : m.gesperrtFreigegeben || m.abgelaufen ? W.medienGesperrt : m.roh ? W.medienRoh : undefined;
  return {
    id: 'medien', titel: 'Medien: Einwilligungen und Freigaben', status,
    befund: `${teile.join(' · ')}${probleme.length ? ` — ${probleme.join('; ')}` : ''}`,
    norm: 'Art. 6, 7, 17 DSGVO; §§ 22, 23 KUG (Hinweis, keine Rechtsberatung)', ...(weg ? { weg } : {}),
  };
}

export function selbstpruefung(kontakte: Kontakt[], crm: CrmBestand, heute: string, anmeldung: { konten: number; mitPasswort: number }, loeschMonate = 24, umfeld?: DatenschutzUmfeld): Pruefpunkt[] {
  const n = kontakte.length || 1;
  const quote = (x: number) => (x === 0 ? 'erfuellt' : x / n > 0.5 ? 'offen' : 'teilweise') as PruefStatus;
  const ohneRg = kontakte.filter(k => !k.rechtsgrundlage).length, ohneHerkunft = kontakte.filter(k => !k.herkunft).length;
  // Art. 14 (05.10., Betroffenenrechte v2): spätestens EIN MONAT nach der Aufnahme informieren (Abs. 3 lit. a) — „bald“ ab Tag 25.
  const a14 = kontakte.filter(k => !k.eingeschraenkt).map(k => art14Frist(k, heute));
  const stufe = (x: (typeof a14)[number]) => ('stufe' in x ? x.stufe : null);
  const art14ueber = a14.filter(x => stufe(x) === 'ueberfaellig').length;
  const art14bald = a14.filter(x => stufe(x) === 'bald').length;
  const art14faellig = art14ueber + art14bald;
  const widerrufenOhneSperre = kontakte.filter(k => !k.werbesperre && (k.einwilligungen ?? []).length > 0 && (k.einwilligungen ?? []).every(e => e.widerrufenAm)).length;
  const offeneAntraege = crm.antraege.filter(a => a.status === 'offen');
  const antraegeUeber = offeneAntraege.filter(a => a.frist < heute).length;
  const alt = speicherbegrenzung(kontakte, heute, loeschMonate, crm).length;
  // Netzwerken (03.10., netz-recht): die drei Verarbeitungen von Veranstaltungs-Kontakten müssen im Verzeichnis stehen; Personen ohne Datenschutzhinweis (Art. 13) zählen.
  const nwFehlt = VV_NETZWERKEN_IDS.filter(id => !crm.verarbeitungen.some(v => v.id === id));
  const ohneInfo = informationOffen(kontakte, heute).length;
  const nwPersonen = kontakte.filter(k => !!k.rechtsgrundlageNotiz).length;
  const raus: Pruefpunkt[] = [];
  // ── Einrichtung (05.10.): Verantwortlicher ──
  if (umfeld) {
    const v = umfeld.verantwortlicher;
    raus.push({ id: 'verantwortlicher', titel: 'Verantwortlicher benannt', status: v.gesetzt ? 'erfuellt' : 'offen', befund: v.gesetzt ? (v.quelle === 'umgebung' ? 'aus der Umgebung der Instanz (in der Einrichtung überschreibbar)' : 'in der Einrichtung eingetragen') : `fehlt — ${v.luecken.length ? `es fehlt: ${v.luecken.join(', ')}` : 'eintragen'}; Auskunft und Verzeichnis zeigen „Verantwortlicher fehlt“`, norm: 'Art. 13 Abs. 1 lit. a, Art. 30 Abs. 1 lit. a DSGVO', ...(v.gesetzt ? {} : { weg: W.verantwortlicher }) });
  }
  raus.push(
    { id: 'verzeichnis', titel: 'Verzeichnis der Verarbeitungstätigkeiten', status: nwFehlt.length ? 'teilweise' : crm.verarbeitungen.length >= 4 ? 'erfuellt' : crm.verarbeitungen.length ? 'teilweise' : 'offen', befund: `${crm.verarbeitungen.length} Verarbeitungen beschrieben${nwFehlt.length ? ` — es fehlt: ${nwFehlt.map(id => VV_NETZWERKEN_NAMEN[id]).join(', ')}` : ''}`, norm: 'Art. 30 DSGVO', weg: W.verzeichnis },
    { id: 'rechtsgrundlage', titel: 'Rechtsgrundlage je Kontakt', status: quote(ohneRg), befund: ohneRg ? `${ohneRg} von ${kontakte.length} ohne dokumentierte Grundlage` : 'bei allen dokumentiert', norm: 'Art. 6 DSGVO', weg: W.stammdaten },
    { id: 'herkunft', titel: 'Herkunft der Daten', status: quote(ohneHerkunft), befund: ohneHerkunft ? `${ohneHerkunft} ohne Herkunft` : 'bei allen dokumentiert', norm: 'Art. 14 DSGVO', weg: W.stammdaten },
    { id: 'info-veranstaltung', titel: 'Information bei Veranstaltungs-Kontakten', status: !ohneInfo ? 'erfuellt' : ohneInfo / Math.max(1, nwPersonen) > 0.5 ? 'offen' : 'teilweise', befund: ohneInfo ? `${ohneInfo} Personen aus Netzwerken seit über ${INFO_FRIST_TAGE} Tagen ohne Datenschutzhinweis (Danke-Mail „ist raus“ oder von Hand vermerkt)` : nwPersonen ? 'alle Personen aus Netzwerken informiert (Danke-Mail oder persönlich)' : 'keine Personen aus Netzwerken', norm: 'Art. 13 DSGVO', weg: { text: 'Netzwerken › Danke-Mails', href: WEG.netzwerken() } },
    { id: 'art14', titel: 'Information bei Fremddaten (spätestens 1 Monat)', status: art14ueber ? 'offen' : art14bald ? 'teilweise' : 'erfuellt', befund: art14faellig ? [art14ueber ? `${art14ueber} Personen länger als einen Monat nicht informiert — Frist überschritten` : '', art14bald ? `${art14bald} Personen werden in den nächsten Tagen fällig (Frist: 1 Monat nach der Aufnahme)` : ''].filter(Boolean).join(' · ') + ' — in der Akte „Information nach Art. 14“ als Entwurf öffnen, selbst senden, dann „ist raus“' : 'keine Frist offen (Daten aus Recherche, Liste oder Empfehlung: Information spätestens 1 Monat nach der Aufnahme)', norm: 'Art. 14 Abs. 3 lit. a DSGVO', weg: W.stammdaten },
    { id: 'widerspruch', titel: 'Werbewiderspruch wirksam gesperrt', status: widerrufenOhneSperre ? 'offen' : 'erfuellt', befund: widerrufenOhneSperre ? `${widerrufenOhneSperre} haben alles widerrufen, sind aber nicht gesperrt` : 'Sperre greift in Liste, Entwurf und Agenten', norm: 'Art. 21 Abs. 3 DSGVO', weg: W.qualitaet },
    { id: 'antraege', titel: 'Betroffenenanträge fristgerecht', status: antraegeUeber ? 'offen' : 'erfuellt', befund: antraegeUeber ? `${antraegeUeber} von ${offeneAntraege.length} offenen Anträgen über der Monatsfrist` : offeneAntraege.length ? `${offeneAntraege.length} offen, keiner überfällig — nächste Frist ${offeneAntraege.map(a => a.frist).sort()[0]}` : 'kein offener Antrag', norm: 'Art. 12 Abs. 3 DSGVO', weg: W.stammdaten },
    { id: 'loeschkonzept', titel: 'Speicherbegrenzung', status: alt ? 'teilweise' : 'erfuellt', befund: alt ? `${alt} Kontakte ohne Beziehung und Aktivität seit ${loeschMonate} Monaten — löschen oder Frist mit Grund verlängern` : 'nichts über der Frist', norm: 'Art. 5 Abs. 1 lit. e DSGVO', weg: W.stammdaten },
  );
  // ── Zugang (05.10.: auch der zweite Faktor) ──
  const pw = anmeldung.konten > 0 && anmeldung.mitPasswort === anmeldung.konten;
  const zf = umfeld?.zweiterFaktor;
  const zfVoll = !!zf && zf.konten > 0 && zf.mit === zf.konten;
  raus.push({ id: 'zugang', titel: 'Zugang nur mit Anmeldung und zweitem Faktor', status: pw && zfVoll ? 'erfuellt' : 'teilweise', befund: `${anmeldung.mitPasswort} von ${anmeldung.konten} Konten mit Passwort · ${zf ? `${zf.mit} von ${zf.konten} Konten im Haushalt mit zweitem Faktor` : 'zweiter Faktor nicht geprüft'}`, norm: 'Art. 32 DSGVO', ...(pw && zfVoll ? {} : { weg: W.konto }) });
  if (!umfeld) {
    raus.push({ id: 'ki', titel: 'KI nur mit Arbeitsfeldern und AVV', status: 'teilweise', befund: 'Arbeitsfelder gekapselt (im Code erzwungen) · AVV und Schalter nicht geprüft (ohne Einrichtung)', norm: 'Art. 5 Abs. 1 lit. c, Art. 28 DSGVO', weg: W.empfaenger });
    return raus;
  }
  // ── KI (05.10.: echt — AVV des KI-Anbieters bestätigt? automatische Läufe abschaltbar?) ──
  const ki = umfeld.empfaenger.filter(e => !e.archiviert && /anthropic/i.test(`${e.id} ${e.name}`));
  const kiAvv = ki.length > 0 && ki.every(e => e.avv.status === 'bestaetigt');
  const lauf = `automatische Läufe: ${umfeld.agenten.aktiv} von ${umfeld.agenten.gesamt} Agenten an — je Agent abschaltbar`;
  raus.push({ id: 'ki', titel: 'KI nur mit Arbeitsfeldern und AVV', status: !ki.length ? 'teilweise' : kiAvv ? 'erfuellt' : 'offen',
    befund: `Arbeitsfelder gekapselt, ohne Privatnotiz und gesperrte Personen (im Code erzwungen) · ${!ki.length ? 'KI-Anbieter fehlt im Empfänger-Register' : kiAvv ? `AVV ${ki.map(e => e.name).join(', ')}: ${avvText(ki[0].avv)}` : `AVV ${ki.map(e => e.name).join(', ')}: offen`} · ${lauf}`,
    norm: 'Art. 5 Abs. 1 lit. c, Art. 28, Art. 44 ff. DSGVO', weg: kiAvv ? W.agenten : W.empfaenger });
  // ── AVV-Nachweise je Auftragsverarbeiter, Drittland-Garantien ──
  const inGebrauch = umfeld.empfaenger.filter(e => !e.archiviert && e.rolle === 'auftragsverarbeiter');
  const offen = avvOffen(umfeld.empfaenger), ohneGarantie = drittlandOhneGarantie(umfeld.empfaenger);
  raus.push({ id: 'avv', titel: 'AVV je Auftragsverarbeiter, Garantien für Drittländer', status: !inGebrauch.length && !ohneGarantie.length ? 'erfuellt' : !offen.length && !ohneGarantie.length ? 'erfuellt' : offen.length === inGebrauch.length ? 'offen' : 'teilweise',
    befund: `${inGebrauch.length - offen.length} von ${inGebrauch.length} AVV bestätigt${offen.length ? ` — offen: ${offen.map(e => e.name).join(', ')}` : ''}${ohneGarantie.length ? ` · Drittland ohne Garantie: ${ohneGarantie.map(e => e.name).join(', ')}` : ''}`,
    norm: 'Art. 28 Abs. 3, Art. 44–46 DSGVO', ...(offen.length || ohneGarantie.length ? { weg: W.empfaenger } : {}) });
  // ── Sicherungen verschlüsselt (age = öffentlicher Schlüssel, privater nicht auf dem Server) ──
  const s = umfeld.sicherung;
  // Außerhalb der Betreiber-Instanz ohne Skript und Verfahren am Server (15.10., Abnahme 2 A2) — der Sinn des Prüfpunkts bleibt.
  if (umfeld.betreiber === false) raus.push({ id: 'sicherung', titel: 'Sicherungen verschlüsselt (age)', status: s?.verfahren === 'age' ? 'erfuellt' : 'teilweise',
    befund: !s ? 'unbekannt — der Server meldet noch keine Nachtsicherung; sie richtet der Betreiber eurer Instanz ein' : s.verfahren === 'age' ? `verschlüsselt, privater Schlüssel nicht auf dem Server${s.zeit ? ` · letzte ${tagVon(s.zeit)}` : ''}` : s.verfahren === 'openssl' ? 'Übergangsverfahren (Passwort auf demselben Server) — die Umstellung übernimmt der Betreiber eurer Instanz' : 'Verfahren nicht gemeldet',
    norm: 'Art. 32 Abs. 1 lit. a, c DSGVO', ...(s?.verfahren === 'age' ? {} : { weg: W.hoiNeutral }) });
  else raus.push({ id: 'sicherung', titel: 'Sicherungen verschlüsselt (age)', status: s?.verfahren === 'age' ? 'erfuellt' : 'teilweise',
    befund: !s ? 'unbekannt — keine Statusdatei vom Server (lokal normal; auf dem Server schreibt deploy/sicherung.sh system/sicherung.json)' : s.verfahren === 'age' ? `age (privater Schlüssel nicht auf dem Server)${s.zeit ? ` · letzte ${tagVon(s.zeit)}` : ''}` : s.verfahren === 'openssl' ? 'Übergangsverfahren (openssl mit Passwort auf demselben Server) — age einrichten' : 'Verfahren nicht gemeldet',
    norm: 'Art. 32 Abs. 1 lit. a, c DSGVO', ...(s?.verfahren === 'age' ? {} : { weg: W.hoi }) });
  // ── Medien (09.10., Nachzug): nur, wenn es Business-Medien bzw. Einwilligungen gibt ──
  if (umfeld.medien && (umfeld.medien.medien > 0 || umfeld.medien.einwilligungen > 0)) raus.push(medienPruefpunkt(umfeld.medien));
  // ── Datenpannen (Art. 33/34): Meldung binnen 72 h, Benachrichtigung bei hohem Risiko ──
  if (umfeld.pannen) {
    const p = umfeld.pannen;
    raus.push({ id: 'pannen', titel: 'Datenpannen dokumentiert und gemeldet', status: p.dringend ? 'offen' : p.offen ? 'teilweise' : 'erfuellt', befund: p.dringend ? `${p.dringend} Panne(n) mit fälliger Meldung bzw. Benachrichtigung` : p.offen ? `${p.offen} Panne(n) noch nicht abgeschlossen` : 'keine offene Panne im Register', norm: 'Art. 33, 34 DSGVO', ...(p.offen ? { weg: { text: 'Pannen-Register', href: WEG.datenschutz('pannen') } } : {}) });
  }
  return raus;
}

/** Löschkonzept — Regeln und was davon heute fällig ist. */
export const LOESCHREGELN = [
  { id: 'interessent', titel: 'Interessent ohne Geschäftsbeziehung', frist: '24 Monate ab letztem Kontakt', aktion: 'Löschen oder Begründung', norm: 'Art. 5 Abs. 1 lit. e DSGVO' },
  { id: 'widerspruch', titel: 'Werbewiderspruch', frist: 'sofort', aktion: 'Sperren (Werbesperre bleibt stehen)', norm: 'Art. 21 Abs. 3, Art. 17 Abs. 3 DSGVO' },
  { id: 'kunde', titel: 'Kunde nach Vertragsende', frist: '36 Monate', aktion: 'Prüfen', norm: '§ 195 BGB (Verjährung)' },
  { id: 'korrespondenz', titel: 'Geschäftliche Korrespondenz', frist: '6 Jahre ab Jahresende', aktion: 'Sperren', norm: '§ 257 HGB' },
  { id: 'rechnung', titel: 'Rechnungen und Buchungsbelege', frist: '8 Jahre ab Jahresende', aktion: 'Sperren', norm: '§ 147 AO, § 257 HGB' },
  // DSGVO-Prüfung 04.10.: die Papierkörbe (CRM-Listen, Produkte, Aufgaben, Gesellschafts-Register) — Art. 15/17 erfassen sie mit.
  { id: 'papierkorb', titel: 'Papierkorb (CRM-Listen, Produkte, Aufgaben, Gesellschafts-Register)', frist: '30 Tage nach dem Löschen', aktion: 'Löschen (Morgenlauf; mit Verweisen bleibt der Eintrag im Papierkorb)', norm: 'Art. 5 Abs. 1 lit. e, Art. 17 DSGVO' },
  // DSGVO-Nachtrag 04.10. (Kevin): Kapazitätsdaten deaktivierter Team-Personen (lib/kapazitaet/aufraeumen.ts).
  { id: 'kapazitaet-team', titel: 'Kapazität deaktivierter Team-Personen (Grundwert, Urlaub/Blöcke, Zuweisungen, Einwilligung Erholung)', frist: '30 Tage nach dem Deaktivieren', aktion: 'Löschen (Morgenlauf; Reaktivieren davor erhält alles)', norm: 'Art. 5 Abs. 1 lit. e, Art. 17 DSGVO, § 26 BDSG' },
  // Kevin 05.10.: festgehaltene Wochenpläne der Kapazität (lib/kapazitaet/plan.ts).
  { id: 'kapazitaet-plan', titel: 'Festgehaltene Wochenpläne (Kapazität: verfügbar, geplant je Meilenstein/Zuweisung)', frist: '24 Monate je Woche', aktion: 'Löschen (Morgenlauf „Wochenplan festhalten“; Team-Personen ohne Konto mit ihren Kapazitätsdaten 30 Tage nach dem Deaktivieren)', norm: 'Art. 5 Abs. 1 lit. e, Art. 17 DSGVO, § 26 BDSG' },
  // DSGVO-Nachtrag 04.10. (Kevin): Unterlagen gelöschter Gesellschaften/Verträge bleiben (Aufbewahrungspflicht).
  { id: 'kapazitaet-konto', titel: 'Kapazität eines entfernten Kontos (Grundwert, Ausnahmen, Zuweisungen, Wochenplan-Zeilen)', frist: 'beim nächsten Morgenlauf nach dem Entfernen', aktion: 'Löschen (Morgenlauf)', norm: 'Art. 5 Abs. 1 lit. e, Art. 17 DSGVO, § 26 BDSG' },
  { id: 'loeschprotokoll', titel: 'Löschprotokoll (nur Protokoll-ID, Tag, Grund, wer)', frist: '36 Monate (abgeschlossene Einträge)', aktion: 'Löschen (Morgenlauf, Frist einstellbar)', norm: 'Art. 5 Abs. 2, Art. 17 DSGVO' },
  { id: 'pannen', titel: 'Pannen-Register (Art. 33 Abs. 5)', frist: '36 Monate ab Abschluss der Panne', aktion: 'Löschen (Morgenlauf, Frist einstellbar — anwaltlich bestätigen)', norm: 'Art. 33 Abs. 5, Art. 5 Abs. 2 DSGVO' },
  // 07.10. (WhatsApp Business): Spiegel und Medien der Business-Nummer (lib/whatsapp/aufraeumen.ts).
  { id: 'whatsapp-spiegel', titel: 'WhatsApp-Spiegel der Business-Nummer (einzige dauerhafte Kopie)', frist: '2.557 Tage = 7 Jahre (einstellbar; wie Handelsbriefe nach § 257 HGB)', aktion: 'Löschen (Morgenlauf, Frist einstellbar)', norm: 'Art. 5 Abs. 1 lit. e DSGVO, § 257 HGB' },
  { id: 'whatsapp-medien', titel: 'WhatsApp-Medien (Bilder, Dokumente, Audio)', frist: '90 Tage (einstellbar)', aktion: 'Löschen (Morgenlauf; Nachricht bleibt mit Hinweis)', norm: 'Art. 5 Abs. 1 lit. c, e DSGVO' },
  { id: 'bauplan-bilder', titel: 'Bauplan: Bildschirmfotos (können Personendaten zeigen)', frist: '90 Tage nach Abschluss der Karte, nicht zugeordnete 7 Tage', aktion: 'Löschen (Morgenlauf, Frist einstellbar)', norm: 'Art. 5 Abs. 1 lit. c, e DSGVO' },
  // 05.10. (DSGVO-Grundlagen): Sicherungen wahrheitsgemäß — Generationen bis ~12 Monate (deploy/generationen.sh), nicht 14 Tage.
  { id: 'sicherungen', titel: 'Verschlüsselte Sicherungen (Tages-, Wochen-, Monatsgenerationen)', frist: `bis zu ${SICHERUNG_GENERATIONEN.monatlich} Monate, danach überschrieben`, aktion: 'Überschreiben (gelöschte Daten nicht mehr verwendet; nach einem Zurückspielen löschen die Grabsteine erneut)', norm: 'Art. 5 Abs. 1 lit. e, Art. 17, Art. 32 DSGVO' },
  { id: 'unterlagen-register', titel: 'Unterlagen einer endgültig gelöschten Gesellschaft bzw. eines Vertrags (Dateiablage)', frist: '6 bzw. 10 Jahre ab Jahresende', aktion: 'Aufbewahren (Ablage, Bezug „(gelöscht)“ bleibt lesbar)', norm: '§ 257 HGB, § 147 AO' },
] as const;

/** Schutzmaßnahmen, die für jede Verarbeitung gelten (Art. 32) — Stand 05.10.; Einzelheiten: datenschutz/TOM.md. */
export const TOMS_BASIS = 'Zugang nur mit Anmeldung (Passwort, zweiter Faktor), Trennung je Haushalt serverseitig, HTTPS, Server in Deutschland (Hetzner), Bestände und Dateien verschlüsselt auf der Platte (AES-256-GCM), nächtliche verschlüsselte Sicherung (bis zu 12 Monate, danach überschrieben), Änderungsprotokoll ohne Werte, KI nur mit gekapselten Arbeitsfeldern (ohne Privatnotiz, ohne gesperrte Personen)';
/** Alte Fassung der Schutzmaßnahmen im Startbestand (bis 05.10.) — wird gehoben, solange unverändert. */
const TOMS_START_ALT = 'Zugang nur mit Anmeldung (zwei Konten), HTTPS, Server in Deutschland (Hetzner), nächtliche verschlüsselte Sicherung, Agentenpakete ohne Privatnotiz';
/** Empfänger-Register (System › Datenschutz) je Verarbeitung des Startbestands — der Export nennt sie mit AVV-Status. */
const START_EMPFAENGER: Record<string, string[]> = {
  'vv-kontakte': ['hetzner', 'anthropic', 'microsoft-365', 'google-workspace', 'apple-icloud'],
  'vv-vertrieb': ['hetzner', 'anthropic'],
  'vv-mandate': ['hetzner', 'anthropic'],
  'vv-events': ['hetzner', 'google-workspace', 'microsoft-365', 'apple-icloud'],
  'vv-netzwerken': ['hetzner', 'microsoft-365', 'google-workspace', 'apple-icloud', 'anthropic'],
  'vv-besuche-kunde': ['hetzner'],
  'vv-kunden-export': ['hetzner'],
  'vv-kalender-google': ['google-workspace', 'hetzner'],
  'vv-kalender-icloud': ['apple-icloud', 'hetzner'],
  'vv-email-google': ['google-workspace', 'hetzner', 'anthropic'],
  'vv-gesellschaften': ['hetzner', 'anthropic'],
  'vv-kapazitaet': ['hetzner'],
};

/** Startbestand für das Verzeichnis (Art. 30) — MAKE OS, nicht Operations. Wird einmal angelegt, danach gepflegt. */
export function verarbeitungenStart(jetzt: string): Verarbeitung[] {
  const s = tagVon(jetzt);
  const v = (id: string, name: string, zweck: string, personen: string, daten: string, rechtsgrundlage: string, empfaenger: string, loeschfrist: string): Verarbeitung => ({
    id, name, zweck, personen, daten, rechtsgrundlage, empfaenger, drittland: START_DRITTLAND, loeschfrist,
    // Verantwortlicher (05.10.): nie fest im Code — der Platzhalter verweist auf die Einrichtung (System › Datenschutz).
    toms: TOMS_BASIS, verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: s, ...(START_EMPFAENGER[id] ? { empfaengerIds: START_EMPFAENGER[id] } : {}),
  });
  return [
    v('vv-kontakte', 'Kontakt- und Interessentenverwaltung', 'Pflege geschäftlicher Kontakte, Anbahnung von Mandaten, persönliche Ansprache', 'Geschäftskontakte, Interessenten, Kunden, Partner', 'Name, Firma, Position, Kontaktdaten, Gesprächsnotizen, Einwilligungen', 'Art. 6 Abs. 1 lit. b, f; lit. a bei Einwilligung', 'Konten des Haushalts; KI-Auswertung (Auftragsverarbeiter)', '24 Monate ohne Interaktion, Kunden 36 Monate nach Vertragsende'),
    v('vv-vertrieb', 'Vertriebssteuerung (Pipeline, Power Hour, Kennzahlen)', 'Priorisierung der Ansprache, Prognose, Nachhalten von Zusagen', 'Interessenten, Kunden', 'Chancen, Stufen, Werte, Aktivitäten', 'Art. 6 Abs. 1 lit. f', 'Konten des Haushalts', 'mit dem Kontakt'),
    v('vv-mandate', 'Kunden- und Mandatsverwaltung', 'Durchführung und Abrechnung von Beratungsmandaten', 'Kunden und deren Ansprechpartner', 'Vertragsdaten, Honorare, Leistungen, Zahlungsstand', 'Art. 6 Abs. 1 lit. b, c', 'Konten des Haushalts; Steuerberatung', '8 Jahre (Buchungsbelege), sonst 36 Monate nach Vertragsende'),
    v('vv-events', 'Veranstaltungen', 'Planung, Einladung und Nachbereitung eigener Events', 'Gäste, Co-Hosts', 'Name, Firma, Teilnahmestatus, Notizen', 'Art. 6 Abs. 1 lit. f; Einladung per Mail nur mit Einwilligung (§ 7 UWG)', 'Konten des Haushalts', '24 Monate nach dem Event'),
  ];
}

// ── Verarbeitungen von „Netzwerken“ (03.10., netz-recht) — idempotent nachgetragen ──

export const VV_NETZWERKEN_NAMEN: Record<string, string> = {
  'vv-netzwerken': 'Netzwerken — Kontakte von Veranstaltungen',
  'vv-besuche-kunde': 'Kontakte für Kunden-Events (Übermittlung an den Kunden)',
  'vv-kunden-export': 'Kunden-Export (CSV)',
};
export const VV_NETZWERKEN_IDS = Object.keys(VV_NETZWERKEN_NAMEN);

/** Die drei Verarbeitungen, die „Netzwerken“ und „Für Kunden“ im Verzeichnis (Art. 30) brauchen. Hinweis, keine Rechtsberatung — anwaltlich gegenlesen. */
export function verarbeitungenNetzwerken(jetzt: string): Verarbeitung[] {
  const stand = tagVon(jetzt);
  const gemein = {
    toms: 'Zugang nur mit Anmeldung (zwei Konten, zweiter Faktor), HTTPS, Server in Deutschland (Hetzner), Bestände verschlüsselt auf der Platte, nächtliche verschlüsselte Sicherung, Fotos/Sprachnotizen verschlüsselt abgelegt, Art. 18 und Werbesperre greifen überall',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand,
  };
  const dritt = 'Microsoft, Apple, Anthropic (USA): Standardvertragsklauseln bzw. Data Privacy Framework — prüfen';
  return [
    { id: 'vv-netzwerken', name: VV_NETZWERKEN_NAMEN['vv-netzwerken'], zweck: 'Pflege geschäftlicher Kontakte nach der persönlichen Begegnung auf Veranstaltungen (Visitenkarte, Gespräch): Nachfassen, Danke-Mail, Terminvereinbarung. Keine Werbung ohne Einwilligung.', personen: 'Geschäftskontakte, die auf einer Veranstaltung persönlich ihre Visitenkarte gegeben haben', daten: 'Name, Firma, Position, Geschäftskontaktdaten, Foto der Visitenkarte, Gesprächs-Info (Freitext), optional eigene Sprachnotiz, Event, Zeitpunkt, nächster Schritt, Vermerk Danke-Mail und Datenschutzhinweis', rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Interessenabwägung LIA-Netzwerken v1, DATENSCHUTZ_NETZWERKEN.md); Werbung nur mit Einwilligung (Art. 6 Abs. 1 lit. a, § 7 UWG)', empfaenger: 'Konten des Haushalts; Hetzner (Hosting, Auftragsverarbeitung); Microsoft 365 (Mail, Kalender); Apple iCloud (Kalender; optional Kontakte-App auf dem Gerät); Anthropic (Manni, KI-Auswertung, nur gekapselt)', drittland: dritt, loeschfrist: 'Kartenfoto 6 Monate, Sprachnotiz 90 Tage, Gesprächs-Info 12 Monate nach dem Event; Kontakt ohne Interaktion: Prüf-Aufgabe nach 12 Monaten', ...gemein },
    { id: 'vv-besuche-kunde', name: VV_NETZWERKEN_NAMEN['vv-besuche-kunde'], zweck: 'Interim-Vertrieb für Kunden (Head of Sales): Kontakte, die wir auf einer Kunden-Veranstaltung kennenlernen, gehören auch uns (eigener Verantwortlicher); Weitergabe an den Kunden zur Weiterführung der Gespräche', personen: 'Geschäftskontakte, die auf einem Event „für einen Kunden“ ihre Visitenkarte gegeben haben', daten: 'Name, Firma, Position, E-Mail, Telefon, LinkedIn, Webseite, Herkunft, Tag der Begegnung, Vermerk Datenschutzhinweis — nie Fotos, Sprachnotizen, Gesprächsnotizen', rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (eigenes berechtigtes Interesse; Übermittlung an den Kunden, Information in der Danke-Mail nach Art. 13 mit Empfänger); Rolle mit dem Kunden und Vertrag zu klären', empfaenger: 'Der jeweilige Kunde des Events; Konten des Haushalts; Hetzner (Hosting)', drittland: 'keines (Empfänger im Inland, soweit der Kunde nicht anderes meldet) — prüfen', loeschfrist: 'Übergabe-Protokoll 36 Monate (Event bzw. Übergabe-Journal); beim Empfänger gilt dessen Frist; Mitteilung bei Löschung/Berichtigung an den Empfänger (Art. 19)', ...gemein },
    { id: 'vv-kunden-export', name: VV_NETZWERKEN_NAMEN['vv-kunden-export'], zweck: 'Bereitstellen der Kontaktliste eines Kunden-Events als Datei (CSV) für die Weitergabe an den Kunden', personen: 'An diesem Event neu angelegte Personen; Bestandspersonen nur mit ausdrücklichem Haken je Person', daten: 'Name, Firma, Position, E-Mail, Telefon, LinkedIn, Webseite, Herkunft je Zeile, Datum, Vermerk Datenschutzhinweis und „keine Werbe-Einwilligung“', rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO; Protokoll der Übergabe mit Empfänger und Personen-Kennungen (Art. 5 Abs. 2, 15, 19)', empfaenger: 'Der Kunde (Datei außerhalb der Software); Konten des Haushalts', drittland: 'keines — prüfen', loeschfrist: 'Datei: nach der Weitergabe sofort löschen; Protokoll 36 Monate', ...gemein, toms: `${gemein.toms}; Export nur mit Sitzung (nie über den Dienstweg), Datei nach Weitergabe löschen, nie gesperrte Personen` },
  ];
}

/** Fehlende Netzwerken-Verarbeitungen nach `id` ergänzen (idempotent; vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungenNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  const da = new Set(vorhanden.map(v => v.id));
  const dazu = verarbeitungenNetzwerken(jetzt).filter(v => !da.has(v.id));
  return dazu.length ? [...vorhanden, ...dazu] : [...vorhanden];
}

// ── Verarbeitung „Kalender (Google Workspace)“ (03.10., google-kal) — idempotent nachgetragen ──
// Kevin 03.10.: Business-Termine liegen im Google Kalender der Person. Hinweis, keine Rechtsberatung — anwaltlich gegenlesen.

export const VV_KALENDER_GOOGLE_ID = 'vv-kalender-google';
// 30.10. (weitere Kalender-Konten je Person, nur lesen): Zweck, Daten und TOMs ergänzt statt einer neuen Verarbeitung — die alte Fassung
// wird über `ALTE_FASSUNGEN` gehoben, solange niemand sie von Hand geändert hat.
const VV_KAL_GOOGLE_ZWECK_ALT = 'Business-Termine (Gespräche, Events, Fristen mit Zeit) im Google-Kalender der Beteiligten führen und mit MAKE OS in beide Richtungen abgleichen; Verknüpfung mit CRM-Meetings und Follow-ups';
const VV_KAL_GOOGLE_ZWECK = `${VV_KAL_GOOGLE_ZWECK_ALT}; zusätzlich je Person weitere Google-Konten (Arbeitskalender bei anderen Firmen) NUR lesen, damit ihre Termine als belegt zählen und keine Doppelbuchungen entstehen`;
const VV_KAL_GOOGLE_DATEN_ALT = 'Terminzeit, Titel, Ort, Notiz, Teilnehmer-Adressen mit Antwortstatus, Meet-Link, Erinnerungen — keine Mails, keine Dateien; Verbindung je Person über OAuth (Zugriffstoken nur verschlüsselt auf dem Server)';
const VV_KAL_GOOGLE_DATEN = `${VV_KAL_GOOGLE_DATEN_ALT}; weitere Konten: dieselben Termindaten nur lesend (Scope calendar.readonly), andere Konten des Haushalts sehen davon nur „Belegt“`;
const VV_KAL_GOOGLE_TOMS_ALT = 'Zugang nur mit Anmeldung (zwei Konten, zweiter Faktor), HTTPS, Server in Deutschland (Hetzner), Bestände verschlüsselt auf der Platte, Token nie im Browser und nie in Protokollen, OAuth mit PKCE und state, nur die Domain der Firma, Push-Meldungen nur mit Kanal-Token';
const VV_KAL_GOOGLE_TOMS = `${VV_KAL_GOOGLE_TOMS_ALT}; weitere Konten nur aus den freigegebenen Domains der Instanz, nur lesend, Widerruf beim Trennen`;

export function verarbeitungKalenderGoogle(jetzt: string): Verarbeitung {
  return {
    id: VV_KALENDER_GOOGLE_ID, name: 'Kalender (Google Workspace)',
    zweck: VV_KAL_GOOGLE_ZWECK,
    personen: 'Gesprächspartner und Teilnehmende, die in Terminen genannt oder eingeladen sind; Konten des Haushalts',
    daten: VV_KAL_GOOGLE_DATEN,
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Termine mit Vertragspartnern) bzw. lit. f (Geschäftsbetrieb); Einladungen nur nach ausdrücklichem Klick',
    empfaenger: 'Google Ireland Ltd. / Google LLC (Google Workspace — Auftragsverarbeiter; Datenverarbeitungszusatz in der Workspace-Admin-Konsole bestätigen); Konten des Haushalts; Hetzner (Hosting, Spiegel der Termine)',
    drittland: 'Google: Standardvertragsklauseln bzw. Data Privacy Framework, Datenstandort laut Workspace-Einstellung — prüfen',
    loeschfrist: 'Wahrheit ist Google (Löschung dort, Art. 17); der Spiegel in MAKE OS baut sich bei jedem Abgleich neu auf und fällt beim Trennen weg; Sicherung des iCloud→Google-Umzugs 30 Tage; Termine mit Personenbezug wie bei iCloud (Löschlauf meldet sie)',
    toms: VV_KAL_GOOGLE_TOMS,
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}

/** Die Verarbeitung „Kalender (Google Workspace)“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungKalenderNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_KALENDER_GOOGLE_ID) ? [...vorhanden] : [...vorhanden, verarbeitungKalenderGoogle(jetzt)];
}

// ── Verarbeitung „Kalender (Apple iCloud)“ (06.10., iCloud je Person) — idempotent nachgetragen, sobald iCloud genutzt wird ──
// Kevin 06.10.: jede Person verbindet ihren eigenen iCloud-Kalender selbst. Hinweis, keine Rechtsberatung — anwaltlich gegenlesen.

export const VV_KALENDER_ICLOUD_ID = 'vv-kalender-icloud';

export function verarbeitungKalenderIcloud(jetzt: string): Verarbeitung {
  return {
    id: VV_KALENDER_ICLOUD_ID, name: 'Kalender (Apple iCloud)',
    zweck: 'Termine des Haushalts und die eigenen iCloud-Kalender der Personen in MAKE OS zeigen, planen und abgleichen (Lesen und Schreiben über CalDAV); Verknüpfung mit CRM-Meetings, Aufgaben und Follow-ups',
    personen: 'Personen des Haushalts; Gesprächspartner, Gäste und Organisatoren, die in Terminen genannt oder eingeladen sind',
    daten: 'Terminzeit, Titel, Ort, Notiz, Teilnehmer-Adressen mit Antwortstatus, Erinnerungen; je Person Apple-ID und app-spezifisches Passwort (nur verschlüsselt auf dem Server, nie im Browser, nie in Protokollen)',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (eigene Termine, Termine mit Vertragspartnern) bzw. lit. f (Termine abstimmen); Einladungen nur nach ausdrücklichem Klick',
    empfaenger: 'Apple (iCloud — für private Konten ohne AVV, siehe Empfänger-Register); die Person selbst (Termine aus der eigenen Verbindung sehen andere Konten nur als „Belegt“); Hetzner (Hosting, Spiegel der Termine)',
    drittland: 'Apple: Data Privacy Framework — prüfen',
    loeschfrist: 'Wahrheit ist iCloud (Löschung dort, Art. 17); der Spiegel in MAKE OS (−90 … +400 Tage) baut sich bei jedem Abgleich neu auf und fällt beim Trennen samt Tageskopien weg; der Löschlauf meldet Termine, die eine Person nennen',
    toms: 'Zugang nur mit Anmeldung (zweiter Faktor), HTTPS, Server in Deutschland (Hetzner), Bestände verschlüsselt auf der Platte, Zugangsdaten je Person getrennt und nur an *.icloud.com, Verbinden/Trennen nur durch die Person selbst (nie Dienstweg), Anmeldung vor dem Speichern geprüft, Fehlversuche gedrosselt',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt), empfaengerIds: ['apple-icloud', 'hetzner'],
  };
}

/** Die Verarbeitung „Kalender (Apple iCloud)“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungIcloudNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_KALENDER_ICLOUD_ID) ? [...vorhanden] : [...vorhanden, verarbeitungKalenderIcloud(jetzt)];
}

// ── Verarbeitung „WHOOP je Person (Art. 9)“ (08.10.) — idempotent nachgetragen, sobald WHOOP auf der Instanz eingerichtet ist ──
// Kevin 08.10.: „Whoop-Schnittstelle, damit wir immer die aktuellen Daten haben.“ Fakten: research/whoop/FAKTEN_WHOOP.md. Hinweis, keine
// Rechtsberatung — anwaltlich gegenlesen; die Garantie für die USA (DPF) ist NICHT belegt, im Empfänger-Register „zu prüfen“.

export const VV_WHOOP_ID = 'vv-whoop';

export function verarbeitungWhoop(jetzt: string): Verarbeitung {
  return {
    id: VV_WHOOP_ID, name: 'WHOOP je Person (Körperwerte, Art. 9)',
    zweck: 'Die eigenen WHOOP-Werte einer Person automatisch in MAKE OS übernehmen (Recovery, Schlaf, HRV, Ruhepuls, Strain, Workouts) — für Gesundheit, Sport und Erholung; jede Person verbindet ihr eigenes Konto selbst',
    personen: 'die Person selbst (Konto) — keine Dritten',
    daten: 'Gesundheitsdaten (Art. 9): Recovery, HRV, Ruhepuls, SpO2, Hauttemperatur, Schlafphasen und -leistung, Strain, Workouts (Sportart, Dauer, Puls, Distanz); WHOOP-Kennung und Adresse des WHOOP-Kontos; Zugriffstoken (nur verschlüsselt auf dem Server, nie im Browser, nie in Protokollen)',
    rechtsgrundlage: 'Art. 9 Abs. 2 lit. a DSGVO — ausdrückliche Einwilligung (a) der Person in die Verarbeitung ihrer Gesundheitsdaten; ohne sie wird nichts abgefragt; Verbinden und Trennen nur durch die Person selbst',
    empfaenger: 'WHOOP (Quelle, eigener Verantwortlicher — eigener Vertrag der Person); die Person selbst (andere Konten nur bei „Teilen“); Hetzner (Hosting); an die KI nur mit Einwilligung (b) über die vorhandenen Wege',
    drittland: 'WHOOP: USA — Garantie (Data Privacy Framework) zu prüfen',
    loeschfrist: 'Spiegel 400 Tage (fällt beim Abgleich heraus), „Trennen“ widerruft bei WHOOP und löscht Zugang + Spiegel samt Tageskopien; übernommene Werte bis die Person sie löscht bzw. ihr Konto entfernt wird',
    toms: 'Zugang nur mit Anmeldung (zweiter Faktor), HTTPS, Server in Deutschland (Hetzner), Bestände verschlüsselt auf der Platte, Token je Person getrennt und nur an api.prod.whoop.com, Webhook nur mit gültiger Signatur (HMAC-SHA256, Client Secret), nur bekannte WHOOP-Kennungen, Handwerte werden nie überschrieben',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt), empfaengerIds: ['whoop', 'hetzner'],
  };
}

/** Die Verarbeitung „WHOOP je Person“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungWhoopNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_WHOOP_ID) ? [...vorhanden] : [...vorhanden, verarbeitungWhoop(jetzt)];
}

// ── Verarbeitung „CRM in Brevo (Kennzahlen)“ (13.11., Paket A) — idempotent nachgetragen, sobald Brevo eingerichtet ist (`brevoKonfiguriert`) ──
// Das CRM der Kundengewinnung läuft in Brevo; MAKE OS liest daraus nur Summen je Tag (lib/brevo/). Hinweis, keine Rechtsberatung — Sitz und
// Unterauftragsverarbeiter von Brevo sind hier nicht belegt (Empfänger-Register „zu prüfen“).

export const VV_BREVO_ID = 'vv-brevo';
/** Fassung bis 13.11. (Paket A, nur Kennzahlen) — unveränderte Bestände hebt `ALTE_FASSUNGEN` auf die Fassung mit Paket C („Deal gewonnen“). */
const VV_BREVO_ZWECK_ALT = 'Kontakte, Deals, Aufgaben und Kampagnen der Kundengewinnung in Brevo führen; MAKE OS holt daraus stündlich nur Kennzahlen (Summen je Tag) für die Markttraktion';
const VV_BREVO_ZWECK_C = 'Kontakte, Deals, Aufgaben und Kampagnen der Kundengewinnung in Brevo führen; MAKE OS holt daraus stündlich nur Kennzahlen (Summen je Tag) für die Markttraktion; bei einem gewonnenen Deal holt MAKE OS Firma und Ansprechpartner dieses Deals für die Karte „Neuer Kunde: Projekt starten“ (Mandat, Projekt, Fulfillment erst auf Klick)';
const VV_BREVO_DATEN_ALT = 'In Brevo: Name, E-Mail, Telefon, Firma, Deals, Aufgaben, Kampagnen-Ereignisse (Öffnungen, Abmeldungen). In MAKE OS: nur Zahlen je Tag (z. B. neue SQL, gewichtete Pipeline, überfällige Aufgaben, Abmeldequote), Kennungen und Bezeichnungen der Pipelines/Stufen/Task-Typen, die Zuordnung Brevo-Nutzer → Konto — keine Kontakte, keine Namen, keine Inhalte; der API-Schlüssel nur in der Umgebung des Servers';
const VV_BREVO_DATEN_C = 'In Brevo: Name, E-Mail, Telefon, Firma, Deals, Aufgaben, Kampagnen-Ereignisse (Öffnungen, Abmeldungen). In MAKE OS: Zahlen je Tag (z. B. neue SQL, gewichtete Pipeline, überfällige Aufgaben, Abmeldequote), Kennungen und Bezeichnungen der Pipelines/Stufen/Task-Typen, die Zuordnung Brevo-Nutzer → Konto; je gewonnenem Deal: Deal-Name, Betrag, Firma (Name, Webseite, Adresse) und ein Ansprechpartner (Name, E-Mail, Telefon, Position) — nach „Projekt starten“ in Kartei und Mandat; der API-Schlüssel und das Webhook-Token nur in der Umgebung des Servers';
const VV_BREVO_LOESCHFRIST_ALT = 'Kennzahlen je Tag 400 Tage (fallen beim Abgleich heraus); Kontakte in Brevo nach den Löschfristen der Kundengewinnung — dort löschen';
const VV_BREVO_LOESCHFRIST_C = 'Kennzahlen je Tag 400 Tage (fallen beim Abgleich heraus); Karten „Neuer Kunde“ bis zum Start bzw. Verwerfen, danach 90 Tage; übernommene Kontakte nach den Fristen der Kartei; Kontakte in Brevo nach den Löschfristen der Kundengewinnung — dort löschen';
const VV_BREVO_TOMS_ALT = 'Zugang nur mit Anmeldung (zweiter Faktor), HTTPS, Bestände verschlüsselt auf der Platte, Schlüssel nur in der Umgebung des Servers und nur an api.brevo.com (keine Umleitungen), nur lesende Abfragen, höchstens 60 Anfragen je Lauf, Einstellungen nur der Inhaber';
const VV_BREVO_TOMS_C = 'Zugang nur mit Anmeldung (zweiter Faktor), HTTPS, Bestände verschlüsselt auf der Platte, Schlüssel nur in der Umgebung des Servers und nur an api.brevo.com (keine Umleitungen), höchstens 60 Anfragen je Lauf, Einstellungen nur der Inhaber; Webhook nur mit Token (zeitkonstant geprüft, gedrosselt), Inhalt des Webhooks zählt nicht (der Deal wird frisch gelesen); Karten serverseitig gefiltert (Konten „nur Business“ sehen nur die eigenen); nach Brevo geschrieben wird höchstens eine Notiz ohne Personendaten und nur, wenn eingeschaltet'

const VV_BREVO_RECHTSGRUNDLAGE_C = 'Art. 6 Abs. 1 lit. b DSGVO (Anbahnung und Durchführung von Verträgen) bzw. lit. f (Kundengewinnung, Interessenabwägung); Werbung nur mit Einwilligung bzw. nach § 7 UWG — geführt in Brevo';
const VV_BREVO_RECHTSGRUNDLAGE_E = `${VV_BREVO_RECHTSGRUNDLAGE_C}; Newsletter- und Marketing-Listen in Brevo nur mit Einwilligung (lit. a) mit vollem Nachweis`;
// Prüfung 13.11. (B2): Anfragen ohne Einwilligung kommen nur auf eine Formular-/Anfragen-Liste und nur, wenn die Newsletter-Liste benannt ist; das
// Newsletter-Formular geht nur mit Einwilligung an Brevo.
const VV_BREVO_RECHTSGRUNDLAGE = `${VV_BREVO_RECHTSGRUNDLAGE_E}; Anfragen aus Formularen (lit. b/f) nur auf eine eigene Formular-/Anfragen-Liste, nie auf die Newsletter-Liste — ohne benannte Newsletter-Liste ohne Liste; das Newsletter-Formular geht nur mit Einwilligung an Brevo`;
/** Fassung ab 13.11. Paket E (Automatik MAKE OS → Brevo) — die Fassungen davor (`…_ALT` Paket A, `…_C` Paket C) hebt `ALTE_FASSUNGEN`. */
const VV_BREVO_ZWECK_E = `${VV_BREVO_ZWECK_C}; MAKE OS legt Anfragen aus Formularen, Checks, Buchungen und Newsletter-Anmeldungen als Kontakt in Brevo an bzw. aktualisiert sie (Herkunft, Liste je Formular-Art), meldet „Ergebnis verschickt“ und „Termin gebucht“ als Ereignis und vermerkt am Deal, wenn ein Projekt abgeschlossen bzw. ein Mandat beendet ist — jede Automatik einzeln eingeschaltet vom Inhaber (Vorgabe aus)`;
const VV_BREVO_DATEN_E = `${VV_BREVO_DATEN_C}. Nach Brevo (nur mit eingeschalteter Automatik): E-Mail, Vorname, Nachname, Herkunft (Formular-Art), Liste; Ereignis-Name mit Check-Art, Datum und Link-Typ — nie Antworten, Ergebnistexte oder Beträge; am Deal eine Notiz ohne Personendaten und ggf. die Stufe`;
/** Fassung ab 13.11. „Inhalte bleiben in MAKE OS“: Newsletter-Ausgaben gehen auf Klick als Kampagnen-ENTWURF nach Brevo (Fassung E davor hebt `ALTE_FASSUNGEN`). */
const VV_BREVO_ZWECK_F = `${VV_BREVO_ZWECK_E}; Newsletter-Ausgaben schreibt MAKE OS selbst und legt sie auf Klick eines vollen Haushaltsmitglieds als ENTWURF einer E-Mail-Kampagne an die Newsletter-Liste in Brevo an — versendet wird nur in Brevo`;
// Eigenständig (nicht als Anhang an `_E`), damit der Text unter der Grenze des Säuberers bleibt (Daten ≤ 800 Zeichen — sonst würde er beim Speichern gekürzt).
/** Fassung bis zur Prüfung 13.11. (B8) — nannte beim Ansprechpartner „Telefon, Position“, die MAKE OS nie holt; `ALTE_FASSUNGEN` hebt sie. */
export const VV_BREVO_DATEN_F = 'In Brevo: Name, E-Mail, Telefon, Firma, Deals, Aufgaben, Kampagnen-Ereignisse (Öffnungen, Abmeldungen). In MAKE OS: Zahlen je Tag, Kennungen und Bezeichnungen der Pipelines/Stufen/Task-Typen, Zuordnung Brevo-Nutzer → Konto; je gewonnenem Deal Deal-Name, Betrag, Firma (Name, Webseite, Adresse) und ein Ansprechpartner (Name, E-Mail, Telefon, Position) — nach „Projekt starten“ in Kartei und Mandat. Nach Brevo (nur mit eingeschalteter Automatik): E-Mail, Vorname, Nachname, Herkunft (Formular-Art), Liste; Ereignis-Name mit Check-Art, Datum, Link-Typ — nie Antworten, Ergebnisse oder Beträge; am Deal Notiz ohne Personendaten, ggf. Stufe; auf Klick der Newsletter-Text (Titel, Text, Beitrags-Links) als Kampagnen-Entwurf an die Newsletter-Liste. Schlüssel und Token nur in der Umgebung des Servers';
// Prüfung 13.11. (B8): vom gewonnenen Deal holt MAKE OS je Ansprechpartner nur Vorname, Nachname und E-Mail (lib/brevo/gewonnen.ts `kontaktAus`).
const VV_BREVO_DATEN_G = VV_BREVO_DATEN_F.replace('ein Ansprechpartner (Name, E-Mail, Telefon, Position)', 'ein Ansprechpartner (Vorname, Nachname, E-Mail)');
const VV_BREVO_LOESCHFRIST = `${VV_BREVO_LOESCHFRIST_C}; Aufträge im Ausgang MAKE OS → Brevo 30 Tage nach Erledigung bzw. Anlage`;
const VV_BREVO_TOMS_E = `${VV_BREVO_TOMS_C.replace('nach Brevo geschrieben wird höchstens eine Notiz ohne Personendaten und nur, wenn eingeschaltet', 'nach Brevo geschrieben wird nur mit BREVO_SCHREIBEN=1 und nur, was eine eingeschaltete Automatik erlaubt')}; Ausgang MAKE OS → Brevo nur über eine Warteschlange (keine Anfrage im Formularweg, höchstens 20 Anfragen je Stunde, Backoff), Recht im Augenblick des Sendens geprüft (Art. 18, Werbesperre, Sperrliste → nichts gesendet; Anfragen nie auf die Newsletter-Liste, Marketing-Listen nur mit Einwilligung mit vollem Nachweis)`;
const VV_BREVO_TOMS_F = VV_BREVO_TOMS_E.replace('Anfragen nie auf die Newsletter-Liste', 'Anfragen nie auf die Newsletter-Liste und ohne benannte Newsletter-Liste ohne Liste, Newsletter-Formular nur mit Einwilligung');
// 13.11. spät (Kevin: „Brevo ist nur noch Versand über die Schnittstelle“): E-Mails aus Brevo-Vorlagen an EINEN Kontakt. Daten eigenständig (≤ 800).
const VV_BREVO_ZWECK = `${VV_BREVO_ZWECK_F}; transaktionale E-Mails aus Brevo-Vorlagen an EINEN Kontakt: per Klick eines vollen Haushaltsmitglieds (Kontakt-Akte, Freigabe eines Prozess-Schritts); automatisch nur Bestätigungen, die die Person selbst ausgelöst hat (Double-Opt-in nach der Newsletter-Anmeldung, Terminbestätigung nach einer Buchung) und nur mit eingeschalteter Automatik`;
const VV_BREVO_DATEN = 'In Brevo: Name, E-Mail, Telefon, Firma, Deals, Aufgaben, Kampagnen-Ereignisse (Öffnungen, Abmeldungen), Mail-Vorlagen. In MAKE OS: Zahlen je Tag, Kennungen und Bezeichnungen der Pipelines/Stufen, Zuordnung Brevo-Nutzer → Konto; je gewonnenem Deal Name, Betrag, Firma (Name, Webseite, Adresse) und ein Ansprechpartner (Vorname, Nachname, E-Mail); Angaben zu Mail-Vorlagen (Name, Betreff, Platzhalter-Namen — nie der Text); je gesendeter Vorlagen-Mail Betreff und messageId an der Aktivität. Nach Brevo (nur wenn eingeschaltet): E-Mail, Vorname, Nachname, Herkunft, Liste; Ereignisse mit Check-Art, Datum, Link-Typ (nie Antworten, Ergebnisse, Beträge); Notiz/Stufe am Deal; Newsletter-Text als Kampagnen-Entwurf; je Vorlagen-Mail Empfänger-Adresse, Name und Platzhalter-Werte';
const VV_BREVO_TOMS = `${VV_BREVO_TOMS_F}; Vorlagen-Mails nur mit BREVO_SCHREIBEN=1, im Stundenbudget, einmalig je Anfrage, Prüfung im Augenblick des Sendens (Art. 18, Werbesperre, Mail-Ampel, Vorlage aktiv; „Anwalt“-Vorlagen mit eigener Bestätigung), Vorschau ohne Personendaten und nie gespeichert, der Mailtext bleibt in Brevo`;

export function verarbeitungBrevo(jetzt: string): Verarbeitung {
  return {
    id: VV_BREVO_ID, name: 'CRM in Brevo (Kundengewinnung, Kennzahlen)',
    zweck: VV_BREVO_ZWECK,
    personen: 'Interessenten, Kunden und Ansprechpartner (in Brevo); Nutzer des Haushalts (Zuordnung Brevo-Nutzer → Konto, nur Kennungen)',
    daten: VV_BREVO_DATEN,
    rechtsgrundlage: VV_BREVO_RECHTSGRUNDLAGE,
    empfaenger: 'Brevo (Auftragsverarbeiter, AVV ablegen); Hosting der Instanz; die Kennzahlen sehen nur Konten im Haushalt des Inhabers',
    drittland: 'Brevo: Sitz und Unterauftragsverarbeiter nicht belegt — im AVV prüfen und im Empfänger-Register eintragen',
    loeschfrist: VV_BREVO_LOESCHFRIST,
    toms: VV_BREVO_TOMS,
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt), empfaengerIds: ['brevo', 'hetzner'],
  };
}

/** Die Verarbeitung „CRM in Brevo“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungBrevoNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_BREVO_ID) ? [...vorhanden] : [...vorhanden, verarbeitungBrevo(jetzt)];
}

// ── Verarbeitung „Rückmeldungen aus Brevo“ (13.11., Webhook) — idempotent nachgetragen, sobald Brevo eingerichtet ist ──
// Kevin 13.11.: „CRM bleibt in MAKE OS, Brevo ist nur noch Versand.“ Brevo meldet je versendeter Mail zurück (zugestellt, geöffnet, geklickt,
// Bounce, Spam, Abmeldung); MAKE OS ordnet über die Adresse der Kartei zu (lib/brevo/rueckmeldung.ts). Hinweis, keine Rechtsberatung.

export const VV_BREVO_RUECKMELDUNG_ID = 'vv-brevo-rueckmeldungen';

export function verarbeitungBrevoRueckmeldung(jetzt: string): Verarbeitung {
  return {
    id: VV_BREVO_RUECKMELDUNG_ID, name: 'Rückmeldungen aus Brevo (Zustellung, Öffnung, Abmeldung)',
    zweck: 'Zustellbarkeit und Wirkung der eigenen Mails (Transaktion und Newsletter) sehen, Rückläufer erkennen („Adresse prüfen“) und Abmeldungen sowie Spam-Beschwerden sofort als Werbesperre beachten',
    personen: 'Empfänger von Mails, die MAKE OS über Brevo versendet (Kontakte der Kartei, Newsletter-Abonnenten)',
    daten: 'Je Ereignis von Brevo: Art, E-Mail-Adresse (nur zum Zuordnen, bis zum Abarbeiten), Message-/Kampagnen-/Vorlagen-Kennung, Kampagnen-Name, Zeitpunkt. Gespeichert je Kontakt-Kennung: erster Tag je Stufe der jüngsten 30 Mails; am Kontakt Rückläufer (Adresse, Tag) bzw. Werbesperre mit Widerruf; Zähler je Art. Nie Betreff, Links, IP oder Gerät',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Zustellbarkeit, eigene Wirkungsmessung) bzw. lit. c i. V. m. Art. 21 Abs. 3 DSGVO und § 7 UWG (Widerspruch sofort beachten)',
    empfaenger: 'Brevo (Auftragsverarbeiter, liefert die Ereignisse); Hosting der Instanz; sehen nur Konten im Haushalt des Inhabers',
    drittland: 'Brevo: Sitz und Unterauftragsverarbeiter nicht belegt — im AVV prüfen',
    loeschfrist: 'Mail-Stufen 365 Tage nach dem ersten Ereignis, Fingerabdrücke der Ereignisse 30 Tage, Eingangs-Schlange bis zum Abarbeiten; Werbesperre und Rückläufer wie die Kartei; Art. 17 sofort',
    toms: 'Webhook nur mit Token aus der Umgebung des Servers (zeitkonstant geprüft, falsche Aufrufe gedrosselt), ohne Token aus (404); Antwort ohne Daten; Zuordnung nur über eine eindeutige Adresse der Kartei, nie über Sammeladressen; Art.-18-Kontakte bekommen nur die Werbesperre; Änderungen am Kontakt im Änderungsprotokoll nur mit Kennung und Feldnamen; Bestände verschlüsselt',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt), empfaengerIds: ['brevo', 'hetzner'],
  };
}

/** „Rückmeldungen aus Brevo“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungBrevoRueckmeldungNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_BREVO_RUECKMELDUNG_ID) ? [...vorhanden] : [...vorhanden, verarbeitungBrevoRueckmeldung(jetzt)];
}

// ── Verarbeitung „Homepage-Leads an Brevo“ (15.11., lib/brevo/lead-daten.ts) — idempotent nachgetragen, sobald Brevo eingerichtet ist ──
// Kevin 15.11.: „Die Mail-Strecken laufen in Brevo, MAKE OS liefert dafür alles, was an Daten möglich ist.“ Je Kanal ein Schalter (Vorgabe aus);
// solange er aus ist, geht nichts an Brevo (nur Probelauf). Hinweis, keine Rechtsberatung — vor dem Einschalten anwaltlich gegenlesen.

export const VV_BREVO_LEADS_ID = 'vv-brevo-leads';

export function verarbeitungBrevoLeads(jetzt: string): Verarbeitung {
  return {
    id: VV_BREVO_LEADS_ID, name: 'Homepage-Leads an Brevo (Felder und Ereignisse für die Mail-Strecken)',
    zweck: 'Die Mail-Strecken zu den Formularen der Websites laufen in Brevo; MAKE OS übergibt dafür je Kanal (Check, Terminbuchung, Vorlage, Baustein, Newsletter, Nachricht, Werbesperre) Kontaktfelder, eine Liste und ein Ereignis — je Kanal einzeln vom Inhaber eingeschaltet (Vorgabe aus), vorher als Probelauf sichtbar',
    personen: 'Personen, die ein Formular der Websites ausgefüllt haben und in der Kartei stehen (Interessenten, Kunden)',
    daten: 'Nach Brevo: E-Mail, Vorname, Nachname, Firma, Position, Mobilnummer (wenn angegeben), Kontakt-Kennung, zuständige Person, Leadkanal, Herkunft des Knopfs, Interesse, Lifecycle; Check: Art, Stufe, Punkte, Datum, Bereichswerte, schwächster Bereich, Lead-Bewertung, Bezeichnungen der gewählten Profil-Antworten (Branche, Größe, Umsatzklasse, Ziel, Start-up); Termin: Tag, Titel der Buchungsseite, Status; Vorlage und Baustein: Kennung und Titel; Newsletter: Tag und Herkunft der Bestätigung; Nachricht: Kennung des Anlasses; Werbesperre: nur das Sperrfeld. Nie: freie Texte, einzelne Antworten, Anschrift, Beträge, Bankdaten, Notizen',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Antwort auf die eigene Anfrage, Bestellung, Terminbuchung) bzw. lit. f (Betreuung von Interessenten, Interessenabwägung); Werbung und Newsletter-Liste nur mit Einwilligung (lit. a) mit vollem Nachweis bzw. nach § 7 UWG — welche Strecke in Brevo auf welches Ereignis startet, ist dort zu prüfen',
    empfaenger: 'Brevo (Auftragsverarbeiter, AVV ablegen); Hosting der Instanz',
    drittland: 'Brevo: Sitz und Unterauftragsverarbeiter nicht belegt — im AVV prüfen',
    loeschfrist: 'In MAKE OS: Aufträge im Ausgang 30 Tage nach Erledigung (danach nur Kennungen), Probelauf 90 Tage; in Brevo: mit der Löschung nach Art. 17 (MAKE OS löscht den Kontakt dort) bzw. nach den Fristen der Kartei',
    toms: 'Je Kanal ein Schalter (nur der Inhaber per Anmeldung), zusätzlich BREVO_SCHREIBEN=1 am Server; ohne beides nur Probelauf. Gesendet wird über eine Warteschlange im Stundenbudget; im Augenblick des Sendens geprüft: Art. 18 und Sperrliste → nichts, Werbesperre → nur das Sperrfeld, unbestätigte Adressen nie. Nur Felder, die Brevo kennt; Positivliste der Felder und Ereignis-Merkmale mit Wächtertest; Stand in Brevo wird nicht überschrieben (Leadkanal, Lifecycle)',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt), empfaengerIds: ['brevo', 'hetzner'],
  };
}

/** „Homepage-Leads an Brevo“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungBrevoLeadsNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_BREVO_LEADS_ID) ? [...vorhanden] : [...vorhanden, verarbeitungBrevoLeads(jetzt)];
}

// ── Verarbeitung „E-Mail (Google Workspace)“ (03.10., gmail) — idempotent nachgetragen ──
// Kevin 03.10.: Mails ziehen von IONOS zu Gmail; gelesen, zugeordnet und beantwortet wird in MAKE OS. Hinweis, keine Rechtsberatung —
// anwaltlich gegenlesen.

export const VV_EMAIL_GOOGLE_ID = 'vv-email-google';

export function verarbeitungEmailGoogle(jetzt: string): Verarbeitung {
  return {
    id: VV_EMAIL_GOOGLE_ID, name: 'E-Mail (Google Workspace)',
    zweck: 'Geschäftliche E-Mails im Postfach (Gmail, Google Workspace) lesen, den Kontakten, Firmen und Deals in MAKE OS zuordnen, beantworten (nur auf Klick) und daraus Aufgaben, Follow-ups und Termine machen',
    personen: 'Absender und Empfänger geschäftlicher Mails (Interessenten, Kunden, Partner, Dienstleister); Konten des Haushalts',
    daten: 'Absender, Empfänger, Betreff, Datum, Ausschnitt, Textkörper (reiner Text), Anhang-Metadaten (Name, Typ, Größe), Labels, Verknüpfung zu Kontakt/Firma/Deal; je Person ein Spiegel der letzten 30 Tage beim Verbinden, danach laufend; Anhänge liegen nie im Spiegel; Verbindung je Person über OAuth (Zugriffstoken nur verschlüsselt auf dem Server)',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Anbahnung und Durchführung von Verträgen) bzw. lit. f (Geschäftsbetrieb, Interessenabwägung); Antworten nur 1:1 auf Klick, Werbung nur mit Einwilligung (§ 7 UWG); Art. 18 und Werbesperre greifen',
    empfaenger: 'Google Ireland Ltd. / Google LLC (Google Workspace — Auftragsverarbeiter; Datenverarbeitungszusatz in der Workspace-Admin-Konsole bestätigen); Konten des Haushalts (je nur das eigene Postfach); Hetzner (Hosting, Spiegel); Anthropic (Manni-Entwurf auf Klick, gekapselt, nie bei eingeschränkten Personen)',
    drittland: 'Google, Anthropic: Standardvertragsklauseln bzw. Data Privacy Framework, Datenstandort laut Workspace-Einstellung — prüfen',
    loeschfrist: 'Wahrheit ist Gmail (Löschung dort, Art. 17); Spiegel in MAKE OS 180 Tage (Löschfrist „Mail-Spiegel“, einstellbar 30–730 Tage) und beim Trennen sofort; Mails einer Person fallen mit Art. 17 im Spiegel weg (Antwort nennt „dort in Gmail löschen“); Verlaufszeile in der Kontaktakte = Betreff + Link, gilt wie die Kartei',
    toms: 'Zugang nur mit Anmeldung (zwei Konten, zweiter Faktor), HTTPS, Server in Deutschland (Hetzner), Bestände verschlüsselt auf der Platte, je Person getrennt (nie für das andere Konto lesbar), Token nie im Browser und nie in Protokollen, nur die Scope gmail.modify (kein Löschen, keine Einstellungen), HTML nie gerendert (nur Text), Bilder nie geladen, Anhänge nur als Download auf Klick, Senden nie über den Dienstweg, keine Mail-Inhalte in Logs, Push nur mit OIDC-Token von Google',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}

/** Die Verarbeitung „E-Mail (Google Workspace)“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungEmailNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_EMAIL_GOOGLE_ID) ? [...vorhanden] : [...vorhanden, verarbeitungEmailGoogle(jetzt)];
}

// ── Verarbeitung „E-Mail (eigene Postfächer per IMAP/SMTP)“ — Inbox 2, 06.10.2026 ─────────────────────────────────────
export const VV_EMAIL_IMAP_ID = 'vv-email-imap';
export function verarbeitungEmailImap(jetzt: string): Verarbeitung {
  return {
    id: VV_EMAIL_IMAP_ID, name: 'E-Mail (eigene Postfächer über IMAP/SMTP)',
    zweck: 'Die eigenen Postfächer der Personen (z. B. iCloud, IONOS) in EINER Inbox lesen, nach Bereich (Privat bzw. Gesellschaft) trennen, in Fächer sortieren (ohne KI), beantworten (nur auf Klick) und daraus — nur auf Klick — Aufgaben, Termine, Belege und Einträge im Verlauf der Kontaktakte machen',
    personen: 'Absender und Empfänger der Mails (Interessenten, Kunden, Partner, Dienstleister, private Kontakte); die Konto-Personen selbst',
    daten: 'Absender, Empfänger, Betreff, Datum, Ausschnitt, Textkörper (reiner Text), Anhang-Metadaten (Name, Typ, Größe), Ordner/UID, Message-ID-Bezüge; je Person und Postfach ein Spiegel der letzten 30 Tage beim Verbinden, danach laufend; Anhänge nur auf Klick frisch vom Anbieter (nie im Spiegel); Screener-Entscheidungen je Absender-Adresse; Zugangsdaten (App-/Postfach-Passwort) nur verschlüsselt auf dem Server',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (eigene Korrespondenz ordnen und beantworten); Geschäftspostfächer zusätzlich lit. b (Anbahnung/Vertrag); private Postfächer überwiegend persönlich (Art. 2 Abs. 2 lit. c); Antworten nur 1:1 auf Klick, Werbung nur mit Einwilligung (§ 7 UWG); Art. 18 und Werbesperre greifen',
    empfaenger: 'der jeweilige Mail-Anbieter der Person (z. B. IONOS, Apple iCloud — Auftragsverarbeiter bzw. eigener Vertrag der Person); Hetzner (Hosting, Spiegel); Anthropic nur für den Manni-Entwurf auf Klick (gekapselt, nie bei eingeschränkten Personen); jede Person sieht nur ihre eigenen Postfächer',
    empfaengerIds: ['hetzner', 'ionos', 'apple-icloud-mail', 'anthropic'],
    drittland: 'IONOS: keines (EU); Apple, Anthropic: USA (Data Privacy Framework bzw. Standardvertragsklauseln) — prüfen',
    loeschfrist: 'Wahrheit ist das Postfach beim Anbieter (Löschung dort, Art. 17); Spiegel in MAKE OS 180 Tage (Löschfrist „Mail-Spiegel“, einstellbar) und höchstens 1.500 Nachrichten je Postfach; „Trennen“ löscht Spiegel, Zugang und Inbox-Zustand sofort; Mails einer Person fallen mit Art. 17 im Spiegel weg',
    toms: 'nur TLS (IMAP 993, SMTP 465/587), Zertifikat geprüft, keine Ziele im eigenen Netz; Zugangsdaten verschlüsselt je Person, nie im Browser/Export/Protokoll; Bereichstrennung auf dem Server (Business sieht nie Privates, andere Konten sehen nie fremde Postfächer); HTML nie gerendert, Bilder nie geladen, Anhänge nur als Download; Senden nie über den Dienstweg; nach abgelehnter Anmeldung keine weiteren Versuche bis zum Erneuern; keine Mail-Inhalte in Logs',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}
export function verarbeitungEmailImapNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_EMAIL_IMAP_ID) ? [...vorhanden] : [...vorhanden, verarbeitungEmailImap(jetzt)];
}

// ── Verarbeitung „E-Mail (Postfächer bei Kunden)“ — Inbox, 09.10.2026 ─────────────────────────────────────────────────
// Kevin 09.10.: „Wir haben da auch von den Kunden Postfächer.“ Eine Adresse von uns in der Domain eines Kunden (meist Google Workspace des
// Kunden), per IMAP/SMTP mit App-Passwort verbunden, Bereich = der Kunde (`m-<firmaId>`, lib/postfach/bereich.ts). Kein neuer Empfänger bei
// uns: der Mail-Anbieter ist der des KUNDEN (sein Vertrag). Ob wir dafür Auftragsverarbeiter des Kunden sind (Art. 28 — Spiegel seiner
// Korrespondenz auf unserem Server), klärt man mit dem Kunden — Hinweis, keine Rechtsberatung. Idempotent nachgetragen wie `vv-email-imap`.
export const VV_EMAIL_KUNDEN_ID = 'vv-email-kunden';
export function verarbeitungEmailKunden(jetzt: string): Verarbeitung {
  return {
    id: VV_EMAIL_KUNDEN_ID, name: 'E-Mail (Postfächer bei Kunden)',
    zweck: 'Postfächer, die Personen des Haushalts in der Domain eines Kunden haben (z. B. Google Workspace des Kunden), in der Inbox lesen, dem Kunden/Mandat zuordnen (eigener Bereich je Kunde), beantworten (nur auf Klick) und daraus — nur auf Klick — Aufgaben, Termine und Einträge im Verlauf machen',
    personen: 'Absender und Empfänger der Mails im Kundenpostfach (Beschäftigte, Kunden, Partner und Dienstleister des Kunden); die Konto-Person selbst',
    daten: 'Absender, Empfänger, Betreff, Datum, Ausschnitt, Textkörper (reiner Text), Anhang-Metadaten (Name, Typ, Größe), Ordner/UID, Message-ID-Bezüge; je Person und Postfach ein Spiegel der letzten 30 Tage beim Verbinden, danach laufend; Anhänge nur auf Klick frisch vom Mail-Server des Kunden (nie im Spiegel); App-Passwort nur verschlüsselt auf dem Server',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Durchführung des Mandats) bzw. lit. f (Korrespondenz im Mandat ordnen und beantworten); soweit der Kunde Verantwortlicher seiner Postfächer ist: nur mit seiner Freigabe und ggf. Vertrag zur Auftragsverarbeitung (Art. 28) — mit dem Kunden klären; Antworten nur 1:1 auf Klick (§ 7 UWG); Art. 18 und Werbesperre greifen',
    empfaenger: 'der Mail-Anbieter des Kunden (z. B. Google Workspace des Kunden — Vertrag des Kunden, kein Empfänger von uns); Hetzner (Hosting, Spiegel); Anthropic nur für den Manni-Entwurf auf Klick (gekapselt, nie bei eingeschränkten Personen); jede Person sieht nur ihre eigenen Postfächer, Business-Sicht je Kunde getrennt',
    empfaengerIds: ['hetzner', 'anthropic'],
    drittland: 'beim Mail-Anbieter des Kunden nach dessen Vertrag; Anthropic: Standardvertragsklauseln/Data Privacy Framework — prüfen',
    loeschfrist: 'Wahrheit ist das Postfach beim Kunden (Löschung dort, Art. 17); Spiegel in MAKE OS 180 Tage (Löschfrist „Mail-Spiegel“, einstellbar) und höchstens 1.500 Nachrichten je Postfach; „Trennen“ löscht Spiegel, App-Passwort und Inbox-Zustand sofort — spätestens bei Ende des Mandats trennen',
    toms: 'nur TLS (IMAP 993, SMTP 465/587), Zertifikat geprüft; App-Passwort (nie das Google-Passwort) verschlüsselt je Person, nie im Browser/Export/Protokoll; Bereichstrennung auf dem Server (Privat-Sicht sieht nie ein Kundenpostfach, andere Konten sehen es nie, außer ausdrücklich mit dem Team geteilt); HTML nie gerendert, Bilder nie geladen, Anhänge nur als Download; Senden nie über den Dienstweg; nach abgelehnter Anmeldung keine weiteren Versuche bis zum Erneuern; keine Mail-Inhalte in Logs',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}
export function verarbeitungEmailKundenNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_EMAIL_KUNDEN_ID) ? [...vorhanden] : [...vorhanden, verarbeitungEmailKunden(jetzt)];
}

// ── Fulfillment (10.10., FULFILLMENT_KONZEPT.md 8.1/C0) — drei Verarbeitungen, idempotent nachgetragen wie `vv-email-imap` ─────────────────
// Lieferung im Mandat (Fall, Stakeholder, Wert-Konto), die Analyse-Strecke mit beruflicher Personenrecherche (Art. 6 Abs. 1 lit. f, Art. 14 durch
// eigener Verantwortlicher — wer das ist, steht in der Einrichtung) und der Kunden-Link (Art. 6 Abs. 1 lit. b, Art. 13 auf der Seite; kommt ausgeschaltet). Hinweis, keine Rechtsberatung —
// die Texte liest der Anwalt einmal gegen (FULFILLMENT_KONZEPT.md Abschnitt 13).
export const VV_FULFILLMENT_ID = 'vv-fulfillment';
export const VV_FULFILLMENT_ANALYSE_ID = 'vv-fulfillment-analyse';
/** Regel S3 (18.10., Gesamtprüfung L3 B8): der Verantwortliche nie fest im Text — er steht in der Einrichtung (`verantwortlichAufloesen`). */
export const VV_FULFILLMENT_ANALYSE_RECHT = 'Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an der Vorbereitung des Mandats; Interessenabwägung je Dossier dokumentiert); Information der Personen nach Art. 14 durch den Verantwortlichen (Datenschutz › Verantwortlicher)';
/** Die Fassung bis 18.10. (nannte die Betreiber-Firma) — gespeicherte Bestände werden über `ALTE_FASSUNGEN` gehoben. */
const VV_FULFILLMENT_ANALYSE_RECHT_ALT = 'Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an der Vorbereitung des Mandats; Interessenabwägung je Dossier dokumentiert); Information der Personen nach Art. 14 durch MAKE als Verantwortlicher';
export const VV_KUNDENLINK_ID = 'vv-kundenlink';
export function verarbeitungenFulfillment(jetzt: string): Verarbeitung[] {
  const stand = tagVon(jetzt);
  return [
    {
      id: VV_FULFILLMENT_ID, name: 'Fulfillment (Lieferung im Mandat)',
      zweck: 'Leistungen im Mandat nach einer Prozess-Vorlage erbringen und steuern: Onboarding, Zusammenarbeits-Vereinbarung, Stakeholder-Karte (wer entscheidet, wer unterstützt), Entscheidungs-Log, Rituale, Mitschriften, Quick Wins, Wert-Konto (vorher → jetzt → Ziel), Befähigung und Wirkungsbericht.',
      personen: 'Ansprechpersonen und Beschäftigte des Kunden (als Kontakt der Kartei); die Personen des Haushalts, die das Mandat führen',
      daten: 'Kontakt-Kennung, Rolle, Einfluss, Haltung und Notiz je Stakeholder; Entscheidungen, Mitschriften (Anlass, Ergebnis, nächster Schritt, Frist), Status der Schritte, Freigaben, Zielwerte und Messungen',
      rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Vertrag mit dem Kunden) und lit. f (Führung des Mandats)',
      empfaenger: 'keine Weitergabe; Hetzner (Hosting); an den Kunden nur, was die Kunden-Ansicht zeigt (Positivliste, ohne Stakeholder-Karte)',
      empfaengerIds: ['hetzner'],
      drittland: 'keins',
      loeschfrist: 'Haltung und Notiz der Stakeholder 12 Monate nach Mandatsende (Frist „fulfillment-mandatsdaten“); der Fall so lange wie das Mandat',
      toms: 'nur Haushalt des Inhabers, Bereich Business serverseitig getrennt (Privat sieht nichts); Änderungen nur per Sitzung, Protokoll ohne Werte; verschlüsselte Bestände',
      verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand,
    },
    {
      id: VV_FULFILLMENT_ANALYSE_ID, name: 'Fulfillment: Analyse und berufliche Personenrecherche',
      zweck: 'Vor und zu Beginn eines Mandats öffentlich zugängliche Angaben über die Firma des Kunden (Markt, Wettbewerb, Außendarstellung, Vertrieb, Register) und beruflich über Personen in Leitungsfunktion zusammentragen — als Dossier mit Quelle und Datum je Aussage, Grundlage für Diagnose und Kick-off.',
      personen: 'Gesellschafter, Geschäftsführung und Leitungsfunktionen des Kunden (nur beruflich)',
      daten: 'Name, Funktion, beruflicher Werdegang, öffentliche Auftritte und Themen — je Angabe Quelle und Abrufdatum; nie private Angaben, nie besondere Kategorien',
      rechtsgrundlage: VV_FULFILLMENT_ANALYSE_RECHT,
      empfaenger: 'Hetzner (Hosting); Anthropic für die Auswertung erst nach Bestätigung je Lauf; Google Vertex AI nur für einen ausdrücklich bestätigten Tiefenbericht (nur für die auslösende Person)',
      empfaengerIds: ['hetzner', 'anthropic', 'google-vertex'],
      drittland: 'Anthropic: Standardvertragsklauseln/Data Privacy Framework — prüfen; Google Vertex AI: Verarbeitung in der EU nach Vertrag — prüfen',
      loeschfrist: 'Personenkarten 90 Tage nach Mandatsende (Frist „fulfillment-personen“, einstellbar); Entwürfe der Läufe 90 Tage; das Dossier so lange wie das Mandat',
      toms: 'Personenteil getrennt vom Dossier, nur Inhaber und Mitglieder mit vollem Zugang, Lese-Protokoll; Web-Abruf nur öffentlicher Adressen (Text, Größen- und Zeitgrenze); fremder Text nur als Daten; jeder Lauf einzeln bestätigt',
      verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand,
    },
    {
      id: VV_KUNDENLINK_ID, name: 'Fulfillment: Kunden-Link (Kunden-Ansicht, Formulare, Puls)',
      zweck: 'Dem Kunden über einen geheimen Link seinen Stand zeigen (Zeitstrahl, wartet auf euch, Wert-Konto), das Kunden-Playbook und Workbooks ausfüllen lassen, Unterlagen annehmen und den Kunden-Puls (0–10) erfragen.',
      personen: 'Ansprechpersonen des Kunden, die den Link nutzen',
      daten: 'Formular-Antworten, Puls-Wert und -Satz, Metadaten und Inhalt hochgeladener Unterlagen; der Link selbst nur als Hash',
      rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Durchführung des Mandats); Information nach Art. 13 auf der Seite',
      empfaenger: 'keine Weitergabe; Hetzner (Hosting)',
      empfaengerIds: ['hetzner'],
      drittland: 'keins',
      loeschfrist: 'Antworten und Puls-Sätze 12 Monate nach Mandatsende (Frist „fulfillment-mandatsdaten“); Unterlagen 90 Tage nach Mandatsende (Frist „fulfillment-unterlagen“), außer als Beleg übernommen',
      toms: 'kommt ausgeschaltet (Betrieb und Inhaber schalten frei); Token nur im Fragment, nur als Hash gespeichert, zeitkonstanter Vergleich; gleiche Antwort für jede Fehlerart; Drossel, Größen, Typ am Inhalt; Unterlagen verschlüsselt, erst nach Prüfung für die Analyse',
      verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand,
    },
  ];
}
export function verarbeitungenFulfillmentNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  const fehlt = verarbeitungenFulfillment(jetzt).filter(v => !vorhanden.some(x => x.id === v.id));
  return fehlt.length ? [...vorhanden, ...fehlt] : [...vorhanden];
}

// ── Formular „Angebot anfordern“ (25.10., Markttraktion › Formulare) — idempotent nachgetragen ───────────────────────────────────────
// Vertriebler (Team bzw. extern per Link) tragen Kunden ein, die ein Angebot angefragt haben; MAKE OS legt Kontakt/Firma/Deal/Angebot an und
// verschickt das Angebot über ein Postfach des Haushalts — automatisch nur mit Leitplanken, sonst nach Freigabe. Hinweis, keine Rechtsberatung.
export const VV_ANGEBOT_FORMULAR_ID = 'vv-angebot-formular';
export function verarbeitungAngebotFormular(jetzt: string): Verarbeitung {
  return {
    id: VV_ANGEBOT_FORMULAR_ID, name: 'Angebot anfordern (Vertrieb, Formular und externe Links)',
    zweck: 'Ein vom Kunden angefragtes Angebot erstellen und senden: der Vertrieb trägt Firma, Ansprechpartner und gewünschte Produkte ein; die Software legt Kontakt, Firma, Deal und Angebot an und verschickt das Angebot-PDF an die angegebene Adresse (automatisch nur zu Listenpreisen und ohne Sperren, sonst nach Freigabe).',
    personen: 'Ansprechpartner des Kunden; Vertriebler des Haushalts bzw. externe Vertriebler mit eigenem Link',
    daten: 'Firma (Name, optional Anschrift), Anrede, Vor- und Nachname, E-Mail, optional Telefon des Ansprechpartners; gewählte Produkte, gewünschter Start, interne Notiz (nur am Deal, nie im Angebot); Name und optional Adresse externer Vertriebler; Empfänger am Eingang nur als Fingerabdruck und maskiert',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Anbahnung eines Vertrags auf Anfrage des Kunden); Information nach Art. 13/14 im Datenschutzhinweis der Angebots-Mail; Werbung nur mit Einwilligung (§ 7 UWG)',
    empfaenger: 'Der Kunde selbst (Angebots-Mail); Konten des Haushalts; Hetzner (Hosting); das in den Einstellungen gewählte Absender-Postfach (Google Workspace bzw. IMAP-Anbieter — siehe die Verarbeitungen „E-Mail“)',
    empfaengerIds: ['hetzner'],
    drittland: 'keins durch dieses Formular — für das Postfach gilt dessen Eintrag',
    loeschfrist: 'Eingänge 24 Monate; Kontakt, Deal und Angebot nach den Fristen der Kartei bzw. als Geschäftsunterlage (§ 257 HGB); externe Links bis der Inhaber sie entfernt',
    toms: 'externer Link nur als Fingerabdruck gespeichert (96 Bit), widerrufbar, mit Ablauf und freigegebenen Produkten; gleiche Antwort für jede Fehlerart, Drossel, Honigtopf, Formular-Stempel, Größengrenze; einem Externen nie Bestandsdaten; Art. 18 und Werbesperre greifen vor dem Versand; Versand nur über die eine Funktion „im Auftrag“ (nur dieses Angebot, nur diese Adresse, nur das gewählte Postfach)',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}
export function verarbeitungAngebotFormularNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_ANGEBOT_FORMULAR_ID) ? [...vorhanden] : [...vorhanden, verarbeitungAngebotFormular(jetzt)];
}

// ── Follow-up-Regeln (19.12., lib/crm/followup-regel.ts) — idempotent nachgetragen ────────────────────────────────────────────────────
// Die Person gibt beim Anlegen den fertigen Mail-Text und den Stichtag frei; ohne Antwort geht genau dieser Text am Stichtag aus ihrem Postfach.
// Hinweis, keine Rechtsberatung — anwaltlich gegenlesen.
export const VV_FOLLOWUP_REGEL_ID = 'vv-followup-regel';
export function verarbeitungFollowupRegel(jetzt: string): Verarbeitung {
  return {
    id: VV_FOLLOWUP_REGEL_ID, name: 'Follow-up-Regeln (zeitversetzte Nachfass-Mail mit vorab freigegebenem Text)',
    zweck: 'Einem einzelnen Kontakt der Kartei zeitversetzt nachfassen: eine Person des Haushalts gibt Text, Empfänger, Absender-Postfach und Stichtag(e) frei; kommt bis zum Stichtag keine Antwort, geht genau dieser Text aus ihrem Postfach hinaus (nur mit eingeschalteter Automatik, sonst als Vorlage zum Klick). Dazu wird geprüft, ob der Kontakt seit dem Anlegen geantwortet hat.',
    personen: 'Der angeschriebene Kontakt (Interessent, Kunde, Partner); die Person des Haushalts, der die Regel gehört',
    daten: 'Kennung und E-Mail-Adresse des Kontakts, Betreff und Text je Stufe mit Fingerabdruck der Freigabe, Stichtage, Zustände, Zeitpunkt und Kennung der gesendeten Mail; aus dem Postfach nur das Signal „Antwort von dieser Adresse seit dem Anlegen“ (kein Inhalt); wer freigegeben hat und wann',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Anbahnung bzw. Durchführung eines Vertrags) bzw. lit. f (persönliche geschäftliche Korrespondenz); werbliche Inhalte nur mit Grundlage nach § 7 UWG; nie bei Werbesperre oder eingeschränkter Verarbeitung (Art. 18)',
    empfaenger: 'Der Kontakt selbst; Konten des Haushalts (die Regel sieht nur die Person, der sie gehört); Hetzner (Hosting); der Anbieter des Absender-Postfachs (siehe die Verarbeitungen „E-Mail“); Anthropic nur beim Formulieren des Textes im Gespräch, nie am Stichtag',
    empfaengerIds: ['hetzner', 'anthropic'],
    drittland: 'keins durch die Regel selbst — für das Postfach und das Formulieren im Gespräch gelten deren Einträge',
    loeschfrist: 'Laufende Regeln bis zum letzten Stichtag (höchstens 60 Tage); beendete Regeln 180 Tage als Nachweis, dann gelöscht; Art. 17 des Kontakts bzw. Löschen des Kontos entfernt die Regeln sofort',
    toms: 'Freigabe nur per Klick der Person in ihrer eigenen Sitzung (nie über einen Kanal oder Dienstweg), Fingerabdruck des freigegebenen Textes und Vergleich am Stichtag, kein Modell und kein Einsetzen am Stichtag, höchstens ein Versand je Stufe, Sendefenster und Tagesgrenze je Person, Schalter der Instanz (Vorgabe aus), Not-Aus hält an; frische Prüfung von Sperren, Adresse und Postfach; ohne prüfbare „keine Antwort“ kein Versand; Protokoll ohne Inhalte; jederzeit abbrechbar',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}
export function verarbeitungFollowupRegelNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_FOLLOWUP_REGEL_ID) ? [...vorhanden] : [...vorhanden, verarbeitungFollowupRegel(jetzt)];
}

// ── Verarbeitung „WhatsApp Business (Meta, Auftragsverarbeiter)“ (07.10., Inbox 2 Paket 5) — idempotent nachgetragen ──
// Kevin 06.10.: eigene Business-Nummer direkt bei Meta (Cloud API). Fakten: research/inbox/FAKTEN_WHATSAPP_IMAP.md (A4). Hinweis, keine
// Rechtsberatung — anwaltlich gegenlesen; Speicherort-Wahl (Local Storage „DE“ bzw. „No Storage“) vor der Registrierung ist ein To-do.

export const VV_WHATSAPP_ID = 'vv-whatsapp';

export function verarbeitungWhatsapp(jetzt: string): Verarbeitung {
  return {
    id: VV_WHATSAPP_ID, name: 'WhatsApp Business (Meta, Auftragsverarbeiter)',
    zweck: 'Geschäftliche Gespräche über die eigene WhatsApp-Business-Nummer: Anfragen empfangen, in der Inbox den Kontakten, Firmen und Deals zuordnen (nur auf Klick), beantworten (nur auf Klick; außerhalb des 24-Stunden-Fensters nur mit bei Meta genehmigten Vorlagen)',
    personen: 'Personen, die der Business-Nummer schreiben bzw. denen wir antworten (Interessenten, Kunden, Partner); Konten des Haushalts',
    daten: 'Telefonnummer (WhatsApp-ID), Profilname, Nachrichten (Text, Bilder, Dokumente, Sprachnachrichten, Standort, geteilte Kontakte), Zeitpunkte, Zustellstand (gesendet/zugestellt/gelesen), wer bei uns gesendet hat, Verknüpfung zu Kontakt/Firma/Deal',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Anfragen, Anbahnung und Durchführung von Verträgen) bzw. lit. f (Geschäftsbetrieb); Werbe-Vorlagen nur mit Einwilligung (§ 7 UWG) und nie bei Werbesperre; Art. 18 → nichts senden',
    empfaenger: 'WhatsApp Ireland Limited / Meta (Cloud API — Auftragsverarbeiter nach den WhatsApp Business Data Processing Terms, gelten automatisch); Konten des Haushalts (Business-Bereich); Hetzner (Hosting, Spiegel); Anthropic (Manni-Entwurf nur auf Klick, gekapselt, nie bei eingeschränkten Personen)',
    empfaengerIds: ['meta-whatsapp', 'hetzner', 'anthropic'],
    drittland: 'Meta: Verarbeitung in Meta-Rechenzentren; mit Local Storage „DE“ bleiben gespeicherte Daten in Deutschland, während der Verarbeitung bis zu 60 Minuten weltweit; Data Transfer Addendum (EU) der Data Processing Terms; Anthropic: Standardvertragsklauseln/Data Privacy Framework — prüfen',
    loeschfrist: 'Bei Meta höchstens 30 Tage (mit „No Storage“ keine dauerhafte Speicherung); in MAKE OS Spiegel 7 Jahre (Frist „WhatsApp-Spiegel“, einstellbar; Handelsbriefe § 257 HGB: 6 Jahre ab Schluss des Kalenderjahres), Medien 90 Tage (Frist „WhatsApp-Medien“); Art. 17 sofort über die Telefonnummer der Akte',
    toms: 'Webhook nur mit gültiger Signatur (HMAC-SHA256 mit dem App-Geheimnis) bzw. Verify-Token, Zugriffsschlüssel und App-Geheimnis nur in der Umgebung des Servers (nie im Browser, nie im Log), Bestände und Medien verschlüsselt auf der Platte, Server in Deutschland (Hetzner), Zugang nur Business-Bereich im Haushalt (serverseitig gefiltert), Senden nur per Einzelklick (nie Dienstweg/automatisch), keine Lesebestätigungen, Transport-Verschlüsselung von Meta (Signal-Protokoll, Schlüssel bei Meta)',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}

/** Die Verarbeitung „WhatsApp Business“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungWhatsappNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_WHATSAPP_ID) ? [...vorhanden] : [...vorhanden, verarbeitungWhatsapp(jetzt)];
}

// ── Verarbeitung „Innovations-Check der Website“ (24.10., lib/check/*) — idempotent nachgetragen, sobald der Check eingeschaltet ist ──
// Beta: Zoe mit festen Texten, keine Antwort an ein KI-Modell, Kontaktdaten erst nach dem Kurzcheck und freiwillig. Hinweis, keine
// Rechtsberatung — anwaltlich gegenlesen (offener Punkt der Bauanleitung); bei Live-KI, Sprache, Upload oder Mail-Strecke neu fassen.

export const VV_CHECK_ID = 'vv-innovations-check';
/** Bis 31.10.: ohne den Bericht per E-Mail — unveränderte Bestände hebt `ALTE_FASSUNGEN`. */
const VV_CHECK_ZWECK_ALT = 'Kostenlose Standortbestimmung für Unternehmen: Antworten per Klick auswerten (Stufe, Dimensionen, Branchenvergleich), auf Wunsch Bericht und kostenloses Gespräch, Anfrage im Kundensystem (Follow-up), Kennzahlen des Checks';
const VV_CHECK_ZWECK = 'Kostenlose Standortbestimmung für Unternehmen: Antworten per Klick auswerten (Stufe, Dimensionen, Branchenvergleich), mit Kontaktdaten der Bericht per E-Mail (einmal je Teilnahme, über den Website-Absender; der ausführliche Check zeigt ohne Kontaktdaten nur die Stufe) und das kostenlose Gespräch, Anfrage im Kundensystem (Follow-up), Kennzahlen des Checks';
const VV_CHECK_EMPFAENGER_ALT = 'Konten des Haushalts (Business-Bereich); Hetzner (Hosting) — keine Weitergabe an ein KI-Modell in dieser Fassung';
const VV_CHECK_EMPFAENGER = 'Konten des Haushalts (Business-Bereich); das Absender-Postfach der Website (Google Workspace bzw. E-Mail-Anbieter) für den Bericht per E-Mail; Hetzner (Hosting) — keine Weitergabe an ein KI-Modell in dieser Fassung';

export function verarbeitungCheck(jetzt: string): Verarbeitung {
  return {
    id: VV_CHECK_ID, name: 'Innovations-Check der Website',
    zweck: VV_CHECK_ZWECK,
    personen: 'Unternehmerinnen, Unternehmer und Mitarbeitende, die den Check ausfüllen; Konten des Haushalts (Bearbeitung)',
    daten: 'Antworten zur Firma (Klicks, Beispiel-Texte), Profil (Branche, Größe, Rolle, Ziel), freiwillig Vorname, E-Mail, Firma, Telefon, Newsletter-Wunsch, Fassung des Hinweises, Herkunft (Quelle), Ergebnis und Lead-Klasse, Zeitpunkte; Zugang je Sitzung nur über ein Zufalls-Token (gespeichert als Fingerabdruck)',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (vom Teilnehmer angefragte Auswertung, Bericht und Gespräch); Newsletter nur mit eigener Checkbox und Double-Opt-in (Art. 6 Abs. 1 lit. a, § 7 UWG)',
    empfaenger: VV_CHECK_EMPFAENGER,
    empfaengerIds: ['hetzner', 'google-workspace', 'ionos'],
    drittland: 'je nach Absender-Postfach der Website (Google Workspace: USA, Konzern); sonst keine',
    loeschfrist: 'ohne Kontaktdaten 30 Tage, mit Kontaktdaten 24 Monate nach der letzten Änderung (für den kostenlosen Re-Check); Anfrage im Kundensystem nach den Fristen der Kartei; Art. 17 sofort',
    toms: 'Öffentliche Strecke nur über eine eng gefasste Adresse, kommt ausgeschaltet; Token je Sitzung (nur als Fingerabdruck gespeichert), Drossel je Netz, Honigtopf, Mindestzeit vor den Kontaktdaten, Größengrenzen; strenge Sicherheits-Köpfe (keine Rahmen, kein Referrer, nicht indexieren); Punkte und Bewertungen nie im Browser; Bestände verschlüsselt auf der Platte, Server in Deutschland (Hetzner); Zugang zur Auswertung nur im Haushalt',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}

/** Die Verarbeitung „Innovations-Check der Website“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungCheckNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_CHECK_ID) ? [...vorhanden] : [...vorhanden, verarbeitungCheck(jetzt)];
}

// ── Verarbeitung „Social Media (Instagram, LinkedIn)“ (26.–28.10., Markttraktion › Social; nachgetragen 30.10.) — idempotent, sobald ein
// Anbieter auf der Instanz eingerichtet ist (`instagramKonfig()`/`linkedinKonfig()`). Bis 30.10. fehlte sie samt Empfängern (DATEN_NACHT_3010.md).
// Hinweis, keine Rechtsberatung — anwaltlich gegenlesen (Rolle der Plattformen, Drittland).

export const VV_SOCIAL_ID = 'vv-social';

export function verarbeitungSocial(jetzt: string): Verarbeitung {
  return {
    id: VV_SOCIAL_ID, name: 'Social Media (Instagram, LinkedIn)',
    zweck: 'Eigene Kanäle führen: Beiträge und Reels planen, von Manni vorbereiten lassen, veröffentlichen (nur nach Freigabe bzw. im vom Kanal erlaubten Rahmen), Zahlen auswerten; Kommentare und Direktnachrichten an den eigenen Instagram-Account lesen und beantworten (nur per Klick bzw. im Modus des Kanals)',
    personen: 'Personen, die kommentieren oder Nachrichten schreiben; Personen im Bild (nur mit Freigabe der Medien-Ablage); Personen einer Personenmarke; Konten des Haushalts',
    daten: 'Beiträge (Text, Bild, Video, Untertitel), Personen im Bild als Kennung der Medien-Ablage, Instagram-Kennung und Benutzername von Kommentierenden/Schreibenden, deren Texte und Zeitpunkte, eigene Antworten (wer bei uns geantwortet hat), Zahlen der Beiträge, Zugriffstoken (verschlüsselt, nur Server)',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (eigene Öffentlichkeitsarbeit, Antworten auf Nachrichten an den eigenen Account) bzw. lit. b (Anfragen); Personen im Bild nur mit Einwilligung bzw. Freigabe der Medien-Ablage (Art. 6 Abs. 1 lit. a, KUG); Werbung nur nach § 7 UWG',
    empfaenger: 'Meta Platforms Ireland (Instagram) bzw. LinkedIn Ireland — Veröffentlichung, Nachrichten und Statistiken; Konten des Haushalts (Kanal „nur die Person“: nur diese); Hetzner (Hosting); Anthropic (Entwürfe, Texte Dritter gekapselt)',
    empfaengerIds: ['meta-instagram', 'linkedin', 'hetzner', 'anthropic'],
    drittland: 'Meta- bzw. LinkedIn-Konzern (USA) — Garantie prüfen; Anthropic: Standardvertragsklauseln',
    loeschfrist: 'Kommentare und Direktnachrichten 180 Tage (Spiegel; Original bei Instagram); Beiträge und Zahlen bis der Kanal entfernt wird; Zugriffstoken bis zum Trennen; Art. 17 sofort',
    toms: 'Verbinden nur per Anmeldung beim Anbieter (OAuth, einmaliger state), Token verschlüsselt nur auf dem Server (nie im Browser, nie im Log), Medien für Instagram nur über kurzlebige Links (60 Min., nur Fingerabdruck gespeichert), Antworten nur per Klick oder im ausdrücklich gewählten Modus mit Tageslimit und Not-Aus, Texte Dritter an die KI nur gekapselt, Bestände verschlüsselt auf der Platte, Server in Deutschland (Hetzner)',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}

// ── Verarbeitung „Newsletter-Anmeldung über die Website“ (30.10., lib/newsletter/*) — idempotent nachgetragen, sobald die Anmeldung eingerichtet ist ──
// Double-Opt-in: Anmeldung auf der Seite, Bestätigungsmail aus dem gewählten Business-Postfach, Klick → Kontakt mit Einwilligung „Newsletter“ und
// vollem Nachweis. Der Versand der Ausgaben bleibt Handarbeit (Versandwerkzeug, eigener Eintrag „Newsletter-Werkzeug“ im Empfänger-Register).
// Hinweis, keine Rechtsberatung — anwaltlich gegenlesen.

export const VV_NEWSLETTER_ID = 'vv-newsletter-anmeldung';

export function verarbeitungNewsletter(jetzt: string): Verarbeitung {
  return {
    id: VV_NEWSLETTER_ID, name: 'Newsletter-Anmeldung über die Website',
    zweck: 'Anmeldung zum Newsletter über die öffentliche Seite mit Double-Opt-in: Bestätigungsmail mit Link, nach dem Klick Kontakt im Kundensystem mit der Einwilligung „Newsletter“ samt Nachweis; Empfängerliste für den Versand (Handarbeit im Versandwerkzeug)',
    personen: 'Personen, die sich für den Newsletter anmelden; Konten des Haushalts (Verwaltung)',
    daten: 'E-Mail-Adresse, Vorname (freiwillig), Wortlaut und Fassung der Einwilligung, Zeitpunkte von Anmeldung, Bestätigungsmail und Bestätigung, Übernahme ins Kundensystem; Zugang zur Bestätigung nur über ein Zufalls-Token (gespeichert als Fingerabdruck, nur bis zur Bestätigung)',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. a DSGVO (Einwilligung, § 7 Abs. 2 Nr. 2 UWG); Nachweis nach Art. 7 Abs. 1 DSGVO',
    empfaenger: 'Konten des Haushalts (Business-Bereich); das gewählte Absender-Postfach (Google Workspace bzw. E-Mail-Anbieter) für die Bestätigungsmail; Hetzner (Hosting); das Versandwerkzeug erst beim Versand der Ausgaben (eigener Eintrag)',
    empfaengerIds: ['hetzner', 'google-workspace', 'ionos'],
    drittland: 'je nach Absender-Postfach (Google Workspace: USA, Konzern)',
    loeschfrist: 'unbestätigte Anmeldungen 30 Tage nach der letzten Änderung; bestätigte, solange die Einwilligung besteht (danach bleibt der Nachweis an der Akte); Art. 17 sofort',
    toms: 'Öffentliche Seite nur über eine eng gefasste Adresse, kommt ausgeschaltet; dieselbe Antwort für jede Adresse (Arbeit nach der Antwort); Token nur im Fragment des Links und nur als Fingerabdruck gespeichert, gilt 7 Tage, einmalig; höchstens 3 Bestätigungsmails je Adresse und Tag; Drossel je Netz, Honigtopf, signierter Formular-Stempel (Mindestzeit), Größengrenzen; Bestätigung erst nach Klick (nicht beim Öffnen des Links); strenge Sicherheits-Köpfe; Art. 18, Werbesperre und Sperrliste werden vor jeder Mail und jeder Einwilligung geprüft; Bestände verschlüsselt auf der Platte',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}

/** Die Verarbeitung „Social Media“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungSocialNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_SOCIAL_ID) ? [...vorhanden] : [...vorhanden, verarbeitungSocial(jetzt)];
}

/** Die Verarbeitung „Newsletter-Anmeldung über die Website“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungNewsletterNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_NEWSLETTER_ID) ? [...vorhanden] : [...vorhanden, verarbeitungNewsletter(jetzt)];
}

// ── Verarbeitung „Kontaktformular der Website“ (31.10., Website-Anbau, lib/kontaktformular/*) — idempotent nachgetragen, sobald es eingeschaltet ist ──
// Der Eingang läuft über den Anfrage-Weg in die Kartei (Aktivität, Einwilligung „Antwort auf Anfrage“, Follow-up) — kein eigener Bestand, keine Mail.
// Hinweis, keine Rechtsberatung — anwaltlich gegenlesen.

export const VV_KONTAKTFORMULAR_ID = 'vv-kontaktformular';

export function verarbeitungKontaktformular(jetzt: string): Verarbeitung {
  return {
    id: VV_KONTAKTFORMULAR_ID, name: 'Kontaktformular der Website',
    zweck: 'Nachrichten über das Kontaktformular der Website annehmen, als Anfrage im Kundensystem festhalten (Person, Aktivität, Follow-up „Anfrage beantworten“) und persönlich beantworten',
    personen: 'Personen, die über die Website schreiben; Konten des Haushalts (Bearbeitung)',
    daten: 'Vorname, Nachname (freiwillig), E-Mail-Adresse, Firma und Telefon (freiwillig), Text der Nachricht, Zeitpunkt; trifft die Adresse eine vorhandene Person, nur als „Adresse unbestätigt“ an deren Akte (Prüfung von Hand)',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Anfrage vor einem möglichen Vertrag) bzw. lit. f (Beantwortung der Nachricht); keine Einwilligung in Werbung',
    empfaenger: 'Konten des Haushalts (Business-Bereich); Hetzner (Hosting)',
    empfaengerIds: ['hetzner'],
    drittland: 'keines',
    loeschfrist: 'wie die Kartei: ohne weiteren Kontakt Prüfung nach 24 Monaten (Löschfrist „kontakte“); Art. 17 sofort',
    toms: 'Öffentliche Seite nur über eine eng gefasste Adresse, kommt ausgeschaltet; dieselbe Antwort für jede Adresse (verrät nie, was die Kartei kennt); Drossel je Netz, Honigtopf, signierter Formular-Stempel (Mindestzeit), Größengrenzen; strenge Sicherheits-Köpfe; Art. 18, Werbesperre und Sperrliste prüft der Anfrage-Weg; vorhandene Personen nur „Adresse unbestätigt“ (keine Agenten, keine Prozesse); kein Modellaufruf; Bestände verschlüsselt auf der Platte',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}

/** Die Verarbeitung „Kontaktformular der Website“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungKontaktformularNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_KONTAKTFORMULAR_ID) ? [...vorhanden] : [...vorhanden, verarbeitungKontaktformular(jetzt)];
}

// ── Verarbeitung „Manni auf WhatsApp (Meta, Manni-Kanal)“ (08.10., Roadmap Lücke 5) — idempotent nachgetragen, sobald die Manni-Nummer eingerichtet ist ──
// Kevin 08.10. (R5): „Zweite Business-Nummer nur für Manni.“ Nur die Personen des Haushalts, je Person mit Einwilligung. Hinweis, keine
// Rechtsberatung — anwaltlich gegenlesen; Speicherort-Wahl (Local Storage „DE“ bzw. „No Storage“) vor der Registrierung der Nummer.

export const VV_MANNI_WHATSAPP_ID = 'vv-zoe-whatsapp';

export function verarbeitungManniWhatsapp(jetzt: string): Verarbeitung {
  return {
    id: VV_MANNI_WHATSAPP_ID, name: 'Manni auf WhatsApp (Meta, Manni-Kanal)',
    zweck: 'Manni erreicht die Personen des Haushalts auf dem Handy: Briefing am Morgen, Wochenstart, Rückblick, Erinnerungen, Sicherheits-Hinweise — ohne Ausnahme nur neutrale Hinweise mit Link; die Person schreibt Manni Fragen, „Aufgabe: …“/„Notiz: …“ (nur als Vorschlag in ihre Freigaben) und Sprachnachrichten (abgelegt, keine Transkription)',
    personen: 'Personen des Haushalts mit Konto, die ihre Nummer selbst verbunden und eingewilligt haben — keine Dritten (Nachrichten fremder Nummern werden nur gezählt)',
    daten: 'Handynummer der Person, Nachweis der Einwilligung und der Ausnahme, Zeitpunkte (24-h-Fenster), Nachrichten der Person an Manni (Text bis zur Verarbeitung; Sprachnachrichten als Datei), Hinweise von Manni (ohne Ausnahme ohne Inhalte), Verweise auf eigene Vorschläge',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. a DSGVO — Einwilligung der Person, jederzeit widerrufbar („STOP“ oder „Trennen“); Inhalte nur mit der gesonderten Ausnahme „Inhalte senden“; Gesundheitswerte zusätzlich nur mit der Art.-9-Einwilligung der Person',
    empfaenger: 'WhatsApp Ireland Limited / Meta (Cloud API — Auftragsverarbeiter nach den WhatsApp Business Data Processing Terms, gelten automatisch); Hetzner (Hosting); Anthropic (Manni beantwortet Fragen — derselbe Weg wie im Browser, KI-Tor und Einwilligungen gelten)',
    empfaengerIds: ['meta-zoe-kanal', 'hetzner', 'anthropic'],
    drittland: 'Meta: Verarbeitung in Meta-Rechenzentren; mit Local Storage „DE“ bleiben gespeicherte Daten in Deutschland, während der Verarbeitung bis zu 60 Minuten weltweit; Data Transfer Addendum (EU) der Data Processing Terms; Anthropic: Standardvertragsklauseln/Data Privacy Framework — prüfen',
    loeschfrist: 'Bei Meta höchstens 30 Tage; in MAKE OS: Nummer bis „STOP“/„Trennen“, Nachrichten nur bis zur Verarbeitung (Antworten im Manni-Verlauf), Sprachnachrichten 30 Tage, Nachweis der Einwilligung bis das Konto gelöscht wird',
    toms: 'Eigene Nummer, eigene Meta-App, eigener Webhook (nur mit gültiger Signatur), Schlüssel nur in der Umgebung des Servers, Nummer per Code von genau dieser Nummer bestätigt, Kanal je Person getrennt (nur die Person selbst verwaltet ihn, Dienstweg 403), Nummer nur maskiert im Browser, ohne Ausnahme nur neutrale Texte (Prüfung im Code), Aufgaben/Notizen nur als Vorschlag, Freigabe nur des eigenen Vorschlags mit Kennung, Sprachnachrichten verschlüsselt auf der Platte, Server in Deutschland (Hetzner)',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}

/** Die Verarbeitung „Manni auf WhatsApp“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungManniWhatsappNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_MANNI_WHATSAPP_ID) ? [...vorhanden] : [...vorhanden, verarbeitungManniWhatsapp(jetzt)];
}

// ── Verarbeitungen „Gesellschafts-Register“ und „Kapazität“ (DSGVO-Prüfung 04.10.) — idempotent nachgetragen ──
// Kevin 04.10.: „DSGVO und Datenschutz — alles verbessern, anpassen.“ Hinweis, keine Rechtsberatung — anwaltlich gegenlesen.

export const VV_ORGANISATION_NAMEN: Record<string, string> = {
  'vv-gesellschaften': 'Gesellschafts-Register (Gesellschafter, Organe, Beschlüsse, Verträge)',
  'vv-kapazitaet': 'Kapazitätsplanung (Arbeitszeit, Urlaub, Zuweisungen)',
};
export const VV_ORGANISATION_IDS = Object.keys(VV_ORGANISATION_NAMEN);

/** Löschfrist der Kapazitätsplanung (seit dem DSGVO-Nachtrag 04.10. mit der 30-Tage-Frist für deaktivierte Team-Personen). */
const KAPA_LOESCHFRIST_0410 = 'bis zur Löschung durch Person bzw. Inhaber; Team-Personen ohne Konto: 30 Tage nach dem Deaktivieren automatisch (Morgenlauf; Reaktivieren davor erhält alles); Erholung wird nicht gespeichert (Rechnung im Speicher höchstens 60 s)';
/** Seit 05.10. mit den festgehaltenen Wochenplänen (24 Monate). */
const KAPA_LOESCHFRIST_0510 = `${KAPA_LOESCHFRIST_0410}; festgehaltene Wochenpläne (montags) 24 Monate je Woche`;
/** Seit 05.10. (DSGVO-Grundlagen) auch für entfernte Konten. */
const KAPA_LOESCHFRIST = `${KAPA_LOESCHFRIST_0510}; Konto entfernt: Kapazitätsdaten und Plan-Zeilen beim nächsten Morgenlauf`;
/** Löschfrist des Registers (DSGVO-Nachtrag 04.10.: Unterlagen bleiben nach dem endgültigen Löschen in der Ablage). */
const GES_LOESCHFRIST = 'Papierkorb 30 Tage; Verträge/Beschlüsse als Geschäftsunterlagen 6 bzw. 10 Jahre (§ 257 HGB); Unterlagen in der Dateiablage bleiben auch nach dem endgültigen Löschen einer Gesellschaft bzw. eines Vertrags erhalten (Aufbewahrungspflicht, Bezug als „(gelöscht)“ lesbar); Art. 17 einer Person tilgt ihre Kennung (auch im Papierkorb), Cap-Table und Vertrag bleiben';
/**
 * Anthropic SCC statt DPF (09.10., Kevin 08.10.: „Register korrigieren“): Anthropic ist nicht im EU-US Data Privacy Framework. Die Drittland-
 * Sätze, die NUR Anthropic betreffen, werden gehoben, solange sie unverändert sind (Startbestand und Manni); gemischte Sätze (Google, Apple,
 * GitHub …) bleiben, wie sie sind — dort steht weiter „prüfen“.
 */
const START_DRITTLAND_ALT = 'Anthropic (USA) nur für KI-Auswertung: Standardvertragsklauseln / Data Privacy Framework — prüfen';
const START_DRITTLAND = 'Anthropic (USA) nur für KI-Auswertung: Standardvertragsklauseln (Anthropic ist nicht im EU-US Data Privacy Framework)';
const VV_MANNI_DRITTLAND_ALT = 'USA: Data Privacy Framework bzw. Standardvertragsklauseln — prüfen';
const VV_MANNI_DRITTLAND = 'USA (Anthropic): Standardvertragsklauseln — Anthropic ist nicht im EU-US Data Privacy Framework; Gesundheit, Privat-Finanzen und Familie über das Anbieter-Tor nur in der EU (Google Vertex, Region eu), sobald eingerichtet';
/**
 * Medien (09.10., Nachzug Paket 5/4c): seit den KI-Medien gehen Fotos auf Klick auch als Vorlage an die Bild-KI (Google Vertex, nur mit Einwilligung
 * „KI“ aller erkennbaren Personen) und KI-Bilder/-Videos entstehen dort — Empfänger, Kennungen und Drittland nennen das. Alte Fassungen werden gehoben.
 */
const VV_MEDIEN_EMPFAENGER_ALT = 'Haushalt/Team (Privat nur die Person bzw. Alben „Haushalt“); Hetzner (Server und Object Storage, Deutschland — nur Chiffrat); Anthropic nur für Medien, die ausdrücklich einem Head gegeben sind (Vorschaubild ≤ 1568 px, nie Minderjährige)';
const VV_MEDIEN_EMPFAENGER = `${VV_MEDIEN_EMPFAENGER_ALT}; Google Cloud Vertex AI nur auf Klick: Business-Fotos als Vorlage für die Bild-KI (nur mit Einwilligung „KI“ aller erkennbaren Personen, nie Minderjährige, nur mit dem Schalter „Bilder an die KI“) und KI-erzeugte Bilder/Videos`;
const VV_MEDIEN_DRITTLAND_ALT = 'Speicher keines (Hetzner, Deutschland); Anthropic: USA — Standardvertragsklauseln, prüfen';
const VV_MEDIEN_DRITTLAND = 'Speicher keines (Hetzner, Deutschland); Anthropic: USA — Standardvertragsklauseln (nicht im EU-US Data Privacy Framework); Google Vertex (Bilder, Video): global bzw. USA — Data Privacy Framework und Standardvertragsklauseln';
const VV_MEDIEN_EMPFAENGER_IDS: readonly string[] = ['hetzner', 'anthropic', 'google-vertex'];
/**
 * Gesundheit (09.10., „Auftrag an Agenten je Person, Gesundheits-Unterlagen“): eigene Unterlagen (Arztbrief, Laborwerte, Trainingsplan) und der eigene
 * Auftrag an den Gesundheits-Head gehören jetzt dazu. Alte Fassungen werden gehoben.
 */
const VV_GESUNDHEIT_ZWECK_ALT = 'Eigene Gesundheit verstehen und planen: Körperwerte, Sport, Haut-Tagebuch, Gesundheits-Log, Ernährung';
const VV_GESUNDHEIT_ZWECK = `${VV_GESUNDHEIT_ZWECK_ALT}, eigene Unterlagen und der eigene Auftrag an den Gesundheits-Agenten`;
const VV_GESUNDHEIT_DATEN_ALT = 'Gesundheitsdaten (Art. 9): Erholung, Schlaf, Belastung (WHOOP), Trainings, Haut-Tagebuch, Gesundheits-Log, Ernährungsprofil';
const VV_GESUNDHEIT_DATEN = `${VV_GESUNDHEIT_DATEN_ALT}, selbst hochgeladene Unterlagen (verschlüsselt; Text nur an den eigenen Gesundheits-Agenten und nur mit Einwilligung (b)), eigener Auftrag an den Gesundheits-Agenten`;
/** Konten (16.10., „Gerät merken“): gemerkte Geräte des zweiten Faktors gehören dazu. Alte Fassung wird gehoben. */
const VV_KONTEN_DATEN_ALT = 'Name, Hauptadresse und bis zu drei weitere Anmelde-Adressen, Passwort-Hash und Salz, zweiter Faktor (Geheimnis, Hashes der Wiederherstellungscodes), Rolle, Haushalt; Anmeldeprotokoll: Zeit, Ergebnis, Art, Netzadresse (höchstens 300 Einträge, rollierend)';
const VV_KONTEN_DATEN = 'Name, Hauptadresse und bis zu drei weitere Anmelde-Adressen, Passwort-Hash und Salz, zweiter Faktor (Geheimnis, Hashes der Wiederherstellungscodes, gemerkte Geräte: Hash des Geräte-Tokens, grobe Beschreibung aus dem Browser, angelegt/zuletzt/Ablauf, höchstens 10 je Konto, 90 Tage — keine Netzadresse), Rolle, Haushalt; Anmeldeprotokoll: Zeit, Ergebnis, Art, Netzadresse (höchstens 300 Einträge, rollierend)';
/** Empfänger-Kennungen, die eine neuere Fassung ergänzt — nur, solange die gespeicherte Liste GENAU eine alte ist (von Hand Geändertes bleibt). */
const ALTE_EMPFAENGER_IDS: Record<string, { alt: readonly (readonly string[])[]; neu: readonly string[] }> = {
  'vv-medien': { alt: [['hetzner', 'anthropic']], neu: VV_MEDIEN_EMPFAENGER_IDS },
  // 31.10.: der Bericht der Checks geht per E-Mail über den Website-Absender.
  [VV_CHECK_ID]: { alt: [['hetzner']], neu: ['hetzner', 'google-workspace', 'ionos'] },
};
/** Fassungen, die der Nachtrag ersetzt, solange niemand sie von Hand geändert hat (vorhandene Verzeichnisse). */
const ALTE_FASSUNGEN: Record<string, Partial<Record<keyof Verarbeitung, { alt: string | string[]; neu: string }>>> = {
  'vv-gesellschaften': { loeschfrist: { alt: 'Papierkorb 30 Tage; Verträge/Beschlüsse als Geschäftsunterlagen 6 bzw. 10 Jahre (§ 257 HGB); Art. 17 einer Person tilgt ihre Kennung (auch im Papierkorb), Cap-Table und Vertrag bleiben', neu: GES_LOESCHFRIST } },
  'vv-kapazitaet': { loeschfrist: { alt: ['bis zur Löschung durch Person bzw. Inhaber; Erholung wird nicht gespeichert (Rechnung im Speicher höchstens 60 s); offen: Einträge deaktivierter Team-Personen', KAPA_LOESCHFRIST_0410, KAPA_LOESCHFRIST_0510], neu: KAPA_LOESCHFRIST } },
  'vv-zoe': { drittland: { alt: VV_MANNI_DRITTLAND_ALT, neu: VV_MANNI_DRITTLAND } },
  'vv-medien': { empfaenger: { alt: VV_MEDIEN_EMPFAENGER_ALT, neu: VV_MEDIEN_EMPFAENGER }, drittland: { alt: VV_MEDIEN_DRITTLAND_ALT, neu: VV_MEDIEN_DRITTLAND } },
  'vv-gesundheit': { zweck: { alt: VV_GESUNDHEIT_ZWECK_ALT, neu: VV_GESUNDHEIT_ZWECK }, daten: { alt: VV_GESUNDHEIT_DATEN_ALT, neu: VV_GESUNDHEIT_DATEN } },
  'vv-konten': { daten: { alt: VV_KONTEN_DATEN_ALT, neu: VV_KONTEN_DATEN } },
  [VV_KALENDER_GOOGLE_ID]: { zweck: { alt: VV_KAL_GOOGLE_ZWECK_ALT, neu: VV_KAL_GOOGLE_ZWECK }, daten: { alt: VV_KAL_GOOGLE_DATEN_ALT, neu: VV_KAL_GOOGLE_DATEN }, toms: { alt: VV_KAL_GOOGLE_TOMS_ALT, neu: VV_KAL_GOOGLE_TOMS } },
  [VV_FULFILLMENT_ANALYSE_ID]: { rechtsgrundlage: { alt: VV_FULFILLMENT_ANALYSE_RECHT_ALT, neu: VV_FULFILLMENT_ANALYSE_RECHT } },
  // 31.10.: Bericht per E-Mail über den Website-Absender.
  // 13.11. (Brevo Paket C): „Deal gewonnen“ holt Firma und Ansprechpartner eines gewonnenen Deals.
  [VV_BREVO_ID]: {
    zweck: { alt: [VV_BREVO_ZWECK_ALT, VV_BREVO_ZWECK_C, VV_BREVO_ZWECK_E, VV_BREVO_ZWECK_F], neu: VV_BREVO_ZWECK }, daten: { alt: [VV_BREVO_DATEN_ALT, VV_BREVO_DATEN_C, VV_BREVO_DATEN_E, VV_BREVO_DATEN_F, VV_BREVO_DATEN_G], neu: VV_BREVO_DATEN },
    loeschfrist: { alt: [VV_BREVO_LOESCHFRIST_ALT, VV_BREVO_LOESCHFRIST_C], neu: VV_BREVO_LOESCHFRIST }, toms: { alt: [VV_BREVO_TOMS_ALT, VV_BREVO_TOMS_C, VV_BREVO_TOMS_E, VV_BREVO_TOMS_F], neu: VV_BREVO_TOMS },
    rechtsgrundlage: { alt: [VV_BREVO_RECHTSGRUNDLAGE_C, VV_BREVO_RECHTSGRUNDLAGE_E], neu: VV_BREVO_RECHTSGRUNDLAGE },
  },
  [VV_CHECK_ID]: { zweck: { alt: VV_CHECK_ZWECK_ALT, neu: VV_CHECK_ZWECK }, empfaenger: { alt: VV_CHECK_EMPFAENGER_ALT, neu: VV_CHECK_EMPFAENGER }, drittland: { alt: 'keine', neu: 'je nach Absender-Postfach der Website (Google Workspace: USA, Konzern); sonst keine' } },
};

export function verarbeitungenOrganisation(jetzt: string): Verarbeitung[] {
  const stand = tagVon(jetzt);
  const toms = 'Zugang nur im Haushalt des Inhabers mit Anmeldung (zweiter Faktor), Trennung serverseitig (fremder Haushalt/Testkunde → 403), HTTPS, Server in Deutschland (Hetzner), Bestände verschlüsselt auf der Platte, nächtliche verschlüsselte Sicherung, Änderungsprotokoll nur mit Kennungen/Feldnamen (nie Werte)';
  return [
    {
      id: 'vv-gesellschaften', name: VV_ORGANISATION_NAMEN['vv-gesellschaften'],
      zweck: 'Führung der eigenen Gesellschaften: Steckbrief, Gesellschafterliste/Cap-Table, Organe (Geschäftsführung, Prokura, Beirat), Beschlüsse, Beteiligungen und Verträge mit Fristen und Erinnerungen',
      personen: 'Gesellschafter, Organmitglieder und Vertragspartner (Personen des Haushalts oder CRM-Kontakte); Konten des Haushalts',
      daten: 'Bezug nur als Kennung (Konto bzw. CRM-Kontakt/-Firma), Nennbetrag, Einlage, Stimmrecht, Klauseln, Funktion und Zeitraum, Vertragsart/-titel/-status/-fristen, Unterlagen (Dateiablage, verschlüsselt); keine Namen Dritter im Register selbst',
      rechtsgrundlage: 'Art. 6 Abs. 1 lit. c DSGVO (Gesellschafterliste § 40 GmbHG, Aufbewahrung § 257 HGB / § 147 AO), lit. b (Verträge mit der Person), lit. f (Führung der eigenen Gesellschaften)',
      empfaenger: 'Konten des Haushalts; Hetzner (Hosting, Auftragsverarbeitung); Anthropic (Manni liest das Register auf Frage — nur Kennungen, keine Kontaktnamen); Glocke/Telegram nur neutral („Eine Vertragsfrist naht“)',
      drittland: 'Anthropic (USA) nur für Manni: Standardvertragsklauseln / Data Privacy Framework — prüfen',
      loeschfrist: GES_LOESCHFRIST,
      toms, verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand,
    },
    {
      id: 'vv-kapazitaet', name: VV_ORGANISATION_NAMEN['vv-kapazitaet'],
      zweck: 'Realistische Planung: verfügbare Arbeitszeit je Person gegen den Aufwand von Meilensteinen/Zielen und wiederkehrende Mandats-/Kundenzeit; Engpässe sichtbar machen',
      personen: 'Personen des Teams (Konten des Haushalts, Team-Personen ohne Konto wie Mitarbeitende/Freie)',
      daten: 'Stunden je Woche, Urlaub und feste Blöcke (Titel nur für die Person selbst sichtbar), Zuweisungen Person × Mandat/Kunde (Kennung), Termine im Arbeitsfenster (nur Dauer/Anzahl, aus dem Kalender), gemessene Business-Fokuszeit, montags festgehaltener Wochenplan (verfügbar ohne Erholungs-Faktor, geplant je Meilenstein/Zuweisung — nur Kennungen); aus Gesundheitsdaten NUR ein Team-Faktor (Erholung), wenn die Person in der Kapazität selbst eingewilligt hat (Vorgabe aus, Zeitpunkt als Nachweis) UND ihre Gesundheit mit allen Konten des Haushalts teilt — der Wert nie gespeichert, nie im Business-Index, nie an Manni',
      rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO / § 26 BDSG (Arbeitszeitplanung im Beschäftigungs- bzw. Auftragsverhältnis), lit. f (realistische Planung); Erholungs-Faktor: Art. 9 Abs. 2 lit. a (ausdrückliche, widerrufbare Einwilligung der Person in der Kapazität) — Einwilligungstext und Freiwilligkeit bei Beschäftigten (§ 26 Abs. 2 BDSG) prüfen',
      empfaenger: 'Personen des Haushalts (Einzelwerte der Erholung und Ausnahme-Titel nur die Person selbst); Hetzner (Hosting)',
      drittland: 'keines',
      loeschfrist: KAPA_LOESCHFRIST,
      toms: `${toms}; Privatfilter serverseitig (fuerBetrachter), Index ohne Gesundheits-Ableitung (ohneGesundheit)`, verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand,
    },
  ];
}

/**
 * Ist `vorher` → `nachher` genau das Heben einer bekannten alten Fassung (`ALTE_FASSUNGEN`)? Für die Update-Probe (16.10.): Heben ist kein
 * Verlust. `norm` = dieselbe Kürzung, mit der die Probe Werte festhält (sonst Identität).
 */
export function alteFassungGehoben(id: string, feld: string, vorher: string, nachher: string, norm: (t: string) => string = t => t): boolean {
  const f = (ALTE_FASSUNGEN[id] as Record<string, { alt: string | string[]; neu: string }> | undefined)?.[feld];
  if (!f) return false;
  return (Array.isArray(f.alt) ? f.alt : [f.alt]).some(t => norm(t) === vorher) && norm(f.neu) === nachher;
}

/**
 * Fehlende Verarbeitungen „Gesellschafts-Register“/„Kapazität“ ergänzen (idempotent; vorhandene — auch geänderte — bleiben).
 * DSGVO-Nachtrag 04.10.: eine unveränderte alte Fassung (`ALTE_FASSUNGEN`) wird auf die neue gehoben — von Hand Geändertes bleibt.
 */
export function verarbeitungenOrganisationNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  const da = new Set(vorhanden.map(v => v.id));
  const dazu = verarbeitungenOrganisation(jetzt).filter(v => !da.has(v.id));
  let gehoben = false;
  const neu = vorhanden.map(v => {
    const f = ALTE_FASSUNGEN[v.id];
    if (!f) return v;
    let x = v;
    for (const [k, w] of Object.entries(f) as [keyof Verarbeitung, { alt: string | string[]; neu: string }][]) {
      if ((Array.isArray(w.alt) ? w.alt : [w.alt]).includes(String(x[k]))) { x = { ...x, [k]: w.neu }; gehoben = true; }
    }
    return x;
  });
  return dazu.length || gehoben ? [...neu, ...dazu] : [...vorhanden];
}

// ── Verantwortlicher im Verzeichnis: EINE Quelle (05.10., Paket „DSGVO-Grundlagen im Code“) ──
// Früher stand im Feld `verantwortlich` ein fester Name (Startbestand) bzw. der Anzeigename der Gesellschaft (UG_NAME) — drei Stellen,
// drei verschiedene Angaben. Jetzt steht dort der Platzhalter VERANTWORTLICH_EINRICHTUNG, aufgelöst aus der Einrichtung
// (lib/datenschutz/einrichtung.ts `verantwortlichAufloesen`). Unveränderte alte Fassungen werden gehoben; was jemand von Hand
// eingetragen hat, bleibt. Die alten festen Namen stehen hier nur als Fingerabdruck (SHA-256, gekürzt) — kein Name im Code.
const ALTE_VERANTWORTLICHE = new Set(['b5537dcde8cd44109c31cbab39db8a16', '460c542df6eebc66dfe3c80f81b8adce']);
const fingerabdruck = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 32);
/** Ist das eine unveränderte alte Fassung (fester Name aus dem Startbestand oder der Gesellschafts-Anzeigename)? */
export const verantwortlichAlt = (t: string | undefined): boolean => !!t && (t === UG_NAME || ALTE_VERANTWORTLICHE.has(fingerabdruck(t.trim())));

/** Alte feste Verantwortliche → Platzhalter (idempotent; gibt dieselbe Liste zurück, wenn nichts zu heben ist). */
export function verantwortlichHeben(vorhanden: readonly Verarbeitung[]): Verarbeitung[] {
  if (!vorhanden.some(v => verantwortlichAlt(v.verantwortlich))) return [...vorhanden];
  return vorhanden.map(v => (verantwortlichAlt(v.verantwortlich) ? { ...v, verantwortlich: VERANTWORTLICH_EINRICHTUNG } : v));
}

/**
 * Das Verzeichnis vollständig machen — EINE Stelle für alle Nachträge (Stammdaten, System › Datenschutz, Export):
 * Startbestand (wenn leer), Netzwerken, Organisation (Register/Kapazität), Google-Kalender/-Mail (wenn Google eingerichtet), WhatsApp (wenn eingerichtet),
 * und alte feste Verantwortliche heben. Idempotent: `geaendert` = false, wenn nichts zu tun war.
 */
// ── Verzeichnis einer fremden Instanz (15.10., Abnahme 2 C22) ────────────────────────────────────────────────────────────────────
// Die Startwerte nennen die Infrastruktur des Betreibers (Rechenzentrum, Code und Vault auf GitHub, Wächter der Sicherung) und Repo-
// Dokumente. Außerhalb der Betreiber-Instanz bekommt ein NEU angelegter Eintrag diese neutrale Fassung (Hosting = „Betreiber der Instanz“,
// passend zum Platzhalter im Empfänger-Register); gespeicherte Einträge fasst das nie an. Rein.
const VV_NEUTRAL: [string | RegExp, string][] = [
  ['Brain (Wissensbasis, Vault auf GitHub)', 'Brain (Wissensbasis, Vault)'],
  ['GitHub (privates Repository des Vaults, Abgleich alle 10 Minuten); ', ''],
  ['; Healthchecks (nur Ping); GitHub (Außenprüfung: nur Erreichbarkeit)', ''],
  ['; GitHub: USA — prüfen', ''],
  ['Git-Historie nur über das dokumentierte Verfahren (DATENARCHITEKTUR.md); ', ''],
  [/,\s*(?:[\w-]+\/)?[A-Z][A-Z0-9_]+\.md\b/g, ''],
  [/\s*\((?:[\w-]+\/)?[A-Z][A-Z0-9_]+\.md\b[^()]*\)/g, ''],
  [/Hetzner/g, 'Betreiber der Instanz'],
];
export function verarbeitungNeutral(v: Verarbeitung): Verarbeitung {
  const text = (t: string) => VV_NEUTRAL.reduce((s, [a, b]) => (typeof a === 'string' ? s.split(a).join(b) : s.replace(a, b)), t);
  const aus = Object.fromEntries(Object.entries(v).map(([k, w]) => [k, typeof w === 'string' && k !== 'id' ? text(w) : w])) as unknown as Verarbeitung;
  return v.empfaengerIds ? { ...aus, empfaengerIds: v.empfaengerIds.filter(id => !NUR_BETREIBER_EMPFAENGER.includes(id)) } : aus;
}

// ── Verarbeitung „Unterlagen per E-Mail über die Website“ (31.10., lib/unterlagen/*) — nachgetragen, sobald Website-Absender und Katalog da sind ──
// Kevin 31.10.: große Vorlagen der Website gibt es nur per Mail. Hinweis, keine Rechtsberatung — anwaltlich gegenlesen.

export const VV_UNTERLAGEN_ID = 'vv-website-unterlagen';

export function verarbeitungUnterlagen(jetzt: string): Verarbeitung {
  return {
    id: VV_UNTERLAGEN_ID, name: 'Unterlagen per E-Mail über die Website',
    zweck: 'Große Vorlagen der Website (Arbeitshefte, Tabellen) auf Anforderung per E-Mail schicken: Mail mit Download-Links (7 Tage gültig), Anfrage im Kundensystem (Follow-up), auf Wunsch die Newsletter-Anmeldung (eigener Eintrag, Double-Opt-in)',
    personen: 'Personen, die auf der Website eine Unterlage anfordern; Konten des Haushalts (Bearbeitung der Anfrage)',
    daten: 'Vorname, E-Mail-Adresse, Firma (freiwillig), welche Unterlage, Zeitpunkt; kein eigener Bestand — die Anforderung steht als Anfrage in der Kartei; der Download-Link trägt nur Kennung der Unterlage und Ablauf (signiert), nie die Adresse; Zähler je Adresse und Tag nur als Fingerabdruck im Arbeitsspeicher',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (von der Person angeforderte Zusendung und Antwort auf ihre Anfrage); Newsletter nur mit eigener Checkbox und Double-Opt-in (Art. 6 Abs. 1 lit. a, § 7 UWG)',
    empfaenger: 'Konten des Haushalts (Business-Bereich); das Absender-Postfach der Website (Google Workspace bzw. E-Mail-Anbieter) für die Mail; Hetzner (Hosting)',
    empfaengerIds: ['hetzner', 'google-workspace', 'ionos'],
    drittland: 'je nach Absender-Postfach der Website (Google Workspace: USA, Konzern)',
    loeschfrist: 'Anfrage im Kundensystem nach den Fristen der Kartei (ohne weitere Interaktion Prüfung nach 24 Monaten); die Mail im Postfach des Absenders nach dessen Fristen; Art. 17 sofort',
    toms: 'Öffentliche Schnittstelle nur über eine eng gefasste Adresse, aus ohne Website-Absender; dieselbe Antwort für jede Adresse (Arbeit nach der Antwort); höchstens 3 Mails je Adresse und Tag über alle Website-Mails; Drossel je Netz, Honigtopf, Größengrenze; Download nur aus dem Katalog im nicht öffentlichen Ordner, als Anhang mit nosniff und sandbox; Art. 18, Werbesperre und Sperrliste werden vor jeder Mail geprüft; fester Text, keine KI',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}

/** Die Verarbeitung „Unterlagen per E-Mail über die Website“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungUnterlagenNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_UNTERLAGEN_ID) ? [...vorhanden] : [...vorhanden, verarbeitungUnterlagen(jetzt)];
}

// ── Verarbeitung „Bausteine bestellen über die Website“ (31.10., lib/bausteine/*) — nachgetragen, sobald der Bestellweg eingeschaltet ist ──
// Kevin 31.10.: Bausteine B2B auf Rechnung, Lieferung per Klick. Hinweis, keine Rechtsberatung — anwaltlich gegenlesen.

export const VV_BAUSTEINE_ID = 'vv-bausteine';

export function verarbeitungBausteine(jetzt: string): Verarbeitung {
  return {
    id: VV_BAUSTEINE_ID, name: 'Bausteine bestellen über die Website',
    zweck: 'Bestellungen digitaler Arbeitspakete (Bausteine) von Unternehmen annehmen, als Anfrage im Kundensystem festhalten, Rechnung vorbereiten und nach Prüfung per Klick stellen, Rechnung und Download-Links an die bestellende Person schicken, Eingangsbestätigung',
    personen: 'Personen, die für ihr Unternehmen auf der Website bestellen; Konten des Haushalts (Prüfung, Freigabe)',
    daten: 'Vor- und Nachname, Firma, Rechnungsanschrift, USt-IdNr. (freiwillig), E-Mail-Adresse, Telefon (freiwillig), bestellter Baustein und Preis, Bestätigung „Unternehmer“, Fassung und Zeitpunkt der Bestellbedingungen, Status, Rechnung (im Finanzplan); der Download-Link trägt nur Bestell-Kennung und Ablauf (signiert), nie die Adresse',
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Vertrag auf Bestellung); Aufbewahrung von Rechnung und Bestellung Art. 6 Abs. 1 lit. c (§ 147 AO, § 257 HGB); keine Einwilligung in Werbung',
    empfaenger: 'Konten des Haushalts (Business-Bereich); das Absender-Postfach der Website (Google Workspace bzw. E-Mail-Anbieter) für Eingangsbestätigung und Lieferung; Hetzner (Hosting)',
    empfaengerIds: ['hetzner', 'google-workspace', 'ionos'],
    drittland: 'je nach Absender-Postfach der Website (Google Workspace: USA, Konzern)',
    loeschfrist: 'abgelehnte Bestellungen 90 Tage nach der Entscheidung; gelieferte 6 Jahre ab Ende des Lieferjahres (§ 257 HGB), die Rechnung nach den Fristen des Finanzplans (10 Jahre, § 147 AO); Anfrage in der Kartei nach deren Fristen; Art. 17 sofort, soweit keine Aufbewahrungspflicht besteht',
    toms: 'Öffentliche Schnittstelle nur über eng gefasste Adressen, kommt ausgeschaltet (Gesellschaft, Website-Absender und Verantwortlicher Pflicht); dieselbe Antwort für jede Adresse; Drossel je Netz, Honigtopf, signierter Formular-Stempel, Größengrenzen; Rechnung und Lieferung nur nach dem Klick einer Person mit Sitzung (nie Dienstweg, nie Manni); Rechnung über den einen Stell-Weg (Nummernkreis, PDF, E-Rechnung), Versand über den einen Sendeweg mit Beleg-Prüfung; Download nur mit signiertem Token, nur solange geliefert und nicht storniert, als Anhang mit nosniff und sandbox; Eingangsbestätigung höchstens 3 Website-Mails je Adresse und Tag, nie an Art. 18/Werbesperre/Sperrliste; fester Text, keine KI; Bestände verschlüsselt',
    verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand: tagVon(jetzt),
  };
}

/** Die Verarbeitung „Bausteine bestellen über die Website“ ergänzen, falls sie fehlt (vorhandene — auch von Hand geänderte — bleiben unverändert). */
export function verarbeitungBausteineNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  return vorhanden.some(v => v.id === VV_BAUSTEINE_ID) ? [...vorhanden] : [...vorhanden, verarbeitungBausteine(jetzt)];
}

export function verzeichnisVervollstaendigen(vorhanden: readonly Verarbeitung[], jetzt: string, opt: { ohneNamenswechsel?: boolean; google?: boolean; icloud?: boolean; whatsapp?: boolean; whoop?: boolean; brevo?: boolean; zoeWhatsapp?: boolean; zuliefererAus?: boolean; betreiber?: boolean; check?: boolean; social?: boolean; newsletter?: boolean; kontaktformular?: boolean; unterlagen?: boolean; bausteine?: boolean } = {}): { liste: Verarbeitung[]; geaendert: boolean } {
  let l: Verarbeitung[] = vorhanden.length ? [...vorhanden] : verarbeitungenStart(jetzt);
  l = verarbeitungenNachtragen(l, jetzt);
  l = verarbeitungenOrganisationNachtragen(l, jetzt);
  if (opt.google) { l = verarbeitungKalenderNachtragen(l, jetzt); l = verarbeitungEmailNachtragen(l, jetzt); }
  // iCloud (06.10.): sobald der Haushalts-Kalender oder eine Verbindung je Person besteht (`icloudInGebrauch`).
  if (opt.icloud) l = verarbeitungIcloudNachtragen(l, jetzt);
  if (opt.whatsapp) l = verarbeitungWhatsappNachtragen(l, jetzt);
  // WHOOP (08.10.): sobald die App auf der Instanz eingerichtet ist (`whoopKonfiguriert`).
  if (opt.whoop) l = verarbeitungWhoopNachtragen(l, jetzt);
  // Brevo (13.11.): sobald der Schlüssel am Server liegt (`brevoKonfiguriert`).
  if (opt.brevo) l = verarbeitungBrevoLeadsNachtragen(verarbeitungBrevoRueckmeldungNachtragen(verarbeitungBrevoNachtragen(l, jetzt), jetzt), jetzt);
  // Manni auf WhatsApp (08.10.): sobald die Manni-Nummer eingerichtet ist (`zoeWhatsappEingerichtet`).
  if (opt.zoeWhatsapp) l = verarbeitungManniWhatsappNachtragen(l, jetzt);
  // Innovations-Check der Website (24.10.): sobald er eingeschaltet ist (`ladeCheckEinstellungen().aktiv`).
  if (opt.check) l = verarbeitungCheckNachtragen(l, jetzt);
  // Social Media (30.10. nachgetragen): sobald Instagram oder LinkedIn auf der Instanz eingerichtet ist (`socialEingerichtet`).
  if (opt.social) l = verarbeitungSocialNachtragen(l, jetzt);
  // Newsletter-Anmeldung über die Website (30.10.): sobald sie eingerichtet ist (eingeschaltet mit Absender-Postfach, `newsletterEingerichtet`).
  if (opt.newsletter) l = verarbeitungNewsletterNachtragen(l, jetzt);
  // Kontaktformular der Website (31.10.): sobald es eingeschaltet ist (`kontaktformularEingerichtet`).
  if (opt.kontaktformular) l = verarbeitungKontaktformularNachtragen(l, jetzt);
  // Unterlagen per E-Mail über die Website (31.10.): sobald Website-Absender und Katalog da sind (`unterlagenEingerichtet`).
  if (opt.unterlagen) l = verarbeitungUnterlagenNachtragen(l, jetzt);
  // Bausteine bestellen über die Website (31.10.): sobald der Bestellweg eingeschaltet ist (`bausteineEingerichtet`).
  if (opt.bausteine) l = verarbeitungBausteineNachtragen(l, jetzt);
  l = verarbeitungenPlattformNachtragen(l, jetzt);
  l = verarbeitungEmailImapNachtragen(l, jetzt);
  l = verarbeitungEmailKundenNachtragen(l, jetzt);
  // Fulfillment (10.10.): Lieferung im Mandat, Analyse mit beruflicher Personenrecherche, Kunden-Link.
  l = verarbeitungenFulfillmentNachtragen(l, jetzt);
  // Formular „Angebot anfordern“ (25.10.).
  l = verarbeitungAngebotFormularNachtragen(l, jetzt);
  // Follow-up-Regeln (19.12.).
  l = verarbeitungFollowupRegelNachtragen(l, jetzt);
  l = alteFassungenHeben(l);
  // 14.12. (ZOE heißt Manni): unveränderte Einträge mit dem alten Namen ziehen auf den Standardtext nach — nur wenn das Feld WÖRTLICH dem
  // Standardtext mit „ZOE“ statt „Manni“ entspricht (von Hand geänderte bleiben). Der Standard kommt aus demselben Bau, ohne diese Hebung.
  if (!opt.ohneNamenswechsel && l.some(v => Object.values(v).some(w => typeof w === 'string' && /\bZOE/.test(w)))) {
    const alle = { google: true, icloud: true, whatsapp: true, whoop: true, brevo: true, zoeWhatsapp: true, check: true, social: true, newsletter: true, kontaktformular: true, unterlagen: true, bausteine: true, ohneNamenswechsel: true };
    l = namenswechselHeben(l, verzeichnisVervollstaendigen([], jetzt, alle).liste);
  }
  l = verantwortlichHeben(l);
  // Mac-Zulieferer aus (08.10., Lücke 10): die Verarbeitung „Zulieferung vom Rechner …“ findet nicht mehr statt → archiviert (nie gelöscht).
  if (opt.zuliefererAus !== undefined) l = zuliefererVerarbeitungArchivieren(l, opt.zuliefererAus, jetzt);
  // Außerhalb der Betreiber-Instanz (15.10., Abnahme 2 C22): NEU angelegte Einträge ohne die Infrastruktur des Betreibers — gespeicherte bleiben.
  if (opt.betreiber === false) { const da = new Set(vorhanden.map(v => v.id)); l = l.map(v => (da.has(v.id) ? v : verarbeitungNeutral(v))); }
  const geaendert = l.length !== vorhanden.length || l.some((v, i) => v !== vorhanden[i] && JSON.stringify(v) !== JSON.stringify(vorhanden[i]));
  return { liste: geaendert ? l : [...vorhanden], geaendert };
}

// ── Mac-Zulieferer aus (08.10., Lücke 10) — Verarbeitung archivieren statt löschen ──
// `vv-mac-m365` beschreibt die Zulieferung vom Rechner (Kalender, Erinnerungen, Adressbuch) und Microsoft 365 (nicht angebunden,
// der KEMARIS-Kalender liefert nichts). Ist der Zulieferer aus, findet die Verarbeitung nicht mehr statt: der Eintrag bleibt als
// Nachweis, bekommt `archiviert` (Tag + Grund, `durch: 'zulieferer-aus'`) — und verliert die Marke wieder, wenn der Zulieferer
// erneut läuft (nur die automatische, nie eine von Hand gesetzte). Idempotent; Texte bleiben unberührt.
export const VV_MAC_ID = 'vv-mac-m365';
export const ZULIEFERER_ARCHIV_GRUND = 'Mac-Zulieferer abgeschaltet: Erinnerungen und Adressbuch kommen nicht mehr vom Rechner (Erinnerungen als Aufgaben übernommen, Kontakte in der Kartei); Kalender und Mail holt der Server selbst. Microsoft 365 ist nicht angebunden — bei Anbindung neu erfassen.';
export function zuliefererVerarbeitungArchivieren(l: readonly Verarbeitung[], aus: boolean, jetzt: string): Verarbeitung[] {
  let anders = false;
  const neu = l.map(v => {
    if (v.id !== VV_MAC_ID) return v;
    if (aus && !v.archiviert) { anders = true; return { ...v, archiviert: { am: tagVon(jetzt), grund: ZULIEFERER_ARCHIV_GRUND, durch: 'zulieferer-aus' as const } }; }
    if (!aus && v.archiviert?.durch === 'zulieferer-aus') { anders = true; const { archiviert: _a, ...rest } = v; return rest; }
    return v;
  });
  return anders ? neu : [...l];
}

// ── Verzeichnis vervollständigt (05.10., Punkt 5 des Pakets): alle Verarbeitungen der Plattform ──
// Das Verzeichnis kannte bis hierher das CRM, Netzwerken, Register und Kapazität. Es fehlten: Konten, Terminbuchung, Gesundheit (Art. 9),
// Familie, Finanzen, Manni/KI, Brain/Vault, Telegram, Mac-Zulieferer/M365, Aufgaben + Zeit, Kampagnen/Scoring, Sicherungen/Protokolle, Bauplan.
// Idempotent nach `id` nachgetragen; von Hand Geändertes bleibt. Hinweis, keine Rechtsberatung — anwaltlich gegenlesen (datenschutz/).

export const VV_PLATTFORM_NAMEN: Record<string, string> = {
  'vv-konten': 'Nutzerkonten und Anmeldeprotokoll',
  'vv-buchung': 'Terminbuchung (öffentliche Buchungsseiten)',
  'vv-gesundheit': 'Gesundheit, Sport und Körperwerte (Art. 9)',
  'vv-familie': 'Familie und Partnerschaft',
  'vv-finanzen': 'Finanzen, Haushalt und Rechnungen',
  'vv-zoe': 'Manni und KI-Auswertung (auch automatische Läufe)',
  'vv-brain': 'Brain (Wissensbasis, Vault auf GitHub)',
  // 24.12. (Privat-Vault, getrennt vom Business-Vault)
  'vv-privat-vault': 'Privater Bereich im Brain (eigener Vault je Person)',
  'vv-telegram': 'Hinweise per Telegram',
  // 18.12. (Vision Control als Handy-App)
  'vv-push': 'Hinweise per Push aufs Gerät',
  'vv-mac-m365': 'Zulieferung vom Rechner und Microsoft 365 (Postfach, Kalender, Kontakte)',
  'vv-aufgaben-zeit': 'Aufgaben, Zeit und Fokus',
  'vv-kampagnen': 'Newsletter, Kampagnen und Scoring (Profiling)',
  'vv-sicherungen': 'Sicherungen, Server- und Sicherheitsprotokolle',
  'vv-bauplan': 'Bauplan (Verbesserungen, Bildschirmfotos)',
  // 09.10. (Medien unterwegs, Paket 5)
  'vv-medien': 'Fotos und Videos (Medien unterwegs, Marketing-Freigabe)',
};
export const VV_PLATTFORM_IDS = Object.keys(VV_PLATTFORM_NAMEN);

export function verarbeitungenPlattform(jetzt: string): Verarbeitung[] {
  const stand = tagVon(jetzt);
  const v = (id: string, x: Omit<Verarbeitung, 'id' | 'name' | 'toms' | 'verantwortlich' | 'stand'> & { toms?: string }): Verarbeitung => ({ id, name: VV_PLATTFORM_NAMEN[id], ...x, toms: x.toms ? `${TOMS_BASIS}; ${x.toms}` : TOMS_BASIS, verantwortlich: VERANTWORTLICH_EINRICHTUNG, stand });
  const USA = 'USA: Data Privacy Framework bzw. Standardvertragsklauseln — prüfen';
  return [
    v('vv-konten', { zweck: 'Bereitstellung der Anwendung: Anmeldung, Sitzungen, zweiter Faktor, Einladungen, Schutz vor Missbrauch (Anmelde-Bremse, Alarm bei neuem Netz)', personen: 'Nutzerinnen und Nutzer der Instanz (Haushalt, Team, eingeladene Personen)', daten: VV_KONTEN_DATEN, rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung), lit. f bzw. Art. 32 (Sicherheit, Anmeldeprotokoll)', empfaenger: 'nur intern; Hetzner (Hosting); Telegram nur für den Anmelde-Alarm der Person selbst (neutral)', empfaengerIds: ['hetzner', 'telegram'], drittland: 'keines (Telegram ohne Personendaten Dritter)', loeschfrist: 'Konto bis zum Entfernen; Anmeldeprotokoll rollierend (die letzten 300 Einträge); Sitzungen laufen ab bzw. werden beim Abmelden widerrufen' }),
    v('vv-buchung', { zweck: 'Terminanfragen über öffentliche Buchungsseiten annehmen, bestätigen und vorbereiten', personen: 'Gäste, die einen Termin anfragen', daten: 'Name, E-Mail, Firma, Anliegen, gewählter Termin, Nachweis der Kenntnisnahme des Hinweises (Wortlaut, Fassung, Zeitpunkt), Status, Schlüssel-Hash der Status-Seite', rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (vorvertragliche Maßnahme auf Anfrage)', empfaenger: 'die Person der Buchungsseite; Hetzner; der Kalender der Person (Apple iCloud bzw. Google) nach Bestätigung', empfaengerIds: ['hetzner', 'apple-icloud', 'google-workspace'], drittland: USA, loeschfrist: 'nicht bestätigte/abgelehnte/abgesagte/abgelaufene Anfragen 30 Tage nach der letzten Änderung, bestätigte 30 Tage nach dem Termin (Frist „buchungen“, einstellbar); danach gilt die Frist der Kartei', toms: 'keine Cookies, nichts von fremden Servern, Honigtopf, Drosselung, Status-Link nur mit Schlüssel' }),
    v('vv-gesundheit', { zweck: VV_GESUNDHEIT_ZWECK, personen: 'die Person selbst (Konto); andere Konten nur, wenn sie „Teilen“ einschaltet', daten: VV_GESUNDHEIT_DATEN, rechtsgrundlage: 'Art. 9 Abs. 2 lit. a DSGVO — ausdrückliche Einwilligung durch eigenes Erfassen bzw. Verbinden; Teilen nur auf Schalter; in der Kapazität nur mit gesonderter Einwilligung als Team-Faktor', empfaenger: 'nur die Person (und wem sie teilt); Hetzner; WHOOP als Quelle (eigener Verantwortlicher); Anthropic nur für die eigenen Werte der fragenden Person', empfaengerIds: ['hetzner', 'whoop', 'anthropic'], drittland: USA, loeschfrist: 'bis die Person sie löscht bzw. ihr Konto entfernt wird', toms: 'nie im Business-Index, nie in Prompts für andere, kein Gesundheitskontext im Code' }),
    v('vv-familie', { zweck: 'Familie und Partnerschaft des Haushalts: Rituale, Menschen mit Geburtstag, gemeinsame Planung', personen: 'Personen des Haushalts, Familienmitglieder und Freunde', daten: 'Name, Geburtstag, Beziehung, Notizen, Rituale', rechtsgrundlage: 'überwiegend persönlich-familiär (Art. 2 Abs. 2 lit. c DSGVO); soweit nicht: Art. 6 Abs. 1 lit. f', empfaenger: 'nur der Haushalt; Hetzner; Anthropic nur im eigenen Manni-Kontext', empfaengerIds: ['hetzner', 'anthropic'], drittland: USA, loeschfrist: 'bis zur Löschung durch den Haushalt; eine verknüpfte CRM-Person verliert bei Art. 17 nur die Verknüpfung' }),
    v('vv-finanzen', { zweck: 'Haushalts- und Geschäftsfinanzen: Konten, Buchungen, Rechnungen, Liquidität, Steuern, Finanzplanung', personen: 'Personen des Haushalts; Kunden und Zahlungspartner auf Rechnungen und Buchungen', daten: 'Buchungen (Betrag, Verwendungszweck, Gegenpartei), Rechnungen (Kunde, Leistung, Betrag), IBAN (im Browser maskiert), Steuerdaten', rechtsgrundlage: 'Art. 6 Abs. 1 lit. b, c DSGVO (Buchführung, § 147 AO, § 257 HGB), lit. f (Planung)', empfaenger: 'Haushalt (Business-Sicht ohne Privates für Team-Konten); Steuerberatung auf Weitergabe; Hetzner; Anthropic für den Finanzchef (gekapselt)', empfaengerIds: ['hetzner', 'anthropic'], drittland: USA, loeschfrist: 'Rechnungen und Buchungsbelege 8 bzw. 10 Jahre ab Jahresende (§ 147 AO, § 257 HGB); sonst bis zur Löschung durch den Haushalt' }),
    v('vv-zoe', { zweck: 'Assistenz durch Manni: Fragen beantworten, Entwürfe, Vorschläge zur Freigabe, automatische Läufe (Morgen-/Abendlauf, Heads, Markttraktion, Durchsicht) — jede Wirkung nach außen nur nach Freigabe', personen: 'die fragende Person; Personen, die in gekapselten Arbeitsfeldern vorkommen (Kontakte, Absender, Teilnehmende)', daten: 'Gesprächsverlauf, Gedächtnis-Fakten, Protokoll (Kennungen, Feldnamen), Vorschläge; an den KI-Anbieter nur gekapselte Ausschnitte — nie private Notizen, nie eingeschränkte/gesperrte Personen, IBAN maskiert', rechtsgrundlage: 'Art. 6 Abs. 1 lit. b (Nutzung), lit. f DSGVO (Unterstützung der Arbeit, Interessenabwägung); keine Entscheidung mit Rechtswirkung (Art. 22) — Human-in-the-Loop', empfaenger: 'Anthropic (Auftragsverarbeiter); Hetzner', empfaengerIds: ['anthropic', 'hetzner'], drittland: VV_MANNI_DRITTLAND, loeschfrist: 'Gespräche 12 Monate, Gedächtnis 24 Monate ohne Erneuerung, Protokoll/entschiedene Vorschläge 90 Tage, Entscheidungen 36 Monate (Löschfristen-Tabelle)', toms: 'Text Dritter läuft durch fremd() und darf nur Vorschläge auslösen; Agenten einzeln abschaltbar; Modell-Drossel je Person' }),
    v('vv-brain', { zweck: 'Wissensbasis des Haushalts (Vault): Notizen, Berichte, Suche und Konsolidierung; Spiegel ausgewählter App-Inhalte', personen: 'Personen, die in Notizen genannt sind (Geschäftskontakte, Partner)', daten: 'Notizen und Berichte (Freitext), Such-Index', rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Wissensmanagement des Geschäftsbetriebs)', empfaenger: 'Haushalt; GitHub (privates Repository des Vaults, Abgleich alle 10 Minuten); Hetzner; Anthropic (Suche/Fragen, gekapselt)', empfaengerIds: ['github', 'hetzner', 'anthropic'], drittland: USA, loeschfrist: 'bis zur Löschung im Vault; Git-Historie nur über das dokumentierte Verfahren (DATENARCHITEKTUR.md); Such-Index zieht sofort nach' }),
    v('vv-privat-vault', { zweck: 'Private Notizen der Person in einem eigenen Vault, getrennt vom Business-Vault (eigener Ordner je Person und „Gemeinsam“ des Haushalts); Reha-Tagebuch und Gesprächszettel vor Arzt- und Therapieterminen aus eigenen Einträgen; Lesen und Anlegen durch Manni nur im Modus Privat und erst nach dem Ja der Person', personen: 'die Person selbst; im Ordner „Gemeinsam“ die Personen des Haushalts', daten: 'Notizen (Freitext); im Ordner Gesundheit Angaben zur eigenen Gesundheit (Art. 9)', rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Bereitstellung der Anwendung für die Person); Gesundheit: Art. 9 Abs. 2 lit. a DSGVO — ausdrückliche Einwilligung (verarbeiten bzw. an die KI)', empfaenger: 'die Person selbst; Hetzner (Server); Anthropic nur gekapselt beim Lesen durch Manni, Gesundheit nur mit Einwilligung', empfaengerIds: ['hetzner', 'anthropic'], drittland: USA, loeschfrist: 'bis zur Löschung durch die Person; mit dem Konto gelöscht (Konto-Löschen), im Konto-Export enthalten', toms: 'eigener Ordner außerhalb des Business-Vaults, Pfad- und Symlink-Prüfung, nie in Hintergrund- oder Agentenläufen, nie überschreiben' }),
    v('vv-telegram', { zweck: 'Neutrale Hinweise aufs Telefon (Fristen, Alarm, Tagesbericht des Head of IT)', personen: 'Personen des Haushalts, die Telegram verbunden haben', daten: 'Chat-Kennung, neutrale Hinweistexte ohne Namen Dritter', rechtsgrundlage: 'Art. 6 Abs. 1 lit. a DSGVO (die Person verbindet selbst) bzw. lit. f', empfaenger: 'Telegram (eigener Verantwortlicher, kein AVV möglich)', empfaengerIds: ['telegram'], drittland: 'außerhalb der EU, ohne Garantie — deshalb nie Daten Dritter', loeschfrist: 'Verknüpfung bis zum Trennen; Nachrichten im Telegram-Konto der Person' }),
    v('vv-push', { zweck: 'Neutrale Hinweise aufs eigene Gerät (eine Freigabe wartet, ein Bericht liegt bereit)', personen: 'Personen des Haushalts, die Push auf einem Gerät eingeschaltet haben', daten: 'Adresse des Geräts beim Push-Dienst, Geräte-Schlüssel, grobe Geräte-Art, Zeitpunkt; Hinweistext fest und neutral, für das Gerät verschlüsselt', rechtsgrundlage: 'Art. 6 Abs. 1 lit. a DSGVO (die Person schaltet Push je Gerät selbst ein; Widerruf durch Ausschalten)', empfaenger: 'Push-Dienst des Browser-Herstellers des Geräts (eigener Verantwortlicher, kein AVV möglich)', empfaengerIds: ['push-dienste'], drittland: 'USA möglich — deshalb nie Inhalte und nie Daten Dritter im Hinweis', loeschfrist: 'bis zum Ausschalten bzw. bis der Dienst das Abo als erloschen meldet; sonst mit dem Konto' }),
    v('vv-mac-m365', { zweck: 'Postfach, Kalender, Erinnerungen und Adressbuch des Inhabers in MAKE OS anzeigen und zuordnen (Zulieferung vom Rechner bzw. Microsoft Graph)', personen: 'Absender und Empfänger von Mails, Teilnehmende von Terminen, Kontakte des Adressbuchs', daten: 'Mail-Köpfe und Vorschau, Termine samt Teilnehmern, Erinnerungen, Adressbuch-Einträge (Zwischenspeicher)', rechtsgrundlage: 'Art. 6 Abs. 1 lit. b, f DSGVO (Geschäftsbetrieb)', empfaenger: 'nur der Inhaber; Microsoft (Auftragsverarbeiter); Apple iCloud; Hetzner', empfaengerIds: ['microsoft-365', 'apple-icloud', 'hetzner'], drittland: USA, loeschfrist: 'Postfach-Zwischenspeicher 30 Tage, Kalender-Zwischenspeicher 12 Monate; Wahrheit beim Anbieter (Löschung dort)' }),
    v('vv-aufgaben-zeit', { zweck: 'Aufgaben, Projekte, Meilensteine und Ziele führen; Zeit und Fokus messen und planen', personen: 'Personen des Haushalts/Teams; in Aufgaben genannte Kontakte', daten: 'Aufgaben (Titel, Beschreibung, Fälligkeit, Zuständigkeit, Verweise), Dateien zu Aufgaben, Fokus-Blöcke und gemessene Zeiten je Person', rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO / § 26 BDSG (Arbeitsorganisation), lit. f', empfaenger: 'Haushalt/Team; Hetzner; Anthropic (Manni-Vorschläge, gekapselt)', empfaengerIds: ['hetzner', 'anthropic'], drittland: USA, loeschfrist: 'Papierkorb 30 Tage; sonst bis zur Löschung; Art. 17 einer Person tilgt Namen und Verweise in Aufgaben' }),
    v('vv-kampagnen', { zweck: 'Kampagnen und Newsletter an Personen mit Einwilligung; Lead-Score und Qualifizierung zur Priorisierung der Ansprache', personen: 'Interessenten, Kontakte mit Einwilligung', daten: 'Einwilligungs-Nachweis (Double-Opt-in), Kampagnen-Schritte, Öffnungen/Klicks (beim Versanddienst), Scoring-Antworten und Stufe (MQL/SQL)', rechtsgrundlage: 'Werbung: Art. 6 Abs. 1 lit. a DSGVO, § 7 UWG; Scoring: Art. 6 Abs. 1 lit. f — Profiling ohne automatisierte Entscheidung (Art. 22), Widerspruch nach Art. 21 jederzeit', empfaenger: 'Haushalt; Newsletter-Werkzeug (sobald in Gebrauch); Hetzner; Anthropic (Entwürfe, gekapselt)', empfaengerIds: ['newsletter', 'hetzner', 'anthropic'], drittland: 'je nach Versanddienst — EU bevorzugt', loeschfrist: 'Einwilligungs-Nachweis mit dem Kontakt, auch nach Widerruf als Nachweis (Art. 7 Abs. 1); Scoring mit dem Kontakt (Frist der Kartei); Werbesperre bleibt' }),
    v('vv-sicherungen', { zweck: 'Wiederherstellbarkeit (Art. 32 Abs. 1 lit. c) und Sicherheit: nächtliche Sicherung, Tageskopien je Bestand, Server-/Sicherheitsprotokolle, Head of IT, Außenprüfung', personen: 'alle Personen, deren Daten in der Instanz liegen; Zugreifende (Netzadressen)', daten: 'verschlüsselte Abbilder aller Bestände; Protokolle: Zeit, Netzadresse, Anfrage, Fehler (keine Inhalte), CSP-Meldungen, Lage-Zahlen', rechtsgrundlage: 'Art. 6 Abs. 1 lit. c, f DSGVO i. V. m. Art. 32', empfaenger: 'Hetzner (Server, Abbilder 7 Tage); Healthchecks (nur Ping); GitHub (Außenprüfung: nur Erreichbarkeit)', empfaengerIds: ['hetzner', 'healthchecks', 'github'], drittland: 'keines für die Sicherungen (Hetzner, Deutschland); GitHub: USA — prüfen', loeschfrist: SICHERUNG_SATZ, toms: 'age-Verschlüsselung der Sicherung (privater Schlüssel nicht auf dem Server), Grabsteine außerhalb des Datenordners, Probe-Wiederherstellung' }),
    v('vv-medien', { zweck: 'Fotos und Videos mit der Handykamera geordnet ablegen (Events, Kunden/Mandate, Projekte, privat), fürs Marketing freigeben (Kanäle, bis-Datum) und auf Wunsch einem Head mit Auftrag zur Auswahl, für Zuschnitt-Vorschläge und Texte geben — Wirkung nur nach Klick eines Menschen', personen: 'Personen des Haushalts/Teams; auf Bildern erkennbare Gäste, Vortragende, Kundinnen und Kunden, Kinder (nur mit Einwilligung der Sorgeberechtigten)', daten: 'Bilder und Videos (ohne Ortsdaten; Ton nur mit Schalter, § 201 StGB), Aufnahmezeit, Album, von Hand markierte Personen (Kennung, Rolle — keine Gesichtserkennung), Freigaben, Einwilligungen (Wortlaut, Fassung, Zeitpunkt, Unterschrift), Lizenz-Nachweise fremder Fotografen', rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Dokumentation, Öffentlichkeitsarbeit; KUG-Wertungen § 23) — Porträts, nicht öffentliche Veranstaltungen, Beschäftigte und Minderjährige nur mit Einwilligung (Art. 6 Abs. 1 lit. a, Art. 7); Privates im Haushalt Art. 2 Abs. 2 lit. c; Widerruf und Einschränkung sperren sofort', empfaenger: VV_MEDIEN_EMPFAENGER, empfaengerIds: [...VV_MEDIEN_EMPFAENGER_IDS], drittland: VV_MEDIEN_DRITTLAND, loeschfrist: 'Papierkorb 30 Tage, dann samt Dateien; unfertige Uploads 7 Tage; Rohmaterial mit erkennbaren Personen nach 12 Monaten ohne Freigabe → Prüf-Aufgabe (nie automatisch); Freigaben enden am bis-Datum; Einwilligungen als Nachweis auch nach Widerruf', toms: 'Verschlüsselung je Segment mit Schlüssel je Medium (gewickelt mit dem Datenschlüssel, nie im Browser), Objekte unter zufälligen Namen ohne Metadaten, Exif/GPS entfernt, Vier-Augen-Freigabe bei erkennbaren Personen, Medien nicht in der Nachtsicherung des Datenordners' }),
    v('vv-bauplan', { zweck: 'Verbesserung der Software: Ideen, Fehler, Abnahmen, Bildschirmfotos von Hand angehängt', personen: 'Personen des Haushalts; Personen, die auf einem Bildschirmfoto zu sehen sind (z. B. Kontakte in einer Liste)', daten: 'Karten (Titel, Beschreibung, Kommentare, wer), Bildschirmfotos (können Personendaten zeigen)', rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Weiterentwicklung und Fehlerbehebung)', empfaenger: 'Haushalt; Hetzner; Anthropic nur für Kartentexte (Manni), nie die Bilder', empfaengerIds: ['hetzner', 'anthropic'], drittland: USA, loeschfrist: 'Bildschirmfotos fertiger oder verworfener Karten 90 Tage nach Abschluss, nicht zugeordnete nach 7 Tagen (Frist „bauplan-bilder“); Karten bis zur Löschung', toms: 'Bildschirmfotos verschlüsselt abgelegt (wie die Dateiablage), nur angemeldet abrufbar; vor dem Anhängen Personendaten möglichst schwärzen' }),
  ];
}

/** Fehlende Plattform-Verarbeitungen ergänzen (idempotent nach `id`; vorhandene — auch geänderte — bleiben). */
export function verarbeitungenPlattformNachtragen(vorhanden: readonly Verarbeitung[], jetzt: string): Verarbeitung[] {
  const da = new Set(vorhanden.map(v => v.id));
  const dazu = verarbeitungenPlattform(jetzt).filter(v => !da.has(v.id));
  return dazu.length ? [...vorhanden, ...dazu] : [...vorhanden];
}

/**
 * Unveränderte alte Fassungen heben (05.10.): Schutzmaßnahmen des Startbestands, alle Einträge aus `ALTE_FASSUNGEN`, und das neue
 * Feld `empfaengerIds` dort, wo es noch fehlt (der Startwert je bekannter Verarbeitung). Von Hand Geändertes bleibt.
 */
/** „ZOE“ → „Manni“ (14.12.): Text-Felder, die wörtlich dem Standard mit dem alten Namen entsprechen, nehmen den Standard. Rein, idempotent. */
const ALTER_NAME = (t: string) => t.replace(/\bMannis\b/g, 'ZOEs').replace(/\bManni\b/g, 'ZOE');
export function namenswechselHeben(vorhanden: readonly Verarbeitung[], standard: readonly Verarbeitung[]): Verarbeitung[] {
  const je = new Map(standard.map(v => [v.id, v]));
  let gehoben = false;
  const neu = vorhanden.map(v => {
    const s = je.get(v.id);
    if (!s) return v;
    let x = v;
    for (const [k, w] of Object.entries(s) as [keyof Verarbeitung, unknown][]) {
      const ist = x[k];
      if (typeof w === 'string' && typeof ist === 'string' && ist !== w && /\bManni/.test(w) && ist === ALTER_NAME(w)) { x = { ...x, [k]: w }; gehoben = true; }
    }
    return x;
  });
  return gehoben ? neu : [...vorhanden];
}

export function alteFassungenHeben(vorhanden: readonly Verarbeitung[]): Verarbeitung[] {
  let gehoben = false;
  const neu = vorhanden.map(v => {
    let x = v;
    if (x.toms === TOMS_START_ALT) { x = { ...x, toms: TOMS_BASIS }; gehoben = true; }
    if (x.drittland === START_DRITTLAND_ALT) { x = { ...x, drittland: START_DRITTLAND }; gehoben = true; }
    const f = ALTE_FASSUNGEN[x.id];
    if (f) for (const [k, w] of Object.entries(f) as [keyof Verarbeitung, { alt: string | string[]; neu: string }][]) {
      if ((Array.isArray(w.alt) ? w.alt : [w.alt]).includes(String(x[k]))) { x = { ...x, [k]: w.neu }; gehoben = true; }
    }
    if (!x.empfaengerIds && START_EMPFAENGER[x.id]) { x = { ...x, empfaengerIds: START_EMPFAENGER[x.id] }; gehoben = true; }
    const ids = ALTE_EMPFAENGER_IDS[x.id], vorher = x.empfaengerIds;
    if (ids && vorher && ids.alt.some(a => a.length === vorher.length && a.every((v, i) => v === vorher[i]))) { x = { ...x, empfaengerIds: [...ids.neu] }; gehoben = true; }
    return x;
  });
  return gehoben ? neu : [...vorhanden];
}
