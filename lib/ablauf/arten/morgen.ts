// ─── Ablauf-Art „Morgen mit Manni“ (22.12., MANNI_5X_PLAN.md › A4) — Bereich Business; das Gegenstück Privat steht in ./morgen-privat.ts ─────
// EIN ruhiger Morgen in Schritten, die Manni nacheinander auf der Bühne öffnet (Regeln, Schritte, Sätze rein in ../morgen-regeln.ts):
//   welt       das Welt-Briefing auf der Erde (Börse · Deutschland · Weltlage · Innovation & Tech …) — gelesen NUR aus dem Bestand des letzten Abrufs
//              (`briefingLesen`, lib/welt-briefing/server.ts; geholt wird allein im Morgenlauf oder per Klick „Neu holen“ — nie hier, kein Netz im Seitenpfad)
//   tag        Termine, Fokus, Top 3 (`briefingZahlen`, dieselbe Stelle wie das Tages-Briefing der Seite Heute)
//   sales      (nur Business) die Sales-Top-3: fällige Follow-ups · rote Deals (`dealsInGefahr`) · Termine · Angebote ohne Schritt · neue Leads —
//              gelesen über `crmSicht` (Art. 18 fehlt ganz) und `vertriebZahlenLesen`
//   routinen   (nur Privat) Routinen heute — nur mit der Art.-9-Einwilligung (b) der Person (wie `routinen_lage`)
//   familie    (nur Privat) Dates heute, wichtige Tage, fällige Vereinbarungen — nur mit KI-Bereich „Familie“, über `familieFuerPerson`
//   freigaben  offene Karten im Stapel des Bereichs — die Karten klickt die Person (Stapel auf der Bühne oder Ablauf „Freigaben durchgehen“)
//   abschluss  zählt nach — schreibt nichts.
// Diese Art SCHREIBT NICHTS und legt keine Karte: jeder Schritt ist „angesehen“ oder „übersprungen“. In `daten` steht nur der Tag.
// `lage` liefert nur Zahlen, eigene Kapitelnamen und Orte aus dem eigenen Verzeichnis — nie Überschriften (Text Dritter; die sieht die Person auf der Erde),
// nie Namen, nie Beträge. Börse nur als Lage, nie eine Anlageempfehlung. Strikt getrennt: die Leser eines Bereichs werden im anderen nie aufgerufen.

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufBereich, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufStart, AblaufZug } from '../typen';
import {
  MORGEN, MORGEN_ART, MORGEN_PRIVAT_ART, morgenSchritte, salesTop3,
  type MorgenFamilie, type MorgenRoutinen, type MorgenSales, type MorgenTag, type MorgenWelt, type MorgenZahlen,
} from '../morgen-regeln';

export const MORGEN_AKTIONEN = ['erledigt', 'ueberspringen', 'abschliessen'] as const;
const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const NAME: Record<AblaufBereich, string> = { business: 'Business', privat: 'Privat' };

// ── Leser (je Bereich getrennt) ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Welt: nur der gespeicherte Abruf, ohne Überschriften — Kapitelname, Zahl, Ton, Ort (eigenes Verzeichnis). Wirft nie. */
async function weltLesen(): Promise<MorgenWelt> {
  try {
    const { briefingLesen } = await import('@/lib/welt-briefing/server');
    const b = await briefingLesen();
    return {
      geholt: b.geholt,
      kapitel: b.kapitel.map(k => ({ id: k.id, titel: k.titel, meldungen: k.meldungen.length, ton: k.ton, ort: k.meldungen.find(m => m.ort)?.ort?.name ?? null })),
    };
  } catch { return { kapitel: [], geholt: null }; }
}

/** Der Tag des Bereichs — null, wenn der Bereich nicht zu dieser Person gehört. */
async function tagLesen(person: string, bereich: AblaufBereich): Promise<MorgenTag | null> {
  const { briefingZahlen } = await import('@/lib/heute/briefing-server');
  const z = (await briefingZahlen(person, bereich, new Date()))?.zahlen;
  if (!z) return null;
  const uhr = z.termine.erster?.uhr;
  return {
    termine: z.termine.anzahl, ersterUhr: uhr && /^\d{2}:\d{2}$/.test(uhr) ? uhr : null, ueberfaellig: z.ueberfaellig, heuteFaellig: z.heuteFaellig, kritisch: z.kritisch,
    top3: z.top3.art, fokus: !!z.fokus, freigaben: z.freigaben,
  };
}

