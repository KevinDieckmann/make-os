// ─── Manni: Werkzeuge der Vertriebs-Assistenten (23.12.) — nur Server ─────────────────────────────────────────────────────────────
// Vier Werkzeuge (Gruppe `markttraktion` → nur Modus Business, KI-Kategorie „crm“); alle legen höchstens KARTEN in den Freigabe-Stapel (Rechteklasse
// `vorschlag`, Register „frei“ wie mail_neu_vorbereiten) — gewirkt wird erst mit dem Ja der Person, gesendet wird nie etwas.
//   `deals_haengen`        Welche Deals hängen? Grund je Deal + Karte „nächster Schritt“ für die dringendsten drei (je Deal und Woche einmal).
//   `leads_eingeschlafen`  Welche Leads sind eingeschlafen (≥ 60 Tage)? Optional Karten „wieder melden“ (je Kontakt und Monat einmal).
//   `vertrieb_montag`      Montagsbericht: letzte Woche in Zahlen gegen das Ziel, drei Fokus-Punkte (optional als Aufgaben-Karten).
//   `angebot_im_anruf`     In der laufenden Power Hour: Angebots-Entwurf für den Kontakt des aktuellen Schritts (Karte, nie gestellt/versendet).
// Kopfzeilen tragen nur Zahlen, Kennungen und eigene Sätze; Titel und Namen nur gekapselt (`crmAntwort`).

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import { brauchtFreigabe, erfolg, fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { KALT_LEAD_TAGE, VERTRIEB_ASSIST, montagsText } from '@/lib/crm/vertrieb-assist';

export const DEALS_HAENGEN = 'deals_haengen';
export const LEADS_EINGESCHLAFEN = 'leads_eingeschlafen';
export const VERTRIEB_MONTAG = 'vertrieb_montag';
export const ANGEBOT_IM_ANRUF = 'angebot_im_anruf';
const GRUPPE = 'markttraktion';

const KEINE_PERSON = 'Keine Person — das liest Manni nur für eine angemeldete Person.';
const NUR_HAUSHALT = 'Nur im Haushalt des Inhabers.';
export const VERTRIEB_NUR_BUSINESS = 'Das gehört zum Vertrieb (Business) — im Modus Privat gibt es das nicht. Wechsle oben auf Business, dann geht es.';

const eur = (n: number) => `${(Math.round(n * 100) / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} €`;
const ja = (v: unknown, vorgabe: boolean) => (v === undefined ? vorgabe : v === true);

async function tor(person: string | undefined, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe | null> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  if ((kontext?.sicht ?? kontext?.bereich) === 'privat') return fehlschlag('rechte', VERTRIEB_NUR_BUSINESS);
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person).catch(() => false))) return fehlschlag('rechte', NUR_HAUSHALT);
  return null;
}
const kartenSatz = (ids: readonly string[], abgelehnt: number) => (ids.length
  ? `\nVORGESCHLAGEN, NICHT AUSGEFÜHRT — ${ids.length} ${ids.length === 1 ? 'Karte liegt' : 'Karten liegen'} im Freigabe-Stapel (${ids.join(', ')}); jede wirkt erst mit dem Ja. Sag knapp, was bereitliegt.${abgelehnt ? ` ${abgelehnt} nicht vorgeschlagen (Sperre, Kanal oder Stand — dort bitte von Hand).` : ''}`
  : abgelehnt ? `\nKeine Karte vorgeschlagen (${abgelehnt} abgelehnt: Sperre, Kanal oder Stand).` : '');
const ergebnis = (text: string, ids: readonly string[]): WerkzeugRueckgabe => (ids.length ? brauchtFreigabe(text, ids[0]) : erfolg(text));

