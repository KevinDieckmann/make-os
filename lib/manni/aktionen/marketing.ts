// ─── Aktions-Katalog · Marketing, Events, Übergabe (19.12.) ─────────────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). Gleiche Regeln: Route der Oberfläche, Felder, Wirkung, Vorschau — rein, client-sicher,
// keine Namen/Beträge. Hilfen (`t`, `mitWert`) bei Bedarf hier lokal definieren, nicht aus aktionen.ts importieren (Kreis).
//
// Abdeckung P2 (MANNI_ABDECKUNG.md): Kampagne planen und ihre Schritte als Aufgaben · Event anlegen/ändern, Gast hinzu/Status/weg ·
// Umsatzziele und Leadkanäle der Vertriebsplanung · Übergabe im Team · Kunden-Link verlängern/widerrufen · Vertrag anlegen, fertigstellen,
// Status, versenden · Newsletter an Brevo, Test, Versand · Reel-Werkstatt · Community-Antwort.
// Jede Zeile trifft GENAU den Körper, den die Oberfläche schickt (Routen-Kommentar der jeweiligen route.ts). Die Kennungen dafür liest Manni
// mit `marketing_stand` (lib/manni/marketing-werkzeuge.ts) bzw. den Lage-Werkzeugen der Markttraktion.
//
// Wirkung:
//   · `aussen` = geht an Dritte (Vertrag über Brevo, Newsletter, Community-Antwort, Kunden-Link) ODER schreibt etwas fest (Vertrag fertigstellen:
//     Nummer + PDF) — nur per Klick aus der eigenen Sitzung.
//   · `loeschen` (seit 19.12. abends, Runde 2 „Schärfen“ — vorher behelfsweise `aussen`): was löscht bzw. Zugang entzieht (`event_gast_weg`,
//     `kundenlink_widerrufen`) — nie über den Dienstweg oder ein Ja per Wort (lib/manni/freigabe-schutz.ts), nur über den Klick auf die Karte.
//   · Was die Route nur per Sitzung annimmt (Planung, Verträge, Kunden-Link, Newsletter, Social), bekommt KEINE Zeile in lib/manni/innen.ts —
//     ein Ja über Telegram/WhatsApp endet dort mit 403, die Karte bleibt offen.
// Nicht hier (mit Grund): „Kunden-Link anlegen“ — das Token steht genau einmal in der Antwort der Route und darf nie in Stapel oder Protokoll
// landen; „Vertrag per eigenem Postfach senden“ — Adresse und Postfach wählt die Person im Dialog (der Weg über Brevo nimmt die Adresse der Akte).
import type { AktionDef } from './typen';
import { WEG } from '@/lib/wege';
import { sequenzPruefen, sequenzSaeubern, SEQUENZ_GRENZEN } from '@/lib/crm/sequenz';

const t = (v: unknown, n = 80) => String(v ?? '').slice(0, n);
const mitWert = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
const KENNUNG = /^[a-z0-9][a-z0-9:_-]{0,79}$/i;
const UHRZEIT = /^([01]\d|2[0-3]):[0-5]\d$/;
const MEDIUM = /^md-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KUNDENLINK = /^kl-[a-f0-9]{24}$/;
const VERTRAG = /^vtr-[a-z0-9-]{4,60}$/;
/** Kennungen aus „a, b“ — leere und doppelte fallen weg. */
const liste = (v: unknown): string[] => [...new Set(String(v ?? '').split(',').map(x => x.trim()).filter(Boolean))];
const ganz = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const zahlIn = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const kennungOk = (f: Readonly<Record<string, unknown>>, ...namen: string[]): string | null => {
  for (const n of namen) if (f[n] !== undefined && !KENNUNG.test(String(f[n]))) return `${n}: keine gültige Kennung.`;
  return null;
};
const euro = (v: unknown) => (typeof v === 'number' ? new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v) : '');

/** Dieselben Kennungen wie die Oberfläche — die Wächterdatei prüft den Gleichlauf mit den Quellen. */
export const EVENT_FORMATE = ['stammtisch', 'workshop', 'dinner', 'webinar', 'messe', 'sonstig'] as const;
export const EVENT_STATUS = ['idee', 'geplant', 'einladung', 'durchgefuehrt', 'abgesagt'] as const;
export const GAST_STATUS = ['vorgemerkt', 'eingeladen', 'zugesagt', 'abgesagt', 'da', 'no_show'] as const;
export const GAST_WEGE = ['persoenlich', 'telefon', 'mail', 'linkedin'] as const;
export const KANAL_HERKUNFT_IDS = ['kampagne', 'eventreihe', 'netzwerk', 'empfehlung', 'inbound', 'partner', 'frei'] as const;
export const UEBERGABE_ARTEN_AKTION = ['chance', 'mandat', 'event', 'kampagne', 'beitrag', 'newsletter'] as const;
export const VERTRAG_STATUS_ZIELE = ['versendet', 'aktiv', 'beendet', 'gekuendigt'] as const;
export const WERKSTATT_FORMATE_IDS = ['9:16', '4:5', '1:1'] as const;

const EVENT_FELDER = {
  titel: { typ: 'text', max: 160, beschreibung: 'Titel des Events' },
  datum: { typ: 'datum', beschreibung: 'Tag JJJJ-MM-TT' },
  uhrzeit: { typ: 'text', max: 5, beschreibung: 'Beginn HH:MM (optional)' },
  ort: { typ: 'text', max: 200, beschreibung: 'Ort (optional)' },
  ziel: { typ: 'text', max: 400, beschreibung: 'Wozu der Abend dient — konkret, in den Worten der Person (optional)' },
  kapazitaet: { typ: 'zahl', beschreibung: 'Plätze, 1 bis 5000 (optional)' },
} as const;
const eventPruefen = (f: Readonly<Record<string, unknown>>): string | null => {
  if (f.uhrzeit !== undefined && !UHRZEIT.test(String(f.uhrzeit))) return 'uhrzeit: HH:MM erwartet.';
  if (f.kapazitaet !== undefined && !ganz(f.kapazitaet, 1, 5000)) return 'kapazitaet: ganze Zahl von 1 bis 5000.';
  return null;
};
const eventZeile = (f: Readonly<Record<string, unknown>>) => [f.titel && `„${t(f.titel, 100)}“`, f.datum && `am ${t(f.datum, 10)}`, f.uhrzeit && `${t(f.uhrzeit, 5)} Uhr`, f.ort && `Ort ${t(f.ort, 60)}`, f.kapazitaet && `${f.kapazitaet} Plätze`, f.format && `Format ${t(f.format, 20)}`, f.status && `Status ${t(f.status, 20)}`, f.ziel && `Ziel: ${t(f.ziel, 80)}`].filter(Boolean).join(' · ');

const KANAL_FELDER = {
  leadsMonat: { typ: 'zahl', beschreibung: 'Geplante neue Leads je Monat, 0 bis 10000 (optional)' },
  zyklusWochen: { typ: 'zahl', beschreibung: 'Sales Cycle in Wochen, 0 bis 104 (optional)' },
  kostenJeLead: { typ: 'zahl', beschreibung: 'Kosten je Lead in Euro (optional)' },
  bezug: { typ: 'text', max: 80, beschreibung: 'Kennung der Kampagne (kp-…) bzw. Eventreihe, aus der die Leads kommen (optional)' },
} as const;
const kanalPruefen = (f: Readonly<Record<string, unknown>>): string | null => {
  if (f.leadsMonat !== undefined && !zahlIn(f.leadsMonat, 0, 10_000)) return 'leadsMonat: 0 bis 10000.';
  if (f.zyklusWochen !== undefined && !ganz(f.zyklusWochen, 0, 104)) return 'zyklusWochen: ganze Zahl von 0 bis 104.';
  if (f.kostenJeLead !== undefined && !zahlIn(f.kostenJeLead, 0, 100_000)) return 'kostenJeLead: 0 bis 100000.';
  return kennungOk(f, 'bezug');
};
const kanalZeile = (f: Readonly<Record<string, unknown>>) => [f.name && `„${t(f.name, 60)}“`, f.herkunft && `Herkunft ${t(f.herkunft, 20)}`, f.leadsMonat !== undefined && `${f.leadsMonat} Leads je Monat`, f.zyklusWochen !== undefined && `Zyklus ${f.zyklusWochen} Wochen`, f.kostenJeLead !== undefined && `${euro(f.kostenJeLead)} je Lead`, f.bezug && `Bezug ${t(f.bezug, 40)}`, f.aktiv === false && 'pausiert', f.aktiv === true && 'aktiv'].filter(Boolean).join(' · ');

const zielPruefen = (f: Readonly<Record<string, unknown>>): string | null => {
  if (f.umsatz !== undefined && !zahlIn(f.umsatz, 0.01, 100_000_000)) return 'umsatz: eine Zahl über 0 (Euro, netto).';
  if (f.dealWert !== undefined && !zahlIn(f.dealWert, 0.01, 10_000_000)) return 'dealWert: eine Zahl über 0 (Euro).';
  if (typeof f.von === 'string' && typeof f.bis === 'string' && f.von > f.bis) return 'Der Zeitraum endet vor seinem Anfang.';
  return null;
};
const zielZeile = (f: Readonly<Record<string, unknown>>) => [f.titel && `„${t(f.titel, 80)}“`, f.gesellschaft && `Gesellschaft ${t(f.gesellschaft, 40)}`, (f.von || f.bis) && `${f.von ? t(f.von, 10) : '…'} bis ${f.bis ? t(f.bis, 10) : '…'}`, f.umsatz !== undefined && `${euro(f.umsatz)} netto`, f.dealWert !== undefined && `Ø Deal ${euro(f.dealWert)}`].filter(Boolean).join(' · ');

