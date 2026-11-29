// ─── Ziele & Zukunft · Familienrunde — EINE Lese-/Schreibstelle (29.11., Private App Etappe C) ─────────────────────────────────────
// Bestände `paar-zukunft--<haushalt>` (lib/familie/zukunft.ts) und `familienrunde--<haushalt>` (lib/familie/familienrunde.ts), Fotos der
// Traumkarten im Ordner `traumkarten-bilder` der Bild-Ablage (lib/store/bild-ablage.ts: verschlüsselt, atomar, AAD Ordner/Name). Geschrieben
// wird nur hier, in EINER Sperre je Bestand; teure Arbeit (Bild prüfen) außerhalb der Sperre. Nur Server.

import { randomUUID } from 'node:crypto';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { fingerabdruck } from '@/lib/store/fingerabdruck';
import { bildAblegen, bildOeffnen, bildEntfernen } from '@/lib/store/bild-ablage';
import { ladeKonten } from '@/lib/zugang/konten';
import { localDay } from '@/lib/zeit';
import { ZukunftFehler } from './zukunft-grund';
import { zukunftSaeubern, zukunftAnwenden, traumBildSetzen, type Zukunft, type ZukunftOp } from './zukunft';
import { rundenSaeubern, rundeAnwenden, type RundenBestand } from './familienrunde';

export const zukunftName = (haushalt: string) => `paar-zukunft--${haushalt}`;
export const rundeName = (haushalt: string) => `familienrunde--${haushalt}`;
export const TRAUM_BILD_ORDNER = 'traumkarten-bilder' as const;

/** Stand = Fingerabdruck der Sicht (wie lib/familie/listen-stand.ts) — ohne das Antwort-Feld `stand` selbst. */
export const fp = (v: unknown): string => {
  if (v && typeof v === 'object' && !Array.isArray(v) && 'stand' in (v as Record<string, unknown>)) { const { stand: _s, ...r } = v as Record<string, unknown>; return fingerabdruck(r); }
  return fingerabdruck(v as Record<string, unknown>);
};

/** Konten des Haushalts (Speichername + Vorname) — Namen nie im Code. */
export async function mitgliederVon(haushalt: string): Promise<{ person: string; name: string }[]> {
  return (await ladeKonten()).konten.filter(k => k.haushalt === haushalt).map(k => ({ person: k.speicher, name: k.name.split(' ')[0] || k.speicher }));
}

export async function ladeZukunft(haushalt: string): Promise<Zukunft> {
  return zukunftSaeubern(await loadJson<Zukunft>(zukunftName(haushalt)));
}

/** Änderungen in EINER Sperre (wirft `ZukunftFehler` → nichts gespeichert). Fotos gelöschter Karten danach aus der Ablage. */
export async function zukunftSchreiben(haushalt: string, ops: readonly ZukunftOp[], person: string, jetzt = new Date()): Promise<Zukunft> {
  const personen = (await mitgliederVon(haushalt)).map(m => m.person);
  let bildWeg: string[] = [];
  const n = await updateJson<Zukunft>(zukunftName(haushalt), cur => {
    const r = zukunftAnwenden(zukunftSaeubern(cur), ops, person, personen, jetzt.toISOString(), localDay(jetzt), fp);
    bildWeg = r.bildWeg;
    return r.zukunft;
  });
  for (const b of bildWeg) await bildEntfernen(TRAUM_BILD_ORDNER, b).catch(() => {});
  return zukunftSaeubern(n);
}

// ── Fotos der Traumkarten ───────────────────────────────────────────────────────────────────────────────────────────────────────
export const TRAUM_BILD_MAX = 2 * 1024 * 1024;
const TYPEN: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const traumBildNameOk = (n: string) => /^tb-[a-f0-9-]{36}\.(jpg|png|webp)$/.test(n);