// ── deals_haengen ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function dealsHaengenLauf(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = await tor(person, kontext);
  if (nein) return nein;
  const [{ crmSicht, crmAntwort, ausgeblendetText }, S] = await Promise.all([import('@/lib/manni/crm-sicht'), import('./vertrieb-assist-server')]);
  const s = await crmSicht(person);
  if (!s) return fehlschlag('rechte', NUR_HAUSHALT);
  const liste = S.haengenAus(s, input.alle !== true);
  const kopf = `HÄNGENDE DEALS ${s.heute} · ${liste.length}${input.alle === true ? ' (alle Zuständigen)' : ' (deine bzw. ohne Zuständige)'} · Regeln: kein nächster Schritt, Schritt überfällig, Stufe zu lange (Grenzen je Stufe)${ausgeblendetText(s.eingeschraenkt.size)}`;
  if (!liste.length) return erfolg(`${kopf}\nKein Deal hängt.`);
  const zeigen = liste.slice(0, VERTRIEB_ASSIST.listeMax);
  const gruende = zeigen.map(d => `- ${d.id} · Stufe ${d.stufe}: ${d.gruende.map(g => g.satz).join('; ')}`).join('\n');
  const karten = ja(input.karten, true) ? await S.haengenKarten(person!, zeigen, s.heute) : { ids: [], abgelehnt: 0 };
  const titel = new Map(s.crm.chancen.map(c => [c.id, c.titel]));
  const mehr = liste.length > zeigen.length ? `\n… und ${liste.length - zeigen.length} weitere (Markttraktion › Deals)` : '';
  const text = crmAntwort(`${kopf}\n${gruende}${mehr}${kartenSatz(karten.ids, karten.abgelehnt)}`, zeigen.map(d => `- ${d.id} ${titel.get(d.id) ?? ''}`).join('\n'), input.teil, t => `deals_haengen mit teil: ${t}`);
  return ergebnis(text, karten.ids);
}

// ── leads_eingeschlafen ────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function leadsEingeschlafenLauf(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = await tor(person, kontext);
  if (nein) return nein;
  const anzahl = input.anzahl === undefined ? VERTRIEB_ASSIST.kartenMax : Number(input.anzahl);
  if (!Number.isInteger(anzahl) || anzahl < 1 || anzahl > VERTRIEB_ASSIST.listeMax) return fehlschlag('eingabe', `anzahl ist 1 bis ${VERTRIEB_ASSIST.listeMax}.`);
  const [{ crmSicht, crmAntwort, ausgeblendetText }, S] = await Promise.all([import('@/lib/manni/crm-sicht'), import('./vertrieb-assist-server')]);
  const s = await crmSicht(person);
  if (!s) return fehlschlag('rechte', NUR_HAUSHALT);
  const liste = S.kalteAus(s, input.alle !== true);
  const kopf = `EINGESCHLAFENE LEADS ${s.heute} · ${liste.length} · seit ${KALT_LEAD_TAGE} Tagen oder länger kein echter Kontakt · ohne Werbesperre, Widerspruch und schon geplante Wiedervorlage${ausgeblendetText(s.eingeschraenkt.size)}`;
  if (!liste.length) return erfolg(`${kopf}\nKein Lead ist eingeschlafen.`);
  const zeigen = liste.slice(0, VERTRIEB_ASSIST.listeMax);
  const zeilen = zeigen.map(l => `- ${l.id} · ${l.tage} Tage still (zuletzt ${l.zuletzt ?? '—'})${l.dealId ? ` · Deal ${l.dealId}` : ' · Lead'}`).join('\n');
  const karten = ja(input.karten, false) ? await S.kalteKarten(person!, zeigen, s.heute, anzahl) : { ids: [], abgelehnt: 0 };
  const mehr = liste.length > zeigen.length ? `\n… und ${liste.length - zeigen.length} weitere` : '';
  const tipp = karten.ids.length || karten.abgelehnt ? '' : `\nKarten „wieder melden“: leads_eingeschlafen mit karten=true (höchstens ${VERTRIEB_ASSIST.listeMax}); oder eine Power Hour starten.`;
  const text = crmAntwort(`${kopf}\n${zeilen}${mehr}${kartenSatz(karten.ids, karten.abgelehnt)}${tipp}`, zeigen.map(l => `- ${l.id} ${s.name(l.id)}`).join('\n'), input.teil, t => `leads_eingeschlafen mit teil: ${t}`);
  return ergebnis(text, karten.ids);
}

