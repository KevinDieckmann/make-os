// ─── Reha-Tagebuch im Privat-Vault (24.12., Block C) — Server ────────────────────────────────────────────────────
// Nach dem Ja auf die Karte `reha_tagebuch` (Check-in + Übungen im Bestand `erholung--<person>`) kommt EINE Zeile ins eigene Tagebuch
// `Gesundheit/Reha-Tagebuch.md` im Privat-Vault der Person — nur, wenn der Privat-Vault eingerichtet ist, die Person Gesundheitsdaten verarbeiten
// lässt (Einwilligung (a), Regel von `gesundheitSchreibSperre`) und die Sperre des privaten Bereichs nichts einwendet. Wirft nie: ein Fehler hier macht den
// Eintrag im Bestand nicht ungültig, er steht nur als Satz im Ergebnis.

import { REHA_TAGEBUCH_PFAD, tagebuchZeile } from './reha';
import { programmeAus } from '@/lib/manni/aktionen/privat';

export async function rehaTagebuchInVault(person: string, felder: Readonly<Record<string, unknown>>): Promise<string> {
  try {
    const [{ privatVaultZiel }, { gesundheitVerarbeitungErlaubt }, { privatLaufSperre }, { kontoSicht }, S, { erholungLaden }] = await Promise.all([
      import('@/lib/brain/vault-ziel'), import('@/lib/datenschutz/gesundheit-einwilligung'), import('@/lib/brain/privat-vault'),
      import('@/lib/zugang/konto-sicht-server'), import('@/lib/brain/privat-vault-server'), import('./erholung-server'),
    ]);
    if (!privatVaultZiel().ok) return '';
    // dieselbe Regel wie `gesundheitSchreibSperre` (Einwilligung (a)), hier ohne Antwort-Objekt.
    if (!(await gesundheitVerarbeitungErlaubt(person))) return '';
    const konto = await kontoSicht(person).catch(() => null);
    if (privatLaufSperre({ person, sicht: 'privat', herkunft: null, hintergrund: false, konto })) return '';
    const { erholung } = await erholungLaden(person);
    const name = (id: string) => erholung?.programme.find(p => p.id === id)?.name;
    const zahl = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : undefined);
    const zeile = tagebuchZeile({
      tag: String(felder.tag), befinden: zahl(felder.befinden), belastbar: zahl(felder.belastbar),
      notiz: typeof felder.notiz === 'string' ? felder.notiz : undefined, programme: programmeAus(felder.programme),
      schmerz: zahl(felder.schmerz), schwierigkeit: zahl(felder.schwierigkeit),
    }, name);
    const opt = { gesundheit: 'verarbeiten' as const };
    let r = await S.privatNotizAnhaengen(person, REHA_TAGEBUCH_PFAD, zeile, opt);
    if (!r.ok && r.klasse === 'nicht_gefunden') r = await S.privatNotizAnlegen(person, REHA_TAGEBUCH_PFAD, `# Reha-Tagebuch\n\n${zeile}`, opt);
    return r.ok ? ` · Im Reha-Tagebuch (Privat-Vault) ergänzt.` : ` · Reha-Tagebuch im Vault nicht ergänzt: ${r.fehler.slice(0, 160)}`;
  } catch { return ' · Reha-Tagebuch im Vault gerade nicht erreichbar — der Eintrag im Bestand steht.'; }
}
