// ─── Art. 17 / Art. 15 über die WEITEREN Speicher mit Personenbezug (29.09., Paket D-B #69/#74/#30/#48/#93) ─
// `lib/crm/person-bestaende.ts` kannte neun Speicher (Kartei, CRM, Ablage, Konflikte, Heads, Replay, Signale,
// Aufgaben, Import-Läufe). Eine gelöschte Person stand aber weiter im Altbestand `netzwerk` (Startfläche), in den
// Postfach- und Kalender-Zwischenspeichern, in Manni-Verlauf, -Gedächtnis, -Protokoll und -Stapel, in den dauerhaften
// Manni-Entscheidungen, im Änderungsprotokoll (Fingerabdruck), im Agenten-Log, in Meldungen und in der Umzugs-Kopie
// „CRM vor Brain-Umzug“ im Archiv. Diese Datei räumt genau diese Speicher — `personEntfernen` ruft sie am Ende.
//
// Zwei Behandlungen (Register: lib/crm/speicher-register.ts):
//   entfernen  Einträge, die die Person IDENTIFIZIEREN oder nennen, fallen ganz weg (Altbestände mit eigener Person,
//              Mail-Zwischenspeicher, Manni-Gedächtnis/-Protokoll/-Stapel). Der Rest wird zusätzlich getilgt.
//   tilgen     der Eintrag bleibt (eure Arbeit, Kalender, Gespräche, Entscheidungen), aber Kennung, E-Mail-Adressen,
//              voller Name und Protokoll-Fingerabdrücke der Person werden „[gelöscht]“ bzw. `c#geloescht`;
//              Schlüssel eines Objekts, die genau die Kennung oder eine Adresse sind, fallen weg.
// Gesucht wird nach: Kennung (ganzes Wort), jeder E-Mail-Adresse (ohne Groß/klein), vollem Namen (ganze Wörter,
// nur wenn eindeutig genug: Vorname + Nachname ≥ 3 Zeichen) und den Fingerabdrücken (v2 und v1).
// Rein bis auf `weitereEntfernen`/`weitereAufzaehlen`; idempotent (ein zweiter Lauf findet nichts mehr).

import { probeLesen, probeOhneKontakt } from '@/lib/brevo/probelauf';
import { promises as fs } from 'fs';
import path from 'path';
import { datenOrdner, loadJson, mitBestandSperre, updateJson } from '@/lib/store/local-db';
import { protokollKennungen, KENNUNG_GELOESCHT } from '@/lib/store/aenderungsprotokoll';
import { emailsVon } from './emails';
import { telefonSchluessel } from '@/lib/whatsapp/zuordnung';
import { waOhnePerson, waZaehlen } from '@/lib/whatsapp/art17';
import type { EmailAdresse } from './emails';
import { vertraegePersonOhne } from '@/lib/vertraege/modell';
import { localDay } from '@/lib/zeit';
import { listeLesen, listeOhnePerson } from '@/lib/brevo/newsletter-liste';

export const GELOESCHT = '[gelöscht]';

/** Woran die Person in Freitexten und Schlüsseln zu erkennen ist. */
export interface PersonMerkmale {
  id: string;
  /** Voller Name (Vor- + Nachname) oder null, wenn zu unbestimmt. */
  name: string | null;
  /** Alle Adressen, klein. */
  emails: string[];
  /** Protokoll-Fingerabdrücke der Kennung (v2 und v1). */
  fingerabdruecke: string[];
  /**
   * Telefonnummern der Akte (Telefon, SMS/Mobil) als Ziffern international ohne „+“ — wie die wa_id von WhatsApp (07.10.). Nur der
   * WhatsApp-Spiegel nutzt sie (lib/whatsapp/art17.ts); Freitext-Suche in anderen Speichern bleibt wie bisher.
   */
  telefone?: string[];
}

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const kennungRe = (id: string, f = '') => new RegExp(`(?<![A-Za-z0-9_-])${esc(id)}(?![A-Za-z0-9_-])`, f);
const nameRe = (name: string, f = '') => new RegExp(`(?<![\\p{L}\\p{N}])${esc(name).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, `iu${f}`);
const mailRe = (m: string, f = '') => new RegExp(`(?<![A-Za-z0-9._%+-])${esc(m)}(?![A-Za-z0-9._%+-])`, `i${f}`);
const fpRe = (fp: string, f = '') => new RegExp(`${esc(fp)}(?![0-9a-f])`, f);

/** Merkmale aus Kennung und (falls noch bekannt) Kontakt. */
export function merkmaleVon(id: string, k?: { vorname?: string; nachname?: string; email?: string; emails?: EmailAdresse[]; telefon?: string; sms?: string } | null): PersonMerkmale {
  const v = (k?.vorname ?? '').trim(), n = (k?.nachname ?? '').trim();
  const emails = k ? Array.from(new Set(emailsVon(k).map(a => a.adresse.trim().toLowerCase()).filter(a => a.includes('@')))) : [];
  const telefone = k ? Array.from(new Set([telefonSchluessel(k.telefon), telefonSchluessel(k.sms)].filter(Boolean))) : [];
  return { id, name: v && n.length >= 3 ? `${v} ${n}` : null, emails, fingerabdruecke: protokollKennungen(id).filter(f => f !== id), ...(telefone.length ? { telefone } : {}) };
}

/** Nennt dieser Text die Person? */
export function textNennt(t: string, m: PersonMerkmale): boolean {
  if (!t) return false;
  if (m.id && kennungRe(m.id).test(t)) return true;
  if (m.emails.some(a => mailRe(a).test(t))) return true;
  if (m.fingerabdruecke.some(f => fpRe(f).test(t))) return true;
  return !!m.name && nameRe(m.name).test(t);
}

/** Nennt dieser Wert (irgendwo, auch in Schlüsseln) die Person? */
export const nenntPerson = (wert: unknown, m: PersonMerkmale): boolean => textNennt(JSON.stringify(wert ?? null), m);

/** Kennung, Adressen, voller Name → „[gelöscht]“, Fingerabdrücke → `c#geloescht`. */
export function tilgeText(t: string, m: PersonMerkmale): string {
  let x = t;
  for (const f of m.fingerabdruecke) x = x.replace(fpRe(f, 'g'), KENNUNG_GELOESCHT);
  if (m.id) x = x.replace(kennungRe(m.id, 'g'), GELOESCHT);
  for (const a of m.emails) x = x.replace(mailRe(a, 'g'), GELOESCHT);
  if (m.name) x = x.replace(nameRe(m.name, 'g'), GELOESCHT);
  return x;
}

/** Schlüssel, die genau die Person meinen (Kennung, Adresse, Fingerabdruck), fallen weg. */
const schluesselDerPerson = (k: string, m: PersonMerkmale) => k === m.id || m.emails.includes(k.toLowerCase()) || m.fingerabdruecke.includes(k);

/** Tief tilgen — liefert denselben Wert (===), wenn nichts zu tun war. */
export function tilgeTief<T>(wert: T, m: PersonMerkmale): { wert: T; n: number } {
  let n = 0;
  const lauf = (v: unknown): unknown => {
    if (typeof v === 'string') { const t = tilgeText(v, m); if (t !== v) n++; return t; }
    if (Array.isArray(v)) { let anders = false; const l = v.map(x => { const y = lauf(x); if (y !== x) anders = true; return y; }); return anders ? l : v; }
    if (v && typeof v === 'object') {
      let anders = false;
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
        if (schluesselDerPerson(k, m)) { anders = true; n++; continue; }
        const y = lauf(x); if (y !== x) anders = true; o[k] = y;
      }
      return anders ? o : v;
    }
    return v;
  };
  if (!nenntPerson(wert, m)) return { wert, n: 0 };
  return { wert: lauf(wert) as T, n };
}

/** Aus einer Liste alle Einträge, die die Person nennen, entfernen. */
export function ohneNennung<T>(liste: readonly T[] | undefined, m: PersonMerkmale): { liste: T[]; n: number } {
  const l = Array.isArray(liste) ? liste : [];
  const rest = l.filter(x => !nenntPerson(x, m));
  return { liste: rest.length === l.length ? (l as T[]) : rest, n: l.length - rest.length };
}

