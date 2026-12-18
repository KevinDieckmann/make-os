// ─── MAKE OS — Ein Rezept zu einem Gericht (26.09.) ─────────────────────────
// POST { name, beschreibung?, text?, tag?, mahlzeit? } → Manni schreibt Zutaten,
// Zubereitung, Dauer, Portionen für die Profile des Haushalts — oder bringt ein
// eingefügtes Rezept (`text`, z. B. aus einer Webseite kopiert) in diese Form.
// Das Rezept wird gespeichert und, wenn Tag/Mahlzeit dabei sind, dem Plan-Feld zugeordnet.
// 08.10. (Kevin): personenneutral — keine Personennamen, keine Variante je Person (`gerichtNeutral`, lib/ernaehrung/neutral.ts).

import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { bauPruefen } from '@/lib/bau/pruefen';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { askJson, hasAnthropicKey, fremd } from '@/lib/anthropic';
import { resolveAgent, disabledResponse } from '@/lib/agent-config';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { privatAusgeblendetFuer } from '@/lib/zugang/konto-sicht-server';
import { modellSchranke } from '@/lib/zugang/umfang';
import { sauberDatei, wendeAn, grenzFehler, neueId, TAGE, MAHLZEITEN, type ErnaehrungFile, type Gericht, type Tag, type Mahlzeit, type Op, PROFIL_DISKRET } from '@/lib/ernaehrung/modell';
import { kiAus } from '@/lib/datenschutz/ki-lauf';
import { profileFuerKi } from '@/lib/datenschutz/gesundheit-ki';
import { namenFuer, gerichtNeutral, ohneNamen } from '@/lib/ernaehrung/neutral';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Ernährung ist Privat-Bereich des Haushalts — ein Konto „nur Business“ (`finanzRecht: 'business'`) bekommt nichts (Gesamtprüfung 12.10.). */
async function zugang(req: Request) {
  const z = await imHaushaltDesInhabers(req);
  if (!z || (await privatAusgeblendetFuer(z.person).catch(() => true))) return null;
  return z;
}

