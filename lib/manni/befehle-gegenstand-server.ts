// ─── Vision Control › Abläufe MIT Gegenstand per Satz — auflösen und starten (Server; 19.12.) ──────────────────────────────────────────────
// `gegenstandBefehl` (lib/manni/befehle-gegenstand.ts) zerlegt den Satz nur. HIER wird der Gegenstand gesucht — mit den vorhandenen Prüfern der
// Bühne (lib/manni/buehne-datensatz-server.ts: je Art der Leser des Bereichs mit dessen Sicht-Regeln) — und, wenn er EINDEUTIG ist, der Ablauf
// über die eine Schreibstelle `ablaufStarten` gestartet. Regeln:
//   · Person aus der Sitzung (der Aufrufer gibt sie mit; ohne Person nichts), Sicht = der Modus, den der Server entschieden hat — nie aus dem Satz.
//   · Nur was die Person in DIESER Sicht sehen darf: kein Konto im Haushalt, Team-Konto, anderer Bereich, „nur ich“ einer anderen Person,
//     Art.-18-Kontakt, unbekannter Name → immer dasselbe `null` (kein Hinweis, ob es den Gegenstand gibt).
//   · Nicht raten: keiner oder mehrere → `null`; der Satz geht dann normal an Manni (der nachfragen kann).
//   · Termin: gesucht wird nur unter den Terminen, die der Ablauf selbst starten würde (`tvKandidaten`: eigene, Business-Kalender, nächste Tage,
//     mit Bezug). „mit <Name>“ = der Kontakt (sonst die Firma), an dem der Termin hängt; ohne „mit“ = der Titel des Termins.
//   · An die Antwort geht nur die Meldung des Kerns (Art, Zahl der Schritte) — nie ein Name oder Titel. In `daten` des Ablaufs stehen nur Kennungen.
// Liest nur, kein Modell, kein Netz. Wächter: tests/manni-gegenstand-research.test.ts.

import { localDay } from '@/lib/zeit';
import { ablaufArt } from '@/lib/ablauf/arten';
import type { AblaufBereich } from '@/lib/ablauf/typen';
import type { TvTermin } from '@/lib/ablauf/arten/termin-vorbereiten';
import type { BuehnenArt, BuehnenFund } from './buehne-datensatz';
import { datensaetzeSuchen, datensatzSuchenMitKunde } from './buehne-datensatz-server';
import { gegenstandBefehl, type GegenstandWunsch } from './befehle-gegenstand';

type Wer = { person: string | null | undefined; sicht: AblaufBereich | null | undefined };

/** Was gestartet wird: die Ablauf-Art und ihre Start-Eingabe (nur Kennungen). */
export interface GegenstandStart { ablauf: string; eingabe: Record<string, string> }

/** Genau EIN sichtbarer Datensatz — sonst null. `mehrere` unterscheidet „keiner“ von „mehrdeutig“ (dann wird nicht in einer anderen Art weitergesucht). */
async function eindeutig(art: BuehnenArt, name: string, wer: Wer): Promise<{ fund: BuehnenFund | null; mehrere: boolean }> {
  const t = await datensaetzeSuchen(art, name, wer);
  return { fund: t.length === 1 ? t[0] : null, mehrere: t.length > 1 };
}

/** Der EINE Termin der nächsten Tage, der zum Wunsch passt — oder null. */
async function terminKennung(w: GegenstandWunsch, wer: Wer & { person: string }): Promise<string | null> {
  const { tvKandidaten } = await import('@/lib/ablauf/arten/termin-vorbereiten');
  const kandidaten = await tvKandidaten(wer.person, localDay());
  if (!kandidaten?.length) return null;
  let treffer: TvTermin[] = [];
  if (w.ueber === 'partner') {
    // Erst der Mensch, dann die Firma. Mehrere Menschen dieses Namens → nicht raten (auch nicht über eine gleichnamige Firma).
    const k = await eindeutig('kontakt', w.name, wer);
    if (k.mehrere) return null;
    const kontakt = k.fund?.kennung;
    if (kontakt) treffer = kandidaten.filter(t => t.kontaktId === kontakt);
    else {
      const firma = (await eindeutig('firma', w.name, wer)).fund?.kennung;
      if (!firma) return null;
      treffer = kandidaten.filter(t => t.firmaId === firma);
    }
  } else {
    // Der Titel über den Bühnen-Prüfer der Termine (eigene, in dieser Sicht sichtbar, ohne Namen eines Art.-18-Kontakts) — davon zählt nur, was der
    // Ablauf auch starten würde. Ein Serientermin hat viele Vorkommen, vorbereitet wird das EINE der nächsten Tage.
    const ids = new Set((await datensaetzeSuchen('termin', w.name, wer)).map(f => f.kennung));
    treffer = kandidaten.filter(t => ids.has(t.schluessel));
  }
  return treffer.length === 1 ? treffer[0].schluessel : null;
}

