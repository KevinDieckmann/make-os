// ─── Wege — wohin ein Klick führt (rein, client-sicher) ─────────────────────
// Kevin (25.09.): „Hinter jeder Kachel müssen Verbindungen sein, die nicht
// enden.“ Jede Kennzahl, jeder Punkt dahinter und jede Steuerfrist verlinkt
// über diese eine Liste — so zeigt ein Link nie ins Leere, und wer eine
// Adresse ändert, ändert sie hier.
//
//   Heute       /os[?space=privat|business]   (die eine Startseite, 08.10.)
//   Finanzen    /os/finanzen?space=privat|business&s=<Reiter>   (bis 08.10. „Zahlen“; WEG.zahlen bleibt der Name der Funktion)
//               Höchstens zwei Ebenen (08.10., Aufräumen Etappe 2) — Aufbau und Regeln: lib/finanzen/navigation.ts
//     Privat    s=privat (Überblick, #index · #ruecklage · #gesamt) · s=privat&t=buchungen|einnahmen|analyse|fixkosten|plan|schulden
//               (Konten & Buchungen; + monat, kat, q) · s=buchungen&space=privat (Buchungen der Selbstständigkeit) · s=finanzplanung · s=steuern
//     Business  s=business (Überblick: &f=kdc|kdv &k=<Kennzahl> #abschluss · #einstellungen · #modell · #eroeffnung) · s=controlling
//               · s=rechnungen (&r=<Rechnung> &z=<Zahlung> &re=<Rechnung im Editor>) · s=liquiditaet (&p=<Posten>, #kontostaende) · s=buchungen (&monat &kat &q &ort)
//               · s=finanzplanung (&u=<Blatt>) · s=steuern (#fristen · #ruecklage · #ust · #uebergabe) · s=chef (Head of Finance, Knopf)
//   Alte Adressen /os/finanzen/{planung,liquiditaet,buchungen,grundlage,dashboard}, /os/controlling, /os/finanzplan, /os/business
//               leiten in next.config.mjs mit allen Parametern weiter.
//   Woche       /os/kalender?modus=planen&tag=YYYY-MM-DD   (K5: der Wochenplaner ist der Modus „Planen“ im Kalender;
//               /os/planung/woche leitet dorthin weiter)
//   Kalender    /os/kalender[?tag=YYYY-MM-DD]
//   Gesundheit  /os/gesundheit?fuer=<person>#morgen|routinen|haut|streak|index
//   Markttraktion über lib/crm/adresse.ts (s · a · k)

import { mandateLink, markttraktion, dealAkte, angebotLink, vertragLink, planungLink, auswertungLink, formulareLink, websiteLink, type AngebotAdresse, type VertragAdresse, type PlanungAnsicht, type WebsiteAnsicht } from '@/lib/crm/adresse';
import { aufgabenLink, type AufgabenAdresse } from '@/lib/aufgaben/adresse';
import { fulfillmentLink, fallLink, type FulfillmentBereich, type AlterBereich, type FallReiter, type AlterFallReiter } from '@/lib/fulfillment/adresse';
import { istNetzwerkenEvent } from '@/lib/crm/marke';
import { prozesseLink, type ProzesseAdresse } from '@/lib/prozesse/adresse';

const q = (basis: string, p: Record<string, string | undefined | null>, hash?: string) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v) s.set(k, v);
  const t = s.toString();
  return `${basis}${t ? `?${t}` : ''}${hash ? `#${hash}` : ''}`;
};

export type ZahlenReiter = 'privat' | 'business' | 'steuern' | 'gesamt' | 'chef';

/** Manni › Freigaben (08.10., Phase 0): „Offen“ (Standard, ohne Parameter) und „Protokoll“ (`?t=protokoll`, bis 08.10. /os/stapel/voll). */
export type FreigabenReiter = 'offen' | 'protokoll';
/** Der Reiter aus der Adresse — alles Unbekannte ist „Offen“. */
export const freigabenReiterAus = (t: string | null | undefined): FreigabenReiter => (t === 'protokoll' ? 'protokoll' : 'offen');

/** Abschnitte der Fokus-Seite (components/os/FokusView.tsx) — Anker `#<abschnitt>`. */
export type FokusAbschnitt = 'fokus' | 'prioritaeten' | 'zeit' | 'wirkung' | 'tagesform' | 'arbeiten';

/**
 * Ein Rücksprung-Ziel aus der Adresse (21.10., B8): nur ein eigener Pfad unter `/os/` — nie eine fremde Adresse (`//…`, `https:…`, Backslash).
 * null = kein gültiges Ziel.
 */
