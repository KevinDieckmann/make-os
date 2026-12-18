// ─── Vision Control › Instrumente im Modus Privat — der Server-Teil (18.12.) ───────────────────────────────────────────────────────────
// Liest für GENAU die Person der Sitzung, nur über die vorhandenen Lese- und Rechenstellen — nichts wird neu gerechnet:
//   Privat-Score      `scoreRechteFuer` → `privatScoreKurz` (lib/scores/server.ts; nie für Konten „nur Business“)
//   Routinen heute    `routinenSichtbarFuer` + `routineImPrivat` + `heuteFaellig` (lib/planung); der Haken-Stand (`health-log`) nur mit Einwilligung (a)
//   Erholung          eigene Art.-9-Einwilligung (a) `gesundheitVerarbeitungErlaubt` → Säule „Erholung & Schlaf“ aus `gesundheitsIndexFuer`
//                     (nur rechnen, nichts festhalten); ohne Einwilligung wird von der Gesundheit NICHTS gelesen
//   Haushalt          `privatFinanzZugangFuer` → Kennzahl „Luft pro Monat“ aus `privatIndexFuer` (nur rechnen)
//   Familie           `haushaltFuer` → `ladeFamilie` → `familieFuerPerson` (die EINE Filterstelle: „nur ich“ der anderen nie)
// Jede Quelle für sich — fällt eine aus, sagt ihr Instrument „nicht geladen“, die anderen stehen. Keine KI, kein Schreiben in Fach-Bestände.
import { localDay } from '@/lib/zeit';
import { privatInstrumenteAus, type PrivatInstrument, type PrivatInstrumentQuellen } from './instrumente-privat';

const sicher = async <T,>(p: Promise<T>): Promise<T | undefined> => { try { return await p; } catch { return undefined; } };

/** Routinen des Privat-Bereichs, die heute für die Person dran sind (eigene und gemeinsame im Umfang des Kontos). Nur Zahlen. */
export async function routinenHeutePrivat(person: string, heute = localDay()): Promise<{ faellig: number; erledigt: number }> {
  const [{ loadJson }, { speicherFuer }, { routinenSichtbarFuer }, { routineImPrivat }, { heuteFaellig }, { zaehlerVon }, { gesundheitVerarbeitungErlaubt }] = await Promise.all([
    import('@/lib/store/local-db'), import('@/lib/manni/raum'), import('@/lib/planung/bereich-sicht-server'), import('@/lib/planung/bereich-sicht'),
    import('@/lib/planung/routinen'), import('@/lib/planung/routinen-haken-server'), import('@/lib/datenschutz/gesundheit-einwilligung'),
  ]);
  type R = import('@/lib/planung/typen').Routine;
  const datei = await loadJson<{ routinen?: R[] }>('routinen');
  const sichtbar = (await routinenSichtbarFuer((datei?.routinen ?? []).filter(r => r.aktiv), person)).filter(r => routineImPrivat(r));
  // Der Haken-Stand liegt im Gesundheits-Bestand der Person — gelesen nur mit ihrer Einwilligung (a); ohne zählt „0 erledigt“.
  const erlaubt = await gesundheitVerarbeitungErlaubt(person).catch(() => false);
  const [log, zaehler] = erlaubt
    ? await Promise.all([loadJson<Record<string, string[]>>(speicherFuer('health-log', person)).catch(() => null), zaehlerVon(person).catch(() => ({}))])
    : [null, {}];
  const liste = heuteFaellig(sichtbar, person, log ?? {}, heute, 'alle', zaehler);
  return { faellig: liste.length, erledigt: liste.filter(x => x.heuteErledigt || x.ist >= x.ziel).length };
}

export interface FamilieLage {
  mitglied: boolean;
  /** Offene Vereinbarungen, die die Person sehen darf — Kennung, Fälligkeit, Text (der Text geht NIE in ein Instrument oder eine Frage). */
  vereinbarungen: { id: string; text: string; faellig: string | null }[];
  /** Der nächste gemeinsame Termin (geplantes Date oder Gespräch) ab heute — nur der Tag. */
  naechsterTermin: string | null;
}

