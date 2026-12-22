// ─── Vision Control › Zusammenhänge (Server; 22.12., MANNI_5X_PLAN.md › A2) ──────────────────────────────────────────────────────────────
// „Zeig mir alles zu <Firma/Kontakt/Deal>“ bzw. „Mach den Deal … mit Angebot und letzter Mail auf“ → 2–4 zusammengehörende Ansichten.
// Gelesen wird NUR über die Prüfer der Bühne (`sichtbareDatensaetze` je Art: dieselben Leser, Art. 18, Sicht, Team-Konto, „nur Business“) und für
// die Verknüpfungen über `crmSicht` (Art.-18-Kontakte fehlen dort ganz), die Inbox dieser Sicht (`gespraecheDerSicht`, Zuordnung mit Sperre fällt weg)
// und die Termin-Bezüge (`ladeBezuege`). Ein Bezug kommt nur auf die Bühne, wenn er als Datensatz SICHTBAR ist UND einen Titel trägt (Datensätze an
// einem eingeschränkten Kontakt tragen keinen — sie bleiben draußen). Nur Modus Business; Privat kennt keine Zusammenhänge (null). Liest nur.
// Ans Modell und in den Verlauf gehen nur Art-Namen (`neutral`), nie ein Titel.

import { localDay } from '@/lib/zeit';
import { artName, datensatzZiel, type BuehnenArt, type BuehnenFund, type BuehnenSicht } from './buehne-datensatz';
import { datensatzSuchenMitKunde, sichtbareDatensaetze, type GeprueftesZiel } from './buehne-datensatz-server';
import { ZUSAMMENHANG_ARTEN, ZUSAMMENHANG_MAX, zusammenhangInSicht, zusammenhangWaehlen, zusammenhangWunsch, type ZArt, type ZNetz, type ZZiel } from './zusammenhang';

type Wer = { person: string | null | undefined; sicht: BuehnenSicht | null | undefined };
const sicher = async <T>(f: () => Promise<T>, sonst: T): Promise<T> => { try { return await f(); } catch { return sonst; } };
const da = (x: object) => !(x as { geloeschtAm?: string }).geloeschtAm;

/** Ein Ziel der Gruppe: `rolle` haupt (links) bzw. bezug (rechts). */
export interface ZusammenhangZiel extends GeprueftesZiel { art: ZArt; rolle: 'haupt' | 'bezug' }
export interface ZusammenhangErgebnis { ziele: ZusammenhangZiel[]; mehr: number }

/** Das Netz der Verknüpfungen — NUR aus sichtbaren Datensätzen mit Titel; null ohne Kontext (falsche Sicht, kein Konto, Team-Konto). */
export async function zusammenhangNetz(wer: Wer): Promise<{ netz: ZNetz; funde: Record<ZArt, Map<string, BuehnenFund>> } | null> {
  if (!wer.person || !zusammenhangInSicht(wer.sicht)) return null;
  const liste = await Promise.all(ZUSAMMENHANG_ARTEN.map(a => sichtbareDatensaetze(a as BuehnenArt, wer)));
  if (liste.some(l => l === null)) return null;
  const funde = Object.fromEntries(ZUSAMMENHANG_ARTEN.map((a, i) => [a, new Map(liste[i]!.filter(f => !!f.titel).map(f => [f.kennung, f]))])) as Record<ZArt, Map<string, BuehnenFund>>;
  const ok = (a: ZArt, id: string | undefined): id is string => !!id && funde[a].has(id);

  const { crmSicht } = await import('./crm-sicht');
  const s = await sicher(() => crmSicht(wer.person ?? undefined), null);
  if (!s) return null;
  const crm = s.crm;
  const sperre = s.eingeschraenkt;
  const frei = (ids: readonly (string | undefined)[]) => !ids.some(i => !!i && sperre.has(i));

  const netz: ZNetz = {
    kontakte: s.kontakte.filter(k => ok('kontakt', k.id)).map(k => ({ id: k.id, ...(k.firmaId ? { firmaId: k.firmaId } : {}) })),
    firmen: Array.from(funde.firma.keys()).map(id => ({ id })),
    deals: crm.chancen.filter(d => da(d) && ok('deal', d.id) && frei(d.kontaktIds ?? []))
      .map(d => ({ id: d.id, kontaktIds: d.kontaktIds ?? [], firmaId: d.firmaId, stufe: d.stufe, geaendert: d.geaendert })),
    angebote: (crm.angebote ?? []).filter(a => da(a) && ok('angebot', a.id) && frei([a.kontaktId]))
      .map(a => ({ id: a.id, kontaktId: a.kontaktId, firmaId: a.firmaId, dealId: a.dealId, mandatId: a.mandatId, status: a.status, geaendert: a.geaendert })),
    mandate: crm.mandate.filter(m => da(m) && ok('mandat', m.id) && frei(m.kontaktIds ?? []))
      .map(m => ({ id: m.id, kontaktIds: m.kontaktIds ?? [], firmaId: m.firmaId, chanceId: m.chanceId, status: m.status, geaendert: m.geaendert })),
    faelle: Array.from(funde.fall.keys()),
    gespraeche: await gespraecheNetz(wer.person, sperre, ok),
    termine: await termineNetz(funde.termin, sperre),
  };
  return { netz, funde };
}

