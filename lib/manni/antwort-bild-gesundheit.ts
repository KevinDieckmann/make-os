// ─── Antwort-Bilder für die eigene Gesundheit (24.12.) — rein, Server UND Browser ───────────────────────────────────────────────────
// Drei Bilder im Modus Privat, geliefert NUR von `gesundheit_lage` (lib/manni/gesundheit-werkzeuge.ts — Art. 9, Einwilligung (b) der Person selbst):
//   gesundheitsplan   Reha/Wiedereinstieg als Stufen-Leiste, Gesundheitsziel als Pfad mit Datum — Lage je Stufe, nächster Check-in, abgestimmt ja/nein
//   raster            Routinen der Woche: je Routine sieben Tage (erledigt · offen · frei · kommt) und die Serie
//   gesundheit-woche  Wie geht es mir diese Woche: je Tag Schlaf (h), Recovery (%), Strain, Routinen erledigt/fällig, Erholung (Min.)
// Regeln wie lib/manni/antwort-bild.ts: Prüfstelle `gesundheitBildAus` (unbekannte Felder fallen weg), Texte nur aus festen Listen, KEINE Titel, Namen
// oder Notizen — Stufen heißen im Bild „Stufe 1 …“, Routinen „Routine 1 …“; die Namen stehen nur in der Antwort an die Person selbst. Ohne Werte: Leerbild
// mit dem Weg zum Eintragen. Rot nur für Überfälliges (Stufe vorbei, Check-in vorbei). Nie in Telegram (die Route gibt Bilder dort nicht weiter).

export const GESUNDHEIT_BILD_ARTEN = ['gesundheitsplan', 'raster', 'gesundheit-woche'] as const;
export type GesundheitBildArt = (typeof GESUNDHEIT_BILD_ARTEN)[number];

export const GESUNDHEIT_BILD_GRENZEN = { stufen: 12, routinen: 8, tage: 7, streak: 3650, minuten: 1440, schlaf: 24 } as const;

export const GESUNDHEIT_BILD_TITEL: Readonly<Record<GesundheitBildArt, string>> = {
  gesundheitsplan: 'Gesundheitsplan',
  raster: 'Routinen dieser Woche',
  'gesundheit-woche': 'Wie geht es mir diese Woche?',
};

export const PLAN_ART_BILD: Readonly<Record<string, string>> = { reha: 'Reha', wiedereinstieg: 'Wiedereinstieg', ziel: 'Gesundheitsziel' };
export const STUFE_LAGE_WORT: Readonly<Record<string, string>> = { erledigt: 'geschafft', aktuell: 'dran', offen: 'kommt', ueberfaellig: 'überfällig' };
export const RASTER_WORT: Readonly<Record<string, string>> = { erledigt: 'erledigt', offen: 'offen', frei: 'nicht dran', kommt: 'kommt noch' };
const RASTER_ZUSTAENDE = Object.keys(RASTER_WORT);

export interface GesundheitsplanBild {
  art: 'gesundheitsplan';
  plan: string;
  planArt: 'reha' | 'wiedereinstieg' | 'ziel';
  stufen: { id: string; lage: 'erledigt' | 'aktuell' | 'offen' | 'ueberfaellig'; bis?: string }[];
  checkin?: string;
  checkinUeberfaellig: boolean;
  abgestimmt: boolean;
  weitere: number;
}
export interface RasterBild {
  art: 'raster';
  /** Montag der Woche. */
  von: string;
  heute: string;
  routinen: { id: string; tage: ('erledigt' | 'offen' | 'frei' | 'kommt')[]; streak: number }[];
  weitere: number;
}
export interface WocheTag { tag: string; schlaf?: number; recovery?: number; strain?: number; routinen: number; faellig: number; erholung: number }
export interface GesundheitWocheBild { art: 'gesundheit-woche'; von: string; heute: string; tage: WocheTag[] }
export type GesundheitBild = GesundheitsplanBild | RasterBild | GesundheitWocheBild;

const TAG = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:~-]{0,89}$/;
const istObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const ganz = (x: unknown, max: number): number | null => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= max ? x : null);
const dezimal = (x: unknown, max: number): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= max ? Math.round(x * 10) / 10 : null);

