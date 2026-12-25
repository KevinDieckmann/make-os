// ─── Manni: Meeting-Protokolle von selbst auswerten (23.12.) — der Lauf im Takt ─────────────────────────────────────────────────────────
// Aufgerufen aus dem Takt (app/api/manni/takt, POST, `laufInArt('meeting-auswertung')`) als Feuer-und-vergessen. Regeln rein in
// lib/manni/meeting-automatik.ts. Ausgewertet wird über DENSELBEN Weg wie im Gespräch (`gespraechImHintergrundAuswerten` →
// gespraech_auswerten): Karten (Notiz, Follow-up, Aufgaben, Deal, Einordnung nach Fit) landen im Freigabe-Stapel — nichts wird gesendet,
// nichts eingetragen. Leitplanken:
//   · Fail-closed: Instanz privat, Agenten-Einstellung unlesbar, Not-Aus, Budget → gar nichts.
//   · Nur Business: Personen mit Business-Sicht im Haushalt der Inhaber (kein Team-Konto); nur das EIGENE Protokoll (`von` = Person).
//   · Hintergrund-KI: vorab je Person geprüft (aus → übersprungen, ohne Merker — schaltet sie es im Fenster ein, läuft es später);
//     der Modellaufruf läuft unter `imHintergrund`, das KI-Tor sperrt bzw. pseudonymisiert dort zusätzlich.
//   · Art. 18 / Bezug mehrdeutig / ohne Bezug: die Auswertung lehnt ab (kein Modellaufruf) → „übersprungen“, nie eine Rückfrage im Hintergrund.
//   · Idempotent je Protokoll: Merker im Bestand `meeting-auswertung--<haushalt>` (nur Kennung, Zeit, Ergebnis-Art, Anzahl) VOR der Glocke.
//   · Glocke neutral (ohne Namen, Firma, Inhalt) an die Person.

import { MEETING_AUTOMATIK, MEETING_AUTOMATIK_BESTAND, aufraeumen, eintragNach, ergebnisArt, meetingKandidaten, type AutomatikDatei, type ProtokollKopf } from './meeting-automatik';

export interface MeetingAutomatikBericht {
  gelaufen: boolean;
  sperre?: 'privat-instanz' | 'unlesbar' | 'not-aus' | 'budget' | 'laeuft' | 'zu-frueh' | 'kein-haushalt';
  ausgewertet: number;
  karten: number;
  uebersprungen: number;
}

type Lauf = { laeuft: boolean; zuletzt: number };
const LAUF_SCHLUESSEL = '__makeManniMeetingAutomatik';
const lauf = (): Lauf => ((globalThis as Record<string, unknown>)[LAUF_SCHLUESSEL] ??= { laeuft: false, zuletzt: 0 }) as Lauf;
const bericht = (gelaufen: boolean, sperre?: MeetingAutomatikBericht['sperre']): MeetingAutomatikBericht => ({ gelaufen, ...(sperre ? { sperre } : {}), ausgewertet: 0, karten: 0, uebersprungen: 0 });

/** Sperren der Instanz — fail-closed (wie der Manni-Auslöser). */
async function sperre(haushalt: string): Promise<MeetingAutomatikBericht['sperre'] | null> {
  try {
    const { instanzArt } = await import('@/lib/instanz/art');
    if (instanzArt() === 'privat') return 'privat-instanz';
    const { agentenEinstellungLesbar } = await import('@/lib/agenten/einstellung');
    if (!(await agentenEinstellungLesbar().catch(() => false))) return 'unlesbar';
    const [{ loadJson }, { einstellungBestand }] = await Promise.all([import('@/lib/store/local-db'), import('@/lib/agenten/typen')]);
    if ((await loadJson<{ notAus?: unknown }>(einstellungBestand(haushalt)))?.notAus) return 'not-aus';
    if (await import('@/lib/ki/tor').then(m => m.budgetSperre())) return 'budget';
    return null;
  } catch {
    return 'unlesbar';
  }
}

