// ─── Manni: offene Buchungsanfragen lesen (22.12., Abdeckung „Inbound-Leads“) — nur Business, nur Server ──────────────────────────────
// Bisher konnte nur die Oberfläche (Kalender › Buchungsseiten) eine Terminanfrage von der öffentlichen Buchungsseite annehmen oder ablehnen.
// Jetzt liest Manni die offenen Anfragen MIT Kennung (`buchungsanfragen_lage`); annehmen, ablehnen und eine verfallene Anfrage ins CRM übernehmen
// sind Aktionen des Katalogs (lib/manni/aktionen/kalender.ts) — Karte zum Ja, ausgeführt über DIESELBE Route wie der Klick (`POST
// /api/kalender/buchung`) mit der Sitzung der Person. Die Route lehnt den Dienstweg für diese Aktionen ab (CLAUDE.md › S1 „Nur von Hand“) — ein Ja
// über Telegram/WhatsApp oder den Takt führt deshalb nie etwas aus.
//
// Regeln: gelesen über die Route (GET, wie ein Klick mit `x-make-user`: Haushalt des Inhabers) — nie Token- oder Link-Hashes (die Route liefert sie
// nicht), keine Adresse des Gasts (nur „bestätigt ja/nein“), Name/Firma/Anliegen sind Text Dritter → `fremd()`. Nur Seiten, deren Zielkalender im
// Bereich Business liegt (`spaceVonKalender`); in der Privat-Sicht liest das Werkzeug nichts.
import { erfolg, fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import { fremd } from '@/lib/anthropic';
import { WEG } from '@/lib/wege';
import { ADRESSE_UNBESTAETIGT_SATZ, BUCHUNGSSEITE_KARTEN } from '@/lib/manni/aktionen/buchung';

export const BUCHUNGSANFRAGEN_WERKZEUG = 'buchungsanfragen_lage';
/** Gruppe `kalender` (Kategorie kalender) — die Anfragen kommen über die Buchungsseiten des Kalenders. */
const GRUPPE = 'kalender';
/** Höchstens so viele Zeilen je Liste — der Rest wird gezählt und genannt, nie still weggelassen. */
export const BUCHUNG_ZEILEN = 30;

export interface AnfrageKurz {
  id: string; seiteId: string; start: string; ende: string; status: string; name?: string; firma?: string; anliegen?: string;
  angefragtAm?: string; angelegt?: string; reserviertBis?: string; emailBestaetigtAm?: string; kontaktId?: string; verfallen?: boolean;
}
export interface SeiteKurz { id: string; titel?: string; zielKalender?: string; geaendert?: string; aktiv?: boolean }

const wann = (b: Pick<AnfrageKurz, 'start' | 'ende'>) => `${b.start.slice(8, 10)}.${b.start.slice(5, 7)}.${b.start.slice(0, 4)} ${b.start.slice(11, 16)}–${b.ende.slice(11, 16)}`;
const kurz = (s: unknown, n: number) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : '');

