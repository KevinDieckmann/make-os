// ─── Aktions-Katalog · Unternehmen (19.12.) ─────────────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). Gleiche Regeln: Route der Oberfläche, Felder, Wirkung, Vorschau — rein, client-sicher,
// keine Namen/Beträge. Hilfen (`t`, `mitWert`) bei Bedarf hier lokal definieren, nicht aus aktionen.ts importieren (Kreis).
//
// Paket P5 (MANNI_ABDECKUNG.md): Manni bedient Unternehmen › Schild, Register und Beschluss-Buch — jede Wirkung als KARTE, ausgeführt über
// DIESELBE Route wie der Klick in der Oberfläche:
//   · Schild     PATCH /api/gesellschaften/schild  (Risiko anlegen/ändern/bewerten, Dokument-Vermerk, Marke, Domain, Versicherung, Ereignis, Pflicht-Vermerk)
//   · Register   PATCH /api/gesellschaften         (Steckbrief, Gesellschafter, Organ, Vertrag; Beschluss abstimmen/fassen)
//   · Beschluss  POST  /api/gesellschaften/beschluesse (Folgen vorschlagen — legt nur Vorschläge in den Stapel)
// Fest verdrahtet: der Stand der Gesellschaft wird beim Vorbereiten festgehalten (geändert bis zum Ja → 409); die Nummer eines Beschlusses vergibt
// NUR der Server (kein Feld dafür); Fassungen werden hier NIE geschrieben (keine Aktion auf die Liste `fassungen`); nur Business-Gesellschaften
// (`pruefen` lehnt eine Privat-Einheit ab, das Schild antwortet ohnehin 400); nur volle Mitglieder (die Routen: 403 für „nur Business“, Team-Konto,
// fremden Haushalt — dazu das Tor in lib/manni/aktion-werkzeug.ts). Register und Beschluss-Buch laufen nur mit einem Ja aus der eigenen Sitzung
// (kein Eintrag in lib/manni/innen.ts). Manni bewertet NICHTS rechtlich — jede Karte trägt „keine Rechtsberatung“.
// Kennungen der Einträge (rk-…, dok-…, gs-…, og-…, vt-…, bs-…) liest Manni mit `unternehmen_akte` (lib/manni/unternehmen-werkzeuge.ts).
import type { AktionDef, AktionFeld } from './typen';
import { WEG } from '@/lib/wege';
import { bereichVonGesellschaft, istGesellschaftId } from '@/lib/einheiten';
import { RECHT_HINWEIS } from '@/lib/recht/typen';
import { RISIKO_KATEGORIEN, BEHANDLUNGEN, RISIKO_STATUS, ROLLEN, DOK_STATUS, DOK_QUELLEN, MARKEN_AEMTER, MARKEN_FORMEN, VERSICHERUNG_ARTEN } from '@/lib/gesellschaften/schild/typen';

const t = (v: unknown, n = 80) => String(v ?? '').slice(0, n);
const mitWert = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
const ids = <T extends string>(l: readonly { id: T }[]): readonly T[] => l.map(x => x.id);

/** Antwort, wenn eine Aktion des Bereichs Unternehmen auf eine Privat-Einheit zielt (das Schild und das Beschluss-Buch im Gespräch gibt es nur für Business-Gesellschaften). */
export const UNTERNEHMEN_NUR_BUSINESS_GESELLSCHAFT = 'Das bereite ich nur für Business-Gesellschaften vor — diese Kennung gehört zu einer Privat-Einheit.';

// Dieselben Kennungen wie die Kataloge des Schilds und des Registers — hier als Daten wiederholt, damit der Katalog client-sicher und leicht bleibt
// (lib/gesellschaften/schild/{dokumente,pflichten}.ts und modell.ts ziehen Rechenregeln nach). Der Wächter prüft den Gleichlauf
// (tests/manni-abdeckung-unternehmen.test.ts › „Gleichlauf“).
export const DOK_ARTEN_IDS = [
  'gesellschafterliste', 'satzung', 'hr-auszug', 'transparenzregister', 'gf-bestellung', 'befreiung-181', 'beschluesse', 'gewerbeanmeldung', 'steuer-stammdaten', 'elster-zertifikat',
  'jahresabschluss', 'euer', 'steuerbescheide', 'verfahrensdoku', 'krisenfrueherkennung', 'gf-vertrag', 'statusfeststellung', 'arbeitsvertraege', 'zeiterfassung', 'gefaehrdungsbeurteilung',
  'bg', 'ksk', 'vvt', 'tom', 'avv', 'dsb', 'datenschutzhinweise', 'impressum', 'ki-inventar', 'notfallhandbuch-it', 'agb', 'rechtekette', 'gesellschaftervereinbarung',
  'gesellschafterdarlehen', 'beteiligungsquoten', 'entscheidungsprotokolle', 'vollmachten', 'notfallplan', 'ihk', 'vertrag', 'sonstiges',
] as const;
export const EREIGNIS_ARTEN_IDS = [
  'anteilsuebertragung', 'kapitalmassnahme', 'gf-wechsel', 'satzungsaenderung', 'sitz-anschrift', 'prokura', 'gewerbe-aenderung', 'betriebseroeffnung', 'erste-beschaeftigung',
  'neuer-vertrag', 'verlust-haelfte', 'ug-drohende-zu', 'zahlungsunfaehigkeit', 'ueberschuldung', 'beteiligung-erwerb', 'gruendung', 'aufloesung',
] as const;
export const RECHTSFORM_IDS = ['gmbh', 'ug', 'ag', 'gmbh-co-kg', 'kg', 'ohg', 'gbr', 'einzel', 'sonstige'] as const;
/** Ohne „ruhend“/„aufgelöst“: das ist das Archiv der Gesellschaft (eigene Handlung in der Oberfläche), kein Steckbrief-Feld für Manni. */
export const GES_STATUS_IDS = ['geplant', 'gruendung', 'eingetragen'] as const;
export const BEZUG_ARTEN_IDS = ['person', 'gesellschaft', 'kontakt', 'firma'] as const;
export const EINLAGE_IDS = ['ja', 'teil', 'nein'] as const;
export const ORGAN_FUNKTION_IDS = ['geschaeftsfuehrung', 'prokura', 'beirat', 'aufsichtsrat', 'sonstiges'] as const;
export const VERTRAG_ART_IDS = ['gesellschaftsvertrag', 'gesellschaftervereinbarung', 'gf-vertrag', 'darlehen', 'beteiligung', 'kooperation', 'sonstiges'] as const;
/** Ohne „beendet“: das ist das Archiv des Vertrags (eigene Handlung in der Oberfläche). */
export const VERTRAG_STATUS_IDS = ['entwurf', 'verhandlung', 'unterschrieben', 'beurkundet'] as const;
/** Ohne „entwurf“ (dafür beschluss_entwurf) und ohne „aufgehoben“ (Archiv des Beschlusses, eigene Handlung in der Oberfläche). */
export const BESCHLUSS_FASSEN_STATUS = ['gefasst', 'angemeldet', 'eingetragen'] as const;
export const STIMME_IDS = ['ja', 'nein', 'enthaltung'] as const;

// ── Prüf-Hilfen (rein) ───────────────────────────────────────────────────────────────────────────────────────────────

type F = Readonly<Record<string, unknown>>;
const kennung = (p: string) => new RegExp(`^${p}-[a-z0-9][a-z0-9-]{3,62}$`);
const KENNUNG = { rk: kennung('rk'), dok: kennung('dok'), mk: kennung('mk'), dm: kennung('dm'), vs: kennung('vs'), gs: kennung('gs'), og: kennung('og'), vt: kennung('vt'), bs: kennung('bs') } as const;
/** Ein Betrag in Euro, wie die Formulare ihn nehmen („25.000“, „12.500,50“, „450“) — als TEXT weitergereicht (eine Zahl läse der Server als Cent). */
const EURO = /^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/;
const PERSON = /^[a-z0-9-]{1,40}$/;
const CRM_KENNUNG = /^[a-z0-9][a-z0-9_-]{1,79}$/i;

