// ─── Manni: Termin mit einem Kontakt verknüpfen (18.12., Gegenprüfung Punkt 4) ─────────────────────────────────────────────────────
// Bisher konnte Manni Termine lesen und als Karte anlegen/verschieben/absagen (lib/manni/termin-werkzeug.ts), aber einen bestehenden Termin
// nicht an einen Kontakt der Kartei hängen. Das gibt es in der Oberfläche schon (Kalender › Termin › Bezug) — EIN Weg: `PATCH /api/kalender/termin`
// mit `bezug: { kontaktId }`. Die Route schreibt nur Kennungen in `kalender-bezug` (nie in den Termin), protokolliert ohne Titel und legt am
// Kontakt die Meeting-Aktivität an (`terminAktivitaetenSetzen`). Genau diese Route ruft das Werkzeug — über `innen()` im Namen der Person.
//
// Regeln:
//   · IMMER Karte: Register-Stufe `freigabe` (wirkt auf das CRM) — gelaufen wird erst auf das Ja (`kontext.freigegebenVon`); ohne Ja wird
//     nichts geschrieben, auch wenn ein Aufrufer die Hülle umgeht (`brauchtFreigabe`).
//   · Nur Business: Gruppe `kontakte` → Bereich Business (Kontakte der Markttraktion gibt es in der Privat-Sicht nicht); der Termin muss in einem
//     Business-Kalender liegen und für die Person sichtbar sein (`termineFuerManni`: private der anderen nur „Belegt“ → nie verknüpfbar).
//   · Kontakt nur als Kennung `c-…` aus der Kartei; Art. 18 (eingeschränkt) → nie, ohne Namen im Satz. Schon verknüpft → nichts doppelt.
//   · Antworten an Manni nur Kennungen und Tag — nie Titel, Namen oder Adressen.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { brauchtFreigabe, erfolg, fehlschlag, klasseAusStatus } from '@/lib/werkzeuge/vertrag';
import { localDay, tagePlus } from '@/lib/zeit';

export const TERMIN_VERKNUEPFEN_WERKZEUG = 'termin_verknuepfen';
/** Gruppe `kontakte` (Business, Kategorie crm) — wie notiere_kontakt: die Wirkung landet am Kontakt. */
export const TERMIN_VERKNUEPFEN_GRUPPE = 'kontakte';
const KONTAKT = /^c-[A-Za-z0-9_.:-]{1,78}$/;
const DEAL = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/;
const KEINE_PERSON = 'Keine Person — Termine verknüpft Manni nur für eine angemeldete Person.';
export const TV_ART18 = 'Diese Person ist eingeschränkt (Art. 18 DSGVO) — sie wird mit keinem Termin verknüpft. Nichts geändert.';

/** Eingabe prüfen (rein, getestet): Termin-Kennung aus termine_lesen, Kontakt-Kennung `c-…`, optional Deal. */
export function tvEingabe(input: Record<string, unknown>): { ok: true; termin: string; kontakt: string; deal?: string } | { ok: false; fehler: string } {
  const termin = typeof input.termin === 'string' ? input.termin.trim() : '';
  const kontakt = typeof input.kontakt === 'string' ? input.kontakt.trim() : '';
  const deal = typeof input.deal === 'string' ? input.deal.trim() : '';
  if (!termin || termin.length > 300) return { ok: false, fehler: 'termin fehlt — die Kennung (termin=…) aus termine_lesen.' };
  if (!KONTAKT.test(kontakt)) return { ok: false, fehler: 'kontakt als Kennung aus der Kartei (c-…, z. B. aus crm_suche oder kontakt_akte) — nie ein Name.' };
  if (deal && !DEAL.test(deal)) return { ok: false, fehler: 'deal als Kennung aus der Pipeline.' };
  return { ok: true, termin, kontakt, ...(deal ? { deal } : {}) };
}

/** Der Bezug, den die Route bekommt (rein): nur Kennungen; schon gesetzt → null (nichts zu tun). */
export function tvBezug(alt: Partial<Record<string, string>> | undefined, kontakt: string, deal?: string): Record<string, string> | null {
  const neu: Record<string, string> = {};
  if (alt?.kontaktId !== kontakt) neu.kontaktId = kontakt;
  if (deal && alt?.dealId !== deal) neu.dealId = deal;
  return Object.keys(neu).length ? neu : null;
}

type SichtTermin = { id: string; start: string; kalender: string; maskiert?: true; serie?: boolean; bezug?: Partial<Record<string, string>>; von?: string; wer?: string; persoenlich?: string };