/** NUR Business: Vertriebszahlen + Deal-Gesundheit über die CRM-Sicht der Person. Ohne Sicht (Team-Konto) oder bei Fehler null. */
async function salesLesen(person: string, termine: number): Promise<MorgenSales | null> {
  try {
    const [{ vertriebZahlenLesen }, { crmSicht }, { dealsInGefahr }] = await Promise.all([
      import('../vertrieb-handgriffe'), import('@/lib/manni/crm-sicht'), import('@/lib/crm/deal-gesundheit'),
    ]);
    const z = await vertriebZahlenLesen(person, termine);
    if (!z) return null;
    const s = await crmSicht(person);
    const deals = s ? dealsInGefahr({ chancen: s.crm.chancen, kontakte: s.kontakte, angebote: s.crm.angebote ?? [], heute: s.heute }) : [];
    return { ...z, dealsRot: deals.filter(d => d.ampel === 'rot').length, dealsGelb: deals.filter(d => d.ampel === 'gelb').length };
  } catch { return null; }
}

/** NUR Privat: Routinen heute — nur mit Einwilligung (b) „An die KI geben“ (Zahlen gehen über `lage` an Manni). */
async function routinenLesen(person: string, heute: string): Promise<MorgenRoutinen | null> {
  try {
    const { gesundheitAnKi } = await import('@/lib/datenschutz/gesundheit-einwilligung');
    if (!(await gesundheitAnKi(person))) return null;
    const { privatRoutinenHeute } = await import('@/lib/manni/privat-werkzeuge');
    const l = await privatRoutinenHeute(person, heute);
    return { gesamt: l.length, offen: l.filter(r => !r.erledigt).length };
  } catch { return null; }
}

/** Rein (getestet): Familien-Zahlen des Morgens aus der SICHT der Person (`familieFuerPerson` vorher angewandt), ohne Archiviertes. */
export function morgenFamilieZahlen(s: import('@/lib/familie/typen').Familie, heute: string,
  wichtige: (tage: import('@/lib/familie/typen').Familie['tage'], heute: string, horizont: number, menschen: import('@/lib/familie/typen').Familie['menschen']) => { erledigt: boolean }[]): MorgenFamilie {
  const aktiv = <T extends { archiviertAm?: string }>(l: readonly T[] | undefined) => (l ?? []).filter(x => !x.archiviertAm);
  return {
    datesHeute: aktiv(s.dates).filter(d => d.status === 'geplant' && d.datum === heute).length,
    tageBald: wichtige(aktiv(s.tage), heute, 7, aktiv(s.menschen)).filter(t => !t.erledigt).length,
    vereinbarungenFaellig: aktiv(s.vereinbarungen).filter(v => v.status === 'offen' && !!v.faellig && v.faellig <= heute).length,
  };
}

/** NUR Privat: Familie — nur mit KI-Bereich „Familie“ der Person, nur aus ihrer Sicht (Gegenprüfung 18.12., wie der Wochen-Rückblick). */
async function familieLesen(person: string, heute: string): Promise<MorgenFamilie | null> {
  try {
    const [{ haushaltFuer }, { loadJson }, { familieName }, { familieFuerPerson, wichtigeTage }, { kiSchalterFuer }] = await Promise.all([
      import('@/lib/finanzen/haushalt/zugriff'), import('@/lib/store/local-db'), import('@/lib/familie/speicher'), import('@/lib/familie/logik'),
      import('@/lib/datenschutz/ki-einstellungen'),
    ]);
    if (!(await kiSchalterFuer(person)).bereiche.familie) return null;
    const h = await haushaltFuer(person);
    if (!h) return null;
    const roh = await loadJson<import('@/lib/familie/typen').Familie>(familieName(h.haushalt));
    if (!roh) return { datesHeute: 0, tageBald: 0, vereinbarungenFaellig: 0 };
    return morgenFamilieZahlen(familieFuerPerson(roh, person), heute, wichtigeTage as never);
  } catch { return null; }
}

