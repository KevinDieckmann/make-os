// ─── Gespräche zu zweit — Schnittstelle (29.11., Etappe B der privaten App) ─────────────────────────────────────────────────────────
// GET  → Frage des Tages (Rotation nach Tiefe, Stressmodus), Antwort-Schritte, Tiefe-Einstellung, Stressmodus (eigen + „still entlasten“),
//        Wochengespräch mit Makis Vorbereitung (Regelwerk, kein Modell), Angebote „gute Nachricht teilen“ aus eigenen privaten Zielen und
//        Meilensteinen, Konflikt-Reflexion (Drittel des Jahres) — alles in der Sicht der Person (`gespraecheFuerPerson`).
// POST → { aktion, … } (lib/familie/gespraeche-schreiben.ts): reaktion · reaktion-weg · reaktion-gesehen · tiefe · frage-weiter ·
//        frage-tiefe · stress-an · stress-aus · woche-fortschritt · woche-vorhaben · reflexion · reflexion-weg. Änderungen mit Stand (409).
// Nur Haushaltsmitglieder per Sitzung (haushaltVon; „nur Business“ → 403), Dienstweg 403. Die Familie wird nur gelesen. Nichts geht an die KI.
// Glocke nur für eine Antwort auf eine Antwort und eine geteilte Stressphase — Titel ohne Inhalt. Die Reflexion meldet nie etwas.

import { NextResponse } from 'next/server';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { heuteBerlin } from '@/lib/finanzen/haushalt/monat';
import { istDienst } from '@/lib/zugang/dienst';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { ladeKonten } from '@/lib/zugang/konten';
import { loadJson } from '@/lib/store/local-db';
import { melde } from '@/lib/meldungen/melden';
import { WEG } from '@/lib/wege';
import { familieName, startBestand } from '@/lib/familie/speicher';
import { familieFuerPerson } from '@/lib/familie/logik';
import { paarAn } from '@/lib/familie/paar';
import { frageNachId, type TagesFrage } from '@/lib/familie/paar-fragen';
import { HINWEIS_TIEF, zeigtHinweis } from '@/lib/familie/tiefe';
import type { Familie } from '@/lib/familie/typen';
import {
  stressAktiv, frageHeute, ebene4Offen, entlastenFuer, phaseAktiv, wochenTermin, wochenFragen, wochenSaetze, wocheDes, eigeneZielIdeen,
  guteAngebote, reflexionAnbieten, tertialVon, REFLEXION_SCHRITTE, REFLEXION_MINUTEN, ENTLASTEN_TEXT, STRESS_EIGEN_TEXT, type PaarGespraeche,
} from '@/lib/familie/gespraeche';
import { GespraechFehler, gespraecheMitStand, type SchreibKontext } from '@/lib/familie/gespraeche-schreiben';
import { ladeGespraeche, gespraechSchreiben } from '@/lib/familie/gespraeche-server';
import { speicherFuer } from '@/lib/manni/raum';
import { eigeneMeilensteineRoh } from '@/lib/planung/eigene-meilensteine-server';
import { zielImPrivat } from '@/lib/planung/bereich-sicht';
import { ZIEL_HORIZONTE, type ZieleDatei, type Ziel } from '@/lib/planung/typen';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN = () => NextResponse.json({ ok: false, fehler: 'Gespräche zu zweit gibt es nur für Konten mit Haushalt.' }, { status: 403 });

async function zugang(req: Request) {
  if (istDienst(req)) return { fehler: NextResponse.json({ ok: false, fehler: 'Gespräche zu zweit führen nur Menschen.' }, { status: 403 }) };
  const z = await haushaltVon(req);
  if (!z?.haushalt) return { fehler: z ? KEIN() : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 }) };
  return { z: z as { person: string; haushalt: string } };
}

async function mitglieder(haushalt: string) {
  const konten = (await ladeKonten()).konten;
  return konten.filter(k => k.haushalt === haushalt && k.finanzRecht !== 'business').map(k => ({ person: k.speicher, name: k.name.split(' ')[0] || k.speicher }));
}

/** Familie des Haushalts — nur lesen (fehlt sie, der leere Startbestand ohne zu schreiben). */
async function familieRoh(haushalt: string): Promise<Familie> {
  const f = await loadJson<Familie>(familieName(haushalt));
  return { ...startBestand(new Date().toISOString()), ...(f ?? {}) };
}

/** Eigene private Ziele (offen → Fortschritt-Ideen, erledigt → Angebote) und eigene Meilensteine — nur Titel, nur für die Person selbst. */
async function eigenePlanung(person: string) {
  const offen: { titel: string }[] = [];
  const erledigt: { id: string; titel: string; erledigtAm?: string; art: 'ziel' | 'meilenstein' }[] = [];
  try {
    const d = await loadJson<Partial<ZieleDatei>>(speicherFuer('ziele-eigen', person));
    for (const h of ZIEL_HORIZONTE) {
      for (const z of ((d?.[h] ?? []) as Ziel[])) {
        if (!z || typeof z.titel !== 'string' || !zielImPrivat(z)) continue;
        if (z.erledigt) erledigt.push({ id: z.id, titel: z.titel, erledigtAm: z.erledigtAm, art: 'ziel' });
        else if (h === 'jahr' || h === 'quartal' || h === 'monat') offen.push({ titel: z.titel });
      }
    }
  } catch { /* ohne eigene Ziele keine Ideen — kein Fehler */ }
  try {
    for (const m of await eigeneMeilensteineRoh(person)) if (m.erledigt && !m.archiviertAm) erledigt.push({ id: m.id, titel: m.titel, erledigtAm: m.erledigtAm, art: 'meilenstein' });
  } catch { /* wie oben */ }
  return { offen, erledigt };
}

