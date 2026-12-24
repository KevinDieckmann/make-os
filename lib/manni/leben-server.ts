// ─── Manni · Lebens-Überblick im Modus Privat (24.12.) — der Server-Teil: Werkzeug `leben_lage` ─────────────────────────────────────
// Liest für GENAU die Person des Gesprächs, nur in der Sicht Privat, nur über die vorhandenen Leser und Filterstellen — nichts neu gerechnet:
//   Gesundheit   Einwilligung (b) `gesundheitAnKi` → `gesundheitsIndexFuer` (Index + Säule „Erholung“). Ohne (b) wird NICHTS gelesen.
//   Routinen     Einwilligung (b) wie `routinen_lage` → `routinenHeutePrivat` (instrumente-privat-server.ts) + Haken der letzten 7 Tage
//                (`routinenSichtbarFuer` · `routineImPrivat` · `erledigtTage`, wie der Wochen-Rückblick Privat).
//   Familie      KI-Bereich „Familie“ der Person → `haushaltFuer` → `ladeFamilie` → `familieFuerPerson` (die EINE Filterstelle; „nur ich“ der
//                anderen nie), Archiviertes zählt nie; Dates über `wrFamilieZahlen`, wichtige Tage über `wichtigeTage`.
//   Haushalt     KI-Bereich „Finanzen“ → `privatFinanzZugangFuer` → Kennzahl „Luft pro Monat“ aus `privatIndexFuer` (nur ihre Ampel, nie ein Betrag).
//   Ziele        KI-Bereich „Aufgaben“ → GET /api/state/ziele + /api/state/meilensteine mit `space=privat` wie ein Klick der Person (Sichtfilter der Routen).
//   Termine      KI-Bereich „Kalender“ → `termineFuerManni` (private der anderen Person „Belegt“) + `spaceVonKalender` = privat.
//   Aufgaben     KI-Bereich „Aufgaben“ → `ladeAufgabenSicht(person)` (Sichtfilter „nur ich“, ohne Papierkorb), Bereich Privat wie `aufgaben_lage`, eigene.
// Jede Quelle für sich — fällt eine aus, steht ihr Bereich auf „nicht geladen“. Ans Modell gehen nur Zahlen, Tage, feste Wörter und Kennungen.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { erfolg, fehlschlag } from '@/lib/werkzeuge/vertrag';
import { localDay, tagePlus, tagVon } from '@/lib/zeit';
import { andererModusSatz } from './modus';
import {
  LEBEN_GRENZEN, LEBEN_TEILE, lebenKategorien, lebenLage, lebenText,
  type AufgabenRoh, type FamilieRoh, type GesundheitRoh, type HaushaltRoh, type LebenRoh, type LebenTeil, type Quelle, type RoutinenRoh, type TermineRoh, type ZieleRoh,
} from './leben';
import { lebenradBild } from './antwort-bild-leben';

const KEINE_PERSON = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';
/** Ohne Sicht Privat gibt es den Lebens-Überblick nicht — auch nicht ohne Bereich (fail-closed). */
export const LEBEN_NUR_PRIVAT = 'Den Lebens-Überblick gibt es nur im Modus Privat — oben auf Privat wechseln.';

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;
type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

const sicher = async <T,>(f: () => Promise<Quelle<T>>): Promise<Quelle<T>> => { try { return await f(); } catch { return { z: 'fehler' }; } };
const ok = <T,>(w: T): Quelle<T> => ({ z: 'ok', w });

/** Berliner Wandzeit „YYYY-MM-DDTHH:mm“ (wie `Termin.start`). */
function wandzeitJetzt(d = new Date()): string {
  const s = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return s.replace(' ', 'T');
}

/** GET einer eigenen Route im Prozess, wie ein Klick der Person (Kopf `x-make-user`) — dieselben Sichtfilter wie die Seite. */
async function lies(route: '/api/state/ziele' | '/api/state/meilensteine', person: string, abfrage: string): Promise<Record<string, unknown> | null> {
  const mod = route === '/api/state/ziele' ? await import('@/app/api/state/ziele/route') : await import('@/app/api/state/meilensteine/route');
  const handler = (mod as Record<string, unknown>).GET as Handler | undefined;
  if (typeof handler !== 'function') return null;
  const res = await handler(new Request(`http://intern${route}?${abfrage}`, { headers: { 'x-make-user': person } }), { params: Promise.resolve({}) });
  if (res.status >= 400) return null;
  return (await res.json().catch(() => null)) as Record<string, unknown> | null;
}

