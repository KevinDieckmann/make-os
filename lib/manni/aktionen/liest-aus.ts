// ─── Aktions-Katalog: welches Lese-Werkzeug liefert die Kennungen? (19.12., Runde 2 „Schärfen“) ─────────────────────────────────────────
// Eine Aktion auf einem bestehenden Eintrag braucht dessen Kennung — und die bekommt Manni nur aus einem Lese-Werkzeug. Stand vorher: der Katalog
// nannte das Werkzeug höchstens im Fließtext, und in der Werkzeug-Wahl fehlte es oft (kein Platz, anderer Bereich) → Manni riet Kennungen oder fragte.
// Jetzt: `liestAusVon(aktion)` = das Feld `liestAus` der Aktion, sonst die Zuordnung des Bestands hier. Genutzt von
//   · `katalogFuer` (lib/manni/aktionen.ts): „Kennungen: <werkzeug>“ in der vollen Zeile und die Frage, welche Aktionen in diesem Zug voll erscheinen,
//   · `manniWerkzeugWahl` (lib/manni/werkzeug-wahl.ts): das Werkzeug kommt sicher mit, sobald sein Bereich trifft.
// Rein, client-sicher, ohne Importe außer dem Typ. Neue Aktion: Feld `liestAus` an der Aktion setzen (nicht hier nachtragen).

import type { AktionDef } from './typen';

/** Bestand bis 19.12. (Runde 1) — Kennung der Aktion → Lese-Werkzeug. Aktionen ohne Zeile brauchen keine Kennung aus dem Bestand (reines Anlegen). */
const BESTAND: Readonly<Record<string, string>> = {
  // Vertrieb
  deal_stufe: 'pipeline', kontakt_anlegen: 'crm_suche', firma_anlegen: 'crm_suche', netzwerk_status: 'crm_suche',
  angebot_stellen: 'angebote_lage', angebot_gmail_entwurf: 'angebote_lage', angebot_annehmen: 'angebote_lage', angebot_ablehnen: 'angebote_lage',
  angebot_version: 'angebote_lage', angebot_gesendet: 'angebote_lage', angebot_senden: 'angebote_lage',
  kampagne_status: 'kampagnen_lage', netzwerk_erfassen: 'besuche_lage', netzwerk_danke: 'besuche_lage',
  // Marketing, Events, Übergabe
  kampagne_planen: 'kampagnen_lage', kampagne_aufgaben: 'kampagnen_lage',
  event_aendern: 'events_lage', event_gast_hinzu: 'events_lage', event_gast_status: 'marketing_stand', event_gast_weg: 'marketing_stand',
  umsatzziel_aendern: 'marketing_stand', leadkanal_aendern: 'marketing_stand', uebergabe_team: 'crm_suche',
  kundenlink_verlaengern: 'marketing_stand', kundenlink_widerrufen: 'marketing_stand',
  vertrag_anlegen: 'marketing_stand', vertrag_fertigstellen: 'marketing_stand', vertrag_status: 'marketing_stand', vertrag_versenden: 'marketing_stand',
  newsletter_brevo_entwurf: 'marketing_stand', newsletter_test: 'marketing_stand', newsletter_versenden: 'marketing_stand',
  werkstatt_rendern: 'marketing_stand', community_antworten: 'marketing_stand', community_erledigt: 'marketing_stand',
  // Finanzen
  rechnung_entwurf: 'mandate_lage', rechnung_mahnen: 'rechnungen_lage', rechnung_stellen: 'rechnungen_lage', rechnung_bezahlt: 'rechnungen_lage',
  rechnung_stornieren: 'rechnungen_lage', rechnung_zurueckziehen: 'rechnungen_lage', rechnung_kopieren: 'rechnungen_lage', rechnung_zuordnen: 'rechnungen_lage',
  buchung_zuordnen: 'buchhaltung_lage', buchungsregel_lernen: 'buchhaltung_lage', kontostand_eintragen: 'buchhaltung_lage', konto_archivieren: 'buchhaltung_lage',
  finanzplan_wert: 'buchhaltung_lage', steuer_frist_abhaken: 'buchhaltung_lage',
  // Planung (beide Modi)
  meilenstein_anlegen: 'planung_lage', ziel_aendern: 'planung_lage', ziel_abschliessen: 'planung_lage', ziel_archivieren: 'planung_lage', routine_aendern: 'routinen_lage',
  kapazitaet_grundwert: 'kapazitaet_lage', kapazitaet_ausnahme: 'kapazitaet_lage', fokus_soll: 'kapazitaet_lage', zeit_umbuchen: 'kapazitaet_lage', zeit_zuordnen: 'kapazitaet_lage',
  // Prozesse und Lieferung
  prozess_starten: 'prozesse_lage', fall_starten: 'lieferung_lage', fall_schritt: 'lieferung_lage', fall_notiz: 'lieferung_lage',
  // Unternehmen: Kennung der Gesellschaft aus der Lage, Kennungen der Einträge aus der Akte
  beschluss_entwurf: 'unternehmen_lage', register_steckbrief: 'unternehmen_lage', schild_ereignis: 'unternehmen_lage',
  schild_risiko: 'unternehmen_akte', schild_risiko_bewerten: 'unternehmen_akte', schild_dokument: 'unternehmen_akte', schild_marke: 'unternehmen_akte',
  schild_domain: 'unternehmen_akte', schild_versicherung: 'unternehmen_akte', schild_pflicht: 'unternehmen_akte',
  register_gesellschafter: 'unternehmen_akte', register_organ: 'unternehmen_akte', register_vertrag: 'unternehmen_akte',
  beschluss_abstimmen: 'unternehmen_akte', beschluss_fassen: 'unternehmen_akte', beschluss_folgen: 'unternehmen_akte',
  // Privat — jede Aktion hängt am Lese-Werkzeug ihres Themas (so erscheint je Zug nur das Thema voll, nicht der ganze Privat-Katalog)
  erholung_einheit: 'routinen_lage', erholung_ziel: 'routinen_lage', erholung_fokus: 'routinen_lage', erholung_programm: 'routinen_lage',
  koerper_eintrag: 'gesundheits_index', koerper_leitsatz: 'gesundheits_index', alltag_einstellen: 'gesundheits_index', routine_privat_anlegen: 'routinen_lage',
  rezept_anlegen: 'einkauf_lage', einkauf_abhaken: 'einkauf_lage',
  familie_date: 'familie_lage', familie_date_status: 'familie_lage', familie_wertschaetzung: 'familie_lage', familie_thema: 'familie_lage', familie_wunsch: 'familie_lage',
  mensch_anlegen: 'familie_lage', mensch_notiz: 'familie_lage', zielkarte_anlegen: 'familie_lage', zielkarte_fortschritt: 'familie_lage', familienrunde_festhalten: 'familie_lage',
  haushalt_budget: 'haushalt_stand', sparziel_anlegen: 'haushalt_stand', sparziel_einzahlen: 'haushalt_stand', fixkosten_markieren: 'haushalt_buchungen',
};

/** Das Lese-Werkzeug, das die Kennungen für diese Aktion liefert — oder null (reines Anlegen ohne Bezug auf einen Eintrag). */
export function liestAusVon(a: Pick<AktionDef, 'id' | 'liestAus'>): string | null {
  return a.liestAus ?? BESTAND[a.id] ?? null;
}

/** Nur für den Wächter: die Kennungen der Bestands-Zuordnung (keine darf verwaisen). */
export const LIEST_AUS_BESTAND: readonly string[] = Object.keys(BESTAND);