const normWort = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
/** Identifiziert ein Datensatz eines Altbestands die Person (Adresse gleich oder Name gleich)? */
export function identifiziert(x: { name?: unknown; email?: unknown; mail?: unknown; vorname?: unknown; nachname?: unknown } | null | undefined, m: PersonMerkmale): boolean {
  if (!x) return false;
  const mails = [x.email, x.mail].filter((v): v is string => typeof v === 'string').map(v => v.trim().toLowerCase());
  if (mails.some(a => m.emails.includes(a))) return true;
  if (!m.name) return false;
  const voll = typeof x.name === 'string' ? x.name : `${typeof x.vorname === 'string' ? x.vorname : ''} ${typeof x.nachname === 'string' ? x.nachname : ''}`;
  return !!voll.trim() && normWort(voll) === normWort(m.name);
}

// ── Behandlung je Speicher (rein) ────────────────────────────────────────────

type Obj = Record<string, unknown>;
/** Eine Wirkung auf einen Bestand (alle Bestände sind JSON-Objekte). */
type Wirkung = (cur: Obj, m: PersonMerkmale) => { neu: Obj; n: number };
const liste = (o: Obj, feld: string) => (Array.isArray(o?.[feld]) ? (o[feld] as unknown[]) : []);

/** Liste im Feld `feld`: Einträge, die die Person nennen, raus — der Rest getilgt. */
const eintraegeRaus = (feld: string): Wirkung => (cur, m) => {
  const r = ohneNennung(liste(cur, feld), m);
  const basis = r.n ? { ...cur, [feld]: r.liste } : cur;
  const t = tilgeTief(basis, m);
  return { neu: t.wert, n: r.n + t.n };
};
/** Brevo-Rückmeldungen (13.11.): der Eintrag unter der Kontakt-Kennung fällt weg (die Werte nennen die Person nicht, der Schlüssel schon). */
const brevoRueckmeldungOhne: Wirkung = (cur, m) => {
  const k = (cur && typeof cur.kontakte === 'object' && cur.kontakte && !Array.isArray(cur.kontakte) ? cur.kontakte : {}) as Obj;
  if (!m.id || !(m.id in k)) return { neu: cur, n: 0 };
  const rest = { ...k }; delete rest[m.id];
  return { neu: { ...cur, kontakte: rest }, n: 1 };
};
/**
 * Brevo-Newsletter-Liste (14.11.): der Eintrag der Person wandert nach `ausstehend` (nur Adresse unter `g-<Fingerabdruck>`, keine Kennung, kein
 * Name) — der nächste Takt nimmt sie in Brevo von der Liste (Art. 17/19) und löscht den Rest. Ein zweiter Lauf findet nichts mehr.
 */
const brevoNewsletterListeOhne: Wirkung = (cur, m) => {
  const r = listeOhnePerson(listeLesen(cur), { id: m.id, emails: m.emails });
  return r.n ? { neu: r.bestand as unknown as Obj, n: r.n } : { neu: cur, n: 0 };
};
/**
 * Eingangs-Schlange der Brevo-Rückmeldungen (14.11.): wartende Ereignisse der Person raus — und aus der NACHARBEIT (M1) ihre Adressen
 * (Sperrliste ohne Kontakt, Firmen-Sperre/-Rückläufer, Liste „ohne Kontakt“) und ihre Kennung (Sperrliste, Klärung „unklar“). Die Sperrliste trägt
 * die Person nach Art. 17 ohnehin (Löschung). Danach wird der Rest getilgt.
 */
const brevoEingangOhne: Wirkung = (cur, m) => {
  const r = eintraegeRaus('eingang')(cur, m);
  const na = r.neu?.nacharbeit as Obj | null | undefined;
  if (!na || typeof na !== 'object') return r;
  let n = 0;
  const adr = (x: unknown) => typeof x === 'string' && m.emails.includes(x.toLowerCase());
  const neu: Obj = { ...na };
  for (const k of ['sperrAdressen', 'firmenSperren']) { const l = liste(na, k); const rest = l.filter(x => !adr(x)); if (rest.length !== l.length) { n += l.length - rest.length; neu[k] = rest; } }
  for (const k of ['firmenZustellung', 'unzugeordnet']) { const l = liste(na, k); const rest = l.filter(x => !adr((x as Obj)?.adresse)); if (rest.length !== l.length) { n += l.length - rest.length; neu[k] = rest; } }
  { const l = liste(na, 'sperrKontakte'); const rest = l.filter(x => x !== m.id); if (rest.length !== l.length) { n += l.length - rest.length; neu.sperrKontakte = rest; } }
  { const l = liste(na, 'unklarKlaeren'); const rest = l.filter(x => (x as Obj)?.id !== m.id); if (rest.length !== l.length) { n += l.length - rest.length; neu.unklarKlaeren = rest; } }
  return n ? { neu: { ...r.neu, nacharbeit: neu }, n: r.n + n } : r;
};
/** Brevo — Rückmeldungen ohne Kontakt (14.11., N1): Einträge mit einer Adresse der Person fallen weg. */
const brevoUnzugeordnetOhne: Wirkung = (cur, m) => {
  const l = liste(cur, 'eintraege');
  const rest = l.filter(x => !(typeof (x as Obj)?.adresse === 'string' && m.emails.includes(String((x as Obj).adresse).toLowerCase())));
  return rest.length === l.length ? { neu: cur, n: 0 } : { neu: { ...cur, eintraege: rest }, n: l.length - rest.length };
};
/** Eintrag bleibt, Person wird getilgt. */
const tilgen: Wirkung = (cur, m) => { const t = tilgeTief(cur, m); return { neu: t.wert, n: t.n }; };

/** Verträge (01.11.): Entwürfe der Person raus, fertige mit gelöstem Bezug behalten — der Rest wird getilgt. */
const vertraegeOhne: Wirkung = (cur, m) => {
  const l = liste(cur, 'vertraege') as import('@/lib/vertraege/modell').Vertrag[];
  const r = vertraegePersonOhne(l, m.id, localDay());
  const basis = r.n ? { ...cur, vertraege: r.liste } : cur;
  const t = tilgeTief(basis, m);
  return { neu: t.wert, n: r.n + t.n };
};

/**
 * Formular „Angebot anfordern“ (25.10.): am Eingang der Person fällt der Empfänger (Fingerabdruck + maskierte Adresse) weg, die Kennung wird
 * „[gelöscht]“ (`tilgeTief`) — der Nachweis „wann, über welchen Weg, welches Angebot“ bleibt. Art. 15 zählt die Eingänge der Person.
 */
export const formularEingaengeOhne: Wirkung = (cur, m) => {
  const o = (cur ?? {}) as Obj;
  let n = 0;
  const eingaenge = liste(o, 'eingaenge').map(x => {
    const e = x as Obj;
    if (e?.kontaktId !== m.id) return e;
    n++;
    const { an: _an, ...rest } = e;
    return rest;
  });
  const t = tilgeTief(n ? { ...o, eingaenge } : o, m);
  return { neu: t.wert, n: n + t.n };
};

/**
 * Baustein-Bestellungen der Website (31.10., lib/bausteine/*): eine Bestellung der Person (Kartei-Kennung oder eine ihrer Adressen), die NICHT geliefert
 * ist (neu, abgelehnt), fällt ganz weg. Eine gelieferte trägt eine gestellte Rechnung — Rechnungsdaten (Name, Firma, Anschrift, USt-IdNr., Adresse) und
 * der Nachweis der Bestellung bleiben (Aufbewahrung § 257 HGB, § 147 AO); Telefon fällt weg, die Kartei-Kennung wird „[gelöscht]“. Ein Freitext-Tilgen
 * (`tilgeTief`) gibt es hier bewusst nicht — es löschte die Rechnungsanschrift.
 */
