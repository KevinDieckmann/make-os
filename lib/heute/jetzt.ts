// ─── Heute: Zeile „Jetzt · als Nächstes“ (25.12., Bewertung „10/10“) ──────────────────────────────────────────────────────────────────
// Rein, client-sicher. Ganz oben im Tages-Briefing steht in einer Zeile, was gerade läuft bzw. als Nächstes kommt (Termin mit Zeit bis
// dahin) und der nächste offene Top-3-Punkt. Rechnet nur aus den Briefing-Zahlen — kein eigener Abruf.
import type { BriefingZahlen } from './briefing';

export interface JetztZeile {
  termin?: { titel: string; text: string; laeuft: boolean; href?: string };
  naechstes?: string;
}

const minuten = (hhmm: string): number | null => { const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
/** „in 5 Min.“, „in 1 Std. 20 Min.“ — ab 3 Stunden nur die Uhrzeit. */
const abstand = (min: number, uhr: string): string => {
  if (min <= 0) return 'jetzt';
  if (min >= 180) return `um ${uhr}`;
  const h = Math.floor(min / 60), r = min % 60;
  return h ? `in ${h} Std.${r ? ` ${r} Min.` : ''}` : `in ${r} Min.`;
};

/** `jetzt` = Berliner Wandzeit „HH:MM“. Nichts zu zeigen → leeres Objekt (die Zeile entfällt). */
export function jetztZeile(z: Pick<BriefingZahlen, 'termine' | 'top3'>, jetzt: string): JetztZeile {
  const raus: JetztZeile = {};
  const e = z.termine.erster;
  const nun = minuten(jetzt);
  if (e) {
    const start = minuten(e.uhr), ende = e.bis ? minuten(e.bis) : null;
    if (!e.uhr || start == null || nun == null) raus.termin = { titel: e.titel, text: 'heute', laeuft: false, href: e.href };
    else if (e.laeuft || (start <= nun && (ende == null || nun < ende))) {
      raus.termin = { titel: e.titel, text: ende != null ? `läuft noch ${Math.max(1, ende - nun)} Min.` : 'läuft', laeuft: true, href: e.href };
    } else if (start > nun) raus.termin = { titel: e.titel, text: abstand(start - nun, e.uhr), laeuft: false, href: e.href };
  }
  const n = z.top3.naechstes?.trim();
  if (n) raus.naechstes = n;
  return raus;
}
