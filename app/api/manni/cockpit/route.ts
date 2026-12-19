// ─── Cockpit-Übernahme (13.12., MANNI_PLAN.md › 8): einen Reiter der Steuer-Tabelle einmal in die Aufgaben holen ──────────────────────
// POST { aktion: 'vorschau' | 'uebernehmen', art, csv, zuordnung } — Regeln rein in lib/manni/cockpit-import.ts.
// POST { aktion, quelle: 'brain', zuordnung } (14.12.) — dasselbe für die jüngste Aufgaben-Notiz im Vault (NUR lesen; lib/manni/brain-import.ts).
// Nur Business (Projekt „Geschäftsführung“ je Business-Space), nur Personen im Haushalt des Inhabers, nie ein Konto „operativ“ (Management).
// Geschrieben NUR über `aufgabenAendern` (Stand, Verlauf, Protokoll, Meldungen); feste Kennungen → dieselbe Zeile zweimal = keine Dublette,
// eine schon vorhandene Aufgabe bleibt unangetastet (was in MAKE OS seitdem geändert wurde, gewinnt).
import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers, nurHaushalt, firmenFinanzenGesperrt, nurOperativ } from '@/lib/zugang/tor';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { bauPruefen } from '@/lib/bau/pruefen';
import { werAus } from '@/lib/store/aenderungsprotokoll';
import { aufgabenAendern, haushaltPersonen, keineOps } from '@/lib/aufgaben/speicher';
import { bereichVonSpace } from '@/lib/aufgaben/struktur';
import { BUSINESS_GESELLSCHAFTEN } from '@/lib/einheiten';
import { COCKPIT_GRENZEN, COCKPIT_PROJEKT_TITEL, REITER, cockpitListeId, cockpitProjektId, cockpitVorschau, type ReiterArt, type Zuordnung } from '@/lib/manni/cockpit-import';
import type { CockpitZeile } from '@/lib/manni/cockpit-import';
import { BRAIN_AUFGABEN_ORDNER, BRAIN_GRENZEN, brainVorschau, juengsteAufgabenNotiz } from '@/lib/manni/brain-import';
import type { AufgabenListe, Project, Task } from '@/types/tasks';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const fehler = (status: number, text: string) => NextResponse.json({ ok: false, fehler: text, error: text }, { status });

/** Erlaubte Ziel-Spaces: nur die Business-Gesellschaften der Instanz (nie Privat, keine Mandanten-Räume). */
const businessSpaces = (): string[] => BUSINESS_GESELLSCHAFTEN.filter(g => bereichVonSpace(g) === 'business');

function zuordnungAus(roh: unknown, erlaubt: string[], personen: string[]): Zuordnung | null {
  const z = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  const vorgabe = typeof z.vorgabeSpace === 'string' && erlaubt.includes(z.vorgabeSpace) ? z.vorgabeSpace : erlaubt[0];
  if (!vorgabe) return null;
  const karte = (x: unknown, passt: (w: string) => boolean): Record<string, string> => {
    const aus: Record<string, string> = {};
    if (x && typeof x === 'object') for (const [k, v] of Object.entries(x as Record<string, unknown>).slice(0, 50)) if (typeof v === 'string' && passt(v) && k.length <= 80) aus[k] = v;
    return aus;
  };
  return { vorgabeSpace: vorgabe, firma: karte(z.firma, w => erlaubt.includes(w)), wer: karte(z.wer, w => personen.includes(w)) };
}

