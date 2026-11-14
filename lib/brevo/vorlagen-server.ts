// ─── Brevo — Mail-Vorlagen holen und ansehen (Server, 13.11.2026 spät) ───────────────────────────────────────────────────────────────────
// EINE Schreibstelle für den Bestand `brevo-vorlagen` (je Instanz, nur Angaben zu den Vorlagen — kein Text, keine Personen). „Aus Brevo holen“
// liest GET /v3/smtp/templates seitenweise (lib/brevo/api.ts, Quellen dort), säubert über `vorlageAusBrevo` (das HTML dient nur dem Finden der
// Platzhalter und fällt dann weg) und schreibt nur bei einer echten Änderung. Die Vorschau holt POST /v3/smtp/template/preview auf Klick und
// macht daraus reinen Text (lib/gmail/html.ts — kein HTML wird gerendert, keine Bilder geladen); sie wird nie gespeichert.
// Wer darf: prüft die Route (volle Mitglieder des Haushalts, Dienstweg 403).

import { loadJson, updateJson } from '@/lib/store/local-db';
import { fingerabdruck } from '@/lib/store/fingerabdruck';
import { htmlZuText } from '@/lib/gmail/html';
import { brevoLesenPost, brevoSeiten, kurzerFehler, neuerZaehler } from './api';
import { brevoKonfiguriert, type Umgebung } from './konfig';
import { bestandSaeubern, LEER_BESTAND, paramNamen, paramsPruefen, VORLAGEN_GRENZEN, vorlageAusBrevo, vorlageGesellschaftenSaeubern, type BrevoVorlage, type VorlagenBestand } from './vorlagen';

export const BREVO_VORLAGEN = 'brevo-vorlagen';
/** Seitengröße beim Holen (die Referenz erlaubt bis 1000; 50 wie überall in lib/brevo). */
const SEITE_VORLAGEN = 50;

export async function ladeVorlagen(): Promise<VorlagenBestand> {
  return bestandSaeubern(await loadJson<unknown>(BREVO_VORLAGEN) ?? LEER_BESTAND);
}

const standVon = (vorlagen: readonly BrevoVorlage[]): string => fingerabdruck({ v: vorlagen.map(v => ({ ...v })) });

export type AbholenErgebnis = { ok: true; bestand: VorlagenBestand; neu: number; geaendert: boolean } | { ok: false; status: number; fehler: string };

/** „Aus Brevo holen“ — ersetzt die gemerkten Angaben durch den Stand in Brevo (Vorlagen, die es dort nicht mehr gibt, fallen weg). */
export async function vorlagenAbholen(o: { person: string; env?: Umgebung; jetzt?: string }): Promise<AbholenErgebnis> {
  const env = o.env ?? process.env;
  if (!brevoKonfiguriert(env)) return { ok: false, status: 409, fehler: 'Brevo ist nicht eingerichtet — den Schlüssel trägt der Inhaber auf dem Server ein.' };
  let gelesen: { eintraege: unknown[]; vollstaendig: boolean };
  try {
    gelesen = await brevoSeiten<unknown>('/smtp/templates', {}, j => {
      const t = (j as { templates?: unknown } | null)?.templates;
      return Array.isArray(t) ? t : [];
    }, { env, zaehler: neuerZaehler(), limit: SEITE_VORLAGEN });
  } catch (e) {
    const status = (e as { status?: number }).status;
    return { ok: false, status: status === 429 ? 429 : 502, fehler: kurzerFehler(e) };
  }
  if (gelesen.eintraege.length > VORLAGEN_GRENZEN.vorlagen) return { ok: false, status: 413, fehler: `Mehr als ${VORLAGEN_GRENZEN.vorlagen} Vorlagen in Brevo — nichts übernommen.` };
  const ausBrevo = gelesen.eintraege.map(vorlageAusBrevo).filter((v): v is BrevoVorlage => !!v).sort((a, b) => a.id - b.id);
  const jetzt = o.jetzt ?? new Date().toISOString();
  let neu = 0, geaendert = false;
  const bestand = await updateJson<unknown>(BREVO_VORLAGEN, cur => {
    const alt = bestandSaeubern(cur);
    const bekannt = new Set(alt.vorlagen.map(v => v.id));
    neu = ausBrevo.filter(v => !bekannt.has(v.id)).length;
    // Die Gesellschaften setzt MAKE OS, nicht Brevo (14.11.) — je Kennung behalten.
    const gAlt = new Map(alt.vorlagen.filter(v => v.gesellschaften?.length).map(v => [v.id, v.gesellschaften!]));
    const vorlagen = ausBrevo.map(v => (gAlt.has(v.id) ? { ...v, gesellschaften: gAlt.get(v.id)! } : v));
    const stand = standVon(vorlagen);
    geaendert = alt.stand !== stand;
    // Nur bei echter Änderung neu schreiben (sonst bliebe der Bestand gleich — `abgeholtAm` gehört dann nicht zum Inhalt einer Änderung).
    return geaendert || !alt.abgeholtAm || alt.vollstaendig !== gelesen.vollstaendig
      ? { vorlagen, abgeholtAm: jetzt, vollstaendig: gelesen.vollstaendig, stand, von: o.person } satisfies VorlagenBestand
      : cur;
  });
  return { ok: true, bestand: bestandSaeubern(bestand), neu, geaendert };
}

