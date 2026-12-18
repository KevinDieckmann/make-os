// ─── Ablauf-Art „Tages-Check-in“ (18.12., Vision Control, Paket A7 „Privat komplett“) — Bereich Privat ──────────────────────────────────────
// Manni geht mit der Person durch ihren Tag: je offene Privat-Routine von heute ein Schritt (erledigt → abgehakt über PATCH /api/state/health, wie
// der Haken auf der Seite), dann „Wie geht es dir?“ (Stimmung/Energie 1–5) und „Wofür bist du dankbar?“ (ein Satz in eigenen Worten), Abschluss
// schreibt beides ins EIGENE Journal von heute (PATCH /api/state/journal — Felder mood · energy · dankbar, nichts anderes wird überschrieben).
//   Art. 9: Routinen und Journal sind Gesundheit — gestartet wird nur mit Einwilligung (b) „an die KI“ (`gesundheitAnKi`); geschrieben nur über die
//   Routen (dort `gesundheitSchreibSperre`, Einwilligung (a)). Es gibt keine Werte der anderen Person: Routinen nur eigene + gemeinsame, das Log je Person.
//   Gespeichert werden nur Kennungen, Zahlen und die kurze eigene Angabe „dankbar“; Routinen-Namen entstehen beim Lesen (`anzeige`/`lage`).
//   Nach fremdem Text im Gespräch wird jede Wirkung (Haken, Journal) nur als Karte zum Ja vorgeschlagen — wie die Power Hour.

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';

export const TAGES_CHECK_IN_ART = 'tages-check-in';
export const TC = {
  /** Höchstens so viele Routinen als eigene Schritte — der Rest steht als Zahl im Befinden-Schritt (nie still weggelassen). */
  routinen: 12,
  dankbarZeichen: 300,
} as const;
export const TC_BEFINDEN = 'befinden';
export const TC_DANKBAR = 'dankbar';
export const TC_ABSCHLUSS = 'abschluss';
const ROUTINE = 'r-';
const ROUTINE_TITEL = 'Routine';
const OHNE_EINWILLIGUNG = 'Der Tages-Check-in geht über Routinen und Journal — beides Gesundheitsdaten. Er startet erst mit der Einwilligung „An die KI geben“ (Einstellungen › Datenschutz › Gesundheit).';

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const eins5 = (v: unknown): number | undefined => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5 ? (v as number) : undefined);

export interface TcDaten { tag: string; routinen: string[]; weitere: number; stimmung?: number; energie?: number; dankbar?: string; erledigt: string[] }

/** Rein: die Daten eines Ablaufs (fehlende Felder als leer). */
export function tcDaten(a: Pick<Ablauf, 'daten'>): TcDaten {
  const d = a.daten as Partial<TcDaten>;
  return {
    tag: typeof d.tag === 'string' ? d.tag : '',
    routinen: Array.isArray(d.routinen) ? d.routinen.filter((x): x is string => typeof x === 'string') : [],
    weitere: typeof d.weitere === 'number' ? d.weitere : 0,
    ...(eins5(d.stimmung) ? { stimmung: d.stimmung } : {}),
    ...(eins5(d.energie) ? { energie: d.energie } : {}),
    ...(typeof d.dankbar === 'string' && d.dankbar ? { dankbar: d.dankbar } : {}),
    erledigt: Array.isArray(d.erledigt) ? d.erledigt.filter((x): x is string => typeof x === 'string') : [],
  };
}

/** Rein: die Schritte aus den offenen Routinen-Kennungen (Titel neutral, Namen über `anzeige`). */
export function tcSchritte(routinen: readonly string[], weitere: number): AblaufAnfang['schritte'] {
  return [
    ...routinen.map(id => ({ id: `${ROUTINE}${id}`, titel: ROUTINE_TITEL, ziel: { seite: 'routinen' } })),
    { id: TC_BEFINDEN, titel: 'Wie geht es dir?', zusatz: `Stimmung und Energie, je 1–5${weitere ? ` · ${weitere} weitere Routinen offen (Seite „Routinen“)` : ''}`, ziel: { seite: 'journal' } },
    { id: TC_DANKBAR, titel: 'Wofür bist du dankbar?', zusatz: 'ein Satz in deinen Worten', ziel: { seite: 'journal' } },
    { id: TC_ABSCHLUSS, titel: 'Abschluss', zusatz: 'ins Journal von heute' },
  ];
}