/** Familie für die Person: nur als volles Mitglied des Haushalts, nur über `familieFuerPerson`. */
export async function familieLage(person: string, heute = localDay()): Promise<FamilieLage> {
  const [{ haushaltFuer }, { ladeFamilie }, { familieFuerPerson }] = await Promise.all([
    import('@/lib/finanzen/haushalt/zugriff'), import('@/lib/familie/speicher'), import('@/lib/familie/logik'),
  ]);
  const zugang = await haushaltFuer(person);
  if (!zugang) return { mitglied: false, vereinbarungen: [], naechsterTermin: null };
  const roh = familieFuerPerson(await ladeFamilie(zugang.haushalt), person);
  // Archiviertes zählt nicht (wie Erinnerungen und Agenda der Familie).
  const da = <T extends { archiviertAm?: string }>(l: readonly T[] | undefined): T[] => (l ?? []).filter(x => !x.archiviertAm);
  const f = { dates: da(roh.dates), gespraeche: da(roh.gespraeche), vereinbarungen: da(roh.vereinbarungen) };
  const tage = [
    ...f.dates.filter(d => d.status === 'geplant' && d.datum >= heute).map(d => d.datum),
    ...f.gespraeche.filter(g => g.status === 'geplant' && g.datum >= heute).map(g => g.datum),
  ].sort();
  return {
    mitglied: true,
    vereinbarungen: f.vereinbarungen.filter(v => v.status === 'offen').map(v => ({ id: v.id, text: v.text, faellig: v.faellig ?? null })),
    naechsterTermin: tage[0] ?? null,
  };
}

/** Die fünf Instrumente des Privat-Modus für die Person. Wirft nie. */
export async function privatInstrumenteFuer(person: string, heute = localDay()): Promise<PrivatInstrument[]> {
  const score = sicher((async () => {
    const { scoreRechteFuer, privatScoreKurz } = await import('@/lib/scores/server');
    if (!(await scoreRechteFuer(person)).privat) return { erlaubt: false };
    return { erlaubt: true, index: (await privatScoreKurz(person, heute)).index };
  })());
  const erholung = sicher((async () => {
    const { gesundheitVerarbeitungErlaubt } = await import('@/lib/datenschutz/gesundheit-einwilligung');
    // Ohne die eigene Einwilligung (a) wird nichts gelesen und nichts gerechnet.
    if (!(await gesundheitVerarbeitungErlaubt(person))) return { einwilligung: false };
    const { gesundheitsIndexFuer } = await import('@/lib/gesundheit/speicher');
    const pi = await gesundheitsIndexFuer(person, heute);
    return { einwilligung: true, punkte: pi.saeulen.find(s => s.id === 'er')?.score ?? null };
  })());
  const haushalt = sicher((async () => {
    const { privatFinanzZugangFuer } = await import('@/lib/finanzen/haushalt/zugriff');
    const z = await privatFinanzZugangFuer(person);
    if (!z) return { zugang: false };
    const { privatIndexFuer } = await import('@/lib/privat/speicher');
    const { pi } = await privatIndexFuer(z.haushalt, heute, null);
    return { zugang: true, kennzahl: pi.saeulen.flatMap(s => s.kennzahlen).find(k => k.id === 'luft') ?? null };
  })());
  const familie = sicher(familieLage(person, heute).then(f => ({ mitglied: f.mitglied, vereinbarungenOffen: f.vereinbarungen.length, naechsterTermin: f.naechsterTermin })));
  const routinen = sicher(routinenHeutePrivat(person, heute));
  const q: PrivatInstrumentQuellen = { score: await score, routinen: await routinen, erholung: await erholung, haushalt: await haushalt, familie: await familie };
  return privatInstrumenteAus(q);
}