// ── vertrieb_montag ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function vertriebMontagLauf(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = await tor(person, kontext);
  if (nein) return nein;
  const S = await import('./vertrieb-assist-server');
  const b = await S.montagsbericht(person!);
  if (!b) return fehlschlag('rechte', NUR_HAUSHALT);
  const text = montagsText(b, eur);
  const ids = ja(input.karten, false) && b.fokus.length ? await S.fokusKarten(person!, b.fokus, (await import('@/lib/zeit')).localDay()) : [];
  const hinweis = ids.length ? '' : b.fokus.length ? '\nDie Fokus-Punkte als Aufgaben-Karten: vertrieb_montag mit karten=true.' : '';
  return ergebnis(`${text}${b.haengen.length ? `\nHängende Deals: ${b.haengen.slice(0, VERTRIEB_ASSIST.listeMax).join(', ')} (Gründe und Karten: deals_haengen)` : ''}${kartenSatz(ids, 0)}${hinweis}`, ids);
}

// ── angebot_im_anruf ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function angebotImAnrufLauf(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = await tor(person, kontext);
  if (nein) return nein;
  const produkt = typeof input.produkt === 'string' ? input.produkt.replace(/\s+/g, ' ').trim() : '';
  if (!produkt || produkt.length > 120) return fehlschlag('eingabe', 'produkt: Name oder Kennung eines Produkts bzw. einer Leistung, 1 bis 120 Zeichen.');
  const { angebotAmAnruf } = await import('./vertrieb-assist-server');
  const r = await angebotAmAnruf(person!, produkt, { sicht: 'business', fremdGelesen: kontext?.zoe?.fremdGelesen === true });
  if (!r.ok) return r.grund === 'kein-anruf' ? fehlschlag('eingabe', `Rückfrage nötig: ${r.reply} (Dann crm_vorschlag angebot_entwurf mit kontakt.)`) : fehlschlag('eingabe', r.reply);
  return brauchtFreigabe(`VORGESCHLAGEN, NICHT AUSGEFÜHRT — ${r.reply} Karte ${r.vorschlagIds[0]}. Öffne mit ansicht_zeigen die Seite „stapel“ neben dem Kontakt, wenn die Bühne läuft.`, r.vorschlagIds[0]);
}

// ── Verdrahtung (Spread in werkzeuge.ts, register.ts, werkzeug-defs.ts) ─────────────────────────────────────────────────────────────

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;
export const VERTRIEB_ASSIST_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  [DEALS_HAENGEN]: { gruppe: GRUPPE, lauf: dealsHaengenLauf },
  [LEADS_EINGESCHLAFEN]: { gruppe: GRUPPE, lauf: leadsEingeschlafenLauf },
  [VERTRIEB_MONTAG]: { gruppe: GRUPPE, lauf: vertriebMontagLauf },
  [ANGEBOT_IM_ANRUF]: { gruppe: GRUPPE, lauf: angebotImAnrufLauf },
};

export const VERTRIEB_ASSIST_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  [DEALS_HAENGEN]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Hängende Deals lesen (Karten „nächster Schritt“)', nachher: '' }) },
  [LEADS_EINGESCHLAFEN]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Eingeschlafene Leads lesen', nachher: '' }) },
  [VERTRIEB_MONTAG]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Vertriebsbericht der letzten Woche lesen', nachher: '' }) },
  [ANGEBOT_IM_ANRUF]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async i => ({ titel: 'Angebots-Entwurf im Anruf vorbereiten (Karte)', nachher: String(i.produkt ?? '').slice(0, 80) }) },
};