export async function POST(req: Request) {
  if (await firmenFinanzenGesperrt(req)) return nurOperativ();
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  if (zugang.dienst) return fehler(403, 'Die Übernahme startet nur eine Person von Hand.');
  const bau = bauPruefen(req); if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt<Record<string, unknown>>(req, COCKPIT_GRENZEN.csvZeichen * 2 + 64 * 1024); } catch (e) { return jsonZuGross(e) ?? fehler(400, 'Kein gültiges JSON.'); }
  // Sicherheitsprüfung 19.12. (N8): die Brain-Übernahme liest eine Notiz des Vaults (Titel von Aufgaben, die auch Privates tragen können) —
  // nie für ein Konto „nur Business“. Die CSV-Übernahme bleibt (sie schreibt nur in Business-Gesellschaften).
  if (b?.quelle === 'brain') {
    const { privatAusgeblendetFuer } = await import('@/lib/zugang/konto-sicht-server');
    if (await privatAusgeblendetFuer(zugang.person).catch(() => true)) return fehler(403, 'Die Übernahme aus dem Brain gibt es nur für Konten mit Zugang zu beiden Bereichen.');
    return brainUebernahme(req, b, zugang.person);
  }
  const art = b?.art as ReiterArt;
  if (!art || !(art in REITER)) return fehler(400, 'Welcher Reiter? aufgaben · fristen · entscheidungen · parkplatz.');
  if (typeof b.csv !== 'string') return fehler(400, 'Die CSV-Datei fehlt.');
  const erlaubt = businessSpaces();
  const personen = (await haushaltPersonen()).map(p => p.speicher);
  const zuordnung = zuordnungAus(b.zuordnung, erlaubt, personen);
  if (!zuordnung) return fehler(409, 'In dieser Instanz gibt es keine Business-Gesellschaft — erst unter Unternehmen anlegen.');
  const v = cockpitVorschau(art, b.csv, zuordnung, zugang.person, personen);
  if (v.fehler) return fehler(v.fehler.includes('zu groß') || v.fehler.includes('Zu viele') ? 413 : 400, v.fehler);

  if (b.aktion === 'vorschau') {
    // Roh gelesen mit Grund: nur „gibt es diese feste Kennung schon“ (auch im Papierkorb — dann kommt sie nicht wieder); die Antwort
    // nennt ausschließlich Kennungen dieser Übernahme, nie fremde Aufgaben.
    const { loadJson } = await import('@/lib/store/local-db');
    const bestand = await loadJson<{ tasks?: { id: string }[] }>('tasks');
    const da = new Set((bestand?.tasks ?? []).map(t => t.id));
    return NextResponse.json({ ok: true, ...v, schonDa: v.zeilen.filter(z => da.has(z.id)).map(z => z.id), spaces: erlaubt, personen }, { headers: { 'Cache-Control': 'no-store' } });
  }
  if (b.aktion !== 'uebernehmen') return fehler(400, 'Unbekannte Aktion.');

  const r = await zeilenSchreiben(req, zugang.person, v.zeilen, z => ({ id: cockpitListeId(z, art), titel: REITER[art].titel }));
  if (!r.ok) return r.antwort;
  const { neu, schonDa } = r;
  return NextResponse.json({ ok: true, neu, schonDa, uebersprungen: v.uebersprungen.length }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Feste Kennungen schon vorhanden? Roh gelesen mit Grund: auch im Papierkorb (dann kommt sie nicht wieder); nur Kennungen DIESER Übernahme. */
async function vorhanden(zeilen: CockpitZeile[]): Promise<string[]> {
  const { loadJson } = await import('@/lib/store/local-db');
  const bestand = await loadJson<{ tasks?: { id: string }[] }>('tasks');
  const da = new Set((bestand?.tasks ?? []).map(t => t.id));
  return zeilen.filter(z => da.has(z.id)).map(z => z.id);
}

/** Die Zeilen einer Übernahme schreiben — EIN Weg für Tabelle und Brain: `aufgabenAendern`, vorhandene Kennungen bleiben unangetastet. */
async function zeilenSchreiben(req: Request, person: string, zeilen: CockpitZeile[], liste: (spaceId: string) => { id: string; titel: string }):
  Promise<{ ok: true; neu: number; schonDa: number } | { ok: false; antwort: NextResponse }> {
  const jetzt = new Date().toISOString();
  let neu = 0, schonDa = 0;
  const r = await aufgabenAendern(state => {
    const ops = keineOps();
    const ids = new Set(state.tasks.map(t => t.id));
    const projekte = new Set(state.projects.map(p => p.id));
    const listen = new Set((state.listen ?? []).map(l => l.id));
    let sort = state.tasks.reduce((mx, t) => Math.max(mx, t.sortOrder ?? 0), -1) + 1;
    for (const z of zeilen) {
      if (ids.has(z.id)) { schonDa++; continue; }
      const pid = cockpitProjektId(z.spaceId), l = liste(z.spaceId);
      if (!projekte.has(pid)) {
        const p: Project = { id: pid, title: COCKPIT_PROJEKT_TITEL, category: 'business', owner: person as Project['owner'], color: '#21B5AA', tags: [], archived: false, spaceId: z.spaceId as Project['spaceId'], createdAt: jetzt, updatedAt: jetzt };
        ops.projects.push({ op: 'upsert', eintrag: p }); projekte.add(pid);
      }
      if (!listen.has(l.id)) {
        const neueListe: AufgabenListe = { id: l.id, projektId: pid, titel: l.titel, sortOrder: (state.listen ?? []).filter(x => x.projektId === pid).length + ops.listen.length };
        ops.listen.push({ op: 'upsert', eintrag: neueListe }); listen.add(l.id);
      }
      const t: Task = {
        id: z.id, projectId: pid, listeId: l.id, spaceId: z.spaceId, space: 'business', title: z.titel, description: z.beschreibung,
        status: z.status, priority: z.priority, assignee: z.assignee as Task['assignee'], tags: [], subTasks: [], dependencies: [],
        sortOrder: sort++, createdAt: jetzt, updatedAt: jetzt, ...(z.dueDate ? { dueDate: z.dueDate } : {}), ...(z.status === 'done' ? { completedAt: jetzt } : {}),
      };
      ops.tasks.push({ op: 'upsert', eintrag: t }); neu++;
    }
    return ops;
  }, { person, wer: werAus(req), massenAenderung: true });
  if (!r.ok) return { ok: false, antwort: NextResponse.json({ ok: false, fehler: r.fehler ?? 'Nicht übernommen.', error: r.fehler ?? 'Nicht übernommen.', konflikte: r.konflikte }, { status: r.status }) };
  return { ok: true, neu, schonDa };
}

/** Brain-Übernahme (14.12.): die jüngste Aufgaben-Notiz `Aufgaben_JJJJ-MM.md` im Vault des Brains LESEN (keine Symlinks), Vorschau oder übernehmen. */
async function brainUebernahme(req: Request, b: Record<string, unknown>, person: string): Promise<NextResponse> {
  const { lstat, readdir, open } = await import('node:fs/promises');
  const path = (await import('node:path')).default;
  const { BRAIN } = await import('@/lib/manni/vault');
  const ordner = path.join(BRAIN, ...BRAIN_AUFGABEN_ORDNER);
  const echt = async (p: string, datei: boolean) => { try { const s = await lstat(p); return !s.isSymbolicLink() && (datei ? s.isFile() : s.isDirectory()); } catch { return false; } };
  if (!(await echt(ordner, false))) return fehler(404, `Im Brain fehlt der Ordner ${BRAIN_AUFGABEN_ORDNER.join(' / ')}.`);
  const name = juengsteAufgabenNotiz(await readdir(ordner).catch(() => [] as string[]));
  if (!name || !(await echt(path.join(ordner, name), true))) return fehler(404, 'Keine Aufgaben-Notiz (Aufgaben_JJJJ-MM.md) im Brain gefunden.');
  // Sicherheitsprüfung 19.12. (c5): nie die ganze Datei ungeprüft in den Speicher — höchstens `NOTIZ_BYTES_MAX` Bytes lesen, darüber 413
  // (vorher `readFile` ohne Grenze; die Zeichen-Grenze griff erst NACH dem Lesen).
  const text = await notizBegrenztLesen(open, path.join(ordner, name));
  if (text === null) return fehler(413, `Die Aufgaben-Notiz ${name} ist zu groß für eine Übernahme (höchstens ${BRAIN_GRENZEN.zeichen.toLocaleString('de-DE')} Zeichen).`);
  // Sicherheitsprüfung 19.12. (d2): dieselbe Sicht wie überall im Brain — eine Notiz mit `scope: privat` einer ANDEREN Person (oder eine,
  // die der Kopf verbirgt) wird hier weder gezeigt noch übernommen. Unlesbare Sicht → geschlossen.
  const { leseKopf, darfSehen, sichtAufloesen } = await import('@/lib/manni/vault');
  let sichtbar = false;
  try { sichtbar = darfSehen(leseKopf(text).kopf, await sichtAufloesen({ person })); } catch { sichtbar = false; }
  if (!sichtbar) return fehler(404, 'Keine Aufgaben-Notiz (Aufgaben_JJJJ-MM.md) im Brain gefunden.');
  const erlaubt = businessSpaces();
  const personen = (await haushaltPersonen()).map(p => p.speicher);
  const zuordnung = zuordnungAus(b.zuordnung, erlaubt, personen);
  if (!zuordnung) return fehler(409, 'In dieser Instanz gibt es keine Business-Gesellschaft — erst unter Unternehmen anlegen.');
  const jahr = Number(/^Aufgaben_(\d{4})/.exec(name)?.[1]) || new Date().getFullYear();
  const v = brainVorschau(text, name, jahr, zuordnung, person, personen);
  if (v.fehler) return fehler(v.fehler.includes('zu groß') ? 413 : 400, v.fehler);
  if (b.aktion === 'vorschau') return NextResponse.json({ ok: true, ...v, schonDa: await vorhanden(v.zeilen), spaces: erlaubt, personen }, { headers: { 'Cache-Control': 'no-store' } });
  if (b.aktion !== 'uebernehmen') return fehler(400, 'Unbekannte Aktion.');
  const r = await zeilenSchreiben(req, person, v.zeilen, sp => ({ id: `bn-l-${sp}`, titel: 'Aus dem Brain' }));
  if (!r.ok) return r.antwort;
  return NextResponse.json({ ok: true, neu: r.neu, schonDa: r.schonDa, uebersprungen: v.uebersprungen.length, quelle: name }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Höchstzahl Bytes einer Aufgaben-Notiz — UTF-8 trägt höchstens 4 Bytes je Zeichen, darüber ist die Zeichen-Grenze sicher überschritten. */
const NOTIZ_BYTES_MAX = BRAIN_GRENZEN.zeichen * 4;

/** Liest höchstens `NOTIZ_BYTES_MAX` Bytes (ein Byte mehr zur Erkennung) — `null` = zu groß. Nie die ganze Datei ohne Grenze. */
async function notizBegrenztLesen(open: typeof import('node:fs/promises').open, datei: string): Promise<string | null> {
  const fh = await open(datei, 'r');
  try {
    const puffer = Buffer.alloc(NOTIZ_BYTES_MAX + 1);
    let gelesen = 0;
    while (gelesen < puffer.length) {
      const { bytesRead } = await fh.read(puffer, gelesen, puffer.length - gelesen, gelesen);
      if (!bytesRead) break;
      gelesen += bytesRead;
    }
    return gelesen > NOTIZ_BYTES_MAX ? null : puffer.subarray(0, gelesen).toString('utf8');
  } finally {
    await fh.close();
  }
}
