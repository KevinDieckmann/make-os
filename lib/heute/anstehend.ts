// ─── Heute & Glocke: was ansteht — reine Regeln (K6a, 29.09.) ─────────────────
// Kalender-Verbindungskarte, Verbindungen 8/9 (KALENDER_VERBINDUNGEN.md): Glocke und Heute kannten nur Aufgaben und
// Geburtstage. Jetzt sehen beide dasselbe, abgeleitet aus den vorhandenen Quellen — NICHTS wird kopiert oder gespeichert:
//   termine       kommende Termine heute (iCloud-Stand, maskiert, `betrifft` wie die Verfügbarkeit; abgesagte/abgelehnte
//                 nicht — R-K1 #68; Arbeitsort nicht)
//   nachbereiten  Termine der letzten Tage ohne festgehaltenes Ergebnis — Regel `nachbereitung` (lib/crm/erfassen.ts),
//                 Meeting-Zeit aus dem Termin
//   fristen       Stichtage aus lib/kalender/eintraege.ts `fristen` (Kündigungsfrist über `mandatFristen`, EINE Rechnung):
//                 heute/morgen, Kündigungsfristen mit Vorlauf (Kalender-Einstellungen `kuendigungVorlaufTage`)
//   followups     fällige Follow-ups aus `faellige` (lib/crm/followup.ts — EINE Quelle für alle Nachfass-Stellen, auch die
//                 Wiedervorlage geparkter Deals); ohne Kadenz (die steht in der Power Hour) und ohne Follow-ups mit
//                 verknüpfter Aufgabe (die Aufgabe führt und meldet sich selbst — „Follow-up = Aufgabe“)
//   buchungen     offene Buchungsanfragen der eigenen Buchungsseiten (die Glocke hat dafür schon die gespeicherte
//                 Meldung „Terminanfrage“ — hier nur für Heute)
//   vorschlaege   Kalender-Vorschläge im Manni-Stapel (Zahl, Link in den Stapel)
//   geburtstage   Geburtstage ab heute (14 Tage, Familie mit längerem Vorlauf ab dessen Beginn) — auf Heute NUR hier (die
//                 Anlässe-Zeile zeigt dort nur Feiertage, F2 M2). Geschenk: Familie → der „Wichtige Tag“ (Vorlauf, Aktion,
//                 erledigt je Jahr, lib/familie/logik.ts) ist die Quelle; CRM → Aufgabe mit `bezug.kontaktId` + `anlass`
//                 (Kennung Kontakt+Jahr, `geschenkStand`), erst der Klick legt an
// Die Glocke leitet daraus Meldungen ab (lib/meldungen/regeln.ts `anstehendAbleiten`); Heute zeigt die Liste
// (components/os/heute/Anstehend.tsx über GET /api/heute/anstehend).

import type { TerminMitBezug } from '@/lib/kalender/bezug';
import type { Frist } from '@/lib/kalender/eintraege';
import type { Faellig } from '@/lib/crm/followup';
import type { Nachbereitung } from '@/lib/crm/erfassen';
import { geburtstagFuer, type Geburtstag, type AnlassAktion } from '@/lib/kalender/geburtstag';
import type { TerminZeit } from '@/lib/crm/aktivitaeten';
import { WEG } from '@/lib/wege';
import { tagPlus } from '@/lib/kalender/zeit';
import { laufzeitAbgelaufen, laufzeitAufgabeId, mandatFristen, LAUFZEIT_ABGELAUFEN } from '@/lib/crm/kunden';
import { bereichVonGesellschaft } from '@/lib/einheiten';
import type { Mandat } from '@/lib/crm/typen';

