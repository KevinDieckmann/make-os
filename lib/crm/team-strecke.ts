// ─── Abschluss-Strecke für Team-Konten (rein, client-sicher, P5 14.11.2026) ─────────────────────────────────────────────────────────
// Kevin 14.11.: „Die Jungs müssen sich perfekt durchklicken können, alles eingeben können, und der Vertrag muss direkt sauber rausgehen.“
// EINE Stelle, die aus dem Stand eines Angebots (und seines Vertrags) die Schritte und das „Als Nächstes“ ableitet — die Oberfläche
// (components/os/team/TeamAngebote.tsx) rechnet davon nichts selbst. Nur Zustände, nie Beträge oder Namen. Was der Server erlaubt, sagt er
// (`fertigstellen`: team | inhaber) — die Strecke zeigt es nur an.

import type { TeamAngebot, TeamVertrag } from './team-angebot';

export type SchrittStand = 'fertig' | 'jetzt' | 'wartet' | 'offen' | 'entfaellt';
export type SchrittId = 'entwurf' | 'freigabe' | 'stellen' | 'senden' | 'antwort' | 'vertrag' | 'vertrag-senden' | 'unterschrift';
export interface Schritt { id: SchrittId; name: string; stand: SchrittStand }
export interface Strecke { schritte: Schritt[]; naechstes: string; fertig: boolean }

export const SCHRITT_NAME: Record<SchrittId, string> = {
  entwurf: 'Person, Produkt, Menge', freigabe: 'Freigabe', stellen: 'Stellen', senden: 'Angebot senden', antwort: 'Antwort',
  vertrag: 'Vertrag fertig', 'vertrag-senden': 'Vertrag senden', unterschrift: 'Unterschrift',
};

const gesendet = (x?: { versand?: { brevo?: { zustand: string } } }) => x?.versand?.brevo?.zustand === 'gesendet';
const VERTRAG_RAUS = new Set(['versendet', 'unterschrieben', 'aktiv', 'beendet', 'gekuendigt']);
const VERTRAG_UNTERSCHRIEBEN = new Set(['unterschrieben', 'aktiv', 'beendet', 'gekuendigt']);

/**
 * Die Strecke eines Angebots: Entwurf → (Freigabe) → stellen → senden → Antwort → Vertrag fertig → Vertrag senden → Unterschrift.
 * `vertrag` = der Vertrag mit `angebotId` dieses Angebots (falls schon da), `wer` = wer den Entwurf fertigstellt (vom Server).
 */
