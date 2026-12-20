// ─── Ablauf-Art „Follow-up-Runde“ (18.12., Vision Control, Paket A1 „Vertrieb komplett“) — Bereich Business ────────────────────────────────
// „Geh mit mir die Follow-ups durch“: die fälligen und überfälligen Follow-ups der Person (dieselbe Rechnung wie GET /api/crm/followup: `faellige`),
// gelesen NUR über `crmSicht` (Art. 18 fehlt ganz, private Notizen nur die eigenen). Start friert je Follow-up nur Kennungen + Art/Fälligkeit/Gruppe
// ein; je Follow-up ein Schritt mit `ziel` (Deal bzw. Kontakt), am Ende „Abschluss“ mit Bilanz (nur Zahlen).
//   erledigen    POST /api/crm/followup `erledigen` über `innen()` (dieselben Regeln wie der Haken der Seite: Deal-Regel „Als Nächstes“, Art. 18, Aufgabe).
//                Ergebnis „sperre“ (Werbesperre) und alles nach fremdem Text → nur als Karte (Schritt `wartet_ja`).
//   verschieben  POST `verschieben` mit neuem Tag (nie in die Vergangenheit).
//   entwurf      Nachfass-Text als Karte (crm_vorschlag `nachricht_entwurf`: Werbesperre/Kanal-Ampel geprüft, nur zum Kopieren — nichts wird versendet);
//                der Schritt läuft weiter (erledigen/verschieben folgt).
//   ueberspringen · abschliessen (schreibt nichts — die Wirkungen stehen schon in der Markttraktion).
// Antworten an Manni tragen nur Kennungen, Zahlen und Zustände — kein Follow-up-Text, kein Name.

import { ERGEBNISSE, anzeigename, type Ergebnis } from '@/lib/make-one/crm';
import { MIT_NAECHSTEM } from './power-hour';
import type { Faellig } from '@/lib/crm/followup';
import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';

export const FOLLOWUP_RUNDE_ART = 'followup-runde';
export const FR = { anzahl: 15, anzahlMin: 1, anzahlMax: 40, notizZeichen: 600, naechsterZeichen: 300, entwurfZeichen: 3000, betreffZeichen: 160, abschluss: 'abschluss' } as const;
export const FOLLOWUP_RUNDE_AKTIONEN = ['erledigen', 'verschieben', 'entwurf', 'ueberspringen', 'abschliessen'] as const;
const TAG = /^\d{4}-\d{2}-\d{2}$/;