/** `bereich` (10.10.): Bereich des Kalenders (lib/kalender/space.ts `spaceVonKalender`) — für die Sicht Privat · Business. */
/** `mitKontakt` (23.12., Vertriebs-Block im Briefing): der Termin trägt einen Bezug auf einen Kontakt der Kartei (Kennung oder Gast) — nur das Zeichen, nie die Kennung. */
export interface ATermin { id: string; titel: string; start: string; ende: string; ganztags: boolean; ort?: string; art: string; href: string; laeuft: boolean; bereich?: 'privat' | 'business'; mitKontakt?: true }
/** `business` (08.10., Lücke 7): eine Business-Frist — die Glocke hält sie in einer Business-freien Zeit zurück. */
export interface AFrist { id: string; art: Frist['art'] | 'event'; tag: string; titel: string; unter?: string; href: string; inTagen: number; kuendigung?: true; business?: true }
export interface AFollowup { id: string; text: string; name: string; faellig: string; uhrzeit?: string; tageUeber: number; quelle: string; href: string }
export interface ANachbereiten { kontaktId: string; name: string; titel: string; tag: string; zeit?: string; href: string }
/** `lange`/`bald` (02.11., Prüfung A Fund 1): wartet seit über 24 h bzw. der Termin ist in unter 24 h — die Glocke erinnert (abgeleitet). */
/** `fremd` (R2-1 Fund 5): die Seite gehört einer anderen Person — gezeigt, weil diese Person die Arbeit steuern darf und die Anfrage über 24 h wartet. */
export interface ABuchung { id: string; titel: string; start: string; href: string; lange?: true; bald?: true; fremd?: true }
export interface AGeburtstag {
  id: string; name: string; tag: string; alter?: number; href: string; herkunft: Geburtstag['herkunft']; kontaktId?: string; menschId?: string;
  /** Vorschlag: Geschenk-Aufgabe (CRM) bzw. „Geschenk vormerken“ (Familie) mit dieser Deadline (10 Tage vorher, frühestens heute). */
  aufgabeTag: string;
  /** Familie: der Wichtige Tag dazu — `ab` = Geburtstag − Vorlauf, `erledigt` für dieses Jahr (F2 M2). */
  anlass?: { tagId: string; aktion: AnlassAktion; ab: string; erledigt: boolean };
}

/** Was in der Kundengewinnung auf die Person wartet (02.11., Prüfung D): Mail-Stapel, Druckliste, Homepage-Funde — nur Zahl, Satz, Ziel. */
/** `wieder` (R2-1 Fund 6): Leads aus verlorenen Deals, deren Wiedervorlage erreicht ist (abgeleitet, an die Zuständige des Leads). */
export interface AMotor { id: 'mails' | 'briefe' | 'funde' | 'wieder'; n: number; titel: string; href: string }

/** Danke-Mails, die zu einem Event bereitliegen (Netzwerken, 02.10.) — nur die Zahl und das Ziel. */
export interface ADanke { id: string; n: number; eventTitel: string; href: string }

export interface Anstehend {
  heute: string;
  termine: ATermin[];
  nachbereiten: ANachbereiten[];
  fristen: AFrist[];
  followups: AFollowup[];
  buchungen: ABuchung[];
  vorschlaege: AVorschlaege;
  geburtstage: AGeburtstag[];
  /** Danke-Mails nach einem Event (Netzwerken, 02.10.) — fehlt in älteren Ständen. */
  danke?: ADanke[];
  /** Kampagnen-Mails zur Freigabe, Briefe zum Drucken, Funde zum Prüfen (02.11.) — nur Business; fehlt in älteren Ständen. */
  motor?: AMotor[];
  /**
   * Zeiten der Termine hinter Meetings der letzten Tage (nur Schlüssel, auf die ein Meeting zeigt) — damit die Power Hour
   * „Wie lief's?“ aus der Kartei auf der Seite rechnen kann (lib/crm/erfassen.ts `nachbereitung` mit `termine`).
   */
  nachbereitZeiten: Record<string, TerminZeit>;
}

/** Offene Manni-Vorschläge (Zahlen). `jeBereich` (09.10. spät, lib/manni/bereich.ts): dieselben Zahlen je Bereich — „unklar“ zählt nur gesamt. */
export interface AVorschlaegeZahl { kalender: number; gesamt: number }
export interface AVorschlaege extends AVorschlaegeZahl { jeBereich?: { privat: AVorschlaegeZahl; business: AVorschlaegeZahl } }