export const bestellungenOhne: Wirkung = (cur, m) => {
  const o = (cur ?? {}) as Obj;
  let n = 0;
  const raus: unknown[] = [];
  for (const x of liste(o, 'bestellungen')) {
    const b = x as Obj;
    const email = String(((b?.besteller ?? {}) as Obj).email ?? '').toLowerCase();
    if (b?.kontaktId !== m.id && !m.emails.includes(email)) { raus.push(b); continue; }
    n++;
    if (b.status !== 'geliefert') continue;
    const { telefon: _t, ...besteller } = (b.besteller ?? {}) as Obj;
    // 02.11.: auch die festen Anfrage-Kennungen und das Follow-up (Kartei-Bezug) fallen weg.
    const { anfrageIds: _a, followUpId: _f, ...rest } = b;
    raus.push({ ...rest, besteller, ...(b.kontaktId ? { kontaktId: GELOESCHT } : {}), getilgtAm: new Date().toISOString() });
  }
  return { neu: n ? { ...o, bestellungen: raus } : o, n };
};
const bestellungenZaehlen = (cur: Obj, m: PersonMerkmale): number => liste((cur ?? {}) as Obj, 'bestellungen')
  .filter(x => { const b = x as Obj; return b?.kontaktId === m.id || m.emails.includes(String(((b?.besteller ?? {}) as Obj).email ?? '').toLowerCase()); }).length;

/**
 * Inbox-Zustand je Person (Inbox 2; WhatsApp-Screener 07.10. abends): wie `tilgen` (Adresse der Person als Schlüssel fällt weg, Kennung
 * getilgt) — dazu fallen die Screener-Entscheidung zu einer NUMMER der Person („+<Ziffern>“) und der Zustand ihrer WhatsApp-Gespräche
 * (Schlüssel `wa~<postfach>~<Nummer>`) weg: dort steht die Nummer nur im Schlüssel, die Freitext-Suche fände sie nicht.
 */
export const inboxZustandOhne: Wirkung = (cur, m) => {
  const nummern = new Set((m.telefone ?? []).filter(Boolean));
  let n = 0;
  let basis = cur;
  if (nummern.size) {
    const map = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {});
    const raus = (o: Obj, nummerVon: (k: string) => string | null): Obj => Object.fromEntries(Object.entries(o).filter(([k]) => { const nr = nummerVon(k); const weg = !!nr && nummern.has(nr); if (weg) n++; return !weg; }));
    const absender = raus(map(cur?.absender), k => /^\+([0-9]{6,20})$/.exec(k)?.[1] ?? null);
    const gespraeche = raus(map(cur?.gespraeche), k => /^wa~[^~]+~([0-9]{6,20})$/.exec(k)?.[1] ?? null);
    if (n) basis = { ...cur, absender, gespraeche };
  }
  const t = tilgeTief(basis, m);
  return { neu: t.wert, n: n + t.n };
};

/** Altbestand Netzwerk: Kontakte der Person (Adresse/Name) samt ihrer Chancen raus, Rest getilgt. */
export const netzwerkOhne: Wirkung = (cur, m) => {
  const kontakte = liste(cur, 'kontakte') as { id?: string; name?: string; email?: string }[];
  const weg = new Set(kontakte.filter(k => identifiziert(k, m)).map(k => String(k.id ?? '')));
  const chancen = liste(cur, 'chancen') as { kontaktId?: string }[];
  const n = weg.size + chancen.filter(c => weg.has(String(c.kontaktId ?? ''))).length;
  const basis = n ? { ...cur, kontakte: kontakte.filter(k => !weg.has(String(k.id ?? ''))), chancen: chancen.filter(c => !weg.has(String(c.kontaktId ?? ''))) } : cur;
  const t = tilgeTief(basis, m);
  return { neu: t.wert, n: n + t.n };
};
/** Datensätze, die die Person identifizieren, raus (Listen `felder`), Rest getilgt — Kunden, Stammdaten-Personen. */
const identRaus = (...felder: string[]): Wirkung => (cur, m) => {
  let n = 0;
  const neu: Obj = { ...cur };
  for (const f of felder) {
    const l = liste(cur, f) as Obj[];
    const rest = l.filter(x => !identifiziert(x as never, m));
    if (rest.length !== l.length) { n += l.length - rest.length; neu[f] = rest; }
  }
  const t = tilgeTief(n ? neu : cur, m);
  return { neu: t.wert, n: n + t.n };
};
/** Objekt-Map (Schlüssel → Eintrag, z. B. Mail-Einstufung): Einträge, die die Person nennen, raus. */
const mapRaus: Wirkung = (cur, m) => {
  let n = 0;
  const neu: Obj = {};
  for (const [k, v] of Object.entries(cur ?? {})) { if (schluesselDerPerson(k, m) || nenntPerson(v, m)) { n++; continue; } neu[k] = v; }
  return { neu: n ? neu : cur, n };
};

/**
 * Absichtsprotokoll (Paket D-C #17): in ANDEREN Absichten (Import, Umzug …) wird die Person getilgt; die eigene
 * Art.-17-Absicht der Person bleibt unberührt — sie braucht Name und Adressen bis zum letzten Schritt und wird beim
 * Abschluss ohnehin geleert.
 */
export const absichtenTilgen: Wirkung = (cur, m) => {
  const l = liste(cur, 'absichten') as { art?: string; daten?: { id?: unknown } }[];
  let n = 0;
  const neu = l.map(a => {
    if (a?.art === 'art17' && a.daten?.id === m.id) return a;
    const t = tilgeTief(a, m);
    n += t.n;
    return t.wert;
  });
  return { neu: n ? { ...cur, absichten: neu } : cur, n };
};

/**
 * Kalender-Bezüge (29.09., K1): nur Kennungen je Termin (`bezuege[uid] = { kontaktId?, gastKontakte?, … }`). Die
 * Kontakt-Kennung der Person fällt weg — als Bezug und als Gast (K3); der Eintrag bleibt (andere Bezüge, Sicherung von
 * Art/privat). Titel und Adressen stehen hier nie (die Gast-Adresse steht nur im Termin in Apple → „dort löschen“).
 */
export const kalenderBezugOhne: Wirkung = (cur, m) => {
  const alt = (cur?.bezuege && typeof cur.bezuege === 'object' ? cur.bezuege : {}) as Record<string, Obj>;
  let n = 0;
  const bezuege: Record<string, Obj> = {};
  for (const [k, e] of Object.entries(alt)) {
    const gaeste = Array.isArray(e?.gastKontakte) ? (e.gastKontakte as unknown[]) : [];
    if (e?.kontaktId !== m.id && !gaeste.includes(m.id)) { bezuege[k] = e; continue; }
    n++;
    const { kontaktId, gastKontakte: _g, ...rest } = e;
    const bleiben = gaeste.filter(x => x !== m.id);
    bezuege[k] = { ...rest, ...(kontaktId !== m.id && kontaktId !== undefined ? { kontaktId } : {}), ...(bleiben.length ? { gastKontakte: bleiben } : {}) };
  }
  return { neu: n ? { ...cur, bezuege } : cur, n };
};

/**
 * `nur-in-apple` (29.09., K2): Spiegel einer Apple-Quelle (Kalender, Erinnerungen, Kontakte). Tilgen wäre Schein — der
 * Abgleich baut den Spiegel aus Apple neu. Der Löschlauf ändert ihn NICHT, sondern zählt die Einträge, die die Person
 * nennen (`nurInApple`), und meldet „n Einträge in Apple nennen die Person — dort löschen“. Register: „ausgenommen“.
 */