/** Ein eingefrorenes Follow-up: nur Kennungen, Art, Fälligkeit, Gruppe — und im Lauf, was damit geschah. */
export interface FrEintrag { id: string; kontaktId?: string; art: string; faellig: string; gruppe: string; bezugArt?: string; bezugId?: string; ergebnis?: 'erledigt' | 'verschoben'; entwurf?: number; /** Fiel weg (gelöscht, abgesagt, Art. 18) — steht nicht mehr für morgen an. */ entfallen?: boolean }
export interface FrDaten { datum: string; eintraege: FrEintrag[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

export function frDaten(a: Pick<Ablauf, 'daten'>): FrDaten {
  const d = a.daten as Partial<FrDaten>;
  return { datum: typeof d.datum === 'string' ? d.datum : '', eintraege: Array.isArray(d.eintraege) ? (d.eintraege as FrEintrag[]).filter(x => x && typeof x.id === 'string') : [] };
}

/**
 * Welche Follow-ups in die Runde gehören (rein): der Person zugeordnet, heute oder überfällig, nie ein eingeschränkter Kontakt.
 * Reihenfolge wie ein Vertriebsleiter sie will: am längsten überfällig zuerst; bei gleichem Verzug die am Deal (dort hängt Umsatz) vor den übrigen.
 */
export function rundeAus(liste: readonly Faellig[], person: string, eingeschraenkt: ReadonlySet<string>, n: number): Faellig[] {
  const amDeal = (f: Faellig) => (f.bezug?.art === 'chance' ? 0 : 1);
  return liste
    .filter(f => (f.zustaendig === person || f.zustaendig === 'beide') && (f.gruppe === 'ueberfaellig' || f.gruppe === 'heute') && !(f.kontaktId && eingeschraenkt.has(f.kontaktId)))
    .sort((a, b) => b.tageUeber - a.tageUeber || amDeal(a) - amDeal(b) || a.faellig.localeCompare(b.faellig) || a.id.localeCompare(b.id))
    // Je Person nur EIN Eintrag (der dringendste): niemand wird in einer Runde zweimal angerufen — z. B. Follow-up UND überfälliger nächster Schritt.
    .filter((f, _, alle) => !f.kontaktId || alle.find(x => x.kontaktId === f.kontaktId) === f)
    .slice(0, n);
}

/** Bilanz der Runde (rein; nur Zahlen und Follow-up-Kennungen) — mit dem, was für morgen bleibt. */
export interface FrBilanz { followups: number; erledigt: number; verschoben: number; offen: number; entwuerfe: number; morgen: { zuerst: string[]; nochUeberfaellig: number } }
export function frBilanz(d: Pick<FrDaten, 'eintraege'>, nochUeberfaellig: number): FrBilanz {
  const n = (x: string) => d.eintraege.filter(y => y.ergebnis === x).length;
  const offen = d.eintraege.filter(y => !y.ergebnis && !y.entfallen).map(y => y.id);
  return { followups: d.eintraege.length, erledigt: n('erledigt'), verschoben: n('verschoben'), offen: offen.length, entwuerfe: d.eintraege.reduce((s, y) => s + (y.entwurf ?? 0), 0), morgen: { zuerst: offen, nochUeberfaellig } };
}
export function frBilanzText(b: FrBilanz): string {
  const morgen = [b.morgen.zuerst.length && `zuerst die ${b.morgen.zuerst.length} offen gebliebenen (${b.morgen.zuerst.join(', ')})`, b.morgen.nochUeberfaellig && `danach noch ${b.morgen.nochUeberfaellig} weitere überfällige außerhalb dieser Runde`].filter(Boolean);
  return `Bilanz: ${b.followups} Follow-ups — ${b.erledigt} erledigt, ${b.verschoben} verschoben, ${b.offen} offen geblieben; ${b.entwuerfe} Entwürfe als Karte.${morgen.length ? ` Für morgen: ${morgen.join('; ')}.` : ' Für morgen: nichts Überfälliges mehr.'}`;
}

/** Wohin die Bühne je Schritt geht: Deal, wenn das Follow-up an einem Deal hängt, sonst der Kontakt, sonst die Firma. */
export function zielVon(e: Pick<FrEintrag, 'kontaktId' | 'bezugArt' | 'bezugId'>): AblaufSchritt['ziel'] | undefined {
  if (e.bezugArt === 'chance' && e.bezugId) return { seite: 'deal', kennung: e.bezugId };
  if (e.kontaktId) return { seite: 'kontakt', kennung: e.kontaktId };
  if (e.bezugArt === 'firma' && e.bezugId) return { seite: 'firma', kennung: e.bezugId };
  return undefined;
}

async function sicht(person: string) {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  return crmSicht(person);
}
async function faelligeFuer(s: NonNullable<Awaited<ReturnType<typeof sicht>>>): Promise<Faellig[]> {
  const { faellige } = await import('@/lib/crm/followup');
  const firmaGesperrt = await (async () => { try { return await (await import('@/lib/crm/betrieb-sperre')).betriebSperrPrueferLaden(s.crm.firmen); } catch { return undefined; } })();
  return faellige(s.kontakte, s.crm, s.heute, { wertelisten: s.crm.wertelisten, ...(firmaGesperrt ? { firmaGesperrt } : {}) });
}
const KEIN_CRM = 'Die Follow-up-Runde gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.';

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const roh = start.eingabe.anzahl;
  if (roh !== undefined && roh !== null && (!Number.isInteger(roh) || Number(roh) < FR.anzahlMin || Number(roh) > FR.anzahlMax)) return nein(400, `anzahl ist eine ganze Zahl von ${FR.anzahlMin} bis ${FR.anzahlMax}.`);
  const s = await sicht(start.person);
  if (!s) return nein(403, KEIN_CRM);
  const runde = rundeAus(await faelligeFuer(s), start.person, s.eingeschraenkt, typeof roh === 'number' ? roh : FR.anzahl);
  if (!runde.length) return nichtsZuTun('Heute ist kein Follow-up fällig oder überfällig — nichts gestartet.');
  const eintraege: FrEintrag[] = runde.map(f => ({
    id: f.id, art: f.art, faellig: f.faellig, gruppe: f.gruppe,
    ...(f.kontaktId ? { kontaktId: f.kontaktId } : {}), ...(f.bezug?.art ? { bezugArt: f.bezug.art } : {}), ...(f.bezug?.id ? { bezugId: f.bezug.id } : {}),
  }));
  return {
    ok: true,
    schritte: [
      ...eintraege.map((e, i) => { const z = zielVon(e); return { id: `f${i + 1}`, titel: `Follow-up ${i + 1}`, zusatz: `${e.art} · fällig ${e.faellig}`, ...(z ? { ziel: z } : {}) }; }),
      { id: FR.abschluss, titel: 'Abschluss', zusatz: 'Follow-up-Runde abschließen' },
    ],
    daten: { datum: start.heute, eintraege } as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const s = await sicht(k.person);
  if (!s) return a.schritte;
  const d = frDaten(a);
  return a.schritte.map((x, i) => {
    const e = d.eintraege[i];
    if (!e || x.id === FR.abschluss) return x;
    if (e.kontaktId && s.eingeschraenkt.has(e.kontaktId)) return { ...x, titel: 'Eingeschränkter Kontakt' };
    const kt = e.kontaktId ? s.kontakt(e.kontaktId) : undefined;
    const deal = e.bezugArt === 'chance' ? s.crm.chancen.find(c => c.id === e.bezugId) : undefined;
    return { ...x, titel: (kt ? anzeigename(kt) : deal?.titel ?? x.titel).slice(0, 120), zusatz: [`${e.art} · fällig ${e.faellig}`, deal && kt ? deal.titel : kt?.firma].filter(Boolean).join(' · ').slice(0, 200) };
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = frDaten(a);
  const i = a.stelle;
  const f = d.eintraege[i];
  const rest = Math.max(0, d.eintraege.length - i - 1);

  if (e.aktion === 'abschliessen') {
    // Was außerhalb dieser Runde noch überfällig ist (frisch gerechnet) — eine Nebenquelle, die den Abschluss nie umwirft.
    const inRunde = new Set(d.eintraege.map(y => y.id));
    const noch = await (async () => { try { const s = await sicht(k.person); return s ? rundeAus(await faelligeFuer(s), k.person, s.eingeschraenkt, FR.anzahlMax * 5).filter(y => y.gruppe === 'ueberfaellig' && !inRunde.has(y.id)).length : 0; } catch { return 0; } })();
    const b = frBilanz(d, noch);
    return { ok: true, fertig: true, abschlussSchritt: FR.abschluss, daten: { ...a.daten, bilanz: b } as Record<string, unknown>, meldung: `Follow-up-Runde abgeschlossen. ${frBilanzText(b)}` };
  }
  if (!f) return nein(409, 'Alle Follow-ups sind durch — jetzt nur noch „abschliessen“.');
  if (e.followup !== undefined && e.followup !== null && e.followup !== f.id) return nein(409, `Das aktuelle Follow-up ist ${f.id} (Schritt ${i + 1}) — nichts geändert.`);
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Follow-up ${i + 1} übersprungen — noch ${rest} offen.` };

  // Frisch prüfen: eingeschränkt (Art. 18) bzw. steht nicht mehr an → nichts tun, Schritt fällt heraus (ohne Namen).
  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  const entfallen = { ...d, eintraege: d.eintraege.map((x, j) => (j === i ? { ...x, entfallen: true } : x)) } as unknown as Record<string, unknown>;
  if (f.kontaktId && s.eingeschraenkt.has(f.kontaktId)) return { ok: true, schritt: 'uebersprungen', zusatz: 'Verarbeitung eingeschränkt (Art. 18)', daten: entfallen, meldung: `Follow-up ${i + 1} übersprungen: Verarbeitung eingeschränkt (Art. 18) — nichts geändert.` };
  // Inzwischen gelöscht (Kontakt bzw. Follow-up) oder abgesagt (z. B. Werbesperre): nichts tun, der Schritt fällt ohne Namen heraus — sonst hinge die Runde.
  const echt = f.id.startsWith('v:') ? undefined : s.crm.followups?.find(x => x.id === f.id);
  const weg = f.kontaktId && !s.kontakt(f.kontaktId) ? 'Kontakt gibt es nicht mehr' : !f.id.startsWith('v:') && !echt ? 'Follow-up gibt es nicht mehr' : echt?.status === 'abgesagt' ? 'Follow-up wurde abgesagt' : '';
  if (weg && e.aktion !== 'entwurf') return { ok: true, schritt: 'uebersprungen', zusatz: weg, daten: entfallen, meldung: `Follow-up ${i + 1} übersprungen: ${weg} — nichts geändert. Noch ${rest} offen.` };
  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');

  if (e.aktion === 'entwurf') {
    if (!f.kontaktId) return nein(409, 'Dieses Follow-up hängt an keiner Person — ein Entwurf braucht eine Person.');
    const t = typeof e.text === 'string' ? e.text.trim() : '';
    if (!t) return nein(400, 'entwurf braucht „text“ (den Nachfass-Text in den Worten, die die Person freigeben soll).');
    if (t.length > FR.entwurfZeichen) return nein(413, `Der Entwurf ist zu lang (höchstens ${FR.entwurfZeichen} Zeichen) — nichts vorbereitet.`);
    const betreff = text(e.betreff);
    if (betreff.length > FR.betreffZeichen) return nein(413, `Der Betreff ist zu lang (höchstens ${FR.betreffZeichen} Zeichen) — nichts vorbereitet.`);
    const { crmVorschlag } = await import('@/lib/manni/crm-vorschlag');
    const { istWerkzeugErgebnis } = await import('@/lib/werkzeuge/vertrag');
    const r = await crmVorschlag({ art: 'nachricht_entwurf', kontakt: f.kontaktId, kanal: e.kanal === 'linkedin' ? 'linkedin' : 'mail', text: t, ...(betreff ? { betreff } : {}) }, '', k.person, { sicht: 'business', zoe: { fremdGelesen: !!k.fremdGelesen } });
    const id = istWerkzeugErgebnis(r) ? r.vorschlagId : undefined;
    if (!id) return nein(409, `Kein Entwurf vorbereitet (Werbesperre, Kanal-Ampel rot oder Angabe fehlt — ${istWerkzeugErgebnis(r) ? r.klasse ?? 'eingabe' : 'eingabe'}). Die Gründe sieht die Person in der Akte.`);
    const daten = { ...d, eintraege: d.eintraege.map((x, j) => (j === i ? { ...x, entwurf: (x.entwurf ?? 0) + 1 } : x)) };
    // Der Schritt läuft weiter — der Entwurf ist nur Text zum Kopieren; erledigt/verschoben wird das Follow-up danach.
    return { ok: true, zusatz: 'Entwurf liegt als Karte', daten: daten as unknown as Record<string, unknown>, vorschlagId: id, meldung: `VORGESCHLAGEN, NICHT VERSENDET — Nachfass-Entwurf zu ${f.id} liegt als Karte ${id} im Freigabe-Stapel (nur Text zum Kopieren). Das Follow-up ist damit noch nicht erledigt.` };
  }

  if (e.aktion === 'verschieben') {
    const auf = String(e.faellig ?? '');
    if (!TAG.test(auf)) return nein(400, 'verschieben braucht „faellig“ (JJJJ-MM-TT).');
    if (auf < k.heute) return nein(400, 'Nicht in die Vergangenheit verschieben.');
    if (brauchtKarte(k)) return zugAlsKarte(k, {
      ablaufId: a.id, titel: 'Follow-up-Runde · verschieben', nachher: `Follow-up ${f.id}: neu fällig am ${auf}.`, eingabe: { aktion: 'verschieben', followup: f.id, faellig: auf },
      zusatz: 'Verschieben wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT GEÄNDERT — Follow-up ${f.id} auf ${auf} liegt als Karte ${v} im Freigabe-Stapel.`,
    });
    const r = await innen('/api/crm/followup', 'POST', { aktion: 'verschieben', id: f.id, faellig: auf }, k.person);
    if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht verschoben: ${innenFehler(r)}`);
    const daten = { ...d, eintraege: d.eintraege.map((x, j) => (j === i ? { ...x, ergebnis: 'verschoben' as const } : x)) };
    return { ok: true, schritt: 'fertig', zusatz: `verschoben auf ${auf}`, wirkt: true, daten: daten as unknown as Record<string, unknown>, meldung: `Verschoben — Follow-up ${f.id} jetzt fällig am ${auf}. Noch ${rest} offen.` };
  }

  if (e.aktion !== 'erledigen') return nein(400, 'Aktion unbekannt.');
  const ergebnis = e.ergebnis === undefined || e.ergebnis === null ? undefined : (e.ergebnis as Ergebnis);
  if (ergebnis !== undefined && !ERGEBNISSE.includes(ergebnis)) return nein(400, `ergebnis ist eines von: ${ERGEBNISSE.join(' · ')}.`);
  const notiz = text(e.notiz);
  if (notiz.length > FR.notizZeichen) return nein(413, `Die Notiz ist zu lang (höchstens ${FR.notizZeichen} Zeichen) — nichts festgehalten.`);
  const nRoh = (e.naechster && typeof e.naechster === 'object' ? e.naechster : null) as { text?: unknown; datum?: unknown } | null;
  const naechster = nRoh ? { text: text(nRoh.text), datum: String(nRoh.datum ?? '') } : null;
  if (naechster && (!naechster.text || !TAG.test(naechster.datum))) return nein(400, 'naechster braucht text und datum (JJJJ-MM-TT).');
  if (naechster && naechster.text.length > FR.naechsterZeichen) return nein(413, `Der nächste Schritt ist zu lang (höchstens ${FR.naechsterZeichen} Zeichen) — nichts festgehalten.`);
  if (naechster && naechster.datum < k.heute) return nein(400, 'Der nächste Schritt liegt in der Vergangenheit.');
  // Wie in der Power Hour (Notizvorlage): nach einem echten Gespräch, Termin oder Rückruf gehört der nächste Schritt dazu — sonst verläuft der Kontakt.
  if (ergebnis && MIT_NAECHSTEM.includes(ergebnis) && !naechster) return nein(400, 'Nach einem Gespräch, Termin oder Rückruf gehört der nächste Schritt dazu (naechster: text und datum) — frag die Person danach. Nichts erledigt.');
  // Werbesperre nur als Karte (wie die Power Hour); nach fremdem Text jedes Ergebnis.
  if (brauchtKarte(k, ergebnis === 'sperre')) return zugAlsKarte(k, {
    ablaufId: a.id, titel: `Follow-up-Runde · ${ergebnis === 'sperre' ? 'Werbesperre setzen' : 'erledigen'}`,
    nachher: ergebnis === 'sperre'
      ? `Follow-up ${f.id}: Ergebnis „Sperre“ — die Werbesperre wird gesetzt, offene werbliche Follow-ups werden abgesagt. Das lässt sich nur unter Datenschutz wieder aufheben.`
      : `Follow-up ${f.id} erledigt${ergebnis ? ` (Ergebnis „${ergebnis}“)` : ''}${naechster ? ` · nächster Schritt am ${naechster.datum}` : ''}${notiz ? ' · mit Notiz' : ''}.`,
    eingabe: { aktion: 'erledigen', followup: f.id, ...(ergebnis ? { ergebnis } : {}), ...(notiz ? { notiz } : {}), ...(naechster ? { naechster } : {}) },
    zusatz: ergebnis === 'sperre' ? 'Werbesperre wartet auf dein Ja' : 'Erledigen wartet auf dein Ja',
    // Werbesperre ist kaum umkehrbar: nur der Klick aus der eigenen Sitzung gibt sie frei (nie Kanal, nie Wort) — Gegenprüfung 18.12., Befund 1.
    ...(ergebnis === 'sperre' ? { rechte: 'loeschen' as const } : {}),
    meldung: v => `VORGESCHLAGEN, NICHT ERLEDIGT — Follow-up ${f.id} liegt als Karte ${v} im Freigabe-Stapel und wartet auf das Ja der Person.`,
  });
  // Schon erledigt (Wiederholung nach einem Abbruch, inzwischen von Hand)? Dann nichts doppelt.
  if (echt && echt.status === 'erledigt') {
    const daten = { ...d, eintraege: d.eintraege.map((x, j) => (j === i ? { ...x, ergebnis: 'erledigt' as const } : x)) };
    return { ok: true, schritt: 'fertig', zusatz: 'war schon erledigt', daten: daten as unknown as Record<string, unknown>, meldung: `Follow-up ${f.id} war schon erledigt — nichts doppelt. Noch ${rest} offen.` };
  }
  const r = await innen('/api/crm/followup', 'POST', { aktion: 'erledigen', id: f.id, ...(ergebnis ? { ergebnis } : {}), ...(notiz ? { notiz } : {}), ...(naechster ? { naechster: { text: naechster.text, faellig: naechster.datum } } : {}) }, k.person);
  if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht erledigt: ${innenFehler(r)}`);
  const daten = { ...d, eintraege: d.eintraege.map((x, j) => (j === i ? { ...x, ergebnis: 'erledigt' as const } : x)) };
  return { ok: true, schritt: 'fertig', zusatz: ergebnis ? `erledigt · ${ergebnis}` : 'erledigt', wirkt: true, daten: daten as unknown as Record<string, unknown>, meldung: `Erledigt — Follow-up ${f.id}${naechster ? `, nächstes am ${naechster.datum}` : ''}. Noch ${rest} offen.` };
}

/** Lage für Manni — nur selbst gerechnete Angaben (Kennungen, Art, Fälligkeit, Gruppe, Zähler); kein Follow-up-Text, kein Name. */
async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = frDaten(a);
  const n = (x: string) => d.eintraege.filter(y => y.ergebnis === x).length;
  const stand = `Zähler: ${n('erledigt')} erledigt · ${n('verschoben')} verschoben · ${d.eintraege.length} in der Runde`;
  const f = d.eintraege[a.stelle];
  if (!f) return { ok: true, text: `Alle Follow-ups sind durch — es fehlt nur noch „abschliessen“. ${stand}` };
  return { ok: true, text: [
    `Aktuell Follow-up ${a.stelle + 1} von ${d.eintraege.length} · ${f.id} · Art ${f.art} · fällig ${f.faellig} (${f.gruppe === 'ueberfaellig' ? 'überfällig' : 'heute'})${f.kontaktId ? ` · Kontakt ${f.kontaktId}` : ''}${f.bezugArt && f.bezugId ? ` · Bezug ${f.bezugArt} ${f.bezugId}` : ''}${f.bezugArt === 'chance' ? ' · am Deal: beim Erledigen gehört „naechster“ dazu' : ''}`,
    stand,
    'Den Text des Follow-ups und den Namen sieht die Person auf der Bühne. Aktionen: erledigen (ergebnis, notiz, naechster) · verschieben (faellig) · entwurf (text, kanal, betreff) · ueberspringen.',
  ].join('\n') };
}

export const FOLLOWUP_RUNDE: AblaufArt = {
  art: FOLLOWUP_RUNDE_ART, bereich: 'business', titel: 'Follow-up-Runde',
  beschreibung: 'Die fälligen und überfälligen Follow-ups der Person nacheinander: erledigen (mit Ergebnis und nächstem Schritt), verschieben (neuer Tag) oder einen Nachfass-Entwurf als Karte vorbereiten.',
  aktionen: FOLLOWUP_RUNDE_AKTIONEN, kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