/**
 * Wo die Kalender-Vorschläge im Stapel stehen (rein, 09.10. spät): alle in der Sicht Privat bzw. Business → dieser Bereich, sonst `undefined`
 * (der Link lässt die Sicht dann, wie sie ist) — für Glocke und Heute (`WEG.freigaben(undefined, ort)`), damit die Liste zeigt, was die Zahl
 * verspricht. Unklare zählen in beiden Sichten.
 */
export function vorschlagOrt(v: AVorschlaege | undefined): 'privat' | 'business' | undefined {
  const k = v?.kalender ?? 0;
  if (!k || !v?.jeBereich) return undefined;
  return v.jeBereich.privat.kalender === k ? 'privat' : v.jeBereich.business.kalender === k ? 'business' : undefined;
}

/**
 * „Steht an“ für EINE Sicht (08.10., Markttraktion Woche 2 · 4.10 — serverseitig, die Route filtert): Heute › Privat zeigte CRM-Follow-ups
 * und Business-Fristen. Privat: keine Follow-ups und Nachbereitungen (CRM = Business), keine Danke-Mails (Netzwerken), nur Privat-Fristen,
 * nur Geburtstage aus der Familie. Business: nur Business-Fristen, Geburtstage aus dem CRM. Manni-Vorschläge seit 09.10. spät nur die des
 * Bereichs und die unklaren (lib/manni/bereich.ts `passtZurSicht`). Seit 10.10. (Entscheidung 10.10.: „Business-Themen sind Business-Themen und Privat
 * Privat“) auch Termine nur aus Kalendern des Bereichs (`bereich`, ohne Angabe in beiden) und Buchungsanfragen nur im Business — vorher
 * blieben beide in jeder Sicht. Ohne Sicht (ältere Aufrufer) unverändert.
 */
export function anstehendFuerSpace(a: Anstehend, space: 'privat' | 'business' | null | undefined): Anstehend {
  // Nur die Zahlen des Bereichs — `jeBereich` bleibt (der andere Bereich mit 0), damit `vorschlagOrt` den Link in diesen Bereich setzt.
  const vorschlaege = (s: 'privat' | 'business'): AVorschlaege => {
    const z = a.vorschlaege.jeBereich?.[s] ?? { kalender: 0, gesamt: 0 }, null0 = { kalender: 0, gesamt: 0 };
    return { ...z, jeBereich: { privat: s === 'privat' ? z : null0, business: s === 'business' ? z : null0 } };
  };
  const termine = (s: 'privat' | 'business') => a.termine.filter(t => !t.bereich || t.bereich === s);
  if (space === 'privat') return { ...a, vorschlaege: vorschlaege('privat'), termine: termine('privat'), buchungen: [], followups: [], nachbereiten: [], danke: [], motor: [], nachbereitZeiten: {}, fristen: a.fristen.filter(f => !f.business), geburtstage: a.geburtstage.filter(g => g.herkunft !== 'crm') };
  if (space === 'business') return { ...a, vorschlaege: vorschlaege('business'), termine: termine('business'), fristen: a.fristen.filter(f => f.business), geburtstage: a.geburtstage.filter(g => g.herkunft === 'crm') };
  return a;
}
/** Sicht aus `?space=` — nur `privat`/`business`, alles andere = alles. */
export const anstehendSpaceAus = (v: string | null | undefined): 'privat' | 'business' | null => (v === 'privat' || v === 'business' ? v : null);

/**
 * „Wer heute dran ist“ (Heute-Widget) ohne Doppel (Woche 2 · 4.10): Zusagen/Follow-ups (Kategorie „Versprechen“) stehen schon in „Steht an“ —
 * das Widget zeigt die übrigen Karten der Power Hour und nennt nur die Zahl der Zusagen.
 */