// ── Kampagnen-Motor (23.12., Lücke 2): Reihe setzen, ein Ziel stoppen, Vorab-Freigabe zurücknehmen — POST /api/crm/kampagnen/motor ────────
// Die Route nimmt NUR eine Sitzung (Dienstweg 403) → alle drei `freigabe: 'sitzung'` (nie Kanal, nie Dienstweg). Gesendet wird damit nichts:
// Start bleibt `kampagne_status` aktiv + die Folge-Karten des Motors; „Reihe vorab freigeben“ ist bewusst KEINE eigene Aktion.
/** Kennung einer Kampagne, wie der Motor sie annimmt (app/api/crm/kampagnen/motor/route.ts `KENNUNG`). */
const MOTOR_KAMPAGNE = /^[a-z0-9][a-z0-9-]{1,63}$/;
export const MOTOR_ZIEL_ARTEN = ['kontakt', 'firma'] as const;
const MOTOR_ZIEL = /^[a-z0-9][a-z0-9-]{1,80}$/;
/** Grenze des Felds `schritte` (JSON-Text): zwölf Schritte mit Mail-Text passen hinein; darüber lehnt die Prüfung ab — nie gekürzt. */
export const REIHE_JSON_MAX = 60_000;
/** Rein: die Schritte aus dem JSON-Text der Karte — oder ein Satz, warum nicht. Dieselbe Prüfung wie der Motor (`sequenzPruefen`). */
export function reiheAusText(v: unknown): { ok: true; schritte: unknown[] } | { ok: false; fehler: string } {
  let roh: unknown;
  try { roh = JSON.parse(String(v ?? '')); } catch { return { ok: false, fehler: 'schritte: eine JSON-Liste wie [{"kanal":"mail","tagAbstand":0,"betreff":"…","text":"…"},{"kanal":"anruf","tagAbstand":3,"leitfaden":"…"}].' }; }
  if (!Array.isArray(roh) || !roh.length) return { ok: false, fehler: 'schritte: mindestens ein Schritt — eine leere Reihe würde die bestehende löschen; das geht nur in der Oberfläche.' };
  const f = sequenzPruefen(roh);
  return f.length ? { ok: false, fehler: f.map(x => x.text).join(' ') } : { ok: true, schritte: roh };
}
/**
 * 23.12. (Sicherheitsprüfung): die Karte zeigt JEDEN Schritt so, wie er gespeichert wird (nach `sequenzSaeubern`) — Betreff, Mail-/Brief-Text und Leitfaden
 * WÖRTLICH und vollständig: sie kommen vom Modell und werden später zu Mails an Dritte. Nie gekürzt (die Grenzen prüft `sequenzPruefen`, darüber keine Karte).
 */
const reiheZeile = (s: unknown[]) => (sequenzSaeubern(s) ?? []).map((o, i) => [
  `Schritt ${i + 1} · Tag +${o.tagAbstand} · ${o.kanal}`, o.betreff ? `Betreff „${o.betreff}“` : '', o.text ? `Text „${o.text}“` : '', o.leitfaden ? `Leitfaden „${o.leitfaden}“` : '',
].filter(Boolean).join(' · ')).join('\n');

const AKTIONEN_KAMPAGNEN_MOTOR: readonly AktionDef[] = [
  {
    id: 'kampagne_reihe_setzen', bereich: 'marketing', titel: 'Reihe einer Kampagne setzen',
    beschreibung: 'Hängt an eine Kampagne eine Reihe (Sequenz) des Kampagnen-Motors bzw. ersetzt sie: Schritte mit Tag-Abstand und Kanal (mail mit betreff+text, anruf/linkedin/besuch/instagram mit leitfaden, brief mit text). Laufende Ziele bleiben an ihrem Schritt. Es geht NICHTS raus — Start bleibt kampagne_status aktiv, jede Mail danach als eigene Karte. Kennung aus kampagnen_lage.',
    route: '/api/crm/kampagnen/motor', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'kampagnen_lage',
    // 23.12. (Sicherheitsprüfung): Stand der Reihe beim Vorbereiten (GET des Motors, `reiheStand`) — beim Ja mitgeschickt; inzwischen geändert → 409
    // `veraltet`, nichts gespeichert. Unbekannte Kampagne → keine Karte.
    abfrage: 'kampagneId={kampagneId}', standDokument: { pfad: 'reiheStand' },
    felder: {
      kampagneId: { typ: 'text', max: 64, beschreibung: 'Kennung der Kampagne (kp-…)' },
      schritte: { typ: 'text', max: REIHE_JSON_MAX, beschreibung: 'Die Schritte als JSON-Liste: [{"kanal":"mail","tagAbstand":0,"betreff":"…","text":"…"},{"kanal":"anruf","tagAbstand":3,"leitfaden":"…"}] — Platzhalter wie in der Oberfläche, höchstens 12 Schritte' },
      neuJeTag: { typ: 'zahl', beschreibung: 'Wie viele Ziele je Tag neu starten, 1 bis 200 (optional)' },
    },
    pflicht: ['kampagneId', 'schritte'],
    pruefen: f => {
      if (!MOTOR_KAMPAGNE.test(String(f.kampagneId))) return 'kampagneId: keine gültige Kennung.';
      if (f.neuJeTag !== undefined && !ganz(f.neuJeTag, 1, SEQUENZ_GRENZEN.neuJeTag)) return `neuJeTag: ganze Zahl von 1 bis ${SEQUENZ_GRENZEN.neuJeTag}.`;
      const r = reiheAusText(f.schritte);
      return r.ok ? null : r.fehler;
    },
    anfrage: (f, _k, stand) => { const r = reiheAusText(f.schritte); return { aktion: 'sequenz', kampagneId: f.kampagneId, sequenz: r.ok ? r.schritte : [], ...(f.neuJeTag !== undefined ? { neuJeTag: f.neuJeTag } : {}), ...(stand ? { stand } : {}) }; },
    vorschau: f => { const r = reiheAusText(f.schritte); return `Reihe für Kampagne ${t(f.kampagneId, 64)}${f.neuJeTag !== undefined ? ` · ${f.neuJeTag} neue Ziele je Tag` : ''} · ersetzt die bisherige Reihe · es geht nichts raus — ${r.ok ? `${r.schritte.length} Schritte:\n${reiheZeile(r.schritte)}` : 'ungültig'}`; },
    zeigen: f => WEG.kampagne(String(f.kampagneId)),
  },
  {
    id: 'kampagne_ziel_stoppen', bereich: 'marketing', titel: 'Ziel aus der Reihe nehmen',
    beschreibung: 'Beendet die Reihe einer Kampagne für EIN Ziel (Person c-… oder Firma) von Hand: offene Mail-Entwürfe werden verworfen, Follow-ups der Reihe abgesagt. Ziel-Kennungen liest kampagnen_lage mit kampagne (eine Kampagne).',
    route: '/api/crm/kampagnen/motor', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'kampagnen_lage',
    felder: {
      kampagneId: { typ: 'text', max: 64, beschreibung: 'Kennung der Kampagne (kp-…)' },
      zielArt: { typ: 'wahl', werte: MOTOR_ZIEL_ARTEN, beschreibung: 'kontakt (Person) oder firma' },
      zielId: { typ: 'text', max: 81, beschreibung: 'Kennung des Ziels (c-… bzw. Firmen-Kennung) aus kampagnen_lage' },
    },
    pflicht: ['kampagneId', 'zielArt', 'zielId'],
    pruefen: f => (!MOTOR_KAMPAGNE.test(String(f.kampagneId)) ? 'kampagneId: keine gültige Kennung.' : !MOTOR_ZIEL.test(String(f.zielId)) ? 'zielId: keine gültige Kennung.' : f.zielArt === 'kontakt' && !String(f.zielId).startsWith('c-') ? 'zielId: eine Person trägt die Kennung c-….' : null),
    anfrage: f => ({ aktion: 'stoppen', kampagneId: f.kampagneId, ziel: { art: f.zielArt, id: f.zielId } }),
    vorschau: f => `Reihe der Kampagne ${t(f.kampagneId, 64)} endet für ${f.zielArt === 'firma' ? 'Firma' : 'Person'} ${t(f.zielId, 81)} — offene Entwürfe verworfen, Follow-ups der Reihe abgesagt · es geht nichts raus`,
    zeigen: f => WEG.kampagne(String(f.kampagneId)),
  },
  {
    id: 'kampagne_reihe_zuruecknehmen', bereich: 'marketing', titel: 'Vorab-Freigabe der Reihe zurücknehmen',
    beschreibung: 'Nimmt die Vorab-Freigabe der ganzen Mail-Reihe einer Kampagne zurück — neue Mails warten danach wieder auf einen Klick; schon freigegebene bleiben. Nur wer Marketing steuern darf. Kennung aus kampagnen_lage.',
    route: '/api/crm/kampagnen/motor', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'kampagnen_lage',
    felder: { kampagneId: { typ: 'text', max: 64, beschreibung: 'Kennung der Kampagne (kp-…)' } },
    pflicht: ['kampagneId'],
    pruefen: f => (MOTOR_KAMPAGNE.test(String(f.kampagneId)) ? null : 'kampagneId: keine gültige Kennung.'),
    anfrage: f => ({ aktion: 'reihe-zuruecknehmen', kampagneId: f.kampagneId }),
    vorschau: f => `Vorab-Freigabe der Reihe von Kampagne ${t(f.kampagneId, 64)} zurücknehmen — neue Mails warten wieder auf einen Klick, schon freigegebene bleiben`,
    zeigen: f => WEG.kampagne(String(f.kampagneId)),
  },
];