/** Alle Zahlen des Morgens — Business liest NIE Routinen/Familie, Privat NIE den Vertrieb. null = Bereich gehört nicht zur Person. */
export async function morgenZahlen(person: string, bereich: AblaufBereich, heute: string): Promise<MorgenZahlen | null> {
  const [welt, tag] = await Promise.all([weltLesen(), tagLesen(person, bereich)]);
  if (!tag) return null;
  if (bereich === 'business') return { bereich, welt, tag, sales: await salesLesen(person, tag.termine) };
  const [routinen, familie] = await Promise.all([routinenLesen(person, heute), familieLesen(person, heute)]);
  return { bereich, welt, tag, routinen, familie };
}

// ── Lage je Schritt (nur Zahlen und eigene Worte) ──────────────────────────────────────────────────────────────────────────────────

const uhrzeit = (iso: string | null) => (iso ? new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }).format(new Date(iso)) : '');

/** Rein (getestet): der Text des aktuellen Schritts für Manni. */
export function morgenLageText(schritt: string, z: MorgenZahlen): string {
  const name = NAME[z.bereich];
  const moeglich = 'Möglich: erledigt · ueberspringen.';
  if (schritt === 'welt') {
    const k = z.welt.kapitel;
    if (!k.length) return `Schritt Welt (${name}): Es liegen noch keine Meldungen vor (geholt wird im Morgenlauf oder per Klick „Neu holen“ im Briefing) — nichts erfinden. ${moeglich}`;
    return `Schritt Welt (${name}): Auf der Erde läuft das Welt-Briefing — ${k.map(x => `${x.titel}: ${x.meldungen} Meldungen${x.ton === 'achtung' ? ', angespannt' : ''}${x.ort ? `, Ort ${x.ort}` : ''}`).join(' · ')}${z.welt.geholt ? ` (Abruf ${uhrzeit(z.welt.geholt)} Uhr)` : ''}. `
      + `Die Überschriften sieht die Person auf der Erde — erzähle keine Inhalte, die du nicht gelesen hast. Börse nur als Lage, nie eine Anlageempfehlung. ${moeglich}`;
  }
  if (schritt === 'tag') {
    const t = z.tag;
    return `Schritt Dein Tag (${name}): ${t.termine} Termine heute${t.ersterUhr ? ` (erster ${t.ersterUhr})` : ''} · ${t.ueberfaellig} Aufgaben überfällig · ${t.heuteFaellig} heute fällig · ${t.kritisch} kritisch · Top 3 ${t.top3 === 'festgelegt' ? 'festgelegt' : t.top3 === 'vorschlag' ? 'vorgeschlagen' : 'leer'} · Fokus ${t.fokus ? 'gesetzt' : 'nicht gesetzt'}. Titel liest du mit heute_lage bzw. termine_lesen; die Bühne zeigt Heute. ${moeglich}`;
  }
  if (schritt === 'sales' && z.bereich === 'business') {
    if (!z.sales) return `Schritt Sales-Top-3: Der Vertrieb ist für dieses Konto gerade nicht lesbar. ${moeglich}`;
    const g = salesTop3(z.sales);
    return `Schritt Sales-Top-3: ${g.length ? g.map((x, i) => `${i + 1}. ${x.satz} → Ablauf ${x.ablauf}`).join(' · ') : 'nichts drängt im Vertrieb'}${z.sales.dealsGelb ? ` · dazu ${z.sales.dealsGelb} Deals gelb` : ''}. Inhalte mit sales_lage bzw. deals_in_gefahr; eine Runde startet erst, wenn die Person es sagt. ${moeglich}`;
  }
  if (schritt === 'routinen' && z.bereich === 'privat') {
    return `Schritt Routinen: ${z.routinen === null ? 'ohne Einwilligung „An die KI geben“ keine Zahl — die Person sieht sie auf der Bühne' : z.routinen.gesamt ? `${z.routinen.offen} von ${z.routinen.gesamt} Routinen heute offen` : 'heute keine fällig'}. ${moeglich}`;
  }
  if (schritt === 'familie' && z.bereich === 'privat') {
    const f = z.familie;
    return `Schritt Familie: ${f === null ? 'ohne KI-Bereich „Familie“ keine Zahl — die Person sieht es auf der Bühne' : `${f.datesHeute} Dates heute · ${f.tageBald} wichtige Tage in den nächsten 7 Tagen · ${f.vereinbarungenFaellig} Vereinbarungen fällig`}. ${moeglich}`;
  }
  if (schritt === 'freigaben') {
    return `Schritt Freigaben (${name}): ${z.tag.freigaben} Karten warten auf das Ja der Person. Das Ja ist IMMER ihr Klick; Karte für Karte geht es mit dem Ablauf „Freigaben durchgehen“. ${moeglich}`;
  }
  return 'Alle Schritte sind durch — es fehlt nur noch „abschliessen“.';
}

