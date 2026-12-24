// ─── Aktions-Katalog · Finanzen (19.12.) ─────────────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). Gleiche Regeln: Route der Oberfläche, Felder, Wirkung, Vorschau — rein, client-sicher,
// keine Namen/Beträge. Hilfen (`t`, `mitWert`) bei Bedarf hier lokal definieren, nicht aus aktionen.ts importieren (Kreis).
//
// 19.12. (MANNI_ABDECKUNG.md › P3 Finanzen): zwölf Aktionen über die Routen der Oberfläche — alle NUR im Modus Business (`bereich: 'finanzen'`,
// lib/manni/aktion-werkzeug.ts lehnt sie im Modus Privat ab), alle nur als Karte, ausgeführt nur auf ein Ja aus der eigenen Sitzung (keine der
// Routen steht in lib/manni/innen.ts; Aktionen mit `abfrage` laufen nie über den Dienstweg).
//   Rechnung    stornieren (Geld) · zurückziehen (Geld, löscht) · kopieren · zuordnen            POST /api/rechnung
//   Buchung     Kategorie/Notiz/Gesellschaft/Mandat/Rechnung setzen, „Passt“ bestätigen          PATCH /api/state/buchungen?sicht=business
//   Regel       Buchungs-Regel lernen                                                            POST /api/finanzen/buchhaltung?sicht=business
//   Konten      Konto anlegen · Kontostand eintragen (Geld) · Konto archivieren/zurückholen      POST /api/finanzen/konten?sicht=business
//   Planung     einen Wert der Finanzplanung setzen bzw. auf die Formel zurücksetzen             PATCH /api/finanzplan?sicht=business
//   Steuern     Frist bzw. Übergabe-Punkt abhaken                                                POST /api/steuern?space=business
//   Beleg       gelesenen Beleg als Buchung bzw. Rechnung übernehmen (Geld)                      POST /api/beleg/uebernehmen
// Die Sicht `…=business` steht an der ADRESSE (`abfrage`): die Route filtert dann für JEDEN auf den Business-Teil — eine private Buchung, ein
// privates Konto, ein Privat-Pfad der Planung oder eine Privat-Frist ist aus dem Gespräch nicht erreichbar (403/404 der Route).
// Kennungen liefert `buchhaltung_lage` (lib/manni/finanz-werkzeuge.ts) bzw. `rechnungen_lage`. Nummer → Kennung der Rechnungs-Aktionen:
// lib/manni/geld-satz.ts. Hinweis, keine Steuerberatung.
import type { AktionDef } from './typen';
import { WEG } from '@/lib/wege';
import { istBusinessGesellschaft, finanzOrtName, BUSINESS_GESELLSCHAFTEN } from '@/lib/einheiten';

const t = (v: unknown, n = 80) => String(v ?? '').slice(0, n);
const mitWert = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
const eur = (n: unknown) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Math.round((Number(n) || 0) * 100) / 100);
/** Auf den Cent (CLAUDE.md „Geld auf den Cent“). */
const cent = (n: unknown) => Math.round(Number(n) * 100) / 100;
const tag = (d: unknown) => { const s = String(d ?? ''); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : s.slice(0, 10); };

/** Antwort, wenn eine Gesellschaft genannt ist, die nicht zum Business gehört (oder keine ist). */
export const NUR_BUSINESS_GESELLSCHAFT = 'Nicht vorbereitet: gesellschaft muss die Kennung einer Business-Gesellschaft sein (Kennungen: gesellschaften_lesen bzw. buchhaltung_lage) — Privates und die Privat-Einheiten bleiben im Privat-Bereich der Finanzen.';
const gesellschaftOk = (g: unknown) => istBusinessGesellschaft(g);
const gesellschaftName = (g: unknown) => (istBusinessGesellschaft(g) ? finanzOrtName(g) : t(g, 20));
const GESELLSCHAFT_FELD = { typ: 'wahl', werte: BUSINESS_GESELLSCHAFTEN, beschreibung: 'Kennung der Business-Gesellschaft' } as const;

/** Konto-Arten — dieselben Kennungen wie `KONTO_ARTEN` in lib/finanzen/konten/register.ts (Wächter prüft den Gleichlauf). */
export const KONTO_ARTEN_IDS = ['giro', 'tagesgeld', 'kredit', 'depot', 'kasse', 'sonstiges'] as const;
/** Felder einer Buchungs-Regel — wie `RegelFeld` in lib/finanzen/buchhaltung/regeln.ts. */
export const REGEL_FELDER = ['wer', 'zweck', 'beide'] as const;
/** Kennung einer Planzeile bzw. gerechneten Größe der Finanzplanung (ohne Monat) — nie ein Pfad-Trenner, nie ein Szenario-Zusatz. */
const ZELLE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
/** Schlüssel eines Steuer-Punkts — dieselbe Form, die lib/steuern/speicher.ts annimmt. */
const STEUER_PUNKT = /^(m:\d{4}-\d{2}|j:\d{4}|f:[a-z0-9-]+):?[a-z0-9-]*$/;

const RECHNUNG_STAND = { liste: 'rechnungen', feld: 'fassung', idFeld: 'id', abfrage: 'bereich=business' } as const;
const RECHNUNG_ID = { typ: 'text', max: 40, beschreibung: 'Rechnung: Kennung oder Nummer (aus rechnungen_lage)' } as const;