const nurBusiness = (f: F): string | null => (bereichVonGesellschaft(String(f.gesellschaft)) === 'privat' ? UNTERNEHMEN_NUR_BUSINESS_GESELLSCHAFT : null);
const kennungPruefen = (f: F, feld: string, muster: RegExp, was: string): string | null => (f[feld] !== undefined && !muster.test(String(f[feld])) ? `${feld}: Kennung ${was} erwartet (aus unternehmen_akte).` : null);
const euroPruefen = (f: F, ...felder: string[]): string | null => {
  for (const n of felder) if (f[n] !== undefined && !EURO.test(String(f[n]).replace(/\s|€/g, ''))) return `${n}: Betrag in Euro erwartet, z. B. 25.000 oder 12.500,50.`;
  return null;
};
const ganzPruefen = (f: F, feld: string, min: number, max: number): string | null => (f[feld] !== undefined && !(Number.isInteger(f[feld]) && (f[feld] as number) >= min && (f[feld] as number) <= max) ? `${feld}: ganze Zahl von ${min} bis ${max}.` : null);
/** Neu anlegen (ohne `eintrag`) braucht diese Felder; ändern (mit `eintrag`) mindestens eines der übrigen. */
const neuOderAendern = (f: F, pflichtNeu: readonly string[], inhalt: readonly string[]): string | null => {
  if (f.eintrag === undefined) { const fehlt = pflichtNeu.filter(n => f[n] === undefined); return fehlt.length ? `Es fehlt: ${fehlt.join(', ')}.` : null; }
  return inhalt.some(n => f[n] !== undefined) ? null : 'Was soll sich ändern? Mindestens ein Feld angeben.';
};
const erste = (...p: (string | null)[]): string | null => p.find((x): x is string => !!x) ?? null;
const euro = (v: unknown): string | undefined => (v === undefined ? undefined : String(v).replace(/\s|€/g, ''));