export interface WeitererSpeicher {
  name: string; muster: RegExp; behandlung: 'entfernen' | 'tilgen' | 'nur-in-apple'; wirkung: Wirkung;
  /** Spiegel eines Originals bei einem Anbieter (Gmail, 03.10.): im Spiegel wird entfernt, die entfernten Einträge zählen zusätzlich in „dort löschen“ (`nurInApple`) — das Original bleibt beim Anbieter. */
  original?: true;
  /** Art. 15: eigene Zählung statt der Freitext-Suche (`tilgeTief`) — z. B. WhatsApp, wo die Telefonnummer die Person nennt (07.10.). */
  zaehlen?: (cur: Obj, m: PersonMerkmale) => number;
  /**
   * Bestand, dessen Sperre um das Tilgen gehalten wird (E3, 09.10.): ein Thread `agenten-faden--<person>--<id>` wird nur in der Sperre seines
   * Index geschrieben (lib/agenten/faeden-ablage.ts) — sonst überschriebe eine gleichzeitige Änderung des Threads das Getilgte.
   */
  aussen?: (bestand: string) => string | null;
}

/** Einträge eines Apple-Spiegels, die die Person nennen — gezählt, nie geändert. `{events}`, `{daten}`, `{objekte: {kal: [...]}}`. */
export const inAppleZaehlen: Wirkung = (cur, m) => {
  const o = (cur ?? {}) as Obj;
  const eintraege: unknown[] = [];
  for (const feld of ['events', 'daten', 'eintraege']) if (Array.isArray(o[feld])) eintraege.push(...(o[feld] as unknown[]));
  if (o.objekte && typeof o.objekte === 'object') for (const l of Object.values(o.objekte as Obj)) if (Array.isArray(l)) eintraege.push(...l);
  if (o.daten && typeof o.daten === 'object' && !Array.isArray(o.daten)) for (const l of Object.values(o.daten as Obj)) if (Array.isArray(l)) eintraege.push(...l);
  return { neu: cur, n: eintraege.filter(e => nenntPerson(e, m)).length };
};

/** Spiegel vom Mac-Zulieferer (Erinnerungen, Adressbuch) — solange der Zulieferer läuft, baut der Mac sie aus Apple neu. */
export const MAC_SPIEGEL: ReadonlySet<string> = new Set(['apple-reminders-cache', 'apple-contacts-cache']);
/**
 * Eingefrorener Mac-Spiegel (08.10., Lücke 10): ist der Zulieferer aus, liefert niemand mehr nach — Tilgen ist dann KEIN Schein mehr,
 * sondern die einzige Kopie auf dem Server. Einträge, die die Person nennen, fallen weg (`{daten: [...]}` bzw. `{daten: {kontakte}}`).
 */
export const macSpiegelRaus: Wirkung = (cur, m) => {
  const d = cur?.daten;
  if (Array.isArray(d)) { const r = ohneNennung(d, m); return { neu: r.n ? { ...cur, daten: r.liste } : cur, n: r.n }; }
  if (d && typeof d === 'object' && Array.isArray((d as Obj).kontakte)) {
    const r = ohneNennung((d as Obj).kontakte as unknown[], m);
    if (!r.n) return { neu: cur, n: 0 };
    const zaehl: Record<string, number> = {};
    for (const k of r.liste as { art?: unknown }[]) if (typeof k?.art === 'string') zaehl[k.art] = (zaehl[k.art] ?? 0) + 1;
    return { neu: { ...cur, daten: { ...(d as Obj), kontakte: r.liste, anzahl: r.liste.length, zaehl } }, n: r.n };
  }
  return { neu: cur, n: 0 };
};

/** Google-Spiegel (03.10.): `{ events: { id: GEvent } }` — gezählt, nie geändert (Löschung nur in Google). */
export const inGoogleZaehlen: Wirkung = (cur, m) => {
  const ev = ((cur ?? {}) as Obj).events;
  const liste = ev && typeof ev === 'object' ? Object.values(ev as Obj) : [];
  return { neu: cur, n: liste.filter(e => nenntPerson(e, m)).length };
};

/** Spiegel der weiteren Google-Konten (30.10.): `{ kalender: { <kennung>: { events: { id: GEvent } } } }` — gezählt, nie geändert. */
export const inZusatzZaehlen: Wirkung = (cur, m) => {
  const k = ((cur ?? {}) as Obj).kalender;
  const kalender = k && typeof k === 'object' ? Object.values(k as Obj) : [];
  return { neu: cur, n: kalender.reduce((n: number, x) => n + inGoogleZaehlen((x ?? {}) as Obj, m).n, 0) };
};

/**
 * Gmail-Spiegel (03.10.): Einträge einer Objekt-Map (`koepfe`, `texte`: Nachrichten-Kennung → Eintrag), die die Person nennen, fallen weg.
 * Das Original bleibt in Gmail — dort löschen die Personen selbst (die Antwort des Art.-17-Laufs zählt es als „dort löschen“).
 */
export const mapEintraegeRaus = (feld: string): Wirkung => (cur, m) => {
  const alt = (cur && typeof cur[feld] === 'object' && cur[feld] && !Array.isArray(cur[feld]) ? cur[feld] : {}) as Obj;
  let n = 0;
  const neu: Obj = {};
  for (const [k, v] of Object.entries(alt)) { if (nenntPerson(v, m)) { n++; continue; } neu[k] = v; }
  return { neu: n ? { ...cur, [feld]: neu } : cur, n };
};

/** Social-Kommentare & DMs (02.11.): Einträge, die die Person nennen, raus — und am Faden der Verweis auf ihre Akte (`anfragen`). */
const communityOhneAnfrage: Wirkung = (cur, m) => {
  const a = mapEintraegeRaus('eintraege')(cur, m);
  const faeden = (a.neu && typeof (a.neu as Obj).faeden === 'object' ? (a.neu as Obj).faeden : null) as Record<string, { anfragen?: Record<string, { kontaktId: string }> }> | null;
  if (!faeden) return a;
  let n = 0;
  const neu = Object.fromEntries(Object.entries(faeden).map(([id, f]) => {
    if (!f?.anfragen) return [id, f];
    const rest = Object.fromEntries(Object.entries(f.anfragen).filter(([, x]) => x?.kontaktId !== m.id));
    if (Object.keys(rest).length === Object.keys(f.anfragen).length) return [id, f];
    n += Object.keys(f.anfragen).length - Object.keys(rest).length;
    return [id, { ...f, anfragen: rest }];
  }));
  return n ? { neu: { ...(a.neu as Obj), faeden: neu }, n: a.n + n } : a;
};

/**
 * Brevo-Ausgang (14.11., H2): Aufträge der Person raus — außer den Lösch-Aufträgen (Art. 17 in Brevo): die SIND die Löschung und tragen deshalb
 * die Adresse; sie fallen nach Erfolg selbst weg (lib/brevo/ausgang-server.ts).
 */
const brevoAusgangOhne: Wirkung = (cur, m) => {
  const alt = (cur && typeof cur.auftraege === 'object' && cur.auftraege && !Array.isArray(cur.auftraege) ? cur.auftraege : {}) as Obj;
  let n = 0;
  const neu: Obj = {};
  for (const [k, v] of Object.entries(alt)) {
    if ((v as { art?: string })?.art !== 'loeschen' && nenntPerson(v, m)) { n++; continue; }
    neu[k] = v;
  }
  return { neu: n ? { ...cur, auftraege: neu } : cur, n };
};

/** Brevo P5: Probelauf — Einträge mit der Kontakt-Kennung der Person raus (rein, lib/brevo/probelauf.ts). */
const brevoProbelaufOhne: Wirkung = (cur, m) => {
  if (!cur) return { neu: cur, n: 0 };
  const r = probeOhneKontakt(probeLesen(cur), [m.id]);
  return { neu: r.n ? (r.bestand as unknown as Obj) : cur, n: r.n };
};

/**
 * Die weiteren Speicher — Name, Dateimuster, Behandlung. Das Register (lib/crm/speicher-register.ts) verweist hierher;
 * der Wächtertest prüft, dass jede Behandlung „entfernen“/„tilgen“ eine Wirkung hat.
 */
