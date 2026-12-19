// ─── Aktions-Katalog · Runde 2 · Kanäle (19.12.) ─────────────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). Regeln wie in den anderen Teil-Listen: Route der Oberfläche, Felder, Wirkung, Vorschau — rein,
// client-sicher, keine Namen/Beträge; Hilfen lokal (kein Import aus aktionen.ts).
//
// Abdeckung K (MANNI_ABDECKUNG.md › Runde 2): Website-Inhalte (FAQ, Fakten, Text-Bausteine) und Website-Eingänge, die nicht ankamen · Social
// (Kanäle, Formate, Folgen, Freigabe, Not-Aus, Zahlen) · Rückmeldungen aus Brevo ohne Kontakt · Anwalts-Mappe.
// Jede Zeile trifft GENAU den Körper, den die Oberfläche schickt (Kommentar der jeweiligen route.ts). Die Kennungen dafür liest Manni mit
// `kanaele_stand` (lib/manni/kanaele-werkzeuge.ts).
//
// Wirkung:
//   · `aussen` = wird öffentlich bzw. geht an Dritte — nur per Klick aus der eigenen Sitzung: JEDE Änderung an Website-Inhalten (die Website liest sie
//     über die öffentliche Schnittstelle), die Freigabe einer Folge bzw. eines Formats (danach darf die Automatik veröffentlichen), das Umplanen einer
//     freigegebenen Folge, das Lösen des Not-Aus, „Eingang erneut versuchen“ (kann die Mail an den Anfragenden auslösen).
//   · `loeschen` = leert unwiderruflich (`website_eingang_verwerfen`, `website_eintrag_entfernen`) — ebenfalls nur per Klick.
//   · Alle Routen hier nehmen Schreibendes nur per Sitzung (Dienstweg 403) — keine Zeile in lib/manni/innen.ts; die internen Aktionen tragen
//     deshalb `freigabe: 'sitzung'` (ein Ja über Telegram/WhatsApp führt sie nie aus).
// Nicht hier (mit Grund): Einzelmail aus einer Brevo-Vorlage und WhatsApp — der Empfänger ist dort NUR eine Kontakt-Kennung, Adresse bzw. Nummer
// liest der Server aus der Akte und prüft Art. 18/Werbesperre schon beim Vorbereiten; das kann eine reine Katalog-Zeile nicht
// (`kanal_nachricht_vorbereiten`, lib/manni/kanaele-werkzeuge.ts). Plattform verbinden/trennen (Anmeldung beim Anbieter), Kennzahlen-Import (Datei),
// Redaktions-Agent auf Knopfdruck (Modell-Lauf), Startwerte der Website (Vorschau → Klick, nur Inhaber), Leitplanken/Autonomie-Stufe und
// Antwort-Automatik eines Kanals, Angebote/Bausteine/Bilder/Events der Website (ganzer Eintrag mit Preis bzw. Medien-Bezug — in der Oberfläche).
import type { AktionDef } from './typen';
import { WEG } from '@/lib/wege';
import { RECHT_HINWEIS } from '@/lib/recht/typen';
import { istKontaktKennung } from '@/lib/kennung';