export async function POST(req: Request) {
  const z = await zugang(req);
  if (!z) return NextResponse.json({ error: 'Nur für den Haushalt des Inhabers.' }, { status: 403 });
  const bau = bauPruefen(req); if (bau) return bau;
  const schranke = modellSchranke(req); if (schranke) return schranke;
  let body: { name?: string; beschreibung?: string; text?: string; tag?: string; mahlzeit?: string } = {};
  try { body = await jsonBegrenzt(req); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const name = String(body.name ?? '').trim().slice(0, 120);
  if (!name) return NextResponse.json({ error: 'Gericht fehlt.' }, { status: 400 });
  if (!hasAnthropicKey()) return NextResponse.json({ error: 'Kein Anthropic-Key.' }, { status: 200 });
  const agent = await resolveAgent('health');
  if (!agent.enabled) return NextResponse.json(disabledResponse(agent));

  const f = sauberDatei(await loadJson<ErnaehrungFile>('ernaehrung'));
  // Art. 9 (05.10.): wie der Wochenvorschlag — Gesundheitsangaben nur mit Einwilligung (b) (lib/datenschutz/gesundheit-ki.ts).
  const { profile, mitGesundheit } = await profileFuerKi(f.profile.filter(p => p.konto));
  const system = [
    `Du schreibst EIN Rezept für den Haushalt (${profile.map(p => p.name || p.person).join(' und ') || 'zwei Personen'}) — Alltagsküche, durchhaltbar.`,
    'GRUNDSÄTZE:', f.grundsaetze || 'anti-entzündlich, regelmäßig, einfach',
    profile.length ? 'PROFILE (Unverträgliches und „Nie“ sind absolut):\n' + profile.map(p => `• ${p.name || p.person}: ${[p.bedarf, p.unvertraeglich.length ? `verträgt nicht ${p.unvertraeglich.join(', ')}` : '', p.nie.length ? `nie ${p.nie.join(', ')}` : '', p.gern.length ? `gern ${p.gern.join(', ')}` : ''].filter(Boolean).join('; ')}`).join('\n') : '',
    f.lebensmittel.filter(l => l.bevorzugt).length ? `BEVORZUGT: ${f.lebensmittel.filter(l => l.bevorzugt).map(l => (l.hinweis ? `${l.name} (${l.hinweis})` : l.name)).join('; ')}` : '',
    PROFIL_DISKRET,
    'Antworte NUR als JSON: {"name":"…","zutaten":[{"name":"…","menge":"…"}],"zubereitung":["Schritt 1","…"],"dauerMin":25,"portionen":2,"fuer":["alle"],"tags":["…"]} — Zutaten mit Mengen für alle zusammen, 3–8 Schritte, kein Vorwort.',
  ].filter(Boolean).join('\n');

  const text = String(body.text ?? '').slice(0, 6000).trim();
  const beschreibung = String(body.beschreibung ?? '').slice(0, 400).trim();
  const user = text
    ? `Gericht: ${name}\nBring dieses eingefügte Rezept in die JSON-Form — Mengen und Schritte übernehmen, nichts erfinden, nur kürzen:\n${fremd('rezept-text', text)}`
    : `Gericht: ${name}${beschreibung ? `\nWunsch: ${beschreibung}` : ''}`;
  const r = await askJson<Partial<Gericht>>({ zweck: 'ernaehrung-rezept', ki: kiAus(req, mitGesundheit ? ['allgemein', 'gesundheit'] : ['allgemein']), system, user, maxTokens: 2500, model: agent.model, timeoutMs: 120_000 });
  if (!r.ok || !r.data?.zutaten) return NextResponse.json({ error: r.error ?? 'Kein Rezept erhalten.' }, { status: 200 });

  const jetzt = new Date().toISOString();
  const roh = sauberDatei({ gerichte: [{ ...r.data, name: r.data.name || name, id: neueId('g'), quelle: 'zoe', angelegt: jetzt } as Gericht] }, jetzt).gerichte[0];
  // Personenneutral (08.10.): Namen aller Profile fallen aus Name, Zutaten, Schritten und Tags; `fuer` = alle, für die gekocht wird.
  const verboten = namenFuer(f.profile);
  const gericht = roh ? gerichtNeutral(roh, verboten, profile.map(p => p.name || p.person), ohneNamen(name, verboten) || 'Gericht') : null;
  if (!gericht) return NextResponse.json({ error: 'Rezept unbrauchbar.' }, { status: 200 });

  const ops: Op[] = [{ liste: 'gerichte', op: 'upsert', eintrag: gericht as unknown as Record<string, unknown> }];
  const tag = TAGE.includes(body.tag as Tag) ? (body.tag as Tag) : null;
  const mahlzeit = MAHLZEITEN.some(m => m.k === body.mahlzeit) ? (body.mahlzeit as Mahlzeit) : null;
  if (tag && mahlzeit) ops.push({ feld: 'plan', tag, mahlzeit, wert: f.plan[tag][mahlzeit] || gericht.name, gerichtId: gericht.id });
  // Nie still verwerfen (29.11.): ist die Gerichte-Liste voll, bleibt der Bestand unverändert und die Antwort sagt es (413).
  let grenze: string | null = null;
  const next = await updateJson<ErnaehrungFile>('ernaehrung', current => {
    const r = wendeAn(sauberDatei(current), ops, z.person, jetzt);
    grenze = grenzFehler(r.abgelehnt);
    return grenze ? sauberDatei(current) : r.datei;
  });
  if (grenze) return NextResponse.json({ ok: false, error: grenze }, { status: 413 });
  return NextResponse.json({ ok: true, gericht, planGerichte: next.planGerichte });
}