/** Rein (getestet): offene (vorläufig/angefragt) und verfallene, noch nicht übernommene Anfragen als Text — Kennungen außen, Text Dritter gekapselt. */
export function buchungsanfragenText(buchungen: readonly AnfrageKurz[], seiten: readonly SeiteKurz[]): string {
  const titel = new Map(seiten.map(s => [s.id, kurz(s.titel, 60) || 'Buchungsseite']));
  const offen = buchungen.filter(b => b.status === 'angefragt' || b.status === 'vorlaeufig').sort((a, b) => a.start.localeCompare(b.start));
  const verfallen = buchungen.filter(b => b.status === 'abgelaufen' && b.verfallen && !b.kontaktId).sort((a, b) => b.start.localeCompare(a.start));
  const kopf = `BUCHUNGSANFRAGEN (Business): ${offen.length} offen · ${verfallen.length} verfallen ohne Übernahme.`;
  // 24.12. (Ausbau mt): die eigenen Business-Seiten mit Kennung — für buchungsseite_loeschen (nur Titel + Kennung, nie Slug/Link).
  const seitenZeile = seiten.length ? `\nBUCHUNGSSEITEN (Business): ${seiten.slice(0, BUCHUNG_ZEILEN).map(s => `„${kurz(s.titel, 60) || 'Buchungsseite'}“ [${s.id}]${s.aktiv === false ? ' (aus)' : ''}`).join(' · ')}` : '';
  if (!offen.length && !verfallen.length) return `${kopf}${seitenZeile}\nKeine offenen Anfragen. Ansicht: ${WEG.kalender()}`;
  // Kopf je Zeile (Kennung, Zeit, Status, Seite) außen — Name, Firma und Anliegen schrieb der Gast: nur im fremd()-Block, je Kennung.
  const zeileAussen = (b: AnfrageKurz) => `- [${b.id}] ${wann(b)} · ${b.status === 'vorlaeufig' ? 'vorläufig (Adresse noch nicht bestätigt)' : 'angefragt'} · Seite „${titel.get(b.seiteId) ?? 'Buchungsseite'}“`
    + `${b.emailBestaetigtAm ? ' · Adresse bestätigt' : ''}${b.reserviertBis ? ` · reserviert bis ${b.reserviertBis.slice(0, 16).replace('T', ' ')}` : ''}`;
  const zeileVerfallen = (b: AnfrageKurz) => `- [${b.id}] Wunschtermin ${wann(b)} verstrichen · Seite „${titel.get(b.seiteId) ?? 'Buchungsseite'}“`;
  const gast = (b: AnfrageKurz) => `[${b.id}] ${kurz(b.name, 80) || '—'}${b.firma ? ` · ${kurz(b.firma, 80)}` : ''}${b.anliegen ? ` · Anliegen: ${kurz(b.anliegen, 300)}` : ''}`;
  const teile: string[] = [kopf + seitenZeile];
  if (offen.length) {
    teile.push('OFFEN (annehmen → Aktion buchungsanfrage_annehmen, ablehnen → buchungsanfrage_ablehnen):', offen.slice(0, BUCHUNG_ZEILEN).map(zeileAussen).join('\n'));
    if (offen.length > BUCHUNG_ZEILEN) teile.push(`… und ${offen.length - BUCHUNG_ZEILEN} weitere.`);
  }
  if (verfallen.length) {
    teile.push('VERFALLEN (ins CRM übernehmen → Aktion buchungsanfrage_uebernehmen):', verfallen.slice(0, BUCHUNG_ZEILEN).map(zeileVerfallen).join('\n'));
    if (verfallen.length > BUCHUNG_ZEILEN) teile.push(`… und ${verfallen.length - BUCHUNG_ZEILEN} weitere.`);
  }
  const gaeste = [...offen.slice(0, BUCHUNG_ZEILEN), ...verfallen.slice(0, BUCHUNG_ZEILEN)].map(gast).join('\n');
  teile.push('Angaben der Gäste (von ihnen selbst eingetragen):', fremd('kalender', gaeste));
  teile.push(`Annehmen legt Kontakt, festen Termin und CRM-Eintrag an (optional mit Einladung an den Gast), ablehnen zeigt dem Gast den Status — beides nur als Karte, ausgeführt erst auf den Klick der Person in ihrer eigenen Sitzung. Ansicht: ${WEG.kalender()}`);
  return teile.join('\n');
}

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

type Gelesen = { ok: true; seiten: SeiteKurz[]; buchungen: AnfrageKurz[] } | { ok: false; klasse: 'rechte' | 'voruebergehend'; fehler: string };

/**
 * Seiten und Anfragen NUR der Business-Buchungsseiten — gelesen wie ein Klick der Person über die Route (Zugang des Kalenders, ohne Token-/Link-Hashes).
 * EINE Stelle für das Lese-Werkzeug UND die Karten (23.12., Härtung 3): eine private Buchungsseite erscheint nie, auch nicht beim Vorbereiten/Klick.
 */