export function zurueckZiel(v: string | null | undefined): string | null {
  if (typeof v !== 'string' || v.length > 400) return null;
  return /^\/os\/[^\s\\]*$/.test(v) && !v.startsWith('//') ? v : null;
}

export const WEG = {
  /**
   * Heute (08.10., Aufräumen Etappe 1): EINE Startseite unter /os — ohne Space Privat und Business zusammen, mit `space` nur
   * dieser Space. Die alten Adressen /os/heute und /os/uebersicht?space= leiten hierher (next.config.mjs). · Kontakte privat.
   */
  heute: (space?: 'privat' | 'business') => q('/os', { space }),
  menschen: () => '/os/menschen',
  /** Konto (Kachel „Team“: Konten und Team-Personen des Haushalts pflegen). */
  konto: () => '/os/konto',
  /** Bauplan (Board): `k` öffnet eine Karte. */
  bauplan: (k?: string) => q('/os/bauplan', { k }),
  /**
   * Prozesse (21.10., Business-Leiste): die Landkarte als Fliege; `p` Prozess, `ph` Phase, `s` Schritt, `voll` Vollbild, `ansicht` Darstellung, `modus`
   * Präsentieren — Regeln in lib/prozesse/adresse.ts.
   */
  prozesse: (a: ProzesseAdresse = {}) => prozesseLink(a),
  /** Einstellungen (Übersicht) bzw. die Einrichtung der Instanz (Onboarding). */
  system: () => '/os/system',
  /** Head of IT (Lagebild) — z. B. aus der Glocke „Morgenlauf: Schritte gescheitert“ (02.11.). */
  hoi: () => '/os/hoi',
  einrichtung: () => '/os/onboarding',
  /** Einstellungen › Bedienung (10.10.): Wischen am Handy, Menü „⋯“, Rückfrage vor dem Löschen, Dichte — je Gerät. */
  bedienung: () => '/os/system/bedienung',
  /** Einstellungen › Warteliste (28.11., nur Inhaber, private Instanz mit Landingpage): Anfragen von `/willkommen` lesen und löschen. */
  warteliste: () => '/os/system/warteliste',
  /** Einstellungen › Erde (18.12., Vision Control F3a): Vorführung der Welt-Ansicht (components/os/welt) — zum Ansehen und Abnehmen. */
  welt: () => '/os/system/welt',
  /** System › Datenschutz (05.10.): Verantwortlicher, Empfänger/AVV, Selbstprüfung, Verzeichnis-Export — `#abschnitt` springt hin. */
  datenschutz: (abschnitt?: 'verantwortlicher' | 'empfaenger' | 'pruefung' | 'verzeichnis' | 'pannen' | 'dokumente' | 'nachweise' | 'gesundheit' | 'ki' | 'telegram' | 'protokoll') => q('/os/datenschutz', {}, abschnitt),
  /**
   * Familie & Partnerschaft (Privat) · Inbox (eigenes Postfach). `bereich` (08.10., Lücke 7) öffnet einen Reiter — „rahmen“ mit
   * `#business-frei` springt zu den Business-freien Zeiten.
   */
  familie: (bereich?: 'wir' | 'familie' | 'rahmen') => q('/os/familie', { b: bereich }, bereich === 'rahmen' ? 'business-frei' : undefined),
  /** Raum „Wir“ der privaten App (30.11.) — die Paar-Funktionen liegen dort auf der Startseite, nicht unter /os/familie. */
  wir: () => '/os?raum=wir',
  /** Raum „Reden“ der privaten App (30.11., KOMMUNIKATION_PLAN.md) — Regeln, Anfragen, Pause, moderierte Runde. */
  reden: (runde?: string) => (runde ? `/os?raum=reden&runde=${encodeURIComponent(runde)}` : '/os?raum=reden'),
  /** Chat zu zweit (28.11., private Instanz) — Nachrichten im Haushalt. */
  chat: () => '/os/familie/chat',
  /** Ziele & Zukunft zu zweit (29.11., nur die private App): Zielkarten · Träume · Rückblick · Grenzen · Woher wir kommen · Familienrunde. */
  zukunft: (reiter?: 'ziele' | 'traeume' | 'rueckblick' | 'grenzen' | 'woher' | 'runde', k?: string) => q('/os/familie/zukunft', { r: reiter, k }),
  /** Inbox (18.12., A5b: `offen` = ein Gespräch geöffnet — dieselbe Marke wie `useLinkAuswahl('offen')` der Inbox; `g` = die neutrale Kennung `ig-…` der Bühne, die Seite liest sie nicht). */
  inbox: (offen?: string, g?: string) => q('/os/inbox', { offen, g }),
  /** Netzwerken (02.10.): die Seite für unterwegs (Erfassen, Abendbericht — `bericht` = Event; `event` = „Heute bei“ mit diesem Event vorwählen, 03.10.) · `netzwerkenKarte` = „Meine Visitenkarte“ (QR, vCard). */
  netzwerken: (o: { bericht?: string; event?: string } = {}) => q('/os/netzwerken', { bericht: o.bericht, event: o.event }),
  netzwerkenKarte: () => '/os/netzwerken/karte',
  /** Zielliste (Prospecting) — unter Manni › Agenten, seit 09.10. auch aus Markttraktion › Firmen verlinkt (Woche 2 · 1.14). */
  prospecting: () => '/os/prospecting',
  zahlen: (s?: ZahlenReiter) => q('/os/finanzen', { s }),
  /** Business-Cockpit: Sicht (gesamt weglassen), Kennzahl, Abschnitt. */
  business: (o: { f?: string; k?: string; abschnitt?: 'abschluss' | 'einstellungen' | 'modell' | 'verlauf' } = {}) =>
    q('/os/finanzen', { s: 'business', f: o.f && o.f !== 'gesamt' ? o.f : undefined, k: o.k }, o.abschnitt),
  abschluss: (f?: string) => q('/os/finanzen', { s: 'business', f: f && f !== 'gesamt' ? f : undefined }, 'abschluss'),
  einstellungen: () => q('/os/finanzen', { s: 'business' }, 'einstellungen'),
  /** 0-Punkt (Eröffnung, 05.10.) unter Zahlen › Business — Karte mit Stichtag, Anfangsbestand, offenen Posten und dem Archiv davor. */
  eroeffnung: () => q('/os/finanzen', { s: 'business' }, 'eroeffnung'),
  /** Privat: ein Reiter, bei Buchungen optional Monat, Kategorie (Id oder __offen) und Suche. */
  privat: (t?: string, filter: { monat?: string; kat?: string; q?: string; k?: string } = {}) =>
    q('/os/finanzen', { s: 'privat', t: t && t !== 'uebersicht' ? t : undefined, ...filter }),
  /** Privat-Übersicht mit dem Privat-Index (#index) bzw. der Rücklage (#ruecklage). */
  privatIndex: (abschnitt: 'index' | 'ruecklage' = 'index', k?: string) => q('/os/finanzen', { s: 'privat', k }, abschnitt),
  /** Steuern (05.10.: auch unter Privat — `space=privat` zeigt Privat und die Selbstständigkeit, ohne bzw. `business` nur die Gesellschaften). */
  steuern: (abschnitt?: 'fristen' | 'ruecklage' | 'ust' | 'uebergabe', space?: 'privat' | 'business') => q('/os/finanzen', { s: 'steuern', space: space === 'privat' ? 'privat' : undefined }, abschnitt),
  /** Gesamt (die Brücke Privat → Business) steht seit 08.10. EINMAL: unten auf Finanzen › Privat › Überblick. */
  gesamt: () => q('/os/finanzen', { s: 'privat' }, 'gesamt'),
  /** Head of Finance — ein Knopf neben den Reitern, kein eigener Reiter (08.10.). */
  chef: () => q('/os/finanzen', { s: 'chef' }),
  /** Finanzplanung (04.10.): Reiter „Planung“ unter Finanzen › Privat (alles) bzw. › Business (nur Gesellschaften); `u` = Blatt. Weitere Parameter: `finanzplanAdresse`. */
  finanzplanung: (sicht: 'privat' | 'business', u?: string) => q('/os/finanzen', { s: 'finanzplanung', space: sicht, u }),
  /** Finanzplanung › Planen mit vorgewähltem Produkt (19.10., B15): die Umsatzbausteine, das Produkt aus dem Katalog steht oben bereit (`produkt`). */
  finanzplanungProdukt: (leistungId: string, sicht: 'privat' | 'business' = 'business') => q('/os/finanzen', { s: 'finanzplanung', space: sicht, u: 'planen', feld: 'umsatz', produkt: leistungId }),

  // Offene Posten der Eröffnung (Kennung `er-…`, lib/business/eroeffnung.ts) stehen nicht in der Rechnungsliste — sie führen zum 0-Punkt.
  // 08.10. (Aufräumen Etappe 2): Rechnungen & Zahlungen, Liquidität, Buchungen, Controlling sind Reiter unter Finanzen › Business.
  rechnung: (id?: string): string => (id?.startsWith('er-') ? q('/os/finanzen', { s: 'business' }, 'eroeffnung') : q('/os/finanzen', { s: 'rechnungen', space: 'business', r: id })),
  rechnungen: () => q('/os/finanzen', { s: 'rechnungen', space: 'business' }),
  /**
   * Rechnung schreiben (08.10.): öffnet den Rechnungs-Editor über Rechnungen & Zahlungen (`re` = Entwurf bzw. Rechnung). `zurueck` (21.10., Rundgang B8):
   * wohin „Schließen“ führt — z. B. ins Mandat, aus dem der Editor geöffnet wurde (nur eigene Pfade `/os/…`, `zurueckZiel`); ohne: bleibt in den Rechnungen.
   */
  rechnungSchreiben: (id?: string, zurueck?: string, bereich: 'privat' | 'business' = 'business') => q('/os/finanzen', {
    // 27.10.: Rechnungen der Selbstständigkeit (Privat) liegen unter Privat › Konten & Buchungen › Selbstständigkeit — die Business-Liste leitet dorthin um.
    ...(bereich === 'privat' ? { s: 'buchungen', space: 'privat' } : { s: 'rechnungen', space: 'business' }), re: id, zurueck: zurueck && zurueckZiel(zurueck) ? zurueck : undefined,
  }),
  zahlung: (id?: string): string => (id?.startsWith('er-') ? q('/os/finanzen', { s: 'business' }, 'eroeffnung') : q('/os/finanzen', { s: 'rechnungen', space: 'business', z: id })),
  planposten: (id?: string) => q('/os/finanzen', { s: 'liquiditaet', space: 'business', p: id }),
  kontostaende: () => q('/os/finanzen', { s: 'liquiditaet', space: 'business' }, 'kontostaende'),
  /** Konten-Register (08.10.): Privat = Karte „Konten“ unter Privat › Konten & Buchungen; Business = unter Liquidität (#kontostaende). */
  kontenRegister: (bereich: 'privat' | 'business' = 'privat') => (bereich === 'business'
    ? q('/os/finanzen', { s: 'liquiditaet', space: 'business' }, 'kontostaende')
    : q('/os/finanzen', { s: 'privat', t: 'buchungen', space: 'privat' }, 'konten')),
  /** `woche` (16.10., B7): Montag einer Woche — die Liquidität öffnet diese Woche mit ihren Posten (`?w=`). */
  liquiditaet: (woche?: string) => q('/os/finanzen', { s: 'liquiditaet', space: 'business', w: woche }),
  controlling: () => q('/os/finanzen', { s: 'controlling', space: 'business' }),
  /** Buchungen der Gesellschaften (Business) bzw. — mit `ort` einer Privat-Einheit, z. B. der Selbstständigkeit — unter Privat. */
  buchungen: (f: { monat?: string; kat?: string; q?: string; ort?: string; privat?: boolean } = {}) =>
    q('/os/finanzen', { s: 'buchungen', space: f.privat ? 'privat' : 'business', monat: f.monat, kat: f.kat, q: f.q, ort: f.ort }),
  /** Altbestand der Selbstständigkeit (seit 08.10. unter Privat › Planung › Selbstständigkeit): das Kassenbuch (Grundlage).
   *  Das erste Cockpit (V1, `alt=v1`) ist seit 08.10. spät entfernt — `altbestand()` führt nur noch zum Abschnitt. */
  grundlage: () => q('/os/finanzen', { s: 'finanzplanung', space: 'privat', u: 'selbst', alt: 'grundlage' }, 'altbestand'),
  altbestand: () => q('/os/finanzen', { s: 'finanzplanung', space: 'privat', u: 'selbst' }, 'altbestand'),

  /** Gesellschafts-Register (04.10.): Liste bzw. eine Gesellschaft mit Reiter. */
  unternehmen: (id?: string, reiter?: 'steckbrief' | 'gesellschafter' | 'organe' | 'beteiligungen' | 'vertraege' | 'unterlagen' | 'absender') => q('/os/unternehmen', { g: id, r: id && reiter && reiter !== 'steckbrief' ? reiter : undefined }),
  /**
   * Unternehmen › Schild (10.10.): Reiter der Seite (Überblick · Gesellschaften · Pflichten · Dokumente · Risiken · Struktur · Marken & Versicherungen ·
   * Verträge & Organe) — optional gleich auf eine Gesellschaft (`w`). Ohne Reiter: der Überblick (Ampel). Seit 22.10. abends (Werkzeug Unternehmen) auch
   * „Automationen & Head“ (`automationen`) und unter Gesellschaften der Filter Archiv bzw. Papierkorb (`f`). Orte: lib/gesellschaften/schild/adresse.ts.
   */
  schild: (reiter?: 'ueberblick' | 'gesellschaften' | 'pflichten' | 'dokumente' | 'risiken' | 'struktur' | 'schutz' | 'vertraege' | 'beschluesse' | 'automationen', gesellschaftId?: string, filter?: 'archiv' | 'papierkorb') =>
    q('/os/unternehmen', { s: reiter && reiter !== 'ueberblick' ? reiter : undefined, w: gesellschaftId, f: reiter === 'gesellschaften' ? filter : undefined }),
  /**
   * Unternehmen › Beschlüsse & Satzung (10.10.): das Beschluss-Buch einer Gesellschaft — optional gleich ein Beschluss geöffnet (`b`) bzw. die
   * Ansicht „Gegenstand & Satzung“ (`a=satzung`).
   */
  beschluss: (gesellschaftId?: string, beschlussId?: string, ansicht?: 'satzung') =>
    q('/os/unternehmen', { s: 'beschluesse', w: gesellschaftId, b: beschlussId, a: ansicht }),
  /**
   * Unternehmen › Ereignis-Assistent „Was ist passiert?“ (11.10.): optional gleich für eine Gesellschaft (`w`) und eine Lage (`e`, Kennung aus
   * lib/gesellschaften/schild/assistent.ts `SITUATIONEN`). Ohne Reiter `s` steht er über dem Überblick.
   */
  ereignisAssistent: (gesellschaftId?: string, situation?: string) => q('/os/unternehmen', { a: 'ereignis', w: gesellschaftId, e: situation }),
  /**
   * Unterlagen einer Gesellschaft in der Ablage — optional nur die eines Vertrags (DSGVO-Nachtrag 04.10.): funktioniert auch,
   * wenn Gesellschaft bzw. Vertrag endgültig gelöscht sind (die Unterlagen bleiben, § 257 HGB).
   */
  unterlagen: (gesellschaftId: string, vertragId?: string) => q('/os/unternehmen', { ablage: gesellschaftId, v: vertragId }),
  mandat: (id?: string) => mandateLink('mandate', id),
  /** „Mandat beenden“ (18.10., N6): öffnet das Mandat mit dem Dialog (Ende-Datum, Liquiditätsplan im selben Schritt). */
  mandatBeenden: (id: string) => { const l = mandateLink('mandate', id); return `${l}${l.includes('?') ? '&' : '?'}beenden=1`; },
  produkt: (id?: string) => mandateLink('produkte', id),
  /** „Mandat aus diesem Produkt anlegen“ (19.10., P3): öffnet unter Mandate „+ Mandat“ mit diesem Produkt vorbelegt (`?leistung=<Produkt>`). */
  mandatAusProdukt: (leistungId: string) => `${mandateLink()}?leistung=${encodeURIComponent(leistungId)}`,
  /**
   * Fulfillment (10.10., FULFILLMENT_KONZEPT.md Abschnitt 10; seit 17.10. nach Kevins Miro-Standard): die eigene Seite unter Produkte & Mandate
   * (`/os/mandate/fulfillment`) mit Unternavigation `u` (Landkarte · Onboarding · Bausteine · Analysen · Kreislauf), `k` = Knoten, `b` = Baustein.
   * `fall` = ein Mandat als laufender Fall mit Reiter (Reise · Ziele & Wirkung · Menschen & Termine · Kunde) und optional einem Sprung; `dossier` =
   * die Analyse an ihrer Phase in der Reise. Frühere Reiter/Bereiche leiten um. Regeln: lib/fulfillment/adresse.ts.
   */
  fulfillment: (u?: FulfillmentBereich | AlterBereich, p?: { k?: string; b?: string; e?: string }) => fulfillmentLink(u, p),
  fall: (mandatId: string, r?: FallReiter | AlterFallReiter, anker?: string) => fallLink(mandatId, r, anker),
  dossier: (mandatId: string) => fallLink(mandatId, 'analyse'),
  // Deal-Ebene (27.09.): eigener Reiter; ein Deal öffnet seine Akte.
  deal: (id?: string) => (id ? dealAkte(id) : markttraktion('deals')),
  deals: () => markttraktion('deals'),
  followup: (a?: 'woche' | 'powerhour' | 'kadenz') => markttraktion('followup', a),
  /** Kreis-Runde (Kontakte, 08.10.): Kreis A–D zuordnen — ohne Kreis keine Kadenz. */
  kreisRunde: () => markttraktion('kontakte', 'runde-kreis'),
  markttraktion: () => markttraktion(),
  // Markttraktion (Hub seit 22.10.): Leads & Qualifizierung und Angebote (vorbelegt mit Kontakt/Firma/Deal).
  qualifizierung: () => markttraktion('qualifizierung'),
  /** Qualifizierungs-Runde mit dem Filter „Nicht zugeordnet“ (08.10., Woche 2 · 6.2): Leads ohne Zuständigkeit übernehmen. */
  nichtZugeordnet: () => `${markttraktion('qualifizierung')}&wer=ohne`,
  angebot: (x?: AngebotAdresse) => angebotLink(x),
  /** Vertrieb › Angebote › Verträge (01.11.): Liste, ein Vertrag (`vertragId`) bzw. neu vorbelegt aus Angebot/Deal/Mandat. */
  vertrag: (x?: VertragAdresse) => vertragLink(x),
  /** Unternehmen › Verträge › Vorlagen (01.11.). */
  vertragVorlagen: (vorlageId?: string) => q('/os/unternehmen', { s: 'vertraege', a: 'vorlagen', v: vorlageId }),
  /** Markttraktion › Formulare (25.10.): „Angebot anfordern“, externe Links, Eingänge, Einstellungen. */
  formulare: (anker?: Parameters<typeof formulareLink>[0]) => formulareLink(anker),
  /** Markttraktion › Planung (10.10.): Kreislauf, Umsatzziele → Aktivitäten, Leadkanäle, Challenges; `kanal` filtert auf einen Leadkanal. */
  vertriebsplanung: (a?: PlanungAnsicht, kanal?: string) => planungLink(a, kanal),

  /** Ein Termin im Kalender (K3): Tag anspringen und das Termin-Fenster öffnen (Schlüssel `uid` bzw. `uid::RID`). */
  termin: (id: string, tag?: string) => q('/os/kalender', { tag, termin: id }),
  kalender: (tag?: string) => q('/os/kalender', { tag }),
  woche: (tag?: string) => q('/os/kalender', { modus: 'planen', tag }),
  tag: (tag?: string) => q('/os/planung', { tag }),
  routinen: () => '/os/planung/routinen',
  /** Eine Privat-Routine (18.12., Gegenprüfung Punkt 5): Routinen-Seite im Bereich Privat, `r` = Kennung der Routine (Bühne von Vision Control). */
  routine: (id: string) => q('/os/planung/routinen', { space: 'privat', r: id }),

  // Gesundheit — persönlich; `fuer` zeigt die andere Person, wenn sie teilt.
  gesundheit: (abschnitt?: 'morgen' | 'routinen' | 'haut' | 'streak' | 'index', fuer?: string) => q('/os/gesundheit', { fuer }, abschnitt),
  journal: () => '/os/journal',
  ernaehrung: () => '/os/gesundheit?s=ernaehrung',
  // Erholung (10.10.): Reiter unter Gesundheit — `fuer` zeigt die andere Person (nur lesend, nur wenn sie teilt).
  erholung: (fuer?: string) => q('/os/gesundheit', { s: 'erholung', fuer }),
  gericht: (id: string) => `/os/gesundheit?s=ernaehrung&g=${encodeURIComponent(id)}`,
  energie: () => '/os/gesundheit?s=koerper',
  // Sport (27.09.): persönlich je Person — Reiter plan (Standard) · hyrox · lauf · gym · erholung.
  sport: (reiter?: 'training' | 'hyrox' | 'lauf' | 'gym' | 'erholung') => q('/os/sport', { s: reiter }),
  verbindungen: () => '/os/verbindungen',
  // Fokus (10.10., Entscheidung: Fokus und Kompass zusammen, oben rechts im Kopf): EINE Steuerungsseite je Bereich (folgt dem Kopf-Schalter),
  // Abschnitte als Anker. Die frühere Seite „Wachstum“ ist der Abschnitt Wirkung, der „Kompass“ die Abschnitte Prioritäten und „Wie wir arbeiten“.
  fokus: (abschnitt?: FokusAbschnitt) => (abschnitt ? `/os/fokus#${abschnitt}` : '/os/fokus'),
  /**
   * Die zwei Scores (21.10., Kevin: „Privat wie auch im Business einen Score, der alles zusammenbringt“): Privat-Score bzw. Business-Score
   * (= Business-Index, Gesamtsicht) mit allen Säulen, Kennzahlen und dem größten Hebel. `k` öffnet eine Kennzahl, `f` die Sicht einer
   * Business-Gesellschaft. Die Seite folgt dem Kopf-Schalter — `space` steht deshalb immer dabei.
   */
  score: (sicht: 'privat' | 'business', o: { k?: string; f?: string } = {}) => q('/os/score', { space: sicht, f: o.f && o.f !== 'gesamt' ? o.f : undefined, k: o.k }),

  // Markttraktion — die Kartei darunter heißt technisch weiter „crm“.
  akte: (id: string) => markttraktion('kontakte', 'akte', id),
  kontakt: (id?: string) => markttraktion('kontakte', undefined, id),
  firma: (id?: string) => markttraktion('firmen', undefined, id),
  powerHour: () => markttraktion('followup', 'powerhour'),
  // Aufräumen Etappe 3 (08.10.): Leads stehen unter Leads & Qualifizierung, „Kunden“ in Deals › Auswertung, Kampagnen nur unter Marketing.
  leads: (id?: string) => markttraktion('qualifizierung', 'leads', id),
  kunden: () => markttraktion('deals', 'auswertung'),
  /** Markttraktion › Auswertung (Hub, 22.10.): der Flow vom Kontakt zum gewonnenen Deal und alle Kennzahlen — `kunden()` zeigt dieselbe Ansicht. */
  auswertung: () => auswertungLink(),
  kampagne: (id?: string) => markttraktion('marketing', 'kampagnen', id),
  /** Markttraktion › Website (31.10.): Wege, Eingänge, Checks, Angebote & Preise, Bausteine, Bilder, Formulare & Termine, Inhalte, Recht. */
  website: (a?: WebsiteAnsicht) => websiteLink(a),
  marketing: (a?: 'anfragen' | 'check' | 'funde' | 'segmente' | 'kampagnen' | 'redaktion' | 'social' | 'newsletter' | 'positionierung', k?: string) => markttraktion('marketing', a, k),
  // 5.19 (08.10.): `r` hängt am vorhandenen Abfrageteil — vorher entstand ohne Kennung „?s=event?r=…“.
  event: (id?: string, r?: 'gaeste' | 'ablauf' | 'checkliste' | 'budget' | 'abend' | 'nachfassen') => { const b = markttraktion('event', undefined, id); return r ? `${b}${b.includes('?') ? '&' : '?'}r=${r}` : b; },
  /** Vorlagen bearbeiten (Restpunkte 24.10.): Playbooks unter Marketing › Kampagnen bzw. Event-Vorlagen unter Make.One — öffnet die Bearbeitung (`vorlagen=1`). */
  vorlagenBearbeiten: (art: 'playbook' | 'event') => `${art === 'playbook' ? markttraktion('marketing', 'kampagnen') : markttraktion('event')}&vorlagen=1`,
  /** Events (03.10.): die Veranstaltungen, die wir BESUCHEN — `id` öffnet die Event-Akte, `a` die Ansicht (Kalender ist der Start). Make.One (unsere eigenen Abende) bleibt `WEG.event`. */
  besuch: (id?: string, a?: 'kalender' | 'wirkung' | 'kunden') => markttraktion('besuche', a, id),
  stammdaten: (tab?: string) => markttraktion('stammdaten', tab),
  jahr: () => '/os/planung/jahr',
  /** Kapazität (04.10.): je Person und Woche — verfügbar, verplant, Engpässe, Machbarkeit; `person` springt zur Person. */
  kapazitaet: (person?: string) => q('/os/planung/kapazitaet', { person }),
  /**
   * Ein Meilenstein im Detail (30.09.): Aufgaben (echte Aufgaben mit Unteraufgaben), Verlauf, Dateien & Links, Notizen.
   * `r` = Abschnitt, der geöffnet/angesprungen wird. Der Zeitstrahl und alle Listen verlinken nur hierüber.
   */
  meilenstein: (id: string, r?: 'aufgaben' | 'verlauf' | 'dateien' | 'notizen') => q(`/os/planung/meilenstein/${encodeURIComponent(id)}`, { r }),
  /**
   * Ein Ziel im Detail (01.10., Ziel ↔ Meilenstein): Kopf (Frist, Messlatte, Fortschritt aus den Meilensteinen), die
   * Meilensteine als geordnete Kette (mit Abhängigkeiten), „+ Meilenstein zu diesem Ziel“, Beschreibung. Alle Horizonte.
   */
  ziel: (id: string) => `/os/planung/ziel/${encodeURIComponent(id)}`,
  /**
   * Agenten-Bereich (08.10. spät, Paket 0 „Vertrag“, AGENTEN_KONZEPT.md C2): ohne Angabe Manni mit Überblick; `h` = Head (Katalog-Kennung),
   * `f` = Thread (`fd-…`). Links auf Heads/Threads/Läufe NUR hierüber (Pakete 1–3); die Seite liest beides (Paket 2).
   * `r` (09.10.) = beim Head gleich ein Reiter bzw. ein Abschnitt unter „Info“ (z. B. `auftrag` = „Dein Auftrag“, `unterlagen`, `einstellungen`).
   */
  agenten: (o: { h?: string; f?: string; r?: string } = {}) => q('/os/agenten', { h: o.h, f: o.f, r: o.r }),
  /** Fotos & Videos (09.10., Paket 5): `album` = Album vorwählen, `id` = Medium öffnen, `filter` = gesperrt|roh|favoriten|freigegeben|papierkorb, `aufnehmen` = Aufnehmen-Blatt offen. */
  medien: (o: { album?: string; id?: string; filter?: string; aufnehmen?: boolean } = {}) => q('/os/medien', { album: o.album, id: o.id, filter: o.filter, aufnehmen: o.aufnehmen ? '1' : undefined }),
  /**
   * Manni › Freigaben (08.10.): ohne Angabe „Offen“; `protokoll` = was Manni getan hat (Rückgängig), Gedächtnis, Wissen. `space` (09.10. spät) =
   * die Sicht, in der die Vorschläge stehen (privat · business) — nur, wo ein Link genau dorthin führen soll (Glocke, Heute).
   */
  freigaben: (t?: FreigabenReiter, space?: 'privat' | 'business') => q('/os/stapel', { t: t === 'protokoll' ? t : undefined, space }),
  /** Vision Control (13.12.; seit 18.12. in zwei Modi — Vorgabe Business). `manniChat` (18.12.): das Gespräch im Vollbild am Handy (Kurzbefehl der installierten App). */
  manni: (space: 'privat' | 'business' = 'business') => q('/os/manni', { space }),
  manniChat: (space: 'privat' | 'business' = 'business') => q('/os/manni', { space, chat: '1' }),
  /**
   * Sprung in Vision Control (22.12., A5 Telegram): `oeffne` = eine eigene Adresse (`/os…`), die Vision Control auf die Bühne holt; `karte` = Kennung einer
   * Freigabe-Karte, auf die gezeigt wird. Nur Kennungen und eigene Pfade — nie Titel oder Namen (die Seite prüft alle Rechte selbst).
   */
  manniSprung: (space: 'privat' | 'business' = 'business', o: { oeffne?: string; karte?: string } = {}) => q('/os/manni', { space, oeffne: o.oeffne, karte: o.karte }),
  /** Brain in Vision Control (18.12., Kevin: „ein Button Brain neben Privat · Business“): KEIN dritter Modus — die Ansicht Brain im gewählten Modus. */
  manniBrain: (space: 'privat' | 'business' = 'business') => q('/os/manni', { space, ansicht: 'brain' }),
  /** Brain (05.10.): die Seite bzw. eine Notiz im Lesefenster (`?n=` — Kennung relativ zum Vault, wie /api/manni/wissen sie liefert). */
  wissen: () => '/os/wissen',
  notiz: (id: string) => q('/os/wissen', { n: id }),
  aufgabe: (id: string) => q('/os/aufgaben', { offen: id }),
  /**
   * Aufgaben-Seite (Navigation wie im CRM, 28.09. spät — lib/aufgaben/adresse.ts): ohne Angabe der Überblick;
   * `s` Space (privat · kdc · kdv · ug · m-<firmaId>), `p` Projekt (Projektseite, `t` Reiter), `g` Gruppe, `l` Liste,
   * `a` Aufgabe, `b: 'archiv'` (bzw. `'automationen'` — „Automationen & Head“). Alt (weiter gültig): `r` = Space, `space` = Seitenleiste.
   */
  aufgaben: (o: Partial<Omit<AufgabenAdresse, 'ansicht'>> & { r?: string; space?: 'privat' | 'business'; b?: 'ueberblick' | 'archiv' | 'automationen' } = {}) => {
    const s = o.s ?? o.r;
    return aufgabenLink({ ...o, s, bereich: o.bereich ?? o.space, ansicht: o.b === 'archiv' || o.b === 'automationen' ? o.b : s && o.b !== 'ueberblick' ? 'space' : 'ueberblick' });
  },
} as const;

/**
 * Wohin ein Event führt (M10): ein BESUCHTES Event (Reiter „Events“, `marke: Netzwerken`) in seine Akte, unser eigenes Make.One-Event in
 * den Make.One-Reiter. Überall, wo ein Event verlinkt wird und die Art nicht feststeht, nur über diese Funktion — nie `WEG.event` für ein besuchtes.
 */
export const eventLink = (e: { id: string; marke?: string }, r?: Parameters<typeof WEG.event>[1]): string => (istNetzwerkenEvent(e) ? WEG.besuch(e.id) : WEG.event(e.id, r));