/** DIE Prüfstelle der Gesundheitsbilder (aufgerufen aus `antwortBildAus`). Verstoß an einer Pflichtstelle → null (kein Bild). */
export function gesundheitBildAus(x: unknown): GesundheitBild | null {
  if (!istObj(x) || !GESUNDHEIT_BILD_ARTEN.includes(x.art as GesundheitBildArt)) return null;
  switch (x.art as GesundheitBildArt) {
    case 'gesundheitsplan': {
      if (typeof x.plan !== 'string' || !ID.test(x.plan) || !PLAN_ART_BILD[String(x.planArt)] || !Array.isArray(x.stufen) || x.stufen.length > GESUNDHEIT_BILD_GRENZEN.stufen) return null;
      const weitere = ganz(x.weitere ?? 0, 1000);
      if (weitere === null || (x.checkin !== undefined && (typeof x.checkin !== 'string' || !TAG.test(x.checkin)))) return null;
      const stufen: GesundheitsplanBild['stufen'] = [];
      for (const s of x.stufen) {
        if (!istObj(s) || typeof s.id !== 'string' || !ID.test(s.id) || !STUFE_LAGE_WORT[String(s.lage)]) return null;
        if (s.bis !== undefined && (typeof s.bis !== 'string' || !TAG.test(s.bis))) return null;
        stufen.push({ id: s.id, lage: s.lage as GesundheitsplanBild['stufen'][number]['lage'], ...(typeof s.bis === 'string' ? { bis: s.bis } : {}) });
      }
      return {
        art: 'gesundheitsplan', plan: x.plan, planArt: x.planArt as GesundheitsplanBild['planArt'], stufen,
        ...(typeof x.checkin === 'string' ? { checkin: x.checkin } : {}), checkinUeberfaellig: x.checkinUeberfaellig === true && typeof x.checkin === 'string', abgestimmt: x.abgestimmt === true, weitere,
      };
    }
    case 'raster': {
      if (typeof x.von !== 'string' || !TAG.test(x.von) || typeof x.heute !== 'string' || !TAG.test(x.heute) || !Array.isArray(x.routinen) || x.routinen.length > GESUNDHEIT_BILD_GRENZEN.routinen) return null;
      const weitere = ganz(x.weitere ?? 0, 1000);
      if (weitere === null) return null;
      const routinen: RasterBild['routinen'] = [];
      for (const r of x.routinen) {
        if (!istObj(r) || typeof r.id !== 'string' || !ID.test(r.id) || !Array.isArray(r.tage) || r.tage.length !== 7 || !r.tage.every(t => RASTER_ZUSTAENDE.includes(String(t)))) return null;
        const streak = ganz(r.streak, GESUNDHEIT_BILD_GRENZEN.streak);
        if (streak === null) return null;
        routinen.push({ id: r.id, tage: r.tage as RasterBild['routinen'][number]['tage'], streak });
      }
      return { art: 'raster', von: x.von, heute: x.heute, routinen, weitere };
    }
    case 'gesundheit-woche': {
      if (typeof x.von !== 'string' || !TAG.test(x.von) || typeof x.heute !== 'string' || !TAG.test(x.heute) || !Array.isArray(x.tage) || x.tage.length !== 7) return null;
      const tage: WocheTag[] = [];
      for (const t of x.tage) {
        if (!istObj(t) || typeof t.tag !== 'string' || !TAG.test(t.tag)) return null;
        const routinen = ganz(t.routinen, 100), faellig = ganz(t.faellig, 100), erholung = ganz(t.erholung, GESUNDHEIT_BILD_GRENZEN.minuten);
        if (routinen === null || faellig === null || erholung === null) return null;
        const schlaf = t.schlaf === undefined ? undefined : dezimal(t.schlaf, GESUNDHEIT_BILD_GRENZEN.schlaf);
        const recovery = t.recovery === undefined ? undefined : ganz(t.recovery, 100);
        const strain = t.strain === undefined ? undefined : dezimal(t.strain, 21);
        if (schlaf === null || recovery === null || strain === null) return null;
        tage.push({ tag: t.tag, ...(schlaf !== undefined ? { schlaf } : {}), ...(recovery !== undefined ? { recovery } : {}), ...(strain !== undefined ? { strain } : {}), routinen, faellig, erholung });
      }
      return { art: 'gesundheit-woche', von: x.von, heute: x.heute, tage };
    }
  }
  return null;
}

// ── Bauer (nur Zahlen, Tage, Kennungen) ──────────────────────────────────────────────────────────────────────────────────────────

export function gesundheitsplanBild(l: { id: string; art: string; stufen: readonly { id: string; lage: string; bis?: string }[]; naechsterCheckin: string | null; checkinUeberfaellig: boolean; abgestimmt: boolean }): GesundheitsplanBild | null {
  const st = l.stufen.slice(0, GESUNDHEIT_BILD_GRENZEN.stufen).map(s => ({ id: s.id, lage: s.lage, ...(s.bis ? { bis: s.bis } : {}) }));
  return gesundheitBildAus({ art: 'gesundheitsplan', plan: l.id, planArt: l.art, stufen: st, ...(l.naechsterCheckin ? { checkin: l.naechsterCheckin } : {}), checkinUeberfaellig: l.checkinUeberfaellig, abgestimmt: l.abgestimmt, weitere: l.stufen.length - st.length }) as GesundheitsplanBild | null;
}