export function dranOhneZusagen<T extends { kategorie: string }>(karten: readonly T[]): { karten: T[]; zusagen: number } {
  const zusagen = karten.filter(k => k.kategorie === 'versprechen').length;
  return { karten: karten.filter(k => k.kategorie !== 'versprechen'), zusagen };
}

/** So viele Tage vor dem Geburtstag steht die Geschenk-Aufgabe (Zusatzthema #12). */
export const GEBURTSTAG_VORLAUF = 10;
/** So weit schaut Heute nach Geburtstagen voraus (für den Vorschlag). */
export const GEBURTSTAG_FENSTER = 14;

const tageZwischen = (von: string, bis: string) => Math.round((Date.parse(`${bis}T12:00:00Z`) - Date.parse(`${von}T12:00:00Z`)) / 864e5);

/** Wessen Termin? — `wer` des Kalenders; gemeinsam zählt für beide (Abwesend/Arbeitsort nur für `von`). Wie K1 `betrifft`. */
export function betrifftPerson(t: { wer?: string; von?: string; art?: string }, person: string): boolean {
  if (t.wer === person) return true;
  if (t.wer !== 'beide') return false;
  if (t.art === 'abwesend' || t.art === 'arbeitsort') return !t.von || t.von === person;
  return true;
}

/**
 * Ein Routinen-Block im Kalender (Prüf-Fund 11.10.): von MAKE OS für eine Routine angelegt (UID `makeos-routine-…`, lib/planung/routinen-erinnerung.ts)
 * oder ein Block der Unterart „routine“. Er ist kein Termin — die Routine meldet sich schon selbst (Erinnerung, „Heute dran“); als Termin stünde sie
 * doppelt in Glocke, „Steht an“ und Briefing.
 */
export const ROUTINE_BLOCK_UID = 'makeos-routine-';
export const istRoutinenBlock = (t: { uid?: string; id?: string; blockArt?: string }): boolean =>
  t.blockArt === 'routine' || !!t.uid?.startsWith(ROUTINE_BLOCK_UID) || /(^|\|)makeos-routine-/.test(t.id ?? '');

/** Kommende (und laufende) Termine heute der Person. `jetztWand` = Berliner Wandzeit. Ohne Routinen-Blöcke (11.10.). */
export function termineHeute(termine: readonly (TerminMitBezug & { wer?: string })[], person: string, heute: string, jetztWand: string): ATermin[] {
  const morgen = `${tagPlus(heute, 1)}T00:00:00`, tagesbeginn = `${heute}T00:00:00`;
  return termine
    // Maskierte Termine (privat der anderen Person, „Belegt“) nicht — sie hätten nur einen toten Link (F2 N1).
    .filter(t => !t.abgesagt && !t.maskiert && t.art !== 'arbeitsort' && !istRoutinenBlock(t) && betrifftPerson(t, person))
    .filter(t => t.start < morgen && (t.ganztags ? t.ende > tagesbeginn : t.ende > jetztWand))
    .map(t => ({
      id: t.id, titel: t.titel, start: t.start, ende: t.ende, ganztags: t.ganztags, ...(t.ort ? { ort: t.ort } : {}), art: t.art,
      href: WEG.termin(t.id, heute), laeuft: !t.ganztags && t.start <= jetztWand,
      ...(t.bezug?.kontaktId || t.gastKontakte?.length ? { mitKontakt: true as const } : {}),
    }))
    .sort((a, b) => Number(b.ganztags) - Number(a.ganztags) || a.start.localeCompare(b.start));
}

/**
 * Fristen, die jetzt zählen: heute und morgen; Kündigungsfristen schon `vorlauf` Tage vorher. Nur die eigenen (`fuer`
 * = Person oder „beide“) bzw. die ohne Zuständigkeit (Haushalt). Erledigte Meilensteine nicht.
 */