/** Bild prüfen (Typ an den ersten Bytes, Größe → 413) — rein bis auf die Kennung. */
export function traumBildPruefen(dataUrl: unknown): { bytes: Buffer; name: string } {
  const m = typeof dataUrl === 'string' ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl) : null;
  if (!m) throw new ZukunftFehler('Nur Fotos als JPEG, PNG oder WebP.', 400);
  const bytes = Buffer.from(m[2], 'base64');
  if (bytes.length > TRAUM_BILD_MAX) throw new ZukunftFehler('Das Foto ist zu groß (höchstens 2 MB) — nichts gespeichert.', 413);
  const kopf = bytes.subarray(0, 4).toString('hex');
  const echt = m[1] === 'image/jpeg' ? kopf.startsWith('ffd8ff') : m[1] === 'image/png' ? kopf === '89504e47' : bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!echt) throw new ZukunftFehler('Die Datei ist kein echtes Foto.', 400);
  return { bytes, name: `tb-${randomUUID()}.${TYPEN[m[1]]}` };
}

/** Foto an eine sichtbare Traumkarte hängen: erst ablegen (außerhalb der Sperre), dann in der Sperre setzen; das alte Foto fällt weg. */
export async function traumBildSpeichern(haushalt: string, id: string, dataUrl: unknown, person: string, jetzt = new Date()): Promise<Zukunft> {
  const { bytes, name } = traumBildPruefen(dataUrl);
  await bildAblegen(TRAUM_BILD_ORDNER, name, bytes);
  let alt: string | null = null;
  try {
    const n = await updateJson<Zukunft>(zukunftName(haushalt), cur => {
      const r = traumBildSetzen(zukunftSaeubern(cur), id, { name, von: person }, person, jetzt.toISOString());
      alt = r.altesBild;
      return r.zukunft;
    });
    if (alt) await bildEntfernen(TRAUM_BILD_ORDNER, alt).catch(() => {});
    return zukunftSaeubern(n);
  } catch (e) {
    await bildEntfernen(TRAUM_BILD_ORDNER, name).catch(() => {});
    throw e;
  }
}

export async function traumBildEntfernen(haushalt: string, id: string, person: string, jetzt = new Date()): Promise<Zukunft> {
  let alt: string | null = null;
  const n = await updateJson<Zukunft>(zukunftName(haushalt), cur => {
    const r = traumBildSetzen(zukunftSaeubern(cur), id, null, person, jetzt.toISOString());
    alt = r.altesBild;
    return r.zukunft;
  });
  if (alt) await bildEntfernen(TRAUM_BILD_ORDNER, alt).catch(() => {});
  return zukunftSaeubern(n);
}

export async function traumBildLesen(name: string): Promise<{ daten: Buffer; mime: string } | null> {
  if (!traumBildNameOk(name)) return null;
  const daten = await bildOeffnen(TRAUM_BILD_ORDNER, name).catch(() => null);
  if (!daten) return null;
  const ext = name.split('.').pop()!;
  return { daten, mime: ext === 'jpg' ? 'image/jpeg' : `image/${ext}` };
}

/** Art. 17: Fotos entfernen (Namen aus `zukunftOhnePerson`). */
export async function traumBilderEntfernen(namen: readonly string[]): Promise<number> {
  let n = 0;
  for (const b of namen) if (traumBildNameOk(b)) { await bildEntfernen(TRAUM_BILD_ORDNER, b).catch(() => {}); n++; }
  return n;
}

// ── Familienrunde ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function ladeRunden(haushalt: string): Promise<RundenBestand> {
  return rundenSaeubern(await loadJson<RundenBestand>(rundeName(haushalt)));
}

/** Eine Runde ändern — mit Stand (Fingerabdruck der Runde) gegen gleichzeitiges Schreiben (409 + aktueller Eintrag). */
export async function rundeSchreiben(haushalt: string, op: { op: 'upsert' | 'weg'; eintrag?: Record<string, unknown>; id?: string; stand?: string }, person: string, jetzt = new Date()): Promise<RundenBestand> {
  const n = await updateJson<RundenBestand>(rundeName(haushalt), cur => {
    const b = rundenSaeubern(cur);
    const id = String(op.op === 'weg' ? (op.id ?? op.eintrag?.id) : op.eintrag?.id ?? '');
    const alt = b.runden.find(r => r.id === id);
    if (alt && typeof op.stand === 'string' && fp(alt) !== op.stand) throw new ZukunftFehler('Inzwischen hat jemand anderes diese Runde geändert — deine Fassung ist nicht gespeichert.', 409, [{ bereich: 'runden', id, aktuell: alt }]);
    return rundeAnwenden(b, op, person, jetzt.toISOString(), localDay(jetzt));
  });
  return rundenSaeubern(n);
}
