// ─── MAKE OS — Manni plant die Essens-Woche für den Haushalt ───────────────
// POST { hinweis?, gaeste?: string[] } → Vorschlag: 7 Tage × 3 Mahlzeiten, je
// Gericht ein Rezept (Zutaten, Zubereitung, Dauer, Portionen, für wen) und die
// Einkaufsliste mit Menge und Kategorie. Seit 26.09. für ALLE Profile des
// Haushalts (Konten + gewählte Gäste): gemeinsame Gerichte, passend für alle — seit 08.10.
// (Kevin) ohne Variante je Person und ohne Personennamen (`lib/ernaehrung/neutral.ts`). Bevorzugte Lebensmittel zuerst; was im Vorrat ist, wird
// verbraucht und steht nicht auf der Liste. NUR ein Vorschlag — übernommen
// wird per Klick. Kein Medizin-/Ernährungsrat. Seit 09.10. kennt der Prompt die Belastungstage des Haushalts (Trainingsplan bzw.
// Strain der Personen mit Einwilligung (b)) — nur als Wochentage, nie mit Namen.

import { jsonBegrenzt } from '@/lib/zugang/json-grenze';
import { nurHaushalt } from '@/lib/zugang/tor';
import { NextResponse } from 'next/server';
import { bauPruefen } from '@/lib/bau/pruefen';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { askJson, hasAnthropicKey, fremd } from '@/lib/anthropic';
import { resolveAgent, disabledResponse } from '@/lib/agent-config';
import { logRun } from '@/lib/agent-log';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { privatAusgeblendetFuer } from '@/lib/zugang/konto-sicht-server';
import { modellSchranke } from '@/lib/zugang/umfang';
import { TAGE, MAHLZEITEN, KATEGORIEN, sauberDatei, neueId, kategorieRaten, gleichesLebensmittel, type ErnaehrungFile, type Tag, type Mahlzeiten, type Gericht, type EinkaufPosten, type PlanGerichte, type Kategorie, PROFIL_DISKRET } from '@/lib/ernaehrung/modell';
import { kiAus } from '@/lib/datenschutz/ki-lauf';
import { profileFuerKi } from '@/lib/datenschutz/gesundheit-ki';
import { namenFuer, ohneNamen, gerichtNeutral, begruendungNeutral } from '@/lib/ernaehrung/neutral';
import { belastungsZeile } from '@/lib/ernaehrung/orientierung';
import { belastungFuerHaushalt } from '@/lib/ernaehrung/orientierung-server';
import { localDay } from '@/lib/zeit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CARE = 'Alltagsküche, kein Medizin- oder Ernährungsrat — Unverträglichkeiten und Krankheiten gehören zu Arzt/Ernährungsberatung.';

const profilText = (p: ErnaehrungFile['profile'][number]) => [
  `• ${p.name || p.person}${p.konto ? '' : ' (Gast)'}:`,
  p.bedarf ? `Bedürfnisse/Regeln: ${p.bedarf}` : '',
  p.unvertraeglich.length ? `Verträgt nicht: ${p.unvertraeglich.join(', ')}` : '',
  p.nie.length ? `Nie: ${p.nie.join(', ')}` : '',
  p.gern.length ? `Gern: ${p.gern.join(', ')}` : '',
  p.ziel ? `Ziel: ${p.ziel}` : '',
].filter(Boolean).join(' ');

const VORSCHLAG = 'ernaehrung-vorschlag';

/** Ernährung ist Privat-Bereich des Haushalts — ein Konto „nur Business“ (`finanzRecht: 'business'`) bekommt nichts (Gesamtprüfung 12.10.). */
async function zugang(req: Request) {
  const z = await imHaushaltDesInhabers(req);
  if (!z || (await privatAusgeblendetFuer(z.person).catch(() => true))) return null;
  return z;
}

