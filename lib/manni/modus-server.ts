// ─── Vision Control: der Modus einer Anfrage (Server, 18.12.) — die Regel steht rein in ./modus.ts ───────────────────────────────────────
// EINE Stelle für die Routen von Vision Control (`/api/manni/{runde,ticker,laufend,instrumente}`): NACH dem Tor (Haushalt des Inhabers mit
// Person) liest sie den Modus aus `?space=` — er ist Pflicht (400) — und prüft ihn gegen das Konto: den Modus Privat bekommt ein Konto „nur
// Business“ nie (403, ohne Inhalt). Die Route liefert danach NUR Inhalte dieses Modus. Der Modus kommt nie aus einem Körper, einem Kopf
// oder einer Werkzeug-Eingabe.
import { NextResponse } from 'next/server';
import { sichtDerAnfrage } from '@/lib/zugang/sicht-bereich';
import { kontoSicht } from '@/lib/zugang/konto-sicht-server';
import { KEIN_PRIVAT_MODUS, MODUS_FEHLT, modusAus, modusErlaubt, type MissionModus } from './modus';

export type ModusDerAnfrage = { modus: MissionModus; antwort?: undefined } | { modus?: undefined; antwort: Response };

const nein = (status: number, text: string) => NextResponse.json({ ok: false, fehler: text, error: text }, { status, headers: { 'Cache-Control': 'no-store' } });

/** Darf die Person diesen Modus benutzen? Unlesbarer Konten-Bestand → nein (fail-closed). */
export async function modusErlaubtFuer(person: string, modus: MissionModus): Promise<boolean> {
  const k = await kontoSicht(person).catch(() => null);
  return modusErlaubt(modus, k);
}

/** Der Modus der Anfrage — oder die fertige Antwort (400 ohne Modus, 403 ohne Recht). Erst NACH dem Tor der Route aufrufen. */
export async function modusDerAnfrage(req: Request, person: string): Promise<ModusDerAnfrage> {
  const modus = modusAus(sichtDerAnfrage(req));
  if (!modus) return { antwort: nein(400, MODUS_FEHLT) };
  if (!(await modusErlaubtFuer(person, modus))) return { antwort: nein(403, modus === 'privat' ? KEIN_PRIVAT_MODUS : 'Kein Zugang.') };
  return { modus };
}