export const VERTRIEB_ASSIST_WERKZEUG_DEFS = [
  {
    name: DEALS_HAENGEN,
    description: 'Welche Deals hängen? Offene Deals ohne nächsten Schritt mit Datum, mit überfälligem nächsten Schritt oder zu lange in ihrer Stufe (Grenzen je Stufe) — mit Grund je Deal, dringendste zuerst. Legt für die dringendsten drei je eine Karte „nächsten Schritt setzen“ (crm_vorschlag deal_aendern, je Deal und Woche einmal); karten=false nur lesen. Vorgabe: Deals der Person bzw. ohne Zuständige, alle=true alle. Nur Business.',
    input_schema: {
      type: 'object',
      properties: {
        karten: { type: 'boolean', description: 'Vorgabe true: Karten für die dringendsten drei vorbereiten' },
        alle: { type: 'boolean', description: 'true: auch Deals anderer Zuständiger' },
        teil: { type: 'integer', minimum: 1, maximum: 50, description: 'Teil einer langen Antwort' },
      },
    },
  },
  {
    name: LEADS_EINGESCHLAFEN,
    description: `Welche Leads sind eingeschlafen? Offene Leads und Personen an offenen Deals, mit denen es seit ${KALT_LEAD_TAGE} Tagen oder länger keinen echten Kontakt gab — ohne Werbesperre, Widerspruch, eingeschränkte Personen und ohne schon geplante Wiedervorlage; längste Stille zuerst. karten=true legt je Person eine Karte „wieder melden“ (Follow-up Anruf am nächsten Werktag, je Kontakt und Monat einmal; anzahl Vorgabe 3). Nur Business.`,
    input_schema: {
      type: 'object',
      properties: {
        karten: { type: 'boolean', description: 'true: Karten „wieder melden“ vorbereiten (Vorgabe false)' },
        anzahl: { type: 'integer', minimum: 1, maximum: VERTRIEB_ASSIST.listeMax, description: 'Wie viele Karten (Vorgabe 3)' },
        alle: { type: 'boolean', description: 'true: auch Kontakte anderer Zuständiger' },
        teil: { type: 'integer', minimum: 1, maximum: 50, description: 'Teil einer langen Antwort' },
      },
    },
  },
  {
    name: VERTRIEB_MONTAG,
    description: 'Der Vertriebsbericht zum Wochenstart: die letzte abgeschlossene Woche (Mo–So) in Zahlen — Anrufe, Gespräche (gegen das Wochenziel der Instanz), Termine, gestellte Angebote, gewonnene Deals mit Wert —, der Monat gegen das Umsatzziel und höchstens drei Fokus-Punkte für diese Woche aus den Lücken (hängende Deals, Gesprächsziel, offene Angebote, eingeschlafene Leads). karten=true legt die Fokus-Punkte als Aufgaben-Karten (Business, fällig Freitag). Nur Zahlen, keine Namen. Nur Business.',
    input_schema: {
      type: 'object',
      properties: { karten: { type: 'boolean', description: 'true: Fokus-Punkte als Aufgaben-Karten (Vorgabe false)' } },
    },
  },
  {
    name: ANGEBOT_IM_ANRUF,
    description: 'Während einer laufenden Power Hour: „Mach ihm ein Angebot über …“ — bereitet einen Angebots-ENTWURF für den Kontakt (und Deal) des aktuellen Schritts als Karte vor (dieselben Prüfungen wie crm_vorschlag angebot_entwurf: Produktkatalog, Listenpreise, Werbesperre). Gestellt oder verschickt wird nichts. Ohne laufende Power Hour: Rückfrage, für wen. Nur Business.',
    input_schema: {
      type: 'object',
      properties: { produkt: { type: 'string', minLength: 1, maxLength: 120, description: 'Produkt bzw. Leistung in den Worten der Person (Name oder Kennung aus dem Katalog)' } },
      required: ['produkt'],
    },
  },
] as const;
