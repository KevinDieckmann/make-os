// ─── Ablauf-Art „Wochenabschluss“ (23.12., Vision Control) — Bereich Business; Gegenstück zum Wochen-Rückblick Privat ─────────────────────
// Freitags die Woche im Business schließen — in sechs Schritten, je Schritt die passende Seite auf der Bühne:
//   zahlen   Vertriebswoche in Zahlen (letzte 7 Tage): neue Kontakte (`importiertAm`), Gespräche (`istGespraech`), gestellte Angebote, gewonnene und
//            verlorene Deals (Station der Deal-Historie) — gelesen NUR über `crmSicht` (Art. 18 fehlt ganz), gezählt für den ganzen Haushalt.
//   treue    Plan-Treue: fällige eigene Business-Aufgaben der Woche gegen erledigte + Plan-Treue der Kapazität (`kapaStandFuer`, Sicht Business).
//   haengt   Was hängt: überfällige eigene Business-Aufgaben, offene Freigaben des Business-Fachs, gestellte Angebote ohne Bewegung seit ≥ 7 Tagen
//            (dieselbe Auswahl wie die Angebote-Runde, `arRunde`).
//   top3     Top 3 für nächste Woche: Vorschlag aus den eigenen offenen Business-Aufgaben (Priorität, dann Fälligkeit). `ergebnis` legt je Aufgabe
//            EINE Karte `aufgabe_aendern` (Priorität hoch, ohne passende Fälligkeit: Freitag nächster Woche) — wirkt erst auf das Ja.
//   lernen   Ein Lernsatz der Woche: `ergebnis` mit `notiz` (Vorschlag von Manni oder die Worte der Person) → Karte `fakt_merken` (gemeinsam, Business).
//   abschluss zählt die Karten — schreibt nichts.
// Nur Business-Bestände, nie Privates. In `daten` nur Zahlen, Aufgaben-Kennungen, Karten-Kennungen und der kurze Lernsatz; Titel nur an der Karte.
// Nichts wirkt direkt (kein `innen()`): jede Wirkung ist eine Karte im Freigabe-Stapel (Human-in-the-Loop).

import { tagePlus } from '@/lib/zeit';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufStart, AblaufZug } from '../typen';

export const WOCHENABSCHLUSS_ART = 'wochenabschluss';
export const WA = { tage: 7, haengtTage: 7, top3: 3, satzZeichen: 300, thema: 'Wochenabschluss Business' } as const;
export const WA_ABSCHLUSS = 'abschluss';
const KENNUNG = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/;

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const tagDes = (iso: unknown): string => (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : '');

export interface WaZahlen { kontakteNeu: number; gespraeche: number; angebote: number; gewonnen: number; verloren: number }
export interface WaTreue { faellig: number; erledigtDavon: number; erledigt: number; planTreue: number | null; quelle: 'festgehalten' | 'naeherung' | null }
export interface WaHaengt { ueberfaellig: number; freigaben: number | null; angeboteOhneAntwort: number | null }
export interface WaDaten {
  von: string; bis: string; montag: string;
  zahlen: WaZahlen | null; treue: WaTreue; haengt: WaHaengt; top3: string[];
  karten?: string[]; lernsatz?: string; lernKarte?: string;
}

// ── Rein (getestet) ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Montag der nächsten Woche (von einem beliebigen Tag aus; am Montag selbst: in sieben Tagen). */
export function naechsterMontag(heute: string): string {
  const tag = new Date(`${heute}T12:00:00Z`).getUTCDay();
  return tagePlus(heute, ((8 - tag) % 7) || 7);
}

type ChanceLite = { historie?: readonly { stufe: string; am: string }[] };
type AngebotLite = { status: string; gestelltAm?: string; archiviertAm?: string; geloeschtAm?: string };

/** Die Vertriebswoche in Zahlen — `von`…`bis` einschließlich, Berliner Tage. `istGespraech` kommt vom Aufrufer (eine Regel, lib/crm/gespraeche-muster.ts). */
export function waZahlen<A extends { am?: string }>(kontakte: readonly { importiertAm?: string; aktivitaeten?: readonly A[] }[], chancen: readonly ChanceLite[], angebote: readonly AngebotLite[], von: string, bis: string,
  istGespraech: (a: A) => boolean): WaZahlen {
  const drin = (iso: unknown) => { const t = tagDes(iso); return !!t && t >= von && t <= bis; };
  const station = (s: string) => chancen.filter(c => (c.historie ?? []).some(h => h.stufe === s && drin(h.am))).length;
  return {
    kontakteNeu: kontakte.filter(k => drin(k.importiertAm)).length,
    gespraeche: kontakte.reduce((n, k) => n + (k.aktivitaeten ?? []).filter(a => drin(a.am) && istGespraech(a)).length, 0),
    angebote: angebote.filter(a => !a.geloeschtAm && a.status !== 'entwurf' && drin(a.gestelltAm)).length,
    gewonnen: station('gewonnen'),
    verloren: station('verloren'),
  };
}

