// ─── Manni handelt: Werkzeug `aktion_vorbereiten`, Stapel-Art „manni“, Ausführer (13.12., MANNI_PLAN.md › 12, F1) ──────────
// Der Katalog (rein) steht in lib/manni/aktionen.ts. Hier:
//   1. `aktion_vorbereiten` prüft die Felder gegen den Katalog und legt EINE Karte in den Freigabe-Stapel (bezug art „manni“).
//      Es ändert nichts — wie `crm_vorschlag`; deshalb Risiko „frei“. Die feste Kennung (Ziel-/Meilenstein-Kennung bzw. `anfrageId`)
//      wird jetzt vergeben: ein wiederholtes Ja wirkt nur einmal.
//   2. Die Stapel-Art „manni“ führt auf ein Ja aus — über DIESELBE Route, die ein Klick in der Oberfläche trifft:
//      · Ja aus der eigenen Sitzung (`opt.sitzung`) → die Route wird im Prozess mit `x-make-user` der Person aufgerufen, OHNE
//        Dienstschlüssel — die Route sieht genau, was ein Klick sieht (Rechte, „nur von Hand“, Stand/409, Grenzen, Protokoll).
//      · Ja über den Dienstweg (z. B. Telegram) → nur `intern` und nur über `innen()` (lib/manni/innen.ts); `aussen`/`geld` → 403.
//      Das Ja ist bewusst KEIN Werkzeug: kein eingeschleuster Aufruf gibt eine Karte selbst frei.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { StapelArtFreigabe } from '@/lib/manni/stapel-arten';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { brauchtFreigabe, fehlschlag } from '@/lib/werkzeuge/vertrag';
import { neueKennung } from '@/lib/kennung';
import { AKTION, aktionPruefen, katalogFuer, katalogZeile, nurMitSitzung, nurPerKlick, type AktionDef, type KatalogSicht } from './aktionen';
import { MANNI_BEREICHE } from './werkzeug-wahl';
import { brauchtGeldZeile, geldZeile, GELD_ROUTEN } from './aktion-geld';
import { GELD_NUR_BUSINESS, GELD_SATZ_AKTIONEN, geldAufloesen, type GeldLesen } from './geld-satz';
import { localDay } from '@/lib/zeit';
import { BAU_KOPF, bauKennung } from '@/lib/bau/kennung';
import { BUCHUNG_KARTEN } from './aktionen/buchung';

export const AKTION_WERKZEUG = 'aktion_vorbereiten';
const KEINE_PERSON = 'Keine Person — Aktionen bereitet Manni nur für eine angemeldete Person vor.';

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

