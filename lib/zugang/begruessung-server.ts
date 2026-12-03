// ─── Persönlicher Begrüßungs-Link — Server (03.12.) — EINE Lese-/Schreibstelle des Bestands `begruessungen` ───────────────────────
// Token: 128 Bit aus `crypto.randomBytes`, nur der SHA-256-Fingerabdruck liegt im Bestand. Auflösen liefert das Konto nur, wenn der Link gilt
// UND das Konto noch existiert. Der Link selbst meldet niemanden an — die Anmelde-Route prüft das Passwort wie immer (Bremsen, 2FA, Protokoll).
import { createHash, randomBytes } from 'node:crypto';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { neueKennung } from '@/lib/kennung';
import { ladeKonten, type Konto } from '@/lib/zugang/konten';
import { HALLO_MAX, HALLO_TAGE, begruessungFinden, begruessungenOffen, istHalloToken, type BegruessungenDatei } from './begruessung';

export const BEGRUESSUNGEN = 'begruessungen';
const fp = (token: string) => createHash('sha256').update(token).digest('hex');

export class BegruessungVoll extends Error { constructor() { super('Zu viele offene Begrüßungs-Links — bitte später noch einmal.'); } }

/** Neuer Link für `speicher` (ersetzt einen offenen Link derselben Person). Gibt das Token EINMAL zurück. */
export async function begruessungAnlegen(von: string, speicher: string, jetzt = new Date()): Promise<{ token: string; bis: string }> {
  const token = `h1-${randomBytes(16).toString('hex')}`;
  const bis = new Date(jetzt.getTime() + HALLO_TAGE * 86_400_000).toISOString();
  await updateJson<BegruessungenDatei>(BEGRUESSUNGEN, cur => {
    const offen = begruessungenOffen(cur, jetzt.getTime()).filter(l => l.speicher !== speicher);
    if (offen.length >= HALLO_MAX) throw new BegruessungVoll();
    return { links: [...offen, { id: neueKennung('bg'), fp: fp(token), speicher, von, am: jetzt.toISOString(), bis }] };
  });
  return { token, bis };
}

/** Link → Konto (oder null: falsche Form, unbekannt, abgelaufen, Konto weg). Schreibt nichts. */
export async function begruessungKonto(token: unknown, jetzt = Date.now()): Promise<Konto | null> {
  if (!istHalloToken(token)) return null;
  const l = begruessungFinden(await loadJson<BegruessungenDatei>(BEGRUESSUNGEN), fp(token), jetzt);
  if (!l) return null;
  return (await ladeKonten()).konten.find(k => k.speicher === l.speicher) ?? null;
}

/** Nach einer erfolgreichen Anmeldung über den Link: Zeitpunkt vermerken (nur Zahl/Zeit, der Link gilt weiter bis zum Ablauf). */
export async function begruessungBenutzt(token: string, jetzt = new Date()): Promise<void> {
  if (!istHalloToken(token)) return;
  const f = fp(token);
  await updateJson<BegruessungenDatei>(BEGRUESSUNGEN, cur => {
    const links = begruessungenOffen(cur, jetzt.getTime());
    if (!links.some(l => l.fp === f && !l.benutztAm)) return cur ?? { links };
    return { links: links.map(l => (l.fp === f && !l.benutztAm ? { ...l, benutztAm: jetzt.toISOString() } : l)) };
  });
}

/** Konto gelöscht: seine Links fallen weg. */
export async function begruessungenOhnePerson(speicher: string): Promise<number> {
  let n = 0;
  const cur = await loadJson<BegruessungenDatei>(BEGRUESSUNGEN);
  if (!cur?.links?.some(l => l.speicher === speicher || l.von === speicher)) return 0;
  await updateJson<BegruessungenDatei>(BEGRUESSUNGEN, c => {
    const links = (c?.links ?? []).filter(l => l.speicher !== speicher && l.von !== speicher);
    n = (c?.links?.length ?? 0) - links.length;
    return { links };
  });
  return n;
}