export type VorschauErgebnis = { ok: true; betreff: string; text: string; bilder: number; links: number } | { ok: false; status: number; fehler: string };

/**
 * Vorschau einer Vorlage — gerendert von Brevo (Platzhalter mit den gegebenen Werten, sonst „[name]“), hier zu reinem Text gemacht. Es geht
 * KEINE Adresse einer Person an Brevo (nur `params`), nichts wird gespeichert.
 */
export async function vorlageVorschau(o: { id: unknown; params?: unknown; env?: Umgebung }): Promise<VorschauErgebnis> {
  const env = o.env ?? process.env;
  if (!brevoKonfiguriert(env)) return { ok: false, status: 409, fehler: 'Brevo ist nicht eingerichtet.' };
  const id = Number(o.id);
  const v = (await ladeVorlagen()).vorlagen.find(x => x.id === id);
  if (!v) return { ok: false, status: 404, fehler: 'Vorlage nicht gefunden — zuerst „Aus Brevo holen“.' };
  const p = paramsPruefen(v, o.params);
  if (!p.ok) return { ok: false, status: 400, fehler: p.fehler };
  const params = Object.fromEntries(paramNamen(v).map(n => [n, p.params[n] ?? `[${n}]`]));
  try {
    const r = await brevoLesenPost<{ html?: unknown; subject?: unknown }>('/smtp/template/preview', { templateId: v.id, params }, { env, zaehler: neuerZaehler(2) });
    if (r.status === 404) return { ok: false, status: 404, fehler: 'Diese Vorlage gibt es in Brevo nicht mehr — „Aus Brevo holen“.' };
    const html = typeof r.json?.html === 'string' ? r.json.html : '';
    const t = htmlZuText(html);
    return { ok: true, betreff: typeof r.json?.subject === 'string' ? r.json.subject.slice(0, 300) : v.betreff, text: t.text.slice(0, 20_000), bilder: t.bilder, links: t.links };
  } catch (e) {
    const status = (e as { status?: number }).status;
    return { ok: false, status: status === 429 ? 429 : 502, fehler: kurzerFehler(e) };
  }
}

export type GesellschaftenErgebnis = { ok: true; bestand: VorlagenBestand } | { ok: false; status: number; fehler: string };

/**
 * Für welche Gesellschaften gilt eine Vorlage? (14.11.) Nur volle Mitglieder (prüft die Route). Leer = für alle vollen Mitglieder, für Team-
 * Konten keine. Mit `stand` (Stand der Liste, die die Person sah) → 409, wenn sich die Liste inzwischen geändert hat.
 */
export async function vorlageGesellschaftenSetzen(o: { id: unknown; gesellschaften: unknown; stand?: unknown }): Promise<GesellschaftenErgebnis> {
  const id = Number(o.id);
  if (!Number.isInteger(id) || id < 1) return { ok: false, status: 400, fehler: 'Ungültige Vorlage.' };
  if (!Array.isArray(o.gesellschaften) || o.gesellschaften.length > 10) return { ok: false, status: 400, fehler: 'gesellschaften ist eine Liste (kdc, kdv, ug).' };
  const g = vorlageGesellschaftenSaeubern(o.gesellschaften);
  if ((g?.length ?? 0) !== new Set(o.gesellschaften).size) return { ok: false, status: 400, fehler: 'Unbekannte Gesellschaft — erlaubt sind kdc, kdv, ug.' };
  let fehler: { status: number; fehler: string } | null = null;
  const neu = await updateJson<unknown>(BREVO_VORLAGEN, cur => {
    const alt = bestandSaeubern(cur);
    if (typeof o.stand === 'string' && o.stand !== alt.stand) { fehler = { status: 409, fehler: 'Die Vorlagen wurden inzwischen geändert — neu geladen, bitte noch einmal.' }; return cur; }
    const i = alt.vorlagen.findIndex(v => v.id === id);
    if (i < 0) { fehler = { status: 404, fehler: 'Vorlage nicht gefunden — zuerst „Aus Brevo holen“.' }; return cur; }
    const { gesellschaften: _g, ...ohne } = alt.vorlagen[i];
    const vorlagen = alt.vorlagen.map((v, j) => (j === i ? { ...ohne, ...(g ? { gesellschaften: g } : {}) } : v));
    return { ...alt, vorlagen, stand: standVon(vorlagen) } satisfies VorlagenBestand;
  });
  const f = fehler as { status: number; fehler: string } | null;
  if (f) return { ok: false, ...f };
  return { ok: true, bestand: bestandSaeubern(neu) };
}
