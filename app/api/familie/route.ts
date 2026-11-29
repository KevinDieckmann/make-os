// ─── Familie & Partnerschaft — Schnittstelle ────────────────────────────────
// GET   → Bestand (gefiltert: fremde private Einträge nie), Pflege-Rhythmus,
//         nächstes Paar-Gespräch, wichtige Tage, fällige Kontakte, Frage der Woche
// PATCH → { ops: Einzeländerungen je Liste, felder: einstellungen|profil|vision|ritual }
//         Vision (08.10.): Einträge ändert/löscht nur ihre Anlegerin, sonst 403 (lib/familie/vision.ts).
// Nur Haushaltsmitglieder (haushaltVon, streng). Kein Business-Agent liest das.
// S1 (29.09.): mehr als OPS_MAX Einzeländerungen → 413 (vorher still auf 200 gekürzt); PATCH prüft die Bau-Kennung.
// 29.11. (Go-live privat): jeder Eintrag der allgemeinen Listen trägt `stand`; veraltet → 409 mit `konflikte[]`, ohne Stand = Teil-Merge;
// zu lange Texte → 413 (nie gekürzt); Vision feldweise über `felder.visionTeil` (lib/familie/vision.ts).

import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { bauPruefen } from '@/lib/bau/pruefen';
import { merken } from '@/lib/store/memo';
import { updateJson } from '@/lib/store/local-db';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { heuteBerlin } from '@/lib/finanzen/haushalt/monat';
import { familieName, ladeFamilie, wendeFamilieAn, setzeFelder, startBestand } from '@/lib/familie/speicher';
import { pflegeRhythmus, naechstesGespraech, wichtigeTage, kontaktFaellig, agendaVorbereiten, familieFuerPerson } from '@/lib/familie/logik';
import { LOVEMAP_FRAGEN } from '@/lib/familie/katalog';
import type { Familie } from '@/lib/familie/typen';
import { VisionVerboten } from '@/lib/familie/vision';
import type { ListenOp } from '@/lib/sync';
import { ladeKonten } from '@/lib/zugang/konten';
import { haushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { familieSpiegelNachziehen, spiegelHinweiseMelden } from '@/lib/kalender/spiegel-server';
import { PaarFehler, wendePaarAn, paarMitStand, istPaarListe } from '@/lib/familie/paar-schreiben';
import { familieMitStand } from '@/lib/familie/listen-stand';
import { paarAn, tagesfrageFuer, naechsteDateSlots, neuesDerWoche, fairnessBild, handyfreiJetzt, wertschaetzungErinnern, monatVon, berlinUhrzeit } from '@/lib/familie/paar';
import { melde } from '@/lib/meldungen/melden';
import { WEG } from '@/lib/wege';
import { ladeAufgabenSicht } from '@/lib/aufgaben/sicht';
import { spaceVonAufgabe } from '@/lib/make-one/space-regeln';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN = { ok: false, fehler: 'Familie & Partnerschaft gibt es nur für Konten mit Haushalt. Der Inhaber schaltet das unter Einstellungen › Konto frei.' };

// Sicht der Person: die EINE Filterstelle des Familien-Moduls (`familieFuerPerson`, lib/familie/logik.ts) — dieselbe liest der
// Agenten-Kontext des Heads „Familie & Partnerschaft“.
const sicht = familieFuerPerson;

/** Wer gehört zum Haushalt — für Namen und die Wahl „wer plant, wer trägt“. */
async function mitglieder(haushalt: string) {
  const k = await ladeKonten();
  return k.konten.filter(x => x.haushalt === haushalt).map(x => ({ person: x.speicher, name: x.name.split(' ')[0] || x.speicher }));
}

/**
 * Die Antwort für `person`. Der Sicht-Filter läuft EINMAL hier am Anfang (Praxis-Fund 04.10.: `wichtigeTage` und die Agenda
 * bekamen den ROHEN Bestand → „nur ich“-Einträge der Partnerin standen im Klartext in der Antwort). Jede Ableitung bekommt
 * nur noch den gefilterten Bestand `s` — den rohen `f` sieht hier nichts mehr.
 */
async function antwort(f: Familie, person: string, haushalt: string) {
  const s = sicht(f, person);
  // Archiv (04.10., components/os/familie/ablage.tsx): Erinnerungen, fällige Menschen und Agenda rechnen ohne Archiviertes —
  // der Bestand selbst (`familie`) trägt es weiter, damit die Listen es unter „Archiv“ zeigen.
  const ohneArchiv = <T extends { archiviertAm?: string }>(l: T[]) => l.filter(x => !x.archiviertAm);
  const a = { ...s, tage: ohneArchiv(s.tage), menschen: ohneArchiv(s.menschen), themen: ohneArchiv(s.themen), wuensche: ohneArchiv(s.wuensche), rituale: ohneArchiv(s.rituale), ideen: ohneArchiv(s.ideen) };
  const heute = heuteBerlin();
  const woche = Math.floor(Date.parse(`${heute}T12:00:00Z`) / (7 * 864e5));
  const mit = await mitglieder(haushalt);
  return {
    // Stand je Eintrag (29.11.): Paar-Listen wie bisher, die allgemeinen Listen über `familieMitStand` (lib/familie/listen-stand.ts).
    ok: true, person, familie: familieMitStand(paarMitStand(s), person),
    paar: await paarLage(s, person, mit.map(m => m.person), heute),
    rhythmus: pflegeRhythmus(s, heute),
    gespraech: naechstesGespraech(s.einstellungen, heute, s.gespraeche),
    tage: wichtigeTage(a.tage, heute, 60, s.menschen),
    kontakte: kontaktFaellig(a.menschen, heute),
    frage: LOVEMAP_FRAGEN[woche % LOVEMAP_FRAGEN.length],
    agenda: agendaVorbereiten(a, heute, person),
    mitglieder: mit,
    heute,
  };
}

/**
 * Paar-Funktionen (27.11.): was die Ansicht braucht, aus dem GEFILTERTEN Bestand `s` (nie roh). Ausgeschaltete Funktionen liefern nichts.
 * „Teilen?“-Vorschläge: nur eigene, in den letzten 3 Tagen erledigte Privat-Aufgaben der Person selbst (nur Titel, nie automatisch geteilt).
 */
async function paarLage(s: Familie, person: string, personen: string[], heute: string) {
  const e = s.einstellungen.paar;
  const uhrzeit = berlinUhrzeit();
  const an = (f: Parameters<typeof paarAn>[1]) => paarAn(e, f);
  let teilen: { id: string; titel: string }[] = [];
  if (an('gute-nachrichten')) {
    try {
      const t = await ladeAufgabenSicht(person);
      const ab = new Date(Date.parse(`${heute}T00:00:00Z`) - 3 * 864e5).toISOString();
      const geteilt = new Set((s.guteNachrichten ?? []).filter(g => g.von === person).map(g => g.text));
      teilen = t.tasks.filter(x => x.status === 'done' && x.assignee === person && (x.completedAt ?? '') >= ab && spaceVonAufgabe(x) === 'privat' && !geteilt.has(x.title) && !geteilt.has(`Erledigt: ${x.title}`))
        .slice(0, 3).map(x => ({ id: x.id, titel: x.title }));
    } catch { teilen = []; }
  }
  return {
    aus: e?.aus ?? [],
    frage: an('tagesfrage') ? tagesfrageFuer(s.tagesfragen, heute) : null,
    erinnern: wertschaetzungErinnern(e, person, s.wertschaetzungen, heute, uhrzeit),
    erinnerung: e?.erinnerung?.[person] ?? null,
    slots: an('date-slot') ? naechsteDateSlots(e?.dateSlot, heute) : [],
    handyfrei: an('date-slot') ? { fenster: e?.handyfrei ?? null, jetzt: handyfreiJetzt(e?.handyfrei, uhrzeit) } : null,
    neues: an('neues') ? neuesDerWoche(s.ideen, s.dates, heute) : null,
    fairness: an('fairness') ? { monat: monatVon(heute), bild: fairnessBild(s.karten, personen) } : null,
    teilen,
  };
}

/** Glocke an die anderen im Haushalt — Titel ohne Inhalt (Telegram neutral über die Art „familie“). Fehler brechen nichts ab. */
async function paarMelden(neu: { liste: string; id: string }[], f: Familie, person: string, personen: string[]) {
  const e = f.einstellungen.paar;
  const andere = personen.filter(p => p !== person);
  const link = WEG.familie('wir');
  for (const n of neu.slice(0, 20)) {
    try {
      if (n.liste === 'wertschaetzungen') {
        const w = f.wertschaetzungen.find(x => x.id === n.id);
        if (w && w.an !== person && personen.includes(w.an) && w.sichtbarkeit !== 'nur-ich' && paarAn(e, 'wertschaetzung')) await melde({ an: w.an, art: 'familie', titel: 'Eine Wertschätzung für dich', link, von: person, bezug: { art: 'familie', id: n.id } });
      } else if (n.liste === 'guteNachrichten' && paarAn(e, 'gute-nachrichten')) {
        for (const a of andere) await melde({ an: a, art: 'familie', titel: 'Eine gute Nachricht — frag nach: wann, wie, das Beste?', link, von: person, bezug: { art: 'familie', id: n.id } });
      } else if (n.liste === 'stresschecks' && paarAn(e, 'stress')) {
        const c = (f.stresschecks ?? []).find(x => x.id === n.id);
        if (c && c.sichtbarkeit !== 'nur-ich') for (const a of andere) await melde({ an: a, art: 'familie', titel: 'Ein Stress-Check — schau kurz rein', link, von: person, bezug: { art: 'familie', id: n.id } });
      } else if (n.liste === 'tagesfragen' && paarAn(e, 'tagesfrage')) {
        const t = (f.tagesfragen ?? []).find(x => x.id === n.id);
        if (t) for (const a of andere) if (!(f.tagesfragen ?? []).some(x => x.von === a && x.datum === t.datum)) await melde({ an: a, art: 'familie', titel: 'Eine Antwort auf die Frage von heute ist da — deine öffnet sie', link, von: person, bezug: { art: 'familie', id: `tf-${t.datum}` } });
      }
    } catch { /* melde wirft nie — doppelt gesichert */ }
  }
}

async function spiegelNachziehen(haushalt: string, person: string): Promise<void> {
  try {
    if (haushalt !== await haushaltDesInhabers()) return;
    // F1 #5: Einträge, die nicht gingen, melden (Server-Protokoll + Glocke der Person) — nie mehr still.
    await spiegelHinweiseMelden(await familieSpiegelNachziehen(haushalt, { art: 'person', person }), person);
  } catch (e) {
    // Die Änderung in der Familie steht — der Spiegel wird beim nächsten Mal nachgezogen. Protokoll ohne Inhalte.
    console.warn(`[spiegel] Familie nicht nachgezogen: ${e instanceof Error ? `${e.name}: ${e.message.slice(0, 160)}` : 'Fehler'}`);
  }
}

/** Größte Zahl Einzeländerungen je PATCH — darüber 413, nie still gekürzt. */
const OPS_MAX = 200;

export async function GET(req: Request) {
  const z = await haushaltVon(req);
  if (!z) return NextResponse.json(KEIN, { status: 403 });
  return NextResponse.json(await merken(`familie:${z.haushalt}:${z.person}`, 30_000, async () => antwort(await ladeFamilie(z.haushalt), z.person, z.haushalt)));
}

export async function PATCH(req: Request) {
  const z = await haushaltVon(req);
  if (!z) return NextResponse.json(KEIN, { status: 403 });
  const alterBau = bauPruefen(req); if (alterBau) return alterBau;
  let b: { ops?: ListenOp[]; felder?: Record<string, unknown> };
  try { b = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 }); }
  if (Array.isArray(b.ops) && b.ops.length > OPS_MAX) return NextResponse.json({ ok: false, fehler: `Höchstens ${OPS_MAX} Änderungen auf einmal.` }, { status: 413 });
  const jetzt = new Date().toISOString();
  let abgelehnt = 0, angewandt = 0;
  let f: Familie;
  let paarNeu: { liste: string; id: string }[] = [];
  // Vision (Gegenprüfung 08.10.): eine Anlegerin ohne Konto im Haushalt (gelöscht, umgezogen) sperrt keinen Eintrag mehr.
  const personen = b.felder && 'vision' in b.felder ? new Set((await mitglieder(z.haushalt)).map(m => m.person)) : undefined;
  try {
    f = await updateJson<Familie>(familieName(z.haushalt), cur => {
      let x = { ...startBestand(jetzt), ...(cur ?? {}) };
      const alle = Array.isArray(b.ops) ? b.ops : [];
      // Paar-Listen (27.11.) laufen über ihren eigenen Weg mit Stand (lib/familie/paar-schreiben.ts) — alles oder nichts.
      const ops = alle.filter(o => !istPaarListe(o?.liste)), paarOps = alle.filter(o => istPaarListe(o?.liste));
      const vorher = new Set(x.wertschaetzungen.map(w => w.id));
      if (ops.length) { const r = wendeFamilieAn(x, ops, z.person, jetzt); x = r.familie; abgelehnt = r.abgelehnt; angewandt = r.angewandt; }
      if (paarOps.length) { const r = wendePaarAn(x, paarOps, z.person, heuteBerlin(), jetzt); x = r.familie; angewandt += r.angewandt; paarNeu = r.neu; }
      paarNeu = [...paarNeu, ...x.wertschaetzungen.filter(w => !vorher.has(w.id)).map(w => ({ liste: 'wertschaetzungen', id: w.id }))];
      if (b.felder) x = setzeFelder(x, b.felder, z.person, jetzt, personen);
      return x;
    });
  } catch (e) {
    // Vision (08.10., Kevin): fremde Einträge ändert/löscht nur ihre Anlegerin — abgelehnt, NICHTS gespeichert (auch nicht die Ops).
    // Doppelte Kennungen (Gegenprüfung 08.10.) → 400.
    if (e instanceof VisionVerboten) return NextResponse.json({ ok: false, fehler: e.message, ...(e.konflikte ? { konflikte: e.konflikte } : {}) }, { status: e.status });
    // Paar-Funktionen (27.11.): Stand veraltet → 409 mit dem aktuellen Eintrag (nur eigene), Grenzen → 413, fremd → 403. Nichts gespeichert.
    if (e instanceof PaarFehler) return NextResponse.json({ ok: false, fehler: e.message, ...(e.konflikte ? { konflikte: e.konflikte } : {}) }, { status: e.status });
    throw e;
  }
  // Spiegel im Kalender nachziehen (29.09., K5): Date verschoben/abgesagt, Gespräch ausgefallen, Uhrzeit/Wochentag
  // geändert → der iCloud-Termin folgt (lib/kalender/spiegel-server.ts). Im Hintergrund; nur die Familie des Inhabers.
  if ((Array.isArray(b.ops) && b.ops.some(o => o?.liste === 'dates' || o?.liste === 'gespraeche')) || (b.felder && 'einstellungen' in b.felder)) void spiegelNachziehen(z.haushalt, z.person);
  if (paarNeu.length) await paarMelden(paarNeu, f, z.person, (await mitglieder(z.haushalt)).map(m => m.person));
  return NextResponse.json({ ...(await antwort(f, z.person, z.haushalt)), angewandt, abgelehnt });
}
