// ─── MAKE OS — Meeting-Verlauf ──────────────────────────────────────────────
// Kevins Ansage: „Ich würde gerne einen kleinen Skriptverlauf haben, dass jedes
// einzelne Skript, wo wir drin waren, dahintergelegt ist — abgeglichen mit dem
// Kalender und den Terminen."
//
// Bisher war jedes Protokoll nach der Sitzung weg. Jetzt bleibt es liegen, mit
// dem Termin verknüpft, aus dem es stammt. Gepflegt wird der Termin weiter im
// Apple-Kalender — MAKE OS liest ihn nur und hängt das Protokoll daran.

import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { NextResponse } from 'next/server';
import { loadJson, updateJson } from '@/lib/store/local-db';

import { localDay } from '@/lib/zeit';
import { neueKennung } from '@/lib/kennung';
import { personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { bauPruefen } from '@/lib/bau/pruefen';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Punkt { text: string; wer?: string; frist?: string }
export interface Meeting {
  id: string;
  /** YYYY-MM-DD */
  datum: string;
  titel: string;
  /** Der Termin aus dem Kalender, zu dem das Protokoll gehört. */
  terminId?: string;
  terminTitel?: string;
  /** Das Skript, aus dem gelesen wurde — gekürzt, aber nachlesbar. */
  transcript?: string;
  zusammenfassung?: string;
  entscheidungen?: string[];
  aufgaben?: Punkt[];
  angelegt: string;
  /** 23.12. (Meeting-Automatik): Speichername der Person, die das Protokoll gespeichert hat — setzt NUR der Server (Sitzung), nie aus dem Körper.
   *  Nur Protokolle MIT `von` wertet Manni im Hintergrund aus (für genau diese Person); Altbestand ohne `von` nie. */
  von?: string;
}
interface Datei { meetings: Meeting[] }

// 24.12.: nie still kürzen (Regel „Nie abschneiden, ablehnen“) — ein NEUES Protokoll über der Grenze wird mit 413 abgelehnt, der Bestand bleibt ganz.
const GRENZE = 1000;
class ZuVieleMeetings extends Error {}
const text = (v: unknown, n = 200) => String(v ?? '').trim().slice(0, n);
const tag = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : localDay());

function sauber(m: Partial<Meeting>, _i: number): Meeting | null {
  const titel = text(m.titel, 160);
  const zus = text(m.zusammenfassung, 2000);
  if (!titel && !zus) return null;
  return {
    id: text(m.id, 40) || neueKennung('mt'),
    datum: tag(m.datum),
    titel: titel || 'Meeting',
    terminId: m.terminId ? text(m.terminId, 120) : undefined,
    terminTitel: m.terminTitel ? text(m.terminTitel, 160) : undefined,
    transcript: m.transcript ? text(m.transcript, 20000) : undefined,
    zusammenfassung: zus || undefined,
    entscheidungen: (Array.isArray(m.entscheidungen) ? m.entscheidungen : []).slice(0, 30).map(x => text(x, 400)).filter(Boolean),
    aufgaben: (Array.isArray(m.aufgaben) ? m.aufgaben : []).slice(0, 40).map(p => ({
      text: text(p?.text, 300),
      wer: p?.wer ? text(p.wer, 60) : undefined,
      frist: p?.frist ? text(p.frist, 40) : undefined,
    })).filter(p => p.text),
    angelegt: typeof m.angelegt === 'string' ? m.angelegt : new Date().toISOString(),
  };
}

export async function GET(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  const f = await loadJson<Datei>('meetings');
  const meetings = (Array.isArray(f?.meetings) ? f.meetings : [])
    .slice().sort((a, b) => (b.datum ?? '').localeCompare(a.datum ?? ''));
  return NextResponse.json({ meetings, anzahl: meetings.length });
}

/** Ein Protokoll anhängen oder aktualisieren — die übrigen bleiben unberührt. */
export async function POST(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  // 23.12. (Sicherheits-Audit): geteilter Bestand, und seit der Meeting-Automatik stößt ein Speichern eine Auswertung im Hintergrund an —
  // ein Tab aus einem alten Bau bekommt 409 „bitte neu laden“ (Dienstweg und Aufrufe ohne Kennung bleiben, wie bauPruefen es regelt).
  const alterBau = bauPruefen(req); if (alterBau) return alterBau;
  let body: Partial<Meeting>;
  try { body = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const m = sauber(body, 0);
  const person = personStreng(req);
  if (!m) return NextResponse.json({ ok: false, error: 'Weder Titel noch Zusammenfassung.' }, { status: 400 });

  let next: Datei;
  try { next = await updateJson<Datei>('meetings', current => {
    const f = current ?? { meetings: [] };
    f.meetings = Array.isArray(f.meetings) ? f.meetings : [];
    const i = f.meetings.findIndex(x => x.id === m.id);
    // 23.12. (Sicherheitsprüfung): `von` nur beim Anlegen. Ein Altprotokoll ohne `von` bleibt ohne; ändert eine ANDERE Person ein Protokoll,
    // fällt `von` weg — sonst würde die Meeting-Automatik deren Text im Namen (Schalter, Budget, Stapel) der ersten Person auswerten.
    if (i >= 0) { const alt = f.meetings[i]; const { von: _alt, ...rest } = { ...alt, ...m }; void _alt; f.meetings[i] = { ...rest, ...(alt.von && alt.von === person ? { von: alt.von } : {}) }; }
    else { if (f.meetings.length >= GRENZE) throw new ZuVieleMeetings(); f.meetings.push({ ...m, ...(person ? { von: person } : {}) }); }
    f.meetings.sort((a, b) => (b.datum ?? '').localeCompare(a.datum ?? ''));
    return f;
  }); } catch (e) {
    if (e instanceof ZuVieleMeetings) return NextResponse.json({ ok: false, error: `Höchstens ${GRENZE} Protokolle — bitte ältere löschen, bevor ein neues dazukommt. Nichts wurde gekürzt.` }, { status: 413 });
    throw e;
  }
  // 19.12. (Gespräch → Kontakt): hängt am Termin ein Kontakt der Markttraktion, bekommt die Person EINE neutrale Meldung „Protokoll liegt bereit“ —
  // ausgewertet wird nichts (kein Modell), erst wenn sie Manni darum bittet. Wirft nie; ohne Person (Dienstweg) passiert nichts.
  if (person) await (await import('@/lib/manni/gespraech-auswerten-server')).auswertungAnbieten(person, m).catch(() => false);
  return NextResponse.json({ ok: true, id: m.id, anzahl: next.meetings.length });
}

export async function DELETE(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  const alterBau = bauPruefen(req); if (alterBau) return alterBau;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ ok: false, error: 'id fehlt.' }, { status: 400 });
  const next = await updateJson<Datei>('meetings', current => {
    const f = current ?? { meetings: [] };
    f.meetings = (f.meetings ?? []).filter(m => m.id !== id);
    return f;
  });
  return NextResponse.json({ ok: true, anzahl: next.meetings.length });
}