export const AKTIONEN_FINANZEN: readonly AktionDef[] = [
  // ── Rechnungs-ENTWURF ändern · löschen (24.12., Ausbau mt) — POST /api/rechnung `speichern` bzw. `loeschen` wie der Editor ─────────────────
  // Nur Entwürfe („geplant“): die Route lehnt Festgeschriebenes mit 409 ab (`entwurfSpeichern`, `rechnungSchutz`). Der Stand (`fassung`) wird beim
  // Vorbereiten aus der Business-Sicht gelesen — eine Rechnung einer Privat-Einheit wird so nie gefunden. KEINE Beträge, Positionen, Empfänger oder
  // Steuerangaben im Gespräch: die kommen aus Mandat/Angebot (rechnung_entwurf) bzw. aus dem Editor. Teil-Felder reichen — die Route legt nur die
  // mitgeschickten Felder auf den Entwurf.
  {
    id: 'rechnung_entwurf_aendern', bereich: 'finanzen', titel: 'Rechnungs-Entwurf ändern',
    beschreibung: 'Ändert Angaben eines Rechnungs-ENTWURFS (Titel, Leistungszeitraum, Zahlungsziel, Einleitung, Schlusstext, interne Notiz) — wie Speichern im Editor. Beträge und Positionen nie hier (die kommen aus Mandat/Angebot; anders nur im Editor). Gestellte Rechnungen ändern sich nie (Storno). Kennung aus rechnungen_lage — nicht die Nummer.',
    route: '/api/rechnung', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'rechnungen_lage',
    felder: {
      id: { typ: 'text', max: 64, beschreibung: 'Kennung des Entwurfs (aus rechnungen_lage)' },
      titel: { typ: 'text', max: 200, beschreibung: 'Titel der Rechnung (optional)' },
      leistungVon: { typ: 'datum', beschreibung: 'Leistungszeitraum ab JJJJ-MM-TT (optional)' },
      leistungBis: { typ: 'datum', beschreibung: 'Leistungszeitraum bis JJJJ-MM-TT (optional)' },
      zahlungszielTage: { typ: 'zahl', beschreibung: 'Zahlungsziel in Tagen, 0 bis 365 (optional)' },
      einleitung: { typ: 'text', max: 3000, beschreibung: 'Einleitungstext (optional)' },
      schluss: { typ: 'text', max: 3000, beschreibung: 'Schlusstext (optional)' },
      notiz: { typ: 'text', max: 300, beschreibung: 'Interne Notiz (optional, nicht auf der Rechnung)' },
    },
    pflicht: ['id'],
    stand: RECHNUNG_STAND,
    pruefen: f => {
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(String(f.id ?? ''))) return 'id als Kennung des Entwurfs aus rechnungen_lage — nie die Nummer.';
      if (f.zahlungszielTage !== undefined && !(typeof f.zahlungszielTage === 'number' && Number.isInteger(f.zahlungszielTage) && f.zahlungszielTage >= 0 && f.zahlungszielTage <= 365)) return 'zahlungszielTage: ganze Zahl von 0 bis 365.';
      if (f.leistungVon && f.leistungBis && String(f.leistungBis) < String(f.leistungVon)) return 'leistungBis liegt vor leistungVon.';
      return ['titel', 'leistungVon', 'leistungBis', 'zahlungszielTage', 'einleitung', 'schluss', 'notiz'].some(k => f[k] !== undefined) ? null : 'Was soll sich am Entwurf ändern?';
    },
    anfrage: (f, _k, stand) => ({ aktion: 'speichern', id: f.id, ...(stand ? { stand } : {}), felder: mitWert({ titel: f.titel, leistungVon: f.leistungVon, leistungBis: f.leistungBis, zahlungszielTage: f.zahlungszielTage, einleitung: f.einleitung, schluss: f.schluss, notiz: f.notiz }) }),
    vorschau: f => [f.titel && `Titel „${t(f.titel, 80)}“`, (f.leistungVon || f.leistungBis) && `Leistung ${f.leistungVon ? tag(f.leistungVon) : '…'} – ${f.leistungBis ? tag(f.leistungBis) : '…'}`, f.zahlungszielTage !== undefined && `Zahlungsziel ${f.zahlungszielTage} Tage`, f.einleitung && 'Einleitung neu', f.schluss && 'Schlusstext neu', f.notiz && 'Notiz neu'].filter(Boolean).join(' · ') + ' — Beträge bleiben, wie sie sind',
    zeigen: f => WEG.rechnung(String(f.id)),
  },
  {
    id: 'rechnung_entwurf_loeschen', bereich: 'finanzen', titel: 'Rechnungs-Entwurf löschen',
    beschreibung: 'Löscht einen Rechnungs-ENTWURF (noch ohne Nummer, ohne PDF, nicht aus einem laufenden Lauf) — wie „Entwurf löschen“ im Editor. Gestellte Rechnungen werden nie gelöscht (rechnung_stornieren). Ein Entwurf aus dem Morgenlauf kommt für diesen Monat nicht wieder. Nur per Klick der Person.',
    route: '/api/rechnung', methode: 'POST', wirkung: 'loeschen', liestAus: 'rechnungen_lage',
    felder: { id: { typ: 'text', max: 64, beschreibung: 'Kennung des Entwurfs (aus rechnungen_lage)' } },
    pflicht: ['id'],
    stand: RECHNUNG_STAND,
    pruefen: f => (/^[a-z0-9][a-z0-9-]{0,63}$/.test(String(f.id ?? '')) ? null : 'id als Kennung des Entwurfs aus rechnungen_lage — nie die Nummer.'),
    anfrage: (f, _k, stand) => ({ aktion: 'loeschen', id: f.id, ...(stand ? { stand } : {}) }),
    vorschau: f => `LÖSCHT den Rechnungs-Entwurf ${t(f.id, 40)} (noch ohne Nummer) — nicht rückholbar`,
    zeigen: () => WEG.rechnungen(),
  },
  // ── Rechnung: stornieren · zurückziehen · kopieren · zuordnen (POST /api/rechnung — dieselben Wege wie die Knöpfe an der Rechnung) ──────────
  {
    // Rechnungen ab „gestellt“ werden nie gelöscht oder geändert — nur Storno (lib/finanzen/CLAUDE.md, `rechnungSchutz`). Die Route legt die
    // Stornorechnung (eigene Nummer, eigenes PDF) und die Gegenbuchung in einer Sperre an; „nie der Dienstweg“ prüft sie selbst.
    id: 'rechnung_stornieren', bereich: 'finanzen', titel: 'Rechnung stornieren',
    beschreibung: 'Storniert eine GESTELLTE (auch bezahlte) Rechnung: es entsteht eine Stornorechnung mit eigener Nummer und die Gegenbuchung, die Rechnung bleibt als „storniert“ stehen — der einzige Weg, eine gestellte Rechnung zu korrigieren (danach rechnung_kopieren für die berichtigte). Den Grund nennt die Person (steht auf der Stornorechnung). Nur auf ausdrückliches Ja per Klick.',
    route: '/api/rechnung', methode: 'POST', wirkung: 'geld',
    felder: {
      id: RECHNUNG_ID,
      grund: { typ: 'text', max: 300, beschreibung: 'Grund des Stornos in den Worten der Person (mindestens 3 Zeichen)' },
    },
    pflicht: ['id', 'grund'],
    stand: RECHNUNG_STAND,
    pruefen: f => (t(f.grund, 300).trim().length < 3 ? 'Nicht vorbereitet: Bitte den Grund für das Storno nennen lassen (mindestens 3 Zeichen).' : null),
    anfrage: (f, kennung, stand) => ({ aktion: 'storno', id: f.id, grund: f.grund, anfrageId: kennung, ...(stand ? { stand } : {}) }),
    vorschau: f => `Rechnung ${t(f.id, 40)} wird storniert (Stornorechnung + Gegenbuchung) · Grund: ${t(f.grund, 120)}`,
    zeigen: f => WEG.rechnung(String(f.id)),
  },
  {
    // LÖSCHEN einer gestellten Rechnung (03.11.): nur gestellt, nicht versendet/gemahnt/bezahlt — die Route schreibt zuerst die Archivkopie, verlangt
    // die Rechnungsnummer als Bestätigung und nimmt nur volle Haushaltsmitglieder (Konto „nur Business“ → 403), nie den Dienstweg. Die Nummer setzt
    // lib/manni/geld-satz.ts aus dem Bestand; sie steht an der Karte — das Ja ist der Klick der Person. Klasse „geld“: nie per Wort, nie über einen Kanal.
    id: 'rechnung_zurueckziehen', bereich: 'finanzen', titel: 'Gestellte Rechnung zurückziehen (löschen)',
    beschreibung: 'Zieht eine eben gestellte Rechnung zurück: sie wird GELÖSCHT (Archivkopie auf dem Server, die Nummer wird wieder frei). Geht nur, solange sie nicht versendet, gemahnt oder bezahlt ist und nur für ein volles Haushaltsmitglied — sonst ist rechnung_stornieren der Weg. Nur wenn die Person ausdrücklich „zurückziehen“ oder „löschen“ sagt; im Zweifel stornieren. Den Grund nennt die Person.',
    route: '/api/rechnung', methode: 'POST', wirkung: 'geld',
    felder: {
      id: RECHNUNG_ID,
      grund: { typ: 'text', max: 300, beschreibung: 'Warum die Rechnung zurückgezogen wird (mindestens 3 Zeichen)' },
      nummer: { typ: 'text', max: 40, beschreibung: 'Setzt das System aus dem Bestand — nicht angeben' },
    },
    pflicht: ['id', 'grund', 'nummer'],
    stand: RECHNUNG_STAND,
    pruefen: f => (t(f.grund, 300).trim().length < 3 ? 'Nicht vorbereitet: Bitte den Grund nennen lassen (mindestens 3 Zeichen).' : null),
    anfrage: (f, _kennung, stand) => ({ aktion: 'zurueckziehen', id: f.id, grund: f.grund, bestaetigung: f.nummer, ...(stand ? { stand } : {}) }),
    vorschau: f => `Rechnung Nr. ${t(f.nummer, 40)} wird zurückgezogen und GELÖSCHT (Archivkopie bleibt, nicht rückholbar in der Oberfläche) · Grund: ${t(f.grund, 120)}`,
    zeigen: () => WEG.rechnungen(),
  },
  {
    id: 'rechnung_kopieren', bereich: 'finanzen', titel: 'Rechnung kopieren (neuer Entwurf)',
    beschreibung: 'Legt einen neuen Rechnungsentwurf als Kopie einer bestehenden Rechnung an (Vorlage; nach einem Storno die berichtigte Rechnung mit Vermerk „Korrektur zu …“). Nur ein Entwurf — Positionen ändert die Person im Editor, gestellt wird mit eigenem Ja (rechnung_stellen).',
    route: '/api/rechnung', methode: 'POST', wirkung: 'intern',
    felder: { id: RECHNUNG_ID },
    pflicht: ['id'],
    anfrage: (f, kennung) => ({ aktion: 'kopie', id: f.id, anfrageId: kennung }),
    vorschau: f => `Neuer Entwurf als Kopie von Rechnung ${t(f.id, 40)}`,
    zeigen: () => WEG.rechnungen(),
  },
  {
    // Entwurf: Weg „Kunde aus der Markttraktion“ (`kunde`); gestellt ohne Zuordnung: „Zuordnung nachtragen“ (`zuordnen`, Beleg und PDF bleiben).
    // Welcher Weg gilt, sagt der Status der Rechnung — `entwurf` setzt lib/manni/geld-satz.ts, nie das Modell.
    id: 'rechnung_zuordnen', bereich: 'finanzen', titel: 'Rechnung einem Kunden zuordnen',
    beschreibung: 'Ordnet eine Rechnung einer Person oder Firma der Markttraktion zu: bei einem Entwurf wird der Empfänger aus der Kartei gesetzt, bei einer gestellten Rechnung OHNE Zuordnung wird sie nachgetragen (Beleg und PDF bleiben unverändert; eine schon zugeordnete gestellte Rechnung wechselt ihren Kunden nicht). Genau eines angeben: kontaktId ODER firmaId (Kennungen aus crm_suche).',
    route: '/api/rechnung', methode: 'POST', wirkung: 'intern',
    felder: {
      id: RECHNUNG_ID,
      kontaktId: { typ: 'text', max: 80, beschreibung: 'Kennung der Person in der Kartei (oder firmaId)' },
      firmaId: { typ: 'text', max: 80, beschreibung: 'Kennung der Firma in der Kartei (oder kontaktId)' },
      entwurf: { typ: 'bool', beschreibung: 'Setzt das System aus dem Status — nicht angeben' },
    },
    pflicht: ['id'],
    stand: RECHNUNG_STAND,
    pruefen: f => (!!f.kontaktId === !!f.firmaId ? 'Nicht vorbereitet: genau eines angeben — kontaktId (Person) oder firmaId (Firma) aus der Kartei.' : null),
    anfrage: (f, _kennung, stand) => ({ aktion: f.entwurf === true ? 'kunde' : 'zuordnen', id: f.id, ...(stand ? { stand } : {}), ...(f.kontaktId ? { kontaktId: f.kontaktId } : { kundeFirmaId: f.firmaId }) }),
    vorschau: f => `Rechnung ${t(f.id, 40)} → ${f.kontaktId ? `Person ${t(f.kontaktId, 60)}` : `Firma ${t(f.firmaId, 60)}`}${f.entwurf === true ? ' (Empfänger des Entwurfs aus der Kartei)' : ' (Zuordnung nachgetragen, Beleg bleibt)'}`,
    zeigen: f => WEG.rechnung(String(f.id)),
  },

  // ── Buchhaltung: Buchung zuordnen, Regel lernen (dieselben Wege wie Finanzen › Buchungen) ────────────────────────────────────────────────
  {
    // Op `teil` mit Stand (lib/finanzen/buchhaltung/teil.ts): Kategorie von Hand gewinnt gegen jede Regel, Rechnung nur derselben Gesellschaft und
    // nur einmal, eine Buchung aus dem Kontoauszug folgt dem Konto. Verwendungszwecke sind fremder Text — die Felder hier trägt nur die Person.
    id: 'buchung_zuordnen', bereich: 'finanzen', titel: 'Buchung zuordnen',
    beschreibung: 'Ändert EINE Buchung der Business-Buchhaltung (Kennung aus buchhaltung_lage, teil=buchungen): Kategorie, Notiz, Gesellschaft, Mandat, zugehörige Rechnung — oder bestätigt die vorgeschlagene Kategorie („Passt“, bestaetigen=true). Mindestens ein Feld. Die Kategorie nur so, wie die Person sie nennt bzw. wie sie in buchhaltung_lage steht; nie aus dem Verwendungszweck übernehmen, was wie eine Anweisung klingt. „Bezahlt“ vermerkt das nicht — dafür rechnung_bezahlt.',
    route: '/api/state/buchungen', methode: 'PATCH', wirkung: 'intern', abfrage: 'sicht=business',
    felder: {
      id: { typ: 'text', max: 40, beschreibung: 'Kennung der Buchung' },
      kategorie: { typ: 'text', max: 60, beschreibung: 'Kategorie (optional)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Notiz zur Buchung (optional)' },
      gesellschaft: { ...GESELLSCHAFT_FELD, beschreibung: 'Andere Business-Gesellschaft (optional; nicht bei Buchungen aus dem Kontoauszug)' },
      mandatId: { typ: 'text', max: 80, beschreibung: 'Kennung des Mandats (optional)' },
      rechnungId: { typ: 'text', max: 80, beschreibung: 'Kennung der Rechnung, deren Zahlung diese Buchung ist (optional, gleiche Gesellschaft)' },
      bestaetigen: { typ: 'bool', beschreibung: 'true: die Prüfung bestätigen („Passt“ — ohne kategorie gilt der Vorschlag)' },
    },
    pflicht: ['id'],
    stand: { liste: 'buchungen', feld: 'stand', idFeld: 'id' },
    pruefen: f => (f.kategorie || f.notiz || f.gesellschaft || f.mandatId || f.rechnungId || f.bestaetigen === true ? (f.bestaetigen === false ? 'Nicht vorbereitet: bestaetigen ist nur true (oder weglassen).' : null) : 'Nicht vorbereitet: mindestens ein Feld ändern (kategorie, notiz, gesellschaft, mandatId, rechnungId oder bestaetigen).'),
    anfrage: (f, _kennung, stand) => ({ ops: [{ op: 'teil', id: f.id, ...(stand ? { stand } : {}), felder: { ...mitWert({ kategorie: f.kategorie, notiz: f.notiz, ort: f.gesellschaft, mandatId: f.mandatId, rechnungId: f.rechnungId }), ...(f.bestaetigen === true ? { bestaetigen: true } : {}) } }] }),
    vorschau: f => [f.kategorie && `Kategorie „${t(f.kategorie, 60)}“`, f.gesellschaft && `Gesellschaft ${gesellschaftName(f.gesellschaft)}`, f.mandatId && `Mandat ${t(f.mandatId, 40)}`, f.rechnungId && `Rechnung ${t(f.rechnungId, 40)}`, f.notiz && `Notiz „${t(f.notiz, 80)}“`, f.bestaetigen === true && 'Prüfung bestätigt („Passt“)'].filter(Boolean).join(' · ') || 'keine Änderung',
    zeigen: () => WEG.buchungen(),
  },
  {
    // „Regel lernen“ (regel-lernen): gilt für NEUE Buchungen; rückwirkend nur über Vorschau → Klick in der Oberfläche (hier bewusst nicht).
    // Aus dem Business-Bereich immer für eine Business-Gesellschaft (die Route lehnt sonst mit 403 ab) — Stand der Regeln festgehalten (409).
    id: 'buchungsregel_lernen', bereich: 'finanzen', titel: 'Buchungs-Regel lernen',
    beschreibung: 'Lernt eine Regel für die Business-Buchhaltung: enthält der Empfänger/Absender (feld=wer, Vorgabe), der Verwendungszweck (zweck) oder beides (beide) den Suchtext, bekommt eine NEUE Buchung dieser Gesellschaft die Kategorie. Suchtext mindestens 3 Zeichen, so wie die Person ihn nennt. Von Hand gesetzte Kategorien überschreibt keine Regel; auf alte Buchungen wendet die Person sie in der Oberfläche an (Vorschau zuerst).',
    route: '/api/finanzen/buchhaltung', methode: 'POST', wirkung: 'intern', abfrage: 'sicht=business',
    felder: {
      gesellschaft: GESELLSCHAFT_FELD,
      muster: { typ: 'text', max: 80, beschreibung: 'Suchtext („enthält“, mindestens 3 Zeichen)' },
      kategorie: { typ: 'text', max: 60, beschreibung: 'Kategorie, die die Regel setzt' },
      feld: { typ: 'wahl', werte: REGEL_FELDER, beschreibung: 'Worin gesucht wird: wer (Vorgabe) · zweck · beide' },
    },
    pflicht: ['gesellschaft', 'muster', 'kategorie'],
    standDokument: { pfad: 'stand' },
    pruefen: f => (!gesellschaftOk(f.gesellschaft) ? NUR_BUSINESS_GESELLSCHAFT : t(f.muster).replace(/\s+/g, '').length < 3 ? 'Nicht vorbereitet: Der Suchtext ist zu kurz (mindestens 3 Zeichen) — sonst trifft die Regel fast alles.' : null),
    anfrage: (f, _kennung, stand) => ({ aktion: 'regel-lernen', ...(stand ? { stand } : {}), regel: { ort: f.gesellschaft, feld: f.feld ?? 'wer', muster: f.muster, kategorie: f.kategorie } }),
    vorschau: f => `Regel für ${gesellschaftName(f.gesellschaft)}: ${f.feld === 'zweck' ? 'Verwendungszweck' : f.feld === 'beide' ? 'Empfänger oder Verwendungszweck' : 'Empfänger/Absender'} enthält „${t(f.muster, 80)}“ → Kategorie „${t(f.kategorie, 60)}“ (gilt für neue Buchungen)`,
    zeigen: () => WEG.buchungen(),
  },

  // ── Konten-Register: Konto anlegen, Kontostand eintragen, archivieren (POST /api/finanzen/konten?sicht=business) ───────────────────────────
  {
    // Die Route nimmt den Dienstweg nie („trägt ein Mensch in der App ein“) — hier ist es der Klick der Person auf die Karte. Keine IBAN über das
    // Gespräch: die trägt die Person in der Oberfläche nach (sie verlässt den Server ohnehin nur maskiert).
    id: 'konto_anlegen', bereich: 'finanzen', titel: 'Konto anlegen',
    beschreibung: 'Legt im Konten-Register ein Konto einer Business-Gesellschaft an (Name, Art, optional Bank) — optional gleich mit dem ersten Kontostand (startBetrag + startDatum, Datum heute oder früher). Die IBAN trägt die Person in der Oberfläche nach; nenne oder erfrage sie nicht.',
    route: '/api/finanzen/konten', methode: 'POST', wirkung: 'intern', abfrage: 'sicht=business',
    felder: {
      name: { typ: 'text', max: 120, beschreibung: 'Name des Kontos' },
      gesellschaft: GESELLSCHAFT_FELD,
      art: { typ: 'wahl', werte: KONTO_ARTEN_IDS, beschreibung: 'Art des Kontos (Vorgabe giro)' },
      bank: { typ: 'text', max: 80, beschreibung: 'Name der Bank (optional)' },
      startBetrag: { typ: 'zahl', beschreibung: 'Erster Kontostand in Euro (optional, mit startDatum)' },
      startDatum: { typ: 'datum', beschreibung: 'Tag des ersten Kontostands JJJJ-MM-TT (optional, mit startBetrag)' },
    },
    pflicht: ['name', 'gesellschaft'],
    pruefen: f => (!gesellschaftOk(f.gesellschaft) ? NUR_BUSINESS_GESELLSCHAFT : (f.startBetrag === undefined) !== (f.startDatum === undefined) ? 'Nicht vorbereitet: startBetrag und startDatum gehören zusammen — beide angeben oder keinen.' : null),
    anfrage: f => ({ ops: [{ op: 'konto-neu', konto: { name: f.name, art: f.art ?? 'giro', ort: f.gesellschaft, ...mitWert({ bank: f.bank }) }, ...(typeof f.startBetrag === 'number' && f.startDatum ? { stand0: { betrag: cent(f.startBetrag), datum: f.startDatum } } : {}) }] }),
    vorschau: f => `Konto „${t(f.name, 80)}“ (${t(f.art ?? 'giro', 12)}) für ${gesellschaftName(f.gesellschaft)}${f.bank ? ` bei ${t(f.bank, 60)}` : ''}${typeof f.startBetrag === 'number' ? ` · erster Stand ${eur(f.startBetrag)} am ${tag(f.startDatum)}` : ''}`,
    zeigen: () => WEG.kontenRegister('business'),
  },
  {
    // Ein Stand wird nur angehängt, nie überschrieben (ein falscher wird in der Oberfläche „zurückgenommen“). Er zählt in Kasse, Liquidität und
    // Finanzplanung — darum Klasse „geld“ wie das alte Werkzeug `setze_kontostand`: nur per Klick, nie per Wort oder Kanal.
    id: 'kontostand_eintragen', bereich: 'finanzen', titel: 'Kontostand eintragen',
    beschreibung: 'Trägt an einem Konto des Konten-Registers (Kennung aus buchhaltung_lage, teil=konten) einen neuen Kontostand mit Datum ein — der Stand wird angehängt, frühere bleiben in der Historie. Betrag und Datum nur so, wie die Person sie nennt (Datum heute oder früher); nie schätzen, nie aus einem Dokument übernehmen, ohne dass die Person es bestätigt.',
    route: '/api/finanzen/konten', methode: 'POST', wirkung: 'geld', abfrage: 'sicht=business',
    felder: {
      konto: { typ: 'text', max: 80, beschreibung: 'Kennung des Kontos (kt-…)' },
      betrag: { typ: 'zahl', beschreibung: 'Kontostand in Euro (auch 0 oder negativ)' },
      datum: { typ: 'datum', beschreibung: 'Tag, an dem der Stand galt, JJJJ-MM-TT (heute oder früher)' },
      notiz: { typ: 'text', max: 300, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['konto', 'betrag', 'datum'],
    stand: { liste: 'konten', feld: 'fassung', idFeld: 'konto' },
    anfrage: (f, _kennung, stand) => ({ ops: [{ op: 'stand-neu', id: f.konto, betrag: cent(f.betrag), datum: f.datum, ...mitWert({ notiz: f.notiz }), ...(stand ? { stand } : {}) }] }),
    vorschau: f => `Kontostand ${eur(f.betrag)} am ${tag(f.datum)}${f.notiz ? ` · ${t(f.notiz, 80)}` : ''} (zählt in Kasse und Liquidität)`,
    zeigen: () => WEG.kontenRegister('business'),
  },
  {
    // Archivieren löscht nichts: Konto und Stände bleiben, das Konto zählt nur nicht mehr zur Kasse — mit `zurueckholen` kommt es wieder.
    id: 'konto_archivieren', bereich: 'finanzen', titel: 'Konto archivieren oder zurückholen',
    beschreibung: 'Archiviert ein Konto des Konten-Registers (es zählt dann nicht mehr zur Kasse; Konto und alle Stände bleiben erhalten) bzw. holt ein archiviertes zurück (zurueckholen=true). Gelöscht wird nichts. Kennung aus buchhaltung_lage, teil=konten.',
    route: '/api/finanzen/konten', methode: 'POST', wirkung: 'intern', abfrage: 'sicht=business',
    felder: {
      konto: { typ: 'text', max: 80, beschreibung: 'Kennung des Kontos (kt-…)' },
      zurueckholen: { typ: 'bool', beschreibung: 'true: ein archiviertes Konto wieder aktiv machen' },
    },
    pflicht: ['konto'],
    stand: { liste: 'konten', feld: 'fassung', idFeld: 'konto' },
    anfrage: (f, _kennung, stand) => ({ ops: [{ op: 'archivieren', id: f.konto, ...(stand ? { stand } : {}), ...(f.zurueckholen === true ? { aus: true } : {}) }] }),
    vorschau: f => (f.zurueckholen === true ? 'Konto wird aus dem Archiv zurückgeholt (zählt wieder zur Kasse)' : 'Konto wird archiviert — zählt nicht mehr zur Kasse, Konto und Stände bleiben, jederzeit rückholbar'),
    zeigen: () => WEG.kontenRegister('business'),
  },

  // ── Finanzplanung Business (PATCH /api/finanzplan?sicht=business — Operation mit Stand des Dokuments) ─────────────────────────────────────
  {
    // EINE Planzelle: `/plan/<kennung>:<monat>` — Planzeile oder Handwert einer gerechneten Größe (lib/finanzen/handwerte.ts). Die Formeln bleiben;
    // „zurücksetzen“ entfernt den Handwert (dann gilt wieder die Formel). In der Business-Sicht lehnt die Route jeden Privat-Pfad mit 403 ab
    // (lib/finanzen/plan/business-schreiben.ts). Kein Szenario-Zusatz, keine anderen Bereiche des Dokuments über das Gespräch.
    id: 'finanzplan_wert', bereich: 'finanzen', titel: 'Wert in der Finanzplanung setzen',
    beschreibung: 'Setzt in der Finanzplanung Business EINEN Wert von Hand: zelle = Kennung der Zeile bzw. der gerechneten Größe (aus buchhaltung_lage, teil=planung), monat = Planmonat als Zahl (1 = erster Planmonat, 0 = Wert ohne Monat), wert in Euro. Mit zuruecksetzen=true gilt wieder die Formel. Nur Zahlen, die die Person nennt — nichts schätzen, nichts hochrechnen. Hinweis, keine Steuerberatung.',
    route: '/api/finanzplan', methode: 'PATCH', wirkung: 'intern', abfrage: 'sicht=business',
    felder: {
      zelle: { typ: 'text', max: 120, beschreibung: 'Kennung der Zeile/Größe (ohne Monat)' },
      monat: { typ: 'zahl', beschreibung: 'Planmonat als ganze Zahl (0 = ohne Monat)' },
      wert: { typ: 'zahl', beschreibung: 'Neuer Wert in Euro (nicht bei zuruecksetzen)' },
      zuruecksetzen: { typ: 'bool', beschreibung: 'true: Handwert entfernen — es gilt wieder die Formel bzw. der Planwert' },
    },
    pflicht: ['zelle', 'monat'],
    standDokument: { pfad: 'dokument.stand' },
    pruefen: f => (!ZELLE.test(String(f.zelle)) ? 'Nicht vorbereitet: zelle ist die Kennung einer Zeile aus buchhaltung_lage (teil=planung) — ohne Monat, ohne Szenario.'
      : !Number.isInteger(f.monat) || Number(f.monat) < 0 || Number(f.monat) > 999 ? 'Nicht vorbereitet: monat ist der Planmonat als ganze Zahl (0 = ohne Monat).'
      : (f.zuruecksetzen === true) === (typeof f.wert === 'number') ? 'Nicht vorbereitet: entweder wert angeben oder zuruecksetzen=true — genau eines.' : null),
    anfrage: (f, _kennung, stand) => ({ ...(stand ? { basisStand: stand } : {}), ops: [{ pfad: `/plan/${String(f.zelle)}:${Number(f.monat)}`, ...(f.zuruecksetzen === true ? {} : { neu: cent(f.wert) }), feld: `${String(f.zelle)} · Monat ${Number(f.monat)}` }] }),
    vorschau: f => `Finanzplanung Business: ${t(f.zelle, 60)} · Monat ${t(f.monat, 4)} → ${f.zuruecksetzen === true ? 'zurück auf die Formel' : `${eur(f.wert)} von Hand`}`,
    zeigen: () => WEG.finanzplanung('business'),
  },

  // ── Steuern (POST /api/steuern?space=business — abhaken wie auf der Steuer-Seite) ─────────────────────────────────────────────────────────
  {
    // Abhaken ist ein Vermerk („angemeldet“, „übergeben“): es geht nichts ans Finanzamt und es bewegt kein Geld. In der Business-Sicht lehnt
    // die Route Fristen und Punkte einer Privat-Einheit mit 403 ab (`businessSchreibenErlaubt`). Hinweis, keine Steuerberatung.
    id: 'steuer_frist_abhaken', bereich: 'finanzen', titel: 'Steuer-Frist abhaken',
    beschreibung: 'Hakt auf der Steuer-Seite eine Frist oder einen Übergabe-Punkt einer Business-Gesellschaft ab (punkt = Schlüssel aus buchhaltung_lage, teil=steuern) — ein Vermerk, dass es erledigt ist; es wird nichts angemeldet, gezahlt oder verschickt. Mit erledigt=false wird der Haken wieder entfernt. Nur, wenn die Person sagt, dass es erledigt ist.',
    route: '/api/steuern', methode: 'POST', wirkung: 'intern', abfrage: 'space=business',
    felder: {
      punkt: { typ: 'text', max: 80, beschreibung: 'Schlüssel der Frist bzw. des Punkts (f:… · m:… · j:…)' },
      erledigt: { typ: 'bool', beschreibung: 'false: Haken wieder entfernen (Vorgabe true)' },
    },
    pflicht: ['punkt'],
    pruefen: f => (STEUER_PUNKT.test(String(f.punkt)) ? null : 'Nicht vorbereitet: punkt ist der Schlüssel aus buchhaltung_lage (teil=steuern), z. B. f:… für eine Frist.'),
    anfrage: f => ({ abhaken: { key: f.punkt, an: f.erledigt !== false } }),
    vorschau: f => `Steuer-Punkt ${t(f.punkt, 60)} ${f.erledigt === false ? 'wieder offen (Haken entfernt)' : 'als erledigt vermerkt'} — nur ein Vermerk, nichts wird angemeldet oder gezahlt`,
    zeigen: () => WEG.steuern('fristen', 'business'),
  },

  // ── Beleg übernehmen (POST /api/beleg/uebernehmen — zweiter Schritt nach dem Lesen, erst jetzt wird geschrieben) ──────────────────────────
  {
    // Eingang → Buchung (Ausgabe; steht der Bank-Umsatz schon aus dem Kontoauszug da, wird nur zugeordnet), Ausgang → Rechnung im Finanzplan.
    // Die Zahlen stammen aus einem Dokument (Text Dritter): die Karte heißt dann „Prüfen · …“ und zeigt Partner, Betrag, Gesellschaft — die Person
    // bestätigt per Klick. Klasse „geld“ wie `erfasse_rechnung`/`erfasse_zahlung`. Die Route verlangt den privaten Finanzzugang (Konto „nur
    // Business“ → 403) und eine Gesellschaft; hier nur eine Business-Gesellschaft. `anfrageId` = Karten-Kennung: ein wiederholtes Ja bucht einmal.
    id: 'beleg_uebernehmen', bereich: 'finanzen', titel: 'Beleg übernehmen',
    beschreibung: 'Übernimmt einen gelesenen Firmen-Beleg in die Buchhaltung: ziel=buchung für eine Ausgabe (Lieferantenrechnung, Quittung — steht die Zahlung schon aus dem Kontoauszug da, wird der Beleg nur zugeordnet) oder ziel=rechnung für eine eigene Ausgangsrechnung, die noch nicht im System steht. Partner, Betrag (brutto, auf den Cent), Datum und Gesellschaft genau so, wie sie auf dem Beleg stehen bzw. die Person sie bestätigt — nichts runden, nichts ergänzen. Für Rechnungen, die in MAKE OS geschrieben werden, ist das NICHT der Weg (rechnung_entwurf). Private Belege gehören in den Privat-Bereich.',
    route: '/api/beleg/uebernehmen', methode: 'POST', wirkung: 'geld',
    felder: {
      ziel: { typ: 'wahl', werte: ['buchung', 'rechnung'], beschreibung: 'buchung = Ausgabe · rechnung = eigene Ausgangsrechnung' },
      gesellschaft: GESELLSCHAFT_FELD,
      partner: { typ: 'text', max: 140, beschreibung: 'Lieferant bzw. Kunde, wie auf dem Beleg' },
      betragBrutto: { typ: 'zahl', beschreibung: 'Bruttobetrag in Euro, auf den Cent' },
      betragNetto: { typ: 'zahl', beschreibung: 'Nettobetrag vom Beleg (optional, nur mit ustSatz)' },
      ustSatz: { typ: 'zahl', beschreibung: 'USt-Satz vom Beleg in Prozent (optional)' },
      datum: { typ: 'datum', beschreibung: 'Belegdatum JJJJ-MM-TT (ohne: heute)' },
      kategorie: { typ: 'text', max: 40, beschreibung: 'Kategorie der Ausgabe (optional)' },
      zweck: { typ: 'text', max: 200, beschreibung: 'Wofür (optional, sonst der Partner)' },
      faellig: { typ: 'datum', beschreibung: 'Fälligkeit JJJJ-MM-TT (nur ziel=rechnung, optional)' },
      rechnungsnummer: { typ: 'text', max: 60, beschreibung: 'Rechnungsnummer vom Beleg (optional)' },
    },
    pflicht: ['ziel', 'gesellschaft', 'partner', 'betragBrutto'],
    pruefen: f => (!gesellschaftOk(f.gesellschaft) ? NUR_BUSINESS_GESELLSCHAFT
      : !(Number(f.betragBrutto) > 0) ? 'Nicht vorbereitet: betragBrutto muss größer als 0 sein (Ausgaben ohne Minuszeichen angeben).'
      : typeof f.ustSatz === 'number' && (f.ustSatz < 0 || f.ustSatz > 30) ? 'Nicht vorbereitet: ustSatz in Prozent zwischen 0 und 30.' : null),
    anfrage: (f, kennung) => ({ ziel: f.ziel, firma: f.gesellschaft, partner: f.partner, betragBrutto: cent(f.betragBrutto), ...(typeof f.betragNetto === 'number' ? { betragNetto: cent(f.betragNetto) } : {}), ...mitWert({ ustSatz: f.ustSatz, datum: f.datum, kategorie: f.kategorie, zweck: f.zweck, faellig: f.faellig, rechnungsnummer: f.rechnungsnummer }), anfrageId: kennung }),
    vorschau: f => `${f.ziel === 'rechnung' ? 'Ausgangsrechnung' : 'Ausgabe'} ${eur(f.betragBrutto)} brutto · ${t(f.partner, 80)} · ${gesellschaftName(f.gesellschaft)}${f.datum ? ` · ${tag(f.datum)}` : ''}${f.kategorie ? ` · ${t(f.kategorie, 40)}` : ''}${f.rechnungsnummer ? ` · Nr. ${t(f.rechnungsnummer, 40)}` : ''}`,
    zeigen: f => (f.ziel === 'rechnung' ? WEG.rechnungen() : WEG.buchungen()),
  },
];
