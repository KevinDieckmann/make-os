// ─── Ankommen — der geführte erste Start der privaten App (29.11.) ──────────────────────────────────────────────────────────────────
// Auftrag: „ein sauberes Onboarding, damit wir beide wirklich auf die App kommen“ (Klickrunde: Ankommen mit Maki · Sicherheit & Datenschutz ·
// Paar-Start · Verbinden). Je Person EIN Ablauf auf `/os/ankommen` (nur Art `privat`, sonst 404). Die Schritte sind nur Daten; gelesen und
// geschrieben wird jeder Schritt über seinen VORHANDENEN Weg (Konto, zweiter Faktor, Gesundheits-Einwilligung, Familie, Kalender, WHOOP,
// Ziele, Datenschutz-Einrichtung). Gespeichert wird hier nur, welche Schritte eine Person gesehen bzw. übersprungen hat und wann sie fertig
// war (`ankommen--<speicher>`, nur Kennung + Zeitpunkt). Rein (Server und Browser). Nichts Persönliches: Namen kommen aus dem Konto.

export type AnkommenId = 'willkommen' | 'sicherheit' | 'gesundheit' | 'sichtbar' | 'paar' | 'verbinden' | 'instanz' | 'fertig';

export interface AnkommenSchritt {
  id: AnkommenId;
  /** Kurzer Name in der Fortschrittsleiste. */
  kurz: string;
  titel: string;
  /** Was Maki dazu sagt — ein, zwei Sätze, Du-Anrede. */
  satz: string;
  /** Nur für Inhaber (Instanz-Einstellungen). */
  nurInhaber?: true;
  /** Darf übersprungen werden (sonst nur „Weiter“). */
  ueberspringbar?: true;
}

export const ANKOMMEN_SCHRITTE: readonly AnkommenSchritt[] = [
  { id: 'willkommen', kurz: 'Hallo', titel: 'Schön, dass du da bist.', satz: 'Ich bin Maki und begleite euch hier. In ein paar Minuten ist alles so eingerichtet, dass ihr es wirklich benutzen könnt — Schritt für Schritt, nichts davon ist endgültig.' },
  { id: 'sicherheit', kurz: 'Sicherheit', titel: 'Dein Zugang, gut geschützt', satz: 'Hier liegt euer Privatleben. Deshalb meldest du dich zusätzlich mit einem Sechssteller aus deiner Authenticator-App an — das dauert eine Minute und schützt euch beide.' },
  { id: 'gesundheit', kurz: 'Gesundheit', titel: 'Deine Gesundheit gehört dir', satz: 'Schlaf, Bewegung, Erholung — das ist sensibel. Du entscheidest in drei Stufen, was die App damit tun darf. Alles lässt sich später ändern.', ueberspringbar: true },
  { id: 'sichtbar', kurz: 'Wer sieht was', titel: 'Was ihr voneinander seht', satz: 'Manches teilt ihr, manches gehört nur dir. So ist es hier geregelt — ohne Ausnahmen, auch nicht für mich.' },
  { id: 'paar', kurz: 'Ihr zwei', titel: 'Euer Start zu zweit', satz: 'Eine Frage am Tag, ein fester Date-Abend, ein kurzer Wochen-Check. Kleine Dinge, die viel tragen. Leg hier fest, was zu euch passt.', ueberspringbar: true },
  { id: 'verbinden', kurz: 'Verbinden', titel: 'Kalender, Ziele, Körper', satz: 'Wenn du magst, hole ich deinen Kalender, deine Ziele fürs Jahr und deine WHOOP-Werte dazu. Alles freiwillig, alles einzeln.', ueberspringbar: true },
  { id: 'instanz', kurz: 'Euer Ort', titel: 'Euer Ort, sauber eingerichtet', satz: 'Zwei Dinge regelt nur ein Inhaber: wer verantwortlich ist (fürs Impressum und den Datenschutz) und dass alle mit zweitem Faktor anmelden.', nurInhaber: true },
  { id: 'fertig', kurz: 'Fertig', titel: 'Angekommen.', satz: 'Das war’s. Ab jetzt bin ich unten in der Leiste — frag mich einfach. Und wenn du etwas ändern willst: alles steht unter Einstellungen.' },
];

export const ANKOMMEN_IDS: readonly AnkommenId[] = ANKOMMEN_SCHRITTE.map(s => s.id);
export const istAnkommenId = (x: unknown): x is AnkommenId => typeof x === 'string' && (ANKOMMEN_IDS as readonly string[]).includes(x);

