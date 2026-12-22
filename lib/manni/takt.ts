// ─── MAKE OS — Der Takt ─────────────────────────────────────────────────────
// Baustein 3, Nachtrag (07.09.). Bis hierher schlug der Takt im Browser:
// components/os/Taktgeber.tsx, ein setInterval im offenen Fenster. Wer den Tab
// schloss, hielt die Uhr an — und wer den Rechner erst um neun aufklappte,
// bekam den Morgenlauf um neun statt um sieben.
//
// Jetzt entscheidet der Server, was fällig ist, und legt es in die
// Warteschlange. Der Arbeiter fragt jede Minute nach; der Browser fragt
// zusätzlich alle paar Minuten, falls kein Arbeiter läuft. Beides ist
// gefahrlos, weil die Fälligkeit hier aus dem ECHTEN Zustand kommt und nicht
// aus einem eigenen Zähler — zwei Frager erzeugen deshalb keinen zweiten Lauf.
//
// 25.09.: dazu der Markttraktion-Takt (Morgen-Nachricht, Freitags-Scoreboard).

import { loadJson } from '@/lib/store/local-db';
import { localDay } from '@/lib/zeit';
import { wandzeit } from '@/lib/kalender/zeit';
import { artFuerStunde, tagKey, type LaufArt } from '@/lib/tageslauf';
import { faelligeSlots, type TaktStand } from '@/lib/gesundheit/takt';
import { botenEingerichtet } from './an-person';
import { alleSpeicher } from '@/lib/zugang/konten';
import { nurWartung } from '@/lib/agenten/einstellung';
import type { NeuerAuftrag } from './auftraege';

/** Nachts ruht das System — die Menschen sollen schlafen, nicht das OS füttern. */
const VON = 7;
const BIS = 22;
/** So lange muss der letzte Tageslauf her sein. */
const ABSTAND_MIN = 55;

/**
 * Der neueste Eintrag — ohne Annahme über die Reihenfolge der Liste.
 *
 * Steht hier als eigene Funktion, weil genau diese Annahme am 07.09. schiefging:
 * die Route liefert neueste zuerst, der Speicher hängt sie hinten an. Wer das
 * verwechselt, liest den ältesten Lauf als den letzten — und der Takt feuert
 * dann im Minutentakt.
 */
export function neuester<T extends { gestartet: string }>(liste: T[]): T | undefined {
  return liste.reduce<T | undefined>((a, b) => (!a || Date.parse(b.gestartet) > Date.parse(a.gestartet) ? b : a), undefined);
}

/** Was der Takt von einem Auftrag braucht, um nach einem Fehlschlag zu warten. */
export interface AuftragSpur { name: string; tag: string; status: string; zeit: string; beendet?: string; eingabe?: Record<string, unknown>; versuche?: number; nichtVor?: string }

/** So lange gilt ein gestarteter Morgenlauf als „läuft“ (Riegel in `tagesstart.laeuft`) — danach als abgebrochen. */
export const TAGESSTART_LAEUFT_MIN = 15;

/** Läuft der Morgenlauf gerade (Riegel von heute, jünger als `TAGESSTART_LAEUFT_MIN`)? Rein. */
export function tagesstartLaeuft(s: { laeuft?: { tag?: string; seit?: string } } | null | undefined, heute: string, jetzt: Date): boolean {
  const l = s?.laeuft;
  return !!l?.seit && l.tag === heute && jetzt.getTime() - Date.parse(l.seit) < TAGESSTART_LAEUFT_MIN * 60_000;
}

/**
 * Darf, was „nach dem Morgenlauf“ kommt, laufen? (rein; 24.10. aus `faelligOhnePause` herausgezogen — EINE Regel für den Takt und den Auslöser „je Person“ der
 * Prozesse): der Morgenlauf ist heute durch ODER er wird umgangen (`tagesstartLage`).
 */
export function nachMorgenlaufOffen(start: { lastRun?: string; laeuft?: { tag?: string; seit?: string } } | null | undefined, auftraege: readonly AuftragSpur[], heute: string, stunde: number, jetzt: Date): boolean {
  return start?.lastRun === heute || tagesstartLage(auftraege, heute, stunde, tagesstartLaeuft(start, heute, jetzt)).umgehen;
}