const mindestensEins = (f: Readonly<Record<string, unknown>>, ...namen: string[]) => (namen.some(n => f[n] !== undefined) ? null : `Nichts zu ändern — nenne mindestens eins von: ${namen.join(', ')}.`);

// ── Events im Ablauf (24.12., Ausbau mt): Checkliste, Zielpersonen, Nachfassen, Budget → Liquiplan, Löschen — POST /api/crm/events ─────────
// Der Körper ist wörtlich der der Oberfläche (Checkliste.tsx, besuche/gemeinsam.tsx, events/gemeinsam.tsx, Budget.tsx, Event-Akte „Löschen“).
// Der Stand: die Route wendet jede Änderung auf den AKTUELLEN Stand an (Einzeländerung, nie die ganze Liste) — wie der Klick, ohne Stand im Körper.
const EVENT_ID = /^[a-z0-9][a-z0-9-]{1,63}$/;
const PUNKT_ID = /^[a-z0-9][a-z0-9-]{0,39}$/i;
const KONTAKT_ID = /^(c-[0-9a-f-]{36}|c-[a-z0-9][a-z0-9._:@-]{0,118})$/i;
const FIRMA_ID = /^f-[a-z0-9-]{2,63}$/;
const TEILNAHME_ID = /^[a-z0-9][a-z0-9:_-]{0,79}$/i;
export const NACHFASS_ERGEBNISSE = ['gespraech', 'termin', 'erledigt'] as const;
const eventOk = (f: Readonly<Record<string, unknown>>) => (EVENT_ID.test(String(f.event ?? '')) ? null : 'event: Kennung des Events (aus events_lage) erwartet.');
/** Kennung eines neuen Checklisten-Punkts aus der Karte — dieselbe Form wie die Oberfläche (≤ 40 Zeichen, a–z/0–9/-), je Karte fest (wiederholbar). */
export const neuerPunktId = (kennung: string) => `cl-${kennung.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(-36)}`.replace(/-+$/, '');

const AKTIONEN_EVENT_ABLAUF: readonly AktionDef[] = [
  {
    id: 'event_punkt', bereich: 'marketing', titel: 'Checklisten-Punkt eines Events',
    beschreibung: 'Legt einen Punkt der Event-Checkliste an, ändert ihn oder hakt ihn ab — wie in der Event-Akte › Checkliste. Ohne „punkt“ entsteht ein neuer Punkt (text und tageVorher Pflicht), mit „punkt“ (Kennung aus events_lage mit event) wird er geändert. Eine verknüpfte Aufgabe zieht die Route mit. Entfernen: event_punkt_entfernen.',
    route: '/api/crm/events', methode: 'POST', wirkung: 'intern', liestAus: 'events_lage',
    felder: {
      event: { typ: 'text', max: 64, beschreibung: 'Kennung des Events' },
      punkt: { typ: 'text', max: 40, beschreibung: 'Kennung des Punkts (nur beim Ändern)' },
      text: { typ: 'text', max: 200, beschreibung: 'Was zu tun ist' },
      tageVorher: { typ: 'zahl', beschreibung: 'Wie viele Tage vor dem Event fällig, −30 bis 120' },
      erledigt: { typ: 'bool', beschreibung: 'Abhaken (true) bzw. wieder öffnen (false) — nur beim Ändern' },
    },
    pflicht: ['event'],
    pruefen: f => {
      const e = eventOk(f); if (e) return e;
      if (f.tageVorher !== undefined && !ganz(f.tageVorher, -30, 120)) return 'tageVorher: ganze Zahl von −30 bis 120.';
      if (f.punkt === undefined) return f.text && f.tageVorher !== undefined && f.erledigt === undefined ? null : 'Neuer Punkt: text und tageVorher angeben (erledigt nur beim Ändern).';
      if (!PUNKT_ID.test(String(f.punkt))) return 'punkt: Kennung des Punkts aus events_lage erwartet.';
      return f.text !== undefined || f.tageVorher !== undefined || f.erledigt !== undefined ? null : 'Was soll sich am Punkt ändern (text, tageVorher, erledigt)?';
    },
    anfrage: (f, kennung) => ({
      aktion: 'punkt', eventId: f.event,
      aenderung: f.punkt === undefined
        ? { op: 'neu', punkt: { id: neuerPunktId(kennung), text: f.text, tageVorher: f.tageVorher } }
        : { op: 'aendern', id: f.punkt, felder: mitWert({ text: f.text, tageVorher: f.tageVorher, erledigt: f.erledigt }) },
    }),
    vorschau: f => (f.punkt === undefined
      ? `Neuer Punkt „${t(f.text, 80)}“, fällig ${f.tageVorher} Tage vorher`
      : [`Punkt ${t(f.punkt, 40)}`, f.text && `Text „${t(f.text, 80)}“`, f.tageVorher !== undefined && `${f.tageVorher} Tage vorher`, f.erledigt === true && 'abgehakt', f.erledigt === false && 'wieder offen'].filter(Boolean).join(' · ')),
    zeigen: f => WEG.event(String(f.event), 'checkliste'),
  },
  {
    // 24.12.: Entfernen = derselbe Weg wie das „×“ in der Checkliste (`op: 'weg'`). Eigene Aktion, weil es unwiederbringlich wegnimmt: Wirkung `loeschen`
    // (nur der Klick aus der eigenen Sitzung). Eine verknüpfte Aufgabe bleibt in der Aufgabenliste stehen (sagt die Route).
    id: 'event_punkt_entfernen', bereich: 'marketing', titel: 'Checklisten-Punkt entfernen',
    beschreibung: 'Entfernt einen Punkt der Event-Checkliste — wie das „×“ in der Event-Akte › Checkliste. Kennung des Punkts aus events_lage mit event. Nicht rückgängig zu machen; eine verknüpfte Aufgabe bleibt in der Aufgabenliste stehen.',
    route: '/api/crm/events', methode: 'POST', wirkung: 'loeschen', liestAus: 'events_lage',
    felder: {
      event: { typ: 'text', max: 64, beschreibung: 'Kennung des Events' },
      punkt: { typ: 'text', max: 40, beschreibung: 'Kennung des Punkts' },
    },
    pflicht: ['event', 'punkt'],
    pruefen: f => eventOk(f) ?? (PUNKT_ID.test(String(f.punkt)) ? null : 'punkt: Kennung des Punkts aus events_lage erwartet.'),
    anfrage: f => ({ aktion: 'punkt', eventId: f.event, aenderung: { op: 'weg', id: f.punkt } }),
    vorschau: f => `Punkt ${t(f.punkt, 40)} wird aus der Checkliste entfernt (nicht rückgängig; eine verknüpfte Aufgabe bleibt stehen)`,
    zeigen: f => WEG.event(String(f.event), 'checkliste'),
  },
  {
    id: 'event_checkliste_aufgaben', bereich: 'marketing', titel: 'Checkliste als Aufgaben anlegen',
    beschreibung: 'Legt für die offenen Punkte der Event-Checkliste Aufgaben bei den Zuständigen an (schon verknüpfte bleiben, in der Aufgabenliste erledigte werden hier abgehakt) — wie „Als Aufgaben anlegen“ in der Checkliste. Wiederholbar.',
    route: '/api/crm/events', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'events_lage',
    felder: { event: { typ: 'text', max: 64, beschreibung: 'Kennung des Events' } },
    pflicht: ['event'],
    pruefen: eventOk,
    anfrage: f => ({ aktion: 'checkliste-aufgaben', eventId: f.event }),
    vorschau: () => 'Offene Checklisten-Punkte werden Aufgaben bei den Zuständigen (schon angelegte bleiben, nichts doppelt)',
    zeigen: f => WEG.event(String(f.event), 'checkliste'),
  },
  {
    id: 'event_zielperson', bereich: 'marketing', titel: 'Zielperson eines besuchten Events',
    beschreibung: 'Setzt eine Person oder Firma auf die Zielliste eines BESUCHTEN Events (Messe, fremde Veranstaltung), nimmt sie herunter oder vermerkt „getroffen“ — wie in der Besuchs-Akte. Genau eins von kontakt (c-…) oder firma (f-…). Eingeschränkte Personen (Art. 18) lehnt die Route ab.',
    route: '/api/crm/events', methode: 'POST', wirkung: 'intern', liestAus: 'besuche_lage',
    felder: {
      event: { typ: 'text', max: 64, beschreibung: 'Kennung des besuchten Events' },
      op: { typ: 'wahl', werte: ['hinzu', 'weg', 'getroffen'], beschreibung: 'hinzu · weg · getroffen' },
      kontakt: { typ: 'text', max: 120, beschreibung: 'Kennung des Kontakts (c-…, aus crm_suche) — oder firma' },
      firma: { typ: 'text', max: 64, beschreibung: 'Kennung der Firma (f-…) — oder kontakt' },
      getroffen: { typ: 'bool', beschreibung: 'Nur bei op=getroffen: getroffen (true) bzw. doch nicht (false)' },
    },
    pflicht: ['event', 'op'],
    pruefen: f => {
      const e = eventOk(f); if (e) return e;
      if ((f.kontakt === undefined) === (f.firma === undefined)) return 'Genau eins: kontakt (c-…) oder firma (f-…).';
      if (f.kontakt !== undefined && !KONTAKT_ID.test(String(f.kontakt))) return 'kontakt: Kennung c-… erwartet.';
      if (f.firma !== undefined && !FIRMA_ID.test(String(f.firma))) return 'firma: Kennung f-… erwartet.';
      if (f.op === 'getroffen' && typeof f.getroffen !== 'boolean') return 'getroffen: true oder false angeben.';
      return null;
    },
    anfrage: f => ({ aktion: 'ziel', eventId: f.event, aenderung: { op: f.op, ...(f.kontakt !== undefined ? { kontaktId: f.kontakt } : { firmaId: f.firma }), ...(f.op === 'getroffen' ? { wert: f.getroffen } : {}) } }),
    vorschau: f => `${f.kontakt !== undefined ? `Kontakt ${t(f.kontakt, 60)}` : `Firma ${t(f.firma, 60)}`} ${f.op === 'hinzu' ? 'kommt auf die Zielliste' : f.op === 'weg' ? 'geht von der Zielliste' : f.getroffen ? 'gilt als getroffen' : 'gilt als nicht getroffen'}`,
    zeigen: f => WEG.event(String(f.event)),
  },
  {
    id: 'event_nachfassen', bereich: 'marketing', titel: 'Gast nachgefasst',
    beschreibung: 'Vermerkt das Nachfassen bei einem Gast, der da war (Status „da“): Gespräch · Termin · erledigt — schließt das offene Event-Follow-up und hebt bei Gespräch/Termin den Lead wie in der Event-Akte › Nachfassen. Kennung der Teilnahme (teilnahme=… aus marketing_stand mit nur=gaeste). Die Notiz zum Gespräch ist ein eigener Schritt (crm_vorschlag Art aktivitaet).',
    route: '/api/crm/events', methode: 'POST', wirkung: 'intern', liestAus: 'marketing_stand',
    felder: {
      event: { typ: 'text', max: 64, beschreibung: 'Kennung des Events' },
      teilnahme: { typ: 'text', max: 80, beschreibung: 'Kennung der Teilnahme (aus marketing_stand nur=gaeste)' },
      ergebnis: { typ: 'wahl', werte: NACHFASS_ERGEBNISSE, beschreibung: 'gespraech · termin · erledigt' },
    },
    pflicht: ['event', 'teilnahme', 'ergebnis'],
    pruefen: f => eventOk(f) ?? (TEILNAHME_ID.test(String(f.teilnahme)) ? null : 'teilnahme: Kennung der Teilnahme erwartet.'),
    anfrage: f => ({ aktion: 'nachfassen', eventId: f.event, teilnahmeId: f.teilnahme, ergebnis: f.ergebnis }),
    vorschau: f => `Teilnahme ${t(f.teilnahme, 40)} nachgefasst: ${f.ergebnis === 'gespraech' ? 'Gespräch geführt' : f.ergebnis === 'termin' ? 'Termin vereinbart' : 'erledigt'}`,
    zeigen: f => WEG.event(String(f.event), 'nachfassen'),
  },
  {
    id: 'event_liquiplan', bereich: 'marketing', titel: 'Event-Budget in den Liquiplan',
    beschreibung: 'Übernimmt das Budget eines Events als Planposten in den Liquiplan (bzw. zieht Betrag, Datum, Sicherheit eines schon übernommenen nach) — wie „In den Liquiplan“ im Reiter Budget. Der Betrag kommt nur aus dem Budget des Events.',
    route: '/api/crm/events', methode: 'POST', wirkung: 'geld', liestAus: 'events_lage',
    felder: { event: { typ: 'text', max: 64, beschreibung: 'Kennung des Events' } },
    pflicht: ['event'],
    pruefen: eventOk,
    anfrage: f => ({ aktion: 'liquiplan', eventId: f.event }),
    vorschau: () => 'Das Budget des Events steht danach als Planposten im Liquiplan (Betrag aus dem Event-Budget)',
    zeigen: f => WEG.event(String(f.event), 'budget'),
  },
  {
    id: 'event_loeschen', bereich: 'marketing', titel: 'Event in den Papierkorb',
    beschreibung: 'Legt ein Event in den Papierkorb (30 Tage wiederherstellbar) — wie „Löschen“ in der Event-Liste: Gäste, Follow-ups, Kalender-Termin und Übergabe-Protokoll bleiben unverändert, das Event ist nur ausgeblendet. Endgültig löschen (aus dem Papierkorb) und Archivieren nur in der Oberfläche. Nur per Klick der Person.',
    route: '/api/crm/bestand', methode: 'PATCH', wirkung: 'loeschen', liestAus: 'events_lage',
    felder: { event: { typ: 'text', max: 64, beschreibung: 'Kennung des Events' } },
    pflicht: ['event'],
    stand: { liste: 'stand.events', feld: 'stand', idFeld: 'event' },
    pruefen: eventOk,
    // Der Zeitpunkt entsteht erst beim Ja (wie `jetzt()` der Oberfläche in lib/crm/ablage.ts).
    anfrage: (f, _kennung, stand) => ({ ops: [{ liste: 'events', op: 'teil', id: f.event, felder: { geloeschtAm: new Date().toISOString() }, ...(stand ? { stand } : {}) }] }),
    vorschau: () => 'LEGT das Event IN DEN PAPIERKORB — 30 Tage wiederherstellbar, Gäste und Follow-ups bleiben unverändert',
    zeigen: f => WEG.event(String(f.event)),
  },
];