async function businessAnfragenLesen(person: string): Promise<Gelesen> {
  const { GET } = await import('@/app/api/kalender/buchung/route') as unknown as { GET: Handler };
  const res = await GET(new Request('http://intern/api/kalender/buchung', { headers: { 'x-make-user': person } }), { params: Promise.resolve({}) });
  if (res.status === 401 || res.status === 403) return { ok: false, klasse: 'rechte', fehler: 'Buchungsseiten sind für dieses Konto nicht freigegeben.' };
  if (res.status >= 400) return { ok: false, klasse: 'voruebergehend', fehler: `Buchungsanfragen gerade nicht lesbar (${res.status}).` };
  const json = await res.json().catch(() => ({})) as { seiten?: unknown; buchungen?: unknown };
  const seiten = (Array.isArray(json.seiten) ? json.seiten : []).filter((s): s is SeiteKurz => !!s && typeof (s as SeiteKurz).id === 'string');
  // Nur Seiten, deren Zielkalender im Business liegt — eine private Buchungsseite erscheint hier nie.
  const [{ ladeEinstellungen }, { spaceVonKalender }] = await Promise.all([import('@/lib/kalender/einstellungen'), import('@/lib/kalender/space')]);
  const e = await ladeEinstellungen();
  const business = new Set(seiten.filter(s => spaceVonKalender(e, String(s.zielKalender ?? '')) === 'business').map(s => s.id));
  const buchungen = (Array.isArray(json.buchungen) ? json.buchungen : [])
    .filter((b): b is AnfrageKurz => !!b && typeof (b as AnfrageKurz).id === 'string' && typeof (b as AnfrageKurz).start === 'string' && business.has((b as AnfrageKurz).seiteId));
  return { ok: true, seiten: seiten.filter(s => business.has(s.id)), buchungen };
}

async function lage(_input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', 'Keine Person — Buchungsanfragen liest Manni nur für eine angemeldete Person.');
  if (kontext?.sicht === 'privat') return fehlschlag('rechte', 'Buchungsanfragen sind Inbound-Leads — die liest Manni nur im Bereich Business.');
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person).catch(() => false))) return fehlschlag('rechte', 'Nur im Haushalt des Inhabers.');
  try {
    const g = await businessAnfragenLesen(person);
    if (!g.ok) return fehlschlag(g.klasse, g.fehler);
    return erfolg(buchungsanfragenText(g.buchungen, g.seiten));
  } catch (err) {
    return fehlschlag('voruebergehend', `Buchungsanfragen gerade nicht lesbar: ${err instanceof Error ? err.message.slice(0, 120) : 'Fehler'}`);
  }
}

// ── Karten auf eine Anfrage (23.12., Härtung 3) ─────────────────────────────────────────────────────────────────────────────────────────

/** Nicht (mehr) da — dieselbe Antwort für unbekannt, private Seite, fremder Haushalt. */
export const BUCHUNG_NICHT_DA = 'Diese Buchungsanfrage gibt es auf keiner Business-Buchungsseite (mehr) — prüf die Kennung mit buchungsanfragen_lage.';
/** Beim Klick: der Status hat sich seit dem Vorbereiten geändert. */
export const BUCHUNG_GEAENDERT = 'Die Buchungsanfrage hat sich seit dem Vorbereiten geändert (Status oder Zeit) — nichts ausgeführt; bitte neu vorbereiten.';

const istOffeneAnfrage = (b: Pick<AnfrageKurz, 'status'>) => b.status === 'angefragt' || b.status === 'vorlaeufig';