async function einwilligung(person: string): Promise<boolean> {
  const { gesundheitAnKi } = await import('@/lib/datenschutz/gesundheit-einwilligung');
  return gesundheitAnKi(person);
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  if (!(await einwilligung(start.person))) return nein(403, OHNE_EINWILLIGUNG);
  const { privatRoutinenHeute } = await import('@/lib/manni/privat-werkzeuge');
  const offen = (await privatRoutinenHeute(start.person, start.heute)).filter(r => !r.erledigt).map(r => r.id);
  const routinen = offen.slice(0, TC.routinen);
  const weitere = offen.length - routinen.length;
  return { ok: true, titel: `Tages-Check-in ${start.heute}`, schritte: tcSchritte(routinen, weitere), daten: { tag: start.heute, routinen, weitere, erledigt: [] } satisfies TcDaten };
}

/** Wirkung direkt oder nur als Karte? Direkt: Ja aus dem Stapel, Klick in der eigenen Sitzung, oder kein fremder Text im Gespräch. */
const direkt = (k: AblaufKontext) => !!k.freigegebenVon || !!k.sitzung || !k.fremdGelesen;

async function karte(a: Ablauf, k: AblaufKontext, titel: string, nachher: string, eingabe: Record<string, unknown>, zusatz: string): Promise<AblaufErgebnis<AblaufZug>> {
  const { lege } = await import('@/lib/manni/stapel');
  const v = await lege({
    werkzeug: 'ablauf_weiter', gruppe: 'gesundheit', titel: `Prüfen · Tages-Check-in · ${titel}`, nachher,
    eingabe: { ablauf: a.id, ...(k.schritt ? { schritt: k.schritt } : {}), ...eingabe }, person: k.person, quelle: 'gespraech', rechte: 'intern', fremdGelesen: true,
  }, { gespraech: 'privat' });
  return { ok: true, schritt: 'wartet_ja', vorschlagId: v.id, zusatz, meldung: `VORGESCHLAGEN, NICHT FESTGEHALTEN — ${titel} liegt als Karte ${v.id} im Freigabe-Stapel und wartet auf das Ja der Person. Sag das knapp — behaupte NICHT, es sei erledigt.` };
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = tcDaten(a);
  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
  if (e.aktion === 'abschliessen') {
    const eintrag: Record<string, unknown> = { ...(d.stimmung ? { mood: d.stimmung } : {}), ...(d.energie ? { energy: d.energie } : {}), ...(d.dankbar ? { dankbar: d.dankbar } : {}) };
    const zahl = `${d.erledigt.length} von ${d.routinen.length} Routinen abgehakt`;
    if (!Object.keys(eintrag).length) return { ok: true, fertig: true, abschlussSchritt: TC_ABSCHLUSS, meldung: `Tages-Check-in abgeschlossen: ${zahl}, nichts ins Journal (keine Angaben).` };
    if (!direkt(k)) return karte(a, k, 'Journal von heute', `Stimmung/Energie/Dankbar ins Journal vom ${d.tag}.`, { aktion: 'abschliessen' }, 'Journal wartet auf dein Ja');
    const r = await innen('/api/state/journal', 'PATCH', { datum: d.tag, eintrag }, k.person);
    if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht ins Journal geschrieben: ${innenFehler(r)}`);
    return { ok: true, fertig: true, abschlussSchritt: TC_ABSCHLUSS, meldung: `Tages-Check-in abgeschlossen: ${zahl}, Journal vom ${d.tag} ergänzt (${Object.keys(eintrag).join(', ')}).` };
  }
  const s = a.schritte[a.stelle];
  if (!s || s.id === TC_ABSCHLUSS) return nein(409, 'Alle Schritte sind durch — jetzt nur noch „abschliessen“.');
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'später', meldung: `Schritt ${a.stelle + 1} übersprungen.` };

  if (s.id.startsWith(ROUTINE)) {
    if (e.aktion !== 'erledigt') return nein(400, 'Bei einer Routine: „erledigt“ (abhaken) oder „ueberspringen“.');
    const id = s.id.slice(ROUTINE.length);
    if (!direkt(k)) return karte(a, k, 'Routine abhaken', `Routine ${id} am ${d.tag} abhaken.`, { aktion: 'erledigt' }, 'Haken wartet auf dein Ja');
    const r = await innen('/api/state/health', 'PATCH', { tag: d.tag, routine: id, erledigt: true }, k.person);
    if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht abgehakt: ${innenFehler(r)}`);
    const rest = d.routinen.length - d.erledigt.length - 1;
    return { ok: true, schritt: 'fertig', zusatz: 'abgehakt', wirkt: true, daten: { ...d, erledigt: Array.from(new Set([...d.erledigt, id])) }, meldung: `Routine ${id} abgehakt${rest > 0 ? ` — noch ${rest} offen` : ''}.` };
  }
  if (e.aktion !== 'ergebnis') return nein(400, 'Hier: „ergebnis“ (mit den Angaben der Person) oder „ueberspringen“.');
  if (s.id === TC_BEFINDEN) {
    const stimmung = eins5(e.stimmung), energie = eins5(e.energie);
    if (!stimmung && !energie) return nein(400, 'stimmung und/oder energie als ganze Zahl 1–5 — frag nach, erfinde nichts.');
    return { ok: true, schritt: 'fertig', zusatz: [stimmung ? `Stimmung ${stimmung}` : '', energie ? `Energie ${energie}` : ''].filter(Boolean).join(' · '), daten: { ...d, ...(stimmung ? { stimmung } : {}), ...(energie ? { energie } : {}) }, meldung: `Befinden festgehalten${stimmung ? ` · Stimmung ${stimmung}` : ''}${energie ? ` · Energie ${energie}` : ''}.` };
  }
  if (s.id === TC_DANKBAR) {
    const t = text(e.notiz);
    if (!t) return nein(400, 'notiz: wofür die Person dankbar ist, in ihren Worten.');
    if (t.length > TC.dankbarZeichen) return nein(413, `Höchstens ${TC.dankbarZeichen} Zeichen (${t.length}) — nichts gekürzt, bitte kürzer.`);
    return { ok: true, schritt: 'fertig', zusatz: 'festgehalten', daten: { ...d, dankbar: t }, meldung: 'Dankbar-Satz festgehalten — er geht beim Abschluss ins Journal.' };
  }
  return nein(409, 'Unbekannter Schritt.');
}