/** Ist der Morgenlauf des Tages durch — im Takt-Fenster (7–22 Uhr, wie die Heads)? Liest nur (Auslöser „je Person“ mit `nachMorgenlauf`, 24.10.). */
export async function morgenlaufDurch(jetzt = new Date()): Promise<boolean> {
  const h = Number(wandzeit(jetzt).slice(11, 13));
  if (h < VON || h >= BIS) return false;
  const heute = localDay(jetzt);
  const [start, auftraege] = await Promise.all([loadJson<TagesstartStand>('tagesstart'), import('./auftraege').then(m => m.lies()).then(auftraege => ({ auftraege: auftraege as AuftragSpur[] }))]);
  return nachMorgenlaufOffen(start, auftraege?.auftraege ?? [], heute, h, jetzt);
}

/**
 * Ein Engpass weniger (09.10., Takt robust): bis hierher wartete ALLES Weitere des Tages (Morgen-/Abendlauf, Heads, Head of Finance,
 * Tageslauf, Selbstbild …) auf den Morgenlauf — hakte er, lief den ganzen Tag nichts davon. Jetzt laufen die übrigen Läufe trotzdem, sobald
 * der Morgenlauf heute `TAGESSTART_UMGEHEN_AB` Fehlversuche hat oder ab `TAGESSTART_MITTAG` Uhr mindestens einen — nie, während er läuft.
 * Der Morgenlauf selbst wird weiter versucht (mit Pause), der Head of IT zeigt den Zustand. Rein.
 */
export const TAGESSTART_UMGEHEN_AB = 3;
export const TAGESSTART_MITTAG = 12;
export function tagesstartLage(auftraege: readonly AuftragSpur[], heute: string, stunde: number, riegelLaeuft: boolean): { fehlversuche: number; laeuft: boolean; umgehen: boolean } {
  const heutige = auftraege.filter(a => a.name === 'tagesstart' && a.tag === heute);
  const laeuft = riegelLaeuft || heutige.some(a => a.status === 'laeuft');
  // Fehlversuche: endgültig gescheiterte Aufträge mit ihren Versuchen, dazu offene in der Pause nach einem Fehlschlag.
  const fehlversuche = heutige.reduce((n, a) => n + (a.status === 'fehler' ? Math.max(1, a.versuche ?? 1) : a.status === 'offen' && a.nichtVor ? Math.max(1, a.versuche ?? 1) : 0), 0);
  const umgehen = !laeuft && (fehlversuche >= TAGESSTART_UMGEHEN_AB || (fehlversuche >= 1 && stunde >= TAGESSTART_MITTAG));
  return { fehlversuche, laeuft, umgehen };
}

/**
 * Wofür ein Agenten-Lauf (`faden`) ist — Skill, Hintergrundaufgabe oder Thread (Durchstich 09.10.). Die Pause nach Fehlschlägen gilt je Ziel:
 * vorher legte EIN abgebrochener oder gescheiterter Lauf (auch „von Hand abgebrochen“, Not-Aus, eine fremde Person) ALLE geplanten Agenten-Läufe
 * der Instanz für 5 · 3^(n−1) Minuten still. Für alle anderen Läufe bleibt es der Name.
 */
export function pausenZiel(name: string, eingabe?: Record<string, unknown>): string | undefined {
  if (name !== 'faden' || !eingabe) return undefined;
  const id = eingabe.skillId ?? eingabe.planId ?? eingabe.fadenId;
  return typeof id === 'string' ? id : undefined;
}

/**
 * Nach einem Fehlschlag nicht gleich wieder (25.09.). „morgen“ scheiterte am
 * leeren KI-Guthaben, der Takt reihte ihn jede Minute neu ein — über 200
 * Fehlläufe an einem Vormittag, jeder mit vollem Einlesen des Gehirns, und die
 * Software wurde zäh. Jetzt wartet der Takt nach dem n-ten Fehlschlag des
 * Tages 5 · 3^(n−1) Minuten (5, 15, 45, 135), höchstens drei Stunden.
 * Rückgabe: Minuten, die noch zu warten sind — 0 heißt frei.
 */
export function wartenNachFehler(auftraege: AuftragSpur[], name: string, heute: string, jetzt: Date, ziel?: string): number {
  const fehl = auftraege.filter(a => a.name === name && a.tag === heute && a.status === 'fehler' && (ziel === undefined || pausenZiel(a.name, a.eingabe) === ziel));
  if (!fehl.length) return 0;
  const letzte = Math.max(...fehl.map(a => Date.parse(a.beendet ?? a.zeit)));
  const pause = Math.min(5 * 3 ** (fehl.length - 1), 180);
  const seit = (jetzt.getTime() - letzte) / 60_000;
  return seit >= pause ? 0 : Math.ceil(pause - seit);
}

