// ─── Ablauf-Karten: je Schritt höchstens EINE offene Karte (23.12., Prüf-Schleife Power Hour) ──────────────────────────
// Sagt die Person zweimal „weiter“ oder korrigiert das Ergebnis, bevor sie freigegeben hat, ersetzt die neuere Karte die ältere — die ältere
// wird mit Grund „ersetzt“ abgelehnt (bleibt im Verlauf sichtbar, nie still gelöscht). Die Regel ist rein; der Server-Teil ruft `entscheide`.

/** Rein: die offenen `ablauf_weiter`-Karten derselben Person für denselben Ablauf und Schritt. */
export function gleicheSchrittKarten(
  offen: readonly { id: string; werkzeug: string; person?: string; eingabe?: Record<string, unknown> }[],
  o: { person: string; ablaufId: string; schritt?: string | null },
): string[] {
  return offen.filter(v => v.werkzeug === 'ablauf_weiter' && (v.person ?? null) === o.person
    && v.eingabe?.ablauf === o.ablaufId && (v.eingabe?.schritt ?? null) === (o.schritt ?? null)).map(v => v.id);
}

export const ERSETZT_GRUND = 'durch eine neuere Karte für denselben Schritt ersetzt';

/** Lehnt ältere offene Karten desselben Schritts ab (nie werfend; ohne Treffer nichts). Gibt die Zahl zurück. */
export async function aeltereSchrittKartenErsetzen(person: string, ablaufId: string, schritt: string | null | undefined, ausser: string): Promise<number> {
  try {
    const { liesFuer, entscheide } = await import('@/lib/manni/stapel');
    const ids = gleicheSchrittKarten(await liesFuer(person, 'offen'), { person, ablaufId, schritt }).filter(id => id !== ausser);
    for (const id of ids) await entscheide(id, 'abgelehnt', { grund: ERSETZT_GRUND, von: person });
    return ids.length;
  } catch { return 0; }
}
