// ─── Evals der Heads ─────────────────────────────────────────────────────────
// GET  ?head=sales            → offline: die gespeicherten Fälle (letzte 25 Läufe)
//                               mit ihren damaligen Antworten gegen die festen
//                               Kriterien bewerten — kostet nichts.
// POST { head, n?, k?, modus? } → live: die letzten n Fälle (höchstens 10) je
//                               k-mal (höchstens 3) mit dem AKTUELLEN Prompt und
//                               Modell neu beantworten lassen, pass^k je Prüfung.
//                               Kostet Modell-Aufrufe — nur bewusst auslösen,
//                               z. B. vor und nach einer Prompt-Änderung.
// POST { head, n?, k?, modus?, vergleich: true } → dieselben Fälle k-mal mit dem Modell-
//                               Satz „bisher“ UND „neu“ (lib/ki/modelle.ts) — Ergebnis je
//                               Prüfung, Kosten und Empfehlung (lib/ki/stufen-vergleich.ts).
//                               Doppelte Kosten; nur der Inhaber. Kevin 08.10.: „nach Test
//                               umstellen“ — scripts/ki-stufen-vergleich.mjs ruft das auf.

import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { loadJson } from '@/lib/store/local-db';
import type { Kontakt } from '@/lib/make-one/crm';
import { ladeCrm } from '@/lib/crm/speicher';
import { askText, extractJson, hasAnthropicKey } from '@/lib/anthropic';
import { resolveAgent, MODEL_BY_TIER } from '@/lib/agent-config';
import { HEADS, SYSTEM, SCHEMA, AGENT_ID, REVIEW_MODI, aufgabe, datenBlock, type HeadId } from '@/lib/heads/prompt';
import { normalisiere } from '@/lib/heads/pruefer';
import { bewerte, passK, type Bewertung } from '@/lib/heads/eval';
import type { ReplayStand } from '@/lib/heads/lauf';
import { imHaushaltDesInhabers, imHaushaltOderSystemlauf, KARTEI_GESPERRT } from '@/lib/zugang/haushalt-inhaber';
import { darfSteuern, NUR_STEUERN } from '@/lib/zugang/steuern';
import { zuGross, ZU_GROSS } from '@/lib/zugang/umfang';
import { modellSchranke } from '@/lib/zugang/umfang';
import { kiAus } from '@/lib/datenschutz/ki-lauf';
import { STUFEN_SAETZE, type StufenSatz } from '@/lib/ki/modelle';
import { stufenVergleichen, type StufenSeite } from '@/lib/ki/stufen-vergleich';
import { kosten } from '@/lib/manni/verbrauch';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 800;

const headAus = (h: unknown) => (HEADS.includes(h as HeadId) ? (h as HeadId) : null);

export async function GET(req: Request) {
  // Liest Kartei und CRM-Bestand (28.09., K1) — nur im Haushalt des Inhabers.
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json(KARTEI_GESPERRT, { status: 403 });
  const h = headAus(new URL(req.url).searchParams.get('head'));
  if (!h) return NextResponse.json({ ok: false, fehler: 'head=sales|marketing|event' }, { status: 400 });
  const faelle = (await loadJson<ReplayStand>(`heads-replay-${h}`))?.faelle ?? [];
  const kontakte = (await loadJson<{ kontakte: Kontakt[] }>('kontakte'))?.kontakte ?? [];
  const crm = await ladeCrm();
  const bewertungen = faelle.map(f => ({ zeit: f.zeit, modus: f.modus, quelle: f.quelle, modell: f.modell, bewertung: bewerte(f.roh, f.daten, kontakte, crm, f.heute) }));
  return NextResponse.json({ ok: true, head: h, faelle: bewertungen.length, je_pruefung: passK(bewertungen.map(b => [b.bewertung])), bewertungen: bewertungen.slice(-10) });
}

