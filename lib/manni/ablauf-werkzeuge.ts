// ─── Manni: Werkzeuge `ablauf_starten`, `ablauf_weiter`, `ablauf_lage` (18.12., Vision Control, Paket F1) ───────────────────────────────────
// Manni führt geführte Abläufe (lib/ablauf) — Zustand und Schritte liegen auf dem Server, die Oberfläche zeichnet nur.
//   ablauf_starten  INTERN. Startet einen Ablauf einer Art. Der Bereich kommt aus der SICHT des Gesprächs (`kontext.sicht`, sonst der Bereich des
//                   Gesprächs bzw. bei der Freigabe der des Vorschlags) — nie aus der Eingabe des Modells; in der Sicht Privat nur Privat-Arten,
//                   in Business nur Business-Arten. Antwort: der neue Stand (Kennungen, Schritt-Nummern — keine Namen, kein Text Dritter).
//   ablauf_weiter   INTERN. Ein Zug am aktuellen Schritt (`ergebnis` · `ueberspringen` · `abschliessen` · `abbrechen`). Die Wirkung läuft über den
//                   bestehenden Weg der Art (z. B. die Aktivitäts-Route); braucht sie ein Ja, legt die Art eine Karte in den Stapel und der Schritt
//                   steht auf `wartet_ja`. Nach fremdem Text im Gespräch legt schon die Hülle (`fuehreAus`, Rule of Two) den ganzen Zug als Karte ab.
//   ablauf_lage     LESEN. Die laufenden Abläufe der Person im Bereich — und zum gewählten (bzw. einzigen) die Schritte und der aktuelle Schritt
//                   mit dem, was die Art dazu selbst rechnet (Kennungen, Zahlen, Zustände, eigene Einstellungen) — NIE Text Dritter (A1: eine Lage mit
//                   `<fremde_daten` lehnt der Kern ab). Das Gespräch bleibt danach „sauber“; Inhalte liest Manni über die Fach-Leser (sales_lage …).
// Geschrieben wird NUR über lib/ablauf/server.ts (Stand/409, nur eigene Abläufe). Wächter: tests/ablauf-kern.test.ts, tests/ablauf-power-hour.test.ts.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { brauchtFreigabe, erfolg, fehlschlag, klasseAusStatus } from '@/lib/werkzeuge/vertrag';
import { ERGEBNISSE } from '@/lib/make-one/crm';
import { ABLAUF_ARTEN, artenImBereich } from '@/lib/ablauf/arten';
import { PH } from '@/lib/ablauf/arten/power-hour';
import type { Ablauf, AblaufBereich } from '@/lib/ablauf/typen';

export const ABLAUF_STARTEN = 'ablauf_starten';
export const ABLAUF_WEITER = 'ablauf_weiter';
export const ABLAUF_LAGE = 'ablauf_lage';
export const ABLAUF_WERKZEUG_NAMEN: readonly string[] = [ABLAUF_STARTEN, ABLAUF_WEITER, ABLAUF_LAGE];
const KEINE_PERSON = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';
const KEIN_BEREICH = 'Nicht ausgeführt: Abläufe gibt es nur innerhalb eines Bereichs (Privat oder Business) — hier ist keiner gesetzt.';
const BEREICH_NAME: Readonly<Record<AblaufBereich, string>> = { business: 'Business', privat: 'Privat' };
const ZUSTAND: Readonly<Record<string, string>> = { offen: 'offen', laeuft: 'läuft', wartet_ja: 'wartet auf Ja', fertig: 'fertig', uebersprungen: 'übersprungen', fehler: 'Fehler', wartet: 'wartet auf Ja', abgebrochen: 'abgebrochen' };

/** Bereich NUR vom Server: Sicht des Laufs, sonst Bereich des Gesprächs bzw. (bei der Freigabe) des Vorschlags — nie aus der Eingabe. */
const bereichVon = (kontext?: WerkzeugKontext): AblaufBereich | null => { const b = kontext?.sicht ?? kontext?.bereich ?? null; return b === 'privat' || b === 'business' ? b : null; };

/** Kopf eines Ablaufs in eigenen Worten: nur Kennungen, Zahlen, Zustände. */
export function ablaufKopf(a: Pick<Ablauf, 'id' | 'art' | 'zustand' | 'schritte' | 'stelle'>): string {
  const n = a.schritte.length;
  const durch = a.schritte.filter(s => s.zustand === 'fertig' || s.zustand === 'uebersprungen').length;
  return `Ablauf ${a.id} · Art ${a.art} · ${ZUSTAND[a.zustand] ?? a.zustand} · ${durch} von ${n} Schritten durch${a.stelle < n ? ` · aktuell Schritt ${a.stelle + 1} (${a.schritte[a.stelle].id})` : ' · kein Schritt mehr offen'}`;
}
/** Die Schritte als Zeilen — neutral (gespeicherter Stand: Schritt-Kennung, Zustand, Ziel als Art + Kennung; keine Namen). */
export function schritteText(a: Pick<Ablauf, 'schritte' | 'stelle'>): string {
  return a.schritte.map((s, i) => `${i + 1}. [${ZUSTAND[s.zustand] ?? s.zustand}] ${s.id}${s.ziel ? ` → ${s.ziel.seite}${s.ziel.kennung ? ` ${s.ziel.kennung}` : ''}` : ''}${s.vorschlagId ? ` · Karte ${s.vorschlagId}` : ''}${i === a.stelle ? '  ← aktuell' : ''}`).join('\n');
}
const standText = (a: Ablauf): string => `${ablaufKopf(a)}\n${schritteText(a)}`;