type AufgabeLite = { id: string; status: string; priority?: string; assignee?: string; dueDate?: string; completedAt?: string; archiviertAm?: string; geloeschtAm?: string };
const RANG: Readonly<Record<string, number>> = { critical: 0, high: 1, medium: 2, low: 3 };
const offen = (t: AufgabeLite) => t.status !== 'done' && t.status !== 'cancelled' && !t.archiviertAm && !t.geloeschtAm;
const eigen = (t: AufgabeLite, person: string) => t.assignee === person || t.assignee === 'both';

/** Plan-Treue der Woche aus den EIGENEN Business-Aufgaben (der Aufrufer filtert den Bereich) — die Kapazität kommt dazu. */
export function waTreue(aufgaben: readonly AufgabeLite[], person: string, von: string, bis: string, kapa: { planTreue: number | null; planTreueQuelle?: 'festgehalten' | 'naeherung' } | null): WaTreue {
  const meine = aufgaben.filter(t => eigen(t, person) && !t.geloeschtAm && t.status !== 'cancelled');
  const inWoche = (tag: unknown) => { const t = tagDes(tag); return !!t && t >= von && t <= bis; };
  const faellig = meine.filter(t => inWoche(t.dueDate));
  return {
    faellig: faellig.length,
    erledigtDavon: faellig.filter(t => t.status === 'done').length,
    erledigt: meine.filter(t => t.status === 'done' && inWoche(t.completedAt)).length,
    planTreue: kapa && typeof kapa.planTreue === 'number' ? kapa.planTreue : null,
    quelle: kapa && typeof kapa.planTreue === 'number' ? kapa.planTreueQuelle ?? null : null,
  };
}

/** Überfällige eigene Business-Aufgaben (fällig vor heute, offen). */
export const waUeberfaellig = (aufgaben: readonly AufgabeLite[], person: string, heute: string): number =>
  aufgaben.filter(t => offen(t) && eigen(t, person) && !!tagDes(t.dueDate) && tagDes(t.dueDate) < heute).length;

/** Vorschlag Top 3 für nächste Woche: eigene offene Business-Aufgaben, Priorität zuerst, dann Fälligkeit (ohne zuletzt), dann Kennung. */
export function waTop3(aufgaben: readonly AufgabeLite[], person: string): string[] {
  return aufgaben.filter(t => offen(t) && eigen(t, person))
    .sort((a, b) => (RANG[a.priority ?? 'medium'] ?? 2) - (RANG[b.priority ?? 'medium'] ?? 2)
      || (tagDes(a.dueDate) || '9999').localeCompare(tagDes(b.dueDate) || '9999') || a.id.localeCompare(b.id))
    .slice(0, WA.top3).map(t => t.id);
}

/** Was die Karte einer Top-3-Aufgabe ändert: Priorität hoch (wenn nicht schon hoch/kritisch), Fälligkeit Freitag nächster Woche (ohne oder überfällig). Leer = steht schon. */
export function waKartenEingabe(t: AufgabeLite, montag: string): Record<string, unknown> {
  const e: Record<string, unknown> = {};
  if (t.priority !== 'high' && t.priority !== 'critical') e.prioritaet = 'hoch';
  const f = tagDes(t.dueDate);
  if (!f || f < montag) e.faellig = tagePlus(montag, 4);
  return e;
}

const zahlSatz = (z: WaZahlen | null) => (z ? `${z.kontakteNeu} neue Kontakte · ${z.gespraeche} Gespräche · ${z.angebote} Angebote · ${z.gewonnen} gewonnen · ${z.verloren} verloren` : 'Markttraktion für dieses Konto nicht verfügbar');
const treueSatz = (t: WaTreue) => `${t.erledigtDavon} von ${t.faellig} fälligen Aufgaben erledigt · ${t.erledigt} erledigt insgesamt · ${t.planTreue === null ? 'Plan-Treue der Kapazität noch nicht messbar' : `Plan-Treue ${t.planTreue} %${t.quelle === 'naeherung' ? ' (Näherung)' : ''}`}`;
const haengtSatz = (h: WaHaengt) => `${h.ueberfaellig} überfällige Aufgaben · ${h.freigaben ?? '?'} offene Freigaben · ${h.angeboteOhneAntwort ?? '?'} Angebote ohne Antwort (≥ ${WA.haengtTage} Tage)`;