/** Routen, die eine Aktion auf ein Ja aus der Sitzung treffen darf (dynamisch geladen). Neue Katalog-Route → Zeile hier (Wächter prüft). */
export const AKTION_ROUTEN: Record<string, () => Promise<Record<string, unknown>>> = {
  '/api/state/ziele': () => import('@/app/api/state/ziele/route'),
  '/api/state/meilensteine': () => import('@/app/api/state/meilensteine/route'),
  '/api/rechnung': () => import('@/app/api/rechnung/route'),
  '/api/crm/angebot': () => import('@/app/api/crm/angebot/route'),
  '/api/crm/bestand': () => import('@/app/api/crm/bestand/route'),
  // 18.12.: Prozess von Hand starten (Aktion prozess_starten).
  '/api/prozesse/laeufe': () => import('@/app/api/prozesse/laeufe/route'),
  // 18.12. (A4): Lieferung im Fulfillment (fall_starten · fall_schritt · fall_notiz) — die Route schreibt nur per Sitzung.
  '/api/fulfillment/fall': () => import('@/app/api/fulfillment/fall/route'),
  // 19.12. (Funktions-Check): Beschluss-Entwurf ins Beschluss-Buch (Aktion beschluss_entwurf) — die Route nimmt nur volle Mitglieder im Haushalt der Inhaber.
  '/api/gesellschaften': () => import('@/app/api/gesellschaften/route'),
  // 19.12. (Abdeckung P5 Unternehmen, lib/manni/aktionen/unternehmen.ts): Schild (Risiko, Dokument-Vermerk, Marke, Domain, Versicherung, Ereignis,
  // Pflicht-Vermerk) und „Folgen vorschlagen“ am Beschluss. Register und Beschluss-Buch laufen über '/api/gesellschaften' (oben) — nur per Sitzung.
  '/api/gesellschaften/schild': () => import('@/app/api/gesellschaften/schild/route'),
  '/api/gesellschaften/beschluesse': () => import('@/app/api/gesellschaften/beschluesse/route'),
  // 19.12. (Abdeckung P1 Vertrieb, lib/manni/aktionen/vertrieb.ts): Person/Firma anlegen, Formular „Angebot anfordern“ und externe Links, Netzwerken
  // (erfassen, Danke), Vernetzen-Runde. Bis auf die Vernetzen-Runde nehmen diese Routen nur eine Sitzung (Dienstweg 403) — keine Zeile in lib/manni/innen.ts.
  '/api/crm/person': () => import('@/app/api/crm/person/route'),
  '/api/crm/formulare': () => import('@/app/api/crm/formulare/route'),
  '/api/netzwerken': () => import('@/app/api/netzwerken/route'),
  '/api/crm/netzwerk': () => import('@/app/api/crm/netzwerk/route'),
  // 22.12. (Abdeckung): Buchungsanfragen annehmen/ablehnen/übernehmen (Route nur per Sitzung — `freigeben`/`anfrage-uebernehmen` 403 über den Dienstweg)
  // und Mandat beenden samt Liquiditätsplan (lib/manni/aktionen/buchung.ts, mandate.ts).
  '/api/kalender/buchung': () => import('@/app/api/kalender/buchung/route'),
  '/api/crm/liquiplan': () => import('@/app/api/crm/liquiplan/route'),
  // 24.12. (Ausbau mt): Event-Ablauf (Checkliste, Zielpersonen, Nachfassen, Budget), Prüfliste der Entflechtung (Privat), Personenteil des Dossiers.
  '/api/crm/events': () => import('@/app/api/crm/events/route'),
  '/api/haushalt/pruefliste': () => import('@/app/api/haushalt/pruefliste/route'),
  '/api/fulfillment/personen': () => import('@/app/api/fulfillment/personen/route'),
  // 19.12. (Abdeckung P3 Finanzen, lib/manni/aktionen/finanzen.ts): Buchung zuordnen, Buchungs-Regel lernen, Konten und Kontostände,
  // Finanzplanung Business, Steuer-Fristen, Beleg übernehmen — alle nur per Sitzung (keine Zeile in lib/manni/innen.ts).
  '/api/state/buchungen': () => import('@/app/api/state/buchungen/route'),
  '/api/finanzen/buchhaltung': () => import('@/app/api/finanzen/buchhaltung/route'),
  '/api/finanzen/konten': () => import('@/app/api/finanzen/konten/route'),
  '/api/finanzplan': () => import('@/app/api/finanzplan/route'),
  '/api/steuern': () => import('@/app/api/steuern/route'),
  '/api/beleg/uebernehmen': () => import('@/app/api/beleg/uebernehmen/route'),
  // 19.12. (Abdeckung P4 Kalender/Aufgaben/Planung, lib/manni/aktionen/planung.ts): Ziel ändern/abschließen/archivieren (Route steht oben),
  // Routine anlegen/ändern, Kapazität, Fokus-Soll, Zeit umbuchen/zuordnen — alle intern, im Bereich des Modus.
  '/api/state/routinen': () => import('@/app/api/state/routinen/route'),
  // 24.12. (Ausbau Kalender & Planung, lib/manni/aktionen/planung.ts): Kalender zuordnen, Wochenvorschlag planen/übernehmen, eigene Bezeichnungen,
  // Rituale (nur Privat) — alle nur per Sitzung (keine Zeile in lib/manni/innen.ts).
  '/api/state/kalender-einstellungen': () => import('@/app/api/state/kalender-einstellungen/route'),
  '/api/planung/wochenvorschlag': () => import('@/app/api/planung/wochenvorschlag/route'),
  '/api/state/labels': () => import('@/app/api/state/labels/route'),
  '/api/state/rituale': () => import('@/app/api/state/rituale/route'),
  '/api/kapazitaet': () => import('@/app/api/kapazitaet/route'),
  '/api/fokus/steuerung': () => import('@/app/api/fokus/steuerung/route'),
  '/api/state/zeit': () => import('@/app/api/state/zeit/route'),
  // 19.12. (Abdeckung P2 Marketing/Events/Übergabe, lib/manni/aktionen/marketing.ts): Kampagne planen + Schritte als Aufgaben, Vertriebsplanung
  // (Umsatzziele, Leadkanäle), Übergabe im Team, Kunden-Link, Verträge, Newsletter über Brevo, Reel-Werkstatt, Community. Events und Gäste laufen
  // über '/api/crm/bestand' (oben). Planung, Kunden-Link, Verträge, Newsletter und Social nehmen nur eine Sitzung — keine Zeile in lib/manni/innen.ts.
  '/api/crm/kampagnen': () => import('@/app/api/crm/kampagnen/route'),
  // 23.12. (Lücken 2 + 9): Kampagnen-Motor (Reihe setzen, Ziel stoppen, Vorab-Freigabe zurück) und Zielliste des Prospectings — nur per Sitzung.
  '/api/crm/kampagnen/motor': () => import('@/app/api/crm/kampagnen/motor/route'),
  '/api/state/prospects': () => import('@/app/api/state/prospects/route'),
  '/api/crm/planung': () => import('@/app/api/crm/planung/route'),
  '/api/crm/uebergabe': () => import('@/app/api/crm/uebergabe/route'),
  '/api/fulfillment/kunde': () => import('@/app/api/fulfillment/kunde/route'),
  '/api/vertraege': () => import('@/app/api/vertraege/route'),
  '/api/brevo/newsletter': () => import('@/app/api/brevo/newsletter/route'),
  '/api/social/werkstatt': () => import('@/app/api/social/werkstatt/route'),
  '/api/social/community': () => import('@/app/api/social/community/route'),
  // 19.12. (Abdeckung P6 Privat, lib/manni/aktionen/privat.ts): Erholung, Körper-Profil, Alltag (nur die Person selbst — Dienstweg 403), Rezept und
  // Einkauf, Familie (Dates, Themen, Wünsche, Wertschätzung, Menschen), Zielkarten, Familienrunde, Haushalt (Budget, Sparziele, Fixkosten).
  // Nur im Modus Privat; ausgeführt nur per Sitzung (keine neue Zeile in lib/manni/innen.ts). Routinen: '/api/state/routinen' steht oben.
  '/api/gesundheit/erholung': () => import('@/app/api/gesundheit/erholung/route'),
  // 24.12.: Reha — private Aufgabe „neues Rezept/Verordnung“ (Karte reha_rezept_aufgabe, wie ein Klick der Person).
  '/api/tasks/create': () => import('@/app/api/tasks/create/route'),
  '/api/gesundheit/koerper': () => import('@/app/api/gesundheit/koerper/route'),
  '/api/gesundheit/alltag': () => import('@/app/api/gesundheit/alltag/route'),
  '/api/state/ernaehrung': () => import('@/app/api/state/ernaehrung/route'),
  '/api/familie': () => import('@/app/api/familie/route'),
  '/api/familie/zukunft': () => import('@/app/api/familie/zukunft/route'),
  '/api/familie/runde': () => import('@/app/api/familie/runde/route'),
  // 23.12.: Wochen-Check und Monats-Check-up zu zweit — nur die eigenen Antworten (die Routen kennen kein „für“).
  '/api/familie/wochen-check': () => import('@/app/api/familie/wochen-check/route'),
  '/api/familie/monats-check': () => import('@/app/api/familie/monats-check/route'),
  '/api/haushalt': () => import('@/app/api/haushalt/route'),
  '/api/haushalt/sparziele': () => import('@/app/api/haushalt/sparziele/route'),
  '/api/haushalt/aktion': () => import('@/app/api/haushalt/aktion/route'),
  // 19.12. (Abdeckung Runde 2 · D, lib/manni/aktionen/dateien.ts): Nordstern, Business-Einheit, Routinen-Erinnerung/-Blöcke, eigene Meilensteine,
  // eigene Business-freie Zeiten, Trainings-Block, Rücklage/Schwellen des Privat-Index — alle nur per Sitzung (keine Zeile in lib/manni/innen.ts).
  '/api/planung/nordstern': () => import('@/app/api/planung/nordstern/route'),
  '/api/planung/einheiten': () => import('@/app/api/planung/einheiten/route'),
  '/api/planung/routinen-person': () => import('@/app/api/planung/routinen-person/route'),
  '/api/state/meilensteine-eigen': () => import('@/app/api/state/meilensteine-eigen/route'),
  '/api/arbeitsrahmen': () => import('@/app/api/arbeitsrahmen/route'),
  '/api/sport': () => import('@/app/api/sport/route'),
  '/api/sport/kalender': () => import('@/app/api/sport/kalender/route'),
  '/api/privat': () => import('@/app/api/privat/route'),
  // 19.12. (Runde 2, Paket L Lieferung, lib/manni/aktionen/lieferung.ts): Leistungstreppe/Fortschritt je Mandat und Fortschritts-Report, Dossier,
  // Analyse-Läufe (Kosten = Geld, bestätigter Betrag an der Karte), Wirkungsbericht, Bibliothek/Rituale/Zuordnung des Fulfillments, „Neuer Kunde:
  // Projekt starten“ aus Brevo. Alle diese Routen schreiben nur per Sitzung (Dienstweg 403) — keine Zeile in lib/manni/innen.ts.
  '/api/crm/treppe': () => import('@/app/api/crm/treppe/route'),
  '/api/crm/treppe/report': () => import('@/app/api/crm/treppe/report/route'),
  '/api/fulfillment': () => import('@/app/api/fulfillment/route'),
  '/api/fulfillment/dossier': () => import('@/app/api/fulfillment/dossier/route'),
  '/api/fulfillment/analyse': () => import('@/app/api/fulfillment/analyse/route'),
  '/api/fulfillment/wirkung': () => import('@/app/api/fulfillment/wirkung/route'),
  '/api/brevo/gewonnen': () => import('@/app/api/brevo/gewonnen/route'),
  // 19.12. (Runde 2, Paket K Kanäle, lib/manni/aktionen/kanaele.ts): Website-Inhalte und -Eingänge, Social (Kanäle, Formate, Folgen), Rückmeldungen
  // aus Brevo ohne Kontakt, Anwalts-Mappe. Alle diese Routen schreiben nur per Sitzung (Dienstweg 403) — keine Zeile in lib/manni/innen.ts.
  '/api/website/intern': () => import('@/app/api/website/intern/route'),
  '/api/website/eingang': () => import('@/app/api/website/eingang/route'),
  '/api/social': () => import('@/app/api/social/route'),
  '/api/brevo/unzugeordnet': () => import('@/app/api/brevo/unzugeordnet/route'),
  '/api/gesellschaften/recht': () => import('@/app/api/gesellschaften/recht/route'),
  // 19.12. (Runde 2, Paket PR Prozesse, lib/manni/aktionen/prozesse.ts): Werkstatt (veröffentlichen, Pause/Probelauf), Stellschrauben der festen
  // Prozesse, Scoring (eine Schwelle über die Weiterleitung, Fassung), Wertelisten/Stammdaten, Einwand-Antworten, Playbooks und Event-Vorlagen,
  // Vertragsvorlagen. Keine Zeile in lib/manni/innen.ts — ausgeführt wird nur auf ein Ja aus der eigenen Sitzung.
  '/api/prozesse/werkstatt': () => import('@/app/api/prozesse/werkstatt/route'),
  '/api/prozesse/stellschrauben': () => import('@/app/api/prozesse/stellschrauben/route'),
  '/api/prozesse/stellschrauben/weiter': () => import('@/app/api/prozesse/stellschrauben/weiter/route'),
  '/api/crm/scoring': () => import('@/app/api/crm/scoring/route'),
  '/api/crm/stammdaten': () => import('@/app/api/crm/stammdaten/route'),
  '/api/crm/einwaende': () => import('@/app/api/crm/einwaende/route'),
  '/api/crm/vorlagen': () => import('@/app/api/crm/vorlagen/route'),
  '/api/vertraege/vorlagen': () => import('@/app/api/vertraege/vorlagen/route'),
};