// ── ablauf_starten ───────────────────────────────────────────────────────────────────────────────────────────────────────────

async function ablaufStartenLauf(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const bereich = bereichVon(kontext);
  if (!bereich) return fehlschlag('sperre', KEIN_BEREICH);
  const { ablaufStarten } = await import('@/lib/ablauf/server');
  const { art, ...rest } = input;
  const r = await ablaufStarten(person, bereich, art, rest, { anzeige: false });
  // Läuft derselbe Ablauf schon (z. B. die Power Hour von vorhin), ist „starten“ ein Weitermachen — kein Fehlschlag (20.12.):
  // die Person sieht ihn in der Schritt-Leiste, Manni macht beim aktuellen Schritt weiter. Nichts wird neu angelegt.
  if (!r.ok && r.ablauf && r.ablauf.art === art && r.status === 409) {
    return erfolg(`Läuft schon — ich mache beim aktuellen Schritt weiter (nichts neu angelegt). Die Person sieht die Schritte in der Schritt-Leiste. Für die Angaben zum aktuellen Schritt: ablauf_lage.\n${standText(r.ablauf)}`, { ablauf: r.ablauf.id });
  }
  // Leere Runde (nichts fällig, niemand dran) ist eine gültige Auskunft, kein Fehlschlag (20.12.): Manni sagt das so und schlägt
  // höchstens das Naheliegende vor — nichts wird angelegt.
  if (!r.ok && r.leer) return erfolg(`Nichts zu tun: ${r.fehler} Kein Ablauf angelegt. Sag das der Person in einem Satz und biete höchstens den naheliegenden nächsten Schritt an.`);
  if (!r.ok) {
    const laeuft = r.ablauf ? ` Der laufende Ablauf: ${ablaufKopf(r.ablauf)} — mach dort mit ablauf_weiter weiter.` : '';
    return fehlschlag(klasseAusStatus(r.status), `Nicht gestartet: ${r.fehler}${laeuft}`);
  }
  return erfolg(`${r.meldung} Die Person sieht die Schritte in der Schritt-Leiste; die Namen stehen dort, nicht hier. Für die Angaben zum aktuellen Schritt: ablauf_lage.\n${standText(r.ablauf)}`, { ablauf: r.ablauf.id });
}

// ── ablauf_weiter ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Den gemeinten Ablauf finden: die genannte Kennung — oder der EINE laufende im Bereich. */
async function ablaufWaehlen(person: string, bereich: AblaufBereich, id: unknown): Promise<{ ok: true; id: string } | { ok: false; e: WerkzeugRueckgabe }> {
  if (typeof id === 'string' && id) return { ok: true, id };
  const { ablaeufeLesen } = await import('@/lib/ablauf/server');
  const l = await ablaeufeLesen(person, bereich, { anzeige: false });
  if (!l.ok) return { ok: false, e: fehlschlag(klasseAusStatus(l.status), `Nicht ausgeführt: ${l.fehler}`) };
  if (l.laufend.length === 1) return { ok: true, id: l.laufend[0].id };
  if (!l.laufend.length) return { ok: false, e: fehlschlag('nicht_gefunden', `Nicht ausgeführt: In ${BEREICH_NAME[bereich]} läuft gerade kein Ablauf — starte einen mit ablauf_starten.`) };
  return { ok: false, e: fehlschlag('eingabe', `Nicht ausgeführt: Es laufen ${l.laufend.length} Abläufe — nenne die Kennung in „ablauf“: ${l.laufend.map(a => `${a.id} (${a.art})`).join(' · ')}.`) };
}

async function ablaufWeiterLauf(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const bereich = bereichVon(kontext);
  if (!bereich) return fehlschlag('sperre', KEIN_BEREICH);
  const w = await ablaufWaehlen(person, bereich, input.ablauf);
  if (!w.ok) return w.e;
  const { ablaufSchritt } = await import('@/lib/ablauf/server');
  const { ablauf: _a, ...schritt } = input;
  const r = await ablaufSchritt(person, bereich, w.id, { ...schritt, aktion: String(input.aktion ?? '') }, {
    anzeige: false,
    // Marken NUR vom Server: nach fremdem Text im Gespräch nur als Karte; `freigegebenVon`/`vorschlagId` setzt allein `fuehreAus` bei der Freigabe.
    ...(kontext?.zoe?.fremdGelesen && !kontext.freigegebenVon ? { fremdGelesen: true } : {}),
    ...(kontext?.freigegebenVon ? { freigegebenVon: kontext.freigegebenVon, ...(kontext.vorschlagId ? { vorschlagId: kontext.vorschlagId } : {}) } : {}),
  });
  if (!r.ok) return fehlschlag(klasseAusStatus(r.status), `Nicht ausgeführt: ${r.fehler}${r.ablauf ? `\n${standText(r.ablauf)}` : ''}`);
  const text = `${r.meldung}\n${standText(r.ablauf)}`;
  return r.vorschlagId ? brauchtFreigabe(text, r.vorschlagId) : erfolg(text, { ablauf: r.ablauf.id });
}

