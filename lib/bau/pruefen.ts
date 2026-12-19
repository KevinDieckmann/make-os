// ─── Build-Kennung prüfen (Server, 29.09., A2) — siehe lib/bau/kennung.ts ───
// In jede schreibende Route, die geteilte Bestände ändert (Aufgaben, CRM, Kartei, Angebote …), direkt nach der
// Zugangsprüfung: `const alt = bauPruefen(req); if (alt) return alt;`

import { NextResponse } from 'next/server';
import { istDienst } from '@/lib/zugang/dienst';
import { kanalDerAnfrage } from '@/lib/zugang/kanal';
import { BAU_KOPF, NEU_LADEN_TEXT, bauKennung } from './kennung';

/**
 * Kommt die Anfrage aus einem anderen Bau (oder ohne Kennung)? Dienstweg und Läufe ohne eigene Kennung: nie.
 * Kanäle Telegram/WhatsApp (Sicherheitsprüfung 19.12., c1): sie tragen wie der Dienstweg keine Browser-Kennung — ausgenommen NUR über die
 * geprüfte Marke der Middleware (`kanalDerAnfrage`: Kanal-Schlüssel gesetzt UND `x-make-kanal-ok`, die ein Browser nie durchbringt — die
 * Middleware löscht sie bei jeder Anfrage und setzt sie nur nach gültigem Schlüssel von innen für `POST /api/kimmi`). Nie über einen Kopf wie
 * `x-make-kanal-art` oder `x-make-person`.
 */
export function bauFremd(req: Request): boolean {
  const eigen = bauKennung();
  if (!eigen || istDienst(req) || kanalDerAnfrage(req)) return false;
  return req.headers.get(BAU_KOPF) !== eigen;
}

/** 409 `{ neuLaden: true }` für fremde Baue — sonst null. */
export function bauPruefen(req: Request): NextResponse | null {
  if (!bauFremd(req)) return null;
  return NextResponse.json({ ok: false, neuLaden: true, error: NEU_LADEN_TEXT, fehler: NEU_LADEN_TEXT }, { status: 409 });
}
