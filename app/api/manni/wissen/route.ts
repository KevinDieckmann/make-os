// ─── MAKE OS — Wissen (Route) ───────────────────────────────────────────────
// 24.09.: „Obsidian soll Nr. 1 Wissensbank sein." Diese Route ist die
// Leseseite dafür — dieselben Funktionen, die Manni benutzt, mit derselben
// Sicht: gezeigt wird nur, was die angemeldete Person sehen darf
// (Vertraulichkeitsregeln im Vault, umgesetzt in lib/manni/vault.ts).
//
//   GET ?frage=…[&bereich=…]         Suche
//   GET ?notiz=<Kennung|Wikilink>    eine Notiz ganz
//   GET ?neueste=1[&bereich=…]       die zuletzt geänderten
//   GET (ohne)                       Stand: Zahlen je Quelle und Bereich
//   POST { frage, verlauf }          mit dem Brain chatten (lib/manni/brain-chat.ts)
//
// Geschrieben wird hier nichts. Das Brain wird in Obsidian gepflegt.
// 09.10.: die Person kommt aus dem Tor (kein Rückfall auf eine feste Person), die Sicht aus den Konten (`sichtAufloesen`).

import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { WISSEN_GRENZEN, wissenVerlaufZuGross } from '@/lib/manni/wissen-grenzen';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { NextResponse } from 'next/server';
import { bestand, darfSehen, neueste, notiz, suche, sichtAufloesen, WURZELN } from '@/lib/manni/vault';
import { frageBrain, type Zug } from '@/lib/manni/brain-chat';
import { hasAnthropicKey } from '@/lib/anthropic';
import { modellSchranke } from '@/lib/zugang/umfang';
import { sichtDerAnfrage } from '@/lib/zugang/sicht-bereich';
import { KI_SCHLUESSEL_FEHLT } from '@/lib/betrieb/betreiber';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Längste Frage an den Brain-Chat (Zeichen) — darüber 413, nie gekürzt. */
const FRAGE_MAX = WISSEN_GRENZEN.frage;

const zahl = (v: string | null, std: number, max: number) => Math.max(1, Math.min(max, Number(v) || std));

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const p = new URL(req.url).searchParams;
  const sicht = await sichtAufloesen({ person: zugang.person });
  const bereich = p.get('bereich')?.trim() || undefined;

  const frage = p.get('frage')?.trim();
  if (frage) {
    const d = await suche(frage.slice(0, 300), zahl(p.get('anzahl'), 12, 30), sicht, bereich);
    return NextResponse.json({ ok: true, ...d });
  }

  const id = p.get('notiz')?.trim();
  if (id) {
    const d = await notiz(id, 60_000, sicht);
    return NextResponse.json(d, { status: d.ok ? 200 : 404 });
  }

  if (p.get('neueste')) {
    const liste = await neueste(sicht, zahl(p.get('anzahl'), 30, 80), bereich);
    return NextResponse.json({ ok: true, notizen: liste });
  }

  const b = await bestand(p.get('frisch') === '1');
  const sichtbar = b.notizen.filter(n => darfSehen(n, sicht));
  const zaehle = (liste: typeof sichtbar, schluessel: (n: (typeof sichtbar)[number]) => string) => {
    const z: Record<string, number> = {};
    for (const n of liste) z[schluessel(n)] = (z[schluessel(n)] ?? 0) + 1;
    return z;
  };
  return NextResponse.json({
    ok: true,
    person: sicht.person,
    notizen: sichtbar.length,
    gesamt: b.notizen.length,
    privat: sichtbar.filter(n => n.scope === 'privat').length,
    jeWurzel: zaehle(sichtbar, n => n.wurzel),
    jeBereich: zaehle(sichtbar, n => n.bereich),
    wurzeln: WURZELN.map(w => ({ id: w.id, name: w.name, obsidian: `obsidian://open?vault=${encodeURIComponent(w.obsidian)}` })),
    dubletten: b.dubletten,
    privatUebersprungen: b.privatUebersprungen,
    dauerMs: b.dauerMs,
  });
}

/** Mit dem Brain chatten: eine Frage, dazu der bisherige Verlauf (nur Text). */
export async function POST(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const schranke = modellSchranke(req); if (schranke) return schranke;
  let b: { frage?: unknown; verlauf?: unknown };
  // 19.12. (c3): kleine Körpergrenze statt 20 MB — der Chat trägt nur Text; darüber 413.
  try { b = await jsonBegrenzt(req, WISSEN_GRENZEN.koerper); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein gültiges JSON.' }, { status: 400 }); }
  // 19.12. (Härtung b): nie still kürzen — eine Frage über der Grenze bekommt 413 mit Satz (vorher `.slice(0, 1500)`).
  const frage = String(b.frage ?? '').trim();
  if (!frage) return NextResponse.json({ ok: false, fehler: 'Frage fehlt.' }, { status: 400 });
  if (frage.length > FRAGE_MAX) return NextResponse.json({ ok: false, fehler: `Die Frage ist zu lang (höchstens ${FRAGE_MAX} Zeichen) — bitte kürzer fassen. Nichts gesendet.` }, { status: 413 });
  // 19.12. (c3): Verlauf über der Grenze → 413 mit Satz statt still die ältesten Züge bzw. lange Züge abzuschneiden.
  const verlaufFehler = wissenVerlaufZuGross(b.verlauf);
  if (verlaufFehler) return NextResponse.json({ ok: false, fehler: verlaufFehler }, { status: 413 });
  if (!hasAnthropicKey()) {
    return NextResponse.json({ ok: false, fehler: `Ohne KI kann das Brain nicht antworten. ${KI_SCHLUESSEL_FEHLT}` });
  }
  const verlauf: Zug[] = Array.isArray(b.verlauf)
    ? (b.verlauf as { rolle?: unknown; text?: unknown }[])
        .filter(z => (z?.rolle === 'ich' || z?.rolle === 'brain') && typeof z.text === 'string')
        .map(z => ({ rolle: z.rolle as Zug['rolle'], text: String(z.text) }))
    : [];
  try {
    const d = await frageBrain(frage, verlauf, { person: zugang.person }, sichtDerAnfrage(req));
    return NextResponse.json(d);
  } catch (err) {
    return NextResponse.json({ ok: false, fehler: err instanceof Error ? err.message.slice(0, 200) : 'Unbekannter Fehler.' });
  }
}