interface ZielRoh { id?: string; fortschritt?: number; erledigt?: boolean; archiviertAm?: string }
interface MsRoh { id?: string; faellig?: string; erledigt?: boolean; geloeschtAm?: string }

/** Rein (getestet): Ziele- und Meilenstein-Zahlen aus den Antworten der Routen. */
export function zieleZahlen(ziele: Record<string, unknown> | null, ms: Record<string, unknown> | null, heute: string): ZieleRoh {
  const jahr = (Array.isArray(ziele?.jahr) ? ziele.jahr as ZielRoh[] : []).filter(z => z && typeof z.id === 'string' && !z.archiviertAm);
  const fort = jahr.map(z => (z.erledigt ? 100 : Math.max(0, Math.min(100, Number(z.fortschritt) || 0))));
  const offen = (Array.isArray(ms?.meilensteine) ? ms.meilensteine as MsRoh[] : []).filter(m => m && typeof m.id === 'string' && !m.geloeschtAm && !m.erledigt);
  const mitTag = offen.filter(m => typeof m.faellig === 'string' && /^\d{4}-\d{2}-\d{2}/.test(m.faellig)).map(m => (m.faellig as string).slice(0, 10)).sort();
  const bis = tagePlus(heute, LEBEN_GRENZEN.tage);
  return {
    jahr: jahr.length,
    jahrSchnitt: fort.length ? fort.reduce((a, b) => a + b, 0) / fort.length : null,
    msOffen: offen.length,
    msUeberfaellig: mitTag.filter(t => t < heute).length,
    msNaechster: mitTag.find(t => t >= heute) ?? null,
    msWoche: mitTag.filter(t => t >= heute && t < bis).length,
  };
}

type TaskLike = Pick<import('@/types/tasks').Task, 'id' | 'status' | 'priority' | 'dueDate' | 'completedAt' | 'assignee'>;

/** Rein (getestet): Aufgaben-Zahlen der EIGENEN Privat-Aufgaben (Liste kommt schon aus `ladeAufgabenSicht` und dem Bereichsfilter). */
export function aufgabenZahlen(tasks: readonly TaskLike[], person: string, heute: string, eigen: (t: Pick<TaskLike, 'assignee'>, p: string) => boolean): AufgabenRoh {
  const mein = tasks.filter(t => eigen(t, person));
  const offen = mein.filter(t => t.status !== 'done' && t.status !== 'cancelled');
  const tag = (t: TaskLike) => (typeof t.dueDate === 'string' ? t.dueDate.slice(0, 10) : '');
  const bis = tagePlus(heute, LEBEN_GRENZEN.tage);
  const ueber = offen.filter(t => tag(t) && tag(t) < heute);
  const kritisch = ueber.filter(t => t.priority === 'critical').sort((a, b) => tag(a).localeCompare(tag(b)));
  const von = tagePlus(heute, -(LEBEN_GRENZEN.tage - 1));
  return {
    offen: offen.length,
    ueberfaellig: ueber.length,
    heute: offen.filter(t => tag(t) === heute).length,
    woche: offen.filter(t => tag(t) > heute && tag(t) < bis).length,
    kritischUeberfaellig: kritisch.length,
    kritischId: kritisch[0]?.id ?? null,
    erledigt7: mein.filter(t => t.status === 'done' && typeof t.completedAt === 'string' && tagVon(t.completedAt) >= von && tagVon(t.completedAt) <= heute).length,
  };
}

type TerminLike = Pick<import('@/lib/kalender/manni-sicht-server').ManniTermin, 'start' | 'ganztags' | 'kalender' | 'maskiert'>;