/** Rein (getestet): der Stand einer Anfrage für die Karte — Status + Zeit (geändert → 409 beim Klick). */
export const buchungStand = (b: Pick<AnfrageKurz, 'status' | 'start' | 'ende'> & { verfallen?: boolean; kontaktId?: string }) =>
  `${b.status}${b.verfallen ? '+verfallen' : ''}${b.kontaktId ? '+kontakt' : ''}|${b.start}|${b.ende}`;

/**
 * Rein (getestet): passt die Aktion zum Zustand der Anfrage? Annehmen/ablehnen nur offene Anfragen; übernehmen nur verfallene ohne Kontakt.
 * Dazu die Zeile für die Karte: Tag + Uhrzeit, Seite (Titel + Kennung — nie Slug oder Link), Status, Adresse bestätigt ja/nein; beim Annehmen MIT
 * Einladung an eine nicht bestätigte Adresse der ausdrückliche Satz (`ADRESSE_UNBESTAETIGT_SATZ`). Kein Name, keine Firma, kein Anliegen (Text Dritter).
 */
export function buchungKarte(aktion: string, f: Readonly<Record<string, unknown>>, b: AnfrageKurz, seite: SeiteKurz | undefined): { ok: true; zeile: string; stand: string } | { ok: false; fehler: string } {
  if (aktion === 'buchungsanfrage_uebernehmen') {
    if (!(b.status === 'abgelaufen' && b.verfallen && !b.kontaktId)) return { ok: false, fehler: 'Übernehmen geht nur für eine verfallene Anfrage, die noch nicht im CRM ist.' };
  } else if (!istOffeneAnfrage(b)) return { ok: false, fehler: `Die Anfrage ist nicht mehr offen (Status: ${b.status}) — annehmen oder ablehnen geht nur bei offenen Anfragen.` };
  const bestaetigt = !!b.emailBestaetigtAm;
  const status = b.status === 'vorlaeufig' ? 'vorläufig' : b.status === 'angefragt' ? 'angefragt' : 'verfallen';
  const teile = [`Termin ${wann(b)}`, `Seite „${kurz(seite?.titel, 60) || 'Buchungsseite'}“ (${b.seiteId})`, `Status ${status}`, `Adresse ${bestaetigt ? 'bestätigt' : 'NICHT bestätigt'}`];
  if (aktion === 'buchungsanfrage_annehmen' && f.einladen === true && !bestaetigt) {
    teile.push(f.adresseUnbestaetigt === true ? ADRESSE_UNBESTAETIGT_SATZ : 'Die Adresse ist nicht bestätigt — ohne „adresseUnbestaetigt“ lädt der Server den Gast NICHT ein');
  }
  return { ok: true, zeile: teile.join(' · '), stand: buchungStand(b) };
}

export const BUCHUNGSSEITE_NICHT_DA = 'Diese Buchungsseite gibt es im Business (mehr) nicht — prüf die Kennung mit buchungsanfragen_lage (Zeile BUCHUNGSSEITEN).';
export const BUCHUNGSSEITE_GEAENDERT = 'Die Buchungsseite wurde seit dem Vorbereiten geändert — nichts ausgeführt; bitte neu vorbereiten.';

/** Rein (getestet): Karte auf eine Seite — Löschen nur ohne Buchungen (sonst erst deaktivieren, wie die Route); Stand = `geaendert`. */
export function buchungsseiteKarte(s: SeiteKurz, buchungen: number): { ok: true; zeile: string; stand: string } | { ok: false; fehler: string } {
  if (!s.geaendert) return { ok: false, fehler: 'Der Stand der Buchungsseite ist nicht lesbar — nichts vorbereitet.' };
  if (buchungen > 0) return { ok: false, fehler: `An dieser Seite hängen noch ${buchungen} Buchung${buchungen === 1 ? '' : 'en'} — erst in Kalender › Buchungsseiten deaktivieren; löschen geht, wenn die Löschfrist sie geräumt hat.` };
  return { ok: true, zeile: `Seite „${kurz(s.titel, 60) || 'Buchungsseite'}“ (${s.id}) · ${s.aktiv === false ? 'deaktiviert' : 'AKTIV — der öffentliche Link geht danach ins Leere'}`, stand: s.geaendert };
}

