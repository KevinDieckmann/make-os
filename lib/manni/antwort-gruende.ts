// ─── Daumen an Mannis Antworten: die Gründe (18.12.) — rein, Server und Browser ────────────────────────────────────────────────────
// Ein Daumen runter trägt höchstens EINEN Grund aus dieser festen Liste — nie Freitext (nur Metadaten, wie bei den Heads).
// Kennungen nie ändern: sie stehen an gespeicherten Nachrichten.
export const ANTWORT_GRUENDE = [
  { id: 'a-falsch', label: 'stimmt nicht' },
  { id: 'a-beleg', label: 'Zahl ohne Beleg' },
  { id: 'a-unvollstaendig', label: 'fehlt etwas' },
  { id: 'a-thema', label: 'am Thema vorbei' },
  { id: 'a-nicht-getan', label: 'nicht erledigt' },
  { id: 'a-lang', label: 'zu lang' },
] as const;
export type AntwortGrund = typeof ANTWORT_GRUENDE[number]['id'];
export const istAntwortGrund = (g: string): g is AntwortGrund => ANTWORT_GRUENDE.some(x => x.id === g);
