// ─── Chat zu zweit — Schnittstelle (28.11.) ─────────────────────────────────────────────────────────────────────────────────
// GET              → jüngste zwei Monate { nachrichten, mitglieder, gelesen, aelter, stand }
// GET ?vor=JJJJ-MM → zwei Monate davor (ältere laden)
// GET ?warte=<stand> → wartet höchstens 25 s auf eine Änderung (kein Abfragen im Sekundentakt), dann wie GET
// POST { aktion: 'senden', id: 'ch-<uuid>', text, antwortAuf? } | { aktion: 'aendern', id, text, monat? } | { aktion: 'entfernen', id, monat? }
//      | { aktion: 'gelesen', bis } | { aktion: 'bestaetigen', id, monat? }
//      | { aktion: 'aufgabe', id, titel, wer, datum?, monat? } → legt über den EINEN Aufgaben-Schreibweg (/api/tasks/create, im Prozess mit
//        derselben Sitzung) eine private Aufgabe an und vermerkt sie an der Nachricht.
// Dringend (`dringend: true` beim Senden): eigene Glocke je Nachricht (wird nicht von der nächsten ersetzt), Bestätigen meldet zurück.
// Nur Haushaltsmitglieder (haushaltVon), ohne Sitzung 401, Dienstweg/Manni nie (keine Person aus dem Kopf ohne Sitzung).
// Nach dem Senden: Glocke an die anderen — Titel ohne Inhalt, Telegram neutral über die Art „familie“.

import { NextResponse } from 'next/server';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { istDienst } from '@/lib/zugang/dienst';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { ladeKonten } from '@/lib/zugang/konten';
import { melde } from '@/lib/meldungen/melden';
import { WEG } from '@/lib/wege';
import { chatLesen, chatSchreiben, chatGelesen, chatWarten, chatNachrichtFinden } from '@/lib/familie/chat-server';
import { ChatFehler, ungelesen, dringendOffen, textSaeubern, type ChatOp } from '@/lib/familie/chat';
import { POST as aufgabeAnlegen } from '@/app/api/tasks/create/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN = () => NextResponse.json({ ok: false, fehler: 'Den Chat gibt es nur für Konten mit Haushalt.' }, { status: 403 });
const ANMELDEN = () => NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });
const WARTE_MS = 25_000;

async function zugang(req: Request) {
  if (istDienst(req)) return { fehler: NextResponse.json({ ok: false, fehler: 'Den Chat lesen und schreiben nur Menschen.' }, { status: 403 }) };
  const z = await haushaltVon(req);
  if (!z?.haushalt) return { fehler: z ? KEIN() : ANMELDEN() };
  return { z };
}

async function mitglieder(haushalt: string) {
  const konten = (await ladeKonten()).konten;
  return konten.filter(k => k.haushalt === haushalt && k.finanzRecht !== 'business').map(k => ({ person: k.speicher, name: k.name.split(' ')[0] || k.speicher }));
}