/** Die Schritte aus den Zahlen — immer dieselben sechs. */
export function waSchritte(d: WaDaten): AblaufAnfang['schritte'] {
  return [
    { id: 'zahlen', titel: 'Vertriebswoche in Zahlen', zusatz: zahlSatz(d.zahlen), ziel: { seite: 'pipeline' } },
    { id: 'treue', titel: 'Plan-Treue der Woche', zusatz: treueSatz(d.treue), ziel: { seite: 'kapazitaet' } },
    { id: 'haengt', titel: 'Was hängt', zusatz: haengtSatz(d.haengt), ziel: { seite: 'stapel' } },
    { id: 'top3', titel: 'Top 3 für nächste Woche', zusatz: d.top3.length ? `${d.top3.length} Vorschläge — als Karten zum Ja` : 'keine offenen Aufgaben', ziel: { seite: 'aufgaben' } },
    { id: 'lernen', titel: 'Lernsatz der Woche', zusatz: 'ein Satz — als Karte ins gemeinsame Gedächtnis' },
    { id: WA_ABSCHLUSS, titel: 'Abschluss', zusatz: 'Karten zählen, nichts wird geschrieben' },
  ];
}

export function waDaten(a: Pick<Ablauf, 'daten'>): WaDaten {
  const d = a.daten as Partial<WaDaten>;
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return {
    von: String(d.von ?? ''), bis: String(d.bis ?? ''), montag: String(d.montag ?? ''),
    zahlen: d.zahlen ?? null,
    treue: d.treue ?? { faellig: 0, erledigtDavon: 0, erledigt: 0, planTreue: null, quelle: null },
    haengt: d.haengt ?? { ueberfaellig: 0, freigaben: null, angeboteOhneAntwort: null },
    top3: ids(d.top3),
    ...(Array.isArray(d.karten) ? { karten: ids(d.karten) } : {}),
    ...(typeof d.lernsatz === 'string' && d.lernsatz ? { lernsatz: d.lernsatz } : {}),
    ...(typeof d.lernKarte === 'string' ? { lernKarte: d.lernKarte } : {}),
  };
}