/** Rein (getestet): Termin-Zahlen der Sicht Privat — „Belegt“ (private der anderen Person) nur gezählt, nie als eigener Termin. */
export function termineZahlen(termine: readonly TerminLike[], heute: string, jetzt: string, privat: (kalender: string) => boolean): TermineRoh {
  const imPrivat = termine.filter(t => privat(t.kalender));
  const bis = tagePlus(heute, LEBEN_GRENZEN.tage);
  const tag = (t: TerminLike) => t.start.slice(0, 10);
  const woche = imPrivat.filter(t => tag(t) >= heute && tag(t) < bis);
  const eigene = woche.filter(t => !t.maskiert).sort((a, b) => a.start.localeCompare(b.start));
  const kommt = eigene.find(t => (t.ganztags ? tag(t) >= heute : t.start.slice(0, 16) >= jetzt));
  return {
    woche: eigene.length,
    belegt: woche.length - eigene.length,
    naechster: kommt ? (kommt.ganztags ? tag(kommt) : kommt.start.slice(0, 16)) : null,
    letzte7: imPrivat.filter(t => !t.maskiert && tag(t) < heute && tag(t) >= tagePlus(heute, -LEBEN_GRENZEN.tage)).length,
  };
}

/** Liest alle sieben Quellen für die Person (Sicht Privat ist schon geprüft). Wirft nie. */
export async function lebenRohFuer(person: string, heute = localDay()): Promise<LebenRoh> {
  const [{ kiSchalterFuer }, { gesundheitAnKi }] = await Promise.all([import('@/lib/datenschutz/ki-einstellungen'), import('@/lib/datenschutz/gesundheit-einwilligung')]);
  // Fail-closed: Schalter/Einwilligung nicht lesbar → alles „aus“ bzw. „nicht freigegeben“.
  const schalter = await kiSchalterFuer(person).catch(() => null);
  const bereich = (b: 'kalender' | 'aufgaben' | 'familie' | 'finanzen') => !!schalter?.bereiche?.[b];
  const anKi = await gesundheitAnKi(person).catch(() => false);

  const gesundheit = sicher<GesundheitRoh>(async () => {
    if (!anKi) return { z: 'gesperrt' };
    const { gesundheitsIndexFuer } = await import('@/lib/gesundheit/speicher');
    const gi = await gesundheitsIndexFuer(person, heute);
    return ok({ index: typeof gi.index === 'number' ? gi.index : null, erholung: gi.saeulen.find(s => s.id === 'er')?.score ?? null });
  });

  const routinen = sicher<RoutinenRoh>(async () => {
    if (!anKi) return { z: 'gesperrt' };
    const [{ routinenHeutePrivat }, { loadJson }, { speicherFuer }, { routinenSichtbarFuer }, { routineImPrivat }, { erledigtTage }] = await Promise.all([
      import('./instrumente-privat-server'), import('@/lib/store/local-db'), import('@/lib/manni/raum'), import('@/lib/planung/bereich-sicht-server'),
      import('@/lib/planung/bereich-sicht'), import('@/lib/planung/routinen'),
    ]);
    type R = import('@/lib/planung/typen').Routine;
    const h = await routinenHeutePrivat(person, heute);
    const r = (await routinenSichtbarFuer(((await loadJson<{ routinen?: R[] }>('routinen'))?.routinen ?? []).filter(x => x && x.aktiv), person)).filter(x => routineImPrivat(x));
    const log = (await loadJson<Record<string, string[]>>(speicherFuer('health-log', person))) ?? {};
    const von = tagePlus(heute, -(LEBEN_GRENZEN.tage - 1));
    const haken7 = r.reduce((n, x) => n + erledigtTage(log, x.id).filter(t => t >= von && t <= heute).length, 0);
    return ok({ faellig: h.faellig, erledigt: h.erledigt, routinen: r.length, haken7 });
  });

  const familie = sicher<FamilieRoh>(async () => {
    if (!bereich('familie')) return { z: 'aus' };
    const [{ haushaltFuer }, { ladeFamilie }, { familieFuerPerson, wichtigeTage }, { wrFamilieZahlen }] = await Promise.all([
      import('@/lib/finanzen/haushalt/zugriff'), import('@/lib/familie/speicher'), import('@/lib/familie/logik'), import('@/lib/ablauf/arten/wochen-rueckblick-privat'),
    ]);
    const z = await haushaltFuer(person);
    if (!z) return { z: 'kein' };
    const roh = await ladeFamilie(z.haushalt);
    const f = familieFuerPerson(roh, person);
    const da = <T extends { archiviertAm?: string }>(l: readonly T[] | undefined): T[] => (l ?? []).filter(x => !x.archiviertAm);
    const vereinb = da(f.vereinbarungen).filter(v => v.status === 'offen');
    const termine = [...da(f.dates).filter(d => d.status === 'geplant' && d.datum >= heute).map(d => d.datum), ...da(f.gespraeche).filter(g => g.status === 'geplant' && g.datum >= heute).map(g => g.datum)].sort();
    const tage = wichtigeTage(da(f.tage), heute, 60, da(f.menschen)).filter(t => !t.erledigt);
    const dran = tage.filter(t => t.faelligAb <= heute);
    const w = wrFamilieZahlen(roh, person, heute, familieFuerPerson);
    return ok({
      offen: vereinb.length,
      ueberfaellig: vereinb.filter(v => typeof v.faellig === 'string' && v.faellig && v.faellig < heute).length,
      naechsterTermin: termine[0] ?? null,
      tagInTagen: (dran[0] ?? tage[0])?.inTagen ?? null,
      tagVorbereiten: dran.length,
      datesWar: w.datesWar ?? 0,
      datesKommt: w.datesKommt ?? 0,
    });
  });

  const haushalt = sicher<HaushaltRoh>(async () => {
    if (!bereich('finanzen')) return { z: 'aus' };
    const { privatFinanzZugangFuer } = await import('@/lib/finanzen/haushalt/zugriff');
    const z = await privatFinanzZugangFuer(person);
    if (!z) return { z: 'kein' };
    const { privatIndexFuer } = await import('@/lib/privat/speicher');
    const { pi } = await privatIndexFuer(z.haushalt, heute, null);
    const k = pi.saeulen.flatMap(s => s.kennzahlen).find(x => x.id === 'luft');
    return ok({ gemessen: !!k?.gemessen, ampel: k?.ampel ?? 'grau' });
  });

  const ziele = sicher<ZieleRoh>(async () => {
    if (!bereich('aufgaben')) return { z: 'aus' };
    const [zi, ms] = await Promise.all([lies('/api/state/ziele', person, 'space=privat'), lies('/api/state/meilensteine', person, 'space=privat')]);
    if (!zi) return { z: 'fehler' };
    return ok(zieleZahlen(zi, ms, heute));
  });

  const termine = sicher<TermineRoh>(async () => {
    if (!bereich('kalender')) return { z: 'aus' };
    const [{ termineFuerManni }, { spaceVonKalender }] = await Promise.all([import('@/lib/kalender/manni-sicht-server'), import('@/lib/kalender/space')]);
    const k = await termineFuerManni(person, tagePlus(heute, -LEBEN_GRENZEN.tage), tagePlus(heute, LEBEN_GRENZEN.tage));
    const einst = k.einstellungen;
    return ok(termineZahlen(k.termine, heute, wandzeitJetzt(), kal => (einst ? spaceVonKalender(einst, kal) : 'business') === 'privat'));
  });

  const aufgaben = sicher<AufgabenRoh>(async () => {
    if (!bereich('aufgaben')) return { z: 'aus' };
    const [{ ladeAufgabenSicht }, { bereichVonSpace }, { istEigene }] = await Promise.all([import('@/lib/aufgaben/sicht'), import('@/lib/aufgaben/struktur'), import('./aufgaben')]);
    const st = await ladeAufgabenSicht(person);
    const privat = st.tasks.filter(t => bereichVonSpace(t.spaceId ?? (t.space === 'privat' ? 'privat' : undefined)) === 'privat');
    return ok(aufgabenZahlen(privat, person, heute, istEigene));
  });

  const [g, r, f, h, zi, te, a] = await Promise.all([gesundheit, routinen, familie, haushalt, ziele, termine, aufgaben]);
  return { heute, gesundheit: g, routinen: r, familie: f, haushalt: h, ziele: zi, termine: te, aufgaben: a };
}