export interface Faellig {
  id: string;
  grund: string;
  auftrag: NeuerAuftrag;
}

interface TageslaufStand { laeufe?: { art: LaufArt; gestartet: string }[] }
interface TagesstartStand { lastRun?: string; laeuft?: { tag?: string; seit?: string } }
interface NutzungStand { letzteAnalyse?: string; /** letzter echter Versuch des Loops — auch ein übersprungener (27.09.) */ letzterLoopVersuch?: string }

/**
 * Was ist jetzt dran? Liest den echten Zustand der beteiligten Speicher,
 * nicht eine eigene Buchführung — sonst gäbe es zwei Wahrheiten darüber,
 * wann etwas zuletzt lief.
 */
/**
 * Läufe des Takts, die NUR mit dem Modell etwas tun (05.10., Datenschutz): mit ausgeschalteter Hintergrund-KI (System ›
 * Datenschutz) reiht der Takt sie gar nicht erst ein, und der Arbeiter führt einen schon eingereihten nicht aus.
 * Alle anderen laufen weiter — ohne KI (Gesundheit/Markttraktion-Nachrichten, HOI, Löschfristen, Durchsicht, Absichten,
 * Tagesstart) bzw. mit Regelwerk statt Modell, weil das KI-Tor den Aufruf sperrt (Morgen-/Abendlauf, Tageslauf-Schritte
 * „übersprungen“, Heads, Brain-Konsolidierung). Kein Byte geht in beiden Fällen an das Modell.
 */
// `funde` seit 02.11. (Prüfung D) NICHT mehr: die Homepage-Funde laufen ohne Hintergrund-KI mit dem Regelwerk (lib/funde/lauf.ts `vorschauFuer` fragt
// den Schalter selbst, nichts geht ans Modell) — vorher lief der Abendlauf dann still gar nicht.
export const KI_LAEUFE: ReadonlySet<string> = new Set(['verbesserung', 'zoe-aufgaben', 'finanzchef', 'faden']);

export async function faellig(jetzt = new Date()): Promise<Faellig[]> {
  return sperrenFiltern(await faelligOhnePause(jetzt), jetzt);
}

/**
 * Die Filter, durch die JEDER Takt-Lauf geht (Hintergrund-KI, Not-Aus/Head aus/Head-Budget fail-closed, Pause nach Fehlschlägen) — eine
 * Stelle, damit auch der Sofort-Weg der Ereignisse (lib/ereignisse/takt.ts `ereignisseAnstossen`, 09.10. E1) dieselben Sperren hat.
 */
export async function sperrenFiltern(roh0: Faellig[], jetzt = new Date()): Promise<Faellig[]> {
  if (!roh0.length) return roh0;
  const { kiSchalterFuer } = await import('@/lib/datenschutz/ki-einstellungen');
  const kiAn = (await kiSchalterFuer(null)).hintergrund;
  // Instanz-Art (27.11., lib/instanz/laeufe.ts): nur die Läufe der Art — keine Heads/Markttraktion in der privaten App, kein Gesundheits-Takt im Business.
  const { laufInArt } = await import('@/lib/instanz/laeufe');
  const roh00 = roh0.filter(f => laufInArt(f.auftrag.name));
  const roh1 = kiAn ? roh00 : roh00.filter(f => !KI_LAEUFE.has(f.auftrag.name));
  // Not-Aus (für alle bzw. je Head), ausgeschaltete Heads und erreichtes Head-Budget: nichts einreihen (09.10., Agenten-Bereich Paket 4b).
  // Fail-closed (09.10., Takt robust): ist die Sperre nicht prüfbar, laufen nur Wartungsläufe — nie alles, „weil nichts gelesen werden konnte“.
  const roh = await import('@/lib/agenten/einstellung').then(m => m.taktSperreFiltern(roh1, jetzt)).catch(() => nurWartung(roh1));
  if (!roh.length) return roh;
  const auftraege = (await import('./auftraege').then(m => m.lies()).then(auftraege => ({ auftraege: auftraege as AuftragSpur[] })))?.auftraege ?? [];
  const heute = localDay(jetzt);
  return roh.filter(f => wartenNachFehler(auftraege, f.auftrag.name, heute, jetzt, pausenZiel(f.auftrag.name, f.auftrag.eingabe)) === 0);
}