// ── Server ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Die eigenen Business-Aufgaben der Person (Sicht „nur ich“ anderer fällt in `ladeAufgabenSicht` weg). */
async function businessAufgaben(person: string) {
  const [{ ladeAufgabenSicht, orgZuordnung }, { spaceVonAufgabe }] = await Promise.all([import('@/lib/aufgaben/sicht'), import('@/lib/make-one/space-regeln')]);
  const [state, orgs] = await Promise.all([ladeAufgabenSicht(person), orgZuordnung()]);
  return state.tasks.filter(t => spaceVonAufgabe(t, orgs) === 'business');
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
  const konto = await kontoSicht(start.person).catch(() => null);
  if (!konto?.imHaushalt || konto.operativ) return nein(403, 'Der Wochenabschluss gehört zum Business im Haushalt des Inhabers — für dieses Konto nicht verfügbar.');
  const bis = start.heute;
  const von = tagePlus(bis, -(WA.tage - 1));
  const montag = naechsterMontag(bis);

  const [{ crmSicht }, { istGespraech }, { arRunde }, { vorschlaegeFuer }] = await Promise.all([
    import('@/lib/manni/crm-sicht'), import('@/lib/crm/gespraeche-muster'), import('./angebote-runde'), import('@/lib/manni/stapel'),
  ]);
  const [sicht, aufgaben, karten, kapa] = await Promise.all([
    crmSicht(start.person).catch(() => null),
    businessAufgaben(start.person).catch(() => null),
    vorschlaegeFuer(start.person, 'offen', 'business').catch(() => null),
    import('@/lib/kapazitaet/server').then(m => m.kapaStandFuer(start.person, bis, 'business')).then(r => r.stand.kennzahlen).catch(() => null),
  ]);
  if (!aufgaben) return nein(503, 'Die Aufgaben sind gerade nicht lesbar — der Wochenabschluss startet später noch einmal.');

  const zahlen = sicht ? waZahlen(sicht.kontakte, sicht.crm.chancen ?? [], sicht.crm.angebote ?? [], von, bis, istGespraech) : null;
  const ohneAntwort = sicht
    ? arRunde(sicht.crm.angebote ?? [], sicht.crm.chancen ?? [], start.person, sicht.eingeschraenkt, bis, 500).filter(e => e.seitTagen >= WA.haengtTage).length
    : null;
  const d: WaDaten = {
    von, bis, montag, zahlen,
    treue: waTreue(aufgaben, start.person, von, bis, kapa),
    haengt: { ueberfaellig: waUeberfaellig(aufgaben, start.person, bis), freigaben: Array.isArray(karten) ? karten.length : null, angeboteOhneAntwort: ohneAntwort },
    top3: waTop3(aufgaben, start.person),
  };
  return { ok: true, titel: `Wochenabschluss ${von} – ${bis}`, schritte: waSchritte(d), daten: d as unknown as Record<string, unknown> };
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = waDaten(a);
  if (e.aktion === 'abschliessen') {
    const n = (d.karten?.length ?? 0) + (d.lernKarte ? 1 : 0);
    return { ok: true, fertig: true, abschlussSchritt: WA_ABSCHLUSS, meldung: `Wochenabschluss ${d.von} – ${d.bis}: ${zahlSatz(d.zahlen)}. ${n ? `${n} Karten liegen im Freigabe-Stapel — sie wirken erst nach dem Ja.` : 'Keine Karten gelegt.'}` };
  }
  const s = a.schritte[a.stelle];
  if (!s || s.id === WA_ABSCHLUSS) return nein(409, 'Alle Schritte sind durch — jetzt nur noch „abschliessen“.');
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'später', meldung: `„${s.titel}“ übersprungen.` };

  if (s.id === 'top3') {
    if (e.aktion !== 'ergebnis') return nein(400, 'Hier: „ergebnis“ (legt die Top 3 als Karten; optional aufgaben = 1–3 eigene Kennungen) oder „ueberspringen“.');
    if (d.karten?.length) return { ok: true, schritt: 'fertig', zusatz: 'Karten im Stapel', meldung: `Die Top 3 liegen schon als Karten ${d.karten.join(', ')} im Stapel.` };
    const roh = e.aufgaben;
    if (roh !== undefined && (!Array.isArray(roh) || roh.length < 1 || roh.length > WA.top3 || !roh.every(x => typeof x === 'string' && KENNUNG.test(x)))) {
      return nein(400, `aufgaben: eine bis ${WA.top3} Aufgaben-Kennungen (aus ablauf_lage bzw. aufgaben_lage).`);
    }
    const wahl = roh === undefined ? d.top3 : [...new Set(roh as string[])];
    if (!wahl.length) return { ok: true, schritt: 'fertig', zusatz: 'keine Vorschläge', meldung: 'Keine offenen eigenen Business-Aufgaben — nichts vorzuschlagen.' };
    // Frisch gelesen: nur eigene, offene Business-Aufgaben; der Titel steht nur an der Karte.
    const alle = await businessAufgaben(k.person).catch(() => null);
    if (!alle) return nein(503, 'Die Aufgaben sind gerade nicht lesbar — nichts vorgeschlagen.');
    const nachId = new Map(alle.map(t => [t.id, t]));
    const passt = wahl.map(id => nachId.get(id)).filter((t): t is NonNullable<typeof t> => !!t && offen(t) && eigen(t, k.person));
    if (passt.length !== wahl.length) return nein(400, 'Eine der Aufgaben ist nicht (mehr) eine eigene offene Business-Aufgabe — nichts vorgeschlagen.');
    const { lege } = await import('@/lib/manni/stapel');
    const karten: string[] = [];
    let steht = 0;
    for (const t of passt) {
      const aenderung = waKartenEingabe(t, d.montag);
      if (!Object.keys(aenderung).length) { steht++; continue; }
      const v = await lege({
        werkzeug: 'aufgabe_aendern', gruppe: 'aufgaben', titel: 'Top 3 nächste Woche · Aufgabe vorziehen',
        nachher: `„${t.title.slice(0, 120)}“: ${aenderung.prioritaet ? 'Priorität hoch' : ''}${aenderung.prioritaet && aenderung.faellig ? ' · ' : ''}${aenderung.faellig ? `fällig ${aenderung.faellig}` : ''}`,
        eingabe: { aufgabe: t.id, ...aenderung, space: 'business' }, person: k.person, quelle: 'gespraech', rechte: 'intern',
        ...(k.fremdGelesen ? { fremdGelesen: true as const } : {}),
      }, { gespraech: 'business' });
      karten.push(v.id);
    }
    return {
      ok: true, schritt: 'fertig', zusatz: karten.length ? `${karten.length} Karten im Stapel` : 'steht schon',
      daten: { ...d, top3: passt.map(t => t.id), karten } as unknown as Record<string, unknown>,
      meldung: `VORGESCHLAGEN, NICHT GEÄNDERT — ${karten.length ? `Top 3 als Karten ${karten.join(', ')} im Freigabe-Stapel; sie wirken erst nach dem Ja` : 'keine Karte nötig'}${steht ? ` (${steht} steht schon so)` : ''}. Weiter mit dem Lernsatz.`,
    };
  }

  if (s.id === 'lernen') {
    if (e.aktion !== 'ergebnis') return nein(400, 'Hier: „ergebnis“ mit notiz (ein Lernsatz) oder „ueberspringen“.');
    if (d.lernKarte) return { ok: true, schritt: 'fertig', zusatz: 'Karte im Stapel', meldung: `Der Lernsatz liegt schon als Karte ${d.lernKarte} im Stapel.` };
    const t = text(e.notiz);
    if (!t) return nein(400, 'notiz: ein Lernsatz in einem Satz — schlag einen aus den Zahlen vor oder nimm die Worte der Person; nichts erfinden.');
    if (t.length > WA.satzZeichen) return nein(413, `Höchstens ${WA.satzZeichen} Zeichen (${t.length}) — nichts gekürzt, bitte kürzer.`);
    const { lege } = await import('@/lib/manni/stapel');
    const v = await lege({
      werkzeug: 'fakt_merken', gruppe: 'gedaechtnis', titel: 'Lernsatz der Woche merken', nachher: `„${t.slice(0, 160)}“`,
      eingabe: { thema: WA.thema, satz: t, art: 'entscheidung', woher: `Wochenabschluss ${d.von} – ${d.bis}`, raum: 'gemeinsam' },
      person: k.person, quelle: 'gespraech', rechte: 'intern', ...(k.fremdGelesen ? { fremdGelesen: true as const } : {}),
    }, { gespraech: 'business' });
    return {
      ok: true, schritt: 'fertig', zusatz: 'Karte im Stapel', daten: { ...d, lernsatz: t, lernKarte: v.id } as unknown as Record<string, unknown>,
      meldung: `VORGESCHLAGEN — der Lernsatz liegt als Karte ${v.id} im Freigabe-Stapel und wird erst nach dem Ja gemerkt. Dann „abschliessen“.`,
    };
  }

  if (e.aktion !== 'erledigt') return nein(400, 'Hier: „erledigt“ (angesehen) oder „ueberspringen“.');
  return { ok: true, schritt: 'fertig', zusatz: 'angesehen', meldung: `„${s.titel}“ angesehen.` };
}