async function businessPersonen(): Promise<{ haushalt: string | null; personen: Set<string> }> {
  const [{ ladeKonten }, { kontenImHaushaltDerInhaber, haushaltDerInhaber }, { kontoSicht }] = await Promise.all([
    import('@/lib/zugang/konten'), import('@/lib/zugang/inhaber'), import('@/lib/zugang/konto-sicht-server'),
  ]);
  const konten = await ladeKonten();
  const personen = new Set<string>();
  for (const k of kontenImHaushaltDerInhaber(konten)) {
    const s = await kontoSicht(k.speicher).catch(() => null);
    if (s?.imHaushalt && s.business && !s.operativ) personen.add(k.speicher);
  }
  return { haushalt: haushaltDerInhaber(konten) ?? null, personen };
}

/** Der Lauf. `sofort` (Tests, Morgenlauf) übergeht nur den Takt-Abstand, nie eine Sperre. */
export async function meetingAuswertungImTakt(o: { sofort?: boolean; origin?: string } = {}): Promise<MeetingAutomatikBericht> {
  const l = lauf();
  if (l.laeuft) return bericht(false, 'laeuft');
  if (!o.sofort && Date.now() - l.zuletzt < MEETING_AUTOMATIK.taktMinuten * 60_000) return bericht(false, 'zu-frueh');
  l.laeuft = true; l.zuletzt = Date.now();
  try {
    const { haushalt, personen } = await businessPersonen();
    if (!haushalt) return bericht(false, 'kein-haushalt');
    const s = await sperre(haushalt);
    if (s) return bericht(false, s);
    const [{ loadJson, updateJson }, { localDay }, { kiSchalterFuer }] = await Promise.all([
      import('@/lib/store/local-db'), import('@/lib/zeit'), import('@/lib/datenschutz/ki-einstellungen'),
    ]);
    const heute = localDay();
    const name = MEETING_AUTOMATIK_BESTAND(haushalt);
    const datei: AutomatikDatei = { eintraege: (await loadJson<AutomatikDatei>(name))?.eintraege ?? {} };
    const meetings = (await loadJson<{ meetings?: ProtokollKopf[] }>('meetings'))?.meetings ?? [];
    const kandidaten = meetingKandidaten(Array.isArray(meetings) ? meetings : [], datei, personen, heute);
    const b = bericht(true);
    if (!kandidaten.length) return b;
    const { innenAdresse } = await import('@/lib/innen');
    const origin = o.origin ?? innenAdresse();
    const { gespraechImHintergrundAuswerten } = await import('./gespraech-auswerten-server');
    for (const k of kandidaten) {
      // Hintergrund-KI der Person aus → kein Modellaufruf, kein Merker (schaltet sie es im Fenster ein, läuft es noch).
      const schalter = await kiSchalterFuer(k.von).catch(() => null);
      if (!schalter?.hintergrund || !schalter.bereiche?.crm) { b.uebersprungen++; continue; }
      // Zwischen zwei Protokollen erneut fail-closed prüfen (Not-Aus kann inzwischen gezogen sein).
      if (await sperre(haushalt)) break;
      const r = await gespraechImHintergrundAuswerten(k.von, k.id, origin).catch(() => ({ ok: false, karten: 0, einwaende: [] as string[], meldung: '', klasse: 'voruebergehend' }));
      const art = ergebnisArt(r);
      const jetzt = new Date().toISOString();
      await updateJson<AutomatikDatei>(name, cur => {
        const d = aufraeumen({ eintraege: cur?.eintraege ?? {} }, heute);
        d.eintraege[k.id] = eintragNach(d.eintraege[k.id], art, jetzt, { karten: r.karten, ...(art !== 'karten' && art !== 'nichts' ? { grund: r.klasse ?? 'abgelehnt' } : {}) });
        return d;
      });
      if (art === 'karten') {
        b.ausgewertet++; b.karten += r.karten;
        try {
          const [{ melde }, { WEG }] = await Promise.all([import('@/lib/meldungen/melden'), import('@/lib/wege')]);
          await melde({ an: k.von, art: 'zoe', titel: `Gespräch ausgewertet · ${r.karten} ${r.karten === 1 ? 'Vorschlag' : 'Vorschläge'} zum Freigeben`, link: WEG.manni('business'), hinweis: 'meeting' });
        } catch { /* die Glocke ist Beiwerk */ }
      } else if (art === 'nichts') b.ausgewertet++;
      else b.uebersprungen++;
    }
    return b;
  } catch (e) {
    console.warn('[manni/meeting-automatik]', e instanceof Error ? e.message.slice(0, 120) : e);
    return bericht(false, 'unlesbar');
  } finally {
    l.laeuft = false;
  }
}