async function faelligOhnePause(jetzt: Date): Promise<Faellig[]> {
  // Berliner Wandzeit (29.09., Paket D-A #40) — nicht die Zeitzone der Maschine.
  const wand = wandzeit(jetzt);
  const h = Number(wand.slice(11, 13));
  const heute = localDay(jetzt);
  const raus: Faellig[] = [];

  // 00) Durchsicht der Bestände (Paket D-A #85): einmal am Tag ab 4 Uhr — nach der Sicherung (03:15), auch nachts.
  //     Riegel = `letzter.tag` im Bestand hoi-durchsicht (der Lauf schreibt ihn). Ohne KI.
  try {
    const d = (await loadJson<{ letzter?: { tag?: string } }>('hoi-durchsicht')) ?? {};
    if (h >= 4 && d.letzter?.tag !== heute) raus.push({ id: 'durchsicht', grund: 'Durchsicht der Bestände steht aus', auftrag: { art: 'agent', name: 'durchsicht', anlass: 'Takt: Durchsicht' } });
  } catch (err) { console.error('[MAKE OS] Durchsicht-Takt übersprungen:', err); }

  // 00b) Abgebrochene Vorgänge (Absichtsprotokoll, Paket D-C #17): offene Absichten, die älter als 10 Minuten und nicht
  //      im Rückzug nach einem Fehlversuch sind, fertigstellen — auch nachts. Ohne KI.
  try {
    const { absichtenLage, MINDEST_ALTER_MS } = await import('@/lib/store/absichten-fortsetzen');
    const l = await absichtenLage(jetzt, MINDEST_ALTER_MS);
    if (l.faellig) raus.push({ id: 'absichten', grund: `${l.faellig} abgebrochene${l.faellig === 1 ? 'r Vorgang' : ' Vorgänge'} fertigstellen`, auftrag: { art: 'agent', name: 'absichten', anlass: 'Takt: Absichten' } });
  } catch (err) { console.error('[MAKE OS] Absichten-Takt übersprungen:', err); }

  // 00c) KI-Medien (09.10., Paket 6a Anbieter-Tor): laufende Video-/Tiefenbericht-Aufträge abholen — auch nachts, nur wenn etwas läuft
  //      (Zähler lib/ki/aufruf.ts `KI_AUFTRAEGE_OFFEN`). Holt nur schon bezahlte Ergebnisse ab, kein neuer Modell-Auftrag.
  try {
    const o = (await loadJson<{ offen?: number }>('ki-auftraege-offen')) ?? {};
    if ((o.offen ?? 0) > 0) raus.push({ id: 'ki-medien', grund: `KI-Medien: ${o.offen} laufende${o.offen === 1 ? 'r Auftrag' : ' Aufträge'} abholen`, auftrag: { art: 'agent', name: 'ki-medien', anlass: 'Takt: KI-Medien' } });
  } catch (err) { console.error('[MAKE OS] KI-Medien-Takt übersprungen:', err); }

  if (h < VON || h >= BIS) return raus;

  // 0) Der Gesundheits-Takt (23.09.) — VOR allem anderen und unabhängig vom
  //    Morgenlauf: die Nachricht soll aufs Handy kommen, auch wenn der Tagesstart
  //    hakt. Nur, wenn ein Bote überhaupt da ist (seit 08.10. Manni auf WhatsApp
  //    oder Telegram, lib/manni/an-person.ts); die Fälligkeit je Person und Slot
  //    steht in gesundheit-takt.json.
  const bote = await botenEingerichtet();
  if (bote) {
    const gt = (await loadJson<TaktStand>('gesundheit-takt')) ?? {};
    const offen = (await alleSpeicher()).flatMap(p => faelligeSlots(gt, p, jetzt, heute).map(s => `${p}:${s}`));
    if (offen.length) {
      raus.push({
        id: 'gesundheit',
        grund: `Gesundheits-Takt fällig: ${offen.join(', ')}`,
        auftrag: { art: 'agent', name: 'gesundheit', anlass: 'Takt: Gesundheit' },
      });
    }
  }

  // 0b) Markttraktion (25.09.): werktags ab 7:30 die Morgen-Nachricht, freitags
  //     ab 15 Uhr das Wochen-Scoreboard — je Person im Team mit Konto. Seit dem Feinschliff 09.10. auch ohne Boten: der Lauf stellt dann über
  //     den EINEN Sendeweg `anPersonMelden` die Glocke zu (neutral) und setzt den Riegel — der Auftrag steht also nicht jede Minute neu in der
  //     Schlange. Wie der Gesundheits-Takt unabhängig vom Morgenlauf. Riegel je Person und Slot in markttraktion-takt.json (lib/crm/scoreboard.ts).
  {
    try {
      const { faelligeRhythmen, rhythmusStand, RHYTHMUS_SPEICHER } = await import('@/lib/crm/scoreboard');
      const { TEAM } = await import('@/lib/crm/team');
      const [mitKonto, riegel] = await Promise.all([alleSpeicher(), loadJson<unknown>(RHYTHMUS_SPEICHER)]);
      // Team-Konten (operativ, 14.11.) bekommen die Nachricht nie — sie fasst die Markttraktion über alle Gesellschaften zusammen.
      const { ohneTeamKonten } = await import('@/lib/zugang/operativ');
      const mitKontoImTeam = await ohneTeamKonten(TEAM.map(t => t.id).filter(p => mitKonto.includes(p)));
      // Business-frei (08.10., Lücke 7): wer gerade Business-frei ist, bekommt keine Markttraktion-Nachricht — sie kommt danach,
      // solange ihr Zeitfenster am Tag noch offen ist.
      const { nichtBusinessFrei } = await import('@/lib/arbeitsrahmen/server');
      const personen = await nichtBusinessFrei(mitKontoImTeam, jetzt);
      const dran = faelligeRhythmen(rhythmusStand(riegel), personen, jetzt);
      if (dran.length) {
        raus.push({
          id: 'markttraktion',
          grund: `Markttraktion fällig: ${dran.map(d => `${d.person}:${d.slot}`).join(', ')}`,
          auftrag: { art: 'agent', name: 'markttraktion', anlass: 'Takt: Markttraktion' },
        });
      }
    } catch (err) {
      console.error('[MAKE OS] Markttraktion-Takt übersprungen:', err);
    }
  }

  // 0c) Head of IT (27.09.): ab 7:45 der Tagesbericht (einmal), danach stündlich der Blick auf NEUES Rot —
  //     den nur, wenn ein Bote da ist, der es zustellen kann. Riegel in hoi-meldung.json (der Lauf schreibt ihn).
  try {
    const hm = (await loadJson<{ berichtTag?: string; zuletzt?: string }>('hoi-meldung')) ?? {};
    const minuten = h * 60 + Number(wand.slice(14, 16));
    if (minuten >= 7 * 60 + 45 && hm.berichtTag !== heute) raus.push({ id: 'hoi-bericht', grund: 'Head of IT: Tagesbericht', auftrag: { art: 'agent', name: 'hoi', auftrag: 'bericht', anlass: 'Takt: Head of IT' } });
    else if (bote && (!hm.zuletzt || jetzt.getTime() - Date.parse(hm.zuletzt) >= 55 * 60_000)) raus.push({ id: `hoi-${h}`, grund: 'Head of IT: Stundenblick auf neues Rot', auftrag: { art: 'agent', name: 'hoi', auftrag: 'pruefen', anlass: 'Takt: Head of IT' } });
  } catch (err) {
    console.error('[MAKE OS] HOI-Takt übersprungen:', err);
  }

  // 0d) Brain-Konsolidierung (27.09.): ab 21 Uhr einmal am Tag — verdichtet den Tag zu Vorschlägen in der Brain-Inbox.
  //     Riegel im eigenen Bestand (brain-konsolidierung), der Lauf schreibt ihn.
  try {
    const bk = (await loadJson<{ letzterTag?: string }>('brain-konsolidierung')) ?? {};
    if (h >= 21 && bk.letzterTag !== heute) raus.push({ id: 'konsolidierung', grund: 'Brain: den Tag verdichten', auftrag: { art: 'agent', name: 'konsolidierung', anlass: 'Takt: Brain-Konsolidierung' } });
  } catch (err) { console.error('[MAKE OS] Konsolidierungs-Takt übersprungen:', err); }

  // 0d2) Wissens-Loops (22.12., lib/brain/wissens-loops.ts): höchstens EIN Loop je Takt-Slot, tagsüber. Ob einer fällig ist, rechnet die reine
  //      Regel (Schalter, Budget, Zeitraum, Pause nach Fehler, Abstand); der Läufer prüft beim Laufen alles noch einmal (fail-closed). Nicht in
  //      KI_LAEUFE: die Vault-Pflege läuft ohne Modell — die Modell-Loops sperrt die Regel selbst, wenn die Hintergrund-KI aus ist.
  try {
    if (h >= 6 && h < 23) {
      const { haushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
      const hh = await haushaltDesInhabers();
      if (hh) {
        const { naechsterLoopFuer } = await import('@/lib/brain/wissens-loops-server');
        const l = await naechsterLoopFuer(hh, jetzt);
        if (l) raus.push({ id: `wissens-loop-${l}`, grund: `Brain: Wissens-Loop ${l}`, auftrag: { art: 'agent', name: 'wissens-loop', auftrag: l, anlass: 'Takt: Wissens-Loop' } });
      }
    }
  } catch (err) { console.error('[MAKE OS] Wissens-Loop-Takt übersprungen:', err); }

  // 0e) Löschfristen (28.09., U2 #52): einmal am Tag ab 7 Uhr — Personen über der Frist nur als Aufgabe, technische
  //     Bestände nach Frist bereinigen. Riegel = Tagesmarke `lauf.tag` im Bestand crm-loeschfristen (der Lauf schreibt sie).
  try {
    const lf = (await loadJson<{ lauf?: { tag?: string } }>('crm-loeschfristen')) ?? {};
    // 29.09. (#70): auch sobald die Grabsteine neuer sind als ihre Marke im Datenordner — nach einem Restore oder Neustart
    // wendet der nächste Takt die Löschungen erneut an (der Lauf selbst prüft das vor der Tagesmarke).
    const { grabsteineOffen } = await import('@/lib/datenschutz/grabsteine');
    if (lf.lauf?.tag !== heute) raus.push({ id: 'loeschfristen', grund: 'Löschfristen: Tageslauf steht aus', auftrag: { art: 'agent', name: 'loeschfristen', anlass: 'Takt: Löschfristen' } });
    else if (await grabsteineOffen()) raus.push({ id: 'grabsteine', grund: 'Grabsteine gelöschter Personen anwenden (nach Restore/Löschung)', auftrag: { art: 'agent', name: 'loeschfristen', anlass: 'Takt: Grabsteine' } });
  } catch (err) { console.error('[MAKE OS] Löschfristen-Takt übersprungen:', err); }

  // 0f) Agenten (09.10., Paket 3): Skill- und Plan-Zeitpläne als Aufträge `faden` (lib/agenten/zeitplan.ts — Business-frei, Tageshöchstzahl, Riegel).
  raus.push(...await import('@/lib/agenten/zeitplan').then(m => m.zeitplaeneFaellig(jetzt)).catch(err => { console.error('[MAKE OS] Agenten-Takt übersprungen:', err); return []; }));
  // 0g) Ereignisse (09.10., E1): Skills mit Auslöser „Ereignis“ und „An Manni gegeben“ — Cursor je Konsument, dieselben Sperren (lib/ereignisse/takt.ts).
  raus.push(...await import('@/lib/ereignisse/takt').then(m => m.ereignisseFaellig(jetzt)).catch(err => { console.error('[MAKE OS] Ereignis-Takt übersprungen:', err); return []; }));

  // 1) Der Morgenlauf — einmal am Tag, ab 7 Uhr.
  const start = await loadJson<TagesstartStand>('tagesstart');
  const auftraege = await import('./auftraege').then(m => m.lies()).then(auftraege => ({ auftraege: auftraege as AuftragSpur[] }));
  if (start?.lastRun !== heute) {
    // Läuft er gerade (Riegel `laeuft`, 09.10.), nicht noch einmal einreihen — vorher reihte der Takt ihn nach einer Zeitüberschreitung
    // neu ein, während der erste Lauf auf dem Server noch arbeitete.
    const lage = tagesstartLage(auftraege?.auftraege ?? [], heute, h, tagesstartLaeuft(start, heute, jetzt));
    if (!lage.laeuft) {
      raus.push({
        id: 'tagesstart',
        grund: `Morgenlauf für ${heute} steht noch aus`,
        auftrag: { art: 'agent', name: 'tagesstart', anlass: 'Takt: Morgenlauf' },
      });
    }
  }
  // Der Tageslauf setzt auf dem Morgenlauf auf — heute noch nichts weiter. Außer der Morgenlauf hakt (Engpass, 09.10.): dann laufen die
  // übrigen Läufe trotzdem, der Head of IT zeigt es. EINE Regel (`nachMorgenlaufOffen`) — auch für den Auslöser „je Person“ der Prozesse (24.10.).
  if (!nachMorgenlaufOffen(start, auftraege?.auftraege ?? [], heute, h, jetzt)) return raus;

  // 2) Der Morgenlauf — einmal am Tag, direkt nach dem Tagesstart. Er ist der
  //    Grund, warum morgens überhaupt etwas im Stapel liegt; ohne ihn wartet
  //    Manni darauf, gefragt zu werden.
  //
  //    Ob er heute lief, steht in der Warteschlange selbst — kein zweiter
  //    Zähler, der mit der Wirklichkeit auseinanderlaufen könnte.
  const morgenHeute = (auftraege?.auftraege ?? []).some(a =>
    a.name === 'morgen' && a.tag === heute && a.status !== 'fehler');
  if (!morgenHeute) {
    raus.push({
      id: 'morgen',
      grund: 'Vorschläge für heute noch nicht vorbereitet',
      auftrag: { art: 'agent', name: 'morgen', anlass: 'Takt: Morgenlauf' },
    });
  }

  // 2b) Manni-Aufgaben (28.09., Paket C4) — einmal am Tag nach dem Morgenlauf, nur wenn etwas bei Manni offen liegt.
  //     Riegel = die Warteschlange selbst (wie beim Morgenlauf); der Lauf legt nur Vorschläge in den Stapel.
  // Ein Lauf nach „An Manni geben“ (Ereignis, E1 09.10.) zählt nicht — er arbeitet nur die Aufträge seiner Person ab.
  const manniAufgabenHeute = (auftraege?.auftraege ?? []).some(a => a.name === 'zoe-aufgaben' && a.tag === heute && a.status !== 'fehler' && !a.eingabe?.ereignisId);
  if (morgenHeute && !manniAufgabenHeute) {
    try {
      const { manniAufgabenFaellig } = await import('./aufgaben-lauf');
      if (await manniAufgabenFaellig(jetzt)) raus.push({ id: 'zoe-aufgaben', grund: 'Aufgaben liegen bei Manni', auftrag: { art: 'agent', name: 'zoe-aufgaben', anlass: 'Takt: Manni-Aufgaben' } });
    } catch (err) { console.error('[MAKE OS] Manni-Aufgaben-Takt übersprungen:', err); }
  }

  // 3) Der Abendlauf — ab 18 Uhr, einmal. Vorgabe: gebündelt morgens
  //    UND abends. Der Morgen bereitet vor, der Abend räumt nach.
  const abendHeute = (auftraege?.auftraege ?? []).some(a =>
    a.name === 'abend' && a.tag === heute && a.status !== 'fehler');
  if (h >= 18 && !abendHeute) {
    raus.push({
      id: 'abend',
      grund: 'Tagesabschluss steht noch aus',
      auftrag: { art: 'agent', name: 'abend', anlass: 'Takt: Abendlauf' },
    });
  }

  // 3b) Homepage-Funde (30.10., Kampagne „Homepage“) — ab 20 Uhr, einmal am Tag, nur mit aktiver Kampagne, Gebieten und eingeschaltetem
  //     Agenten (`fundeFaellig`); Hintergrund-KI aus → Regelwerk statt Modell (02.11.). Der Lauf legt nur Vorschläge in den Stapel.
  const fundeHeute = (auftraege?.auftraege ?? []).some(a => a.name === 'funde' && a.tag === heute && a.status !== 'fehler');
  if (h >= 20 && !fundeHeute) {
    try {
      const { fundeFaellig } = await import('@/lib/funde/lauf');
      if (await fundeFaellig(jetzt)) raus.push({ id: 'funde', grund: 'Homepage-Funde des Abends', auftrag: { art: 'agent', name: 'funde', anlass: 'Takt: Homepage-Funde' } });
    } catch (err) { console.error('[MAKE OS] Homepage-Funde-Takt übersprungen:', err); }
  }

  // 4) Das Selbstbild — einmal am Tag. Was die Software über sich selbst im
  //    Gehirn hat, soll nicht altern; sie ändert sich gerade täglich.
  const selbstbildHeute = (auftraege?.auftraege ?? []).some(a =>
    a.name === 'selbstbild' && a.tag === heute && a.status !== 'fehler');
  if (h >= 8 && !selbstbildHeute) {
    raus.push({
      id: 'selbstbild',
      grund: 'Beschreibung der Software im Gehirn ist von gestern',
      auftrag: { art: 'agent', name: 'selbstbild', anlass: 'Takt: Selbstbild' },
    });
  }

  // 4b) Der Head of Finance (24.09.) — je Haushalt der fällige Modus:
  //     Monatsabschluss > Steuercheck > Wochenreview > Tagescheck. Sein Riegel
  //     steht in seinem eigenen Speicher (letzte/versuche), kein zweiter Zähler.
  try {
    const { finanzchefFaellig } = await import('@/lib/finanzen/chef/takt');
    raus.push(...await finanzchefFaellig(jetzt));
  } catch (err) {
    console.error('[MAKE OS] Head-of-Finance-Takt übersprungen:', err);
  }

  // 4c) Die Heads (24.09.): Sales, Marketing, Event — je höchstens ein Lauf.
  try {
    const { headsFaellig } = await import('@/lib/heads/takt');
    raus.push(...await headsFaellig(jetzt));
  } catch (err) {
    console.error('[MAKE OS] Heads-Takt übersprungen:', err);
  }

  // 5) Der Tageslauf — stündlich, aber nur wenn der Morgenlauf durch ist.
  // Seit 08.10. spät je Person: der Takt-Lauf rechnet als Inhaber (`laufPerson`) — also zählt dessen Bestand.
  const { inhaberSpeicher } = await import('@/lib/zugang/haushalt-inhaber');
  const { eigenerSpeicher } = await import('@/lib/manni/raum');
  const inhaber = await inhaberSpeicher();
  const tl = inhaber ? await loadJson<TageslaufStand>(eigenerSpeicher('tageslauf', inhaber, inhaber)) : null;
  // Der SPEICHER hängt neue Läufe hinten an — die Route dreht sie erst für die
  // Anzeige um. Ich hatte anfangs das erste Element genommen und damit den
  // ÄLTESTEN Lauf des Tages als „letzten" gelesen: der Takt hielt den Abstand
  // dadurch nie ein und startete den Tageslauf jede Minute neu (gesehen am
  // 07.09. um 10:01, eine Minute nach dem regulären Lauf). Deshalb hier
  // ausdrücklich das Maximum statt einer angenommenen Reihenfolge.
  const heutige = (tl?.laeufe ?? []).filter(l => l.gestartet.slice(0, 10) === tagKey(jetzt));
  const letzter = neuester(heutige);
  const minutenSeit = letzter ? (jetzt.getTime() - Date.parse(letzter.gestartet)) / 60_000 : Infinity;
  // Ohne Inhaber (leere Instanz) gibt es niemanden, für den der Lauf rechnen könnte.
  if (inhaber && minutenSeit >= ABSTAND_MIN) {
    // Der volle Lauf gehört dem Morgen; danach reicht der Puls.
    const art = artFuerStunde(h);
    raus.push({
      id: `tageslauf-${h}`,
      grund: letzter ? `letzter Lauf vor ${Math.round(minutenSeit)} Minuten` : 'heute noch kein Lauf',
      // 09.10. (Takt robust): mit der Person, für die er ohnehin rechnet (Inhaber der Instanz, aus den Konten) — vorher lief er ohne Person
      // und übersprang deshalb die Post („ohne Person keine Post“), obwohl Lauf und Ergebnis dem Inhaber gehören. Post nur der eigenen Person.
      auftrag: { art: 'agent', name: 'tageslauf', auftrag: art === 'voll' ? 'puls' : art, anlass: 'Takt: Tageslauf', person: inhaber },
    });
  }

  // 6) Der Verbesserungs-Loop. Sein Riegel steht in nutzung.letzteAnalyse —
  //    dieselbe Zahl, die auch die Route prüft. Kein zweiter Zähler.
  const nu = await loadJson<NutzungStand>('nutzung');
  const tageSeitAnalyse = nu?.letzteAnalyse
    ? (jetzt.getTime() - Date.parse(nu.letzteAnalyse)) / 864e5
    : Infinity;
  // Nach einem Versuch (auch einem übersprungenen) einen Tag Ruhe — sonst stand der Loop bis 27.09. jede Minute neu in der Schlange.
  const stundenSeitVersuch = nu?.letzterLoopVersuch ? (jetzt.getTime() - Date.parse(nu.letzterLoopVersuch)) / 3_600_000 : Infinity;
  if (h >= 9 && tageSeitAnalyse >= 7 && stundenSeitVersuch >= 24) {
    raus.push({
      id: 'verbesserung',
      grund: nu?.letzteAnalyse ? `letzte Analyse vor ${Math.round(tageSeitAnalyse)} Tagen` : 'noch nie gelaufen',
      auftrag: { art: 'agent', name: 'verbesserung', anlass: 'Takt: Verbesserungs-Loop' },
    });
  }

  return raus;
}