/** Die Schritte, die diese Person sieht (Inhaber zusätzlich die Instanz). */
export function schritteFuer(inhaber: boolean): AnkommenSchritt[] {
  return ANKOMMEN_SCHRITTE.filter(s => !s.nurInhaber || inhaber);
}

export interface AnkommenEintrag { am: string; uebersprungen?: true }
export interface AnkommenStand {
  schritte: Partial<Record<AnkommenId, AnkommenEintrag>>;
  /** Zeitpunkt, zu dem die Person „Angekommen“ bestätigt hat — dann zeigt Heute keinen Hinweis mehr. */
  fertigAm?: string;
}

export const LEER_STAND: AnkommenStand = { schritte: {} };

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;

/** Was gespeichert werden darf: nur bekannte Kennungen, nur Zeitpunkte. Unbekanntes fällt weg (nie still Fremdes behalten). */
export function standSaeubern(roh: unknown): AnkommenStand {
  if (!roh || typeof roh !== 'object') return { schritte: {} };
  const r = roh as { schritte?: unknown; fertigAm?: unknown };
  const schritte: AnkommenStand['schritte'] = {};
  if (r.schritte && typeof r.schritte === 'object') {
    for (const [k, v] of Object.entries(r.schritte as Record<string, unknown>)) {
      if (!istAnkommenId(k) || !v || typeof v !== 'object') continue;
      const e = v as { am?: unknown; uebersprungen?: unknown };
      if (typeof e.am !== 'string' || !ISO.test(e.am)) continue;
      schritte[k] = e.uebersprungen === true ? { am: e.am, uebersprungen: true } : { am: e.am };
    }
  }
  const out: AnkommenStand = { schritte };
  if (typeof r.fertigAm === 'string' && ISO.test(r.fertigAm)) out.fertigAm = r.fertigAm;
  return out;
}

export type AnkommenOp =
  | { aktion: 'schritt'; id: AnkommenId; uebersprungen?: boolean }
  | { aktion: 'fertig' }
  | { aktion: 'neu' };

/** Eine Änderung anwenden (rein). `neu` = noch einmal von vorn (alles bleibt in den Fach-Beständen, nur die Spur wird geleert). */
export function standAnwenden(alt: AnkommenStand, op: AnkommenOp, jetzt: string): AnkommenStand {
  if (op.aktion === 'neu') return { schritte: {} };
  if (op.aktion === 'fertig') return { ...alt, schritte: { ...alt.schritte, fertig: { am: jetzt } }, fertigAm: jetzt };
  const eintrag: AnkommenEintrag = op.uebersprungen ? { am: jetzt, uebersprungen: true } : { am: jetzt };
  return { ...alt, schritte: { ...alt.schritte, [op.id]: eintrag } };
}

/** Die Operation aus einem Anfrage-Körper — oder null (400). */
export function opAus(b: unknown): AnkommenOp | null {
  if (!b || typeof b !== 'object') return null;
  const x = b as { aktion?: unknown; id?: unknown; uebersprungen?: unknown };
  if (x.aktion === 'fertig' || x.aktion === 'neu') return { aktion: x.aktion };
  if (x.aktion === 'schritt' && istAnkommenId(x.id) && x.id !== 'fertig') {
    if (x.uebersprungen !== undefined && typeof x.uebersprungen !== 'boolean') return null;
    return { aktion: 'schritt', id: x.id, ...(x.uebersprungen ? { uebersprungen: true } : {}) };
  }
  return null;
}

/** Der erste Schritt, den die Person noch nicht gesehen hat (für „weiter, wo du warst“) — fertig = letzter. */
export function naechsterSchritt(stand: AnkommenStand, inhaber: boolean): AnkommenId {
  const liste = schritteFuer(inhaber);
  if (stand.fertigAm) return 'fertig';
  return (liste.find(s => s.id !== 'fertig' && !stand.schritte[s.id]) ?? liste[liste.length - 1]).id;
}

/** Wie viele der Schritte (ohne „fertig“) gesehen sind — für den Hinweis auf Heute. */
export function fortschritt(stand: AnkommenStand, inhaber: boolean): { gesehen: number; gesamt: number } {
  const liste = schritteFuer(inhaber).filter(s => s.id !== 'fertig');
  return { gesehen: liste.filter(s => stand.schritte[s.id]).length, gesamt: liste.length };
}