export function rasterBild(von: string, heute: string, routinen: readonly { id: string; tage: readonly string[]; streak: number }[]): RasterBild | null {
  const r = routinen.slice(0, GESUNDHEIT_BILD_GRENZEN.routinen).map(x => ({ id: x.id, tage: [...x.tage], streak: Math.min(GESUNDHEIT_BILD_GRENZEN.streak, Math.max(0, Math.round(x.streak))) }));
  return gesundheitBildAus({ art: 'raster', von, heute, routinen: r, weitere: routinen.length - r.length }) as RasterBild | null;
}

export function gesundheitWocheBild(von: string, heute: string, tage: readonly WocheTag[]): GesundheitWocheBild | null {
  return gesundheitBildAus({ art: 'gesundheit-woche', von, heute, tage }) as GesundheitWocheBild | null;
}

// ── Wörter, Wege, Zeichen-Werte (rein — die Zeichner setzen sie nur ein) ───────────────────────────────────────────────────────────

const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const wt = (tag: string) => WT[new Date(`${tag}T12:00:00Z`).getUTCDay()];
const zwei = (n: number) => String(n).padStart(2, '0');
/** Tag + n Tage (Kalenderrechnung in UTC-Mittag, ohne Zeitzone der Maschine). */
function plusTage(tag: string, n: number): string { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${zwei(d.getUTCMonth() + 1)}-${zwei(d.getUTCDate())}`; }
const kurzTag = (tag: string) => `${Number(tag.slice(8, 10))}.${Number(tag.slice(5, 7))}.`;

export function gesundheitBildZiel(b: GesundheitBild): { href: string; titel: string } {
  // Feste Wege (wie WEG.erholung/WEG.routinen) — hier ohne Import, damit die Datei rein und klein bleibt; Wächter prüft den Gleichlauf.
  switch (b.art) {
    case 'gesundheitsplan': return { href: '/os/gesundheit?s=erholung', titel: 'Erholung' };
    case 'raster': return { href: '/os/planung/routinen', titel: 'Routinen' };
    case 'gesundheit-woche': return { href: '/os/gesundheit?s=erholung', titel: 'Erholung' };
  }
}

export function gesundheitBildTitel(b: GesundheitBild): string {
  if (b.art === 'gesundheitsplan') return PLAN_ART_BILD[b.planArt];
  if (b.art === 'raster') return `${GESUNDHEIT_BILD_TITEL.raster} · ab ${kurzTag(b.von)}`;
  return GESUNDHEIT_BILD_TITEL[b.art];
}

export function gesundheitBildSatz(b: GesundheitBild): string {
  switch (b.art) {
    case 'gesundheitsplan': {
      const n = (l: string) => b.stufen.filter(s => s.lage === l).length;
      const ck = b.checkin ? ` Nächster Check-in am ${kurzTag(b.checkin)}${b.checkinUeberfaellig ? ' — überfällig' : ''}` : '';
      return `${b.stufen.length} ${b.planArt === 'ziel' ? 'Meilensteine' : 'Stufen'}: ${n('erledigt')} geschafft, ${n('aktuell')} dran, ${n('ueberfaellig')} überfällig, ${n('offen')} kommen noch.${ck ? `${ck}${ck.endsWith('.') ? '' : '.'}` : ''} ${b.abgestimmt ? 'Mit Ärztin/Arzt bzw. Therapie abgestimmt.' : 'Mit Ärztin/Arzt bzw. Therapie abstimmen.'}`;
    }
    case 'raster': {
      const erledigt = b.routinen.reduce((a, r) => a + r.tage.filter(t => t === 'erledigt').length, 0);
      const offen = b.routinen.reduce((a, r) => a + r.tage.filter(t => t === 'offen').length, 0);
      return `${b.routinen.length} Routinen über sieben Tage: ${erledigt}× erledigt, ${offen}× offen geblieben${b.weitere ? `; ${b.weitere} weitere Routinen` : ''}. Jede Zeile ist eine Routine, jedes Feld ein Tag; die Zahl rechts ist die Serie in Tagen.`;
    }
    case 'gesundheit-woche': {
      const t = wocheTeile(b);
      if (t.leer) return 'Für diese Woche gibt es noch keine Werte — Morgen-Check, Routinen oder Erholung eintragen, dann füllt sich das Bild.';
      const kern = t.schnitt.map(s => `${s.wort} ${s.text}`).join(' · ');
      return `${kern}${kern.endsWith('.') ? '' : '.'} Jede Spalte ist ein Tag; die Punkte zeigen Schlaf, Recovery und Routinen, der helle Balken die Erholung in Minuten.`;
    }
  }
}

export type GTon = 'gut' | 'achtung' | 'kritisch' | 'neutral';

/** Stufen für den Zeichner: Position (0–1), Wort, Ton (Rot nur überfällig), Datum. */
export function planStufenPunkte(b: GesundheitsplanBild): { id: string; nr: number; x: number; wort: string; ton: GTon; datum: string | null; aktuell: boolean }[] {
  const n = b.stufen.length;
  return b.stufen.map((s, i) => ({
    id: s.id, nr: i + 1, x: n <= 1 ? 0.5 : i / (n - 1), wort: STUFE_LAGE_WORT[s.lage],
    ton: s.lage === 'ueberfaellig' ? 'kritisch' : s.lage === 'erledigt' ? 'gut' : s.lage === 'aktuell' ? 'achtung' : 'neutral',
    datum: s.bis ? kurzTag(s.bis) : null, aktuell: s.lage === 'aktuell',
  }));
}
export function planFortschritt(b: GesundheitsplanBild): number {
  return b.stufen.length ? b.stufen.filter(s => s.lage === 'erledigt').length / b.stufen.length : 0;
}

/** Raster für den Zeichner: Kopf (Wochentage), Zeilen mit Ton je Feld. */
export function rasterZellen(b: RasterBild): { kopf: { tag: string; wt: string; heute: boolean }[]; zeilen: { id: string; nr: number; felder: { zustand: string; wort: string; ton: GTon }[]; streak: string }[] } {
  const tage = Array.from({ length: 7 }, (_, i) => plusTage(b.von, i));
  const TON: Record<string, GTon> = { erledigt: 'gut', offen: 'achtung', frei: 'neutral', kommt: 'neutral' };
  return {
    kopf: tage.map(t => ({ tag: t, wt: wt(t), heute: t === b.heute })),
    zeilen: b.routinen.map((r, i) => ({ id: r.id, nr: i + 1, felder: r.tage.map(z => ({ zustand: z, wort: RASTER_WORT[z], ton: TON[z] })), streak: r.streak ? `${r.streak} T.` : '—' })),
  };
}

/** Woche für den Zeichner: je Tag Anteile 0–1, Schnitt der Woche mit Wort. */
export function wocheTeile(b: GesundheitWocheBild): {
  leer: boolean;
  tage: { tag: string; wt: string; heute: boolean; zukunft: boolean; schlaf: number | null; recovery: number | null; routinen: number | null; erholung: number; text: string }[];
  schnitt: { wort: string; text: string }[];
} {
  const maxEr = Math.max(30, ...b.tage.map(t => t.erholung));
  const tage = b.tage.map(t => ({
    tag: t.tag, wt: wt(t.tag), heute: t.tag === b.heute, zukunft: t.tag > b.heute,
    schlaf: t.schlaf !== undefined ? Math.min(1, t.schlaf / 10) : null,
    recovery: t.recovery !== undefined ? t.recovery / 100 : null,
    routinen: t.faellig && t.tag <= b.heute ? Math.min(1, t.routinen / t.faellig) : null,
    erholung: Math.min(1, t.erholung / maxEr),
    text: [t.schlaf !== undefined ? `${String(t.schlaf).replace('.', ',')} h Schlaf` : '', t.recovery !== undefined ? `Recovery ${t.recovery} %` : '', t.faellig ? `${t.routinen}/${t.faellig} Routinen` : '', t.erholung ? `${t.erholung} Min. Erholung` : ''].filter(Boolean).join(', ') || 'keine Werte',
  }));
  const mittel = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);
  const schlaf = mittel(b.tage.flatMap(t => (t.schlaf !== undefined ? [t.schlaf] : [])));
  const rec = mittel(b.tage.flatMap(t => (t.recovery !== undefined ? [t.recovery] : [])));
  const strain = mittel(b.tage.flatMap(t => (t.strain !== undefined ? [t.strain] : [])));
  // Routinen nur bis heute: was noch kommt, zählt nicht als „nicht geschafft“.
  const bisHeute = b.tage.filter(t => t.tag <= b.heute);
  const r = bisHeute.reduce((a, t) => a + t.routinen, 0), f = bisHeute.reduce((a, t) => a + t.faellig, 0);
  const er = b.tage.reduce((a, t) => a + t.erholung, 0);
  const schnitt = [
    schlaf !== null ? { wort: 'Schlaf im Schnitt', text: `${(Math.round(schlaf * 10) / 10).toString().replace('.', ',')} h` } : null,
    rec !== null ? { wort: 'Recovery im Schnitt', text: `${Math.round(rec)} %` } : null,
    strain !== null ? { wort: 'Belastung (Strain) im Schnitt', text: (Math.round(strain * 10) / 10).toString().replace('.', ',') } : null,
    f ? { wort: 'Routinen', text: `${r} von ${f}` } : null,
    er ? { wort: 'Erholung', text: `${er} Min.` } : null,
  ].filter((x): x is { wort: string; text: string } => !!x);
  return { leer: !schnitt.length, tage, schnitt };
}