/** Lage für Manni: nur Zahlen und Kennungen — keine Titel, keine Namen. */
async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = waDaten(a);
  const s = a.schritte[a.stelle];
  const wie: Record<string, string> = {
    zahlen: '„erledigt“, wenn angesehen', treue: '„erledigt“, wenn angesehen', haengt: '„erledigt“, wenn angesehen (Freigaben: freigaben-durchgang; Angebote: angebote-runde)',
    top3: '„ergebnis“ legt die Top 3 als Karten (optional aufgaben = andere eigene Kennungen)',
    lernen: '„ergebnis“ mit notiz = EIN Lernsatz (schlag einen aus den Zahlen vor; die Person bestätigt ihn an der Karte)',
  };
  return { ok: true, text: [
    `Wochenabschluss ${d.von} – ${d.bis} (Business).`,
    `Vertrieb: ${zahlSatz(d.zahlen)}.`,
    `Plan: ${treueSatz(d.treue)}.`,
    `Hängt: ${haengtSatz(d.haengt)}.`,
    d.top3.length ? `Top-3-Vorschläge für die Woche ab ${d.montag}: ${d.top3.map(id => `aufgabe=${id}`).join(', ')} (Titel auf der Bühne).` : 'Keine offenen eigenen Business-Aufgaben für die Top 3.',
    s && s.id !== WA_ABSCHLUSS ? `Schritt ${a.stelle + 1} von ${a.schritte.length}: ${s.titel} — ${wie[s.id] ?? '„erledigt“'} · ueberspringen · abschliessen.` : 'Alle Schritte durch — „abschliessen“.',
  ].join('\n') };
}

export const WOCHENABSCHLUSS_AKTIONEN = ['erledigt', 'ergebnis', 'ueberspringen', 'abschliessen'] as const;

export const WOCHENABSCHLUSS: AblaufArt = {
  art: WOCHENABSCHLUSS_ART,
  bereich: 'business',
  titel: 'Wochenabschluss',
  beschreibung: 'Freitags die Business-Woche schließen: Vertrieb in Zahlen, Plan-Treue, was hängt, Top 3 für nächste Woche als Karten, ein Lernsatz als Karte.',
  aktionen: WOCHENABSCHLUSS_AKTIONEN,
  kategorien: ['crm', 'aufgaben'],
  schritteFuer, weiter, lage,
};