/**
 * 19.12. (Abdeckung P4): der Aufruf im Prozess kommt immer aus DIESEM Bau — er trägt dessen Kennung wie ein Klick aus einem frischen Tab. Ohne sie
 * lehnten Routen mit `bauPruefen` (Aufgaben, CRM-Bestand, Fokus-Steuerung, Gesellschaften) das Ja aus der Sitzung im gebauten Stand mit 409
 * „bitte neu laden“ ab (in Tests gibt es keine Kennung — dort fiel es nicht auf).
 */
const bauKopf = (): Record<string, string> => { const b = bauKennung(); return b ? { [BAU_KOPF]: b } : {}; };

/** `{feld}` in Liste bzw. Abfrage des Stands durch den Wert des Felds ersetzen (19.12., P4: Ziele je Horizont, `space={space}` = nur die Sicht). */
const ausFeldern = (s: string | undefined, felder: Record<string, unknown>): string | undefined =>
  s?.replace(/\{(\w+)\}/g, (_, n: string) => encodeURIComponent(String(felder[n] ?? '')));

/** Eine Route im Prozess aufrufen — wie ein Klick der Person (Kopf `x-make-user`, kein Dienstschlüssel). */
async function wieKlick(route: string, methode: 'GET' | 'POST' | 'PATCH' | 'PUT', person: string, body?: unknown, abfrage?: string): Promise<AktionAntwort> {
  const laden = AKTION_ROUTEN[route];
  if (!laden) return { status: 404, json: { ok: false, fehler: 'Für diese Aktion ist keine Route freigeschaltet.' } };
  const handler = (await laden())[methode] as Handler | undefined;
  if (typeof handler !== 'function') return { status: 405, json: { ok: false, fehler: 'Methode nicht vorhanden.' } };
  const req = new Request(`http://intern${route}${abfrage ? `?${abfrage}` : ''}`, { method: methode, headers: { 'content-type': 'application/json', 'x-make-user': person, ...bauKopf() }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  const res = await handler(req, { params: Promise.resolve({}) });
  let json: Record<string, unknown> = {};
  try { json = await res.json() as Record<string, unknown>; } catch { /* leer */ }
  return { status: res.status, json };
}

/** Den Eintrag aus der Liste der Route lesen, wie ihn die Oberfläche sieht — oder einen Fehlersatz. */
async function eintragLesen(route: string, liste: string, id: unknown, person: string, abfrage?: string): Promise<{ ok: true; e: Record<string, unknown> } | { ok: false; fehler: string }> {
  const r = await wieKlick(route, 'GET', person, undefined, abfrage);
  if (r.status >= 400) return { ok: false, fehler: String(r.json.fehler ?? r.json.error ?? `Nicht lesbar (${r.status}).`) };
  // Pfad mit Punkt (`state.tasks`) — die Liste, wie die Oberfläche sie bekommt.
  let knoten: unknown = r.json;
  for (const teil of liste.split('.')) knoten = knoten && typeof knoten === 'object' ? (knoten as Record<string, unknown>)[teil] : undefined;
  const l = Array.isArray(knoten) ? knoten as Record<string, unknown>[] : [];
  const e = l.find(x => x.id === id);
  return e ? { ok: true, e } : { ok: false, fehler: `Nicht gefunden: ${String(id)} — prüf die Kennung (Lese-Werkzeug des Bereichs).` };
}

/** Den Stand des Eintrags lesen, wie ihn die Oberfläche sieht — oder einen Fehlersatz. 18.12.: dazu der Eintrag selbst (Geld-Zeile der Karte). */
async function standLesen(def: AktionDef, felder: Record<string, unknown>, person: string): Promise<{ ok: true; stand: string; titel?: string; eintrag: Record<string, unknown> } | { ok: false; fehler: string }> {
  if (!def.stand) return { ok: false, fehler: 'Kein Stand nötig.' };
  const g = await eintragLesen(def.route, ausFeldern(def.stand.liste, felder)!, felder[def.stand.idFeld], person, ausFeldern(def.stand.abfrage, felder) ?? def.abfrage);
  if (!g.ok) return g;
  const e = g.e;
  const s = e[def.stand.feld];
  // Der Name des Eintrags für die Karte (nur Anzeige): so steht dort „Angebot X“ statt einer Kennung.
  const roh = e.titel ?? e.title ?? e.nummer ?? e.name;
  const titel = typeof roh === 'string' && roh.trim() ? roh.trim().slice(0, 120) : undefined;
  return typeof s === 'string' && s ? { ok: true, stand: s, ...(titel ? { titel } : {}), eintrag: e } : { ok: false, fehler: 'Eintrag ohne Stand.' };
}

/**
 * 23.12. (Sicherheitsprüfung Manni-Karten): `prospect_uebernehmen` — den Eintrag der Zielliste über seine Kennung p-… lesen, wie ein Klick der Person
 * (GET /api/state/prospects, Kartei-Tor), mit seinem Stand. Beim Vorbereiten kommen die Firmendaten daraus, beim Ja wird der Stand verglichen.
 */
async function prospectLesen(person: string, id: unknown): Promise<{ ok: true; e: Record<string, unknown>; stand: string } | { ok: false; fehler: string }> {
  const g = await eintragLesen('/api/state/prospects', 'state.prospects', id, person);
  if (!g.ok) return g;
  return typeof g.e.stand === 'string' && g.e.stand ? { ok: true, e: g.e, stand: g.e.stand } : { ok: false, fehler: 'Eintrag ohne Stand.' };
}

/** 19.12. (Abdeckung Finanzen): der Stand des GANZEN Bestands (`standDokument`), wie ihn die Oberfläche bekommt — oder ein Fehlersatz. */
async function dokumentStandLesen(def: AktionDef, person: string, felder: Record<string, unknown> = {}): Promise<{ ok: true; stand: string; wert?: unknown } | { ok: false; fehler: string }> {
  if (!def.standDokument) return { ok: false, fehler: 'Kein Stand nötig.' };
  const r = await wieKlick(def.route, 'GET', person, undefined, ausFeldern(def.abfrage, felder));
  if (r.status >= 400) return { ok: false, fehler: String(r.json.fehler ?? r.json.error ?? `Nicht lesbar (${r.status}).`) };
  // Runde 2 (Paket L Lieferung): `{feld}` in Pfad und Abfrage = Wert des Felds (Stand je Mandat: Dossier `?m={mandat}`, Fortschritt
  // `datei.kunden.{mandat}.stand`); mehrere Pfade mit `|` — der erste, der einen Text trägt, gilt.
  for (const pfad of (ausFeldern(def.standDokument.pfad, felder) ?? '').split('|')) {
    let knoten: unknown = r.json;
    for (const teil of pfad.split('.')) knoten = knoten && typeof knoten === 'object' ? (knoten as Record<string, unknown>)[teil] : undefined;
    if (typeof knoten === 'string' && knoten) return { ok: true, stand: knoten };
    // 24.12.: ohne Stand der Route ein Fingerabdruck des Werts (der Katalog vergleicht ihn beim Ja selbst).
    if (def.standDokument.fingerabdruck && knoten !== undefined) {
      const { createHash } = await import('node:crypto');
      return { ok: true, stand: `fp:${createHash('sha256').update(JSON.stringify(knoten)).digest('hex').slice(0, 32)}`, wert: knoten };
    }
  }
  return { ok: false, fehler: 'Dafür gibt es noch keinen Bestand (kein Stand lesbar) — erst in der Oberfläche anlegen.' };
}

/**
 * 18.12. („per Satz“, lib/manni/geld-satz.ts): die Listen zum Nachschlagen von Mandat, Angebot und Rechnung — gelesen wie ein Klick der Person über
 * die Route (ihre Rechte, ihre Sicht: ein Konto „nur Business“ sieht keine Privat-Einheit, ein fremder Haushalt nichts).
 */
function geldLesen(person: string): GeldLesen {
  const liste = async <T>(route: string, pfad: string, abfrage?: string): Promise<{ ok: true; liste: T[] } | { ok: false; fehler: string }> => {
    const r = await wieKlick(route, 'GET', person, undefined, abfrage);
    if (r.status >= 400) return { ok: false, fehler: `Nicht lesbar (${r.status}): ${String(r.json.fehler ?? r.json.error ?? 'für dieses Konto nicht freigegeben')}`.slice(0, 300) };
    let knoten: unknown = r.json;
    for (const teil of pfad.split('.')) knoten = knoten && typeof knoten === 'object' ? (knoten as Record<string, unknown>)[teil] : undefined;
    return { ok: true, liste: (Array.isArray(knoten) ? knoten : []).filter((x): x is T => !!x && typeof (x as { id?: unknown }).id === 'string') };
  };
  return {
    rechnungen: () => liste('/api/rechnung', 'rechnungen', 'bereich=business'),
    mandate: () => liste('/api/crm/bestand', 'stand.mandate', 'space=business'),
    angebote: () => liste('/api/crm/angebot', 'angebote'),
  };
}

/** Antwort, wenn außerhalb des Modus Privat eine Privat-Aktion vorbereitet werden soll (P6, 19.12.). */
export const AKTION_NUR_PRIVAT = 'Das gehört zum Privat-Bereich — im Modus Business bereite ich es nicht vor. Wechsle oben auf Privat, dann geht es.';
/** Antwort, wenn im Modus Privat eine Business-Aktion vorbereitet werden soll. */
export const AKTION_NUR_BUSINESS = 'Das gehört zum Business — im Modus Privat bereite ich es nicht vor. Wechsle oben auf Business, dann geht es.';

/** Antwort, wenn ein Konto ohne Zugang zur Firmen-Akte eine Aktion des Bereichs Unternehmen vorbereiten will (19.12., P5). */
export const AKTION_NUR_VOLLE_MITGLIEDER = 'Nicht vorbereitet: Die Firmen-Akte (Schild, Register, Beschluss-Buch) bedienen nur volle Mitglieder im Haushalt des Inhabers.';

const praefix = (id: string) => (id === 'ziel_anlegen' ? 'z' : id === 'meilenstein_anlegen' ? 'ms' : id === 'routine_anlegen' ? 'r' : id === 'kapazitaet_ausnahme' ? 'ka' : 'mk');

async function vorbereiten(input: Record<string, unknown>, _origin: string, person?: string, kontext?: { zoe?: { fremdGelesen?: boolean; adressen?: readonly string[] }; sicht?: 'privat' | 'business' }): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Nur im Haushalt des Inhabers.');
  // 19.12. (Runde 2 „Schärfen“): der Katalog nennt je Zug nur die Aktionen des getroffenen Bereichs mit Feldern — für jede andere fragt Manni die
  // Felder hier ab. Es entsteht KEINE Karte; die Trennung der Modi gilt auch für die Auskunft (kein Feld einer Privat-Aktion im Business und umgekehrt).
  if (input.nur_felder === true) {
    const def = typeof input.aktion === 'string' ? AKTION.get(input.aktion) : undefined;
    if (!def) return fehlschlag('eingabe', 'Unbekannte Aktion — nimm eine Kennung aus dem Katalog in der Beschreibung dieses Werkzeugs.');
    if (kontext?.sicht === 'privat' && def.bereich !== 'planung' && def.bereich !== 'privat') return fehlschlag('rechte', AKTION_NUR_BUSINESS);
    if (def.bereich === 'privat' && kontext?.sicht !== 'privat') return fehlschlag('rechte', AKTION_NUR_PRIVAT);
    return `NICHTS VORBEREITET — nur die Felder (mit * = Pflicht):\n${katalogZeile(def)}\nRuf das Werkzeug jetzt mit diesen Feldern auf.`;
  }
  // 18.12. („per Satz“): Angebot/Rechnung/Mahnung — Name bzw. Nummer → Kennung, nächste Mahnstufe, „Wofür · Betrag aus dem Bestand“ für die Karte.
  // In Sicht Privat gar nicht (kein Name, keine Nummer, kein Betrag aus dem Business in einem Privat-Gespräch).
  let aktionEin: unknown = input.aktion;
  let felderEin: unknown = input.felder;
  let wofuer = '';
  let wechsel = '';
  if (typeof input.aktion === 'string' && GELD_SATZ_AKTIONEN.has(input.aktion)) {
    if (kontext?.sicht === 'privat') return fehlschlag('rechte', GELD_NUR_BUSINESS);
    let a: Awaited<ReturnType<typeof geldAufloesen>>;
    try { a = await geldAufloesen(input.aktion, input.felder, geldLesen(person), localDay()); }
    catch { return fehlschlag('voruebergehend', 'Fehlgeschlagen: Die Aktion konnte gerade nicht vorbereitet werden.'); }
    if (!a.ok) return fehlschlag(a.klasse, a.fehler);
    aktionEin = a.aktion; felderEin = a.felder; wofuer = a.zusatz ?? ''; wechsel = a.hinweis ?? '';
  }
  const p = aktionPruefen(aktionEin, felderEin);
  if (!p.ok) {
    // Feld-Fehler mit der vollen Zeile der Aktion — aber nur, wenn es die Aktion in dieser Sicht überhaupt gibt (sonst lehnt unten die Modus-Regel ab).
    const def = typeof aktionEin === 'string' ? AKTION.get(aktionEin) : undefined;
    const hier = def && (kontext?.sicht === 'privat' ? def.bereich === 'planung' || def.bereich === 'privat' : def.bereich !== 'privat');
    if (def && !hier) return fehlschlag('rechte', def.bereich === 'privat' ? AKTION_NUR_PRIVAT : AKTION_NUR_BUSINESS);
    return fehlschlag('eingabe', def ? `${p.fehler} So ist die Aktion gemeint:\n${katalogZeile(def)}` : 'Unbekannte Aktion — nimm eine Kennung aus dem Katalog in der Beschreibung dieses Werkzeugs.');
  }
  // 19.12. (Prüfung „Was kann Manni“): im Modus Privat nur Aktionen der Planung — Vertrieb, Finanzen, Prozesse gehören zum Business (Trennung auf dem Server).
  // 19.12. (P6 Privat): dazu die Privat-Aktionen (Gesundheit, Familie, Haushalt) — sie gibt es NUR im Modus Privat (jede andere Sicht, auch keine, lehnt ab).
  if (kontext?.sicht === 'privat' && p.def.bereich !== 'planung' && p.def.bereich !== 'privat') return fehlschlag('rechte', AKTION_NUR_BUSINESS);
  if (p.def.bereich === 'privat' && kontext?.sicht !== 'privat') return fehlschlag('rechte', AKTION_NUR_PRIVAT);
  // 19.12. (P6 Privat): was nur der Server weiß — Art. 9 (eigene Einwilligung „An die KI geben“), kein Konto „nur Business“, Person der Sitzung,
  // Kennung/Stand des Eintrags aus dem Bestand (lib/manni/privat-aufloesen.ts). Was das Modell in diese Felder schrieb, fällt weg.
  if (p.def.bereich === 'privat') {
    let a: Awaited<ReturnType<typeof import('./privat-aufloesen').privatAufloesen>>;
    try { a = await (await import('./privat-aufloesen')).privatAufloesen(p.def, p.felder, person); }
    catch { return fehlschlag('voruebergehend', 'Fehlgeschlagen: Die Aktion konnte gerade nicht vorbereitet werden.'); }
    if (!a.ok) return fehlschlag(a.klasse, a.fehler);
    for (const k of Object.keys(p.felder)) delete p.felder[k];
    Object.assign(p.felder, a.felder);
  }
  // 19.12. (Funktions-Check): der Bereich eines Ziels/Meilensteins kommt NUR aus dem Modus des Gesprächs, nie vom Modell — ein Ziel aus dem
  // Privat-Modus landet nie im Business (und umgekehrt).
  if ('space' in p.def.felder) p.felder.space = kontext?.sicht === 'privat' ? 'privat' : 'business';
  // 19.12. (P1 Vertrieb): wer erfasst, ist die Person des Gesprächs — nie eine Angabe des Modells (Netzwerken: die Route lehnt eine fremde Sitzung ab).
  if ('erfasstVon' in p.def.felder) p.felder.erfasstVon = person;
  // 19.12. (P4): die fachliche Prüfung noch einmal MIT dem Bereich des Modus (z. B. keine Gesundheits-Routine im Business) — beim Ja läuft sie ohnehin erneut.
  { const mitBereich = 'space' in p.def.felder ? p.def.pruefen?.(p.felder) : null; if (mitBereich) return fehlschlag('eingabe', mitBereich); }
  // 19.12. (P5 Unternehmen): die Firmen-Akte (Schild, Register, Beschluss-Buch) bedienen nur volle Mitglieder im Haushalt der Inhaber — dieselbe Regel
  // wie Schild und Head of Recht (`rechtZugangFuer`: nie ein Konto „nur Business“, nie ein Team-Konto). Die Routen lehnen ohnehin ab; so entsteht gar keine Karte.
  if (p.def.bereich === 'unternehmen' && !(await (await import('@/lib/recht/server')).rechtZugangFuer(person).catch(() => null))) return fehlschlag('rechte', AKTION_NUR_VOLLE_MITGLIEDER);
  // 23.12. (Sicherheitsprüfung): Zielliste → Kartei — Firmendaten NUR aus dem Bestand (Kennung p-…), E-Mail nur wörtlich aus der Nachricht der Person;
  // der Stand des Eintrags kommt an die Karte und wird beim Ja verglichen (unten in `freigeben`).
  let prospectStand: string | undefined;
  if (p.def.id === 'prospect_uebernehmen') {
    const g = await prospectLesen(person, p.felder.prospect);
    if (!g.ok) return fehlschlag('nicht_gefunden', g.fehler);
    const { prospectFelder, PROSPECT_EMAIL_WEG } = await import('./aktionen/vertrieb');
    const f = prospectFelder(p.felder, g.e, kontext?.zoe?.adressen);
    if (!f) return fehlschlag('eingabe', 'Der Eintrag der Zielliste hat keinen Firmennamen bzw. zu lange Angaben — erst in der Oberfläche prüfen.');
    for (const k of Object.keys(p.felder)) delete p.felder[k];
    Object.assign(p.felder, f.felder);
    const nochmal = p.def.pruefen?.(p.felder);
    if (nochmal) return fehlschlag('eingabe', nochmal);
    prospectStand = g.stand;
    if (f.emailWeg) wechsel = `${wechsel ? `${wechsel} ` : ''}${PROSPECT_EMAIL_WEG}`;
  }
  const kennung = neueKennung(praefix(p.def.id));
  // Stand JETZT festhalten: geändert bis zum Ja → die Route antwortet 409, nie wird ein anderer Stand freigegeben.
  let stand: string | undefined = prospectStand;
  let eintragTitel: string | undefined;
  let eintrag: Record<string, unknown> | undefined;
  let vorherText: string | undefined;
  if (p.def.stand) {
    const s = await standLesen(p.def, p.felder, person);
    if (!s.ok) return fehlschlag('eingabe', s.fehler);
    stand = s.stand;
    eintragTitel = s.titel;
    eintrag = s.eintrag;
  } else if (p.def.standDokument) {
    const s = await dokumentStandLesen(p.def, person, p.felder);
    if (!s.ok) return fehlschlag('eingabe', s.fehler);
    stand = s.stand;
    if (p.def.standDokument.vorher && s.wert !== undefined) vorherText = p.def.standDokument.vorher(s.wert, p.felder).slice(0, 1200);
  }
  // 23.12. (Härtung 3): Buchungsanfrage — JETZT lesen (nur Business-Seiten, offen bzw. verfallen), Zeit/Seite/Status an die Karte, Status als Stand
  // (beim Klick erneut geprüft); beim Annehmen mit Einladung an eine nicht bestätigte Adresse sagt die Karte es ausdrücklich.
  let buchungZeile = '';
  if (BUCHUNG_KARTEN.has(p.def.id)) {
    const b = await (await import('./buchungsanfragen')).buchungFuerKarte(person, p.def.id, p.felder);
    if (!b.ok) return fehlschlag(b.klasse, b.fehler);
    stand = b.stand;
    buchungZeile = ` — ${b.zeile}`;
  }
  // 18.12. (Bank-Härtung): Geld/Außenwirkung auf Rechnung oder Angebot → Betrag, Empfänger, Nummer, Fälligkeit an die Karte — aus demselben
  // Datensatz (mit Stand: dessen Stand gilt beim Ja). Nicht lesbar → keine Karte.
  let geld = '';
  if (brauchtGeldZeile(p.def)) {
    if (!eintrag) {
      const g = await eintragLesen(p.def.route, GELD_ROUTEN[p.def.route].liste, p.felder.id, person);
      if (!g.ok) return fehlschlag('nicht_gefunden', g.fehler);
      eintrag = g.e;
    }
    // 19.12. (Paket „Kette“): ein ENTWURF trägt noch keinen Empfänger (den schreibt erst das Stellen) — für die Karte derselbe Empfänger, den die
    // Route nimmt (Kontakt + Firma des Entwurfs, über die Sicht der Person). Nur Anzeige; der Stand bleibt der des Datensatzes.
    if (p.def.id === 'angebot_stellen') eintrag = await (await import('./angebot-kette')).mitEntwurfsEmpfaenger(eintrag, person);
    const z = geldZeile(p.def, eintrag);
    if (!z.ok) return fehlschlag('nicht_gefunden', z.fehler);
    geld = ` — ${z.zeile}`;
  }
  const { lege } = await import('@/lib/manni/stapel');
  // Karte: Was (Titel) · Wofür · Betrag aus dem Bestand · Link (nur über WEG).
  const ziel = p.def.zeigen?.(p.felder, kennung);
  const nachher = `${eintragTitel ? `„${eintragTitel}“: ` : ''}${p.def.vorschau(p.felder)}${geld}${buchungZeile}${wofuer ? ` — ${wofuer}` : ''}${ziel && GELD_SATZ_AKTIONEN.has(p.def.id) ? ` · ${ziel}` : ''}`;
  const anlass = typeof input.begruendung === 'string' && input.begruendung.trim() ? input.begruendung.trim().slice(0, 400) : undefined;
  // Rechte-Prüfung 13.12.: im Gespräch stand schon Text Dritter (Mail, Web, Notiz …) — die Karte sagt es sichtbar, und eine Aktion nach außen
  // bzw. mit Geld nimmt dann kein Ja per Wort an (`jaPerWort`), nur den Klick auf genau diese Karte.
  const fremd = kontext?.zoe?.fremdGelesen === true;
  const v = await lege({
    werkzeug: AKTION_WERKZEUG, gruppe: 'manni', titel: fremd ? `Prüfen · ${p.def.titel}` : p.def.titel, nachher, ...(vorherText ? { vorher: vorherText } : {}),
    eingabe: { aktion: p.def.id, felder: p.felder, kennung, ...(stand ? { stand } : {}), ...(fremd ? { fremd: true, wirkung: p.def.wirkung } : {}) },
    person, quelle: 'gespraech', bezug: { art: 'manni', id: kennung },
    // 19.12. (Runde 2): die Rechteklasse der Wirkung steht an der Karte — die Oberfläche zeigt den Chip („geht nach außen“, „Geld“, „Löschen“) und
    // bietet dort kein Ja per Taste an; der Server prüft ohnehin selbst (`rechteVon` nimmt die strengste Quelle, der Katalog bleibt maßgeblich).
    ...(p.def.wirkung !== 'intern' ? { rechte: p.def.wirkung } : {}),
    ...(anlass ? { anlass } : {}),
  });
  const wie = p.def.wirkung === 'loeschen' ? 'Das löscht bzw. entzieht etwas: ausgeführt wird nur auf das Ja der Person in ihrer eigenen Sitzung — per Klick auf die Karte (Vision Control oder Stapel).'
    : p.def.wirkung !== 'intern' ? 'Das geht nach außen bzw. betrifft Geld: ausgeführt wird nur auf das Ja der Person in ihrer eigenen Sitzung (Vision Control oder Stapel).'
    : nurPerKlick(p.def) ? 'Das hat Gewicht: ausgeführt wird nur auf den Klick der Person in ihrer eigenen Sitzung (Vision Control oder Stapel) — nicht per Wort, nicht über Telegram oder WhatsApp.'
    : nurMitSitzung(p.def) ? 'Ausgeführt wird auf das Ja der Person in ihrer eigenen Sitzung — nicht über Telegram oder WhatsApp.'
    : 'Ausgeführt wird auf das Ja der Person.';
  return brauchtFreigabe(`VORBEREITET, NICHT AUSGEFÜHRT — ${p.def.titel}: ${nachher}. Karte ${v.id} wartet im Freigabe-Stapel. ${wechsel ? `${wechsel} ` : ''}${wie} Sag knapp, was du vorbereitet hast, und frag nach dem Ja — behaupte NICHT, es sei erledigt oder versendet.`, v.id);
}

export type AktionAntwort = { status: number; json: Record<string, unknown> };

/** Eine geprüfte Aktion ausführen — Sitzung: Route mit der Person wie ein Klick; sonst nur `intern` über den internen Hop. */
export async function aktionAusfuehren(def: AktionDef, felder: Record<string, unknown>, kennung: string, person: string, sitzung: boolean, stand?: string): Promise<AktionAntwort> {
  if (!sitzung && nurMitSitzung(def)) return { status: 403, json: { ok: false, fehler: def.wirkung === 'intern' ? 'Diese Aktion geht nur auf ein Ja aus der eigenen Sitzung — über den Dienstweg oder einen Kanal wird nichts ausgeführt.' : 'Nach außen, bei Geld und beim Löschen nur auf ein Ja aus der eigenen Sitzung — über den Dienstweg wird nichts ausgeführt.' } };
  if ((def.stand || def.standDokument) && !stand) return { status: 409, json: { ok: false, fehler: 'Ohne festgehaltenen Stand wird nichts ausgeführt — bitte neu vorbereiten.' } };
  const body = def.anfrage(felder, kennung, stand);
  if (!sitzung) {
    // 19.12.: der interne Hop trägt keine Abfrage — eine Aktion, deren Sicht an der Adresse hängt (`abfrage`), läuft deshalb nie über den Dienstweg.
    if (def.abfrage) return { status: 403, json: { ok: false, fehler: 'Diese Aktion geht nur auf ein Ja aus der eigenen Sitzung.' } };
    const { innen } = await import('@/lib/manni/innen');
    type Pfad = Parameters<typeof innen>[0];
    try { return await innen(def.route as Pfad, def.methode, body, person); }
    catch { return { status: 403, json: { ok: false, fehler: 'Diese Aktion geht nur auf ein Ja aus der eigenen Sitzung.' } }; }
  }
  // Wie ein Klick: die Person der Sitzung im Kopf (die Middleware hat sie für DIESE Freigabe-Anfrage geprüft), kein Dienstschlüssel.
  return wieKlick(def.route, def.methode, person, body, ausFeldern(def.abfrage, felder));
}

/** Abgelehnt? Auch wenn die Route „ok“ antwortet, aber einzelne Änderungen mit Grund zurückweist (CRM: `fehler[]` bei Stufenregeln). */
const abgelehnt = (a: AktionAntwort) => a.status >= 400 || a.json.ok === false || (Array.isArray(a.json.fehler) && a.json.fehler.length > 0);
const fehlerText = (a: AktionAntwort) => {
  const f = a.json.fehler ?? a.json.error;
  return Array.isArray(f) ? f.map(String).join(' · ') : String(f ?? `Abgelehnt (${a.status}).`);
};
const statusAus = (s: number): 400 | 403 | 404 | 409 | 413 => (s === 403 || s === 404 || s === 409 || s === 413 ? s : s === 401 ? 403 : 400);

export const MANNI_STAPEL_ART: StapelArtFreigabe = {
  freigeben: async (vIn, person, opt) => {
    const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
    if (!person || !(await personImHaushaltDesInhabers(person))) return { ok: false, status: 403, fehler: 'Nur im Haushalt des Inhabers.' };
    const { beanspruche, entscheide, loslassen } = await import('@/lib/manni/stapel');
    const a = await beanspruche(vIn.id, person, v => {
      if (v.bezug?.art !== 'manni' || v.werkzeug !== AKTION_WERKZEUG) return { status: 404, fehler: 'Karte nicht gefunden.' };
      if (v.person && v.person !== person) return { status: 403, fehler: 'Nur die Person, für die Manni sie vorbereitet hat, gibt sie frei.' };
      return null;
    });
    if (!a.ok) return { ok: false, status: a.status, fehler: a.fehler };
    const v = a.v;
    // Übernommen wird genau, was vorbereitet wurde — erneut gegen den HEUTIGEN Katalog geprüft.
    const p = aktionPruefen(v.eingabe.aktion, v.eingabe.felder);
    const kennung = typeof v.eingabe.kennung === 'string' ? v.eingabe.kennung : '';
    if (!p.ok || !kennung) { await loslassen(v.id); return { ok: false, status: 400, fehler: p.ok ? 'Kennung fehlt.' : p.fehler }; }
    let r: AktionAntwort;
    const stand = typeof v.eingabe.stand === 'string' ? v.eingabe.stand : undefined;
    // 18.12. (Bank-Härtung): bei Geld/Außenwirkung den Stand des Datensatzes JETZT gegen den der Karte prüfen — auch dort, wo die Route ihn nicht nimmt
    // (Mahnung). Geändert seit dem Vorbereiten → 409, nichts ausgeführt (Betrag/Empfänger an der Karte wären sonst nicht mehr wahr).
    if (stand && p.def.stand && brauchtGeldZeile(p.def)) {
      const jetzt = await standLesen(p.def, p.felder, person).catch(() => null);
      if (!jetzt?.ok || jetzt.stand !== stand) { await loslassen(v.id); return { ok: false, status: 409, fehler: 'Der Datensatz hat sich seit dem Vorbereiten geändert — Betrag oder Empfänger stimmen evtl. nicht mehr. Nichts ausgeführt; bitte neu vorbereiten.' }; }
    }
    // 23.12. (Sicherheitsprüfung): Zielliste → Kartei — den Eintrag JETZT erneut lesen; Stand anders als beim Vorbereiten (oder kein Stand) → 409, nichts
    // geschrieben (die Firmendaten an der Karte wären sonst nicht mehr die der Zielliste). Ohne Sitzung lehnt aktionAusfuehren ohnehin ab (403).
    if (p.def.id === 'prospect_uebernehmen' && opt?.sitzung === true) {
      const jetzt = await prospectLesen(person, p.felder.prospect).catch(() => null);
      if (!stand || !jetzt?.ok || jetzt.stand !== stand) { await loslassen(v.id); return { ok: false, status: 409, fehler: 'Der Eintrag der Zielliste hat sich seit dem Vorbereiten geändert (oder ist weg) — nichts übernommen. Bitte neu vorbereiten.' }; }
    }
    // 23.12. (Härtung 3): Buchungsanfrage beim Klick neu lesen — noch auf einer Business-Seite, Status/Zeit wie beim Vorbereiten (sonst 409/404).
    // Ohne Sitzung lehnt aktionAusfuehren ohnehin ab (403) — dann wird hier nichts gelesen.
    if (BUCHUNG_KARTEN.has(p.def.id) && opt?.sitzung === true) {
      const b = await (await import('./buchungsanfragen')).buchungFuerKarte(person, p.def.id, p.felder, stand ?? '').catch(() => null);
      if (!b || !b.ok) { await loslassen(v.id); return { ok: false, status: b ? (b.status === 503 ? 409 : b.status) : 409, fehler: b ? b.fehler : 'Buchungsanfrage gerade nicht lesbar — nichts ausgeführt.' }; }
    }
    // 24.12.: ein Fingerabdruck statt eines Stands der Route — die Route prüft ihn nicht, also hier: geändert seit dem Vorbereiten → 409.
    if (stand && p.def.standDokument?.fingerabdruck) {
      const jetzt = await dokumentStandLesen(p.def, person, p.felder).catch(() => null);
      if (!jetzt?.ok || jetzt.stand !== stand) { await loslassen(v.id); return { ok: false, status: 409, fehler: 'Das hat sich seit dem Vorbereiten geändert — die Karte zeigt nicht mehr den heutigen Stand. Nichts ausgeführt; bitte neu vorbereiten.' }; }
    }
    try { r = await aktionAusfuehren(p.def, p.felder, kennung, person, opt?.sitzung === true, stand); }
    catch (e) { await loslassen(v.id); throw e; }
    if (abgelehnt(r)) { await loslassen(v.id); return { ok: false, status: statusAus(r.status >= 400 ? r.status : 409), fehler: fehlerText(r) }; }
    const ziel = p.def.zeigen?.(p.felder, kennung);
    // 18.12. („per Satz“): „Stell die Rechnung für Mandat X“ ohne Entwurf — der Entwurf steht jetzt; die Karte „Rechnung stellen“ (Klasse geld, mit
    // Stand, Betrag und Empfänger aus dem Entwurf) kommt dazu. Sie ist ein EIGENES Ja per Klick — hier wird nichts gestellt.
    let folge = '';
    if (p.def.id === 'rechnung_entwurf' && p.felder.stellen === true) {
      const rid = (r.json.rechnung as { id?: unknown } | undefined)?.id;
      try {
        const f = typeof rid === 'string' ? await vorbereiten({ aktion: 'rechnung_stellen', felder: { id: rid }, begruendung: 'Folgt auf den eben angelegten Rechnungsentwurf.' }, '', person, v.eingabe.fremd === true ? { zoe: { fremdGelesen: true } } : undefined) : null;
        folge = f && typeof f !== 'string' && f.art === 'braucht_freigabe' ? ' · Die Karte „Rechnung stellen“ liegt jetzt bereit (eigenes Ja).' : ` · Die Karte zum Stellen konnte nicht vorbereitet werden${f && typeof f !== 'string' ? `: ${f.meldung.slice(0, 200)}` : ''} — bitte den Entwurf prüfen.`;
      } catch { folge = ' · Die Karte zum Stellen konnte nicht vorbereitet werden — bitte den Entwurf prüfen.'; }
    }
    // 19.12. (Paket „Kette“, lib/manni/angebot-kette.ts): das Angebot ist gestellt — war es beim Vorbereiten gewollt (`danach: 'senden'`), kommt die
    // Karte zum Versenden dazu. Sie ist ein EIGENER Klick; hier wird nichts versendet. Ohne Wunsch keine Folgekarte.
    if (p.def.id === 'angebot_stellen' && p.felder.danach === 'senden') {
      try { folge = await (await import('./angebot-kette')).folgeNachStellen({ angebotId: String(p.felder.id), person, fremd: v.eingabe.fremd === true }); }
      catch { folge = ' · Die Karte zum Versenden konnte nicht vorbereitet werden — bitte am Angebot senden.'; }
    }
    // 19.12. (lib/manni/mail-neu.ts): die Mahnstufe ist vermerkt — die Mahn-Mail (Empfänger = Kontakt der Rechnung, Text = der Mahntext dieser
    // Stufe) kommt als ZWEITE Karte dazu. Kein neuer Sendeweg: sie geht erst mit eigenem Klick über die Sende-Stelle der Inbox hinaus. Fehlt
    // Kontakt, Adresse oder Postfach, bleibt es beim Mahntext an der Rechnung — der Grund steht im Ergebnis (ohne Namen).
    // 24.12. (Reha, Block C): nach dem Ja auf den Tagebuch-Eintrag eine Zeile ins eigene Reha-Tagebuch im Privat-Vault (nur Privat-Vault, Einwilligung (a)).
    if (p.def.id === 'reha_tagebuch') folge = await (await import('@/lib/gesundheit/reha-vault')).rehaTagebuchInVault(person, p.felder);
    if (p.def.id === 'rechnung_mahnen') {
      try {
        const m = await (await import('./mail-neu')).mahnMailVorbereiten(person, String(p.felder.id), { fremd: v.eingabe.fremd === true });
        folge = m.ok ? ' · Die Karte „Mahn-Mail senden“ liegt jetzt bereit (eigener Klick).' : ` · Keine Mahn-Mail-Karte: ${m.fehler.slice(0, 220)}`;
      } catch { folge = ' · Die Mahn-Mail-Karte konnte nicht vorbereitet werden — der Mahntext steht an der Rechnung.'; }
    }
    const text = `Erledigt: ${p.def.titel} — ${p.def.vorschau(p.felder)}${ziel ? ` (${ziel})` : ''}${folge}`;
    await entscheide(v.id, 'freigegeben', { ergebnis: text, von: person, ausArbeit: true });
    const { notiere } = await import('@/lib/manni/protokoll');
    await notiere({ werkzeug: AKTION_WERKZEUG, gruppe: 'manni', risiko: 'freigabe', eingabe: { aktion: p.def.id }, ergebnis: text, ok: true, quelle: 'stapel', person, ruecknahme: null });
    return { ok: true, text };
  },
  // 23.12. (Härtung 3): „Mandat beenden“ abgelehnt → eine offene Absicht zu GENAU diesem Mandat, Ende und dieser Person verwerfen (nur solange das
  // Mandat selbst noch nicht geändert ist) — sonst setzte die Wiederaufnahme ein abgelehntes Ende später doch noch durch. Andere Aktionen: nichts.
  nachAblehnen: async (v, person) => {
    if (v.bezug?.art !== 'manni' || v.werkzeug !== AKTION_WERKZEUG || v.eingabe.aktion !== 'mandat_beenden') return;
    if (v.person && v.person !== person) return;
    const f = (v.eingabe.felder ?? {}) as Record<string, unknown>;
    if (typeof f.id !== 'string' || typeof f.ende !== 'string') return;
    await (await import('@/lib/crm/mandat-beenden-server')).mandatBeendenVerwerfen({ mandatId: f.id, ende: f.ende, person });
  },
};

export const AKTION_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof vorbereiten }> = {
  [AKTION_WERKZEUG]: { gruppe: 'manni', lauf: vorbereiten },
};