async function gespraecheNetz(person: string, sperre: ReadonlySet<string>, ok: (a: ZArt, id: string | undefined) => boolean): Promise<ZNetz['gespraeche']> {
  const w = await import('./inbox-werkzeuge');
  const r = await sicher(() => w.gespraecheDerSicht(person, 'business'), null);
  if (!r || !r.ok) return [];
  return r.liste.filter(g => g.fach !== 'geblockt' && g.zuordnung && !g.zuordnung.sperre && !sperre.has(g.zuordnung.kontaktId)).map(g => {
    const z = g.zuordnung!;
    const kennung = w.gespraechHandle(g.id);
    return { kennung, ...(ok('kontakt', z.kontaktId) ? { kontaktId: z.kontaktId } : {}), ...(z.firmaId ? { firmaId: z.firmaId } : {}), ...(z.dealId ? { dealId: z.dealId } : {}), am: g.am };
  }).filter(g => ok('gespraech', g.kennung));
}

async function termineNetz(sichtbar: ReadonlyMap<string, BuehnenFund>, sperre: ReadonlySet<string>): Promise<ZNetz['termine']> {
  if (!sichtbar.size) return [];
  const [{ ladeBezuege }, { schluesselPasst }] = await Promise.all([import('@/lib/kalender/bezug-server'), import('@/lib/kalender/bezug')]);
  const b = await sicher(() => ladeBezuege(), null);
  if (!b) return [];
  const eintraege = Object.entries(b.bezuege);
  const aus: ZNetz['termine'][number][] = [];
  for (const [kennung, fund] of Array.from(sichtbar.entries())) {
    const treffer = eintraege.find(([ref]) => schluesselPasst(ref, kennung, { serie: true }))?.[1];
    if (!treffer) continue;
    const kontaktIds = [treffer.kontaktId, ...(treffer.gastKontakte ?? [])].filter((x): x is string => !!x);
    if (kontaktIds.some(k => sperre.has(k))) continue;
    aus.push({ kennung, ...(fund.tag ? { tag: fund.tag } : {}), kontaktIds, firmaId: treffer.firmaId, dealId: treffer.dealId, mandatId: treffer.mandatId });
  }
  return aus;
}

/** Die geprüften Ziele zu einem Hauptobjekt — oder null (nicht sichtbar, falsche Sicht). Höchstens `ZUSAMMENHANG_MAX`, Rest als `mehr`. */
export async function zusammenhangZiele(start: ZZiel, wer: Wer, o: { wunsch?: readonly ZArt[] } = {}): Promise<ZusammenhangErgebnis | null> {
  const n = await zusammenhangNetz(wer);
  if (!n) return null;
  const wahl = zusammenhangWaehlen(n.netz, start, { heute: localDay(), wunsch: o.wunsch, max: ZUSAMMENHANG_MAX });
  if (!wahl) return null;
  const ziele: ZusammenhangZiel[] = [];
  wahl.ziele.forEach((z, i) => {
    const ziel = datensatzZiel(z.art, n.funde[z.art].get(z.kennung), '', { sicht: 'business' });
    if (ziel && !ziele.some(x => x.ziel.href === ziel.href)) ziele.push({ ziel, neutral: artName(z.art as BuehnenArt), art: z.art, rolle: i === 0 ? 'haupt' : 'bezug' });
  });
  if (!ziele.length || ziele[0].rolle !== 'haupt') return null;
  return { ziele, mehr: wahl.mehr };
}

/** Suchreihenfolge, wenn der Satz keine Art nennt („alles zu Beispiel GmbH“). */
const OHNE_ART: readonly ZArt[] = ['firma', 'kontakt', 'deal', 'mandat'];

/**
 * Ein Satz → Zusammenhang, oder null (kein Zusammenhangs-Satz, Privat, nichts Eindeutiges). Ohne Art: genau EIN Treffer über Firma, Kontakt, Deal,
 * Mandat hinweg — sonst null (dann antwortet Manni wie bisher, nie geraten).
 */
export async function zusammenhangAufloesen(text: string, wer: Wer): Promise<ZusammenhangErgebnis | null> {
  if (!zusammenhangInSicht(wer.sicht) || !wer.person) return null;
  const w = zusammenhangWunsch(text);
  if (!w) return null;
  let start: ZZiel | null = null;
  if (w.art) {
    const f = await datensatzSuchenMitKunde(w.art as BuehnenArt, w.name, wer);
    if (f) start = { art: w.art, kennung: f.kennung };
  } else {
    const treffer: ZZiel[] = [];
    for (const art of OHNE_ART) {
      const f = await datensatzSuchenMitKunde(art as BuehnenArt, w.name, wer);
      if (f) treffer.push({ art, kennung: f.kennung });
    }
    if (treffer.length === 1) start = treffer[0];
  }
  return start ? zusammenhangZiele(start, wer, { wunsch: w.wunsch }) : null;
}
