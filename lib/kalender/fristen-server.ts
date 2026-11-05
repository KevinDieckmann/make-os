// ─── Kalender — Fristen aus dem ganzen System lesen (Server, K6a, 29.09.) ────
// EINE Stelle, die die Quellen der Fristen lädt (Meilensteine, Bauplan-Etappen, Mandate, Zahlungen/Rechnungen des
// Finanzplans, CRM: DSGVO-Anträge/Angebote/Deals, Steuertermine als Vorlage) — genutzt von GET /api/kalender (Fristen-Ebene) und Glocke/Heute
// (lib/heute/anstehend-server.ts). Seit 04.10. auch Vertragsfristen der eigenen Gesellschaften (Register). Vorher lud die Route selbst; ein zweiter Leser hätte die Quellen kopiert.
// Steuertermine: nur mit eingeschaltetem Schalter (Kalender-Einstellungen `steuerVorlage.an`, Standard aus) aus dem
// Steuer-Modul — ohne Beträge, mit Hinweis „keine Steuerberatung; gegen BMF-Steuerkalender prüfen“.
// Gerechnet wird rein in lib/kalender/eintraege.ts `fristen` (Kündigungsfrist über `mandatFristen`, eine Rechnung).
// Wirft nie — eine fehlende Quelle fehlt einfach.

import { loadJson } from '@/lib/store/local-db';
import { ladeBauplan } from '@/lib/bauplan/speicher';
import { ladeCrm } from '@/lib/crm/speicher';
import { firmaVonMandat } from '@/lib/crm/firmen-bezug';
import { OFFENE_STUFEN } from '@/lib/crm/pipeline';
import { localDay } from '@/lib/zeit';
import { fristen, type Frist, type Quellen } from './eintraege';
import { ladeEinstellungen } from './einstellungen';
import { meilensteineSichtbarFuer } from '@/lib/planung/eigene-ziele-sicht-server';

/**
 * Vertragsfristen aus dem Gesellschafts-Register (04.10.) — nur für eine Person mit Zugang zur Firmen-Akte (`rechtZugangFuer`: Haushalt des
 * Inhabers, voller Haushaltszugang; Prüf-Fund 11.10. — ein Konto „nur Business“ bekommt sie nicht). Ohne Person keine.
 * Gerechnet rein in lib/gesellschaften/modell.ts `vertragsStichtage`.
 */
export async function vertragsFristenLesen(betrachter: string | null): Promise<NonNullable<Quellen['vertraege']>> {
  const { rechtZugangFuer } = await import('@/lib/recht/server');
  const z = await rechtZugangFuer(betrachter);
  if (!z) return [];
  const h = z.haushalt;
  const { ladeRegister } = await import('@/lib/gesellschaften/server');
  const { alleGesellschaften, vertragsStichtage } = await import('@/lib/gesellschaften/modell');
  return vertragsStichtage(alleGesellschaften(await ladeRegister(h)));
}

/**
 * Steuertermine als Vorlage (Zusatzthema #11) — NUR wenn in den Kalender-Einstellungen eingeschaltet (Standard aus).
 * Quelle ist das Steuer-Modul (lib/steuern: eure Einstellungen, Werktag nach § 108 AO, Erklärungsfristen) — der Kalender
 * kopiert keine eigene Regel und keine Beträge; abgehakte Fristen gelten als erledigt.
 */
export async function steuerFristenLesen(heute: string): Promise<NonNullable<Quellen['steuer']>> {
  const { ladeSteuerEinstellungenMitPlan: ladeSteuerEinstellungen, STEUERN } = await import('@/lib/steuern/speicher');
  const { fristen: steuerFristen, EINHEIT_LABEL } = await import('@/lib/steuern/rechnen');
  const { gehoertZuPrivat } = await import('@/lib/einheiten');
  const [e, d] = await Promise.all([ladeSteuerEinstellungen(), loadJson<{ abgehakt?: Record<string, unknown> }>(STEUERN)]);
  return steuerFristen(e, heute, d?.abgehakt ?? {}).filter(f => !f.erledigt)
    // Privat sind auch die Fristen der Privat-Einheiten (05.10.: Selbstständigkeit, `gehoertZuPrivat`) — Konten ohne Privat-Recht sehen sie nicht.
    .map(f => ({ datum: f.datum, art: `${f.einheit}-${f.art}`, titel: `${EINHEIT_LABEL[f.einheit]}: ${f.titel}`, hinweis: f.hinweis, ...(gehoertZuPrivat(f.einheit) ? { privat: true } : {}) }));
}