/**
 * Die Anfrage einer Karte lesen (beim Vorbereiten UND beim Klick): nur Business-Seiten, nur der Haushalt der Person; mit `stand` (beim Klick) muss
 * der Zustand noch derselbe sein wie beim Vorbereiten.
 */
export async function buchungFuerKarte(person: string, aktion: string, f: Readonly<Record<string, unknown>>, stand?: string): Promise<{ ok: true; zeile: string; stand: string } | { ok: false; status: 403 | 404 | 409 | 503; klasse: 'rechte' | 'nicht_gefunden' | 'konflikt' | 'voruebergehend'; fehler: string }> {
  let g: Gelesen;
  try { g = await businessAnfragenLesen(person); }
  catch { return { ok: false, status: 503, klasse: 'voruebergehend', fehler: 'Buchungsanfragen gerade nicht lesbar.' }; }
  if (!g.ok) return { ok: false, status: g.klasse === 'rechte' ? 403 : 503, klasse: g.klasse, fehler: g.fehler };
  // 24.12. (Ausbau mt): Karten auf eine Buchungs-SEITE — nur eigene Business-Seiten, Stand = `geaendert` der Seite (die Route vergleicht ihn selbst).
  if (BUCHUNGSSEITE_KARTEN.has(aktion)) {
    const s = g.seiten.find(x => x.id === f.id);
    if (!s) return { ok: false, status: 404, klasse: 'nicht_gefunden', fehler: BUCHUNGSSEITE_NICHT_DA };
    const k = buchungsseiteKarte(s, g.buchungen.filter(x => x.seiteId === s.id).length);
    if (!k.ok) return { ok: false, status: 409, klasse: 'konflikt', fehler: k.fehler };
    if (stand !== undefined && k.stand !== stand) return { ok: false, status: 409, klasse: 'konflikt', fehler: BUCHUNGSSEITE_GEAENDERT };
    return k;
  }
  const b = g.buchungen.find(x => x.id === f.id);
  if (!b) return { ok: false, status: 404, klasse: 'nicht_gefunden', fehler: BUCHUNG_NICHT_DA };
  const k = buchungKarte(aktion, f, b, g.seiten.find(s => s.id === b.seiteId));
  if (!k.ok) return { ok: false, status: 409, klasse: 'konflikt', fehler: stand ? BUCHUNG_GEAENDERT : k.fehler };
  if (stand !== undefined && k.stand !== stand) return { ok: false, status: 409, klasse: 'konflikt', fehler: BUCHUNG_GEAENDERT };
  return k;
}

export const BUCHUNGSANFRAGEN_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof lage }> = {
  [BUCHUNGSANFRAGEN_WERKZEUG]: { gruppe: GRUPPE, lauf: lage },
};

export const BUCHUNGSANFRAGEN_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  [BUCHUNGSANFRAGEN_WERKZEUG]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Buchungsanfragen lesen', nachher: 'Offene und verfallene Terminanfragen der Buchungsseiten (Business).' }) },
};

export const BUCHUNGSANFRAGEN_DEFS = [{
  name: BUCHUNGSANFRAGEN_WERKZEUG,
  description: 'Liest die offenen Terminanfragen der öffentlichen Buchungsseiten (Inbound-Leads, nur Business) MIT Kennung: Zeit, Status, Seite und die Angaben des Gasts (gekapselt). Dazu verfallene Anfragen, die noch nicht ins CRM übernommen sind. Annehmen/ablehnen/übernehmen danach über aktion_vorbereiten (buchungsanfrage_annehmen · buchungsanfrage_ablehnen · buchungsanfrage_uebernehmen) — immer Karte, nur per Klick aus der eigenen Sitzung.',
  input_schema: { type: 'object', properties: {} },
}] as const;