/**
 * Den Gegenstand eines zerlegten Satzes auflösen → Art + Start-Eingabe, oder null (nicht gefunden, mehrdeutig, nicht sichtbar, falscher Bereich).
 * Die Ablauf-Art muss zum Bereich der Sicht gehören — der Satz wählt nie den Bereich.
 */
export async function gegenstandAufloesen(w: GegenstandWunsch, wer: Wer): Promise<GegenstandStart | null> {
  if (!wer.person || (wer.sicht !== 'business' && wer.sicht !== 'privat')) return null;
  if (ablaufArt(w.ablauf)?.bereich !== wer.sicht) return null;
  const mit = { person: wer.person, sicht: wer.sicht };
  switch (w.gegenstand) {
    case 'termin': { const termin = await terminKennung(w, mit); return termin ? { ablauf: w.ablauf, eingabe: { termin } } : null; }
    // Mandat starten läuft auf dem Fulfillment — gesucht wird unter den Fällen (Business-Mandate, dieselbe Regel wie die Fulfillment-Routen).
    // 19.12. (Assists): trägt das Mandat einen eigenen Titel, findet „Starte das Onboarding für <Kunde>“ es über den Kunden (Kundenname am Mandat →
    // die EINE Firma → der EINE Kontakt; `datensatzSuchenMitKunde`) — nur eindeutig; mehrere Treffer über den Titel → nichts.
    case 'mandat': { const f = await datensatzSuchenMitKunde('fall', w.name, mit); return f ? { ablauf: w.ablauf, eingabe: { mandat: f.kennung } } : null; }
    case 'event': { const f = (await eindeutig('event', w.name, mit)).fund; return f ? { ablauf: w.ablauf, eingabe: { event: f.kennung } } : null; }
    case 'prozess': { const f = (await eindeutig('prozess', w.name, mit)).fund; return f ? { ablauf: w.ablauf, eingabe: { prozess: f.kennung } } : null; }
    default: return null;
  }
}

/** Antwort für `/api/kimmi`: der Ablauf läuft (neu gestartet oder schon vorher) — `reply` ohne Namen, `ablauf` = Kennung. */
export interface GegenstandAntwort { reply: string; ablauf: string; gestartet: boolean }
export const GEGENSTAND_LAEUFT_SCHON = 'Ein Ablauf dieser Art läuft schon — die Schritte stehen in der Schritt-Leiste. Schließ ihn dort ab oder brich ihn ab, dann starte ich den neuen.';

/**
 * Der ganze Weg für einen Satz: zerlegen → auflösen → starten. `null` = kein solcher Befehl, nichts Eindeutiges oder die Art hat den Start abgelehnt
 * (z. B. das Event liegt nicht vor uns) — dann antwortet Manni wie bisher. Der Bereich ist der Modus des Gesprächs (Server-Entscheid).
 */
export async function gegenstandPerSatz(text: string, wer: { person: string | null | undefined; modus: AblaufBereich | null | undefined }): Promise<GegenstandAntwort | null> {
  if (!wer.person || (wer.modus !== 'business' && wer.modus !== 'privat')) return null;
  const wunsch = gegenstandBefehl(text, wer.modus);
  if (!wunsch) return null;
  const start = await gegenstandAufloesen(wunsch, { person: wer.person, sicht: wer.modus });
  if (!start) return null;
  const { ablaufStarten } = await import('@/lib/ablauf/server');
  const r = await ablaufStarten(wer.person, wer.modus, start.ablauf, start.eingabe, { anzeige: false });
  if (r.ok) return { reply: r.meldung, ablauf: r.ablauf.id, gestartet: true };
  if (r.ablauf) return { reply: GEGENSTAND_LAEUFT_SCHON, ablauf: r.ablauf.id, gestartet: false };
  return null;
}