/** Daten am Ergebnis: das Bild (nur im Überblick), die Kategorien (für das KI-Etikett in /api/kimmi), Teil. */
export interface LebenDaten { teil: LebenTeil; kategorien: ReturnType<typeof lebenKategorien>; bild?: ReturnType<typeof lebenradBild> }

/** Werkzeug `leben_lage` — nur Sicht Privat, nur mit Person, nur im Haushalt mit Privat-Zugang. */
export const lebenLageLauf: Lauf = async (input, _origin, person, kontext) => {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  // Streng: nur ausdrücklich Privat — Business UND „ohne Bereich“ sperren.
  if (kontext?.sicht !== 'privat') return fehlschlag('sperre', kontext?.sicht === 'business' ? andererModusSatz('business') : LEBEN_NUR_PRIVAT);
  const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
  const k = await kontoSicht(person).catch(() => null);
  if (!k || !k.imHaushalt || k.operativ || !k.privat) return fehlschlag('rechte', 'Den Lebens-Überblick gibt es nur für volle Mitglieder des Haushalts mit Bereich Privat.');
  const teilRoh = input.teil ?? 'ueberblick';
  if (typeof teilRoh !== 'string' || !(LEBEN_TEILE as readonly string[]).includes(teilRoh)) return fehlschlag('eingabe', `teil: ${LEBEN_TEILE.join(' oder ')}.`);
  const teil = teilRoh as LebenTeil;
  const roh = await lebenRohFuer(person);
  const daten: LebenDaten = { teil, kategorien: lebenKategorien(roh), ...(teil === 'ueberblick' ? { bild: lebenradBild(lebenLage(roh)) } : {}) };
  return erfolg(lebenText(roh, teil), daten);
};