async function verknuepfen(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const e = tvEingabe(input);
  if (!e.ok) return fehlschlag('eingabe', e.fehler);
  if (kontext?.sicht === 'privat') return fehlschlag('rechte', 'Kontakte der Markttraktion gibt es in der Privat-Sicht nicht — Termine verknüpft Manni nur im Bereich Business.');
  // Immer Karte: ohne Ja schreibt das Werkzeug nichts (die Register-Stufe `freigabe` legt die Karte; das hier ist das Netz darunter).
  if (!kontext?.freigegebenVon) return brauchtFreigabe(`VORBEREITET, NICHT AUSGEFÜHRT — Termin ${e.termin} mit Kontakt ${e.kontakt} verknüpfen wartet auf das Ja der Person im Freigabe-Stapel.`);
  const [{ personImHaushaltDesInhabers }, { termineFuerManni }, { spaceVonKalender }, { kontakteFuerVerarbeitung }] = await Promise.all([
    import('@/lib/zugang/haushalt-inhaber'), import('@/lib/kalender/manni-sicht-server'), import('@/lib/kalender/space'), import('@/lib/crm/verarbeitung'),
  ]);
  if (!(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Nur im Haushalt des Inhabers.');
  // Kontakt: in der Kartei, nicht eingeschränkt.
  const kartei = await kontakteFuerVerarbeitung({ mitEingeschraenkten: true }).catch(() => null);
  if (!kartei) return fehlschlag('voruebergehend', 'Die Kartei ist gerade nicht lesbar — nichts geändert.');
  const k = kartei.find(x => x.id === e.kontakt);
  if (!k) return fehlschlag('nicht_gefunden', `Kontakt ${e.kontakt} gibt es nicht.`);
  if (k.eingeschraenkt) return fehlschlag('sperre', TV_ART18);
  // Termin: sichtbar für die Person, in einem Business-Kalender, kein „Belegt“.
  const heute = localDay();
  let termine: SichtTermin[];
  let fach: string | null = null;
  let google: Record<string, string> = {};
  try {
    const r = await termineFuerManni(person, tagePlus(heute, -180), tagePlus(heute, 400));
    termine = (r.termine as unknown as SichtTermin[]).filter(t => !t.maskiert && (r.einstellungen ? spaceVonKalender(r.einstellungen, t.kalender) : 'privat') === 'business');
    google = ((r.einstellungen as { google?: Record<string, string> } | null)?.google ?? {});
    fach = await (await import('@/lib/kalender/einstellungen')).fachVonPerson(person).catch(() => null);
  } catch (err) { return fehlschlag('voruebergehend', `Kalender nicht lesbar: ${err instanceof Error ? err.message.slice(0, 160) : 'Fehler'}`); }
  const t = termine.find(x => x.id === e.termin);
  if (!t) return fehlschlag('nicht_gefunden', 'Diesen Termin gibt es in den Business-Kalendern nicht (mehr) — lies die Termine neu (termine_lesen). Nichts geändert.');
  // 19.12.: nur eigene Termine (dieselbe Regel wie verschieben/absagen) — einen Termin einer anderen Person hängt Manni an keinen Kontakt.
  const { terminIstEigen } = await import('@/lib/manni/termin-werkzeug');
  if (!terminIstEigen(t, person, fach, google)) return fehlschlag('rechte', 'Das ist nicht dein Termin — Manni verknüpft nur eigene Termine mit einem Kontakt. Nichts geändert.');
  const bezug = tvBezug(t.bezug, e.kontakt, e.deal);
  if (!bezug) return erfolg(`Termin ${t.id} war schon mit Kontakt ${e.kontakt} verknüpft — nichts doppelt.`);
  const { innen } = await import('@/lib/manni/innen');
  const a = await innen('/api/kalender/termin', 'PATCH', { uid: t.id, bezug }, person);
  if (a.status >= 400 || a.json.ok === false) return fehlschlag(klasseAusStatus(a.status), String(a.json.fehler ?? a.json.error ?? `Abgelehnt (${a.status}).`).slice(0, 240));
  const hinweis = typeof a.json.hinweis === 'string' ? ` ${a.json.hinweis.slice(0, 160)}` : '';
  return erfolg(`Termin ${t.id} (${t.start.slice(0, 10)}) ist jetzt mit Kontakt ${e.kontakt}${bezug.dealId ? ` und Deal ${bezug.dealId}` : ''} verknüpft${t.serie ? '' : ' — am Kontakt steht das Meeting im Verlauf'}.${hinweis}`);
}

export const TERMIN_VERKNUEPFEN_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof verknuepfen }> = {
  [TERMIN_VERKNUEPFEN_WERKZEUG]: { gruppe: TERMIN_VERKNUEPFEN_GRUPPE, lauf: verknuepfen },
};

const kurz = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
export const TERMIN_VERKNUEPFEN_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  // Freigabe: wirkt auf das CRM (Meeting-Aktivität am Kontakt) — immer Karte, gelaufen wird erst auf das Ja.
  [TERMIN_VERKNUEPFEN_WERKZEUG]: { gruppe: TERMIN_VERKNUEPFEN_GRUPPE, risiko: 'freigabe', vorschau: async i => ({ titel: 'Termin mit Kontakt verknüpfen', nachher: `Termin ${kurz(i.termin, 80)} ↔ Kontakt ${kurz(i.kontakt, 80)}${i.deal ? ` · Deal ${kurz(i.deal, 80)}` : ''}` }) },
};

export const TERMIN_VERKNUEPFEN_DEFS = [
  {
    name: TERMIN_VERKNUEPFEN_WERKZEUG,
    description: 'Hängt einen bestehenden Business-Termin an einen Kontakt der Kartei (optional auch an einen Deal) — als Karte zum Ja; erst nach dem Ja steht der Bezug am Termin und das Meeting im Verlauf des Kontakts. Termin NUR als Kennung (termin=…) aus termine_lesen, Kontakt NUR als Kennung (c-…) aus crm_suche oder kontakt_akte — nie ein Name. Lädt niemanden ein und ändert Zeit, Titel und Gäste nicht.',
    input_schema: {
      type: 'object',
      properties: {
        termin: { type: 'string', minLength: 1, maxLength: 300, description: 'Kennung des Termins aus termine_lesen' },
        kontakt: { type: 'string', minLength: 3, maxLength: 80, description: 'Kontakt-Kennung aus der Kartei (c-…)' },
        deal: { type: 'string', maxLength: 80, description: 'Kennung eines Deals aus der Pipeline (optional)' },
      },
      required: ['termin', 'kontakt'],
    },
  },
];