/**
 * Gegenprüfung 18.12. (Befund 2): legt die Hülle einen Zug `ablauf_weiter` nach fremdem Text als Karte ab, trägt die Karte die Kennung des Ablaufs
 * und die Gegenprobe des AKTUELLEN Schritts — beim Ja trifft sie dann nie den Eintrag, zu dem der Ablauf inzwischen weitergerückt ist (Kern 409).
 * Was das Modell schon angegeben hat, bleibt. Wirft nie (ohne Ablauf/Bereich: Eingabe unverändert).
 */
export async function ablaufKarteGegenprobe(input: Record<string, unknown>, person: string | null | undefined, bereich: AblaufBereich | null | undefined): Promise<Record<string, unknown>> {
  if (!person || (bereich !== 'business' && bereich !== 'privat')) return input;
  try {
    const { ablaeufeLesen } = await import('@/lib/ablauf/server');
    const l = await ablaeufeLesen(person, bereich, { anzeige: false });
    if (!l.ok) return input;
    const a = typeof input.ablauf === 'string' ? l.laufend.find(x => x.id === input.ablauf) : l.laufend.length === 1 ? l.laufend[0] : undefined;
    const s = a?.schritte[a.stelle];
    if (!a || !s) return input;
    return { ...input, ablauf: a.id, ...(typeof input.schritt === 'string' ? {} : { schritt: s.id }) };
  } catch { return input; }
}

// ── ablauf_lage ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function ablaufLageLauf(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const bereich = bereichVon(kontext);
  if (!bereich) return fehlschlag('sperre', KEIN_BEREICH);
  const { ablaeufeLesen, ablaufLageText } = await import('@/lib/ablauf/server');
  const l = await ablaeufeLesen(person, bereich, { anzeige: false });
  if (!l.ok) return fehlschlag(klasseAusStatus(l.status), `Nicht ausgeführt: ${l.fehler}`);
  const arten = artenImBereich(bereich).map(a => `${a.art} („${a.titel}“)`).join(' · ') || '—';
  if (!l.laufend.length) return erfolg(`Abläufe in ${BEREICH_NAME[bereich]}: keiner läuft · ${l.beendet.length + l.weitereBeendet} beendet. Mögliche Arten: ${arten}.`);
  const wunsch = typeof input.ablauf === 'string' ? input.ablauf : '';
  const a = wunsch ? l.laufend.find(x => x.id === wunsch) : l.laufend[0];
  if (!a) return fehlschlag('nicht_gefunden', `Nicht gefunden: Diesen laufenden Ablauf gibt es in ${BEREICH_NAME[bereich]} nicht — laufend: ${l.laufend.map(x => x.id).join(' · ')}.`);
  const weitere = l.laufend.filter(x => x.id !== a.id);
  const kopf = `Abläufe in ${BEREICH_NAME[bereich]}: ${l.laufend.length} laufend · ${ablaufKopf(a)}${weitere.length ? ` · weitere: ${weitere.map(x => `${x.id} (${x.art})`).join(', ')}` : ''}`;
  const lage = await ablaufLageText(person, bereich, a, typeof input.teil === 'number' ? input.teil : undefined);
  if (!lage.ok) return fehlschlag(klasseAusStatus(lage.status), `${kopf}\n${schritteText(a)}\nDer aktuelle Schritt ist gerade nicht lesbar: ${lage.fehler}`);
  return erfolg(`${kopf}\n${schritteText(a)}${lage.text ? `\n${lage.text}` : ''}`, { ablauf: a.id });
}

// ── Verdrahtung (Spread in werkzeuge.ts · register.ts · werkzeug-defs.ts) ───────────────────────────────────────────────

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;

// Gruppe „ablauf“ (Bereich beide): der Bereich kommt aus der Sicht bzw. dem Gespräch — der Kern filtert strikt (Bestände je Bereich getrennt).
export const ABLAUF_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  [ABLAUF_STARTEN]: { gruppe: 'ablauf', lauf: ablaufStartenLauf },
  [ABLAUF_WEITER]: { gruppe: 'ablauf', lauf: ablaufWeiterLauf },
  [ABLAUF_LAGE]: { gruppe: 'ablauf', lauf: ablaufLageLauf },
};