const t = (v: unknown, n = 80) => String(v ?? '').slice(0, n);
const mitWert = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
const UHRZEIT = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Kennungen des Social-Bestands (`sk-…` Kanal, `sf-…` Format, `sv-…` Folge) — dieselbe Form wie lib/social/daten.ts. */
const SOCIAL_ID = /^[a-z]{2}-[a-z0-9-]{1,64}$/;
const WEB_EIGEN = /^w[a-z]-[a-z0-9-]{4,64}$/;
const WEB_TEXT = /^[a-z][a-z0-9_.-]{0,60}$/;
const EINGANG = /^we-[a-z0-9-]{4,60}$/;
const RUECKMELDUNG = /^[a-f0-9]{32}$/;
const GESELLSCHAFT = /^(kdc|kdv|ug|g-[a-z0-9][a-z0-9-]{3,62})$/;
const BEREICH = /^[a-z0-9äöüß-]{1,40}$/;
const ganz = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const ohneSpitze = (f: Readonly<Record<string, unknown>>, ...namen: string[]): string | null => {
  for (const n of namen) if (typeof f[n] === 'string' && /[<>]/.test(f[n] as string)) return `${n}: bitte ohne < und >.`;
  return null;
};
const socialId = (f: Readonly<Record<string, unknown>>, ...namen: string[]): string | null => {
  for (const n of namen) if (f[n] !== undefined && !SOCIAL_ID.test(String(f[n]))) return `${n}: keine gültige Kennung (aus kanaele_stand mit nur=social).`;
  return null;
};
/** „instagram, linkedin“ → Liste; leere und doppelte fallen weg. */
const plattformen = (v: unknown): string[] => [...new Set(String(v ?? '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean))];
/** Die Kennung eines neuen FAQ-/Fakten-Eintrags aus der Kennung der Karte (wiederholbar): `wq-<uuid>` bzw. `wf-<uuid>`. */
const webKennung = (praefix: 'wq' | 'wf', kennung: string) => `${praefix}-${kennung.replace(/^[a-z]+-/, '')}`;
/** Offene Fragen der Mappe: eine je Zeile (oder mit „;“ getrennt). */
export const mappeFragen = (v: unknown): string[] => String(v ?? '').split(/[\n;]+/).map(x => x.trim()).filter(Boolean);

/** Dieselben Kennungen wie die Quellen — die Wächterdatei prüft den Gleichlauf. */
export const SOCIAL_PLATTFORM_IDS = ['tiktok', 'instagram', 'youtube', 'linkedin'] as const;
export const SOCIAL_FORMAT_ARTEN = ['video', 'karussell', 'text', 'bild'] as const;
/** Zustände, die Manni an einer Folge setzen darf, ohne dass etwas hinausgeht (freigeben ist eine eigene Aktion, „veröffentlicht“ ein eigener Vermerk). */
export const FOLGE_STATUS_INTERN = ['idee', 'entwurf', 'verworfen'] as const;
export const WEB_LISTEN_AKTION = ['faq', 'fakten', 'texte'] as const;
export const EINGANG_AKTIONEN = ['erneut', 'uebernehmen', 'verwerfen'] as const;
export const MAPPE_ARTEN = ['gesellschaft', 'vertrag', 'risiko'] as const;

const WEBSITE = '/api/website/intern';
const SOCIAL = '/api/social';
const SOCIAL_SICHT = 'space=business';
const OEFFENTLICH = 'Die Website zeigt sichtbare Einträge öffentlich — nur per Klick der Person.';

const FOLGE_TEXTE = {
  titel: { typ: 'text', max: 300, beschreibung: 'Titel der Folge (Arbeitstitel, intern)' },
  skript: { typ: 'text', max: 12000, beschreibung: 'Skript bzw. Sprechtext (optional)' },
  hook: { typ: 'text', max: 300, beschreibung: 'Der erste Satz (Hook) — beim Ändern ersetzt er die bisherigen Hook-Varianten (optional)' },
  beschriftung: { typ: 'text', max: 2200, beschreibung: 'Post-Text/Beschriftung (optional)' },
  ersterKommentar: { typ: 'text', max: 2200, beschreibung: 'Erster Kommentar unter dem Beitrag (optional)' },
  cta: { typ: 'text', max: 300, beschreibung: 'Aufruf am Ende (optional)' },
  saeule: { typ: 'text', max: 60, beschreibung: 'Themen-Säule des Kanals (optional)' },
  kampagne: { typ: 'text', max: 60, beschreibung: 'Kampagne — nur Ordnung/Filter (optional)' },
} as const;
const folgeInhalt = (f: Readonly<Record<string, unknown>>) => mitWert({
  titel: f.titel, skript: f.skript, beschriftung: f.beschriftung, ersterKommentar: f.ersterKommentar, cta: f.cta, saeule: f.saeule, kampagne: f.kampagne,
  ...(f.hook ? { hooks: [{ text: f.hook }] } : {}),
});
const planPruefen = (f: Readonly<Record<string, unknown>>): string | null => {
  if (f.geplantUm !== undefined && !UHRZEIT.test(String(f.geplantUm))) return 'geplantUm: HH:MM erwartet.';
  if (f.geplantUm !== undefined && f.geplantAm === undefined) return 'geplantUm braucht geplantAm (den Tag).';
  return null;
};

export const AKTIONEN_KANAELE: readonly AktionDef[] = [
  // ── Website: Inhalte ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'website_faq_anlegen', bereich: 'marketing', titel: 'FAQ-Eintrag für die Website anlegen', liestAus: 'kanaele_stand',
    beschreibung: `Legt eine Frage mit Antwort in den Website-Inhalten an (Markttraktion › Website › Inhalte). Mit sichtbar=true steht sie sofort auf der Website; ohne Angabe bleibt sie verborgen. ${OEFFENTLICH} Text nur in den Worten der Person, ohne < und >.`,
    route: WEBSITE, methode: 'PATCH', wirkung: 'aussen',
    felder: {
      frage: { typ: 'text', max: 300, beschreibung: 'Die Frage' },
      antwort: { typ: 'text', max: 3000, beschreibung: 'Die Antwort' },
      bereich: { typ: 'text', max: 40, beschreibung: 'Bereich aus der Werteliste der Website (optional, aus kanaele_stand mit nur=website)' },
      gruppe: { typ: 'text', max: 80, beschreibung: 'Überschrift der Gruppe auf der Website (optional)' },
      sichtbar: { typ: 'bool', beschreibung: 'true: sofort auf der Website zeigen (Vorgabe: verborgen)' },
    },
    pflicht: ['frage', 'antwort'],
    pruefen: f => ohneSpitze(f, 'frage', 'antwort', 'gruppe') ?? (f.bereich !== undefined && !BEREICH.test(String(f.bereich)) ? 'bereich: ein kurzes Wort aus der Werteliste (a–z, 0–9, -).' : null),
    anfrage: (f, kennung) => ({ ops: [{ liste: 'faq', art: 'setze', id: webKennung('wq', kennung), eintrag: { frage: f.frage, antwort: f.antwort, sichtbar: f.sichtbar === true, rang: 0, ...mitWert({ bereich: f.bereich, gruppe: f.gruppe }) } }] }),
    vorschau: f => `FAQ ${f.sichtbar === true ? 'SICHTBAR auf der Website' : 'verborgen'}: „${t(f.frage, 120)}“ → „${t(f.antwort, 200)}“${f.gruppe ? ` · Gruppe ${t(f.gruppe, 40)}` : ''}`,
    zeigen: () => WEG.website('inhalte'),
  },
  {
    id: 'website_faq_aendern', bereich: 'marketing', titel: 'FAQ-Eintrag der Website ändern', liestAus: 'kanaele_stand',
    beschreibung: `Ersetzt einen bestehenden FAQ-Eintrag der Website GANZ (die Route kennt kein Teil-Ändern): Frage, Antwort, sichtbar und rang immer angeben; bereich und gruppe fallen weg, wenn du sie nicht nennst. Werte und Kennung (wq-…) aus kanaele_stand mit nur=website. ${OEFFENTLICH}`,
    route: WEBSITE, methode: 'PATCH', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 67, beschreibung: 'Kennung des Eintrags (wq-…)' },
      frage: { typ: 'text', max: 300, beschreibung: 'Die Frage' },
      antwort: { typ: 'text', max: 3000, beschreibung: 'Die Antwort' },
      sichtbar: { typ: 'bool', beschreibung: 'Auf der Website zeigen?' },
      rang: { typ: 'zahl', beschreibung: 'Reihenfolge (ganze Zahl ab 0, wie bisher)' },
      bereich: { typ: 'text', max: 40, beschreibung: 'Bereich (optional — ohne Angabe entfernt)' },
      gruppe: { typ: 'text', max: 80, beschreibung: 'Gruppe (optional — ohne Angabe entfernt)' },
    },
    pflicht: ['id', 'frage', 'antwort', 'sichtbar', 'rang'],
    pruefen: f => (!WEB_EIGEN.test(String(f.id)) ? 'id: keine gültige Kennung eines FAQ-Eintrags (wq-…).' : !ganz(f.rang, 0, 100000) ? 'rang: ganze Zahl von 0 bis 100000.' : ohneSpitze(f, 'frage', 'antwort', 'gruppe') ?? (f.bereich !== undefined && !BEREICH.test(String(f.bereich)) ? 'bereich: ein kurzes Wort aus der Werteliste (a–z, 0–9, -).' : null)),
    stand: { liste: 'inhalt.faq', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _k, stand) => ({ ops: [{ liste: 'faq', art: 'setze', id: f.id, eintrag: { frage: f.frage, antwort: f.antwort, sichtbar: f.sichtbar === true, rang: f.rang, ...mitWert({ bereich: f.bereich, gruppe: f.gruppe }) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `wird ersetzt · ${f.sichtbar === true ? 'SICHTBAR auf der Website' : 'verborgen'}: „${t(f.frage, 120)}“ → „${t(f.antwort, 200)}“`,
    zeigen: () => WEG.website('inhalte'),
  },
  {
    id: 'website_fakt_anlegen', bereich: 'marketing', titel: 'Fakt für die Website anlegen', liestAus: 'kanaele_stand',
    beschreibung: `Legt einen Fakt in den Website-Inhalten an (eine Zeile für die KI-Suche der Website, optional mit Titel). Mit sichtbar=true steht er sofort öffentlich. ${OEFFENTLICH} Nur belegbare eigene Angaben in den Worten der Person.`,
    route: WEBSITE, methode: 'PATCH', wirkung: 'aussen',
    felder: {
      text: { typ: 'text', max: 400, beschreibung: 'Der Fakt (ein Satz)' },
      titel: { typ: 'text', max: 80, beschreibung: 'Titel (optional)' },
      sichtbar: { typ: 'bool', beschreibung: 'true: sofort auf der Website zeigen (Vorgabe: verborgen)' },
    },
    pflicht: ['text'],
    pruefen: f => ohneSpitze(f, 'text', 'titel'),
    anfrage: (f, kennung) => ({ ops: [{ liste: 'fakten', art: 'setze', id: webKennung('wf', kennung), eintrag: { text: f.text, sichtbar: f.sichtbar === true, rang: 0, ...mitWert({ titel: f.titel }) } }] }),
    vorschau: f => `Fakt ${f.sichtbar === true ? 'SICHTBAR auf der Website' : 'verborgen'}: „${t(f.text, 200)}“`,
    zeigen: () => WEG.website('inhalte'),
  },
  {
    id: 'website_text_aendern', bereich: 'marketing', titel: 'Text-Baustein der Website ändern', liestAus: 'kanaele_stand',
    beschreibung: `Ersetzt den Text eines bestehenden Text-Bausteins der Website (Schlüssel wie „start.titel“ aus kanaele_stand mit nur=website). Der neue Text steht sofort auf der Website. ${OEFFENTLICH} Neue Schlüssel legt die Person in der Oberfläche an (die Website muss sie kennen).`,
    route: WEBSITE, methode: 'PATCH', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 61, beschreibung: 'Schlüssel des Text-Bausteins' },
      text: { typ: 'text', max: 2000, beschreibung: 'Der neue Text' },
    },
    pflicht: ['id', 'text'],
    pruefen: f => (!WEB_TEXT.test(String(f.id)) ? 'id: kein gültiger Schlüssel eines Text-Bausteins.' : ohneSpitze(f, 'text')),
    stand: { liste: 'inhalt.texte', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _k, stand) => ({ ops: [{ liste: 'texte', art: 'setze', id: f.id, eintrag: { text: f.text }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `Text-Baustein ${t(f.id, 61)} steht danach so auf der Website: „${t(f.text, 300)}“`,
    zeigen: () => WEG.website('inhalte'),
  },
  {
    id: 'website_eintrag_entfernen', bereich: 'marketing', titel: 'Eintrag aus den Website-Inhalten entfernen', liestAus: 'kanaele_stand',
    beschreibung: 'Entfernt EINEN FAQ-Eintrag, Fakt oder Text-Baustein aus den Website-Inhalten — endgültig, es gibt keinen Papierkorb (er verschwindet auch von der Website). Nur per Klick der Person. Wer nur verbergen will: website_faq_aendern mit sichtbar=false. Kennung aus kanaele_stand mit nur=website.',
    route: WEBSITE, methode: 'PATCH', wirkung: 'loeschen',
    felder: {
      liste: { typ: 'wahl', werte: WEB_LISTEN_AKTION, beschreibung: 'Welche Liste' },
      id: { typ: 'text', max: 67, beschreibung: 'Kennung des Eintrags' },
    },
    pflicht: ['liste', 'id'],
    pruefen: f => (!(f.liste === 'texte' ? WEB_TEXT : WEB_EIGEN).test(String(f.id)) ? 'id: keine gültige Kennung für diese Liste.' : null),
    stand: { liste: 'inhalt.{liste}', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _k, stand) => ({ ops: [{ liste: f.liste, art: 'weg', id: f.id, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `1 Eintrag (${t(f.liste, 10)}) wird ENDGÜLTIG entfernt — nicht rückholbar, auch von der Website weg`,
    zeigen: () => WEG.website('inhalte'),
  },

  // ── Website: Eingänge, die nicht ankamen ───────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'website_eingang_erneut', bereich: 'marketing', titel: 'Website-Eingang erneut versuchen', liestAus: 'kanaele_stand',
    beschreibung: 'Versucht einen hängen gebliebenen Website-Eingang (Unterlage angefordert, Newsletter-Anmeldung) sofort noch einmal: die offenen Schritte laufen erneut — dabei kann die Mail an die anfragende Person hinausgehen. Nur per Klick der Person. Kennung we-… aus kanaele_stand mit nur=eingaenge.',
    route: '/api/website/eingang', methode: 'POST', wirkung: 'aussen',
    felder: { id: { typ: 'text', max: 63, beschreibung: 'Kennung des Eingangs (we-…)' } },
    pflicht: ['id'],
    pruefen: f => (!EINGANG.test(String(f.id)) ? 'id: keine gültige Kennung eines Eingangs (we-…).' : null),
    anfrage: f => ({ aktion: 'erneut', id: f.id }),
    vorschau: f => `Eingang ${t(f.id, 63)}: offene Schritte noch einmal (Mail an die anfragende Person kann hinausgehen)`,
    zeigen: () => WEG.marketing('anfragen'),
  },
  {
    id: 'website_eingang_uebernehmen', bereich: 'marketing', titel: 'Website-Eingang als Anfrage übernehmen', liestAus: 'kanaele_stand',
    beschreibung: 'Übernimmt einen hängen gebliebenen Website-Eingang von Hand als Anfrage in die Kartei (Kanal Website, Follow-up „Anfrage prüfen“) — es geht dabei KEINE Mail hinaus, keine Einwilligung wird gesetzt. Kennung we-… aus kanaele_stand mit nur=eingaenge.',
    route: '/api/website/eingang', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung',
    felder: { id: { typ: 'text', max: 63, beschreibung: 'Kennung des Eingangs (we-…)' } },
    pflicht: ['id'],
    pruefen: f => (!EINGANG.test(String(f.id)) ? 'id: keine gültige Kennung eines Eingangs (we-…).' : null),
    anfrage: f => ({ aktion: 'uebernehmen', id: f.id }),
    vorschau: f => `Eingang ${t(f.id, 63)} → Anfrage in der Kartei (ohne Mail)`,
    zeigen: () => WEG.marketing('anfragen'),
  },
  {
    id: 'website_eingang_verwerfen', bereich: 'marketing', titel: 'Website-Eingang verwerfen', liestAus: 'kanaele_stand',
    beschreibung: 'Verwirft einen hängen gebliebenen Website-Eingang: seine Daten werden sofort und unwiderruflich gelöscht, die Person bekommt nichts. Nur per Klick der Person. Kennung we-… aus kanaele_stand mit nur=eingaenge.',
    route: '/api/website/eingang', methode: 'POST', wirkung: 'loeschen',
    felder: { id: { typ: 'text', max: 63, beschreibung: 'Kennung des Eingangs (we-…)' } },
    pflicht: ['id'],
    pruefen: f => (!EINGANG.test(String(f.id)) ? 'id: keine gültige Kennung eines Eingangs (we-…).' : null),
    anfrage: f => ({ aktion: 'verwerfen', id: f.id }),
    vorschau: f => `Eingang ${t(f.id, 63)}: Daten werden ENDGÜLTIG gelöscht — nicht rückholbar`,
    zeigen: () => WEG.marketing('anfragen'),
  },

  // ── Social: Kanäle ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'social_kanal_anlegen', bereich: 'marketing', titel: 'Social-Kanal anlegen', liestAus: 'kanaele_stand',
    beschreibung: 'Legt einen Social-Kanal an (Marketing › Social): Name, Plattformen, Art (faceless oder firma — eine Personenmarke legt die Person selbst in der Oberfläche an), optional Handle, Sprache und die Gesellschaft als Absender. Der Kanal startet mit den vorsichtigen Leitplanken (nichts wird von selbst veröffentlicht); Markenprofil, Leitplanken und Verbindung zur Plattform richtet die Person in der Oberfläche ein.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      name: { typ: 'text', max: 300, beschreibung: 'Name des Kanals' },
      plattformen: { typ: 'text', max: 60, beschreibung: `Plattformen mit Komma: ${SOCIAL_PLATTFORM_IDS.join(', ')}` },
      art: { typ: 'wahl', werte: ['faceless', 'firma'], beschreibung: 'Kontotyp (Vorgabe faceless)' },
      handle: { typ: 'text', max: 60, beschreibung: 'Handle ohne @ (optional)' },
      sprache: { typ: 'wahl', werte: ['de', 'en'], beschreibung: 'Sprache (Vorgabe de)' },
      gesellschaft: { typ: 'text', max: 64, beschreibung: 'Kennung der Business-Gesellschaft als Absender (optional, bei art=firma nötig für Stufe 2)' },
    },
    pflicht: ['name', 'plattformen'],
    pruefen: f => {
      const p = plattformen(f.plattformen);
      if (!p.length || p.some(x => !(SOCIAL_PLATTFORM_IDS as readonly string[]).includes(x))) return `plattformen: ${SOCIAL_PLATTFORM_IDS.join(', ')} (mit Komma).`;
      return f.gesellschaft !== undefined && !GESELLSCHAFT.test(String(f.gesellschaft)) ? 'gesellschaft: keine gültige Kennung einer Gesellschaft.' : null;
    },
    anfrage: f => ({ ops: [{ op: 'kanal', eintrag: { name: f.name, plattformen: plattformen(f.plattformen), ...mitWert({ art: f.art, handle: f.handle, sprache: f.sprache, gesellschaft: f.gesellschaft }) } }] }),
    vorschau: f => `Kanal „${t(f.name)}“ · ${plattformen(f.plattformen).join(', ')}${f.art ? ` · ${t(f.art, 10)}` : ''} — ohne Verbindung, nichts wird veröffentlicht`,
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'social_kanal_aendern', bereich: 'marketing', titel: 'Social-Kanal umbenennen', liestAus: 'kanaele_stand',
    beschreibung: 'Ändert Name, Handle oder Sprache eines Social-Kanals — nur die genannten Felder. Markenprofil, Leitplanken und Autonomie-Stufe ändert die Person in der Oberfläche. Kennung sk-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      id: { typ: 'text', max: 67, beschreibung: 'Kennung des Kanals (sk-…)' },
      name: { typ: 'text', max: 300, beschreibung: 'Neuer Name (optional)' },
      handle: { typ: 'text', max: 60, beschreibung: 'Neues Handle ohne @ (optional)' },
      sprache: { typ: 'wahl', werte: ['de', 'en'], beschreibung: 'Sprache (optional)' },
    },
    pflicht: ['id'],
    pruefen: f => socialId(f, 'id') ?? (f.name === undefined && f.handle === undefined && f.sprache === undefined ? 'Nichts zu ändern: name, handle oder sprache nennen.' : null),
    stand: { liste: 'datei.kanaele', feld: 'stand', idFeld: 'id', abfrage: SOCIAL_SICHT },
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'kanal', eintrag: { id: f.id, ...mitWert({ name: f.name, handle: f.handle, sprache: f.sprache }) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => [f.name && `Name „${t(f.name)}“`, f.handle && `Handle ${t(f.handle, 60)}`, f.sprache && `Sprache ${t(f.sprache, 2)}`].filter(Boolean).join(' · '),
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'social_kanal_archiv', bereich: 'marketing', titel: 'Social-Kanal archivieren', liestAus: 'kanaele_stand',
    beschreibung: 'Archiviert einen Social-Kanal (archiv=true) bzw. holt ihn zurück (archiv=false). Nichts wird gelöscht: Formate, Folgen und Zahlen bleiben. Kennung sk-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      id: { typ: 'text', max: 67, beschreibung: 'Kennung des Kanals (sk-…)' },
      archiv: { typ: 'bool', beschreibung: 'true = archivieren, false = zurückholen' },
    },
    pflicht: ['id', 'archiv'],
    pruefen: f => socialId(f, 'id'),
    stand: { liste: 'datei.kanaele', feld: 'stand', idFeld: 'id', abfrage: SOCIAL_SICHT },
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'kanal-archiv', id: f.id, archiv: f.archiv === true, ...(stand ? { stand } : {}) }] }),
    vorschau: f => (f.archiv === true ? 'ins Archiv (rückholbar, nichts gelöscht)' : 'zurück aus dem Archiv'),
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'social_notaus', bereich: 'marketing', titel: 'Social-Kanal anhalten (Not-Aus)', liestAus: 'kanaele_stand',
    beschreibung: 'Zieht den Not-Aus eines Social-Kanals: posten=true hält das Veröffentlichen an, antworten=true die Antworten auf Kommentare/DMs (ohne Angabe beides). Hält nur an — gelöst wird mit social_notaus_loesen. Kennung sk-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      id: { typ: 'text', max: 67, beschreibung: 'Kennung des Kanals (sk-…)' },
      posten: { typ: 'bool', beschreibung: 'true: Veröffentlichen anhalten' },
      antworten: { typ: 'bool', beschreibung: 'true: Antworten anhalten' },
    },
    pflicht: ['id'],
    pruefen: f => socialId(f, 'id') ?? (f.posten === false || f.antworten === false ? 'Hier wird nur angehalten (true) — lösen mit social_notaus_loesen.' : null),
    stand: { liste: 'datei.kanaele', feld: 'stand', idFeld: 'id', abfrage: SOCIAL_SICHT },
    anfrage: (f, _k, stand) => {
      const beide = f.posten === undefined && f.antworten === undefined;
      return { ops: [{ op: 'notaus', id: f.id, ...(beide || f.posten === true ? { posten: true } : {}), ...(beide || f.antworten === true ? { antworten: true } : {}), ...(stand ? { stand } : {}) }] };
    },
    vorschau: f => `Not-Aus AN: ${f.posten === undefined && f.antworten === undefined ? 'Veröffentlichen und Antworten' : [f.posten === true && 'Veröffentlichen', f.antworten === true && 'Antworten'].filter(Boolean).join(' und ')} angehalten`,
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'social_notaus_loesen', bereich: 'marketing', titel: 'Not-Aus eines Social-Kanals lösen', liestAus: 'kanaele_stand',
    beschreibung: 'Löst den Not-Aus eines Social-Kanals wieder: posten=true gibt das Veröffentlichen frei, antworten=true die Antworten (mindestens eins nennen). Danach darf die Automatik im Rahmen der Leitplanken wieder hinaus — nur per Klick der Person. Kennung sk-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 67, beschreibung: 'Kennung des Kanals (sk-…)' },
      posten: { typ: 'bool', beschreibung: 'true: Veröffentlichen wieder zulassen' },
      antworten: { typ: 'bool', beschreibung: 'true: Antworten wieder zulassen' },
    },
    pflicht: ['id'],
    pruefen: f => socialId(f, 'id') ?? (f.posten !== true && f.antworten !== true ? 'posten=true und/oder antworten=true nennen — was wieder laufen soll.' : null),
    stand: { liste: 'datei.kanaele', feld: 'stand', idFeld: 'id', abfrage: SOCIAL_SICHT },
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'notaus', id: f.id, ...(f.posten === true ? { posten: false } : {}), ...(f.antworten === true ? { antworten: false } : {}), ...(stand ? { stand } : {}) }] }),
    vorschau: f => `Not-Aus AUS: ${[f.posten === true && 'Veröffentlichen', f.antworten === true && 'Antworten'].filter(Boolean).join(' und ')} läuft wieder (im Rahmen der Leitplanken)`,
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'social_kontostand', bereich: 'marketing', titel: 'Follower-Stand eintragen', liestAus: 'kanaele_stand',
    beschreibung: 'Trägt den Follower-Stand eines Social-Kanals auf einer Plattform für einen Tag ein (Grundlage der Kanal-Ziele) — nur eine Zahl, die die Person nennt. Kennung sk-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      kanalId: { typ: 'text', max: 67, beschreibung: 'Kennung des Kanals (sk-…)' },
      plattform: { typ: 'wahl', werte: SOCIAL_PLATTFORM_IDS, beschreibung: 'Plattform' },
      am: { typ: 'datum', beschreibung: 'Tag JJJJ-MM-TT (bis heute)' },
      follower: { typ: 'zahl', beschreibung: 'Follower an diesem Tag (ganze Zahl)' },
    },
    pflicht: ['kanalId', 'plattform', 'am', 'follower'],
    pruefen: f => socialId(f, 'kanalId') ?? (!ganz(f.follower, 0, 1e10) ? 'follower: ganze Zahl ab 0.' : null),
    anfrage: f => ({ ops: [{ op: 'kontostand', kanalId: f.kanalId, plattform: f.plattform, am: f.am, follower: f.follower }] }),
    vorschau: f => `${t(f.plattform, 12)} am ${f.am}: ${f.follower} Follower`,
    zeigen: () => WEG.marketing('social'),
  },

  // ── Social: Formate ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'social_format_anlegen', bereich: 'marketing', titel: 'Serienformat anlegen', liestAus: 'kanaele_stand',
    beschreibung: 'Legt ein Serienformat an einem Social-Kanal an (Name, Beschreibung, Art, bei Video die Länge in Sekunden). Ein neues Format ist NICHT freigegeben — die Automatik nutzt es erst nach social_format_freigeben. Kennung des Kanals sk-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      kanalId: { typ: 'text', max: 67, beschreibung: 'Kennung des Kanals (sk-…)' },
      name: { typ: 'text', max: 300, beschreibung: 'Name des Formats' },
      beschreibung: { typ: 'text', max: 2000, beschreibung: 'Worum es geht, Aufbau (optional)' },
      art: { typ: 'wahl', werte: SOCIAL_FORMAT_ARTEN, beschreibung: 'Art (Vorgabe video)' },
      laengeSek: { typ: 'zahl', beschreibung: 'Länge in Sekunden, 3 bis 3600 (nur Video, optional)' },
    },
    pflicht: ['kanalId', 'name'],
    pruefen: f => socialId(f, 'kanalId') ?? (f.laengeSek !== undefined && !ganz(f.laengeSek, 3, 3600) ? 'laengeSek: ganze Zahl von 3 bis 3600.' : null),
    anfrage: f => ({ ops: [{ op: 'format', eintrag: { kanalId: f.kanalId, name: f.name, ...mitWert({ beschreibung: f.beschreibung, art: f.art, laengeSek: f.laengeSek }) } }] }),
    vorschau: f => `Format „${t(f.name)}“${f.art ? ` · ${t(f.art, 10)}` : ''}${f.laengeSek ? ` · ${f.laengeSek} s` : ''} — noch nicht freigegeben`,
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'social_format_freigeben', bereich: 'marketing', titel: 'Serienformat freigeben', liestAus: 'kanaele_stand',
    beschreibung: 'Gibt ein Serienformat frei (freigeben=true) bzw. nimmt die Freigabe zurück (false). Mit einem freigegebenen Format darf die Automatik des Kanals im Rahmen der Leitplanken selbst veröffentlichen — nur per Klick der Person; bei einer Personenmarke nur die Person selbst. Kennung sf-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 67, beschreibung: 'Kennung des Formats (sf-…)' },
      freigeben: { typ: 'bool', beschreibung: 'true = freigeben, false = Freigabe zurücknehmen' },
    },
    pflicht: ['id', 'freigeben'],
    pruefen: f => socialId(f, 'id'),
    stand: { liste: 'datei.formate', feld: 'stand', idFeld: 'id', abfrage: SOCIAL_SICHT },
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'format-freigeben', id: f.id, freigeben: f.freigeben === true, ...(stand ? { stand } : {}) }] }),
    vorschau: f => (f.freigeben === true ? 'FREIGEGEBEN — die Automatik darf dieses Format nutzen' : 'Freigabe zurückgenommen'),
    zeigen: () => WEG.marketing('social'),
  },

  // ── Social: Folgen ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'social_folge_anlegen', bereich: 'marketing', titel: 'Folge als Entwurf anlegen', liestAus: 'kanaele_stand',
    beschreibung: 'Legt eine Folge (einen Beitrag) an einem Social-Kanal an — als Entwurf bzw. Idee, nie freigegeben: Titel, optional Format, Skript, Hook, Post-Text, erster Kommentar, Aufruf, Säule, Kampagne und ein Wunschtermin. Texte in den Worten der Person; nichts wird veröffentlicht. Die Prüfung der Folge (Stopp-Punkte) zeigt danach kanaele_stand. Kennungen sk-…/sf-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      kanalId: { typ: 'text', max: 67, beschreibung: 'Kennung des Kanals (sk-…)' },
      ...FOLGE_TEXTE,
      formatId: { typ: 'text', max: 67, beschreibung: 'Kennung des Formats (sf-…, optional)' },
      status: { typ: 'wahl', werte: ['idee', 'entwurf'], beschreibung: 'Vorgabe entwurf' },
      geplantAm: { typ: 'datum', beschreibung: 'Wunschtag JJJJ-MM-TT (optional — veröffentlicht wird erst nach der Freigabe)' },
      geplantUm: { typ: 'text', max: 5, beschreibung: 'Uhrzeit HH:MM (optional, nur mit geplantAm)' },
    },
    pflicht: ['kanalId', 'titel'],
    pruefen: f => socialId(f, 'kanalId', 'formatId') ?? planPruefen(f),
    anfrage: f => ({ ops: [{ op: 'folge', eintrag: { kanalId: f.kanalId, status: f.status ?? 'entwurf', ...folgeInhalt(f), ...mitWert({ formatId: f.formatId, geplantAm: f.geplantAm, geplantUm: f.geplantUm }) } }] }),
    vorschau: f => `Folge „${t(f.titel)}“ als ${t(f.status ?? 'entwurf', 8)}${f.geplantAm ? ` · Wunschtermin ${f.geplantAm}${f.geplantUm ? ` ${f.geplantUm}` : ''}` : ''} — nicht freigegeben`,
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'social_folge_aendern', bereich: 'marketing', titel: 'Folge ändern', liestAus: 'kanaele_stand',
    beschreibung: 'Ändert den Inhalt einer Folge — nur die genannten Felder (Titel, Skript, Hook, Post-Text, erster Kommentar, Aufruf, Säule, Kampagne) — oder setzt ihren Zustand auf idee, entwurf oder verworfen. Jede Inhaltsänderung nimmt eine bestehende Freigabe zurück (der Server setzt die Folge wieder auf Entwurf). Freigeben und Umplanen sind eigene Aktionen. Kennung sv-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      id: { typ: 'text', max: 67, beschreibung: 'Kennung der Folge (sv-…)' },
      ...FOLGE_TEXTE,
      titel: { typ: 'text', max: 300, beschreibung: 'Neuer Titel (optional)' },
      status: { typ: 'wahl', werte: FOLGE_STATUS_INTERN, beschreibung: 'Zustand (optional)' },
    },
    pflicht: ['id'],
    pruefen: f => socialId(f, 'id') ?? (Object.keys(f).length < 2 ? 'Nichts zu ändern: mindestens ein Feld nennen.' : null),
    stand: { liste: 'datei.folgen', feld: 'stand', idFeld: 'id', abfrage: SOCIAL_SICHT },
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'folge', eintrag: { id: f.id, ...folgeInhalt(f), ...mitWert({ status: f.status }) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `${Object.keys(f).filter(k => k !== 'id' && k !== 'status').join(', ') || 'Zustand'} geändert${f.status ? ` · Zustand ${t(f.status, 10)}` : ''}${f.beschriftung ? ` · Post-Text „${t(f.beschriftung, 160)}“` : ''}`,
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'social_folge_freigeben', bereich: 'marketing', titel: 'Folge freigeben', liestAus: 'kanaele_stand',
    beschreibung: 'Gibt eine Folge frei — die Person bestätigt damit GENAU diesen Inhalt; optional mit Termin (Tag und Uhrzeit). Ist der Kanal mit einer Plattform verbunden und lassen die Leitplanken es zu, veröffentlicht die Automatik sie zum Termin. Nur per Klick der Person; zeig ihr vorher den Inhalt (ansicht_zeigen) und die Prüfung (kanaele_stand). Kennung sv-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 67, beschreibung: 'Kennung der Folge (sv-…)' },
      geplantAm: { typ: 'datum', beschreibung: 'Tag der Veröffentlichung JJJJ-MM-TT (optional)' },
      geplantUm: { typ: 'text', max: 5, beschreibung: 'Uhrzeit HH:MM (optional, nur mit geplantAm)' },
    },
    pflicht: ['id'],
    pruefen: f => socialId(f, 'id') ?? planPruefen(f),
    stand: { liste: 'datei.folgen', feld: 'stand', idFeld: 'id', abfrage: SOCIAL_SICHT },
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'folge', eintrag: { id: f.id, status: 'freigegeben', ...mitWert({ geplantAm: f.geplantAm, geplantUm: f.geplantUm }) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `FREIGEGEBEN${f.geplantAm ? ` für ${f.geplantAm}${f.geplantUm ? ` ${f.geplantUm}` : ''}` : ''} — die Automatik darf sie im Rahmen der Leitplanken veröffentlichen`,
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'social_folge_umplanen', bereich: 'marketing', titel: 'Folge umplanen', liestAus: 'kanaele_stand',
    beschreibung: 'Setzt Tag und Uhrzeit einer Folge neu (der Inhalt und eine bestehende Freigabe bleiben). Bei einer freigegebenen Folge verschiebt das die Veröffentlichung — nur per Klick der Person. Kennung sv-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 67, beschreibung: 'Kennung der Folge (sv-…)' },
      geplantAm: { typ: 'datum', beschreibung: 'Neuer Tag JJJJ-MM-TT' },
      geplantUm: { typ: 'text', max: 5, beschreibung: 'Neue Uhrzeit HH:MM (optional)' },
    },
    pflicht: ['id', 'geplantAm'],
    pruefen: f => socialId(f, 'id') ?? planPruefen(f),
    stand: { liste: 'datei.folgen', feld: 'stand', idFeld: 'id', abfrage: SOCIAL_SICHT },
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'folge', eintrag: { id: f.id, geplantAm: f.geplantAm, ...mitWert({ geplantUm: f.geplantUm }) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `neuer Termin ${f.geplantAm}${f.geplantUm ? ` ${f.geplantUm}` : ''}`,
    zeigen: () => WEG.marketing('social'),
  },
  {
    id: 'social_veroeffentlicht', bereich: 'marketing', titel: 'Veröffentlichung von Hand vermerken', liestAus: 'kanaele_stand',
    beschreibung: 'Vermerkt, dass die Person eine Folge SELBST auf einer Plattform veröffentlicht hat (Tag, optional der https-Link) — nur der Vermerk, es geht nichts hinaus. Die Folge gilt danach als veröffentlicht. Kennung sv-… aus kanaele_stand mit nur=social.',
    route: SOCIAL, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      folgeId: { typ: 'text', max: 67, beschreibung: 'Kennung der Folge (sv-…)' },
      plattform: { typ: 'wahl', werte: SOCIAL_PLATTFORM_IDS, beschreibung: 'Plattform' },
      am: { typ: 'datum', beschreibung: 'Tag der Veröffentlichung JJJJ-MM-TT' },
      link: { typ: 'text', max: 500, beschreibung: 'Link zum Beitrag, nur https (optional)' },
    },
    pflicht: ['folgeId', 'plattform', 'am'],
    pruefen: f => socialId(f, 'folgeId') ?? (f.link !== undefined && !/^https:\/\/[^\s]+$/.test(String(f.link)) ? 'link: nur eine https-Adresse.' : null),
    anfrage: f => ({ ops: [{ op: 'veroeffentlicht', folgeId: f.folgeId, plattform: f.plattform, am: f.am, ...mitWert({ link: f.link }) }] }),
    vorschau: f => `Vermerk: am ${f.am} auf ${t(f.plattform, 12)} veröffentlicht (von Hand)`,
    zeigen: () => WEG.marketing('social'),
  },

  // ── Brevo: Rückmeldungen ohne Kontakt ─────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'rueckmeldung_zuordnen', bereich: 'marketing', titel: 'Rückmeldung einem Kontakt zuordnen', liestAus: 'kanaele_stand',
    beschreibung: 'Hängt die Adresse einer Rückmeldung aus Brevo, zu der es keinen Kontakt gibt, als weitere Adresse an einen vorhandenen Kontakt der Kartei (eingeschränkte Personen lehnt der Server ab). Eintrag (h) aus kanaele_stand mit nur=brevo, Kontakt als Kennung aus crm_suche — nie eine Adresse.',
    route: '/api/brevo/unzugeordnet', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      h: { typ: 'text', max: 32, beschreibung: 'Kennung des Eintrags (32 Zeichen, aus kanaele_stand)' },
      kontaktId: { typ: 'text', max: 64, beschreibung: 'Kennung des Kontakts (c-…)' },
    },
    pflicht: ['h', 'kontaktId'],
    pruefen: f => (!RUECKMELDUNG.test(String(f.h)) ? 'h: keine gültige Kennung eines Eintrags.' : !istKontaktKennung(String(f.kontaktId)) ? 'kontaktId: die Kennung eines Kontakts (c-…), nie eine Adresse.' : null),
    anfrage: f => ({ aktion: 'zuordnen', h: f.h, kontaktId: f.kontaktId }),
    vorschau: f => `Adresse der Rückmeldung → weitere Adresse am Kontakt ${t(f.kontaktId, 64)}`,
    zeigen: f => WEG.kontakt(String(f.kontaktId)),
  },
  {
    id: 'rueckmeldung_anlegen', bereich: 'marketing', titel: 'Kontakt aus einer Rückmeldung anlegen', liestAus: 'kanaele_stand',
    beschreibung: 'Legt aus der Adresse einer Rückmeldung ohne Kontakt einen NEUEN Kontakt an (über den einen Anlege-Weg der Kartei: Dubletten, Art. 18 und Sperrliste prüft der Server; keine Einwilligung wird gesetzt). Name und Firma nur, wenn die Person sie nennt. Eintrag (h) aus kanaele_stand mit nur=brevo.',
    route: '/api/brevo/unzugeordnet', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      h: { typ: 'text', max: 32, beschreibung: 'Kennung des Eintrags (32 Zeichen, aus kanaele_stand)' },
      vorname: { typ: 'text', max: 80, beschreibung: 'Vorname (optional)' },
      nachname: { typ: 'text', max: 80, beschreibung: 'Nachname (optional)' },
      firma: { typ: 'text', max: 80, beschreibung: 'Firma (optional)' },
    },
    pflicht: ['h'],
    pruefen: f => (!RUECKMELDUNG.test(String(f.h)) ? 'h: keine gültige Kennung eines Eintrags.' : null),
    anfrage: f => ({ aktion: 'anlegen', h: f.h, ...mitWert({ vorname: f.vorname, nachname: f.nachname, firma: f.firma }) }),
    vorschau: f => `neuer Kontakt aus der Adresse der Rückmeldung${f.vorname || f.nachname ? `: ${t(`${f.vorname ?? ''} ${f.nachname ?? ''}`.trim())}` : ''}${f.firma ? ` · ${t(f.firma)}` : ''}`,
    zeigen: () => WEG.kontakt(),
  },
  {
    id: 'rueckmeldung_ignorieren', bereich: 'marketing', titel: 'Rückmeldung ohne Kontakt ausblenden', liestAus: 'kanaele_stand',
    beschreibung: 'Blendet eine Rückmeldung aus Brevo ohne Kontakt aus (sie bleibt bis zur Löschfrist liegen und taucht nicht wieder auf). Eintrag (h) aus kanaele_stand mit nur=brevo.',
    route: '/api/brevo/unzugeordnet', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung',
    felder: { h: { typ: 'text', max: 32, beschreibung: 'Kennung des Eintrags (32 Zeichen, aus kanaele_stand)' } },
    pflicht: ['h'],
    pruefen: f => (!RUECKMELDUNG.test(String(f.h)) ? 'h: keine gültige Kennung eines Eintrags.' : null),
    anfrage: f => ({ aktion: 'ignorieren', h: f.h }),
    vorschau: () => '1 Rückmeldung ohne Kontakt wird ausgeblendet',
    zeigen: () => WEG.marketing('anfragen'),
  },

  // ── Anwalts-Mappe (Head of Recht) ─────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'anwalts_mappe', bereich: 'unternehmen', titel: 'Anwalts-Mappe erstellen', liestAus: 'unternehmen_akte',
    beschreibung: `Stellt die Anwalts-Mappe zu einer Business-Gesellschaft, einem Vertrag oder einem Risiko als PDF zusammen und legt sie in die Unterlagen der Gesellschaft — verschickt wird NICHTS (weitergeben kann sie nur die Person selbst). Optional offene Fragen an die Kanzlei, eine je Zeile, in den Worten der Person. Kennungen aus unternehmen_akte. ${RECHT_HINWEIS}`,
    route: '/api/gesellschaften/recht', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      art: { typ: 'wahl', werte: MAPPE_ARTEN, beschreibung: 'Worum es geht' },
      gesellschaft: { typ: 'text', max: 80, beschreibung: 'Kennung der Gesellschaft' },
      vertrag: { typ: 'text', max: 65, beschreibung: 'Kennung des Vertrags (vt-…, bei art=vertrag)' },
      risiko: { typ: 'text', max: 65, beschreibung: 'Kennung des Risikos (rk-…, bei art=risiko)' },
      fragen: { typ: 'text', max: 4000, beschreibung: 'Offene Fragen, eine je Zeile (optional, höchstens 20, je höchstens 500 Zeichen)' },
    },
    pflicht: ['art', 'gesellschaft'],
    pruefen: f => {
      if (!GESELLSCHAFT.test(String(f.gesellschaft))) return 'gesellschaft: keine gültige Kennung einer Gesellschaft.';
      if (f.art === 'vertrag' && !/^vt-[a-z0-9-]{4,62}$/.test(String(f.vertrag ?? ''))) return 'vertrag: Kennung des Vertrags (vt-…) fehlt.';
      if (f.art === 'risiko' && !/^rk-[a-z0-9-]{4,62}$/.test(String(f.risiko ?? ''))) return 'risiko: Kennung des Risikos (rk-…) fehlt.';
      const fr = mappeFragen(f.fragen);
      if (fr.length > 20) return 'fragen: höchstens 20 offene Fragen.';
      return fr.some(x => x.length > 500) ? 'fragen: eine Frage ist länger als 500 Zeichen.' : null;
    },
    anfrage: f => ({
      aktion: 'mappe',
      thema: { art: f.art, gesellschaftId: f.gesellschaft, ...(f.art === 'vertrag' ? { vertragId: f.vertrag } : {}), ...(f.art === 'risiko' ? { risikoId: f.risiko } : {}) },
      ...(mappeFragen(f.fragen).length ? { fragen: mappeFragen(f.fragen) } : {}),
    }),
    vorschau: f => `Mappe (${t(f.art, 12)}) als PDF in die Unterlagen der Gesellschaft ${t(f.gesellschaft, 40)}${mappeFragen(f.fragen).length ? ` · ${mappeFragen(f.fragen).length} offene Fragen` : ''} — nichts wird verschickt · ${RECHT_HINWEIS}`,
    zeigen: f => WEG.unterlagen(String(f.gesellschaft)),
  },
];