function kontextFuer(g: PaarGespraeche, f: Familie, person: string, personen: string[], heute: string, jetzt: string): SchreibKontext {
  const stress = stressAktiv(g.stressphasen, f.stresschecks, heute);
  const antworten = (f.tagesfragen ?? []).map(a => ({ datum: a.datum, frageId: a.frageId }));
  const sicht = familieFuerPerson(f, person);
  return { person, personen, heute, jetzt, sicht, antworten, stress, frage: frageHeute(g, antworten, stress, heute) };
}

async function antwort(g: PaarGespraeche, f: Familie, person: string, haushalt: string, extra: Record<string, unknown> = {}) {
  const heute = heuteBerlin();
  const mit = await mitglieder(haushalt);
  const personen = mit.map(m => m.person);
  const k = kontextFuer(g, f, person, personen, heute, new Date().toISOString());
  const e = f.einstellungen?.paar;
  const sicht = k.sicht;
  // Wochengespräch: eingefrorene Fragen, sobald jemand eingetragen hat — sonst Makis Vorschlag (für beide derselbe).
  const woche = wocheDes(heute);
  const w = g.wochen.find(x => x.woche === woche);
  const vorwoche = g.wochen.filter(x => x.woche < woche).at(-1);
  const termin = w?.datum ?? wochenTermin(heute, e?.dateSlot ?? null);
  const fragen = (w ? w.fragen.map(id => frageNachId(id)).filter((x): x is TagesFrage => !!x) : wochenFragen(g, k.antworten, k.stress));
  const planung = await eigenePlanung(person);
  const eigenePhase = g.stressphasen.find(p => p.von === person && phaseAktiv(p, heute));
  const name = (p: string) => mit.find(m => m.person === p)?.name ?? 'Dein Gegenüber';
  return NextResponse.json({
    ok: true, person, heute, mitglieder: mit,
    frage: paarAn(e, 'tagesfrage') ? { ...k.frage, hinweis: zeigtHinweis(k.frage) ? HINWEIS_TIEF : null, beantwortet: k.antworten.some(a => a.datum === heute) } : null,
    ebene4Offen: ebene4Offen(g.tiefe, personen),
    gespraeche: gespraecheMitStand(g, person),
    stress: {
      eigen: eigenePhase ? { id: eigenePhase.id, bis: eigenePhase.bis, satz: STRESS_EIGEN_TEXT } : null,
      // Nur geteilte Phasen/Checks der ANDEREN — nie der Gestresste selbst, nie „nur ich“.
      entlasten: paarAn(e, 'stress') ? entlastenFuer(g.stressphasen, sicht.stresschecks, person, heute).map(p => ({ person: p, name: name(p), satz: ENTLASTEN_TEXT })) : [],
    },
    woche: {
      woche, datum: termin, heute: termin === heute, fragen, eingefroren: !!w,
      eintraege: w?.eintraege ?? [], vorhaben: w?.vorhaben ?? null, stand: w ? (gespraecheMitStand({ ...g, wochen: [w] }, person).wochen[0]?.stand ?? null) : null,
      vorwoche: vorwoche?.vorhaben ? { text: vorwoche.vorhaben.text } : null,
      maki: wochenSaetze(w ?? { eintraege: [] }, vorwoche, person, k.stress, termin, heute),
      ideen: eigeneZielIdeen(sicht.visionen ?? [], planung.offen, person, Number(heute.slice(0, 4))),
    },
    angebote: paarAn(e, 'gute-nachrichten') ? guteAngebote(planung.erledigt, (sicht.guteNachrichten ?? []).filter(x => x.von === person).map(x => x.text), heute) : [],
    reflexion: { anbieten: reflexionAnbieten(g.reflexionen, sicht.reparaturen ?? [], person, heute), tertial: tertialVon(heute), schritte: REFLEXION_SCHRITTE, minuten: REFLEXION_MINUTEN },
    ...extra,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: Request) {
  const { z, fehler } = await zugang(req);
  if (!z) return fehler;
  return antwort(await ladeGespraeche(z.haushalt), await familieRoh(z.haushalt), z.person, z.haushalt);
}

export async function POST(req: Request) {
  const { z, fehler } = await zugang(req);
  if (!z) return fehler;
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, 24_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 });
  const f = await familieRoh(z.haushalt);
  const personen = (await mitglieder(z.haushalt)).map(m => m.person);
  const heute = heuteBerlin(), jetzt = new Date().toISOString();
  try {
    const r = await gespraechSchreiben(z.haushalt, b, g => kontextFuer(g, f, z.person, personen, heute, jetzt));
    const link = WEG.familie('wir');
    if (r.neu?.art === 'reaktion') await melde({ an: r.neu.an, art: 'familie', titel: 'Eine Antwort auf deine Antwort', link, von: z.person, bezug: { art: 'familie', id: r.neu.id } });
    if (r.neu?.art === 'stress' && paarAn(f.einstellungen?.paar, 'stress')) for (const p of personen.filter(x => x !== z.person)) await melde({ an: p, art: 'familie', titel: 'Heute vielleicht still entlasten', link, von: z.person, bezug: { art: 'familie', id: r.neu.id } });
    return antwort(r.gespraeche, f, z.person, z.haushalt);
  } catch (e) {
    if (e instanceof GespraechFehler) return NextResponse.json({ ok: false, fehler: e.message, ...(e.aktuell !== undefined ? { aktuell: e.aktuell } : {}) }, { status: e.status });
    throw e;
  }
}
