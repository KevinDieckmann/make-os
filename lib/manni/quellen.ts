// ─── Manni: Quellen-Marken unter jeder Antwort (25.12., Bewertung „Darstellung 8/10“) ───────────────────────────────────────────────
// Rein, client-sicher. Unter einer Antwort standen die benutzten Werkzeuge nur als Text („Finanzen · ✓“). Jetzt führt jede gelungene Marke dorthin,
// woher die Zahlen kamen — ein Klick öffnet den Bereich (Finanzen, Kalender, Kartei …). Gerechnet NUR aus dem Werkzeugnamen, der am Zug gespeichert
// ist (`ran`) — kein neues Feld, kein Inhalt, keine Kennung eines Datensatzes. Neues Werkzeug mit eigenem Bereich: eine Zeile in `QUELLE_VON`.
import { WEG } from '@/lib/wege';

export const QUELLE_VON: Readonly<Record<string, () => string>> = {
  finanzen_lage: () => WEG.zahlen(),
  liquiplan_lage: () => WEG.liquiditaet(),
  rechnungen_lage: () => WEG.rechnungen(),
  buchhaltung_lage: () => WEG.buchungen(),
  erfasse_rechnung: () => WEG.rechnungen(),
  erfasse_zahlung: () => WEG.zahlen(),
  erfasse_planposten: () => WEG.zahlen(),
  setze_kontostand: () => WEG.zahlen(),
  monatsabschluss_erfassen: () => WEG.zahlen(),
  haushalt_stand: () => WEG.privat(),
  haushalt_buchungen: () => WEG.privat(),
  haushalt_rechnung_erfassen: () => WEG.privat(),
  haushalt_rechnung_bezahlt: () => WEG.privat(),
  haushalt_zuordnen: () => WEG.privat(),
  freie_zeit: () => WEG.kalender(),
  plan_block: () => WEG.kalender(),
  create_task: () => WEG.aufgaben({}),
  was_haengt: () => WEG.aufgaben({}),
  setze_meilenstein: () => WEG.jahr(),
  setze_ziele: () => WEG.jahr(),
  setze_fokus: () => WEG.fokus(),
  crm_lage: () => WEG.markttraktion(),
  vertrieb_woche: () => WEG.deals(),
  chance_anlegen: () => WEG.deals(),
  suche_kontakt: () => WEG.kontakt(),
  notiere_kontakt: () => WEG.kontakt(),
  setze_kunde: () => WEG.kontakt(),
  entwurf_ansprache: () => WEG.markttraktion(),
  business_index: () => WEG.business(),
  fulfillment_lage: () => WEG.fulfillment(),
  prozesse_lage: () => WEG.prozesse(),
  gesellschaften_lesen: () => WEG.unternehmen(),
  lies_postfach: () => WEG.inbox(),
  suche_wissen: () => WEG.wissen(),
  lies_notiz: () => WEG.wissen(),
  notiz_anlegen: () => WEG.wissen(),
  notiz_ergaenzen: () => WEG.wissen(),
  frag_gedaechtnis: () => WEG.wissen(),
  hake_routine: () => WEG.routinen(),
  journal_eintrag: () => WEG.journal(),
  gesundheits_index: () => WEG.gesundheit(),
  setze_vitalwerte: () => WEG.gesundheit(),
  bauplan_notieren: () => WEG.bauplan(),
};

/** Wohin führt die Marke dieses Werkzeugs? Nur bei gelungenem Lauf, der nicht als Karte im Stapel liegt — sonst null. */
export function quelleHref(werkzeug: string, o: { ok: boolean; gestapelt?: boolean }): string | null {
  if (!o.ok || o.gestapelt) return null;
  const f = QUELLE_VON[werkzeug];
  return f ? f() : null;
}