export const WEITERE_SPEICHER: readonly WeitererSpeicher[] = [
  { name: 'netzwerk', muster: /^netzwerk$/, behandlung: 'entfernen', wirkung: netzwerkOhne },
  { name: 'kunden', muster: /^kunden$/, behandlung: 'entfernen', wirkung: identRaus('kunden') },
  { name: 'stammdaten', muster: /^stammdaten$/, behandlung: 'entfernen', wirkung: identRaus('personen', 'partner', 'konten') },
  { name: 'prospects', muster: /^prospects$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'inbox-absender', muster: /^inbox-absender$/, behandlung: 'entfernen', wirkung: tilgen }, // Schlüssel = Adresse → fällt weg
  { name: 'inbox-triage', muster: /^inbox-triage$/, behandlung: 'entfernen', wirkung: mapRaus },
  { name: 'apple-mail-cache', muster: /^apple-mail-cache$/, behandlung: 'entfernen', wirkung: eintraegeRaus('daten') },
  { name: 'm365-postfach', muster: /^m365-postfach$/, behandlung: 'entfernen', wirkung: eintraegeRaus('mails') },
  { name: 'microsoft-inbox', muster: /^microsoft-inbox$/, behandlung: 'entfernen', wirkung: eintraegeRaus('emails') },
  { name: 'calendar-cache', muster: /^calendar-cache$/, behandlung: 'nur-in-apple', wirkung: inAppleZaehlen },
  { name: 'kalender-icloud', muster: /^kalender-icloud$/, behandlung: 'nur-in-apple', wirkung: inAppleZaehlen },
  { name: 'apple-reminders-cache', muster: /^apple-reminders-cache$/, behandlung: 'nur-in-apple', wirkung: inAppleZaehlen },
  { name: 'apple-contacts-cache', muster: /^apple-contacts-cache$/, behandlung: 'nur-in-apple', wirkung: inAppleZaehlen },
  // Google Kalender (03.10.): Spiegel der Termine je Person — Wahrheit ist Google (Löschung dort), hier nur gezählt.
  { name: 'kalender-google--*', muster: /^kalender-google--[a-z0-9-]+$/, behandlung: 'nur-in-apple', wirkung: inGoogleZaehlen },
  // Weitere Google-Konten (30.10.): `{ kalender: { kennung: { events } } }` — gezählt, nie geändert (Löschung nur in Google).
  { name: 'kalender-google-zusatz--*', muster: /^kalender-google-zusatz--[a-z0-9-]+$/, behandlung: 'nur-in-apple', wirkung: inZusatzZaehlen },
  // iCloud je Person (06.10.): Spiegel der eigenen iCloud-Kalender — Wahrheit ist Apple (Löschung dort), hier nur gezählt.
  { name: 'kalender-icloud--*', muster: /^kalender-icloud--[a-z0-9-]+$/, behandlung: 'nur-in-apple', wirkung: inAppleZaehlen },
  // Gmail in der Inbox (03.10.): Spiegel je Person (Köpfe, Texte) — Nachrichten, die die Person nennen, raus; das Original bleibt in Gmail.
  { name: 'gmail-stand--*', muster: /^gmail-stand--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: mapEintraegeRaus('koepfe'), original: true },
  { name: 'gmail-text--*', muster: /^gmail-text--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: mapEintraegeRaus('texte') },
  // Social (28.10.): Kommentare/DMs von Instagram — Einträge, die die Person nennen, raus (Original bleibt bei Instagram); Werkstatt-Transkripte tilgen.
  // 02.11. (Prüfung A, Fund 6): dazu der Verweis „als Anfrage übernommen → Akte“ am Faden, wenn er auf die Person zeigt.
  { name: 'social-community--*', muster: /^social-community--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: communityOhneAnfrage },
  { name: 'social-werkstatt--*', muster: /^social-werkstatt--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  // Inbox 2 (06.10.): IMAP-Spiegel je Person (Köpfe, Texte) wie Gmail; Inbox-Zustand: Absender-Adresse fällt weg, Kontakt-Kennung getilgt.
  { name: 'imap-stand--*', muster: /^imap-stand--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: mapEintraegeRaus('koepfe'), original: true },
  { name: 'imap-text--*', muster: /^imap-text--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: mapEintraegeRaus('texte') },
  { name: 'inbox-zustand--*', muster: /^inbox-zustand--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: inboxZustandOhne, zaehlen: (cur, m) => inboxZustandOhne(cur, m).n },
  // Inbox teilen (08.10.): Übergaben (Kopien) — eine Übergabe, die die Person nennt, fällt ganz weg (das Original bleibt im Postfach der
  // übergebenden Person, dort räumt der Spiegel-Eintrag oben); der gemeinsame Zustand der Team-Postfächer wie der Inbox-Zustand je Person.
  { name: 'inbox-uebergaben--*', muster: /^inbox-uebergaben--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: eintraegeRaus('uebergaben') },
  { name: 'inbox-geteilt--*', muster: /^inbox-geteilt--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: inboxZustandOhne, zaehlen: (cur, m) => inboxZustandOhne(cur, m).n },
  // WhatsApp Business (07.10.): Spiegel der Business-Nummer — Nachrichten mit einer Nummer der Person bzw. die sie nennen raus; bei Meta
  // liegen Nachrichten höchstens 30 Tage (kein „dort löschen“). Medien dieser Nachrichten löscht der nächste Takt (Dateien ohne Nachricht).
  { name: 'whatsapp-spiegel', muster: /^whatsapp-spiegel$/, behandlung: 'entfernen', wirkung: (cur, m) => waOhnePerson(cur, m, nenntPerson), zaehlen: (cur, m) => waZaehlen(cur, m, nenntPerson) },
  // Brevo Paket C (13.11.): Karten „Neuer Kunde: Projekt starten“ — eine Karte, die die Person nennt (Name, Mail, Kennung nach dem Start), fällt
  // ganz weg; `gesehen` (nur Deal-Kennungen) bleibt, damit dieselbe Karte nicht neu entsteht. Das Original liegt in Brevo — dort löschen.
  { name: 'brevo-gewonnen--*', muster: /^brevo-gewonnen--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: mapEintraegeRaus('karten') },
  // Brevo Paket E (13.11.): Ausgang MAKE OS → Brevo — Aufträge der Person (Kontakt-Kennung) fallen weg; was schon gesendet ist, liegt in Brevo — dort löschen.
  { name: 'brevo-ausgang', muster: /^brevo-ausgang$/, behandlung: 'entfernen', wirkung: brevoAusgangOhne },
  // Brevo P5 (14.11.): Probelauf „würde an Brevo gehen“ — Einträge der Person (Kontakt-Kennung) fallen weg.
  { name: 'brevo-probelauf', muster: /^brevo-probelauf$/, behandlung: 'entfernen', wirkung: brevoProbelaufOhne },
  // Brevo-Rückmeldungen (13.11.): Mail-Stufen je Kontakt-Kennung fallen weg; wartende Ereignisse in der Eingangs-Schlange (tragen die Adresse) ebenso.
  // `gesehen` (nur Fingerabdrücke der Ereignisse) und die Zähler (nur Zahlen) bleiben. Was in Brevo liegt, zeigt/löscht Brevo.
  { name: 'brevo-rueckmeldungen', muster: /^brevo-rueckmeldungen$/, behandlung: 'entfernen', wirkung: brevoRueckmeldungOhne },
  { name: 'brevo-rueckmeldung-eingang', muster: /^brevo-rueckmeldung-eingang$/, behandlung: 'entfernen', wirkung: brevoEingangOhne },
  // Rückmeldungen ohne Kontakt (14.11., N1): Einträge mit einer Adresse der Person raus.
  { name: 'brevo-unzugeordnet', muster: /^brevo-unzugeordnet$/, behandlung: 'entfernen', wirkung: brevoUnzugeordnetOhne },
  // Brevo-Newsletter-Liste (14.11.): wen MAKE OS auf die Liste gesetzt hat — die Person wird zum Herunternehmen vorgemerkt (Takt, Art. 17/19).
  { name: 'brevo-newsletter-liste', muster: /^brevo-newsletter-liste$/, behandlung: 'entfernen', wirkung: brevoNewsletterListeOhne, zaehlen: (cur, m) => listeOhnePerson(listeLesen(cur), { id: m.id, emails: m.emails }).n },
  { name: 'kemaris-calendar', muster: /^kemaris-calendar$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'kalender-bezug', muster: /^kalender-bezug$/, behandlung: 'entfernen', wirkung: kalenderBezugOhne },
  { name: 'meetings', muster: /^meetings$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'zoe-verlauf', muster: /^zoe-verlauf$/, behandlung: 'tilgen', wirkung: tilgen },
  // Art. 15 zählt nur, was Manni noch weiß — vergessene Fakten (Altbestand trägt dort noch den Satz, bis zum nächsten Schreiben) nie (Nachschliff 09.10.).
  { name: 'zoe-gedaechtnis', muster: /^zoe-gedaechtnis$/, behandlung: 'entfernen', wirkung: eintraegeRaus('fakten'), zaehlen: (cur, m) => tilgeTief({ ...cur, fakten: liste(cur, 'fakten').filter(f => !(f as Obj)?.geloeschtAm) }, m).n },
  { name: 'zoe-gedaechtnis--*--business', muster: /^zoe-gedaechtnis--[a-z0-9-]+--business$/, behandlung: 'entfernen', wirkung: eintraegeRaus('fakten'), zaehlen: (cur, m) => tilgeTief({ ...cur, fakten: liste(cur, 'fakten').filter(f => !(f as Obj)?.geloeschtAm) }, m).n },
  { name: 'zoe-gedaechtnis--*--privat', muster: /^zoe-gedaechtnis--[a-z0-9-]+--privat$/, behandlung: 'entfernen', wirkung: eintraegeRaus('fakten'), zaehlen: (cur, m) => tilgeTief({ ...cur, fakten: liste(cur, 'fakten').filter(f => !(f as Obj)?.geloeschtAm) }, m).n },
  { name: 'zoe-gedaechtnis--*--neutral', muster: /^zoe-gedaechtnis--[a-z0-9-]+--neutral$/, behandlung: 'entfernen', wirkung: eintraegeRaus('fakten'), zaehlen: (cur, m) => tilgeTief({ ...cur, fakten: liste(cur, 'fakten').filter(f => !(f as Obj)?.geloeschtAm) }, m).n },
  { name: 'zoe-protokoll', muster: /^zoe-protokoll$/, behandlung: 'entfernen', wirkung: eintraegeRaus('eintraege') },
  { name: 'zoe-protokoll--*--business', muster: /^zoe-protokoll--[a-z0-9-]+--business$/, behandlung: 'entfernen', wirkung: eintraegeRaus('eintraege') },
  { name: 'zoe-protokoll--*--privat', muster: /^zoe-protokoll--[a-z0-9-]+--privat$/, behandlung: 'entfernen', wirkung: eintraegeRaus('eintraege') },
  { name: 'zoe-protokoll--*--unklar', muster: /^zoe-protokoll--[a-z0-9-]+--unklar$/, behandlung: 'entfernen', wirkung: eintraegeRaus('eintraege') },
  // Stapel (18.12.): Altbestand UND die Fächer je Haushalt/Bereich (lib/manni/stapel-ablage.ts `STAPEL_MUSTER`).
  { name: 'zoe-stapel', muster: /^zoe-stapel$/, behandlung: 'entfernen', wirkung: eintraegeRaus('vorschlaege') },
  { name: 'zoe-stapel--*--business', muster: /^zoe-stapel--[a-z0-9-]+--business$/, behandlung: 'entfernen', wirkung: eintraegeRaus('vorschlaege') },
  { name: 'zoe-stapel--*--privat', muster: /^zoe-stapel--[a-z0-9-]+--privat$/, behandlung: 'entfernen', wirkung: eintraegeRaus('vorschlaege') },
  { name: 'zoe-stapel--*--unklar', muster: /^zoe-stapel--[a-z0-9-]+--unklar$/, behandlung: 'entfernen', wirkung: eintraegeRaus('vorschlaege') },
  { name: 'zoe-auftraege', muster: /^zoe-auftraege$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'zoe-auftraege--*--business', muster: /^zoe-auftraege--[a-z0-9-]+--business$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'zoe-auftraege--*--privat', muster: /^zoe-auftraege--[a-z0-9-]+--privat$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'zoe-auftraege--*--unklar', muster: /^zoe-auftraege--[a-z0-9-]+--unklar$/, behandlung: 'tilgen', wirkung: tilgen },
  // Geführte Abläufe (18.12., lib/ablauf): die Kennung der Person in Schritten/Daten wird getilgt — der Ablauf der Nutzerin bleibt.
  { name: 'ablaeufe--*--business', muster: /^ablaeufe--[a-z0-9-]+--business$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'ablaeufe--*--privat', muster: /^ablaeufe--[a-z0-9-]+--privat$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'zoe-empfang', muster: /^zoe-empfang$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'zoe-empfang--*--business', muster: /^zoe-empfang--[a-z0-9-]+--business$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'zoe-empfang--*--privat', muster: /^zoe-empfang--[a-z0-9-]+--privat$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'zoe-empfang--*--beide', muster: /^zoe-empfang--[a-z0-9-]+--beide$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'zoe-entscheidungen--*', muster: /^zoe-entscheidungen--[a-z0-9-]+--\d{4}-\d{2}$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'aenderungsprotokoll--*', muster: /^aenderungsprotokoll--[a-z0-9-]+--\d{4}-\d{2}$/, behandlung: 'tilgen', wirkung: tilgen },
  // Lese-Protokoll (05.10., lib/store/leseprotokoll.ts): nur Fingerabdrücke — die der Person → c#geloescht, der Zugriff bleibt belegt.
  { name: 'leseprotokoll--*', muster: /^leseprotokoll--[a-z0-9-]+--\d{4}-\d{2}$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'crm-import-laeufe--*', muster: /^crm-import-laeufe--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'agent-log', muster: /^agent-log$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'client-fehler', muster: /^client-fehler$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'meldungen--*', muster: /^meldungen--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  // Agenten-Bereich und Medien unterwegs (08.10. spät, Paket 0 „Vertrag“): Threads, Werkstatt, Hintergrundaufgaben, Medien-Metadaten können
  // Dritte nennen — getilgt, der Eintrag bleibt (lib/agenten/typen.ts). Die Pakete 1/3/5 brauchen hier nichts mehr.
  { name: 'agenten-faeden--*', muster: /^agenten-faeden--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  // E3 (09.10.): je Thread eine Datei (der Index oben trägt nur Köpfe) — getilgt in der Sperre des Index der Person.
  { name: 'agenten-faden--*', muster: /^agenten-faden--[a-z0-9-]+--fd-[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen, aussen: b => { const m = /^agenten-faden--([a-z0-9-]+?)--fd-/.exec(b); return m ? `agenten-faeden--${m[1]}` : null; } },
  { name: 'agenten-skills--*', muster: /^agenten-skills--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'agenten-skills-privat--*', muster: /^agenten-skills-privat--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'agenten-plan--*', muster: /^agenten-plan--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'medien--*', muster: /^medien--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'medien-privat--*', muster: /^medien-privat--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  // Anbieter-Tor (09.10., Nahtstellen-Prüfung): Auftragstexte der KI-Medien und Frage/Bericht/Quellen eines Tiefenberichts können Dritte
  // nennen — getilgt, der Eintrag bleibt (Frist des Tiefenberichts 30 Tage, KI-Medien Papierkorb).
  { name: 'ki-medien--*', muster: /^ki-medien--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'ki-tiefenbericht--*', muster: /^ki-tiefenbericht--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  // Übergabe-Journal (03.10., netz-recht): Kennungen der Person in `kontaktIds` → „[gelöscht]“, der Nachweis der Übergabe bleibt.
  { name: 'uebergabe-journal--*', muster: /^uebergabe-journal--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  // Formular „Angebot anfordern“ (25.10.): Kennung am Eingang → „[gelöscht]“, Empfänger-Fingerabdruck weg; der Nachweis der Sendung bleibt.
  { name: 'angebot-formular--*', muster: /^angebot-formular--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: formularEingaengeOhne,
    zaehlen: (cur, m) => liste((cur ?? {}) as Obj, 'eingaenge').filter(x => (x as Obj)?.kontaktId === m.id).length },
  // Follow-up-Regeln (19.12., lib/crm/followup-regel.ts): die Regeln an dieser Person fallen ganz weg (Kennung, Adresse, vorab freigegebener Mailtext) —
  // danach sendet nichts mehr an sie. Art. 15 zählt sie.
  { name: 'followup-regeln--*', muster: /^followup-regeln--[a-z0-9-]+$/, behandlung: 'entfernen',
    wirkung: (cur, m) => { const alt = liste(cur, 'regeln'); const regeln = alt.filter(x => !((x as Obj)?.kontaktId === m.id || m.emails.includes(String((x as Obj)?.an ?? '')))); const n = alt.length - regeln.length; return { neu: n ? { ...cur, regeln } : cur, n }; },
    zaehlen: (cur, m) => liste((cur ?? {}) as Obj, 'regeln').filter(x => (x as Obj)?.kontaktId === m.id || m.emails.includes(String((x as Obj)?.an ?? ''))).length },
  // Bausteine bestellen (31.10.): nicht gelieferte Bestellungen der Person raus; gelieferte behalten die Rechnungsdaten (Telefon und Kartei-Bezug getilgt).
  { name: 'baustein-bestellungen', muster: /^baustein-bestellungen$/, behandlung: 'tilgen', wirkung: bestellungenOhne, zaehlen: bestellungenZaehlen },
  // Kampagne „Homepage“ (30.10.): Funde, die die Person nennen (Kennung, Mail, Name), fallen weg (lib/funde).
  { name: 'kampagne-funde--*', muster: /^kampagne-funde--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: eintraegeRaus('funde'),
    zaehlen: (cur, m) => liste((cur ?? {}) as Obj, 'funde').filter(x => (x as Obj)?.kontaktId === m.id || (!!(x as Obj)?.email && m.emails.includes(String((x as Obj).email)))).length },
  // Kampagnen-Motor (31.10.): Mail-Entwürfe/Druckliste, die die Person nennen (Ziel-Kennung, Adresse, Name), fallen weg; ihr Stand der Willkommensstrecke auch.
  { name: 'kampagnen-post--*', muster: /^kampagnen-post--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: (cur, m) => {
      const r = eintraegeRaus('eintraege')(cur, m);
      const w = ((r.neu ?? {}) as Obj).willkommen as Obj | undefined;
      if (!w || !(m.id in w)) return r;
      const { [m.id]: _weg, ...rest } = w;
      return { neu: { ...(r.neu as Obj), willkommen: rest }, n: r.n + 1 };
    },
    zaehlen: (cur, m) => liste((cur ?? {}) as Obj, 'eintraege').filter(x => ((x as Obj)?.ziel as Obj | undefined)?.id === m.id || (!!((x as Obj)?.an as Obj | undefined)?.email && m.emails.includes(String(((x as Obj).an as Obj).email)))).length },
  // Vertrieb › Verträge (01.11.): Entwürfe der Person fallen weg; fertige Verträge bleiben als Geschäftsunterlage (§ 257 HGB) mit gelöstem Bezug,
  // Name/Adressen getilgt (lib/vertraege/modell.ts `vertraegePersonOhne`).
  { name: 'vertraege--*', muster: /^vertraege--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: vertraegeOhne,
    zaehlen: (cur, m) => liste((cur ?? {}) as Obj, 'vertraege').filter(x => (x as Obj)?.kontaktId === m.id).length },
  // Gesellschafts-Register (04.10.): Kontakt-Kennungen in Gesellschaftern/Vertragsparteien → „[gelöscht]“, der Eintrag bleibt.
  { name: 'gesellschaften--*', muster: /^gesellschaften--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  // Austausch am Meilenstein (30.09.): Nachrichten, Notiz, Link-Titel können Dritte nennen — getilgt, der Raum bleibt.
  { name: 'meilenstein-raum--*', muster: /^meilenstein-raum--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'absichten--*', muster: /^absichten--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: absichtenTilgen },
  // Ereignisse (09.10., E1): nur Kennungen — Einträge, deren Bezug die Kennung der Person trägt, fallen weg (lib/ereignisse).
  { name: 'ereignisse--*', muster: /^ereignisse--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: eintraegeRaus('eintraege') },
  // Prozesse (21.10., B1): Eingänge der Webhooks (fremder Text, z. B. ein Formular) — die Eingänge, die die Person nennen, fallen weg; Adressen und
  // Fingerabdrücke der Schlüssel bleiben (keine Personendaten).
  { name: 'prozesse-webhook--*', muster: /^prozesse-webhook--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: eintraegeRaus('eingaenge') },
  // Prozesse · Läufe (21.10., C1): nur Kennungen — die der Person werden „[gelöscht]“ (Fall, Bezug des Ereignisses); der Lauf endet im nächsten Takt
  // („Fall weg“), Status und Zeitpunkte bleiben als Nachweis.
  { name: 'prozess-laeufe--*', muster: /^prozess-laeufe--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  // Terminbuchungen (29.09., K4): die Buchungen der Person fallen weg (Name, Adresse, Kontakt-Kennung); Seiten bleiben.
  { name: 'buchung--*', muster: /^buchung--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: eintraegeRaus('buchungen') },
  // Innovations-Check der Website (24.10.): Sitzungen mit einer Adresse der Person fallen ganz weg (Antworten, Kontakt, Ergebnis).
  { name: 'check-sitzungen', muster: /^check-sitzungen$/, behandlung: 'entfernen', wirkung: eintraegeRaus('sitzungen') },
  // Newsletter-Anmeldung über die Website (30.10.): Anmeldungen mit einer Adresse der Person fallen ganz weg (der Nachweis lag ohnehin an der Akte).
  { name: 'newsletter-anmeldungen', muster: /^newsletter-anmeldungen$/, behandlung: 'entfernen', wirkung: eintraegeRaus('anmeldungen') },
  // Warteliste der privaten Landingpage (28.11.): Einträge mit einer Adresse bzw. dem Namen der Person fallen ganz weg.
  { name: 'warteliste', muster: /^warteliste$/, behandlung: 'entfernen', wirkung: eintraegeRaus('eintraege') },
  // Website-Eingänge (02.11., Prüfung A): Eingangszeilen mit einer Adresse bzw. dem Namen der Person fallen ganz weg.
  { name: 'website-eingang', muster: /^website-eingang$/, behandlung: 'entfernen', wirkung: eintraegeRaus('eintraege') },
  // Fulfillment (10.10., FULFILLMENT_KONZEPT.md 8.1): Fall (Stakeholder-Kennung getilgt, Notiz weg), Kunde (Antworten/Puls/Unterlagen, die die
  // Person nennen, raus), Dossier (getilgt), Personenkarten (Karten der Person raus).
  { name: 'fulfillment-faelle--*', muster: /^fulfillment-faelle--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: fulfillmentFaelleOhne },
  { name: 'fulfillment-kunde--*', muster: /^fulfillment-kunde--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: fulfillmentKundeOhne },
  { name: 'fulfillment-dossiers--*', muster: /^fulfillment-dossiers--[a-z0-9-]+$/, behandlung: 'tilgen', wirkung: tilgen },
  { name: 'fulfillment-personen--*', muster: /^fulfillment-personen--[a-z0-9-]+$/, behandlung: 'entfernen', wirkung: eintraegeRaus('karten') },
];

/**
 * Fulfillment-Fälle (10.10., FULFILLMENT_KONZEPT.md 8.1): der Stakeholder-Eintrag der Person bleibt (Rolle, Einfluss, Haltung — der Fall braucht
 * die Karte), ihre Kennung wird „[gelöscht]“, die Notiz fällt weg; Nennungen in Freitexten werden getilgt. Der Fall selbst bleibt.
 */
function fulfillmentFaelleOhne(cur: Obj, m: PersonMerkmale): { neu: Obj; n: number } {
  const faelle = cur?.faelle && typeof cur.faelle === 'object' && !Array.isArray(cur.faelle) ? cur.faelle as Obj : null;
  let n = 0;
  let basis = cur;
  if (faelle) {
    let anders = false;
    const neu: Obj = {};
    for (const [k, f] of Object.entries(faelle)) {
      const st = Array.isArray((f as Obj)?.stakeholder) ? (f as Obj).stakeholder as Obj[] : null;
      if (!st?.some(s => s?.kontaktId === m.id)) { neu[k] = f; continue; }
      anders = true;
      neu[k] = { ...(f as Obj), stakeholder: st.map(s => { if (s?.kontaktId !== m.id) return s; n++; const { notiz: _notiz, ...rest } = s; return { ...rest, kontaktId: GELOESCHT }; }) };
    }
    if (anders) basis = { ...cur, faelle: neu };
  }
  const t = tilgeTief(basis, m);
  return { neu: t.wert, n: n + t.n };
}
/** Fulfillment-Kunde (10.10.): Formular-Antworten, Puls-Anfragen/-Antworten und Unterlagen-Metadaten, die die Person nennen, fallen weg (Links bleiben). */
function fulfillmentKundeOhne(cur: Obj, m: PersonMerkmale): { neu: Obj; n: number } {
  let o = cur, n = 0;
  for (const feld of ['formulare', 'pulsAnfragen', 'puls', 'unterlagen']) {
    const r = ohneNennung(liste(o, feld), m);
    if (r.n) { o = { ...o, [feld]: r.liste }; n += r.n; }
  }
  const t = tilgeTief(o, m);
  return { neu: t.wert, n: n + t.n };
}
/** Welcher weitere Speicher gilt für diesen Bestandsnamen? */
export const weitererSpeicher = (bestand: string) => WEITERE_SPEICHER.find(s => s.muster.test(bestand)) ?? null;

/** Läuft der Mac-Zulieferer noch (lib/zulieferer/server.ts)? Unklar → ja (dann bleibt es beim Zählen, wie bisher). */
async function zuliefererLaeuft(): Promise<boolean> {
  try { return await (await import('@/lib/zulieferer/server')).zuliefererAktiv(); } catch { return true; }
}

async function bestandsNamen(): Promise<string[]> {
  const namen = await fs.readdir(datenOrdner()).catch(() => [] as string[]);
  return namen.filter(n => n.endsWith('.json')).map(n => n.slice(0, -5)).sort();
}

/**
 * Art. 17 über alle weiteren Speicher (nur solche, die es gibt — nie einen leeren anlegen). Je Speicher EINE Sperre.
 * Liefert je Speicher die Zahl der Änderungen. Fehler in einem Speicher halten die anderen nicht auf (Log); ein
 * zweiter Lauf räumt Reste.
 */
export async function weitereEntfernen(m: PersonMerkmale): Promise<{ speicher: Record<string, number>; fehler: string[]; nurInApple: Record<string, number> }> {
  const speicher: Record<string, number> = {};
  const nurInApple: Record<string, number> = {};
  const fehler: string[] = [];
  for (const name of await bestandsNamen()) {
    const s = weitererSpeicher(name);
    if (!s) continue;
    if (s.behandlung === 'nur-in-apple') {
      // Mac-Spiegel bei abgeschaltetem Zulieferer (08.10., Lücke 10): eingefroren → hier wirklich entfernen; das Original in Apple
      // zählt weiter als „dort löschen“.
      if (MAC_SPIEGEL.has(name) && !(await zuliefererLaeuft())) {
        try {
          let n = 0;
          await updateJson<Obj>(name, cur => {
            if (!cur || typeof cur !== 'object') return cur as unknown as Obj;
            const r = macSpiegelRaus(cur, m);
            n = r.n;
            return r.n ? r.neu : cur;
          });
          if (n) { speicher[name] = n; nurInApple[name] = n; }
        } catch (e) {
          fehler.push(name);
          console.error(`[art17] ${name}:`, e instanceof Error ? e.message : e);
        }
        continue;
      }
      // Nie schreiben — nur zählen, damit der Mensch in Apple löschen kann (Register: „ausgenommen: Löschung nur in Apple“).
      const cur = await loadJson<Obj>(name).catch(() => null);
      const n = cur && typeof cur === 'object' ? s.wirkung(cur, m).n : 0;
      if (n) nurInApple[name] = n;
      continue;
    }
    try {
      let n = 0;
      const tilgeHier = () => updateJson<Obj>(name, cur => {
        if (!cur || typeof cur !== 'object') return cur as unknown as Obj;
        const r = s.wirkung(cur, m);
        n = r.n;
        return r.n ? r.neu : cur;
      });
      const aussen = s.aussen?.(name) ?? null;
      if (aussen) await mitBestandSperre(aussen, async () => { await tilgeHier(); }); else await tilgeHier();
      if (n) speicher[name] = n;
      if (n && s.original) nurInApple[name] = n;
    } catch (e) {
      fehler.push(name);
      console.error(`[art17] ${name}:`, e instanceof Error ? e.message : e);
    }
  }
  const a = await archivTilgen(m);
  for (const [k, v] of Object.entries(a.speicher)) speicher[k] = v;
  fehler.push(...a.fehler);
  return { speicher, fehler, nurInApple };
}

/** Art. 15: in welchen weiteren Speichern die Person vorkommt (nur Zahlen je Speicher, keine Inhalte). */
export async function weitereAufzaehlen(m: PersonMerkmale): Promise<Record<string, number>> {
  const raus: Record<string, number> = {};
  for (const name of await bestandsNamen()) {
    if (!weitererSpeicher(name)) continue;
    const cur = await loadJson<unknown>(name).catch(() => null);
    if (cur === null) continue;
    const s = weitererSpeicher(name)!;
    const n = s.zaehlen && typeof cur === 'object' ? s.zaehlen(cur as Obj, m) : tilgeTief(cur, m).n;
    if (n) raus[name] = n;
  }
  return raus;
}

// ── Archiv (<daten>/archiv): Umzugs-Kopien mit Personenbezug tilgen ───────────
// Die Kopien „CRM vor Brain-Umzug“, „vor Kennungs-Umzug“ und „vor Firmen zusammenführen“ tragen Kartei und CRM (`kontakte.kontakte`) — Art. 17 nimmt die Person auch dort heraus (Kartei-Eintrag
// weg, Rest getilgt); die Kopie bleibt, bis ihre Löschfrist (archiv-umzug, 30 Tage) sie entfernt.

async function archivTilgen(m: PersonMerkmale): Promise<{ speicher: Record<string, number>; fehler: string[] }> {
  const speicher: Record<string, number> = {};
  const fehler: string[] = [];
  const ordner = path.join(datenOrdner(), 'archiv');
  const dateien = (await fs.readdir(ordner).catch(() => [] as string[])).filter(d => d.endsWith('.json'));
  if (!dateien.length) return { speicher, fehler };
  const { archivLesen, archivSchreiben } = await import('@/lib/store/archiv');
  for (const d of dateien) {
    try {
      const inhalt = await archivLesen<Obj>(d);
      let n = 0;
      let neu: Obj = inhalt;
      const k = (inhalt?.kontakte as { kontakte?: { id?: string }[] } | null)?.kontakte;
      if (Array.isArray(k) && k.some(x => x?.id === m.id)) { neu = { ...inhalt, kontakte: { ...(inhalt.kontakte as Obj), kontakte: k.filter(x => x?.id !== m.id) } }; n++; }
      const t = tilgeTief(neu, m);
      n += t.n;
      if (n) { await archivSchreiben(d, t.wert); speicher[`archiv/${d}`] = n; }
    } catch (e) {
      fehler.push(`archiv/${d}`);
      console.error(`[art17] archiv/${d}:`, e instanceof Error ? e.message : e);
    }
  }
  return { speicher, fehler };
}