/** Kategorien aus den Daten eines Laufs (für /api/kimmi): nur bekannte Werte. */
export function lebenKategorienAus(daten: unknown): ('aufgaben' | 'kalender' | 'familie' | 'finanzen-privat' | 'gesundheit')[] {
  const k = (daten as { kategorien?: unknown } | null)?.kategorien;
  const erlaubt = new Set(['aufgaben', 'kalender', 'familie', 'finanzen-privat', 'gesundheit']);
  return Array.isArray(k) ? (k.filter(x => typeof x === 'string' && erlaubt.has(x)) as ('aufgaben' | 'kalender' | 'familie' | 'finanzen-privat' | 'gesundheit')[]) : [];
}

export const LEBEN_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  leben_lage: { gruppe: 'familie', lauf: lebenLageLauf },
};

export const LEBEN_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>, person?: string) => Promise<Vorschau> }> = {
  leben_lage: { gruppe: 'familie', risiko: 'frei', vorschau: async i => ({ titel: 'Lebens-Überblick lesen', nachher: i.teil === 'woche' ? 'Wochenrückblick Privat' : 'alle Lebensbereiche, Privat' }) },
};

export const LEBEN_DEFS = [
  {
    name: 'leben_lage',
    description: 'Der Überblick über das ganze Privatleben der fragenden Person in EINEM Bild (nur Modus Privat): Gesundheit & Körper, Routinen, Familie & Partnerschaft, Haushalt & Finanzen, Ziele & Meilensteine, Termine der Woche, Aufgaben privat — je Bereich Ampel, eine Zahl und was als Nächstes dran ist, darüber höchstens drei Handgriffe. Nur Zahlen und Tage, keine Titel. teil=woche: Wochenrückblick Privat (was lief, was blieb liegen, was kommt). Für „Wie läuft mein Leben?“, „Gib mir den Überblick“, „Was ist privat dran?“, „Wochenrückblick privat“. Einzelheiten danach über die Fach-Werkzeuge des Bereichs.',
    input_schema: {
      type: 'object' as const,
      properties: {
        teil: { type: 'string', enum: [...LEBEN_TEILE], description: 'ueberblick (Vorgabe) oder woche (Wochenrückblick Privat).' },
      },
      additionalProperties: false,
    },
  },
];
