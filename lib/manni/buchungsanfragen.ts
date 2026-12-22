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

export const BUCHUNGSANFRAGEN_WERKZEUG = 'buchungsanfragen_lage';
/** Gruppe `kalender` (Kategorie kalender) — die Anfragen kommen über die Buchungsseiten des Kalenders. */
const GRUPPE = 'kalender';
/** Höchstens so viele Zeilen je Liste — der Rest wird gezählt und genannt, nie still weggelassen. */
export const BUCHUNG_ZEILEN = 30;

export interface AnfrageKurz {
  id: string; seiteId: string; start: string; ende: string; status: string; name?: string; firma?: string; anliegen?: string;
  angefragtAm?: string; angelegt?: string; reserviertBis?: string; emailBestaetigtAm?: string; kontaktId?: string; verfallen?: boolean;
}
export interface SeiteKurz { id: string; titel?: string; zielKalender?: string }

const wann = (b: Pick<AnfrageKurz, 'start' | 'ende'>) => `${b.start.slice(8, 10)}.${b.start.slice(5, 7)}.${b.start.slice(0, 4)} ${b.start.slice(11, 16)}–${b.ende.slice(11, 16)}`;
const kurz = (s: unknown, n: number) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : '');

/** Rein (getestet): offene (vorläufig/angefragt) und verfallene, noch nicht übernommene Anfragen als Text — Kennungen außen, Text Dritter gekapselt. */
export function buchungsanfragenText(buchungen: readonly AnfrageKurz[], seiten: readonly SeiteKurz[]): string {
  const titel = new Map(seiten.map(s => [s.id, kurz(s.titel, 60) || 'Buchungsseite']));
  const offen = buchungen.filter(b => b.status === 'angefragt' || b.status === 'vorlaeufig').sort((a, b) => a.start.localeCompare(b.start));
  const verfallen = buchungen.filter(b => b.status === 'abgelaufen' && b.verfallen && !b.kontaktId).sort((a, b) => b.start.localeCompare(a.start));
  const kopf = `BUCHUNGSANFRAGEN (Business): ${offen.length} offen · ${verfallen.length} verfallen ohne Übernahme.`;
  if (!offen.length && !verfallen.length) return `${kopf}\nKeine offenen Anfragen. Ansicht: ${WEG.kalender()}`;
  // Kopf je Zeile (Kennung, Zeit, Status, Seite) außen — Name, Firma und Anliegen schrieb der Gast: nur im fremd()-Block, je Kennung.
  const zeileAussen = (b: AnfrageKurz) => `- [${b.id}] ${wann(b)} · ${b.status === 'vorlaeufig' ? 'vorläufig (Adresse noch nicht bestätigt)' : 'angefragt'} · Seite „${titel.get(b.seiteId) ?? 'Buchungsseite'}“`
    + `${b.emailBestaetigtAm ? ' · Adresse bestätigt' : ''}${b.reserviertBis ? ` · reserviert bis ${b.reserviertBis.slice(0, 16).replace('T', ' ')}` : ''}`;
  const zeileVerfallen = (b: AnfrageKurz) => `- [${b.id}] Wunschtermin ${wann(b)} verstrichen · Seite „${titel.get(b.seiteId) ?? 'Buchungsseite'}“`;
  const gast = (b: AnfrageKurz) => `[${b.id}] ${kurz(b.name, 80) || '—'}${b.firma ? ` · ${kurz(b.firma, 80)}` : ''}${b.anliegen ? ` · Anliegen: ${kurz(b.anliegen, 300)}` : ''}`;
  const teile: string[] = [kopf];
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

async function lage(_input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', 'Keine Person — Buchungsanfragen liest Manni nur für eine angemeldete Person.');
  if (kontext?.sicht === 'privat') return fehlschlag('rechte', 'Buchungsanfragen sind Inbound-Leads — die liest Manni nur im Bereich Business.');
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person).catch(() => false))) return fehlschlag('rechte', 'Nur im Haushalt des Inhabers.');
  try {
    // Wie ein Klick der Person: dieselbe Route (Zugang des Kalenders, ohne Token-/Link-Hashes).
    const { GET } = await import('@/app/api/kalender/buchung/route') as unknown as { GET: Handler };
    const res = await GET(new Request('http://intern/api/kalender/buchung', { headers: { 'x-make-user': person } }), { params: Promise.resolve({}) });
    if (res.status === 401 || res.status === 403) return fehlschlag('rechte', 'Buchungsseiten sind für dieses Konto nicht freigegeben.');
    if (res.status >= 400) return fehlschlag('voruebergehend', `Buchungsanfragen gerade nicht lesbar (${res.status}).`);
    const json = await res.json().catch(() => ({})) as { seiten?: unknown; buchungen?: unknown };
    const seiten = (Array.isArray(json.seiten) ? json.seiten : []).filter((s): s is SeiteKurz => !!s && typeof (s as SeiteKurz).id === 'string');
    // Nur Seiten, deren Zielkalender im Business liegt — eine private Buchungsseite erscheint hier nie.
    const [{ ladeEinstellungen }, { spaceVonKalender }] = await Promise.all([import('@/lib/kalender/einstellungen'), import('@/lib/kalender/space')]);
    const e = await ladeEinstellungen();
    const business = new Set(seiten.filter(s => spaceVonKalender(e, String(s.zielKalender ?? '')) === 'business').map(s => s.id));
    const buchungen = (Array.isArray(json.buchungen) ? json.buchungen : [])
      .filter((b): b is AnfrageKurz => !!b && typeof (b as AnfrageKurz).id === 'string' && typeof (b as AnfrageKurz).start === 'string' && business.has((b as AnfrageKurz).seiteId));
    return erfolg(buchungsanfragenText(buchungen, seiten.filter(s => business.has(s.id))));
  } catch (err) {
    return fehlschlag('voruebergehend', `Buchungsanfragen gerade nicht lesbar: ${err instanceof Error ? err.message.slice(0, 120) : 'Fehler'}`);
  }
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