async function antwort(haushalt: string, person: string, vor?: string, extra: Record<string, unknown> = {}) {
  const s = await chatLesen(haushalt, vor);
  return NextResponse.json({
    ok: true, person, mitglieder: await mitglieder(haushalt),
    nachrichten: s.nachrichten, gelesen: s.kopf.gelesen, aelter: s.aelter, stand: s.stand,
    ungelesen: ungelesen(s.nachrichten, person, s.kopf.gelesen[person]),
    dringend: dringendOffen(s.nachrichten, person).length,
    ...extra,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: Request) {
  const { z, fehler } = await zugang(req);
  if (!z) return fehler;
  const u = new URL(req.url);
  const warte = u.searchParams.get('warte');
  const vor = u.searchParams.get('vor') ?? undefined;
  if (warte && !vor) {
    const jetzt = await chatLesen(z.haushalt);
    if (jetzt.stand === warte) await chatWarten(z.haushalt, WARTE_MS, req.signal);
  }
  return antwort(z.haushalt, z.person, vor);
}

export async function POST(req: Request) {
  const { z, fehler } = await zugang(req);
  if (!z) return fehler;
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, 16_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  try {
    if (b.aktion === 'gelesen') {
      const bis = typeof b.bis === 'string' && !Number.isNaN(Date.parse(b.bis)) ? new Date(Math.min(Date.parse(b.bis), Date.now())).toISOString() : new Date().toISOString();
      await chatGelesen(z.haushalt, z.person, bis);
      return antwort(z.haushalt, z.person);
    }
    if (b.aktion === 'aufgabe') return aufgabeAusNachricht(req, z, b);
    if (b.aktion === 'bestaetigen') {
      const r = await chatSchreiben(z.haushalt, { aktion: 'bestaetigen', id: String(b.id ?? '') }, z.person, b.monat);
      if (!r.schonDa) {
        try { await melde({ an: r.nachricht.von, art: 'familie', titel: 'Deine dringende Nachricht wurde gesehen', link: WEG.chat(), von: z.person, bezug: { art: 'familie', id: `chat-ok-${r.nachricht.id}` } }); } catch { /* Glocke bricht nichts ab */ }
      }
      return antwort(z.haushalt, z.person, undefined, { nachricht: r.nachricht });
    }
    if (b.aktion !== 'senden' && b.aktion !== 'aendern' && b.aktion !== 'entfernen') return NextResponse.json({ ok: false, fehler: 'Unbekannte Aktion.' }, { status: 400 });
    const op = { aktion: b.aktion, id: String(b.id ?? ''), text: b.text, antwortAuf: b.antwortAuf, dringend: b.dringend } as ChatOp;
    const r = await chatSchreiben(z.haushalt, op, z.person, b.monat);
    if (op.aktion === 'senden' && !r.schonDa) {
      for (const m of await mitglieder(z.haushalt)) {
        if (m.person === z.person) continue;
        // Normal: eine ungelesene Meldung je Person reicht (gleiche Art + Bezug ersetzt die vorige). Dringend: je Nachricht eine eigene.
        const dringend = r.nachricht.dringend === true;
        try {
          await melde({
            an: m.person, art: 'familie', titel: dringend ? 'Dringend: neue Nachricht im Chat' : 'Neue Nachricht im Chat', link: WEG.chat(), von: z.person,
            bezug: { art: 'familie', id: dringend ? `chat-dringend-${r.nachricht.id}` : `chat-${z.haushalt}` },
          });
        } catch { /* Glocke bricht nichts ab */ }
      }
    }
    return antwort(z.haushalt, z.person, undefined, { nachricht: r.nachricht });
  } catch (e) {
    if (e instanceof ChatFehler) return NextResponse.json({ ok: false, fehler: e.message }, { status: e.status });
    throw e;
  }
}

const TAG = /^\d{4}-\d{2}-\d{2}$/;
/** Aufgabe aus einer Nachricht — Titel/Person/Tag kommen aus dem kleinen Formular am Chat, der Text der Nachricht steht in der Beschreibung. */
async function aufgabeAusNachricht(req: Request, z: { haushalt: string; person: string }, b: Record<string, unknown>) {
  const id = String(b.id ?? '');
  const quelle = await chatNachrichtFinden(z.haushalt, id);
  if (!quelle || quelle.entfernt) return NextResponse.json({ ok: false, fehler: 'Nachricht nicht gefunden.' }, { status: 404 });
  if (quelle.aufgabeId) return NextResponse.json({ ok: false, fehler: 'Aus dieser Nachricht gibt es schon eine Aufgabe.', aufgabeId: quelle.aufgabeId }, { status: 409 });
  // Ohne eigenen Titel: erste Zeile der Nachricht als Vorschlag (gekürzt mit „…“ — der ganze Text steht in der Beschreibung).
  const erste = quelle.text.split('\n')[0];
  const titel = b.titel !== undefined ? textSaeubern(b.titel) : erste.length > 120 ? `${erste.slice(0, 119)}…` : erste;
  if (titel.length > 300) return NextResponse.json({ ok: false, fehler: 'Titel höchstens 300 Zeichen.' }, { status: 413 });
  const wer = (await mitglieder(z.haushalt)).find(m => m.person === b.wer)?.person ?? z.person;
  const datum = typeof b.datum === 'string' && TAG.test(b.datum) ? b.datum : undefined;
  const beschreibung = `Aus dem Chat: „${quelle.text.length > 1500 ? `${quelle.text.slice(0, 1500)} …` : quelle.text}“\n${WEG.chat()}`;
  const kopf = new Headers(req.headers);
  kopf.set('content-type', 'application/json');
  kopf.delete('content-length');
  const r = await aufgabeAnlegen(new Request(new URL('/api/tasks/create', req.url), {
    method: 'POST', headers: kopf,
    body: JSON.stringify({ title: titel, description: beschreibung, owner: wer, space: 'privat', spaceId: 'privat', priority: quelle.dringend ? 'high' : 'medium', ...(datum ? { dueDate: datum } : {}) }),
  }));
  const j = await r.json().catch(() => ({})) as { ok?: boolean; id?: string; error?: string };
  if (!r.ok || !j.ok || !j.id) return NextResponse.json({ ok: false, fehler: j.error ?? 'Die Aufgabe ließ sich nicht anlegen.' }, { status: r.status >= 400 ? r.status : 500 });
  const v = await chatSchreiben(z.haushalt, { aktion: 'aufgabe-vermerken', id, aufgabeId: j.id }, z.person, b.monat);
  if (wer !== z.person) {
    try { await melde({ an: wer, art: 'familie', titel: 'Neue Aufgabe aus dem Chat', link: WEG.aufgabe(j.id), von: z.person, bezug: { art: 'familie', id: `chat-aufgabe-${j.id}` } }); } catch { /* Glocke bricht nichts ab */ }
  }
  return antwort(z.haushalt, z.person, undefined, { nachricht: v.nachricht, aufgabeId: j.id });
}