/** Der abgelegte Vorschlag (höchstens 14 Tage alt). */
export async function GET(req: Request) {
  if (!(await zugang(req))) return nurHaushalt();
  const s = await loadJson<{ zeit: string; vorschlag: unknown }>(VORSCHLAG);
  const frisch = s && Date.now() - Date.parse(s.zeit) < 14 * 864e5 ? s : null;
  return NextResponse.json({ ok: true, ...(frisch ?? { zeit: null, vorschlag: null }) }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const z = await zugang(req);
  if (!z) return NextResponse.json({ error: 'Nur für den Haushalt des Inhabers.' }, { status: 403 });
  const bau = bauPruefen(req); if (bau) return bau;
  const schranke = modellSchranke(req); if (schranke) return schranke;
  let body: { hinweis?: string; gaeste?: string[] } = {};
  try { body = await jsonBegrenzt(req); } catch { /* leer ok */ }
  const ablegen = (body as { ablegen?: boolean })?.ablegen === true;
  if (!hasAnthropicKey()) return NextResponse.json({ error: 'Kein Anthropic-Key.' }, { status: 200 });
  const agent = await resolveAgent('health');
  if (!agent.enabled) return NextResponse.json(disabledResponse(agent));

  const f = sauberDatei(await loadJson<ErnaehrungFile>('ernaehrung'));
  const gaeste = new Set(Array.isArray(body.gaeste) ? body.gaeste.map(String) : []);
  // Art. 9 (05.10.): Bedürfnisse/Unverträglichkeiten nur mit Einwilligung (b) der Person an die KI — sonst (und für Gäste
  // immer) nur als neutrale Küchenregel „nie“ (lib/datenschutz/gesundheit-ki.ts).
  const { profile, mitGesundheit: profilGesundheit } = await profileFuerKi(f.profile.filter(p => p.konto || gaeste.has(p.person)));
  // Belastungstage (09.10.): harte Trainingstage im Haushalt → dort kohlenhydratreicher. Nur aus Personen mit Einwilligung (b), nur
  // Wochentage, nie Namen oder Werte (lib/ernaehrung/orientierung-server.ts). Ohne (b) bleibt der Prompt wie bisher.
  const belastung = await belastungFuerHaushalt(f.profile.filter(p => p.konto).map(p => p.person), localDay()).catch(() => ({ tage: [], mitGesundheit: false }));
  const mitGesundheit = profilGesundheit || belastung.mitGesundheit;
  const namen = profile.map(p => p.name || p.person);
  const bevorzugt = f.lebensmittel.filter(l => l.bevorzugt).map(l => (l.hinweis ? `${l.name} (${l.hinweis})` : l.name));
  const vorrat = f.vorrat.map(v => (v.menge ? `${v.name} (${v.menge})` : v.name));
  // Eure gespeicherten Gerichte — Lieblinge zuerst; passt eines, soll es genau so heißen (dann hängt das Rezept schon dran).
  const gespeichert = f.gerichte.slice().sort((a, b) => Number(b.favorit) - Number(a.favorit)).slice(0, 40).map(g => `${g.favorit ? '★ ' : ''}${g.name}${g.tags.length ? ` [${g.tags.join(', ')}]` : ''}`);

  const system = [
    `Du planst die Essens-Woche eines Haushalts — Alltagsküche für ${namen.length ? namen.join(' und ') : 'zwei Personen'}. Dein Job: eine Woche, die sie wirklich durchhalten.`,
    'GRUNDSÄTZE (verbindlich):', f.grundsaetze || 'anti-entzündlich, regelmäßig, einfach',
    profile.length ? 'PROFILE (verbindlich — Unverträgliches und „Nie“ sind absolut):\n' + profile.map(profilText).join('\n') : 'PROFILE: keine hinterlegt — plane ausgewogen.',
    bevorzugt.length ? `BEVORZUGTE LEBENSMITTEL (zuerst nehmen, so benennen): ${bevorzugt.join('; ')}` : '',
    vorrat.length ? `VORRAT ZUHAUSE (verbrauchen! kommt NICHT auf die Einkaufsliste): ${vorrat.join('; ')}` : '',
    belastungsZeile(belastung.tage),
    gespeichert.length ? `UNSERE GERICHTE (★ = Lieblinge; gern wieder einplanen, dann EXAKT diesen Namen verwenden und KEIN neues Rezept dafür schreiben): ${gespeichert.join('; ')}` : '',
    'REGELN:',
    '- Je Mahlzeit EIN Gericht, Name max 8 Wörter. Nur gemeinsame Gerichte, die für alle passen — keine Variante je Person.',
    PROFIL_DISKRET,
    '- Frühstück und Mittag alltagstauglich schnell; 2–3 Gerichte dürfen sich wiederholen (Meal-Prep), aber nicht alles. Abends leicht. Freitag/Samstag darf EIN Genuss-Gericht sein.',
    '- Zu JEDEM verschiedenen Gericht ein Rezept: Zutaten mit Menge (für alle Personen zusammen), Zubereitung in 3–7 kurzen Schritten, Dauer in Minuten, Portionen.',
    '- EINKAUFSLISTE: alle nötigen Zutaten der Woche, gebündelt und dedupliziert, abzüglich Vorrat, mit Menge und Kategorie aus: ' + KATEGORIEN.map(k => k.id).join(', ') + '. 15–35 Posten.',
    'Antworte NUR als JSON: {"begruendung":"1-2 Sätze","plan":{"mo":{"fruehstueck":"…","mittag":"…","abend":"…"},…,"so":{…}},"gerichte":[{"name":"…","zutaten":[{"name":"…","menge":"…"}],"zubereitung":["…"],"dauerMin":20,"portionen":2,"fuer":["alle"],"tags":["schnell"]}],"einkauf":[{"text":"…","menge":"…","kategorie":"obst-gemuese"}]}',
  ].filter(Boolean).join('\n');

  const user = body.hinweis ? fremd('hinweis', `Hinweis für diese Woche: ${String(body.hinweis).slice(0, 300)}`) : 'Plane eine normale Woche.';

  const r = await askJson<{ begruendung?: string; plan?: Partial<Record<Tag, Partial<Mahlzeiten>>>; gerichte?: unknown[]; einkauf?: unknown[] }>({
    zweck: 'ernaehrung-vorschlag', ki: kiAus(req, mitGesundheit ? ['allgemein', 'gesundheit'] : ['allgemein']), system, user, maxTokens: 12000, model: agent.model, timeoutMs: 240_000,
  });
  if (!r.ok || !r.data?.plan) return NextResponse.json({ error: r.error ?? 'Kein Vorschlag erhalten.' }, { status: 200 });

  const jetzt = new Date().toISOString();
  // Personenneutral (08.10., Kevin): Namen aller Profile + Gäste fallen aus jedem Text der Antwort — dieselbe Funktion für Plan und
  // Gericht, damit der Plan sein Rezept weiter findet (lib/ernaehrung/neutral.ts).
  const verboten = namenFuer(f.profile, [...gaeste]);
  const neutral = (x: unknown) => ohneNamen(String(x ?? '').slice(0, 200), verboten);
  const plan = {} as Record<Tag, Mahlzeiten>;
  for (const t of TAGE) {
    const m = r.data.plan[t] ?? {};
    plan[t] = { fruehstueck: neutral(m.fruehstueck), mittag: neutral(m.mittag), abend: neutral(m.abend) };
  }
  // Rezepte säubern, Ids vergeben, dem Plan zuordnen (Name → Rezept).
  const gerichte: Gericht[] = sauberDatei({ gerichte: (Array.isArray(r.data.gerichte) ? r.data.gerichte : []).map(g => ({ ...(g as object), id: neueId('g'), quelle: 'zoe', angelegt: jetzt })) as Gericht[] }, jetzt).gerichte
    .map(g => gerichtNeutral(g, verboten, namen));
  const planGerichte: PlanGerichte = {};
  for (const t of TAGE) for (const m of MAHLZEITEN) {
    const name = plan[t][m.k];
    if (!name) continue;
    // Ein gespeichertes Gericht gewinnt vor einem neu geschriebenen — das Rezept bleibt eures.
    const alt = f.gerichte.find(x => x.name.toLowerCase() === name.toLowerCase());
    const g = alt ?? gerichte.find(x => x.name.toLowerCase() === name.toLowerCase()) ?? gerichte.find(x => gleichesLebensmittel(x.name, name));
    if (g) planGerichte[t] = { ...(planGerichte[t] ?? {}), [m.k]: g.id };
  }
  const einkauf: EinkaufPosten[] = (Array.isArray(r.data.einkauf) ? r.data.einkauf : []).map(x => {
    const o = (x && typeof x === 'object' ? x : { text: x }) as { text?: unknown; menge?: unknown; kategorie?: unknown };
    const text = ohneNamen(String(o.text ?? '').slice(0, 120).trim(), verboten);
    const kategorie = KATEGORIEN.some(k => k.id === o.kategorie) ? (o.kategorie as Kategorie) : kategorieRaten(text);
    return { id: neueId('e'), text, erledigt: false, ...(o.menge && ohneNamen(String(o.menge).slice(0, 30), verboten) ? { menge: ohneNamen(String(o.menge).slice(0, 30), verboten) } : {}), kategorie, quelle: 'plan' as const };
  }).filter(p => p.text && !f.vorrat.some(v => gleichesLebensmittel(v.name, p.text))).slice(0, 60);

  // Neu geschriebene Rezepte, die es schon gibt, nicht doppelt anlegen.
  const neueGerichte = gerichte.filter(g => !f.gerichte.some(x => x.name.toLowerCase() === g.name.toLowerCase()));
  await logRun('health', 'Essens-Woche vorgeschlagen', { posten: einkauf.length, gerichte: neueGerichte.length, personen: namen.length }, { person: z.person });
  const antwort = { begruendung: begruendungNeutral(String(r.data.begruendung ?? '').slice(0, 400), verboten), plan, planGerichte, gerichte: neueGerichte, einkauf, hinweis: CARE };
  // Hintergrundlauf (Manni, Takt): der Vorschlag wartet auf der Ernährungs-Seite, bis ihn jemand übernimmt oder ein neuer kommt (27.09.).
  if (ablegen) await updateJson<{ zeit: string; vorschlag: typeof antwort }>(VORSCHLAG, () => ({ zeit: jetzt, vorschlag: antwort })).catch(() => { /* nur im Lauf-Text */ });
  // `gesundheit` (09.10., KI-Etiketten): standen Gesundheitsangaben der Profile im Prompt? Wer den Text weitergibt (Manni `run_agent`), trägt
  // dann das Etikett — nur in der Antwort, nie im abgelegten Vorschlag.
  return NextResponse.json({ ...antwort, abgelegt: ablegen, gesundheit: mitGesundheit });
}