/** „gs-…=ja, og-…=nein“ → Stimmen. Rein; ein Fehlersatz, wenn eine Angabe nicht lesbar ist oder jemand doppelt abstimmt. */
export function stimmenAus(v: unknown): { ok: true; stimmen: { id: string; stimme: string }[] } | { ok: false; fehler: string } {
  const teile = String(v ?? '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
  if (!teile.length) return { ok: false, fehler: 'stimmen: mindestens eine Stimme, z. B. „gs-…=ja, gs-…=nein“.' };
  const stimmen: { id: string; stimme: string }[] = [];
  for (const x of teile) {
    const m = /^((?:gs|og)-[a-z0-9][a-z0-9-]{3,62})\s*[=:]\s*(ja|nein|enthaltung)$/i.exec(x);
    if (!m) return { ok: false, fehler: `stimmen: „${x.slice(0, 60)}“ ist nicht lesbar — je Stimme <Kennung gs-… oder og-…>=ja|nein|enthaltung.` };
    if (stimmen.some(s => s.id === m[1])) return { ok: false, fehler: 'stimmen: jeder Beteiligte stimmt nur einmal ab.' };
    stimmen.push({ id: m[1], stimme: m[2].toLowerCase() });
  }
  return { ok: true, stimmen };
}
const stimmenPruefen = (f: F): string | null => { if (f.stimmen === undefined) return null; const s = stimmenAus(f.stimmen); return s.ok ? null : s.fehler; };
const stimmenListe = (f: F) => { const s = stimmenAus(f.stimmen); return s.ok ? s.stimmen : []; };

/** „kontakt:c-…, firma:f-…“ → Parteien eines Vertrags (nur Art + Kennung, nie Namen). */
export function parteienAus(v: unknown): { ok: true; parteien: { art: string; id: string }[] } | { ok: false; fehler: string } {
  const teile = String(v ?? '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
  const parteien: { art: string; id: string }[] = [];
  for (const x of teile) {
    const m = /^(person|gesellschaft|kontakt|firma)\s*:\s*(\S{1,80})$/.exec(x);
    if (!m || !bezugOk(m[1], m[2])) return { ok: false, fehler: `parteien: „${x.slice(0, 60)}“ ist nicht lesbar — je Partei <person|gesellschaft|kontakt|firma>:<Kennung>.` };
    if (!parteien.some(p => p.art === m[1] && p.id === m[2])) parteien.push({ art: m[1], id: m[2] });
  }
  if (parteien.length > 12) return { ok: false, fehler: 'parteien: höchstens 12 Parteien.' };
  return { ok: true, parteien };
}
function bezugOk(art: unknown, id: unknown): boolean {
  const k = String(id ?? '');
  if (art === 'person') return PERSON.test(k);
  if (art === 'gesellschaft') return istGesellschaftId(k);
  return (art === 'kontakt' || art === 'firma') && CRM_KENNUNG.test(k);
}
/** `werArt` + `werId` gehören zusammen und müssen eine lesbare Kennung sein. */
const werPruefen = (f: F, arten: readonly string[]): string | null => {
  if (f.werArt === undefined && f.werId === undefined) return null;
  if (f.werArt === undefined || f.werId === undefined) return 'werArt und werId gehören zusammen.';
  if (!arten.includes(String(f.werArt))) return `werArt: eins von ${arten.join(', ')}.`;
  return bezugOk(f.werArt, f.werId) ? null : 'werId: Kennung nicht lesbar (Person des Haushalts, Gesellschaft, Kontakt c-… bzw. Firma aus dem CRM).';
};
const wer = (f: F) => (f.werArt !== undefined && f.werId !== undefined ? { art: f.werArt, id: f.werId } : undefined);

// ── Bausteine der Definitionen ───────────────────────────────────────────────────────────────────────────────────────

const GESELLSCHAFT: AktionFeld = { typ: 'text', max: 80, beschreibung: 'Kennung der Business-Gesellschaft (aus unternehmen_lage)' };
const eintragFeld = (was: string): AktionFeld => ({ typ: 'text', max: 80, beschreibung: `Nur zum ÄNDERN: Kennung ${was} (aus unternehmen_akte) — ohne Angabe wird neu angelegt` });
const SCHILD = '/api/gesellschaften/schild';
const REGISTER = '/api/gesellschaften';
const SCHILD_STAND = { liste: 'eintraege', feld: 'stand', idFeld: 'gesellschaft' } as const;
const REGISTER_STAND = { liste: 'gesellschaften', feld: 'stand', idFeld: 'gesellschaft' } as const;
const kopf = (f: F, stand?: string) => ({ id: f.gesellschaft, ...(stand ? { stand } : {}) });
const listenAnfrage = (liste: string, f: F, stand: string | undefined, eintrag: Record<string, unknown>) => ({ ...kopf(f, stand), liste, eintrag, ...(f.eintrag !== undefined ? { eintragId: f.eintrag } : {}) });
const neuAlt = (f: F, neu: string, alt: string) => (f.eintrag === undefined ? neu : `${alt} ${t(f.eintrag, 40)}`);
const HINWEIS = RECHT_HINWEIS;

export const AKTIONEN_UNTERNEHMEN: readonly AktionDef[] = [
  // ── Schild ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'schild_risiko', bereich: 'unternehmen', titel: 'Risiko anlegen oder ändern',
    beschreibung: 'Legt im Risiko-Register einer Business-Gesellschaft ein Risiko an (titel + kategorie) oder ändert eines (eintrag = rk-…: Status, Behandlung, Texte). Nur die Worte der Person; die Bewertung (Eintritt × Wirkung) ist eine eigene Aktion (schild_risiko_bewerten). Du stufst nichts rechtlich ein — keine Rechtsberatung.',
    route: SCHILD, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      gesellschaft: GESELLSCHAFT, eintrag: eintragFeld('des Risikos (rk-…)'),
      titel: { typ: 'text', max: 160, beschreibung: 'Kurzer Titel des Risikos' },
      kategorie: { typ: 'wahl', werte: ids(RISIKO_KATEGORIEN), beschreibung: 'Kategorie' },
      ursache: { typ: 'text', max: 500, beschreibung: 'Ursache (optional)' },
      ereignis: { typ: 'text', max: 500, beschreibung: 'Was passieren kann (optional)' },
      wirkungText: { typ: 'text', max: 500, beschreibung: 'Wirkung in Worten (optional)' },
      indikator: { typ: 'text', max: 500, beschreibung: 'Frühwarn-Indikator als Satz (optional)' },
      behandlung: { typ: 'wahl', werte: ids(BEHANDLUNGEN), beschreibung: 'Behandlung (optional)' },
      rolle: { typ: 'wahl', werte: ids(ROLLEN), beschreibung: 'Verantwortliche Rolle (optional)' },
      status: { typ: 'wahl', werte: ids(RISIKO_STATUS), beschreibung: 'Status (ohne Angabe: offen)' },
    },
    pflicht: ['gesellschaft'],
    stand: SCHILD_STAND,
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'eintrag', KENNUNG.rk, 'rk-…'), neuOderAendern(f, ['titel', 'kategorie'], ['titel', 'kategorie', 'ursache', 'ereignis', 'wirkungText', 'indikator', 'behandlung', 'rolle', 'status'])),
    anfrage: (f, _k, stand) => listenAnfrage('risiken', f, stand, mitWert({ titel: f.titel, kategorie: f.kategorie, ursache: f.ursache, ereignis: f.ereignis, wirkungText: f.wirkungText, indikator: f.indikator, behandlung: f.behandlung, rolle: f.rolle, status: f.status })),
    vorschau: f => `${neuAlt(f, 'Neues Risiko', 'Risiko')}${f.titel ? ` „${t(f.titel, 100)}“` : ''}${f.kategorie ? ` (${t(f.kategorie, 30)})` : ''}${f.status ? ` · Status ${t(f.status, 20)}` : ''}${f.behandlung ? ` · ${t(f.behandlung, 20)}` : ''} · ${HINWEIS}`,
    zeigen: f => WEG.schild('risiken', String(f.gesellschaft)),
  },
  {
    id: 'schild_risiko_bewerten', bereich: 'unternehmen', titel: 'Risiko bewerten',
    beschreibung: 'Hängt an ein Risiko (rk-… aus unternehmen_akte) eine NEUE Bewertung an: Eintritt und Wirkung je 1–5, brutto (vor Maßnahmen) oder netto (nach Maßnahmen, Vorgabe). Der Verlauf bleibt, nichts wird überschrieben. Die Stufen nennt die Person — du schätzt sie nicht selbst.',
    route: SCHILD, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      gesellschaft: GESELLSCHAFT,
      risiko: { typ: 'text', max: 80, beschreibung: 'Kennung des Risikos (rk-…)' },
      eintritt: { typ: 'wahl', werte: ['1', '2', '3', '4', '5'], beschreibung: 'Eintritt 1 (selten) bis 5 (sehr wahrscheinlich)' },
      wirkung: { typ: 'wahl', werte: ['1', '2', '3', '4', '5'], beschreibung: 'Wirkung 1 (gering) bis 5 (bestandsgefährdend)' },
      art: { typ: 'wahl', werte: ['brutto', 'netto'], beschreibung: 'brutto = vor Maßnahmen, netto = nach Maßnahmen (Vorgabe)' },
      wirkungEuro: { typ: 'text', max: 20, beschreibung: 'Wirkung in Euro, z. B. 25.000 (optional)' },
      grund: { typ: 'text', max: 500, beschreibung: 'Begründung in den Worten der Person (optional)' },
    },
    pflicht: ['gesellschaft', 'risiko', 'eintritt', 'wirkung'],
    stand: SCHILD_STAND,
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'risiko', KENNUNG.rk, 'rk-…'), euroPruefen(f, 'wirkungEuro')),
    anfrage: (f, _k, stand) => ({ ...kopf(f, stand), bewertung: { risikoId: f.risiko, eintritt: Number(f.eintritt), wirkung: Number(f.wirkung), art: f.art === 'brutto' ? 'brutto' : 'netto', ...mitWert({ wirkungCent: euro(f.wirkungEuro), grund: f.grund }) } }),
    vorschau: f => `Risiko ${t(f.risiko, 40)}: Eintritt ${t(f.eintritt, 1)} × Wirkung ${t(f.wirkung, 1)} (${f.art === 'brutto' ? 'brutto' : 'netto'})${f.wirkungEuro ? ` · ${t(f.wirkungEuro, 20)} €` : ''} — wird an den Verlauf angehängt · ${HINWEIS}`,
    zeigen: f => WEG.schild('risiken', String(f.gesellschaft)),
  },
  {
    id: 'schild_dokument', bereich: 'unternehmen', titel: 'Pflichtdokument vermerken',
    beschreibung: 'Vermerkt zu einem Pflichtdokument einer Business-Gesellschaft den Stand: vorhanden · entwurf · nicht-noetig (braucht grund), mit „Fassung vom“ bzw. „gültig bis“ — oder ändert einen Vermerk (eintrag = dok-…). Die Datei selbst lädt die Person in der Oberfläche hoch. Ob ein Dokument rechtlich genügt, beurteilst du nicht.',
    route: SCHILD, methode: 'PATCH', wirkung: 'intern',
    felder: {
      gesellschaft: GESELLSCHAFT, eintrag: eintragFeld('des Dokument-Vermerks (dok-…)'),
      art: { typ: 'wahl', werte: DOK_ARTEN_IDS, beschreibung: 'Art aus dem Dokument-Katalog' },
      status: { typ: 'wahl', werte: ids(DOK_STATUS), beschreibung: 'Stand des Dokuments' },
      fassungVom: { typ: 'datum', beschreibung: 'Fassung vom JJJJ-MM-TT (nicht in der Zukunft; optional)' },
      gueltigBis: { typ: 'datum', beschreibung: 'Gültig bis JJJJ-MM-TT (Zertifikat, Bescheinigung; optional)' },
      geschaeftsjahr: { typ: 'zahl', beschreibung: 'Geschäftsjahr (Jahr des Stichtags) bei Dokumenten je Jahr (optional)' },
      quelle: { typ: 'wahl', werte: ids(DOK_QUELLEN), beschreibung: 'Woher es stammt (optional)' },
      titel: { typ: 'text', max: 160, beschreibung: 'Eigener Titel (optional)' },
      grund: { typ: 'text', max: 300, beschreibung: 'Bei „nicht-noetig“: warum (Pflicht)' },
      notiz: { typ: 'text', max: 2000, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['gesellschaft'],
    stand: SCHILD_STAND,
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'eintrag', KENNUNG.dok, 'dok-…'), neuOderAendern(f, ['art', 'status'], ['art', 'status', 'fassungVom', 'gueltigBis', 'geschaeftsjahr', 'quelle', 'titel', 'grund', 'notiz']),
      f.status === 'nicht-noetig' && f.grund === undefined ? '„nicht-noetig“ braucht einen Grund (grund).' : null, ganzPruefen(f, 'geschaeftsjahr', 1990, 2100)),
    anfrage: (f, _k, stand) => listenAnfrage('dokumente', f, stand, mitWert({ art: f.art, status: f.status, fassungVom: f.fassungVom, gueltigBis: f.gueltigBis, geschaeftsjahr: f.geschaeftsjahr, quelle: f.quelle, titel: f.titel, grund: f.grund, notiz: f.notiz })),
    vorschau: f => `${neuAlt(f, 'Dokument-Vermerk', 'Dokument-Vermerk')}${f.art ? ` „${t(f.art, 40)}“` : ''}${f.status ? ` → ${t(f.status, 20)}` : ''}${f.fassungVom ? ` · Fassung vom ${t(f.fassungVom, 10)}` : ''}${f.gueltigBis ? ` · gültig bis ${t(f.gueltigBis, 10)}` : ''}${f.geschaeftsjahr ? ` · Geschäftsjahr ${t(f.geschaeftsjahr, 4)}` : ''}${f.grund ? ` · Grund: ${t(f.grund, 80)}` : ''} · ${HINWEIS}`,
    zeigen: f => WEG.schild('dokumente', String(f.gesellschaft)),
  },
  {
    id: 'schild_marke', bereich: 'unternehmen', titel: 'Marke eintragen oder ändern',
    beschreibung: 'Trägt eine Marke einer Business-Gesellschaft in den Schutz ein (bezeichnung Pflicht; Amt, Form, Registernummer, Anmelde-/Eintragungstag, Schutz bis, Nizza-Klassen) oder ändert sie (eintrag = mk-…). Nur ein Vermerk im Register der Gesellschaft — angemeldet wird damit nichts.',
    route: SCHILD, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      gesellschaft: GESELLSCHAFT, eintrag: eintragFeld('der Marke (mk-…)'),
      bezeichnung: { typ: 'text', max: 160, beschreibung: 'Wie die Marke heißt' },
      form: { typ: 'wahl', werte: ids(MARKEN_FORMEN), beschreibung: 'Markenform (optional)' },
      amt: { typ: 'wahl', werte: ids(MARKEN_AEMTER), beschreibung: 'Amt (optional)' },
      registerNr: { typ: 'text', max: 40, beschreibung: 'Registernummer (optional)' },
      anmeldetag: { typ: 'datum', beschreibung: 'Anmeldetag JJJJ-MM-TT (optional)' },
      eintragungstag: { typ: 'datum', beschreibung: 'Eintragungstag JJJJ-MM-TT (optional)' },
      widerspruchsEnde: { typ: 'datum', beschreibung: 'Ende der Widerspruchsfrist JJJJ-MM-TT (optional)' },
      schutzBis: { typ: 'datum', beschreibung: 'Schutz läuft bis JJJJ-MM-TT (optional, sonst gerechnet)' },
      klassen: { typ: 'text', max: 200, beschreibung: 'Nizza-Klassen 1–45 mit Komma, z. B. „9, 35, 42“ (optional)' },
      inhaberIstGesellschaft: { typ: 'bool', beschreibung: 'Inhaber ist die Gesellschaft selbst (optional)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['gesellschaft'],
    stand: SCHILD_STAND,
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'eintrag', KENNUNG.mk, 'mk-…'), neuOderAendern(f, ['bezeichnung'], ['bezeichnung', 'form', 'amt', 'registerNr', 'anmeldetag', 'eintragungstag', 'widerspruchsEnde', 'schutzBis', 'klassen', 'inhaberIstGesellschaft', 'notiz']),
      f.klassen !== undefined && !/^\s*\d{1,2}(\s*[,;\s]\s*\d{1,2})*\s*$/.test(String(f.klassen)) ? 'klassen: Zahlen von 1 bis 45 mit Komma.' : null),
    anfrage: (f, _k, stand) => listenAnfrage('marken', f, stand, mitWert({ bezeichnung: f.bezeichnung, form: f.form, amt: f.amt, registerNr: f.registerNr, anmeldetag: f.anmeldetag, eintragungstag: f.eintragungstag, widerspruchsEnde: f.widerspruchsEnde, schutzBis: f.schutzBis, klassen: f.klassen, inhaberIstGesellschaft: f.inhaberIstGesellschaft, notiz: f.notiz })),
    vorschau: f => `${neuAlt(f, 'Neue Marke', 'Marke')}${f.bezeichnung ? ` „${t(f.bezeichnung, 100)}“` : ''}${f.amt ? ` · ${t(f.amt, 10)}` : ''}${f.registerNr ? ` · Nr. ${t(f.registerNr, 40)}` : ''}${f.schutzBis ? ` · Schutz bis ${t(f.schutzBis, 10)}` : ''} — nur der Vermerk, keine Anmeldung · ${HINWEIS}`,
    zeigen: f => WEG.schild('schutz', String(f.gesellschaft)),
  },
  {
    id: 'schild_domain', bereich: 'unternehmen', titel: 'Domain eintragen oder ändern',
    beschreibung: 'Trägt eine Domain einer Business-Gesellschaft in den Schutz ein (domain Pflicht; Registrar, läuft bis, automatische Verlängerung, zweiter Faktor, Zugang hinterlegt und wo) oder ändert sie (eintrag = dm-…). NIE ein Passwort oder eine Zugangskennung — dafür gibt es kein Feld. Nur ein Vermerk: registriert oder verlängert wird damit nichts.',
    route: SCHILD, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      gesellschaft: GESELLSCHAFT, eintrag: eintragFeld('der Domain (dm-…)'),
      domain: { typ: 'text', max: 253, beschreibung: 'Domain wie „beispiel.de“' },
      registrar: { typ: 'text', max: 80, beschreibung: 'Registrar (optional)' },
      laeuftBis: { typ: 'datum', beschreibung: 'Läuft bis JJJJ-MM-TT (optional)' },
      autoVerlaengerung: { typ: 'bool', beschreibung: 'Verlängert sich automatisch (optional)' },
      zweiFaktor: { typ: 'bool', beschreibung: 'Zweiter Faktor am Registrar-Konto (optional)' },
      inhaberIstGesellschaft: { typ: 'bool', beschreibung: 'Inhaber ist die Gesellschaft selbst (optional)' },
      zugangHinterlegt: { typ: 'bool', beschreibung: 'Zugang ist hinterlegt (optional)' },
      zugangWo: { typ: 'text', max: 120, beschreibung: 'WO der Zugang liegt (z. B. „Passwort-Manager“) — nie der Zugang selbst (optional)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['gesellschaft'],
    stand: SCHILD_STAND,
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'eintrag', KENNUNG.dm, 'dm-…'), neuOderAendern(f, ['domain'], ['domain', 'registrar', 'laeuftBis', 'autoVerlaengerung', 'zweiFaktor', 'inhaberIstGesellschaft', 'zugangHinterlegt', 'zugangWo', 'notiz'])),
    anfrage: (f, _k, stand) => listenAnfrage('domains', f, stand, mitWert({ domain: f.domain, registrar: f.registrar, laeuftBis: f.laeuftBis, autoVerlaengerung: f.autoVerlaengerung, zweiFaktor: f.zweiFaktor, inhaberIstGesellschaft: f.inhaberIstGesellschaft, zugangHinterlegt: f.zugangHinterlegt, zugangWo: f.zugangWo, notiz: f.notiz })),
    vorschau: f => `${neuAlt(f, 'Neue Domain', 'Domain')}${f.domain ? ` „${t(f.domain, 100)}“` : ''}${f.registrar ? ` · ${t(f.registrar, 40)}` : ''}${f.laeuftBis ? ` · läuft bis ${t(f.laeuftBis, 10)}` : ''} — nur der Vermerk · ${HINWEIS}`,
    zeigen: f => WEG.schild('schutz', String(f.gesellschaft)),
  },
  {
    id: 'schild_versicherung', bereich: 'unternehmen', titel: 'Versicherung eintragen oder ändern',
    beschreibung: 'Trägt eine Versicherung einer Business-Gesellschaft in den Schutz ein (art Pflicht; Versicherer, Vertragsnummer, Deckung, Selbstbehalt, Prämie, Beginn, Ablauf, Kündigungsfrist) oder ändert sie (eintrag = vs-…, z. B. „gekündigt zum“). Nur ein Vermerk — abgeschlossen, gekündigt oder bezahlt wird damit nichts. Ob die Deckung reicht, beurteilst du nicht.',
    route: SCHILD, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      gesellschaft: GESELLSCHAFT, eintrag: eintragFeld('der Versicherung (vs-…)'),
      art: { typ: 'wahl', werte: ids(VERSICHERUNG_ARTEN), beschreibung: 'Art der Versicherung' },
      versicherer: { typ: 'text', max: 120, beschreibung: 'Versicherer (optional)' },
      vertragsNr: { typ: 'text', max: 60, beschreibung: 'Vertragsnummer (optional)' },
      deckungEuro: { typ: 'text', max: 20, beschreibung: 'Deckung je Fall in Euro, z. B. 1.000.000 (optional)' },
      selbstbehaltEuro: { typ: 'text', max: 20, beschreibung: 'Selbstbehalt in Euro (optional)' },
      praemieEuro: { typ: 'text', max: 20, beschreibung: 'Prämie im Jahr in Euro (optional)' },
      beginn: { typ: 'datum', beschreibung: 'Beginn JJJJ-MM-TT (optional)' },
      ablauf: { typ: 'datum', beschreibung: 'Ende der laufenden Periode JJJJ-MM-TT (optional)' },
      verlaengerungMonate: { typ: 'zahl', beschreibung: 'Stillschweigende Verlängerung in Monaten, 1–12 (optional)' },
      kuendigungsfristMonate: { typ: 'zahl', beschreibung: 'Kündigungsfrist in Monaten, 1–3 (optional)' },
      gekuendigtZum: { typ: 'datum', beschreibung: 'Gekündigt zum JJJJ-MM-TT — nur vermerken, wenn die Person schon gekündigt hat (optional)' },
      obliegenheiten: { typ: 'text', max: 2000, beschreibung: 'Obliegenheiten in Stichworten (optional)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['gesellschaft'],
    stand: SCHILD_STAND,
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'eintrag', KENNUNG.vs, 'vs-…'),
      neuOderAendern(f, ['art'], ['art', 'versicherer', 'vertragsNr', 'deckungEuro', 'selbstbehaltEuro', 'praemieEuro', 'beginn', 'ablauf', 'verlaengerungMonate', 'kuendigungsfristMonate', 'gekuendigtZum', 'obliegenheiten', 'notiz']),
      euroPruefen(f, 'deckungEuro', 'selbstbehaltEuro', 'praemieEuro'), ganzPruefen(f, 'verlaengerungMonate', 1, 12), ganzPruefen(f, 'kuendigungsfristMonate', 1, 3)),
    anfrage: (f, _k, stand) => listenAnfrage('versicherungen', f, stand, mitWert({
      art: f.art, versicherer: f.versicherer, vertragsNr: f.vertragsNr, deckungFallCent: euro(f.deckungEuro), selbstbehaltCent: euro(f.selbstbehaltEuro), praemieJahrCent: euro(f.praemieEuro),
      beginn: f.beginn, ablauf: f.ablauf, verlaengerungMonate: f.verlaengerungMonate, kuendigungsfristMonate: f.kuendigungsfristMonate, gekuendigtZum: f.gekuendigtZum, obliegenheiten: f.obliegenheiten, notiz: f.notiz,
    })),
    vorschau: f => `${neuAlt(f, 'Neue Versicherung', 'Versicherung')}${f.art ? ` (${t(f.art, 30)})` : ''}${f.versicherer ? ` · ${t(f.versicherer, 60)}` : ''}${f.deckungEuro ? ` · Deckung ${t(f.deckungEuro, 20)} €` : ''}${f.ablauf ? ` · Ablauf ${t(f.ablauf, 10)}` : ''}${f.gekuendigtZum ? ` · gekündigt zum ${t(f.gekuendigtZum, 10)}` : ''} — nur der Vermerk · ${HINWEIS}`,
    zeigen: f => WEG.schild('schutz', String(f.gesellschaft)),
  },
  {
    id: 'schild_ereignis', bereich: 'unternehmen', titel: 'Ereignis festhalten',
    beschreibung: 'Hält bei einer Business-Gesellschaft ein Ereignis mit Datum fest (z. B. gf-wechsel, sitz-anschrift, anteilsuebertragung, erste-beschaeftigung) — der Pflichten-Kalender rechnet daraus die Pflichten und Fristen. Optional ausBeschluss = bs-… (ein Beschluss DIESER Gesellschaft). Welche Pflichten gelten, kommt aus dem festen Katalog — du ergänzt und bewertest nichts.',
    route: SCHILD, methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    felder: {
      gesellschaft: GESELLSCHAFT,
      art: { typ: 'wahl', werte: EREIGNIS_ARTEN_IDS, beschreibung: 'Was passiert ist' },
      datum: { typ: 'datum', beschreibung: 'Tag des Ereignisses JJJJ-MM-TT' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Notiz in den Worten der Person (optional)' },
      ausBeschluss: { typ: 'text', max: 80, beschreibung: 'Kennung des zugehörigen Beschlusses (bs-…, optional)' },
    },
    pflicht: ['gesellschaft', 'art', 'datum'],
    stand: SCHILD_STAND,
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'ausBeschluss', KENNUNG.bs, 'bs-…')),
    anfrage: (f, _k, stand) => ({ ...kopf(f, stand), liste: 'ereignisse', eintrag: mitWert({ art: f.art, datum: f.datum, notiz: f.notiz }), ...(f.ausBeschluss !== undefined ? { ausBeschluss: f.ausBeschluss } : {}) }),
    vorschau: f => `Ereignis „${t(f.art, 40)}“ am ${t(f.datum, 10)}${f.ausBeschluss ? ` · aus Beschluss ${t(f.ausBeschluss, 40)}` : ''} → der Pflichten-Kalender rechnet die Fristen · ${HINWEIS}`,
    zeigen: f => WEG.schild('pflichten', String(f.gesellschaft)),
  },
  {
    id: 'schild_pflicht', bereich: 'unternehmen', titel: 'Pflicht vermerken',
    beschreibung: 'Vermerkt eine Pflicht aus dem Pflichten-Kalender als „erledigt“ (mit Tag) oder „nicht-zutreffend“. regel und periode stehen in unternehmen_lage als „Kennung regel|periode“. Nur, wenn die Person es so sagt — ob eine Pflicht wirklich erfüllt ist, beurteilst du nicht. Mehrere nacheinander: Ablauf „fristen-durchgang“.',
    route: SCHILD, methode: 'PATCH', wirkung: 'intern',
    felder: {
      gesellschaft: GESELLSCHAFT,
      regel: { typ: 'text', max: 60, beschreibung: 'Kennung der Regel (vor dem „|“)' },
      periode: { typ: 'text', max: 60, beschreibung: 'Periode (nach dem „|“)' },
      status: { typ: 'wahl', werte: ['erledigt', 'nicht-zutreffend'], beschreibung: 'Vermerk' },
      am: { typ: 'datum', beschreibung: 'Erledigt am JJJJ-MM-TT, bis heute (ohne Angabe: heute)' },
      notiz: { typ: 'text', max: 500, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['gesellschaft', 'regel', 'periode', 'status'],
    stand: SCHILD_STAND,
    pruefen: f => erste(nurBusiness(f), /^[a-z0-9:-]{2,60}$/.test(String(f.regel)) && /^[a-z0-9-]{1,60}$/.test(String(f.periode)) ? null : 'regel und periode: genau so, wie unternehmen_lage sie nennt („Kennung regel|periode“).'),
    anfrage: (f, _k, stand) => ({ ...kopf(f, stand), vermerk: { regelId: f.regel, periode: f.periode, status: f.status, ...mitWert({ am: f.am, notiz: f.notiz }) } }),
    vorschau: f => `Pflicht ${t(f.regel, 60)} (${t(f.periode, 20)}) → ${t(f.status, 20)}${f.am ? ` am ${t(f.am, 10)}` : ''} · ${HINWEIS}`,
    zeigen: f => WEG.schild('pflichten', String(f.gesellschaft)),
  },

  // ── Register ───────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'register_steckbrief', bereich: 'unternehmen', titel: 'Steckbrief der Gesellschaft ändern',
    beschreibung: 'Ändert Steckbrief-Felder einer Business-Gesellschaft im Register: Rechtsform, Status (geplant · gruendung · eingetragen), Rolle, Sitz, Gründungs-/Eintragungstag, Stammkapital, eingezahlt, Beginn des Geschäftsjahrs, Notizen; Name nur bei g-…. Nur genannte Felder. Was per Beschluss geändert wurde (Sitz, Kapital, Gegenstand), gehört als Fassung ins Beschluss-Buch — das macht die Person dort. Nur aus der eigenen Sitzung.',
    route: REGISTER, methode: 'PATCH', wirkung: 'intern',
    felder: {
      gesellschaft: GESELLSCHAFT,
      name: { typ: 'text', max: 120, beschreibung: 'Anzeigename (nur Register-Gesellschaften g-…)' },
      rechtsform: { typ: 'wahl', werte: RECHTSFORM_IDS, beschreibung: 'Rechtsform' },
      status: { typ: 'wahl', werte: GES_STATUS_IDS, beschreibung: 'Status' },
      rolle: { typ: 'wahl', werte: ['operativ', 'holding'], beschreibung: 'Rolle' },
      sitz: { typ: 'text', max: 80, beschreibung: 'Sitz' },
      gegruendetAm: { typ: 'datum', beschreibung: 'Gegründet am JJJJ-MM-TT' },
      eingetragenAm: { typ: 'datum', beschreibung: 'Eingetragen am JJJJ-MM-TT' },
      stammkapitalEuro: { typ: 'text', max: 20, beschreibung: 'Stammkapital in Euro, z. B. 25.000' },
      eingezahltEuro: { typ: 'text', max: 20, beschreibung: 'Davon eingezahlt in Euro' },
      geschaeftsjahrBeginn: { typ: 'zahl', beschreibung: 'Monat, in dem das Geschäftsjahr beginnt (1–12)' },
      notizen: { typ: 'text', max: 4000, beschreibung: 'Notizen (ersetzt die bisherigen)' },
    },
    pflicht: ['gesellschaft'],
    stand: REGISTER_STAND,
    pruefen: f => erste(nurBusiness(f), ['name', 'rechtsform', 'status', 'rolle', 'sitz', 'gegruendetAm', 'eingetragenAm', 'stammkapitalEuro', 'eingezahltEuro', 'geschaeftsjahrBeginn', 'notizen'].some(n => f[n] !== undefined) ? null : 'Was soll sich ändern? Mindestens ein Feld angeben.',
      euroPruefen(f, 'stammkapitalEuro', 'eingezahltEuro'), ganzPruefen(f, 'geschaeftsjahrBeginn', 1, 12)),
    anfrage: (f, _k, stand) => ({ ...kopf(f, stand), felder: mitWert({ name: f.name, rechtsform: f.rechtsform, status: f.status, rolle: f.rolle, sitz: f.sitz, gegruendetAm: f.gegruendetAm, eingetragenAm: f.eingetragenAm, stammkapitalCent: euro(f.stammkapitalEuro), eingezahltCent: euro(f.eingezahltEuro), geschaeftsjahrBeginn: f.geschaeftsjahrBeginn, notizen: f.notizen }) }),
    vorschau: f => `Steckbrief: ${[f.name && `Name „${t(f.name, 60)}“`, f.rechtsform && `Rechtsform ${t(f.rechtsform, 12)}`, f.status && `Status ${t(f.status, 12)}`, f.rolle && `Rolle ${t(f.rolle, 10)}`, f.sitz && `Sitz ${t(f.sitz, 60)}`, f.gegruendetAm && `gegründet ${t(f.gegruendetAm, 10)}`, f.eingetragenAm && `eingetragen ${t(f.eingetragenAm, 10)}`, f.stammkapitalEuro && `Stammkapital ${t(f.stammkapitalEuro, 20)} €`, f.eingezahltEuro && `eingezahlt ${t(f.eingezahltEuro, 20)} €`, f.geschaeftsjahrBeginn && `Geschäftsjahr ab Monat ${t(f.geschaeftsjahrBeginn, 2)}`, f.notizen && 'Notizen'].filter(Boolean).join(' · ')} · ${HINWEIS}`,
    zeigen: f => WEG.unternehmen(String(f.gesellschaft)),
  },
  {
    id: 'register_gesellschafter', bereich: 'unternehmen', titel: 'Gesellschafter eintragen oder ändern',
    beschreibung: 'Trägt in die Cap-Table einer Business-Gesellschaft einen Gesellschafter ein (wer als Art + Kennung, Nennbetrag, Einlage ja · teil · nein) oder ändert einen Eintrag (eintrag = gs-…). Wer: Person des Haushalts, eigene Gesellschaft, CRM-Kontakt (c-…) oder CRM-Firma — nur Kennungen, nie Namen. Hält nur fest, was schon gilt; eine Anteilsübertragung selbst braucht Notar und Beschluss — keine Rechtsberatung. Nur aus der eigenen Sitzung.',
    route: REGISTER, methode: 'PATCH', wirkung: 'intern', freigabe: 'klick',
    felder: {
      gesellschaft: GESELLSCHAFT, eintrag: eintragFeld('des Gesellschafter-Eintrags (gs-…)'),
      werArt: { typ: 'wahl', werte: BEZUG_ARTEN_IDS, beschreibung: 'Wer hält den Anteil: Art' },
      werId: { typ: 'text', max: 80, beschreibung: 'Wer hält den Anteil: Kennung' },
      nennbetragEuro: { typ: 'text', max: 20, beschreibung: 'Nennbetrag des Anteils in Euro, z. B. 12.500' },
      einlage: { typ: 'wahl', werte: EINLAGE_IDS, beschreibung: 'Einlage: ja = voll eingezahlt, teil = teilweise, nein = offen' },
      eingezahltEuro: { typ: 'text', max: 20, beschreibung: 'Bei „teil“: eingezahlt in Euro (optional)' },
      einlageAm: { typ: 'datum', beschreibung: 'Einlage geleistet am JJJJ-MM-TT (optional)' },
      eingetretenAm: { typ: 'datum', beschreibung: 'Eingetreten am JJJJ-MM-TT (optional)' },
      ohneStimmrecht: { typ: 'bool', beschreibung: 'Stimmrechtsloser Anteil (optional)' },
      klauseln: { typ: 'text', max: 2000, beschreibung: 'Klauseln in Stichworten (Vesting, Vorkaufsrecht …; optional)' },
    },
    pflicht: ['gesellschaft'],
    stand: REGISTER_STAND,
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'eintrag', KENNUNG.gs, 'gs-…'), neuOderAendern(f, ['werArt', 'werId', 'nennbetragEuro', 'einlage'], ['werArt', 'nennbetragEuro', 'einlage', 'eingezahltEuro', 'einlageAm', 'eingetretenAm', 'ohneStimmrecht', 'klauseln']),
      werPruefen(f, BEZUG_ARTEN_IDS), f.werArt === 'gesellschaft' && f.werId === f.gesellschaft ? 'Eine Gesellschaft kann nicht ihr eigener Gesellschafter sein.' : null, euroPruefen(f, 'nennbetragEuro', 'eingezahltEuro')),
    anfrage: (f, _k, stand) => listenAnfrage('gesellschafter', f, stand, mitWert({ wer: wer(f), nennbetragCent: euro(f.nennbetragEuro), einlage: f.einlage, eingezahltCent: euro(f.eingezahltEuro), einlageAm: f.einlageAm, eingetretenAm: f.eingetretenAm, ohneStimmrecht: f.ohneStimmrecht, klauseln: f.klauseln })),
    vorschau: f => `${neuAlt(f, 'Neuer Gesellschafter', 'Gesellschafter-Eintrag')}${f.werArt ? ` ${t(f.werArt, 12)} ${t(f.werId, 60)}` : ''}${f.nennbetragEuro ? ` · Nennbetrag ${t(f.nennbetragEuro, 20)} €` : ''}${f.einlage ? ` · Einlage ${t(f.einlage, 4)}` : ''}${f.ohneStimmrecht === true ? ' · ohne Stimmrecht' : ''} — ändert die Cap-Table · ${HINWEIS}`,
    zeigen: f => WEG.unternehmen(String(f.gesellschaft), 'gesellschafter'),
  },
  {
    id: 'register_organ', bereich: 'unternehmen', titel: 'Organ eintragen oder ändern',
    beschreibung: 'Trägt bei einer Business-Gesellschaft ein Organ ein (Funktion: geschaeftsfuehrung · prokura · beirat · aufsichtsrat · sonstiges; wer als Person des Haushalts oder CRM-Kontakt c-…; seit) oder ändert einen Eintrag (eintrag = og-…, z. B. „bis“). Hält nur fest, was beschlossen ist — bestellt oder abberufen wird damit niemand. Nur aus der eigenen Sitzung.',
    route: REGISTER, methode: 'PATCH', wirkung: 'intern',
    felder: {
      gesellschaft: GESELLSCHAFT, eintrag: eintragFeld('des Organ-Eintrags (og-…)'),
      funktion: { typ: 'wahl', werte: ORGAN_FUNKTION_IDS, beschreibung: 'Funktion' },
      werArt: { typ: 'wahl', werte: ['person', 'kontakt'], beschreibung: 'Wer: Art' },
      werId: { typ: 'text', max: 80, beschreibung: 'Wer: Kennung' },
      seit: { typ: 'datum', beschreibung: 'Seit JJJJ-MM-TT (optional)' },
      bis: { typ: 'datum', beschreibung: 'Bis JJJJ-MM-TT (ausgeschieden; optional)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['gesellschaft'],
    stand: REGISTER_STAND,
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'eintrag', KENNUNG.og, 'og-…'), neuOderAendern(f, ['funktion', 'werArt', 'werId'], ['funktion', 'werArt', 'seit', 'bis', 'notiz']), werPruefen(f, ['person', 'kontakt']),
      typeof f.seit === 'string' && typeof f.bis === 'string' && f.bis < f.seit ? '„bis“ liegt vor „seit“.' : null),
    anfrage: (f, _k, stand) => listenAnfrage('organe', f, stand, mitWert({ funktion: f.funktion, wer: wer(f), seit: f.seit, bis: f.bis, notiz: f.notiz })),
    vorschau: f => `${neuAlt(f, 'Neues Organ', 'Organ-Eintrag')}${f.funktion ? ` (${t(f.funktion, 30)})` : ''}${f.werArt ? ` · ${t(f.werArt, 12)} ${t(f.werId, 60)}` : ''}${f.seit ? ` · seit ${t(f.seit, 10)}` : ''}${f.bis ? ` · bis ${t(f.bis, 10)}` : ''} · ${HINWEIS}`,
    zeigen: f => WEG.unternehmen(String(f.gesellschaft), 'organe'),
  },
  {
    id: 'register_vertrag', bereich: 'unternehmen', titel: 'Vertrag im Register anlegen oder ändern',
    beschreibung: 'Legt im Register einer Business-Gesellschaft einen Vertrag der Gesellschaft an (Art Pflicht; Titel, Status, Parteien als „art:kennung, …“, Beginn, Ende, „kündigen bis“ → Erinnerung und Kalender) oder ändert ihn (eintrag = vt-…). Nur der Eintrag in der Akte — verschickt, unterschrieben oder gekündigt wird damit nichts; den Inhalt bewertest du nicht. Kundenverträge aus Vorlagen sind ein anderer Weg. Nur aus der eigenen Sitzung.',
    route: REGISTER, methode: 'PATCH', wirkung: 'intern',
    felder: {
      gesellschaft: GESELLSCHAFT, eintrag: eintragFeld('des Vertrags (vt-…)'),
      art: { typ: 'wahl', werte: VERTRAG_ART_IDS, beschreibung: 'Art des Vertrags' },
      titel: { typ: 'text', max: 160, beschreibung: 'Titel (ohne Angabe: die Art)' },
      status: { typ: 'wahl', werte: VERTRAG_STATUS_IDS, beschreibung: 'Status (ohne Angabe: entwurf)' },
      parteien: { typ: 'text', max: 400, beschreibung: 'Parteien: „kontakt:c-…, firma:<Kennung>, person:<Kennung>, gesellschaft:<Kennung>“ (optional; ersetzt die bisherigen)' },
      beginn: { typ: 'datum', beschreibung: 'Beginn JJJJ-MM-TT (optional)' },
      ende: { typ: 'datum', beschreibung: 'Laufzeit bis JJJJ-MM-TT (optional)' },
      kuendigungsfrist: { typ: 'text', max: 120, beschreibung: 'Kündigungsfrist in Worten (optional)' },
      kuendigenBis: { typ: 'datum', beschreibung: 'Kündigen bis JJJJ-MM-TT — erscheint im Kalender (optional)' },
      erinnerungTage: { typ: 'zahl', beschreibung: 'Erinnerung so viele Tage vor „kündigen bis“, 0–365 (0 = keine; optional)' },
      notiz: { typ: 'text', max: 2000, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['gesellschaft'],
    stand: REGISTER_STAND,
    pruefen: f => { const p = f.parteien !== undefined ? parteienAus(f.parteien) : null; return erste(nurBusiness(f), kennungPruefen(f, 'eintrag', KENNUNG.vt, 'vt-…'),
      neuOderAendern(f, ['art'], ['art', 'titel', 'status', 'parteien', 'beginn', 'ende', 'kuendigungsfrist', 'kuendigenBis', 'erinnerungTage', 'notiz']), p && !p.ok ? p.fehler : null,
      typeof f.beginn === 'string' && typeof f.ende === 'string' && f.ende < f.beginn ? 'Das Ende liegt vor dem Beginn.' : null, ganzPruefen(f, 'erinnerungTage', 0, 365)); },
    anfrage: (f, _k, stand) => { const p = f.parteien !== undefined ? parteienAus(f.parteien) : null; return listenAnfrage('vertraege', f, stand, { ...mitWert({ art: f.art, titel: f.titel, status: f.status, beginn: f.beginn, ende: f.ende, kuendigungsfrist: f.kuendigungsfrist, kuendigenBis: f.kuendigenBis, erinnerungTage: f.erinnerungTage, notiz: f.notiz }), ...(p?.ok ? { parteien: p.parteien } : {}) }); },
    vorschau: f => `${neuAlt(f, 'Neuer Vertrag', 'Vertrag')}${f.titel ? ` „${t(f.titel, 100)}“` : ''}${f.art ? ` (${t(f.art, 30)})` : ''}${f.status ? ` · ${t(f.status, 20)}` : ''}${f.ende ? ` · bis ${t(f.ende, 10)}` : ''}${f.kuendigenBis ? ` · kündigen bis ${t(f.kuendigenBis, 10)}` : ''} — nur der Eintrag in der Akte · ${HINWEIS}`,
    zeigen: f => WEG.unternehmen(String(f.gesellschaft), 'vertraege'),
  },

  // ── Beschluss-Buch ─────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'beschluss_abstimmen', bereich: 'unternehmen', titel: 'Abstimmung zum Beschluss festhalten',
    beschreibung: 'Hält an einem Beschluss (bs-… aus unternehmen_akte) fest, wer wie gestimmt hat: „gs-…=ja, gs-…=nein, og-…=enthaltung“ — nur Gesellschafter bzw. Organe DIESER Gesellschaft, genau so, wie die Person es sagt. Das Gewicht der Stimmen hält der Server fest; der Status bleibt, wie er ist. Ob die Mehrheit reicht oder der Beschluss wirksam ist, beurteilst du NICHT. Nur aus der eigenen Sitzung.',
    route: REGISTER, methode: 'PATCH', wirkung: 'intern',
    felder: {
      gesellschaft: GESELLSCHAFT,
      beschluss: { typ: 'text', max: 80, beschreibung: 'Kennung des Beschlusses (bs-…)' },
      stimmen: { typ: 'text', max: 2000, beschreibung: 'Je Stimme <Kennung gs-… oder og-…>=ja|nein|enthaltung, mit Komma (ersetzt die bisherige Abstimmung)' },
    },
    pflicht: ['gesellschaft', 'beschluss', 'stimmen'],
    stand: REGISTER_STAND,
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'beschluss', KENNUNG.bs, 'bs-…'), stimmenPruefen(f)),
    anfrage: (f, _k, stand) => ({ ...kopf(f, stand), liste: 'beschluesse', eintragId: f.beschluss, eintrag: { abstimmung: stimmenListe(f) } }),
    vorschau: f => { const s = stimmenListe(f); const n = (x: string) => s.filter(v => v.stimme === x).length; return `Abstimmung zu Beschluss ${t(f.beschluss, 40)}: ${n('ja')} Ja · ${n('nein')} Nein · ${n('enthaltung')} Enthaltung (${s.length} Stimmen) — nur festgehalten, nicht bewertet · ${HINWEIS}`; },
    zeigen: f => WEG.beschluss(String(f.gesellschaft), String(f.beschluss)),
  },
  {
    id: 'beschluss_fassen', bereich: 'unternehmen', titel: 'Beschluss als gefasst, angemeldet oder eingetragen vermerken',
    beschreibung: 'Setzt den Status eines Beschlusses (bs-…): „gefasst“ (das Beschluss-Buch vergibt dann die Nummer — nie du; mögliche Folgen wie Pflichten oder eine neue Fassung kommen NUR als Vorschläge in den Stapel), „angemeldet“ bzw. „eingetragen“ (Handelsregister). Optional gleich die Abstimmung (stimmen). Nur, wenn die Person sagt, dass es so beschlossen bzw. geschehen ist — du prüfst weder Mehrheit noch Form noch Wirksamkeit. Keine Rechtsberatung. Nur aus der eigenen Sitzung.',
    route: REGISTER, methode: 'PATCH', wirkung: 'intern', freigabe: 'klick',
    felder: {
      gesellschaft: GESELLSCHAFT,
      beschluss: { typ: 'text', max: 80, beschreibung: 'Kennung des Beschlusses (bs-…)' },
      status: { typ: 'wahl', werte: BESCHLUSS_FASSEN_STATUS, beschreibung: 'Neuer Status' },
      stimmen: { typ: 'text', max: 2000, beschreibung: 'Optional die Abstimmung: <gs-… oder og-…>=ja|nein|enthaltung, mit Komma' },
      datum: { typ: 'datum', beschreibung: 'Tag des Beschlusses JJJJ-MM-TT, falls er vom Entwurf abweicht (optional)' },
      wirkungAb: { typ: 'datum', beschreibung: 'Wirksam ab JJJJ-MM-TT (optional, nicht vor dem Beschluss)' },
      angemeldetAm: { typ: 'datum', beschreibung: 'Angemeldet am JJJJ-MM-TT (optional; sonst heute beim Wechsel auf „angemeldet“)' },
      eingetragenAm: { typ: 'datum', beschreibung: 'Eingetragen am JJJJ-MM-TT (optional; sonst heute beim Wechsel auf „eingetragen“)' },
    },
    pflicht: ['gesellschaft', 'beschluss', 'status'],
    stand: REGISTER_STAND,
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'beschluss', KENNUNG.bs, 'bs-…'), stimmenPruefen(f)),
    anfrage: (f, _k, stand) => ({ ...kopf(f, stand), liste: 'beschluesse', eintragId: f.beschluss, eintrag: { status: f.status, ...(f.stimmen !== undefined ? { abstimmung: stimmenListe(f) } : {}), ...mitWert({ datum: f.datum, wirkungAb: f.wirkungAb, angemeldetAm: f.angemeldetAm, eingetragenAm: f.eingetragenAm }) } }),
    vorschau: f => `Beschluss ${t(f.beschluss, 40)} → ${t(f.status, 12)}${f.stimmen !== undefined ? ` · mit Abstimmung (${stimmenListe(f).length} Stimmen)` : ''}${f.datum ? ` · Beschlusstag ${t(f.datum, 10)}` : ''}${f.status === 'gefasst' ? ' · die Nummer vergibt das Beschluss-Buch, Folgen kommen nur als Vorschläge' : ''} — Mehrheit, Form und Wirksamkeit sind nicht geprüft · ${HINWEIS}`,
    zeigen: f => WEG.beschluss(String(f.gesellschaft), String(f.beschluss)),
  },
  {
    id: 'beschluss_folgen', bereich: 'unternehmen', titel: 'Folgen eines Beschlusses vorschlagen',
    beschreibung: 'Wie der Knopf „Folgen vorschlagen“ am Beschluss (bs-…): legt die Folgen eines gefassten Beschlusses (Pflichten über ein Ereignis, neue Fassung, Cap-Table) als EIGENE Vorschläge in den Stapel — auch für ältere, nachgetragene Beschlüsse. Es ändert selbst nichts; jede Folge braucht ihr eigenes Ja. Welche Folgen es gibt, kommt aus dem festen Regelwerk — du ergänzt nichts. Nur aus der eigenen Sitzung.',
    route: '/api/gesellschaften/beschluesse', methode: 'POST', wirkung: 'intern',
    felder: {
      gesellschaft: GESELLSCHAFT,
      beschluss: { typ: 'text', max: 80, beschreibung: 'Kennung des Beschlusses (bs-…)' },
    },
    pflicht: ['gesellschaft', 'beschluss'],
    pruefen: f => erste(nurBusiness(f), kennungPruefen(f, 'beschluss', KENNUNG.bs, 'bs-…')),
    anfrage: f => ({ aktion: 'folgen', id: f.gesellschaft, beschlussId: f.beschluss }),
    vorschau: f => `Folgen zu Beschluss ${t(f.beschluss, 40)} als Vorschläge in den Stapel — jede braucht ihr eigenes Ja · ${HINWEIS}`,
    zeigen: f => WEG.beschluss(String(f.gesellschaft), String(f.beschluss)),
  },
];