export function strecke(a: Pick<TeamAngebot, 'status' | 'abweichungen' | 'freigabe' | 'freigabeGilt' | 'versand'>, vertrag?: Pick<TeamVertrag, 'status' | 'versand'> | null, wer?: 'team' | 'inhaber'): Strecke {
  const abw = (a.abweichungen?.length ?? 0) > 0;
  const nachEntwurf = a.status !== 'entwurf';
  const s: Record<SchrittId, SchrittStand> = { entwurf: 'offen', freigabe: 'offen', stellen: 'offen', senden: 'offen', antwort: 'offen', vertrag: 'offen', 'vertrag-senden': 'offen', unterschrift: 'offen' };
  let naechstes = '';

  if (a.status === 'entwurf') {
    s.entwurf = 'jetzt';
    if (!abw) { s.freigabe = 'entfaellt'; s.entwurf = 'fertig'; s.stellen = 'jetzt'; naechstes = 'Menge prüfen, dann „Stellen“ — zum Listenpreis brauchst du keine Freigabe.'; }
    else if (a.freigabeGilt) { s.entwurf = 'fertig'; s.freigabe = 'fertig'; s.stellen = 'jetzt'; naechstes = 'Freigegeben — jetzt „Stellen“. Jede Änderung braucht eine neue Freigabe.'; }
    else if (a.freigabe?.ergebnis === 'nein') { s.freigabe = 'jetzt'; naechstes = 'Freigabe abgelehnt — zurück auf Listenpreis und Katalog oder neu anfragen.'; }
    else if (a.freigabe && !a.freigabe.ergebnis) { s.entwurf = 'fertig'; s.freigabe = 'wartet'; naechstes = 'Wartet auf die Freigabe der Inhaber — du bekommst Bescheid, dann „Stellen“.'; }
    else { s.entwurf = 'fertig'; s.freigabe = 'jetzt'; naechstes = 'Weicht vom Katalog ab — „Freigabe anfragen“.'; }
    return { schritte: liste(s), naechstes, fertig: false };
  }

  // Ab hier gestellt (oder weiter) — Entwurf, Freigabe und Stellen sind erledigt.
  s.entwurf = 'fertig'; s.freigabe = abw || a.freigabe?.ergebnis === 'ja' ? 'fertig' : 'entfaellt'; s.stellen = 'fertig';
  s.senden = gesendet(a) ? 'fertig' : nachEntwurf && a.status !== 'gestellt' && a.status !== 'abgelaufen' ? 'entfaellt' : 'jetzt';

  if (a.status === 'gestellt' || a.status === 'abgelaufen') {
    if (!gesendet(a)) { naechstes = 'Mail-Vorschau ansehen und das Angebot über Brevo senden.'; return { schritte: liste(s), naechstes, fertig: false }; }
    s.antwort = 'jetzt';
    naechstes = 'Gesendet — sobald die Antwort da ist: „Angenommen“ oder „Abgelehnt“ (mit Grund).';
    return { schritte: liste(s), naechstes, fertig: false };
  }
  if (a.status === 'abgelehnt' || a.status === 'ersetzt') {
    s.antwort = 'fertig'; s.vertrag = 'entfaellt'; s['vertrag-senden'] = 'entfaellt'; s.unterschrift = 'entfaellt';
    return { schritte: liste(s), naechstes: a.status === 'abgelehnt' ? 'Abgelehnt — die Wiedervorlage steht am Kontakt.' : 'Durch eine neue Version ersetzt.', fertig: true };
  }

  // angenommen
  s.antwort = 'fertig';
  if (!vertrag) { s.vertrag = 'wartet'; naechstes = 'Angenommen — der Vertragsentwurf entsteht gerade; gleich neu laden.'; return { schritte: liste(s), naechstes, fertig: false }; }
  if (vertrag.status === 'entwurf') {
    if (wer === 'inhaber') { s.vertrag = 'wartet'; naechstes = 'Die Inhaber stellen den Vertrag fertig (sie haben eine Nachricht) — danach sendest du ihn hier.'; }
    else { s.vertrag = 'jetzt'; naechstes = '„Vertrag fertigstellen“ — Nummer und PDF stehen danach fest.'; }
    return { schritte: liste(s), naechstes, fertig: false };
  }
  s.vertrag = 'fertig';
  if (VERTRAG_UNTERSCHRIEBEN.has(vertrag.status)) {
    s['vertrag-senden'] = 'fertig'; s.unterschrift = 'fertig';
    return { schritte: liste(s), naechstes: 'Unterschrieben — der Abschluss ist komplett.', fertig: true };
  }
  if (!gesendet(vertrag) && !VERTRAG_RAUS.has(vertrag.status)) {
    s['vertrag-senden'] = 'jetzt';
    naechstes = 'Mail-Vorschau ansehen und den Vertrag über Brevo senden.';
    return { schritte: liste(s), naechstes, fertig: false };
  }
  s['vertrag-senden'] = 'fertig'; s.unterschrift = 'jetzt';
  return { schritte: liste(s), naechstes: 'Sobald der unterschriebene Vertrag zurück ist: als PDF hochladen.', fertig: false };
}

const ORDNUNG: SchrittId[] = ['entwurf', 'freigabe', 'stellen', 'senden', 'antwort', 'vertrag', 'vertrag-senden', 'unterschrift'];
const liste = (s: Record<SchrittId, SchrittStand>): Schritt[] => ORDNUNG.map(id => ({ id, name: SCHRITT_NAME[id], stand: s[id] }));
