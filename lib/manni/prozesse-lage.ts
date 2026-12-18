// ─── Manni-Werkzeug `prozesse_lage` (13.12. Nacht, MANNI_PLAN.md › 14 V3) — nur Server ─────────────────────────────────────────────
// Was in den Prozessen los ist: je Prozess Titel, Status, offene/wartende/fehlerhafte/zurückgehaltene Läufe, Pause, dazu die Zeile „heute“.
// Gelesen wird über die OFFIZIELLEN Routen wie ein Klick der Person (`x-make-user`, im Prozess) — dieselben Rechte (Modul Prozesse, verborgene
// Privat-Mandate, Konto „nur Business“). Nur Titel, Kennungen und Zahlen — keine Inhalte von Fällen. Nur lesen; starten bleibt in der Werkstatt.
import { fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
const KEINE_PERSON = 'Keine Person — Prozesse liest Manni nur für eine angemeldete Person.';

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ROUTEN = {
  '/api/prozesse/laeufe': () => import('@/app/api/prozesse/laeufe/route'),
  '/api/prozesse/werkstatt': () => import('@/app/api/prozesse/werkstatt/route'),
} as const;

async function lies(route: keyof typeof ROUTEN, person: string, abfrage = ''): Promise<{ status: number; json: Record<string, unknown> }> {
  const handler = (await ROUTEN[route]()).GET as Handler | undefined;
  if (typeof handler !== 'function') return { status: 405, json: {} };
  const res = await handler(new Request(`http://intern${route}${abfrage ? `?${abfrage}` : ''}`, { headers: { 'x-make-user': person } }), { params: Promise.resolve({}) });
  let json: Record<string, unknown> = {};
  try { json = await res.json() as Record<string, unknown>; } catch { /* leer */ }
  return { status: res.status, json };
}

interface Zahl { offen: number; wartend: number; fehler: number; zurueckgehalten: number; scharf: boolean; pause?: string }
interface Kurz { id: string; titel: string; status: string | null; quelle: string }

/** Rein: die Textform für Manni (getestet). Prozesse mit Fehlern/Wartenden zuerst, dann die übrigen aktiven, höchstens 40 Zeilen. */
export function prozesseText(liste: Kurz[], zahlen: Record<string, Zahl>, heute?: string): string {
  const zeile = (p: Kurz) => {
    const z = zahlen[p.id];
    const teile = [p.status ? `Status ${p.status}` : '', z ? `offen ${z.offen}` : '', z?.wartend ? `wartet ${z.wartend}` : '', z?.fehler ? `FEHLER ${z.fehler}` : '',
      z?.zurueckgehalten ? `zurückgehalten ${z.zurueckgehalten}` : '', z?.pause ? `pausiert (${z.pause.slice(0, 80)})` : '', z && !z.scharf ? 'nicht scharf' : ''].filter(Boolean);
    return `- ${p.titel.slice(0, 80)} [${p.id}] — ${teile.join(' · ') || 'keine Läufe'}`;
  };
  const gewicht = (p: Kurz) => { const z = zahlen[p.id]; return z ? z.fehler * 100 + z.wartend * 10 + z.zurueckgehalten * 5 + z.offen : -1; };
  const sortiert = [...liste].sort((a, b) => gewicht(b) - gewicht(a) || a.titel.localeCompare(b.titel, 'de'));
  const mehr = sortiert.length > 40 ? `\n… und ${sortiert.length - 40} weitere (Prozesse › Landkarte).` : '';
  return `PROZESSE (${liste.length}):${heute ? `\nHeute: ${heute}` : ''}\n${sortiert.slice(0, 40).map(zeile).join('\n') || '— noch keine Prozesse.'}${mehr}\nAnsicht: /os/prozesse`;
}

export async function prozesseLage(_input: Record<string, unknown>, _origin: string, person?: string): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  try {
    const [w, l, h] = await Promise.all([lies('/api/prozesse/werkstatt', person), lies('/api/prozesse/laeufe', person), lies('/api/prozesse/laeufe', person, 'heute=1')]);
    if (w.status === 401 || w.status === 403) return fehlschlag('rechte', 'Prozesse sind für dieses Konto nicht freigegeben.');
    if (w.status >= 400) return fehlschlag('voruebergehend', `Prozesse gerade nicht lesbar (${w.status}).`);
    const liste: Kurz[] = (Array.isArray(w.json.prozesse) ? w.json.prozesse : [])
      .filter((p): p is Kurz => !!p && typeof (p as Kurz).id === 'string' && typeof (p as Kurz).titel === 'string')
      .map(p => ({ id: p.id, titel: p.titel, status: typeof p.status === 'string' ? p.status : null, quelle: String(p.quelle ?? '') }));
    const zahlen = (l.status < 400 && l.json.prozesse && typeof l.json.prozesse === 'object' ? l.json.prozesse : {}) as Record<string, Zahl>;
    const heute = h.status < 400 && h.json.heute && typeof h.json.heute === 'object' ? heuteSatz(h.json.heute as Record<string, unknown>) : undefined;
    return prozesseText(liste, zahlen, heute);
  } catch (e) {
    return fehlschlag('voruebergehend', `Prozesse gerade nicht lesbar: ${e instanceof Error ? e.message.slice(0, 120) : 'Fehler'}`);
  }
}

/** Die Heute-Zeile kommt als Objekt — nur Zahlen übernehmen, nie Texte. */
function heuteSatz(h: Record<string, unknown>): string {
  return Object.entries(h).filter(([, v]) => typeof v === 'number').map(([k, v]) => `${k} ${v}`).join(' · ') || '—';
}
