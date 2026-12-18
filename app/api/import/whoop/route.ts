// ─── MAKE OS — Whoop-Export einlesen ────────────────────────────────────────
// Die Whoop-Mail meldet nur, dass ein Export bereitsteht; die Zahlen stecken
// im ZIP dahinter. Drei Wege hinein (24.09.):
//   POST { csv }              die Zyklen-Tabelle als Text (wie bisher)
//   POST FormData „datei"     das ZIP oder die CSV aus der Dateiauswahl
//   POST { ausDownloads }     der neueste my_whoop_data_*.zip im Downloads-
//                             Ordner dieses Rechners — ein Klick nach dem Download
// Die Regeln stehen in lib/whoop-export.ts. Bestehende Tage werden je Feld ergänzt (Herkunft `whoop-export`, 08.10.):
// eigene Notizen, Handwerte und Werte der WHOOP-Schnittstelle bleiben stehen; `behalten` zählt abweichende Altwerte ohne Herkunft. Geschrieben wird in den Bestand der
// angemeldeten Person.

import { jsonBegrenzt, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { AUF_DEM_MAC } from '@/lib/mac';
import { readdir, readFile, stat } from 'fs/promises';
import { homedir } from 'os';
import { join } from 'path';
import { gunzipSync } from 'zlib';
import { updateJson } from '@/lib/store/local-db';
import { speicherFuer } from '@/lib/manni/raum';
import { zipEintrag, zyklenLesen, einmischen, istZyklenDatei } from '@/lib/whoop-export';
import type { VitalsLog } from '@/lib/vitals';
import { nurInhaber } from '@/lib/zugang/haushalt-inhaber';
import { laufPerson } from '@/lib/finanzen/haushalt/zugriff';
import { gesundheitSchreibSperre } from '@/lib/datenschutz/gesundheit-einwilligung';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DOWNLOADS = join(homedir(), 'Downloads');

/** ZIP oder CSV → Tabellentext. */
function tabelleAus(roh: Buffer, name: string): string | null {
  // Whoop liefert das ZIP von S3 mit gzip-Hülle aus; Browser packen sie aus, curl nicht.
  const buf = roh[0] === 0x1f && roh[1] === 0x8b ? gunzipSync(roh) : roh;
  if (/\.zip$/i.test(name) || buf.readUInt32LE(0) === 0x04034b50) return zipEintrag(buf, istZyklenDatei);
  return buf.toString('utf8');
}

async function neuesterExport(): Promise<{ pfad: string; name: string; zeit: Date } | null> {
  const namen = (await readdir(DOWNLOADS).catch(() => [] as string[])).filter(n => /^my_whoop_data.*\.zip$/i.test(n));
  const mit = await Promise.all(namen.map(async n => ({ pfad: join(DOWNLOADS, n), name: n, zeit: (await stat(join(DOWNLOADS, n))).mtime })));
  return mit.sort((a, b) => b.zeit.getTime() - a.zeit.getTime())[0] ?? null;
}

/** GET → welcher Export läge im Downloads-Ordner bereit (für den Knopf). */
export async function GET(req: Request) {
  if (!(await nurInhaber(req))) return NextResponse.json({ ok: false, error: 'Nur für den Inhaber.' }, { status: 403 });
  // Art. 9 (05.10.): erfasst wird nur mit Einwilligung (a) der Person (Bestand: wie bisher, bis sie erklärt).
  // Die Person der Anfrage (09.10., mehrere Inhaber): geprüft wird ihre Einwilligung, nicht die des Haupt-Inhabers; der Systemlauf
  // ohne Person rechnet als Haupt-Inhaber (`laufPerson`, kein fester Name).
  { const sperre = await gesundheitSchreibSperre(await laufPerson(req)); if (sperre) return sperre; }
  // Auf dem Server gibt es keinen Downloads-Ordner — die Oberfläche zeigt dann nur die Dateiauswahl (26.09.).
  const n = AUF_DEM_MAC ? await neuesterExport() : null;
  return NextResponse.json({ ok: true, aufDemMac: AUF_DEM_MAC, downloads: n ? { name: n.name, zeit: n.zeit.toISOString() } : null });
}

export async function POST(req: Request) {
  if (!(await nurInhaber(req))) return NextResponse.json({ ok: false, error: 'Nur für den Inhaber.' }, { status: 403 });
  // Geschrieben wird in den Bestand der Person der Anfrage — vorher ihre Einwilligung (a) prüfen (wie GET; 09.10.).
  const person = await laufPerson(req);
  { const sperre = await gesundheitSchreibSperre(person); if (sperre) return sperre; }
  let csv: string | null = null, quelle = '';
  const typ = req.headers.get('content-type') ?? '';
  try {
    if (typ.includes('multipart/form-data')) {
      const f = (await req.formData()).get('datei');
      if (!f || typeof f === 'string') return NextResponse.json({ ok: false, error: 'Keine Datei erhalten.' }, { status: 400 });
      csv = tabelleAus(Buffer.from(await f.arrayBuffer()), f.name); quelle = f.name;
    } else {
      const body = await jsonBegrenzt(req, JSON_GROSS) as { csv?: string; ausDownloads?: boolean };
      if (body.ausDownloads) {
        const n = await neuesterExport();
        if (!n) return NextResponse.json({ ok: false, error: 'Im Downloads-Ordner liegt kein Whoop-Export (my_whoop_data_….zip). Erst in der Whoop-Mail auf „Daten herunterladen" klicken.' }, { status: 404 });
        csv = tabelleAus(await readFile(n.pfad), n.name); quelle = n.name;
      } else { csv = String(body.csv ?? ''); quelle = 'Text'; }
    }
  } catch { return NextResponse.json({ ok: false, error: 'Die Anfrage war nicht lesbar.' }, { status: 400 }); }
  if (!csv) return NextResponse.json({ ok: false, error: 'Im ZIP fehlt „physiologische_zyklen.csv".' }, { status: 400 });

  const r = zyklenLesen(csv);
  if (!r.ok) return NextResponse.json({ ok: false, error: r.fehler }, { status: 400 });

  let zahlen = { neu: 0, aktualisiert: 0, behalten: 0 };
  // Je Person eigener Bestand — der Export einer Person landet bei ihr (24.09.). Seit 08.10. je Feld mit Herkunft `whoop-export`:
  // die WHOOP-Schnittstelle überschreibt diese Werte später; Handwerte und Werte der Schnittstelle bleiben (lib/whoop-export.ts).
  await updateJson<VitalsLog>(speicherFuer('vitals', person), current => {
    const bestand = current && typeof current === 'object' && !Array.isArray(current) ? current : {};
    const m = einmischen(bestand, r.tage); zahlen = { neu: m.neu, aktualisiert: m.aktualisiert, behalten: m.behalten };
    return m.log;
  });
  const tage = Object.keys(r.tage).sort();
  const bis = tage[tage.length - 1];
  return NextResponse.json({ ok: true, quelle, tage: tage.length, ...zahlen, uebersprungen: r.ohneWerte, von: tage[0], bis, letzter: r.tage[bis] });
}