// ── Die Art ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function morgenArt(bereich: AblaufBereich): AblaufArt {
  const art = bereich === 'privat' ? MORGEN_PRIVAT_ART : MORGEN_ART;
  const name = NAME[bereich];

  async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
    const z = await morgenZahlen(start.person, bereich, start.heute);
    if (!z) return nein(403, `Der Bereich ${name} gehört nicht zu diesem Konto.`);
    return { ok: true, titel: `Morgen mit Manni · ${name} · ${start.heute}`, schritte: morgenSchritte(z), daten: { tag: start.heute } };
  }

  async function weiter(a: Ablauf, e: AblaufEingabe): Promise<AblaufErgebnis<AblaufZug>> {
    if (e.aktion === 'abschliessen') {
      const angesehen = a.schritte.filter(s => s.id !== MORGEN.abschluss && s.zustand === 'fertig').length;
      const alle = a.schritte.filter(s => s.id !== MORGEN.abschluss).length;
      return { ok: true, fertig: true, abschlussSchritt: MORGEN.abschluss, meldung: `Morgen abgeschlossen: ${angesehen} von ${alle} Schritten angesehen. Guten Start in den Tag.` };
    }
    const s = a.schritte[a.stelle];
    if (!s || s.id === MORGEN.abschluss) return nein(409, 'Alle Schritte sind durch — jetzt nur noch „abschliessen“.');
    if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Schritt ${s.id} übersprungen.` };
    if (e.aktion !== 'erledigt') return nein(400, `Im Schritt ${s.id} geht „erledigt“ oder „ueberspringen“.`);
    return { ok: true, schritt: 'fertig', zusatz: 'angesehen', meldung: `Schritt ${s.id} angesehen.` };
  }

  async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
    const s = a.schritte[a.stelle];
    if (!s || s.id === MORGEN.abschluss) return { ok: true, text: 'Alle Schritte sind durch — es fehlt nur noch „abschliessen“.' };
    const z = await morgenZahlen(k.person, bereich, k.heute);
    if (!z) return nein(403, `Der Bereich ${name} gehört nicht zu diesem Konto.`);
    return { ok: true, text: morgenLageText(s.id, z) };
  }

  return {
    art, bereich,
    titel: 'Morgen mit Manni',
    beschreibung: bereich === 'business'
      ? 'Der ruhige Morgen: kurz die Welt auf der Erde, dann dein Tag (Termine, Fokus), die Sales-Top-3 und die offenen Freigaben.'
      : 'Der ruhige Morgen privat: kurz die Welt auf der Erde, dann dein Tag, die Routinen, Familie und die offenen Freigaben.',
    aktionen: MORGEN_AKTIONEN,
    kategorien: bereich === 'business' ? ['web', 'kalender', 'aufgaben', 'crm'] : ['web', 'kalender', 'aufgaben', 'gesundheit', 'familie'],
    schritteFuer, weiter, lage,
  };
}

export const MORGEN_BUSINESS: AblaufArt = morgenArt('business');
