// ─── Vision Control › Stadt-Blick (19.12.): GET ?stadt= → Verzeichnis · GET ?stadt=&bild=<ort|karte>&stufe=2k|8k → das Luftbild ──────────────
// Öffentliche Luftbilder und reine Geografie (lib/welt/staedte.ts) — kein Personenbezug, nichts aus Beständen. Nur Haushalt des Inhabers (wie alle
// Wege von Vision Control). Ohne `bild`: Städte mit Orten und Fakten, nur soweit ihre Bilder auf dieser Instanz liegen (`verfuegbar`). Mit `bild`:
// genau eine Datei aus dem Bilder-Ordner — der Pfad entsteht nur aus Kennungen des Verzeichnisses (`bildPfad`), unbekannt → 404. Lange zwischengespeichert.
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { STAEDTE, BILD_STUFEN, type BildStufe } from '@/lib/welt/staedte';
import { bildPfad, verfuegbar } from '@/lib/welt/stadt-bilder';
import { etagAus, jsonAntwort, unveraendert } from '@/lib/http/json-antwort';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const u = new URL(req.url);
  const bild = u.searchParams.get('bild');
  if (bild) {
    const stufe = (u.searchParams.get('stufe') ?? '2k') as BildStufe;
    if (!(BILD_STUFEN as readonly string[]).includes(stufe)) return Response.json({ ok: false, fehler: 'Stufe ist 2k oder 8k.' }, { status: 400 });
    const p = bildPfad(u.searchParams.get('stadt') ?? '', bild, stufe);
    const st = p ? await fs.stat(p).catch(() => null) : null;
    if (!p || !st?.isFile()) return Response.json({ ok: false, fehler: 'Dieses Bild gibt es hier nicht.' }, { status: 404 });
    const etag = `"welt-${bild}-${stufe}-${st.size}-${Math.round(st.mtimeMs)}"`;
    if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
    // Sicherheitsprüfung 19.12. (d5): als Strom ausliefern — ein scharfes Bild (bis ~13 MB) liegt nie ganz im Arbeitsspeicher, auch nicht bei
    // einem Rundgang in mehreren Tabs gleichzeitig.
    return new Response(Readable.toWeb(createReadStream(p)) as ReadableStream, {
      headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(st.size), ETag: etag, 'Cache-Control': 'private, max-age=604800', 'X-Content-Type-Options': 'nosniff' },
    });
  }
  const da = await verfuegbar();
  const staedte = STAEDTE.flatMap(s => {
    const v = da.find(x => x.stadt === s.id);
    if (!v) return [];
    return [{ ...s, orte: s.orte.filter(o => v.orte.find(x => x.id === o.id)?.vorschau).map(o => ({ ...o, scharf: !!v.orte.find(x => x.id === o.id)?.scharf })) }];
  });
  const daten = { ok: true, staedte };
  const etag = etagAus('welt-stadt', String(JSON.stringify(daten).length) + staedte.map(s => s.orte.length).join('.'));
  return unveraendert(req, etag) ?? jsonAntwort(req, daten, etag);
}