export function fristenAnstehend(fristen: readonly Frist[], person: string, heute: string, vorlauf: number): AFrist[] {
  const morgen = tagPlus(heute, 1), grenze = tagPlus(heute, Math.max(1, vorlauf));
  return fristen
    // Mandats-Reviews meldet die Follow-up-Ebene (`v:review`, eine Quelle — F2 M1), nicht zusätzlich als Frist.
    .filter(f => !f.erledigt && !f.review && (!f.fuer || f.fuer === person || f.fuer === 'beide'))
    .filter(f => f.tag >= heute && (f.tag <= morgen || (f.kuendigung && f.tag <= grenze)))
    .map(f => ({ id: f.id, art: f.art, tag: f.tag, titel: f.titel, ...(f.unter ? { unter: f.unter } : {}), href: f.href, inTagen: tageZwischen(heute, f.tag), ...(f.kuendigung ? { kuendigung: true as const } : {}), ...(f.bereich === 'business' ? { business: true as const } : {}) }));
}

/**
 * Mandate, deren Laufzeit vorbei ist, ohne dass jemand verlängert oder beendet hat (02.11., Prüfung C) — als Frist „überfällig“ in Steht an und Glocke
 * (abgeleitet, nie gespeichert), bis entschieden ist. Nur für die zuständige Person (bzw. „beide“/ohne). Bereich aus der Gesellschaft (offen = Business).
 */
export function laufzeitAnstehend(mandate: readonly Mandat[], person: string, heute: string, offeneAufgaben?: ReadonlySet<string>): AFrist[] {
  return mandate
    .filter(m => laufzeitAbgelaufen(m, heute) && (!m.zustaendig || m.zustaendig === person || m.zustaendig === 'beide'))
    // R2-4 Fund 12: EIN Weg meldet — liegt die Aufgabe des Morgenlaufs (`mlz-…`, mit eigener Glocke) offen, keine zweite (abgeleitete) Meldung.
    .filter(m => !offeneAufgaben?.has(laufzeitAufgabeId(m.id, mandatFristen(m, heute).endeAm!)))
    .map(m => {
      const ende = mandatFristen(m, heute).endeAm!;
      return { id: `mandat-laufzeit-${m.id}`, art: 'mandat' as const, tag: ende, titel: `Mandat „${m.titel || m.kunde}“: ${LAUFZEIT_ABGELAUFEN}`, href: WEG.mandat(m.id), inTagen: tageZwischen(heute, ende), ...(bereichVonGesellschaft(m.gesellschaft) === 'business' ? { business: true as const } : {}) };
    });
}

/**
 * Fällige Follow-ups der Person (heute/überfällig) — ohne Kadenz und ohne die mit verknüpfter Aufgabe. Hängt eines am
 * Termin (`terminUid`, F2 M4), nennt die Anzeige dessen Titel aus dem Termin (`zeiten`) — gespeichert wird er nie.
 */
export function followupsAnstehend(liste: readonly Faellig[], person: string, mitAufgabe: ReadonlySet<string>, zeiten?: Readonly<Record<string, TerminZeit>>): AFollowup[] {
  return liste
    .filter(f => (f.gruppe === 'ueberfaellig' || f.gruppe === 'heute') && f.quelle !== 'kadenz' && !mitAufgabe.has(f.id))
    .filter(f => f.zustaendig === person || f.zustaendig === 'beide')
    .map(f => ({
      id: f.id, text: followupAnzeige(f, zeiten), name: f.name, faellig: f.faellig, ...(f.uhrzeit ? { uhrzeit: f.uhrzeit } : {}), tageUeber: f.tageUeber, quelle: String(f.quelle),
      href: f.bezug.art === 'chance' ? WEG.deal(f.bezug.id) : f.kontaktId ? WEG.akte(f.kontaktId) : WEG.followup(),
    }));
}

/** Text eines Follow-ups zur Anzeige: am Termin (`terminUid`) mit dessen Titel, sofern er im Stand lesbar ist. */
export function followupAnzeige(f: { text: string; terminUid?: string }, zeiten?: Readonly<Record<string, TerminZeit>>): string {
  const titel = f.terminUid ? zeiten?.[f.terminUid]?.titel?.trim() : undefined;
  return titel && !f.text.includes(titel) ? `${f.text} — „${titel}“` : f.text;
}