/** Namen der Routinen beim Lesen (eigene + gemeinsame der Person) — eine nicht mehr sichtbare bleibt „Routine“. */
async function namen(person: string, tag: string): Promise<Map<string, string>> {
  try {
    const { privatRoutinenHeute } = await import('@/lib/manni/privat-werkzeuge');
    return new Map((await privatRoutinenHeute(person, tag)).map(r => [r.id, r.label]));
  } catch { return new Map(); }
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const n = await namen(k.person, tcDaten(a).tag);
  return a.schritte.map(s => (s.id.startsWith(ROUTINE) && n.has(s.id.slice(ROUTINE.length)) ? { ...s, titel: n.get(s.id.slice(ROUTINE.length))! } : s));
}

async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
  if (!(await einwilligung(k.person))) return nein(403, OHNE_EINWILLIGUNG);
  const d = tcDaten(a);
  const s = a.schritte[a.stelle];
  const kopf = `Tages-Check-in ${d.tag}: ${d.erledigt.length} von ${d.routinen.length} Routinen abgehakt${d.weitere ? ` (${d.weitere} weitere auf der Seite „Routinen“)` : ''}.`;
  if (!s || s.id === TC_ABSCHLUSS) return { ok: true, text: `${kopf} Es fehlt nur noch „abschliessen“ (schreibt Stimmung/Energie/Dankbar ins Journal).` };
  if (s.id.startsWith(ROUTINE)) {
    const id = s.id.slice(ROUTINE.length);
    const name = (await namen(k.person, d.tag)).get(id) ?? ROUTINE_TITEL;
    return { ok: true, text: `${kopf} Jetzt: ${name} (${id}) — frag, ob sie erledigt ist. Möglich: erledigt · ueberspringen · abschliessen.` };
  }
  if (s.id === TC_BEFINDEN) return { ok: true, text: `${kopf} Jetzt: Wie geht es dir? — Stimmung und Energie je 1–5 (aktion ergebnis mit stimmung/energie). Kein Rat, keine Deutung.` };
  return { ok: true, text: `${kopf} Jetzt: Wofür bist du heute dankbar? — ein Satz in ihren Worten (aktion ergebnis mit notiz).` };
}

export const TAGES_CHECK_IN_AKTIONEN = ['erledigt', 'ergebnis', 'ueberspringen', 'abschliessen'] as const;

export const TAGES_CHECK_IN: AblaufArt = {
  art: TAGES_CHECK_IN_ART,
  bereich: 'privat',
  titel: 'Tages-Check-in',
  beschreibung: 'Durch den Tag: die offenen Routinen von heute abhaken, Stimmung und Energie, ein Dankbar-Satz — am Ende ins eigene Journal.',
  aktionen: TAGES_CHECK_IN_AKTIONEN,
  kategorien: ['gesundheit'],
  schritteFuer, weiter, anzeige, lage,
};