export const AKTIONEN_MARKETING: readonly AktionDef[] = [
  // ── Kampagnen (POST /api/crm/kampagnen) ────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'kampagne_planen', bereich: 'marketing', titel: 'Kampagne planen',
    beschreibung: 'Legt eine Kampagne als ENTWURF an — aus einem Playbook (Kennung aus kampagnen_lage; „eigen“ = leere eigene Kampagne) und optional einem Segment als Zielgruppe. Die Markttraktion nimmt die ganze Zielgruppe auf; Personen und Betriebe mit roter Ampel für den Kanal bleiben draußen. Angesprochen oder versendet wird damit niemand.',
    route: '/api/crm/kampagnen', methode: 'POST', wirkung: 'intern',
    felder: {
      playbook: { typ: 'text', max: 80, beschreibung: 'Kennung des Playbooks oder „eigen“' },
      segmentId: { typ: 'text', max: 80, beschreibung: 'Kennung des Segments (optional — ersetzt die Zielgruppe des Playbooks)' },
    },
    pflicht: ['playbook'],
    pruefen: f => kennungOk(f, 'playbook', 'segmentId'),
    anfrage: f => ({ aktion: 'planen', playbook: f.playbook, ...mitWert({ segmentId: f.segmentId }) }),
    vorschau: f => `Kampagne als Entwurf aus Playbook ${t(f.playbook, 40)}${f.segmentId ? ` für Segment ${t(f.segmentId, 40)}` : f.playbook === 'eigen' ? ' (leer — Personen kommen über die Suche dazu)' : ' mit der Zielgruppe des Playbooks'} · es geht nichts raus`,
    zeigen: () => WEG.kampagne(),
  },
  {
    id: 'kampagne_aufgaben', bereich: 'marketing', titel: 'Kampagnen-Schritte als Aufgaben',
    beschreibung: 'Legt die offenen Schritte einer Kampagne als Aufgaben an (für die Zuständigkeit der Kampagne, fällig nach dem Plan der Schritte). Wiederholbar: je Schritt entsteht nie eine zweite Aufgabe. Versand und Ansprache bleiben bei der Person.',
    route: '/api/crm/kampagnen', methode: 'POST', wirkung: 'intern',
    felder: { id: { typ: 'text', max: 80, beschreibung: 'Kennung der Kampagne (kp-…)' } },
    pflicht: ['id'],
    pruefen: f => kennungOk(f, 'id'),
    anfrage: f => ({ aktion: 'aufgaben', id: f.id }),
    vorschau: f => `Offene Schritte der Kampagne ${t(f.id, 40)} werden Aufgaben`,
    zeigen: f => WEG.kampagne(String(f.id)),
  },

  // ── Events und Gäste (PATCH /api/crm/bestand — Listen `events`, `teilnahmen`; derselbe Weg wie `api.setze`/`api.teil`/`api.weg`) ──────
  {
    id: 'event_anlegen', bereich: 'marketing', titel: 'Event anlegen',
    beschreibung: 'Legt ein eigenes Event an (Status „geplant“). Checkliste, Budget, Ablauf und Gäste kommen danach in der Event-Akte bzw. über event_gast_hinzu. Eingeladen wird damit niemand.',
    route: '/api/crm/bestand', methode: 'PATCH', wirkung: 'intern',
    felder: { ...EVENT_FELDER, format: { typ: 'wahl', werte: EVENT_FORMATE, beschreibung: 'Art des Abends (ohne Angabe: sonstig)' } },
    pflicht: ['titel', 'datum'],
    pruefen: eventPruefen,
    anfrage: (f, kennung) => ({ ops: [{ liste: 'events', op: 'upsert', eintrag: { id: `ev-${kennung}`, titel: f.titel, format: f.format ?? 'sonstig', ziel: f.ziel ?? '', datum: f.datum, status: 'geplant', geaendert: new Date().toISOString(), ...mitWert({ uhrzeit: f.uhrzeit, ort: f.ort, kapazitaet: f.kapazitaet }) } }] }),
    vorschau: f => `Neues Event: ${eventZeile(f)}`,
    zeigen: (_f, kennung) => WEG.event(`ev-${kennung}`),
  },
  {
    id: 'event_aendern', bereich: 'marketing', titel: 'Event ändern',
    beschreibung: 'Ändert Felder eines bestehenden Events (Titel, Tag, Uhrzeit, Ort, Ziel, Plätze, Format, Status — „abgesagt“ sagt nur intern ab, es geht keine Nachricht an Gäste). Nur die genannten Felder; Kennung aus events_lage bzw. netzwerk_lage.',
    route: '/api/crm/bestand', methode: 'PATCH', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des Events' },
      ...EVENT_FELDER,
      format: { typ: 'wahl', werte: EVENT_FORMATE, beschreibung: 'Art des Abends (optional)' },
      status: { typ: 'wahl', werte: EVENT_STATUS, beschreibung: 'Neuer Status (optional)' },
    },
    pflicht: ['id'],
    stand: { liste: 'stand.events', feld: 'stand', idFeld: 'id' },
    pruefen: f => kennungOk(f, 'id') ?? eventPruefen(f) ?? mindestensEins(f, 'titel', 'datum', 'uhrzeit', 'ort', 'ziel', 'kapazitaet', 'format', 'status'),
    anfrage: (f, _kennung, stand) => ({ ops: [{ liste: 'events', op: 'teil', id: f.id, felder: mitWert({ titel: f.titel, datum: f.datum, uhrzeit: f.uhrzeit, ort: f.ort, ziel: f.ziel, kapazitaet: f.kapazitaet, format: f.format, status: f.status }), ...(stand ? { stand } : {}) }] }),
    vorschau: f => `Geändert wird: ${eventZeile(f) || '—'}`,
    zeigen: f => WEG.event(String(f.id)),
  },
  {
    id: 'event_gast_hinzu', bereich: 'marketing', titel: 'Gast vormerken',
    beschreibung: 'Merkt eine Person der Kartei als Gast eines Events vor (Status „vorgemerkt“) — eingeladen wird damit niemand, die Einladung bleibt ein eigener Schritt der Person. Kennungen: Event aus events_lage, Kontakt aus crm_suche. Eingeschränkte Kontakte lehnt die Markttraktion ab.',
    route: '/api/crm/bestand', methode: 'PATCH', wirkung: 'intern',
    felder: {
      event: { typ: 'text', max: 80, beschreibung: 'Kennung des Events' },
      kontakt: { typ: 'text', max: 80, beschreibung: 'Kennung des Kontakts (c-…)' },
      weg: { typ: 'wahl', werte: GAST_WEGE, beschreibung: 'Wie eingeladen werden soll (ohne Angabe: persoenlich)' },
      rolle: { typ: 'wahl', werte: ['gast', 'co_host', 'speaker'], beschreibung: 'Rolle am Abend (ohne Angabe: gast)' },
    },
    pflicht: ['event', 'kontakt'],
    pruefen: f => kennungOk(f, 'event', 'kontakt'),
    anfrage: (f, kennung) => ({ ops: [{ liste: 'teilnahmen', op: 'upsert', eintrag: { id: `t-${kennung}`, eventId: f.event, kontaktId: f.kontakt, status: 'vorgemerkt', rolle: f.rolle ?? 'gast', einladungsweg: f.weg ?? 'persoenlich', geaendert: new Date().toISOString() } }] }),
    vorschau: f => `Kontakt ${t(f.kontakt, 40)} wird für Event ${t(f.event, 40)} vorgemerkt (${t(f.rolle ?? 'gast', 10)}, Einladung ${t(f.weg ?? 'persoenlich', 12)}) · noch keine Einladung`,
    zeigen: f => WEG.event(String(f.event), 'gaeste'),
  },
  {
    id: 'event_gast_status', bereich: 'marketing', titel: 'Teilnahme vermerken',
    beschreibung: 'Setzt den Stand einer Teilnahme: vorgemerkt, eingeladen (nur der Vermerk — es geht keine Einladung raus), zugesagt, abgesagt, da (war da), no_show (nicht gekommen). Kennung der Teilnahme (t-…) aus marketing_stand mit nur=gaeste.',
    route: '/api/crm/bestand', methode: 'PATCH', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung der Teilnahme (t-…)' },
      status: { typ: 'wahl', werte: GAST_STATUS, beschreibung: 'Neuer Stand' },
    },
    pflicht: ['id', 'status'],
    stand: { liste: 'stand.teilnahmen', feld: 'stand', idFeld: 'id' },
    pruefen: f => kennungOk(f, 'id'),
    anfrage: (f, _kennung, stand) => ({ ops: [{ liste: 'teilnahmen', op: 'teil', id: f.id, felder: { status: f.status }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `Teilnahme ${t(f.id, 40)} → ${t(f.status, 12)}`,
  },
  {
    // Löscht einen Eintrag → Klasse „nur per Klick“ (siehe Kopf).
    id: 'event_gast_weg', bereich: 'marketing', titel: 'Gast von der Liste nehmen',
    beschreibung: 'Nimmt EINE Teilnahme von der Gästeliste eines Events (endgültig, kein Papierkorb — die Person bleibt in der Kartei und kann neu vorgemerkt werden). Nur per Klick der Person. Kennung der Teilnahme (t-…) aus marketing_stand mit nur=gaeste.',
    route: '/api/crm/bestand', methode: 'PATCH', wirkung: 'loeschen',
    felder: { id: { typ: 'text', max: 80, beschreibung: 'Kennung der Teilnahme (t-…)' } },
    pflicht: ['id'],
    stand: { liste: 'stand.teilnahmen', feld: 'stand', idFeld: 'id' },
    pruefen: f => kennungOk(f, 'id'),
    anfrage: (f, _kennung, stand) => ({ ops: [{ liste: 'teilnahmen', op: 'delete', id: f.id, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `LÖSCHT 1 Teilnahme (${t(f.id, 40)}) von der Gästeliste — nicht rückholbar; die Person bleibt in der Kartei und lässt sich neu vormerken`,
  },

  // ── Vertriebsplanung: Umsatzziele und Leadkanäle (PATCH /api/crm/planung — nur eine angemeldete Person) ─────────────────────────────
  {
    id: 'umsatzziel_anlegen', bereich: 'marketing', titel: 'Umsatzziel anlegen',
    beschreibung: 'Legt in der Vertriebsplanung ein Umsatzziel für eine Business-Gesellschaft an (Zeitraum, Umsatz netto in Euro, optional Ø Deal-Wert) — daraus rechnet die Planung den Rückwärts-Trichter und die Wochenziele. Zahlen nur, wie die Person sie nennt.',
    route: '/api/crm/planung', methode: 'PATCH', wirkung: 'intern',
    felder: {
      gesellschaft: { typ: 'text', max: 80, beschreibung: 'Kennung der Business-Gesellschaft' },
      von: { typ: 'datum', beschreibung: 'Beginn JJJJ-MM-TT' },
      bis: { typ: 'datum', beschreibung: 'Ende JJJJ-MM-TT (höchstens drei Jahre)' },
      umsatz: { typ: 'zahl', beschreibung: 'Umsatz netto in Euro im Zeitraum' },
      titel: { typ: 'text', max: 80, beschreibung: 'Kurzer Titel (optional)' },
      dealWert: { typ: 'zahl', beschreibung: 'Ø Deal-Wert in Euro (optional — sonst gemessen)' },
    },
    pflicht: ['gesellschaft', 'von', 'bis', 'umsatz'],
    pruefen: f => kennungOk(f, 'gesellschaft') ?? zielPruefen(f),
    anfrage: (f, kennung) => ({ ops: [{ op: 'ziel', eintrag: { id: `uz-${kennung}`, gesellschaft: f.gesellschaft, von: f.von, bis: f.bis, umsatz: f.umsatz, ...mitWert({ titel: f.titel, dealWert: f.dealWert }) } }] }),
    vorschau: f => `Neues Umsatzziel: ${zielZeile(f)}`,
    zeigen: () => WEG.vertriebsplanung(),
  },
  {
    id: 'umsatzziel_aendern', bereich: 'marketing', titel: 'Umsatzziel ändern',
    beschreibung: 'Ändert ein bestehendes Umsatzziel der Vertriebsplanung (Umsatz, Zeitraum, Titel, Ø Deal-Wert) — nur die genannten Felder. Kennung uz-… aus marketing_stand mit nur=planung.',
    route: '/api/crm/planung', methode: 'PATCH', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des Umsatzziels (uz-…)' },
      von: { typ: 'datum', beschreibung: 'Beginn JJJJ-MM-TT (optional)' },
      bis: { typ: 'datum', beschreibung: 'Ende JJJJ-MM-TT (optional)' },
      umsatz: { typ: 'zahl', beschreibung: 'Umsatz netto in Euro (optional)' },
      titel: { typ: 'text', max: 80, beschreibung: 'Titel (optional)' },
      dealWert: { typ: 'zahl', beschreibung: 'Ø Deal-Wert in Euro (optional)' },
    },
    pflicht: ['id'],
    stand: { liste: 'datei.ziele', feld: 'stand', idFeld: 'id' },
    pruefen: f => kennungOk(f, 'id') ?? zielPruefen(f) ?? mindestensEins(f, 'von', 'bis', 'umsatz', 'titel', 'dealWert'),
    anfrage: (f, _kennung, stand) => ({ ops: [{ op: 'ziel', eintrag: { id: f.id, ...mitWert({ von: f.von, bis: f.bis, umsatz: f.umsatz, titel: f.titel, dealWert: f.dealWert }) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `Geändert wird: ${zielZeile(f) || '—'}`,
    zeigen: () => WEG.vertriebsplanung(),
  },
  {
    id: 'leadkanal_anlegen', bereich: 'marketing', titel: 'Leadkanal anlegen',
    beschreibung: 'Legt in der Vertriebsplanung einen Leadkanal an (woher Leads kommen sollen): Name, Herkunft, geplante Leads je Monat, Sales Cycle in Wochen, optional Kosten je Lead und der Bezug zu einer Kampagne oder Eventreihe.',
    route: '/api/crm/planung', methode: 'PATCH', wirkung: 'intern',
    felder: {
      name: { typ: 'text', max: 60, beschreibung: 'Name des Kanals' },
      herkunft: { typ: 'wahl', werte: KANAL_HERKUNFT_IDS, beschreibung: 'Woher die Leads kommen' },
      ...KANAL_FELDER,
    },
    pflicht: ['name', 'herkunft'],
    pruefen: kanalPruefen,
    anfrage: (f, kennung) => ({ ops: [{ op: 'kanal', eintrag: { id: `lk-${kennung}`, name: f.name, herkunft: f.herkunft, ...mitWert({ leadsMonat: f.leadsMonat, zyklusWochen: f.zyklusWochen, kostenJeLead: f.kostenJeLead, bezug: f.bezug }) } }] }),
    vorschau: f => `Neuer Leadkanal: ${kanalZeile(f)}`,
    zeigen: () => WEG.vertriebsplanung(),
  },
  {
    id: 'leadkanal_aendern', bereich: 'marketing', titel: 'Leadkanal ändern',
    beschreibung: 'Ändert einen Leadkanal der Vertriebsplanung (Name, geplante Leads je Monat, Sales Cycle, Kosten je Lead, Bezug, aktiv=false pausiert ihn) — nur die genannten Felder. Kennung lk-… aus marketing_stand mit nur=planung.',
    route: '/api/crm/planung', methode: 'PATCH', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des Leadkanals (lk-…)' },
      name: { typ: 'text', max: 60, beschreibung: 'Name (optional)' },
      ...KANAL_FELDER,
      aktiv: { typ: 'bool', beschreibung: 'false = pausiert, true = wieder aktiv (optional)' },
    },
    pflicht: ['id'],
    stand: { liste: 'datei.kanaele', feld: 'stand', idFeld: 'id' },
    pruefen: f => kennungOk(f, 'id') ?? kanalPruefen(f) ?? mindestensEins(f, 'name', 'leadsMonat', 'zyklusWochen', 'kostenJeLead', 'bezug', 'aktiv'),
    anfrage: (f, _kennung, stand) => ({ ops: [{ op: 'kanal', eintrag: { id: f.id, ...mitWert({ name: f.name, leadsMonat: f.leadsMonat, zyklusWochen: f.zyklusWochen, kostenJeLead: f.kostenJeLead, bezug: f.bezug, aktiv: f.aktiv }) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `Geändert wird: ${kanalZeile(f) || '—'}`,
    zeigen: () => WEG.vertriebsplanung(),
  },

  // ── Übergabe im Team (POST /api/crm/uebergabe) — Kontakte übergibt weiter das Werkzeug `uebergeben` (ein Weg statt zwei) ─────────────
  {
    id: 'uebergabe_team', bereich: 'marketing', titel: 'An eine Person im Team übergeben',
    beschreibung: 'Übergibt einen Deal, ein Mandat (Sales → Lieferung), ein Event, eine Kampagne, einen Beitrag oder eine Newsletter-Ausgabe an eine Person des Teams: die Zuständigkeit wechselt und die Person bekommt eine Aufgabe mit Link (Notiz und Frist stehen darin). Es wird nichts versendet. Einen Kontakt übergibt das Werkzeug uebergeben.',
    route: '/api/crm/uebergabe', methode: 'POST', wirkung: 'intern',
    felder: {
      art: { typ: 'wahl', werte: UEBERGABE_ARTEN_AKTION, beschreibung: 'Was übergeben wird (chance = Deal)' },
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des Eintrags' },
      an: { typ: 'text', max: 40, beschreibung: 'Team-Kürzel der Person, die übernimmt (oder „beide“)' },
      notiz: { typ: 'text', max: 600, beschreibung: 'Was die Person wissen muss — in den Worten der übergebenden Person (optional)' },
      frist: { typ: 'datum', beschreibung: 'Bis wann JJJJ-MM-TT (optional)' },
    },
    pflicht: ['art', 'id', 'an'],
    pruefen: f => kennungOk(f, 'id', 'an'),
    anfrage: f => ({ art: f.art, id: f.id, an: f.an, ...mitWert({ notiz: f.notiz, frist: f.frist }) }),
    vorschau: f => `${f.art === 'chance' ? 'Deal' : t(f.art, 12)} ${t(f.id, 40)} geht an ${t(f.an, 40)}${f.frist ? ` · bis ${t(f.frist, 10)}` : ''}${f.notiz ? ` · „${t(f.notiz, 100)}“` : ''} · Zuständigkeit wechselt, Aufgabe mit Link`,
  },

  // ── Kunden-Link im Fulfillment (POST /api/fulfillment/kunde — nur per Sitzung) ──────────────────────────────────────────────────────
  {
    id: 'kundenlink_verlaengern', bereich: 'marketing', titel: 'Kunden-Link verlängern',
    beschreibung: 'Verlängert den Kunden-Link eines Mandats (1 bis 180 Tage ab heute; ohne Angabe die Vorgabe). Der Kunde behält damit Zugang zu seinem Stand — nur per Klick der Person. Kennung kl-… aus marketing_stand mit nur=kundenlink und dem Mandat. Einen neuen Link legt die Person in der Oberfläche an (das Token gibt es nur dort, genau einmal).',
    route: '/api/fulfillment/kunde', methode: 'POST', wirkung: 'aussen',
    felder: {
      linkId: { typ: 'text', max: 40, beschreibung: 'Kennung des Kunden-Links (kl-…)' },
      tage: { typ: 'zahl', beschreibung: 'Wie viele Tage ab heute, 1 bis 180 (optional)' },
    },
    pflicht: ['linkId'],
    pruefen: f => (!KUNDENLINK.test(String(f.linkId)) ? 'linkId: Kennung kl-… erwartet.' : f.tage !== undefined && !ganz(f.tage, 1, 180) ? 'tage: ganze Zahl von 1 bis 180.' : null),
    anfrage: f => ({ aktion: 'verlaengern', linkId: f.linkId, ...mitWert({ tage: f.tage }) }),
    vorschau: f => `Kunden-Link ${t(f.linkId, 30)} gilt ${f.tage ? `${f.tage} Tage` : 'um die Vorgabe'} länger — der Kunde behält den Zugang`,
  },
  {
    // Entzieht einem Dritten den Zugang → Klasse „nur per Klick“ (siehe Kopf).
    id: 'kundenlink_widerrufen', bereich: 'marketing', titel: 'Kunden-Link widerrufen',
    beschreibung: 'Widerruft den Kunden-Link eines Mandats: der Kunde verliert sofort den Zugang; ein widerrufener Link lässt sich nicht zurückholen (nur ein neuer anlegen, in der Oberfläche). Nur per Klick der Person. Kennung kl-… aus marketing_stand mit nur=kundenlink.',
    route: '/api/fulfillment/kunde', methode: 'POST', wirkung: 'loeschen',
    felder: { linkId: { typ: 'text', max: 40, beschreibung: 'Kennung des Kunden-Links (kl-…)' } },
    pflicht: ['linkId'],
    pruefen: f => (KUNDENLINK.test(String(f.linkId)) ? null : 'linkId: Kennung kl-… erwartet.'),
    anfrage: f => ({ aktion: 'widerrufen', linkId: f.linkId }),
    vorschau: f => `WIDERRUFT 1 Kunden-Link (${t(f.linkId, 30)}) — der Kunde verliert sofort den Zugang; nicht rückholbar, nur ein neuer Link`,
  },

  // ── Verträge (POST /api/vertraege — fertigstellen, Status und Senden nur per Klick einer Person) ────────────────────────────────────
  {
    id: 'vertrag_anlegen', bereich: 'marketing', titel: 'Vertragsentwurf anlegen',
    beschreibung: 'Legt aus einer Vertragsvorlage einen ENTWURF an — vorbelegt aus einem Angebot, Deal, Mandat, Kontakt oder einer Firma (Partner und Werte liest der Server aus der Akte, nie von dir). Kennung der Vorlage aus marketing_stand mit nur=vertraege. Nur ein Entwurf: fertiggestellt und gesendet wird mit eigenem Klick. Keine rechtliche Bewertung.',
    route: '/api/vertraege', methode: 'POST', wirkung: 'intern',
    felder: {
      vorlageId: { typ: 'text', max: 80, beschreibung: 'Kennung der Vertragsvorlage' },
      gesellschaft: { typ: 'text', max: 80, beschreibung: 'Kennung der eigenen Gesellschaft als Vertragspartei (optional — sonst aus der Vorbelegung bzw. die Vorgabe)' },
      angebotId: { typ: 'text', max: 80, beschreibung: 'Vorbelegen aus diesem Angebot (optional)' },
      dealId: { typ: 'text', max: 80, beschreibung: 'Vorbelegen aus diesem Deal (optional)' },
      mandatId: { typ: 'text', max: 80, beschreibung: 'Vorbelegen aus diesem Mandat (optional)' },
      kontaktId: { typ: 'text', max: 80, beschreibung: 'Vertragspartner: Kontakt (optional)' },
      firmaId: { typ: 'text', max: 80, beschreibung: 'Vertragspartner: Firma (optional)' },
    },
    pflicht: ['vorlageId'],
    pruefen: f => kennungOk(f, 'vorlageId', 'gesellschaft', 'angebotId', 'dealId', 'mandatId', 'kontaktId', 'firmaId'),
    anfrage: f => ({ aktion: 'anlegen', vorlageId: f.vorlageId, ...mitWert({ gesellschaft: f.gesellschaft }), vorbelegung: mitWert({ angebotId: f.angebotId, dealId: f.dealId, mandatId: f.mandatId, kontaktId: f.kontaktId, firmaId: f.firmaId }) }),
    vorschau: f => `Vertragsentwurf aus Vorlage ${t(f.vorlageId, 40)}${[f.angebotId && `Angebot ${t(f.angebotId, 40)}`, f.dealId && `Deal ${t(f.dealId, 40)}`, f.mandatId && `Mandat ${t(f.mandatId, 40)}`, f.kontaktId && `Kontakt ${t(f.kontaktId, 40)}`, f.firmaId && `Firma ${t(f.firmaId, 40)}`].filter(Boolean).map(x => ` · ${x}`).join('')} · nur Entwurf`,
    zeigen: f => WEG.vertrag(mitWert({ angebotId: f.angebotId as string | undefined, dealId: f.dealId as string | undefined, mandatId: f.mandatId as string | undefined })),
  },
  {
    id: 'vertrag_fertigstellen', bereich: 'marketing', titel: 'Vertrag fertigstellen',
    beschreibung: 'Stellt einen Vertragsentwurf fertig: feste Nummer und festgeschriebenes PDF — danach nicht mehr änderbar (nur als neue Version). Verschickt wird damit noch nichts. Nur per Klick der Person. Meldet der Server Warnungen (ungeprüfte Vorlage, abweichende Paragraphen), nennst du sie der Person; trotzdem=true NUR, wenn sie diese Warnungen ausdrücklich bestätigt. Keine rechtliche Bewertung.',
    route: '/api/vertraege', methode: 'POST', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des Vertragsentwurfs (vtr-…)' },
      trotzdem: { typ: 'bool', beschreibung: 'true: die Person hat die Warnungen des Servers ausdrücklich bestätigt (optional)' },
    },
    pflicht: ['id'],
    stand: { liste: 'vertraege', feld: 'stand', idFeld: 'id' },
    pruefen: f => (VERTRAG.test(String(f.id)) ? null : 'id: Kennung vtr-… erwartet.'),
    anfrage: (f, _kennung, stand) => ({ aktion: 'fertigstellen', id: f.id, ...(stand ? { stand } : {}), ...(f.trotzdem === true ? { trotzdem: true } : {}) }),
    vorschau: f => `Vertrag ${t(f.id, 40)} wird fertiggestellt: feste Nummer und PDF, danach unveränderlich${f.trotzdem === true ? ' · TROTZ der Warnungen des Servers (von der Person bestätigt)' : ''} · es geht noch nichts raus`,
    zeigen: f => WEG.vertrag({ vertragId: String(f.id) }),
  },
  {
    id: 'vertrag_status', bereich: 'marketing', titel: 'Vertragsstatus vermerken',
    beschreibung: 'Vermerkt den Status eines fertigen Vertrags: versendet (wenn er außerhalb von MAKE OS hinausging — legt das Nachfassen an), aktiv, beendet, gekuendigt (zieht den Register-Eintrag und offene Raten eines Darlehens nach). „Unterschrieben“ geht nur mit dem unterschriebenen PDF in der Oberfläche. Der Vermerk selbst verschickt nichts.',
    route: '/api/vertraege', methode: 'POST', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des Vertrags (vtr-…)' },
      status: { typ: 'wahl', werte: VERTRAG_STATUS_ZIELE, beschreibung: 'Neuer Status' },
    },
    pflicht: ['id', 'status'],
    stand: { liste: 'vertraege', feld: 'stand', idFeld: 'id' },
    pruefen: f => (VERTRAG.test(String(f.id)) ? null : 'id: Kennung vtr-… erwartet.'),
    anfrage: (f, _kennung, stand) => ({ aktion: 'status', id: f.id, ...(stand ? { stand } : {}), status: f.status }),
    vorschau: f => `Vertrag ${t(f.id, 40)} → ${t(f.status, 12)}${f.status === 'beendet' || f.status === 'gekuendigt' ? ' · Register-Eintrag und offene Raten werden nachgezogen' : f.status === 'versendet' ? ' · nur der Vermerk, Nachfassen wird angelegt' : ''}`,
    zeigen: f => WEG.vertrag({ vertragId: String(f.id) }),
  },
  {
    id: 'vertrag_versenden', bereich: 'marketing', titel: 'Vertrag über Brevo senden',
    beschreibung: 'Sendet einen FERTIGEN Vertrag über Brevo an den Vertragspartner aus der Akte (Adresse und Text bestimmt der Server, genau das festgeschriebene PDF); danach steht er auf „versendet“, mit Akten-Eintrag und Nachfassen. Nur per Klick der Person. Werbesperre oder werbliche Wörter klärt die Person im Dialog der Oberfläche — hier wird dann nichts gesendet.',
    route: '/api/vertraege', methode: 'POST', wirkung: 'aussen',
    felder: { id: { typ: 'text', max: 80, beschreibung: 'Kennung des fertigen Vertrags (vtr-…)' } },
    pflicht: ['id'],
    stand: { liste: 'vertraege', feld: 'stand', idFeld: 'id' },
    pruefen: f => (VERTRAG.test(String(f.id)) ? null : 'id: Kennung vtr-… erwartet.'),
    anfrage: (f, kennung, stand) => ({ aktion: 'brevo-senden', id: f.id, anfrageId: kennung, ...(stand ? { stand } : {}) }),
    vorschau: f => `Vertrag ${t(f.id, 40)} geht über Brevo an den Vertragspartner aus der Akte (festgeschriebenes PDF) · danach „versendet“ und Nachfassen`,
    zeigen: f => WEG.vertrag({ vertragId: String(f.id) }),
  },

  // ── Newsletter über Brevo (POST /api/brevo/newsletter — nur volle Mitglieder, nur per Sitzung) ──────────────────────────────────────
  {
    id: 'newsletter_brevo_entwurf', bereich: 'marketing', titel: 'Newsletter als Entwurf an Brevo',
    beschreibung: 'Überträgt eine Newsletter-Ausgabe als ENTWURF einer Kampagne an Brevo bzw. aktualisiert den Entwurf dort — der Inhalt geht an den Versand-Dienst, versendet wird nichts. Nur per Klick der Person. Kennung der Ausgabe aus marketing_stand mit nur=newsletter.',
    route: '/api/brevo/newsletter', methode: 'POST', wirkung: 'aussen',
    felder: { id: { typ: 'text', max: 80, beschreibung: 'Kennung der Newsletter-Ausgabe' } },
    pflicht: ['id'],
    pruefen: f => kennungOk(f, 'id'),
    anfrage: f => ({ id: f.id }),
    vorschau: f => `Newsletter-Ausgabe ${t(f.id, 40)} geht als Entwurf an Brevo (Inhalt wird übertragen) · noch kein Versand`,
    zeigen: f => WEG.marketing('newsletter', String(f.id)),
  },
  {
    id: 'newsletter_test', bereich: 'marketing', titel: 'Newsletter-Test an die eigene Adresse',
    beschreibung: 'Schickt die Test-Mail einer Newsletter-Ausgabe über Brevo — NUR an die eigene Konto-Adresse der Person (nie an eine andere). Voraussetzung: die Ausgabe liegt als Entwurf in Brevo. Nur per Klick der Person.',
    route: '/api/brevo/newsletter', methode: 'POST', wirkung: 'aussen',
    felder: { id: { typ: 'text', max: 80, beschreibung: 'Kennung der Newsletter-Ausgabe' } },
    pflicht: ['id'],
    pruefen: f => kennungOk(f, 'id'),
    anfrage: f => ({ aktion: 'test', id: f.id }),
    vorschau: f => `Test-Mail der Ausgabe ${t(f.id, 40)} geht über Brevo nur an die eigene Konto-Adresse`,
    zeigen: f => WEG.marketing('newsletter', String(f.id)),
  },
  {
    id: 'newsletter_versenden', bereich: 'marketing', titel: 'Newsletter jetzt versenden',
    beschreibung: 'Versendet eine Newsletter-Ausgabe über Brevo an die Newsletter-Liste — sofort und nicht rückholbar. Nur per Klick der Person. empfaenger = die Zahl der Empfänger, die die Person bestätigt (aus marketing_stand mit nur=newsletter bzw. wie sie die Newsletter-Seite zeigt); weicht sie beim Senden von der Liste ab oder wurde die Ausgabe geändert, lehnt der Server ab und es geht nichts raus. Nie raten.',
    route: '/api/brevo/newsletter', methode: 'POST', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung der Newsletter-Ausgabe' },
      empfaenger: { typ: 'zahl', beschreibung: 'Bestätigte Zahl der Empfänger (ganze Zahl)' },
    },
    pflicht: ['id', 'empfaenger'],
    pruefen: f => kennungOk(f, 'id') ?? (ganz(f.empfaenger, 0, 10_000_000) ? null : 'empfaenger: ganze Zahl ab 0.'),
    anfrage: (f, kennung) => ({ aktion: 'senden', id: f.id, anfrageId: kennung, bestaetigt: true, empfaenger: f.empfaenger }),
    vorschau: f => `VERSAND: Newsletter-Ausgabe ${t(f.id, 40)} geht über Brevo an ${String(f.empfaenger)} Empfänger — sofort, nicht rückholbar (stimmt die Zahl beim Senden nicht mehr, geht nichts raus)`,
    zeigen: f => WEG.marketing('newsletter', String(f.id)),
  },

  // ── Social: Reel-Werkstatt (POST /api/social/werkstatt) und Community (POST /api/social/community) — nur per Sitzung ────────────────
  {
    id: 'werkstatt_anlegen', bereich: 'marketing', titel: 'Auftrag in der Werkstatt anlegen',
    beschreibung: 'Legt in der Reel-Werkstatt einen Auftrag als Entwurf an (Reel oder Bild) — optional für einen Kanal und einen geplanten Beitrag, mit Medien aus der Business-Ablage (Kennungen md-…, mit Komma). Geschnitten, gerendert und veröffentlicht wird damit nichts.',
    route: '/api/social/werkstatt', methode: 'POST', wirkung: 'intern',
    felder: {
      ziel: { typ: 'wahl', werte: ['reel', 'bild'], beschreibung: 'Was entstehen soll' },
      titel: { typ: 'text', max: 120, beschreibung: 'Titel (optional — sonst der des Beitrags)' },
      format: { typ: 'wahl', werte: WERKSTATT_FORMATE_IDS, beschreibung: 'Seitenverhältnis (ohne Angabe: Reel 9:16, Bild 4:5)' },
      kanalId: { typ: 'text', max: 80, beschreibung: 'Kennung des Social-Kanals (optional)' },
      folgeId: { typ: 'text', max: 80, beschreibung: 'Kennung des geplanten Beitrags im Kanal (optional, braucht kanalId)' },
      medien: { typ: 'text', max: 1400, beschreibung: 'Kennungen der Medien (md-…), mit Komma (optional)' },
    },
    pflicht: ['ziel'],
    pruefen: f => kennungOk(f, 'kanalId', 'folgeId') ?? (f.folgeId && !f.kanalId ? 'folgeId braucht kanalId (der Beitrag gehört zum Kanal).' : liste(f.medien).some(m => !MEDIUM.test(m)) ? 'medien: nur Kennungen md-… (mit Komma).' : liste(f.medien).length > 30 ? 'medien: höchstens 30 Clips je Auftrag.' : null),
    anfrage: f => ({ aktion: 'anlegen', ziel: f.ziel, ...mitWert({ titel: f.titel, format: f.format, kanalId: f.kanalId, folgeId: f.folgeId }), medien: liste(f.medien) }),
    vorschau: f => `Neuer Werkstatt-Auftrag (${t(f.ziel, 5)}${f.format ? `, ${t(f.format, 5)}` : ''})${f.titel ? ` „${t(f.titel, 80)}“` : ''}${f.kanalId ? ` · Kanal ${t(f.kanalId, 40)}` : ''}${f.folgeId ? ` · Beitrag ${t(f.folgeId, 40)}` : ''} · ${liste(f.medien).length} Medien · Entwurf`,
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'werkstatt_rendern', bereich: 'marketing', titel: 'Werkstatt-Auftrag rendern',
    beschreibung: 'Reiht einen Werkstatt-Auftrag zum Rendern ein — das Ergebnis ist ein neues Medium in der Ablage; rausgehen darf es erst nach der Freigabe eines Menschen. Kennung wk-… aus marketing_stand mit nur=werkstatt.',
    route: '/api/social/werkstatt', methode: 'POST', wirkung: 'intern',
    felder: { id: { typ: 'text', max: 80, beschreibung: 'Kennung des Auftrags (wk-…)' } },
    pflicht: ['id'],
    stand: { liste: 'auftraege', feld: 'stand', idFeld: 'id' },
    pruefen: f => kennungOk(f, 'id'),
    anfrage: (f, _kennung, stand) => ({ aktion: 'rendern', id: f.id, ...(stand ? { stand } : {}) }),
    vorschau: f => `Werkstatt-Auftrag ${t(f.id, 40)} wird gerendert → neues Medium in der Ablage (nichts wird veröffentlicht)`,
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'community_antworten', bereich: 'marketing', titel: 'Auf Kommentar oder DM antworten',
    beschreibung: 'Antwortet öffentlich auf einen Kommentar bzw. per DM in einem Instagram-Gespräch des eigenen Kanals — geht SOFORT an Dritte, nur per Klick der Person. Text nur in den Worten der Person (Kommentar höchstens 2200 Zeichen, DM kürzer; „sagen wir nie“-Wörter, Tageslimits und das 24-Stunden-Fenster prüft der Server). Kennungen aus marketing_stand mit nur=community.',
    route: '/api/social/community', methode: 'POST', wirkung: 'aussen',
    felder: {
      kanalId: { typ: 'text', max: 80, beschreibung: 'Kennung des Social-Kanals' },
      faden: { typ: 'text', max: 200, beschreibung: 'Kennung des Gesprächs (km~… bzw. dm~…)' },
      text: { typ: 'text', max: 2200, beschreibung: 'Die Antwort, wie die Person sie will' },
      antwortAuf: { typ: 'text', max: 120, beschreibung: 'Kennung des Kommentars, auf den geantwortet wird (optional)' },
    },
    pflicht: ['kanalId', 'faden', 'text'],
    pruefen: f => kennungOk(f, 'kanalId') ?? (/^(km|dm)~/.test(String(f.faden)) ? null : 'faden: Kennung km~… oder dm~… erwartet.'),
    anfrage: f => ({ aktion: 'antworten', kanalId: f.kanalId, faden: f.faden, text: f.text, ...mitWert({ antwortAuf: f.antwortAuf }) }),
    vorschau: f => `${String(f.faden).startsWith('dm~') ? 'DM' : 'Öffentlicher Kommentar'} auf Instagram (Kanal ${t(f.kanalId, 40)}): „${t(f.text, 300)}“ — geht sofort raus`,
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'community_erledigt', bereich: 'marketing', titel: 'Community-Gespräch als erledigt vermerken',
    beschreibung: 'Vermerkt ein Instagram-Gespräch (Kommentare eines Beitrags bzw. eine DM) als erledigt — nur der Vermerk in MAKE OS, es geht nichts raus.',
    route: '/api/social/community', methode: 'POST', wirkung: 'intern',
    felder: {
      kanalId: { typ: 'text', max: 80, beschreibung: 'Kennung des Social-Kanals' },
      faden: { typ: 'text', max: 200, beschreibung: 'Kennung des Gesprächs (km~… bzw. dm~…)' },
    },
    pflicht: ['kanalId', 'faden'],
    pruefen: f => kennungOk(f, 'kanalId') ?? (/^(km|dm)~/.test(String(f.faden)) ? null : 'faden: Kennung km~… oder dm~… erwartet.'),
    anfrage: f => ({ aktion: 'erledigt', kanalId: f.kanalId, faden: f.faden }),
    vorschau: f => `Gespräch ${t(f.faden, 60)} gilt als erledigt`,
    zeigen: () => WEG.marketing('social'),
  },
  ...AKTIONEN_EVENT_ABLAUF,
  ...AKTIONEN_KAMPAGNEN_MOTOR,
];