export const AKTION_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  // Frei, weil es NUR eine Karte in den Stapel legt (wie crm_vorschlag) — ausgeführt wird erst auf das Ja.
  [AKTION_WERKZEUG]: {
    gruppe: 'manni', risiko: 'frei',
    vorschau: async i => {
      const def = typeof i.aktion === 'string' ? AKTION.get(i.aktion) : undefined;
      return { titel: def ? `Vorbereiten: ${def.titel}` : 'Aktion vorbereiten', nachher: def ? def.vorschau((i.felder ?? {}) as Record<string, unknown>) : String(i.aktion ?? '') };
    },
  },
};

/** Wo ein Lese-Werkzeug wohnt: je Bereich der Werkzeug-Wahl seine Werkzeuge (für `katalogFuer`). */
const WERKZEUGE_JE_BEREICH: Readonly<Record<string, readonly string[]>> = Object.fromEntries(MANNI_BEREICHE.map(b => [b.id, b.werkzeuge]));

/**
 * Die Definition von `aktion_vorbereiten` für EINEN Zug (19.12., Runde 2 „Schärfen“): Katalog und `enum` nach der Sicht geschnitten (Privat: nur
 * Planung + Privat · sonst nie Privat), volle Zeilen nur für die getroffenen Bereiche. Ohne Angaben (`sicht: 'alle'`) entsteht die Definition für
 * Register und Vertrag: alle Kennungen im `enum` (die Hülle prüft dagegen, der Modus-Schnitt sitzt in `vorbereiten`), Katalog nur als „Kennung: Titel“.
 */