const kurz = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** Titel der Karte je Aktion (Vorschau im Freigabe-Stapel) — jede Aktion aus dem Schema hat einen eigenen, ehrlichen Titel. */
export const AKTION_TITEL: Readonly<Record<string, string>> = {
  ergebnis: 'Ergebnis festhalten', ueberspringen: 'Schritt überspringen', abschliessen: 'abschließen', abbrechen: 'abbrechen',
  mahnen: 'Mahnung vorschlagen', bezahlt: 'Zahlungseingang vorschlagen', stellen: 'Rechnung stellen vorschlagen', erledigt: 'Schritt erledigt',
  erledigen: 'Follow-up erledigen', verschieben: 'verschieben', entwurf: 'Entwurf vorbereiten', naechster: 'nächsten Schritt setzen', stufe: 'Deal-Stufe ändern',
  parken: 'parken', setze: 'Antworten festhalten', uebernehmen: 'Lead übernehmen', raus: 'Lead raus (Kein Fit)', zeigen: 'Karte zeigen', starten: 'starten',
  festlegen: 'Top 3 festlegen', spaeter: 'später', aufgabe: 'Aufgabe anlegen', antworten: 'Antwort vorbereiten',
};

// Alle drei frei: lesen bzw. interne Handgriffe im eigenen Gespräch. Was ein Ja braucht (Werbesperre, alles nach fremdem Text), wird Karte —
// in der Art bzw. in der Hülle (`wirkungsEntscheid`), nie hier gelockert.
export const ABLAUF_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>, person?: string) => Promise<Vorschau> }> = {
  [ABLAUF_STARTEN]: { gruppe: 'ablauf', risiko: 'frei', vorschau: async i => ({ titel: 'Ablauf starten', nachher: kurz(i.art, 40) }) },
  [ABLAUF_WEITER]: {
    gruppe: 'ablauf', risiko: 'frei',
    vorschau: async i => ({
      titel: `Ablauf · ${AKTION_TITEL[String(i.aktion ?? '')] ?? `Schritt: ${kurz(i.aktion, 20) || 'unbekannt'}`}`,
      nachher: [
        i.ergebnis ? `Ergebnis „${kurz(i.ergebnis, 20)}“` : '', i.stufe ? `Stufe ${kurz(i.stufe, 20)}` : '',
        i.naechster && typeof i.naechster === 'object' ? `nächster Schritt am ${kurz((i.naechster as { datum?: unknown }).datum, 10)}` : '',
        i.faellig ? `neu fällig ${kurz(i.faellig, 10)}` : '', i.wiedervorlage ? `Wiedervorlage ${kurz(i.wiedervorlage, 10)}` : '',
        i.kontakt ? `Kontakt ${kurz(i.kontakt, 80)}` : '', i.followup ? `Follow-up ${kurz(i.followup, 80)}` : '', i.deal ? `Deal ${kurz(i.deal, 80)}` : '', i.lead ? `Lead ${kurz(i.lead, 80)}` : '',
        i.ablauf ? `Ablauf ${kurz(i.ablauf, 64)}` : 'laufender Ablauf',
      ].filter(Boolean).join(' · '),
    }),
  },
  [ABLAUF_LAGE]: { gruppe: 'ablauf', risiko: 'frei', vorschau: async i => ({ titel: 'Ablauf ansehen', nachher: i.ablauf ? kurz(i.ablauf, 64) : 'laufende Abläufe' }) },
};

const ARTEN_TEXT = ABLAUF_ARTEN.map(a => `„${a.art}“ (${a.titel}, nur in der Sicht ${BEREICH_NAME[a.bereich]}): ${a.beschreibung}`).join(' ');

