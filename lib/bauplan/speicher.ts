// ─── Bauplan — Speicher (Server) ────────────────────────────────────────────
// Eine Datei „backlog“ ({ items, etappen }), geschrieben nur über updateJson —
// jede Handlung ist eine Einzeländerung, so überschreiben sich Kevin, Malin,
// Manni und der Loop nie gegenseitig. Bilder liegen daneben als Dateien unter
// <daten>/bauplan-bilder (nie im Repo, mit der nächtlichen Sicherung gesichert) — seit 05.10. verschlüsselt und atomar
// (lib/store/bild-ablage.ts, vorher Klartext unter process.cwd()/.data — auch im Test, jetzt im Datenordner).
// Löschfrist der Bildschirmfotos (DSGVO 05.10.): lib/bauplan/bilder-frist.ts — 90 Tage nach Abschluss, verwaiste nach 7 Tagen.

import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { datenOrdner, loadJson, updateJson } from '@/lib/store/local-db';
import { bildAblegen, bildEntfernen, bildOeffnen } from '@/lib/store/bild-ablage';
import { bilderFaellig, VERWAIST_TAGE } from './bilder-frist';
import { startKarten, mitBlock, type BacklogItem } from '@/lib/make-one/backlog-data';
import { istBetreiberInstanz } from '@/lib/betrieb/betreiber-server';
import { neueKarte, bildNameOk, type BauplanDatei } from './board';
import { neueKennung } from '@/lib/kennung';

export async function ladeBauplan(): Promise<BauplanDatei> {
  const f = await loadJson<BauplanDatei>('backlog');
  // Block beim Lesen übersetzen (09.10.: die frühere Personen-Kennung gilt als „inhaber“ — gespeichert bleibt sie bis zur Änderung).
  if (f && Array.isArray(f.items) && f.items.length) return { items: f.items.map(mitBlock), etappen: f.etappen ?? [] };
  // Der Startbestand (Entwickler-Backlog des Herstellers) nur in der Betreiber-Instanz (15.10., Abnahme 2 A2) — sonst ein leeres Board.
  return { items: startKarten(await istBetreiberInstanz(), new Date().toISOString()), etappen: f?.etappen ?? [] };
}

export async function aendereBauplan(mut: (d: BauplanDatei) => BauplanDatei): Promise<BauplanDatei> {
  const betreiber = await istBetreiberInstanz();
  const d = await updateJson<BauplanDatei>('backlog', cur => {
    const basis: BauplanDatei = cur && Array.isArray(cur.items) && cur.items.length ? { ...cur, etappen: cur.etappen ?? [] } : { items: startKarten(betreiber, new Date().toISOString()), etappen: cur?.etappen ?? [] };
    return mut(basis);
  });
  return { ...d, items: d.items.map(mitBlock) };
}

/** Neue Karte oben in „Ideen“ — aus dem Formular, dem Knopf auf jeder Seite oder von Manni. */
export async function karteAnlegen(roh: Record<string, unknown>, von: string): Promise<BacklogItem | null> {
  const jetzt = new Date().toISOString();
  const karte = neueKarte(roh, von, jetzt, neueKennung('bp'));
  if (!karte) return null;
  await aendereBauplan(d => ({ ...d, items: [karte, ...d.items] }));
  return karte;
}

const BILDER = 'bauplan-bilder' as const;
/** Ordner der Bildschirmfotos (für die Löschfrist) — derselbe, den lib/store/bild-ablage.ts beschreibt. */
const bilderOrdner = () => path.join(datenOrdner(), BILDER);
const TYPEN: Record<string, { ext: string; mime: string }> = { 'image/jpeg': { ext: 'jpg', mime: 'image/jpeg' }, 'image/png': { ext: 'png', mime: 'image/png' }, 'image/webp': { ext: 'webp', mime: 'image/webp' } };
export const BILD_MAX_BYTES = 3 * 1024 * 1024;

/** Ein Bildschirmfoto ablegen (data-URL). Prüft Typ an den ersten Bytes, nicht nur am Etikett. */
export async function bildSpeichern(dataUrl: string): Promise<{ name: string } | { fehler: string }> {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return { fehler: 'Nur JPEG, PNG oder WebP.' };
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > BILD_MAX_BYTES) return { fehler: 'Bild zu groß (höchstens 3 MB).' };
  const echt = buf.subarray(0, 4).toString('hex');
  const passt = m[1] === 'image/jpeg' ? echt.startsWith('ffd8ff') : m[1] === 'image/png' ? echt === '89504e47' : buf.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!passt) return { fehler: 'Die Datei ist kein echtes Bild.' };
  const name = `${randomUUID()}.${TYPEN[m[1]].ext}`;
  await bildAblegen(BILDER, name, buf);
  return { name };
}

export async function bildLesen(name: string): Promise<{ daten: Buffer; mime: string } | null> {
  if (!bildNameOk(name)) return null;
  const daten = await bildOeffnen(BILDER, name).catch(() => null);
  if (!daten) return null;
  const ext = name.split('.').pop()!;
  return { daten, mime: ext === 'jpg' ? 'image/jpeg' : `image/${ext}` };
}

/**
 * Löschfrist der Bildschirmfotos (Löschfristen-Lauf): fällige Dateien weg, ihre Namen aus den Karten. `grenze` = Stichtag der Frist
 * „bauplan-bilder“ (JJJJ-MM-TT); verwaiste Bilder nach VERWAIST_TAGE. Gibt die Zahl gelöschter Dateien zurück.
 */
export async function bauplanBilderAufraeumen(grenze: string, jetzt = new Date()): Promise<number> {
  const namen = (await fs.readdir(bilderOrdner()).catch(() => [] as string[])).filter(bildNameOk);
  if (!namen.length) return 0;
  const dateien = await Promise.all(namen.map(async name => ({ name, tag: new Date((await fs.stat(path.join(bilderOrdner(), name))).mtimeMs).toISOString().slice(0, 10) })));
  const grenzeVerwaist = new Date(jetzt.getTime() - VERWAIST_TAGE * 86_400_000).toISOString().slice(0, 10);
  const weg = new Set(bilderFaellig((await ladeBauplan()).items, dateien, grenze, grenzeVerwaist));
  if (!weg.size) return 0;
  // Erst die Karten (kein Verweis ins Leere), dann die Dateien.
  await aendereBauplan(d => (d.items.some(k => (k.bilder ?? []).some(b => weg.has(b)))
    ? { ...d, items: d.items.map(k => (k.bilder ?? []).some(b => weg.has(b)) ? { ...k, bilder: (k.bilder ?? []).filter(b => !weg.has(b)) } : k) }
    : d));
  for (const n of weg) await bildEntfernen(BILDER, n); // über die Ablage: wartet auf ein laufendes Schreiben desselben Bildes
  return weg.size;
}
