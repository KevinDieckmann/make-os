// ─── Power Hour für Team-Konten — reines Regelwerk, ohne KI (14.11., Kevins Klickrunde: „Power Hour für Team-Konten wieder an, ohne KI“) ─────────
// Seit dcb8cf0d (Nacht 14.11.) läuft die Power Hour der Heads (Modell + Gesamt-CRM, lib/heads/takt.ts `powerHourPersonen`) für Team-Konten nicht
// mehr — das bleibt so. Hier bekommt ein operatives Konto mit Modul `crm` seine Power Hour aus dem festen Regelwerk `werIstDran`
// (lib/crm/heute.ts: Reihenfolge Versprechen → Signale → Deals → Kunden → Pflege, Kanal-Ampel, Sperren) — gerechnet NUR über seine Team-CRM-Sicht:
//   · Bestand eingeengt auf die sichtbaren Deals, Mandate, Firmen und Follow-ups (`teamUmfang`, `followupSichtbar`); Kampagnen, Events und
//     Teilnahmen gar nicht (gehören keiner Freigabe) — also auch keine „Neu“-Karten aus Kampagnen.
//   · Kartei eingeengt auf die sichtbaren Kontakte, Aktivitäten nur sichtbare (`aktivitaetSichtbar`), ohne private Notiz, Zahlung und
//     Lead-/Anreicherungsfelder (Prio, Aufhänger, Eignung, „vorgestellt durch“ — so gibt es keine „Neu“-Karten aus Akquise-Listen).
//   · Eine Karte gehört dem Team-Konto nur, wenn ES zuständig ist (Follow-up → Deal → Mandat → wer die Beziehung hält) — nie zwei Leute an
//     derselben Person; „beide“ meint die Personen der Instanz, nicht das Team-Konto.
//   · Ausgabe nur sichere Felder (Kennung, Name, Kategorie, Gründe, Kanal-Ampel, sichtbarer Deal, Follow-up) — keine Punkte (sie tragen den
//     Deal-Wert), keine Betriebs-Karten.
// Kein Modell, kein Manni, kein Netz — die Funktion ist rein; geladen wird in app/api/team/crm (GET, Feld `powerHour`).

import type { CrmBestand } from './typen';
import type { Kontakt } from '@/lib/make-one/crm';
import { werIstDran, type Kategorie, type Karte } from './heute';
import { teamUmfang, aktivitaetSichtbar, followupSichtbar, GETEILT_OHNE } from './team-sicht';
import type { Freigabe } from '@/lib/zugang/freigabe';

export interface TeamPowerHourKarte {
  kontaktId: string; name: string; kategorie: Kategorie; gruende: string[];
  kanal: { kanal: string; farbe: string; grund: string } | null;
  dealId?: string; followupId?: string; leitfaden?: string;
}

/** Felder der Kartei, die das Regelwerk für Team-Konten nie sieht. */
const OHNE = ['privatNotiz', 'privatNotizVon', 'zahlung', 'prio', 'aufhaenger', 'eignung', 'vorgestelltDurch', 'lead', 'anreicherung'] as const;

/** Wem eine Karte im Team-Regelwerk gehört — die rohen Zuständigkeiten, ohne die Team-Liste der Instanz. */
function gehoertRoh(c: Karte, crm: Pick<CrmBestand, 'followups' | 'mandate'>): string | undefined {
  if (c.followupId) { const f = (crm.followups ?? []).find(x => x.id === c.followupId); if (f?.zustaendig) return f.zustaendig; }
  if (c.chance) return c.chance.besitzer;
  if (c.bezug) { const m = (crm.mandate ?? []).find(x => x.id === c.bezug); if (m) return m.zustaendig; }
  return c.kontakt.besitzer;
}

export function teamPowerHour(bestand: CrmBestand, kartei: readonly Kontakt[], freigabe: Pick<Freigabe, 'gesellschaften'> | null | undefined, person: string, heute: string, n = 12): TeamPowerHourKarte[] {
  if (!person) return [];
  const u = teamUmfang(bestand, kartei, freigabe, person);
  const crm: CrmBestand = {
    ...bestand,
    chancen: bestand.chancen.filter(c => u.deals.has(c.id)),
    mandate: bestand.mandate.filter(m => u.mandate.has(m.id)),
    firmen: bestand.firmen.filter(f => u.firmen.has(f.id)),
    followups: (bestand.followups ?? []).filter(f => followupSichtbar(f, u, person)),
    kampagnen: [], events: [], teilnahmen: [],
  };
  const kontakte: Kontakt[] = kartei.filter(k => u.kontakte.has(k.id)).map(k => {
    const x = { ...k, aktivitaeten: (k.aktivitaeten ?? []).filter(a => aktivitaetSichtbar(a, k.id, u, person)) } as Kontakt & Record<string, unknown>;
    for (const f of OHNE) delete x[f];
    // Geteilter Kontakt: nächster Schritt, Wiedervorlage und Notiz am Kontakt gehören der ganzen Beziehung (lib/crm/team-sicht.ts `GETEILT_OHNE`).
    if (u.geteilt.has(k.id)) for (const f of GETEILT_OHNE) delete x[f];
    return x;
  });
  const { karten } = werIstDran(kontakte, crm, heute, person, n, [], { gehoert: c => gehoertRoh(c, crm) ?? '' });
  return karten.map(c => ({
    kontaktId: c.kontakt.id, name: c.name, kategorie: c.kategorie, gruende: c.gruende.slice(0, 5),
    kanal: c.kanal ? { kanal: String(c.kanal.kanal), farbe: c.kanal.farbe, grund: c.kanal.grund } : null,
    ...(c.chance && u.deals.has(c.chance.id) ? { dealId: c.chance.id } : {}),
    ...(c.followupId ? { followupId: c.followupId } : {}),
    ...(c.leitfaden ? { leitfaden: c.leitfaden } : {}),
  }));
}