export function aktionWerkzeugDef(o: { sicht?: KatalogSicht; bereiche?: readonly string[] } = { sicht: 'alle' }) {
  const k = katalogFuer({ sicht: o.sicht, bereiche: o.bereiche, werkzeugeJeBereich: WERKZEUGE_JE_BEREICH });
  const wo = o.sicht === 'privat' ? ' im Privat-Bereich' : o.sicht === 'business' ? ' im Business' : '';
  return {
    name: AKTION_WERKZEUG,
    description: `Bereitet EINE Aktion in MAKE OS${wo} vor und legt sie als Karte zum Ja in den Freigabe-Stapel — es ändert selbst nichts. Nutze das, wenn die Person etwas angelegt, geändert, gestellt, verschickt oder weggenommen haben will, wofür du kein eigenes Werkzeug hast. Nenne danach in einem Satz, was genau passiert (bei „aussen“/„geld“/„loeschen“: Empfänger, Betrag bzw. was wegfällt), und frag nach dem Ja. Vorlage zuerst: fülle die Felder fertig aus (naheliegende Werte aus Gespräch, Datensatz und Vorlagen), statt vorher zu fragen — die Person ändert an der Karte. Kennungen, Empfänger und Beträge nie raten — erst mit dem genannten Lese-Werkzeug nachsehen, sonst fragen. Katalog:\n${k.text}`,
    input_schema: {
      type: 'object',
      properties: {
        aktion: { type: 'string', enum: k.ids, description: 'Kennung aus dem Katalog' },
        felder: { type: 'object', description: 'Die Felder der Aktion laut Katalog', additionalProperties: true },
        begruendung: { type: 'string', maxLength: 400, description: 'Warum — ein Satz, steht an der Karte (optional). Hast du etwas angenommen, steht es hier: „Angenommen: …“' },
        nur_felder: { type: 'boolean', description: 'true = nichts vorbereiten, nur die Felder dieser Aktion nennen (für Aktionen, die im Katalog nur mit Titel stehen)' },
      },
      required: ['aktion', 'felder'],
    },
  };
}

/** Die Definition für Register und Vertrag (alle Kennungen, kurzer Katalog) — je Zug ersetzt `/api/kimmi` sie durch `aktionWerkzeugDef({ sicht, bereiche })`. */
export const AKTION_WERKZEUG_DEFS = [aktionWerkzeugDef()];