export async function POST(req: Request) {
  const schranke = modellSchranke(req); if (schranke) return schranke;
  if (zuGross(req, 1000000)) return ZU_GROSS(1000000);
  // Bewertung auslösen (02.11., Prüfung D): Inhaber ODER volles Mitglied des Haushalts — wie die Einstellungen der Heads; Systemlauf ohne Person wie bisher.
  const zugang = await imHaushaltOderSystemlauf(req);
  if (!zugang || (zugang.person !== null && !(await darfSteuern(zugang.person)))) return NextResponse.json({ ok: false, error: NUR_STEUERN }, { status: 403 });
  let b: { head?: string; n?: number; k?: number; modus?: string; vergleich?: boolean };
  try { b = await jsonBegrenzt(req, 1000000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 }); }
  const h = headAus(b.head);
  if (!h) return NextResponse.json({ ok: false, fehler: 'head=sales|marketing|event' }, { status: 400 });
  if (!hasAnthropicKey()) return NextResponse.json({ ok: false, fehler: 'Kein Anthropic-Schlüssel.' }, { status: 400 });
  const n = Math.max(1, Math.min(10, Number(b.n) || 5)), k = Math.max(1, Math.min(3, Number(b.k) || 3));
  const alle = (await loadJson<ReplayStand>(`heads-replay-${h}`))?.faelle ?? [];
  const faelle = alle.filter(f => !b.modus || f.modus === b.modus).slice(-n);
  if (!faelle.length) return NextResponse.json({ ok: false, fehler: 'Noch keine gespeicherten Fälle — erst Läufe machen.' }, { status: 404 });
  const kontakte = (await loadJson<{ kontakte: Kontakt[] }>('kontakte'))?.kontakte ?? [];
  const crm = await ladeCrm();
  const agent = await resolveAgent(AGENT_ID[h]);
  if (b.vergleich === true) {
    // Vergleich der Modellstufen (09.10.): dieselben Fälle mit beiden Sätzen — das Modell je Fall wie im echten Lauf (Review = stark, sonst die
    // Stufe des Heads), nur aus dem jeweiligen Satz. ANTHROPIC_MODEL gilt hier bewusst nicht (sonst verglichen wir nichts).
    const seite = async (satz: StufenSatz): Promise<StufenSeite> => {
      const faelleS: Bewertung[][] = []; let cent = 0, fehlerS = 0;
      for (const f of faelle) {
        const modell = STUFEN_SAETZE[satz][REVIEW_MODI.has(f.modus) ? 'stark' : agent.tier];
        const wdh: Bewertung[] = [];
        for (let i = 0; i < k; i++) {
          const r = await askText({ system: SYSTEM[h], user: '', messages: [{ role: 'user', content: [{ type: 'text', text: datenBlock(f.daten), cache_control: { type: 'ephemeral' } }, { type: 'text', text: aufgabe(f.modus) }] }], model: modell, effort: REVIEW_MODI.has(f.modus) ? 'high' : 'medium', schema: SCHEMA as unknown as Record<string, unknown>, cacheSystem: true, maxTokens: 12000, timeoutMs: 200_000, zweck: `${AGENT_ID[h]}-vergleich`, ki: kiAus(req, ['crm']) });
          if (r.usage) cent += kosten(modell, r.usage.ein, r.usage.aus, r.usage.cacheLesen, r.usage.cacheSchreiben, r.anbieter);
          if (!r.ok) { fehlerS++; break; }
          wdh.push(bewerte(normalisiere(extractJson(r.text), h), f.daten, kontakte, crm, f.heute));
        }
        if (wdh.length) faelleS.push(wdh);
      }
      return { faelle: faelleS, kostenCent: cent, fehler: fehlerS };
    };
    const bisher = await seite('bisher');
    const neu = await seite('neu');
    return NextResponse.json({ ok: true, head: h, k, modelle: { bisher: STUFEN_SAETZE.bisher, neu: STUFEN_SAETZE.neu }, vergleich: stufenVergleichen(bisher, neu) });
  }
  const ergebnis: Bewertung[][] = [];
  const fehler: string[] = [];
  for (const f of faelle) {
    const wdh: Bewertung[] = [];
    const modell = process.env.ANTHROPIC_MODEL ?? (REVIEW_MODI.has(f.modus) ? MODEL_BY_TIER.stark : agent.model);
    for (let i = 0; i < k; i++) {
      const r = await askText({ system: SYSTEM[h], user: '', messages: [{ role: 'user', content: [{ type: 'text', text: datenBlock(f.daten), cache_control: { type: 'ephemeral' } }, { type: 'text', text: aufgabe(f.modus) }] }], model: modell, effort: REVIEW_MODI.has(f.modus) ? 'high' : 'medium', schema: SCHEMA as unknown as Record<string, unknown>, cacheSystem: true, maxTokens: 12000, timeoutMs: 200_000, zweck: `${AGENT_ID[h]}-eval`, ki: kiAus(req, ['crm']) });
      if (!r.ok) { fehler.push(`${f.modus}: ${r.error}`); break; }
      wdh.push(bewerte(normalisiere(extractJson(r.text), h), f.daten, kontakte, crm, f.heute));
    }
    if (wdh.length) ergebnis.push(wdh);
  }
  return NextResponse.json({ ok: true, head: h, faelle: ergebnis.length, k, je_pruefung: passK(ergebnis), fehler });
}