export const ABLAUF_WERKZEUG_DEFS = [
  {
    name: ABLAUF_STARTEN,
    description: `Startet einen geführten ABLAUF für die Person: eine Liste von Schritten, die ihr nacheinander durchgeht — die Oberfläche zeigt jeden Schritt in der Schritt-Leiste und öffnet den Datensatz dazu. Arten: ${ARTEN_TEXT} Nutze das, wenn die Person einen solchen Ablauf beginnen will. Vertrieb: „anrufen, telefonieren, Power Hour, wer ist heute dran“ → power-hour; „Follow-ups, nachfassen, was ist überfällig“ → followup-runde; „Pipeline, Deals durchgehen, Forecast-Pflege“ → pipeline-review; „neue Leads, qualifizieren, Leads prüfen“ → qualifizierung-runde. Läuft schon ein Ablauf derselben Art, sagt die Antwort das — mach dann dort mit ablauf_weiter weiter statt neu zu starten. Der Bereich (Privat/Business) ist der des Gesprächs — du wählst ihn nicht; passt die Art nicht zur Sicht, sag der Person, dass sie oben umschalten kann. Die Antwort nennt die Kennung des Ablaufs und die Schritte (nur Kennungen).`,
    input_schema: {
      type: 'object',
      properties: {
        art: { type: 'string', enum: ABLAUF_ARTEN.map(a => a.art), description: 'Art des Ablaufs' },
        // Durchspielen 18.12.: die Grenzen je Art prüft die Art selbst (Power Hour ${PH.kartenMin}–${PH.kartenMax}, Follow-up-Runde/Pipeline 1–40, Qualifizierung 1–30) —
        // das Schema ließ vorher nur 3–30 zu, so konnte Manni „nur die zwei dringendsten Follow-ups“ nicht starten.
        anzahl: { type: 'integer', minimum: 1, maximum: 40, description: `Wie viele Einträge: Power Hour Karten (${PH.kartenMin}–${PH.kartenMax}, Vorgabe ${PH.karten}) · followup-runde Follow-ups (1–40, Vorgabe 15) · pipeline-review Deals (1–40, Vorgabe 15) · qualifizierung-runde Leads (1–30, Vorgabe 10)` },
        // 18.12. (A5a, Planung): Woche bzw. Horizont der Planungs-Abläufe.
        woche: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Nur woche-planen/woche-privat: ein Tag der Woche (JJJJ-MM-TT), Vorgabe diese Woche' },
        horizont: { type: 'string', enum: ['monat', 'quartal'], description: 'Nur ziele-review(-privat): Monat oder Quartal (Vorgabe Quartal)' },
        // 18.12. (A4, Lieferung und Prozesse): mandat-start · prozess-vorbereiten.
        mandat: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$', description: 'Nur mandat-start: Kennung des Mandats (aus mandate_lage/lieferung_lage)' },
        vorlage: { type: 'string', pattern: '^(fp|pz)-[A-Za-z0-9_-]{2,90}$', description: 'Nur mandat-start: Vorlage der Lieferung (fp-…/pz-…); weglassen = die vorgeschlagene' },
        prozess: { type: 'string', pattern: '^pz-[a-z0-9-]{4,80}$', description: 'Nur prozess-vorbereiten: Kennung des Prozesses (aus prozess_ansehen)' },
        // 18.12. (A3, Events): event-vorbereiten · event-nachbereiten.
        event: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9:_-]{0,79}$', description: 'Nur event-vorbereiten/event-nachbereiten: Kennung des Events (event=… aus netzwerk_lage); weglassen = das nächste anstehende bzw. das jüngste mit Offenem' },
        // 19.12.: termin-vorbereiten für EINEN Termin („Bereite den Termin mit … vor“).
        termin: { type: 'string', minLength: 1, maxLength: 300, description: 'Nur termin-vorbereiten: Kennung EINES eigenen Business-Termins (aus termine_lesen); weglassen = alle der nächsten 7 Tage mit Bezug' },
      },
      required: ['art'],
      additionalProperties: false,
    },
  },
  {
    name: ABLAUF_WEITER,
    description: `Macht den nächsten Zug im laufenden ABLAUF der Person — immer am AKTUELLEN Schritt. aktion „ergebnis“: hält fest, was die Person dir zum aktuellen Schritt sagt (Power Hour: „ergebnis“ = gespraech · termin · rueckruf · mailbox · nicht_erreicht · kein_bedarf · sperre; nach gespraech, termin, rueckruf gehört „naechster“ mit Text und Datum dazu — frag danach, erfinde nichts; „notiz“ in den Worten der Person). aktion „ueberspringen“: der Schritt bleibt ohne Ergebnis. aktion „abschliessen“: beendet den Ablauf und schreibt sein Ergebnis (Power Hour: die Sitzung; „gelernt“ optional). aktion „abbrechen“: beendet ohne Abschluss. Nach „abschliessen“ nennt die Antwort die Bilanz (Ziel erreicht oder nicht) und Vorschläge für morgen — gib beides ehrlich und knapp weiter, beschönige nichts. Halte NUR fest, was die Person gesagt hat. Eine Werbesperre („sperre“) wird nur als Karte zum Ja vorgeschlagen — sag das dann so. Ohne „ablauf“ gilt der eine laufende Ablauf. Gib in „schritt“ immer die Kennung des aktuellen Schritts mit (Gegenprobe — sonst trifft eine Wiederholung den nächsten Eintrag; dieselbe Eingabe ohne „schritt“ gleich noch einmal lehnt der Kern ab). Die Antwort nennt den neuen Stand. Finanz-Abläufe (18.12., A2): forderungs-lauf — „mahnen“ (nächste Mahnstufe) bzw. „bezahlt“ (optional „am“) legen NUR eine Karte zum Ja; rechnungs-lauf — „stellen“ legt NUR eine Karte zum Ja; nach dem Ja der Person „erledigt“ (prüft den Bestand); monatsabschluss — „erledigt“ je Punkt. Sag bei einer Karte nie, es sei gemahnt, verbucht oder gestellt. „rechnung“ = Gegenprobe der Kennung der aktuellen Rechnung. Vertriebs-Runden (18.12., A1): followup-runde — „erledigen“ (ergebnis, notiz, naechster; nach gespraech · termin · rueckruf und am Deal ist naechster Pflicht), „verschieben“ (faellig), „entwurf“ (text, kanal, betreff — nur Text zum Kopieren als Karte, das Follow-up bleibt offen); pipeline-review — „naechster“ (naechster), „stufe“ (stufe; offene Stufe braucht naechster, verloren braucht grund), „parken“ (grund, wiedervorlage); qualifizierung-runde — „setze“ (stufen, geprueft), „uebernehmen“, „parken“ (wiedervorlage, grund_art, grund) und „raus“ (grund_art, grund) — parken/raus immer nur als Karte zum Ja. Frag nach fehlenden Angaben, erfinde keine. Privat-Abläufe (18.12., A7): tages-check-in — je Routine „erledigt“ (hakt ab) oder „ueberspringen“, „Wie geht es dir?“ mit „ergebnis“ + stimmung/energie, „Dankbar“ mit „ergebnis“ + notiz, „abschliessen“ schreibt ins eigene Journal; wochen-rueckblick-privat — Ansichts-Schritte „erledigt“, „Was lief gut?“/„Vorsatz“ mit „ergebnis“ + notiz, „abschliessen“ schreibt Journal und private Aufgabe. Kein Rat, keine Deutung. Heute & Inbox (18.12., A5b): tag-starten(-privat) — „erledigt“ je Ansichts-Schritt, im Schritt Top 3 „festlegen“ (aufgaben) oder „uebernehmen“; inbox-durchgang(-privat) — je Gespräch „erledigt“ (archivieren), „spaeter“ (bis), „aufgabe“ (faellig), „antworten“ (hinweis — nur Karte, nie gesendet) oder „ueberspringen“. Unternehmen & Freigaben (18.12., A6): fristen-durchgang — „erledigt“ (optional „am“) vermerkt die aktuelle Pflicht als erledigt, „ueberspringen“, „abschliessen“ zählt nach (keine Rechtsberatung); freigaben-durchgang — „zeigen“ legt die aktuelle Karte zum Klick auf die Bühne, „erledigt“ sieht nach, ob die Person entschieden hat, „ueberspringen“ — freigeben oder ablehnen kannst du NIE, das ist der Klick der Person. Lieferung & Prozesse (18.12., A4): lieferwoche — „erledigt“ hakt den nächsten Lieferschritt ab (nur reines Abhaken, aus dem Gespräch nur als Karte zum Ja; Entscheidungen/Nachrichten gehen auf der Bühne), „ueberspringen“, „abschliessen“ zählt nach; mandat-start — „starten“ legt die Lieferung an (Karte zum Ja), danach je Onboarding-Punkt „erledigt“ (nur nachgesehen — das Onboarding wird im Fall erledigt, nie von dir abgehakt); prozess-vorbereiten — je Schritt „erledigt“ oder „ergebnis“ + notiz, am Ende „starten“ (Karte zum Ja). Sag bei einer Karte nie, es sei abgehakt, angelegt oder gestartet. Marketing & Events (18.12., A3): netzwerk-runde — „ergebnis“ (ergebnis, notiz, naechster), „verschieben“ (faellig: wann melden; optional notiz), „entwurf“ (text, kanal, betreff — nur Karte); event-vorbereiten — je Checklisten-Punkt „erledigt“ (punkt = Gegenprobe), „entwurf“ (kontakt, text — Einladung nur als Karte), am Schritt „Gäste & Einladung“ „erledigt“ = weiter; event-nachbereiten — je Gast „ergebnis“ (gespraech · termin · kein_bedarf, optional naechster → Follow-up), „verschieben“ (faellig), „entwurf“ (Danke als Karte), „abschliessen“ optional mit „gelernt“ (eigene Notiz ans Event). Vertriebs-Runden 2 (22.12.): termine-nachbereiten — „ergebnis“ (nach gespraech/termin mit naechster); angebote-runde — „verschieben“ (faellig), „entwurf“ (Nachfass-Text als Karte), „raus“ (grund; außerhalb der Sitzung nur Karte); empfehlung-runde — „entwurf“ (Empfehlungs-Bitte als Karte), „erledigt“; wiedervorlage-runde — „setze“ (zurück auf kontaktiert), „entwurf“, „parken“ (wiedervorlage, grund; nur Karte); linkedin-runde — „erledigen“ (hakt das LinkedIn-Follow-up ab; Profil öffnen über extern_oeffnen). Versendet wird nie etwas.`,
    input_schema: {
      type: 'object',
      properties: {
        ablauf: { type: 'string', pattern: '^ab-[a-z0-9-]{8,60}$', description: 'Kennung des Ablaufs (ab-…); weglassen, wenn genau einer läuft' },
        // Gegenprüfung 18.12. (Befunde 2 und 4): Gegenprobe des Schritts — der Kern lehnt einen Zug für einen anderen als den aktuellen Schritt ab (409).
        schritt: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9:_.-]{0,119}$', description: 'Gegenprobe: Kennung des AKTUELLEN Schritts (z. B. k3, aus der letzten Antwort „aktuell Schritt n (…)“) — gib sie immer mit; gehört der Zug zu einem anderen Schritt, wird nichts ausgeführt' },
        aktion: { type: 'string', enum: ['ergebnis', 'ueberspringen', 'abschliessen', 'abbrechen', 'mahnen', 'bezahlt', 'stellen', 'erledigt', 'erledigen', 'verschieben', 'entwurf', 'naechster', 'stufe', 'parken', 'setze', 'uebernehmen', 'raus', 'zeigen', 'starten', 'festlegen', 'spaeter', 'aufgabe', 'antworten'], description: 'Was am aktuellen Schritt geschieht (festlegen · uebernehmen im Tag starten = Top 3; spaeter · aufgabe · antworten nur im Inbox-Durchgang — antworten legt nur eine Antwort-Karte; starten nur in mandat-start/prozess-vorbereiten — legt aus dem Gespräch nur eine Karte zum Ja; mahnen · bezahlt · stellen · erledigt nur in den Finanz-Abläufen; erledigen · verschieben · entwurf · naechster · stufe · parken · setze · uebernehmen · raus nur in den Vertriebs-Runden; zeigen nur im Freigaben-Durchgang — legt die Karte zum Klick vor, entscheidet nie; erledigt im Fristen-Durchgang = Pflicht als erledigt vermerken, im Freigaben-Durchgang = nachsehen, ob die Person entschieden hat)' },
        ergebnis: { type: 'string', enum: [...ERGEBNISSE], description: 'Power Hour/Netzwerk-Runde bei aktion ergebnis bzw. Follow-up-Runde bei erledigen: das Ergebnis des Kontakts (gespraech · termin · rueckruf brauchen naechster)' },
        notiz: { type: 'string', maxLength: PH.notizZeichen, description: 'Kurze Notiz in den Worten der Person (kein Text aus Mails oder Akten)' },
        naechster: {
          type: 'object',
          properties: {
            text: { type: 'string', minLength: 1, maxLength: PH.naechsterZeichen, description: 'Der nächste Schritt' },
            datum: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Wann (JJJJ-MM-TT)' },
            // 19.12. (Paket „Kette“): nur die Power Hour wertet sie aus — mit Uhrzeit steht zusätzlich ein Follow-up mit Uhrzeit am Kontakt.
            uhrzeit: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', description: 'Power Hour, optional: Uhrzeit HH:MM (24 Stunden), wenn die Person eine nennt („Rückruf Dienstag um 14 Uhr“ → 14:00)' },
          },
          required: ['text', 'datum'],
          additionalProperties: false,
          description: 'Nächster Schritt mit Datum — Pflicht nach gespraech, termin, rueckruf',
        },
        art: { type: 'string', enum: ['anruf', 'gespraech', 'termin'], description: 'Wie der Kontakt stattfand (Vorgabe: aus Ergebnis und Kanal)' },
        anlass: { type: 'string', maxLength: PH.anlassZeichen, description: 'Konkreter Anlass des Anrufs, wenn die Person ihn nennt' },
        kontakt: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{1,79}$', description: 'Gegenprobe: Kennung des Kontakts der aktuellen Karte' },
        gelernt: { type: 'string', maxLength: PH.gelerntZeichen, description: 'Nur bei abschliessen: was die Person aus der Runde mitnimmt' },
        // 18.12. (A2, Finanz-Abläufe): Gegenprobe der Rechnung und Tag des Zahlungseingangs.
        rechnung: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$', description: 'Nur Finanz-Abläufe: Gegenprobe — Kennung der aktuellen Rechnung' },
        am: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Nur bei bezahlt: Tag des Zahlungseingangs (JJJJ-MM-TT), Vorgabe heute; im Fristen-Durchgang bei erledigt: erledigt am (höchstens heute)' },
        // 18.12. (A7, Privat-Abläufe): Befinden im Tages-Check-in — nur was die Person sagt.
        stimmung: { type: 'integer', minimum: 1, maximum: 5, description: 'Nur tages-check-in (Schritt „Wie geht es dir?“): Stimmung 1–5' },
        energie: { type: 'integer', minimum: 1, maximum: 5, description: 'Nur tages-check-in (Schritt „Wie geht es dir?“): Energie 1–5' },
        // 18.12. (A1, Vertriebs-Runden followup-runde · pipeline-review · qualifizierung-runde): Gegenproben und eigene Angaben der Person.
        followup: { type: 'string', pattern: '^[a-z0-9][a-z0-9:_-]{1,119}$', description: 'Nur Follow-up-Runde: Gegenprobe — Kennung des aktuellen Follow-ups' },
        deal: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{1,79}$', description: 'Nur Pipeline-Review: Gegenprobe — Kennung des aktuellen Deals' },
        lead: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{1,79}$', description: 'Nur Qualifizierungsrunde: Gegenprobe — Kennung des aktuellen Leads (f-… oder c-…)' },
        faellig: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Nur verschieben (Follow-up-Runde): neuer Tag, ab heute · im Inbox-Durchgang bei aufgabe: Fälligkeit der neuen Aufgabe' },
        stufe: { type: 'string', maxLength: 20, description: 'Nur stufe (Pipeline-Review): neue Deal-Stufe (z. B. bedarf, diagnose, angebot, abschluss, gewonnen, verloren, geparkt)' },
        grund: { type: 'string', maxLength: 300, description: 'Grund in den Worten der Person — Pflicht bei verloren und parken' },
        wiedervorlage: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Nur parken: Tag der Wiedervorlage (ab heute)' },
        grund_art: { type: 'string', maxLength: 40, description: 'Nur parken/raus (Qualifizierungsrunde): Grund-Art aus der Liste der Markttraktion' },
        stufen: { type: 'object', additionalProperties: { type: ['string', 'null'], maxLength: 60 }, description: 'Nur setze (Qualifizierungsrunde): Frage-Kennung → Stufen-Kennung der Sales-Einstellungen (aus ablauf_lage)' },
        geprueft: { type: 'boolean', description: 'Nur setze: der Lead ist fertig geprüft (Ruhe bis zur Wiedervorlage)' },
        kanal: { type: 'string', enum: ['mail', 'linkedin'], description: 'Nur entwurf: Kanal des Nachfass-Texts' },
        text: { type: 'string', maxLength: 3000, description: 'Nur entwurf: der Nachfass-Text (wird nur als Karte zum Kopieren abgelegt, nie versendet)' },
        betreff: { type: 'string', maxLength: 160, description: 'Nur entwurf: Betreff' },
        // 18.12. (A5a, Ziele-Review): die Zahl der Person — gilt erst nach dem Ja an der Karte.
        fortschritt: { type: 'integer', minimum: 0, maximum: 100, description: 'Nur ziele-review(-privat) bei ergebnis: neuer Fortschritt des aktuellen Ziels in Prozent (nur als Karte zum Ja)' },
        // 18.12. (A5b): tag-starten(-privat) · inbox-durchgang(-privat).
        aufgaben: { type: 'array', items: { type: 'string', maxLength: 120 }, minItems: 1, maxItems: 3, description: 'Nur tag-starten bei festlegen: eine bis drei Aufgaben-Kennungen für die Top 3 (aus ablauf_lage)' },
        gespraech: { type: 'string', pattern: '^ig-[0-9a-f]{16}$', description: 'Nur inbox-durchgang: Gegenprobe — Kennung des aktuellen Gesprächs (ig-…)' },
        bis: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Nur inbox-durchgang bei spaeter: Tag der Wiedervorlage (ab morgen)' },
        hinweis: { type: 'string', maxLength: 500, description: 'Nur inbox-durchgang bei antworten: was die Antwort sagen soll, in den Worten der Person' },
        // 18.12. (A3): Gegenprobe des Checklisten-Punkts in event-vorbereiten.
        punkt: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9-]{0,39}$', description: 'Nur event-vorbereiten: Gegenprobe — Kennung des aktuellen Checklisten-Punkts (aus ablauf_lage)' },
        // 18.12. (A4): Gegenproben in lieferwoche · mandat-start · prozess-vorbereiten.
        mandat: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$', description: 'Nur lieferwoche/mandat-start: Gegenprobe — Kennung des aktuellen Mandats' },
        prozess: { type: 'string', pattern: '^pz-[a-z0-9-]{4,80}$', description: 'Nur prozess-vorbereiten: Gegenprobe — Kennung des Prozesses' },
      },
      required: ['aktion'],
      additionalProperties: false,
    },
  },
  {
    name: ABLAUF_LAGE,
    description: 'Liest die laufenden ABLÄUFE der Person im aktuellen Bereich: Kennung, Art, die Schritte mit Zustand — und zum aktuellen Schritt die selbst gerechneten Angaben (Kennungen, Kategorie, Punkte, Kanal-Farben, Stufe, Fälligkeit, Zähler, Restzeit) — NIE Namen, Notizen oder Text Dritter; die sieht die Person auf der Bühne. Nutze das, bevor du die Person durch den nächsten Schritt führst oder wenn sie fragt, wo ihr steht. Brauchst du Inhalte einer Power-Hour-Karte (Gründe, Leitfaden, Telefon, Mail), lies sie mit sales_lage und kontakt — danach wird jedes Ergebnis nur noch als Karte vorgeschlagen.',
    input_schema: {
      type: 'object',
      properties: {
        ablauf: { type: 'string', pattern: '^ab-[a-z0-9-]{8,60}$', description: 'Kennung des Ablaufs (ab-…); weglassen für den zuletzt bewegten' },
        teil: { type: 'integer', minimum: 1, maximum: 40, description: 'Teil der Angaben zum aktuellen Schritt, wenn sie lang sind (Vorgabe 1)' },
      },
      required: [],
      additionalProperties: false,
    },
  },
];
