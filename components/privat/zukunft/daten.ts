'use client';

// ─── Ziele & Zukunft — Datenweg im Browser (29.11., Etappe C) ───────────────────────────────────────────────────────────────────
// Gelesen und geschrieben NUR über /api/familie/zukunft (Sicht der Person, Stand je Eintrag). Jede Änderung schickt den Stand mit, den der
// Browser zuletzt vom Server bekam; 409 → die eigene Fassung bleibt im Formular stehen, die Seite zeigt den Serverstand und den Satz dazu.
// Aufgaben entstehen nur per Klick über den offiziellen Schreibweg /api/tasks/create (Space Privat).

import { useCallback, useEffect, useState } from 'react';
import type { ZukunftSicht, ZukunftOp } from '@/lib/familie/zukunft';
import type { InterviewSchritt } from '@/lib/familie/traumkarte';

export interface ZukunftDaten extends ZukunftSicht { ok: true; person: string; heute: string; mitglieder: { person: string; name: string }[]; interview: InterviewSchritt[] }

export function useZukunft() {
  const [d, setD] = useState<ZukunftDaten | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = useCallback(async () => {
    const r = await fetch('/api/familie/zukunft', { cache: 'no-store' }).then(x => x.json()).catch(() => null);
    if (r?.ok) { setD(r); setFehler(null); } else setFehler(typeof r?.fehler === 'string' ? r.fehler : 'Gerade nicht erreichbar — bitte gleich noch einmal.');
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  /** Änderungen senden — `true`, wenn gespeichert. Bei 409 kommt der aktuelle Stand mit und ersetzt die Sicht. */
  const senden = useCallback(async (ops: ZukunftOp[]): Promise<boolean> => {
    const r = await fetch('/api/familie/zukunft', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops }) })
      .then(async x => ({ status: x.status, j: await x.json().catch(() => ({})) }))
      .catch(() => ({ status: 0, j: { fehler: 'Keine Verbindung — nichts gespeichert.' } as Record<string, unknown> }));
    if (r.status === 200 && r.j.ok) { setD(r.j as ZukunftDaten); setFehler(null); return true; }
    if (r.status === 409 && r.j.aktuell && d) setD({ ...d, ...(r.j.aktuell as ZukunftSicht) });
    setFehler(typeof r.j.fehler === 'string' ? r.j.fehler : 'Nicht gespeichert — bitte noch einmal versuchen.');
    return false;
  }, [d]);

  const name = useCallback((p: string) => (p === 'beide' ? 'Beide' : d?.mitglieder.find(m => m.person === p)?.name ?? 'Dein Gegenüber'), [d]);
  return { d, fehler, setFehler, laden, senden, name };
}
export type ZukunftApi = ReturnType<typeof useZukunft>;

/** Erster Schritt / Ergebnis als Aufgabe — offizieller Schreibweg, Space Privat. Liefert die Kennung oder einen Fehlersatz. */
export async function alsAufgabe(titel: string, o: { wer?: string; wann?: string; beschreibung?: string } = {}): Promise<{ id: string } | { fehler: string }> {
  const body: Record<string, unknown> = { title: titel.slice(0, 300), space: 'privat', spaceId: 'privat', priority: 'medium' };
  if (o.wer && o.wer !== 'beide') body.owner = o.wer;
  if (o.wann) body.dueDate = o.wann;
  if (o.beschreibung) body.description = o.beschreibung.slice(0, 4000);
  const r = await fetch('/api/tasks/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(async x => ({ ok: x.ok, j: await x.json().catch(() => ({})) })).catch(() => ({ ok: false, j: {} as Record<string, unknown> }));
  return r.ok && r.j.ok && typeof r.j.id === 'string' ? { id: r.j.id } : { fehler: typeof r.j.error === 'string' ? r.j.error : 'Aufgabe nicht angelegt.' };
}

/** Ein Date in Familie vormerken (vorhandener Schreibweg PATCH /api/familie). */
export async function alsDate(titel: string, person: string, datum: string): Promise<boolean> {
  const { neueKennung } = await import('@/lib/kennung');
  const r = await fetch('/api/familie', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops: [{ liste: 'dates', op: 'upsert', eintrag: { id: neueKennung('d'), titel: titel.slice(0, 120), ideeId: null, datum, planer: person, status: 'geplant', neuesErlebnis: false, nachklang: [] } }] }) });
  const j = await r.json().catch(() => ({}));
  return r.ok && !!j.ok;
}

/** Foto verkleinern (längste Seite 1600 px, JPEG ~0.82) — vor dem Hochladen, damit es unter 2 MB bleibt. */
export async function fotoVerkleinern(datei: File): Promise<string> {
  const url = URL.createObjectURL(datei);
  try {
    const img = await new Promise<HTMLImageElement>((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => nein(new Error('Kein Bild')); i.src = url; });
    const f = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}
