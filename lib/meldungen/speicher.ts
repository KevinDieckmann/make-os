// ─── Meldungen (Glocke) — Speicher je Person (28.09. abends, Paket B2) ────────
// Bestand `meldungen--<person>` über local-db (verschlüsselt wie jeder Bestand, eine Sperre je
// Schreibvorgang). Die Regeln (Entdoppeln, Grenze ohne Verlust ungelesener, fällig/überfällig)
// stehen rein in ./regeln.ts. Fällig/überfällig werden beim Lesen aus dem Aufgaben-Bestand
// `tasks` abgeleitet (nur lesen) — es gibt keinen Dauerlauf, der Meldungen schreibt.
//
// Telegram (Kevin/Malin 28.09.: „mitdenken, kommt später“): Einstellung `einstellungen.telegram`
// je Person, standardmäßig aus. Der einzige Ort, an dem später versendet wird, ist
// `telegramHaken` unten — heute versendet er NICHTS.

import { merken } from '@/lib/store/memo';
import { randomBytes } from 'crypto';
import { loadJson, updateJson, speicherStand } from '@/lib/store/local-db';
import { personImHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { wandzeit, ausWandzeit, tagVon } from '@/lib/kalender/zeit';
import { WEG } from '@/lib/wege';
import type { MeldungEingabe } from './melden';
import { ruhtInRuhezeit, ruheBisFuer, ruheSaeubern } from './ruhe';
import {
  MELDUNGEN_MAX, PERSON_OK, bestandSaeubern, buchungenErledigen, eintragAus, einfuegen, faelligAbleiten, geburtstagAbleiten, anstehendAbleiten, gelesenSetzen, pruefeEingabe, sichtBauen,
  routinenAbleiten, formularLinksAbleiten, type BuchungenLage, type GelesenAuswahl, type Meldung, type MeldungenBestand, type MeldungenSicht, type AnstehendFuerGlocke, type RoutineFuerGlocke,
} from './regeln';
import { lebendAus, verweisLebt } from '@/lib/kalender/bezug';
import { anstehendLesen, anstehendStand } from '@/lib/heute/anstehend-server';
import { ladeAufgabenSicht, firmenAkteAusgeblendetFuer } from '@/lib/aufgaben/sicht';
import { istFirmenAkteAufgabe } from '@/lib/aufgaben/firmenakte-sicht';
import { geburtstageIm } from '@/lib/kalender/quellen-geburtstage-server';
import { haushaltFuer } from '@/lib/finanzen/haushalt/zugriff';
import { familieName } from '@/lib/familie/speicher';
import type { Geburtstag } from '@/lib/kalender/geburtstag';
import { tagPlus } from '@/lib/kalender/zeit';
import { ladeBuchungBestand, buchungHaushalt } from '@/lib/kalender/buchung-speicher';
import { OFFEN } from '@/lib/kalender/buchung';
import { businessFreiJetzt, eigenerRahmenName } from '@/lib/arbeitsrahmen/server';
import { spaceVonAufgabe } from '@/lib/make-one/space-regeln';
import { businessFreiIdsAufloesen, businessFreiSammeln, hinweiseIdsAufloesen, istBusinessMeldung, meldungBereich, type BusinessFreiLage } from './regeln';
import { hinweisEinordnen, hinweisEinstellungAendern, type HinweisArt } from './hinweis-budget';
import { aufgabenNurBereich } from '@/lib/aufgaben/bereich-sicht';
import { anstehendFuerSpace, type Anstehend } from '@/lib/heute/anstehend';
import { speicherFuer } from '@/lib/manni/raum';
import { personStandSaeubern, routinenPersonName } from '@/lib/planung/routinen-person';
import type { Routine } from '@/lib/planung/typen';

/** Speichername je Person — für alle Konten gleich gebaut (auch „kevin“), nie im Code mit Daten. */
export function meldungenSpeicher(person: string): string {
  if (!PERSON_OK.test(person)) throw new Error('[meldungen] Person ungültig');
  return `meldungen--${person}`;
}

/** Heutiger Tag in Europe/Berlin — unabhängig von der Zeitzone der Maschine (auf dem Server gleich `localDay`, TZ=Europe/Berlin). */
export function heuteBerlin(jetzt: Date = new Date()): string {
  return tagVon(wandzeit(jetzt));
}
/** Berliner Tag eines ISO-Zeitstempels. */
const tagVonIso = (iso: string) => tagVon(wandzeit(new Date(iso)));

/**
 * Haken für den Telegram-Kanal. HEUTE: tut nichts, versendet nichts.
 * SPÄTER (eigenes Paket, mit Kevins Wort): hier `sendeAnPerson(person, text)` aus
 * `@/lib/telegram` aufrufen — nur wenn `einstellungen.telegram` an ist, nie im Seitenpfad
 * blockierend, Titel ohne vertrauliche Werte (steht schon so in der Schnittstelle).
 */
export async function telegramHaken(_person: string, _meldung: Meldung): Promise<void> {
  // TELEGRAM-HAKEN (vorgesehen, aus): await sendeAnPerson(_person, telegramText(_meldung)) — kommt später.
}

/**
 * Haken für Web-Push aufs Handy (18.12., Vision Control als Handy-App) — der EINE Ort, an dem eine Meldung einen Push auslöst.
 * Nur Arten aus `PUSH_ARTEN` (Freigabe wartet, Bericht liegt bereit, Prozess braucht dich), immer der feste neutrale Satz aus
 * lib/push/regeln.ts (nie Titel, Link oder Absender der Meldung), nur an Geräte, auf denen die Person Push selbst eingeschaltet hat.
 * Ohne VAPID-Schlüssel in der Umgebung geschieht nichts (kein Modul geladen, kein Bestand gelesen). Wirft nie.
 */
export async function pushHaken(person: string, meldung: Pick<Meldung, 'art' | 'bezug' | 'freiBis' | 'ruheBis'>): Promise<void> {
  if (!process.env.MAKE_OS_PUSH_PUBLIC || !process.env.MAKE_OS_PUSH_PRIVATE) return;
  try {
    const { pushFuerMeldung } = await import('@/lib/push/regeln');
    const n = pushFuerMeldung(meldung);
    if (!n) return;
    const { pushAnPerson } = await import('@/lib/push/senden');
    await pushAnPerson(person, n);
  } catch { /* ein Push darf nie einen Schreibweg stören */ }
}

/**
 * Der Text für Telegram (Datenschutz, 03.10., netz-recht): ein Messenger-Dienst bekommt keine Namen von Veranstaltungs-Kontakten. Für die
 * Arten `netzwerken` („X hat dir <Person> zugeteilt …“, „Termin mit <Person> …“) und `danke` nur der neutrale Satz — Namen, Firmen, Events und
 * Termin-Einzelheiten stehen dann nur in MAKE OS. Alle anderen Arten: der Titel wie bisher (er trägt nie vertrauliche Werte).
 */
export function telegramText(m: Pick<Meldung, 'art' | 'titel'> & Partial<Pick<Meldung, 'bezug'>>): string {
  if (m.art === 'netzwerken') return 'Neue Person zugeteilt — Details in MAKE OS';
  // DSGVO-Prüfung 04.10.: auch „fällig/überfällig“ der Vertrags-Erinnerung (Aufgabe `vte-…`) nennt Vertrag und Gesellschaft nicht.
  if (m.bezug?.art === 'aufgabe' && m.bezug.id.startsWith('vte-')) return 'Eine Vertragsfrist naht — Details in MAKE OS';
  // Unternehmen › Schild (10.10.): Erinnerungen (`usp-`, `usd-`, `usm-`, `usr-`; Glocke mit der vorhandenen Art „vertrag“ — eine neue Art bräche den
  // Rückweg: die alte Glocke kennt sie nicht) und ihre Fälligkeit nennen weder Gesellschaft noch Pflicht.
  if (m.bezug?.art === 'aufgabe' && /^us[pdmr]-/.test(m.bezug.id)) return 'Eine Unternehmens-Pflicht naht — Details in MAKE OS';
  // Head of Recht (10.10.): Recht-Check, Risikorunde, Vertrags-Checkliste (Glocke Art „vertrag“, Bezug `rck-…` = Kennung des Laufs, keine Aufgabe) und
  // die Aufgaben aus dem Check (`rcw-…`) nennen weder Gesellschaft noch Pflicht noch Vertrag.
  if (m.bezug?.art === 'aufgabe' && /^rc[kw]-/.test(m.bezug.id)) return 'Der Head of Recht hat etwas vorbereitet — Details in MAKE OS';
  // Kennzahl-Wächter (25.12.): nie Kennzahl, Wert oder Schwelle auf einen Messenger (gleicher Satz wie `WAECHTER_TELEGRAM` in lib/manni/waechter.ts — Wächter-Test).
  if (m.bezug?.art === 'waechter') return 'Ein Wächter hat angeschlagen — Details in MAKE OS';
  if (m.art === 'sicherheit') return 'Am Zugang wurde etwas geändert — Details in MAKE OS';
  if (m.art === 'vertrag') return 'Eine Vertragsfrist naht — Details in MAKE OS';
  if (m.art === 'verbindung') return 'Eine Verbindung braucht eine neue Anmeldung — Details in MAKE OS';
  // Agenten-Bereich (09.10.): nie Inhalte eines Laufs auf einen Messenger — nur, dass etwas bereitliegt.
  if (m.art === 'agenten') return 'Ein Agenten-Ergebnis liegt bereit — Details in MAKE OS';
  // Paket 4c: nie Bild- oder Albumnamen auf einen Messenger.
  if (m.art === 'medien') return 'Bei Fotos & Videos wartet etwas auf dich — Details in MAKE OS';
  // Produkte (10.10.): Report fällig / nächste Stufe — nie Kunde oder Paket auf einen Messenger.
  // Brevo Paket C (13.11.): ein gewonnener Deal wartet auf „Projekt starten“ — nie Firma, Deal oder Betrag auf einen Messenger.
  if (m.art === 'produkte' && /^Ein Deal in Brevo ist gewonnen/.test(m.titel)) return 'Ein neuer Kunde wartet auf „Projekt starten“ — Details in MAKE OS';
  if (m.art === 'produkte') return 'Bei Produkte & Mandate wartet ein Vorschlag — Details in MAKE OS';
  // Prozesse (21.10., C1): nie Prozess-, Kunden- oder Personennamen auf einen Messenger.
  // Manni von selbst (14.12.): die Morgen-Runde „Was hängt“ — nie Titel, Kunden oder Zahlen auf einen Messenger.
  if (m.art === 'prozess' && m.bezug?.id === 'manni-runde') return 'Manni hat etwas für dich bereit — Details in MAKE OS';
  // Vertriebs-Assistenten (23.12., lib/manni/vertrieb-assist-server.ts): hängende Deals (`vd-`), eingeschlafene Leads (`vk-`), Montagsbericht (`vm-`) — nie Deal, Kunde oder Zahl.
  if (m.art === 'prozess' && /^v[dkm]-/.test(m.bezug?.id ?? '')) return 'Im Vertrieb wartet etwas auf dich — Details in MAKE OS';
  if (m.art === 'prozess') return 'Ein Prozess braucht dich — Details in MAKE OS';
  // Formulare (25.10.): nie Firma, Nummer oder Vertriebler auf einen Messenger.
  // Bausteine (31.10.): eine Bestellung der Website wartet — nie Firma, Baustein oder Betrag auf einen Messenger (Glocke mit der vorhandenen Art „angebot“).
  if (m.art === 'angebot' && /^Neue Baustein-Bestellung/.test(m.titel)) return 'Eine Bestellung wartet auf Freigabe — Details in MAKE OS';
  if (m.art === 'angebot') return 'Ein angefordertes Angebot ist raus bzw. wartet auf Freigabe — Details in MAKE OS';
  // Team-Konten (14.11.): eine Eingabe eines Team-Kontos braucht die Inhaberin bzw. den Inhaber — nie Namen, Firma oder Betrag auf einen Messenger.
  if (m.art === 'team') return 'Eine Team-Eingabe braucht dich — Details in MAKE OS';
  if (m.art === 'danke') return 'Danke-Mails bereit — Details in MAKE OS';
  // Kundengewinnung (02.11.): Mail-Stapel, Druckliste, Funde — nie Kampagne, Betrieb oder Zahl auf einen Messenger.
  if (m.art === 'kampagne') return 'In der Kundengewinnung wartet etwas auf dich — Details in MAKE OS';
  // Schlaf-Hilfe (09.10.): Gesundheit nie im Wortlaut auf einen Messenger.
  if (m.art === 'gesundheit') return 'Ein Gesundheits-Hinweis wartet — Details in MAKE OS';
  // Paar-Funktionen (27.11.): nie Inhalt oder Name aus der Partnerschaft auf einen Messenger.
  if (m.art === 'warteliste') return 'Neue Anfrage auf der Warteliste — Details in MAKE OS';
  if (m.art === 'familie') return 'Etwas aus Familie & Partnerschaft wartet — Details in MAKE OS';
  // Routinen 2 (10.10.): nie der Name einer Routine auf einen Messenger (oft Gesundheit).
  if (m.art === 'routine') return 'Eine Routine steht an — Details in MAKE OS';
  return m.titel;
}

/**
 * Meldung aus der Firmen-Akte (12.10.)? Art „vertrag“ (Schild, Vertrags-Erinnerung, Head of Recht, Beschluss-Buch) oder Bezug auf eine ihrer
 * Aufgaben (lib/aufgaben/firmenakte-sicht.ts). Rein.
 */
const ausFirmenAkte = (m: { art: string; bezug?: { art: string; id: string } }): boolean =>
  m.art === 'vertrag' || (m.bezug?.art === 'aufgabe' && istFirmenAkteAufgabe({ id: m.bezug.id }));

/**
 * Gespeicherte Meldungen aus der Firmen-Akte nur für Personen mit Zugang zu ihr (12.10., `rechtZugangFuer`) — Altbestand vor dem 11.10. ging an
 * jedes Konto des Haushalts. Nur Lese-Filter, der Bestand bleibt. Unlesbar → ausblenden.
 */
async function akteFilterFuer(person: string): Promise<(b: MeldungenBestand) => MeldungenBestand> {
  const ohne = await firmenAkteAusgeblendetFuer(person).catch(() => true);
  return b => (ohne && b.eintraege.some(ausFirmenAkte) ? { ...b, eintraege: b.eintraege.filter(e => !ausFirmenAkte(e)) } : b);
}

/** Eine Meldung ablegen. Wirft nie nach außen weiter als bis `melde()`; Grund bei Ablehnung. */
export async function meldungAblegen(m: MeldungEingabe, jetzt: Date = new Date()): Promise<{ ok: boolean; grund?: string }> {
  const p = pruefeEingabe(m);
  if (!p.ok) return p;
  // Nur an Personen im Haushalt des Inhabers — nie ein Bestand für ein fremdes Konto.
  if (!(await personImHaushaltDesInhabers(m.an))) return { ok: false, grund: 'Empfänger nicht im Haushalt des Inhabers' };
  // Sicherheitsnetz (12.10.): nichts aus der Firmen-Akte an eine Person ohne Zugang zu ihr — egal, welcher Schreiber meldet.
  if (ausFirmenAkte(m) && (await firmenAkteAusgeblendetFuer(m.an).catch(() => true))) return { ok: false, grund: 'Empfänger sieht die Firmen-Akte nicht' };
  const roh = eintragAus(m, `m-${jetzt.getTime().toString(36)}-${randomBytes(4).toString('hex')}`, jetzt.toISOString());
  // Business-frei (08.10., Lücke 7, Regel 6): in einer Business-freien Zeit der Empfängerin trägt die Meldung das Ende des
  // Fensters — ob sie Business ist, entscheidet die Sicht (lib/meldungen/regeln.ts); Business ruht dann bis danach.
  const frei = await businessFreiJetzt(m.an, jetzt).catch(() => ({ frei: false as const, bisIso: undefined }));
  const basis: Meldung = frei.frei && frei.bisIso ? { ...roh, freiBis: frei.bisIso } : roh;
  let neu: Meldung = basis;
  const next = await updateJson<MeldungenBestand>(meldungenSpeicher(m.an), cur => {
    const b = bestandSaeubern(cur);
    neu = basis; // jeder Durchlauf entscheidet frisch (Ruhezeit, Budget) — nie ein Rest eines früheren Durchlaufs
    // Ruhezeit (28.11., paar-rhythmus) — EINE Stelle für alle Familien-/Chat-Meldungen: in der eigenen Ruhezeit still sammeln
    // (`ruheBis`), dringende Chat-Nachrichten kommen durch (lib/meldungen/ruhe.ts).
    const ruheBis = ruhtInRuhezeit(neu) ? ruheBisFuer(b.einstellungen.ruhe, jetzt) : null;
    if (ruheBis) neu = { ...neu, ruheBis };
    // Hinweis-Budget (25.12., lib/meldungen/hinweis-budget.ts): über dem Tagesbudget bzw. „weniger davon“ → gesammelt (nie verworfen, nie Telegram/Push).
    const tag = hinweisEinordnen(b.eintraege, neu, heuteBerlin(jetzt), tagVonIso, b.einstellungen.hinweise);
    if (tag) neu = { ...neu, gesammelt: tag };
    return einfuegen(b, neu, MELDUNGEN_MAX);
  });
  // Telegram (heute aus) stellt in der freien Zeit und in der Ruhezeit nichts zu — auch später nicht ungefragt.
  if (next.einstellungen.telegram && !neu.freiBis && !neu.ruheBis && !neu.gesammelt) await telegramHaken(m.an, neu).catch(() => {});
  // Web-Push (18.12.): nie im Schreibweg warten — der Versand läuft nebenher (höchstens 5 s je Gerät) und stört bei einem Fehler nichts.
  if (!neu.gesammelt) void pushHaken(m.an, neu).catch(() => {});
  return { ok: true };
}

/** Stand für das ETag: eigener Bestand + Aufgaben + Geburtstags-Quellen (Kartei, Familie) — Tag und Person nimmt die Route dazu. */
export async function meldungenStand(person: string, jetzt: Date = new Date()): Promise<string> {
  const h = await haushaltFuer(person).catch(() => null);
  const bh = await buchungHaushalt().catch(() => null);
  // K6a: dazu die Quellen von „Was ansteht“ (Termine, Fristen, Follow-ups …) samt 10-Minuten-Uhr (Termin „gleich“).
  // Nachtrag F1: der Buchungs-Bestand (Terminanfrage freigegeben/abgelehnt/abgesagt → Meldung erledigt).
  // Business-frei (Lücke 7): Beginn und Ende eines Fensters ändern die Sicht ohne Schreibung — der Zustand gehört ins ETag.
  const bf = await businessFreiJetzt(person, jetzt).catch(() => ({ frei: false, bisIso: undefined }));
  // Routinen 2 (10.10.): die Erinnerungen hängen an Routinen, dem eigenen Log und den eigenen Zählern — samt 10-Minuten-Uhr (aus `anstehendStand`).
  const routinenQuellen = ['routinen', speicherFuer('health-log', person), routinenPersonName(person)];
  // Konten (12.10.): Zugang und Sicht der Person (`finanzRecht`, Haushalt, Rolle) bestimmen, was die Glocke zeigt (Privat-Bereich, Firmen-Akte) — ohne
  // den Konten-Stand lieferte die Glocke nach einer Zugangsänderung den alten Stand (304). Er steckt mittelbar auch in `anstehendStand`; hier
  // ausdrücklich, damit die Glocke nicht an dieser Nebenwirkung hängt (Wächter tests/meldungen-etag-konten.test.ts prüft das Verhalten).
  return `${await speicherStand([meldungenSpeicher(person), 'tasks', 'kontakte', 'konten', eigenerRahmenName(person), ...(h ? [familieName(h.haushalt)] : []), ...(bh ? [`buchung--${bh}`] : []), ...routinenQuellen])}|${await anstehendStand(jetzt)}|bf:${bf.frei ? bf.bisIso : '-'}`;
}

/**
 * Was die Buchungs-Meldungen erledigt (lib/meldungen/regeln.ts `buchungenErledigen`) — nur, wenn der Bestand eine ungelesene
 * Buchungs-Meldung hat (sonst gar nicht lesen). null = nicht lesbar → nichts ausblenden.
 *  offen      Buchungen, die noch auf eine Entscheidung warten (vorläufig/angefragt, Ablauf nachgezogen).
 *  mitTermin  (Restpunkte 29.09.) Buchungen mit Termin-Verweis, deren Termin noch steht. „Steht nicht mehr“ nur, wenn der
 *             iCloud-Stand es sicher weiß (gelungener Abgleich, Tag im Holfenster) — sonst gilt er als da.
 */
async function buchungenLage(b: MeldungenBestand, jetzt: Date): Promise<BuchungenLage | null> {
  const ungelesen = b.eintraege.filter(e => !e.gelesen && (e.bezug?.art === 'buchung' || e.bezug?.art === 'buchung-termin'));
  if (!ungelesen.length) return null;
  try {
    const buchungen = (await ladeBuchungBestand(jetzt)).buchungen;
    const mitVerweis = buchungen.filter(x => !!x.terminUid);
    let lebt: (x: { terminUid?: string; start: string }) => boolean = () => true;
    // Den iCloud-Stand nur lesen, wenn eine „Termin entfernen?“-Meldung offen ist und es einen Verweis zu prüfen gibt.
    if (mitVerweis.length && ungelesen.some(e => e.bezug?.art === 'buchung-termin')) {
      const { ladeStand, holfenster, objekteKurz } = await import('@/lib/kalender/icloud');
      const s = await ladeStand();
      const f = holfenster(s);
      if (f) {
        const da = lebendAus(objekteKurz(s));
        lebt = x => { const tag = x.start.slice(0, 10); return tag < f.von || tag >= f.bis || verweisLebt(x.terminUid!, da); };
      }
    }
    return {
      offen: new Set(buchungen.filter(x => OFFEN.includes(x.status)).map(x => x.id)),
      mitTermin: new Set(mitVerweis.filter(lebt).map(x => x.id)),
    };
  } catch { return null; }
}

const LEER_ANSTEHEND: AnstehendFuerGlocke = { termine: [], nachbereiten: [], fristen: [], followups: [] };
/** Was ansteht (K6a) — wirft nie; ohne Quellen nichts. */
const anstehendFuerGlocke = (person: string, jetzt: Date): Promise<AnstehendFuerGlocke> => anstehendLesen(person, jetzt).catch(() => LEER_ANSTEHEND);

/** Geburtstage heute und morgen (K2) — wirft nie. */
const geburtstageLesen = (person: string, heute: string): Promise<Geburtstag[]> => geburtstageIm({ von: heute, bis: tagPlus(heute, 2) }, person);

/**
 * Routinen-Erinnerungen der Person (Routinen 2, 10.10.): eigene und gemeinsame Routinen mit „Erinnerung“, die JETZT offen sind
 * (lib/planung/routinen-erinnerung.ts). Liest Routinen, den EIGENEN Gesundheits-Log und die eigenen Zähler — die Glocke sieht nur die Person
 * selbst. Wirft nie; ohne Routinen nichts.
 */
async function routinenFuerGlocke(person: string, heute: string, jetztUhr: string): Promise<RoutineFuerGlocke[]> {
  try {
    const [{ routinenSichtbarFuer }, { offeneErinnerungen }, f, log, stand] = await Promise.all([
      import('@/lib/planung/bereich-sicht-server'), import('@/lib/planung/routinen-erinnerung'),
      loadJson<{ routinen?: Routine[] }>('routinen'), loadJson<Record<string, string[]>>(speicherFuer('health-log', person)), loadJson<unknown>(routinenPersonName(person)),
    ]);
    const mitErinnerung = (Array.isArray(f?.routinen) ? f!.routinen : []).filter(r => r.erinnerung && r.aktiv);
    if (!mitErinnerung.length) return [];
    const sichtbar = await routinenSichtbarFuer(mitErinnerung, person);
    return offeneErinnerungen(sichtbar, log, personStandSaeubern(stand).zaehler, heute, jetztUhr)
      .map(e => ({ schluessel: e.schluessel, label: e.routine.label, uhr: e.uhr, ist: e.ist, ziel: e.ziel, business: e.business, link: e.business ? WEG.routinen() : WEG.gesundheit('routinen') }));
  } catch { return []; }
}

/** Vertriebler-Links ohne aktives Produkt (02.11., R2-3 Fund 7) — nur für Personen, die steuern dürfen; wirft nie. */
async function formularLinksFuerGlocke(person: string): Promise<{ id: string; name: string; href: string }[]> {
  try {
    const { darfSteuern } = await import('@/lib/zugang/steuern');
    if (!(await darfSteuern(person))) return [];
    const [{ ladeFormular }, { linkOhneAktivesProdukt }, { ladeCrm }] = await Promise.all([import('@/lib/crm/formulare-speicher'), import('@/lib/crm/formulare'), import('@/lib/crm/speicher')]);
    const [b, crm] = await Promise.all([ladeFormular(), ladeCrm()]);
    if (!b.links.length) return [];
    const heute = tagVon(new Date().toISOString());
    return b.links.filter(l => linkOhneAktivesProdukt(l, crm.leistungen, heute)).map(l => ({ id: l.id, name: l.name, href: WEG.formulare() }));
  } catch { return []; }
}

async function aufgabenLesen(person: string): Promise<unknown[]> {
  const s = await ladeAufgabenSicht(person); // Sichtfilter „nur ich“ (29.09.)
  return Array.isArray(s?.tasks) ? s.tasks : [];
}

function abgeleitet(bestand: MeldungenBestand, aufgaben: unknown[], person: string, heute: string, geburtstage: readonly Geburtstag[] = [], anstehend: AnstehendFuerGlocke = LEER_ANSTEHEND, jetztWand = `${heute}T00:00:00`, routinen: readonly RoutineFuerGlocke[] = [], links: readonly { id: string; name: string; href: string }[] = []): Meldung[] {
  const am = ausWandzeit(`${heute}T00:00:00`).toISOString();
  return [
    ...faelligAbleiten(aufgaben, { person, heute, am, link: WEG.aufgabe, tagVonIso, gelesen: bestand.faelligGelesen }),
    ...geburtstagAbleiten(geburtstage, { person, heute, morgen: tagPlus(heute, 1), am, gelesen: bestand.faelligGelesen }),
    ...anstehendAbleiten(anstehend, { heute, jetztWand, am, gelesen: bestand.faelligGelesen }),
    ...routinenAbleiten(routinen, { heute, am, gelesen: bestand.faelligGelesen }),
    ...formularLinksAbleiten(links, { heute, am, gelesen: bestand.faelligGelesen }),
  ];
}

/**
 * Alles, woraus die abgeleiteten Meldungen entstehen (Aufgaben, Geburtstage, was ansteht). F2 N9: gemerkt (lib/store/memo.ts
 * `merken`, 60 s, je Person und 10-Minuten-Uhr) — Glocke, „gelesen“ und Kanal-Einstellung rechneten sonst jedes Mal alle
 * Quellen neu. Jede Schreibung in einen Quell-Bestand macht es ungültig; die Meldungen selbst (`meldungen--*`) sind Rauschen,
 * „gelesen“ lässt die Quellen also warm. `jetztWand` bleibt die echte Uhrzeit.
 */
async function quellenLesen(person: string, heute: string, jetzt: Date) {
  const uhr = wandzeit(jetzt);
  const q = await merken(`glocke-quellen:${person}:${uhr.slice(0, 15)}`, 60_000, async () => {
    const [aufgaben, geburtstage, anstehend, routinen, links] = await Promise.all([aufgabenLesen(person), geburtstageLesen(person, heute), anstehendFuerGlocke(person, jetzt), routinenFuerGlocke(person, heute, uhr.slice(11, 16)), formularLinksFuerGlocke(person)]);
    return { aufgaben, geburtstage, anstehend, routinen, links };
  });
  return { ...q, jetztWand: uhr };
}

/**
 * Business-frei (08.10., Lücke 7, Regel 6): die Lage für die Sicht — ist die Person JETZT Business-frei, und welche Meldung ist
 * Business (Aufgaben über ihren Space aus der Sicht der Person). Ein Lesefehler sperrt nichts (dann wie bisher).
 */
async function businessFreiLage(person: string, aufgaben: unknown[], jetzt: Date): Promise<BusinessFreiLage> {
  const frei = await businessFreiJetzt(person, jetzt).catch(() => ({ frei: false }));
  const bereich = new Map<string, 'privat' | 'business'>();
  for (const t of aufgaben as Parameters<typeof spaceVonAufgabe>[0][]) {
    if (t && typeof t === 'object' && typeof t.id === 'string') { try { bereich.set(t.id, spaceVonAufgabe(t)); } catch { /* unlesbar → privat */ } }
  }
  return { jetzt: jetzt.toISOString(), frei: frei.frei, istBusiness: m => istBusinessMeldung(m, id => bereich.get(id) ?? null) };
}

// ── Sicht Privat · Business (Entscheidung 10.10.: „Business-Themen sind Business-Themen und Privat Privat“) ────────────────────────────────────
// Mit `?space=` zeigt die Glocke nur den Bereich der Sicht: abgeleitete Meldungen aus den Quellen DIESES Bereichs (fällige Aufgaben über
// `aufgabenNurBereich`, Geburtstage über ihren `space`, „was ansteht“ über `anstehendFuerSpace`), gespeicherte nach `meldungBereich` (ohne
// Bereich → in beiden). Ohne Sicht wie bisher alles.
type GlockenSicht = 'privat' | 'business' | null | undefined;
type Quellen = Awaited<ReturnType<typeof quellenLesen>>;
function quellenFuerSicht(q: Quellen, sicht: GlockenSicht): Quellen {
  if (!sicht) return q;
  const a = q.anstehend;
  return {
    ...q,
    aufgaben: aufgabenNurBereich(q.aufgaben as { id: string; spaceId?: string; parentId?: string }[], sicht),
    geburtstage: q.geburtstage.filter(g => g.space === sicht),
    // Die leere Ersatz-Lage (Lesefehler) trägt keine Geburtstage/Vorschläge — dann gibt es nichts zu filtern.
    anstehend: 'geburtstage' in a ? anstehendFuerSpace(a as Anstehend, sicht) : a,
    routinen: q.routinen.filter(r => (r.business ? 'business' : 'privat') === sicht),
    // Vertriebler-Links (02.11.) sind Business.
    links: sicht === 'business' ? q.links : [],
  };
}
function bestandFuerSicht(b: MeldungenBestand, sicht: GlockenSicht, aufgaben: unknown[]): MeldungenBestand {
  if (!sicht) return b;
  const bereich = new Map<string, 'privat' | 'business'>();
  for (const t of aufgaben as Parameters<typeof spaceVonAufgabe>[0][]) {
    if (t && typeof t === 'object' && typeof t.id === 'string') { try { bereich.set(t.id, spaceVonAufgabe(t)); } catch { /* unlesbar → privat */ } }
  }
  return { ...b, eintraege: b.eintraege.filter(e => { const x = meldungBereich(e, id => bereich.get(id) ?? null); return !x || x === sicht; }) };
}

/** Die Glocke einer Person: eigene Meldungen + fällig/überfällig von heute + was ansteht (K6a). `sicht` (10.10.): nur dieser Bereich. */
export async function meldungenSicht(person: string, jetzt: Date = new Date(), sicht?: GlockenSicht): Promise<MeldungenSicht> {
  const heute = heuteBerlin(jetzt);
  const [roh, q0] = await Promise.all([loadJson<unknown>(meldungenSpeicher(person)), quellenLesen(person, heute, jetzt)]);
  const q = quellenFuerSicht(q0, sicht);
  const gespeichert = (await akteFilterFuer(person))(bestandSaeubern(roh));
  // Nachtrag F1: entschiedene Terminanfragen zählen nicht mehr an der Glocke; Restpunkte 29.09.: gelöste Termine auch nicht.
  const bestand = bestandFuerSicht(buchungenErledigen(gespeichert, await buchungenLage(gespeichert, jetzt)), sicht, q0.aufgaben);
  return sichtBauen(bestand, abgeleitet(bestand, q.aufgaben, person, heute, q.geburtstage, q.anstehend, q.jetztWand, q.routinen, q.links), heute, await businessFreiLage(person, q0.aufgaben, jetzt));
}

/** „Gelesen“ setzen — nur im eigenen Bestand der Person. Eine Sammelmeldung „aus der freien Zeit“ setzt alle ihre Meldungen. */
export async function meldungenGelesen(person: string, auswahl0: GelesenAuswahl, jetzt: Date = new Date(), sicht?: GlockenSicht): Promise<MeldungenSicht> {
  const heute = heuteBerlin(jetzt);
  // „Alle gelesen“ in einer Sicht (10.10.) setzt nur, was diese Sicht zeigt — die Meldungen des anderen Bereichs bleiben ungelesen.
  const auswahl: GelesenAuswahl = sicht && auswahl0.alle ? { ids: (await meldungenSicht(person, jetzt, sicht)).meldungen.map(m => m.id) } : auswahl0;
  if (sicht && auswahl0.alle && !auswahl.ids?.length) return meldungenSicht(person, jetzt, sicht);
  const q = await quellenLesen(person, heute, jetzt);
  const lage = await businessFreiLage(person, q.aufgaben, jetzt);
  const next = await updateJson<MeldungenBestand>(meldungenSpeicher(person), cur => {
    const b = bestandSaeubern(cur);
    const abg = abgeleitet(b, q.aufgaben, person, heute, q.geburtstage, q.anstehend, q.jetztWand, q.routinen, q.links);
    const s = businessFreiSammeln([...abg, ...b.eintraege.map(e => ({ ...e, gelesen: !!e.gelesen }))], lage);
    const ids = auswahl.ids ? hinweiseIdsAufloesen(businessFreiIdsAufloesen(auswahl.ids, s.gruppen), b.eintraege) : undefined;
    return gelesenSetzen(b, { ...auswahl, ...(ids ? { ids } : {}) }, heute, abg.map(m => m.id), s.ruhen);
  });
  if (sicht) return meldungenSicht(person, jetzt, sicht);
  const akte = await akteFilterFuer(person);
  const stand = akte(buchungenErledigen(next, await buchungenLage(next, jetzt)));
  return sichtBauen(stand, abgeleitet(stand, q.aufgaben, person, heute, q.geburtstage, q.anstehend, q.jetztWand, q.routinen, q.links), heute, lage);
}

/** Kanal-Einstellung der Person (Telegram vorgesehen, versendet noch nichts). */
export async function meldungenEinstellen(person: string, e: { telegram: boolean }, jetzt: Date = new Date()): Promise<MeldungenSicht> {
  const heute = heuteBerlin(jetzt);
  const q = await quellenLesen(person, heute, jetzt);
  const gespeichert = await updateJson<MeldungenBestand>(meldungenSpeicher(person), cur => { const b = bestandSaeubern(cur); return { ...b, einstellungen: { ...b.einstellungen, telegram: e.telegram === true } }; });
  const next = (await akteFilterFuer(person))(buchungenErledigen(gespeichert, await buchungenLage(gespeichert, jetzt)));
  return sichtBauen(next, abgeleitet(next, q.aufgaben, person, heute, q.geburtstage, q.anstehend, q.jetztWand, q.routinen, q.links), heute, await businessFreiLage(person, q.aufgaben, jetzt));
}

/**
 * Hinweis-Budget und „Weniger davon“ (25.12.) — nur die eigene Einstellung. `weniger` schaltet eine Hinweis-Art auf „nur gesammelt“ bzw. zurück,
 * `budget` setzt die Zahl einzelner Hinweise je Tag (`null` = Vorgabe). Bereits abgelegte Hinweise bleiben, wie sie sind.
 */
export async function hinweiseEinstellen(person: string, aenderung: { weniger?: { art: HinweisArt; an: boolean }; budget?: number | null }, jetzt: Date = new Date(), sicht?: GlockenSicht): Promise<MeldungenSicht> {
  await updateJson<MeldungenBestand>(meldungenSpeicher(person), cur => {
    const b = bestandSaeubern(cur);
    const { hinweise: alt, ...rest } = b.einstellungen;
    const neu = hinweisEinstellungAendern(alt, aenderung);
    return { ...b, einstellungen: neu ? { ...rest, hinweise: neu } : rest };
  });
  return meldungenSicht(person, jetzt, sicht);
}

/** Ruhezeit der Person (28.11., paar-rhythmus) — nur die Person selbst; `null` (oder ungültig) schaltet aus. */
export async function ruheEinstellen(person: string, ruhe: unknown, jetzt: Date = new Date()): Promise<MeldungenSicht> {
  const r = ruheSaeubern(ruhe);
  await updateJson<MeldungenBestand>(meldungenSpeicher(person), cur => {
    const b = bestandSaeubern(cur);
    const { ruhe: _alt, ...rest } = b.einstellungen;
    return { ...b, einstellungen: r ? { ...rest, ruhe: r } : rest };
  });
  return meldungenSicht(person, jetzt);
}

/**
 * Eine gespeicherte Meldung zurücknehmen, weil sich ihr Anlass erledigt hat (02.11., Gegenprüfung R2-4 Fund 12): ungelesene Einträge mit diesem Bezug
 * werden „gelesen“ — sonst stünde „Ein Website-Eingang kam nicht an“ weiter in der Glocke, obwohl der Takt ihn inzwischen nachgeholt hat. Nur der Bestand
 * dieser Person; schreibt nur, wenn es etwas zurückzunehmen gibt. Wirft nie.
 */
export async function meldungZuruecknehmen(person: string, bezug: { art: string; id: string }): Promise<number> {
  try {
    const roh = await loadJson<unknown>(meldungenSpeicher(person));
    const passt = (e: { bezug?: { art: string; id: string }; gelesen?: boolean }) => !e.gelesen && e.bezug?.art === bezug.art && e.bezug.id === bezug.id;
    if (!bestandSaeubern(roh).eintraege.some(passt)) return 0;
    let n = 0;
    await updateJson<MeldungenBestand>(meldungenSpeicher(person), cur => {
      const b = bestandSaeubern(cur);
      return { ...b, eintraege: b.eintraege.map(e => (passt(e) ? (n++, { ...e, gelesen: true }) : e)) };
    });
    return n;
  } catch { return 0; }
}