/** Nachbereitungen als Einträge (Link in die Kontaktakte). */
export function nachbereitenAnstehend(liste: readonly Nachbereitung[]): ANachbereiten[] {
  return liste.map(n => ({ kontaktId: n.kontaktId, name: n.name, titel: n.titel, tag: n.tag, ...(/T\d{2}:\d{2}/.test(n.am) && !/Z$/.test(n.am) ? { zeit: n.am.slice(11, 16) } : {}), href: WEG.akte(n.kontaktId) }));
}

/**
 * Geburtstage ab heute bis 14 Tage (Familie mit Wichtigem Tag: schon ab Beginn seines Vorlaufs, höchstens 60 Tage) mit dem
 * Geschenk-Vorlauf. Sichtregel wie die Glocke (`geburtstagFuer`, CRM nur bei der Person, die die Beziehung hält).
 */
export function geburtstageVorlauf(liste: readonly Geburtstag[], person: string, heute: string): AGeburtstag[] {
  const bis = tagPlus(heute, GEBURTSTAG_FENSTER);
  return liste
    .filter(g => g.tag >= heute && geburtstagFuer(g, person))
    .filter(g => g.tag <= bis || (!!g.anlass && tagPlus(g.tag, -g.anlass.vorlaufTage) <= heute))
    .map(g => {
      const vorher = tagPlus(g.tag, -GEBURTSTAG_VORLAUF);
      return {
        id: g.id, name: g.name, tag: g.tag, ...(g.alter !== undefined ? { alter: g.alter } : {}), href: g.href, herkunft: g.herkunft,
        ...(g.kontaktId ? { kontaktId: g.kontaktId } : {}), ...(g.menschId ? { menschId: g.menschId } : {}),
        aufgabeTag: vorher < heute ? heute : vorher,
        ...(g.anlass ? { anlass: { tagId: g.anlass.tagId, aktion: g.anlass.aktion, ab: tagPlus(g.tag, -g.anlass.vorlaufTage), erledigt: g.anlass.erledigt } } : {}),
      };
    })
    .sort((a, b) => a.tag.localeCompare(b.tag));
}

/** Titel der Geschenk-Aufgabe — nur der Name, kein Datum, kein Alter (Datensparsamkeit; das Datum kommt aus dem Kontakt). */
export const geschenkAufgabeTitel = (name: string) => `Geschenk für ${name}`;

/** Das Stichwort der Aktion eines Wichtigen Tages (Familie). */
export const ANLASS_WORT: Record<AnlassAktion, string> = { geschenk: 'Geschenk', karte: 'Karte', anruf: 'Anruf', feier: 'Feier' };

/**
 * Gibt es zur Geschenk-Aufgabe dieses CRM-Geburtstags schon eine Aufgabe? Verknüpft per Kennung (Kontakt + Jahr:
 * `bezug.kontaktId` + `anlass`), nie per Titel. Papierkorb, Archiv („Neu anfangen“) und abgebrochene zählen nicht.
 * 'erledigt' = fertig, 'offen' = vorgemerkt, null = keine.
 */
export function geschenkStand(
  tasks: readonly { status: string; bezug?: { kontaktId?: string }; anlass?: { art: string; jahr: number }; geloeschtAm?: string; archiviertAm?: string }[],
  g: Pick<AGeburtstag, 'kontaktId' | 'tag'>,
): 'offen' | 'erledigt' | null {
  if (!g.kontaktId) return null;
  const jahr = Number(g.tag.slice(0, 4));
  const passend = tasks.filter(t => t.anlass?.art === 'geschenk' && t.anlass.jahr === jahr && t.bezug?.kontaktId === g.kontaktId && !t.geloeschtAm && !t.archiviertAm && t.status !== 'cancelled');
  return passend.some(t => t.status !== 'done') ? 'offen' : passend.length ? 'erledigt' : null;
}