/**
 * Die Quellen der Fristen (ohne Rechnung) für `betrachter`. Das Fenster wählt `fristen` (Steuer-Vorlage: −30 … +365 Tage ab heute).
 * Meilensteine nur, die der Betrachter sehen darf (08.10., eigene Ziele nur geteilt: keiner an einem nicht geteilten eigenen Ziel einer
 * anderen Person; ohne Person keiner an einem eigenen Ziel) — kann die Regel nicht gelesen werden, fehlen die Meilensteine.
 */
export async function fristenQuellenLesen(betrachter: string | null): Promise<Quellen> {
  // Rolle „operativ“ (05.11.): keine Firmenfinanzen, kein Management — Zahlungen, Rechnungen, Steuern, Verträge und Pflichten der
  // Gesellschaften fehlen (EINE Stelle für Kalender, Heute und Glocke). Mandate, Deals, Angebote bleiben (operative Arbeit).
  const { firmenFinanzenGesperrtFuer } = await import('@/lib/zugang/operativ');
  if (betrachter && await firmenFinanzenGesperrtFuer(betrachter)) {
    const q = await fristenQuellenRoh(betrachter);
    return { ...q, zahlungen: undefined, rechnungen: undefined, steuer: [], vertraege: [], unternehmen: [] };
  }
  return fristenQuellenRoh(betrachter);
}

async function fristenQuellenRoh(betrachter: string | null): Promise<Quellen> {
  const [meilensteine, bauplan, crm, finanzplan, einst, vertraege, unternehmen] = await Promise.all([
    loadJson<{ meilensteine?: (NonNullable<Quellen['meilensteine']>[number] & { zielId?: string; abgeleitetVon?: string })[] }>('meilensteine')
      .then(async f => ({ meilensteine: await meilensteineSichtbarFuer(f?.meilensteine, betrachter) })).catch(() => null),
    ladeBauplan().catch(() => null),
    ladeCrm().catch(() => null),
    loadJson<{ zahlungen?: Quellen['zahlungen']; rechnungen?: Quellen['rechnungen'] }>('finanzplan').catch(() => null),
    ladeEinstellungen().catch(() => null),
    vertragsFristenLesen(betrachter).catch(() => []),
    // Unternehmen › Schild (10.10.): Pflichten, Dokument-Abläufe, Marken/Domains/Versicherungen — gerechnet in lib/gesellschaften/schild/ampel.ts.
    // Nur mit Zugang zur Firmen-Akte (Prüf-Fund 11.10.).
    import('@/lib/gesellschaften/schild-server').then(m => m.schildFristenLesen(betrachter)).catch(() => []),
  ]);
  return {
    meilensteine: meilensteine?.meilensteine, etappen: bauplan?.etappen,
    // Mandanten klickbar (28.09.): der Name der CRM-Firma (per Kennung) statt des alten Kundentexts.
    mandate: crm?.mandate.map(m => ({ ...m, kunde: firmaVonMandat(m, crm.firmen)?.name ?? m.kunde })) as Quellen['mandate'],
    zahlungen: finanzplan?.zahlungen, rechnungen: finanzplan?.rechnungen,
    // K6a: CRM-Fristen — nur Kennung, Art/Titel und Datum (Anträge ohne Namen).
    antraege: crm?.antraege.map(a => ({ id: a.id, art: a.art, frist: a.frist, status: a.status })),
    angebote: crm?.angebote.map(a => ({ id: a.id, titel: a.titel, status: a.status, gueltigBis: a.gueltigBis })),
    deals: crm?.chancen.map(c => ({ id: c.id, titel: c.titel, stufe: c.stufe, ...(c.erwartetAm ? { erwartetAm: c.erwartetAm } : {}), besitzer: c.besitzer, offen: OFFENE_STUFEN.includes(c.stufe) })),
    steuer: einst?.steuerVorlage.an ? await steuerFristenLesen(localDay()).catch(() => []) : [],
    vertraege,
    unternehmen,
  };
}

/** Alle Fristen im Fenster [von, bis) — Berliner Tage — für `betrachter` (Pflicht: `null` = Systemlauf). */
export async function fristenLesen(von: string, bis: string, heute: string, betrachter: string | null): Promise<Frist[]> {
  return fristen(await fristenQuellenLesen(betrachter), von, bis, heute);
}
