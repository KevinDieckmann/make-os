// ─── Privat-Umzug: Aufgaben, Planung, Zeit (rein) ──────────────────────────────────────────────────────────────────────────
import { blockSeiteVon, einheitPrivat, routineSeiteVon, spaceSeite } from './kontext';
import { objektEintraege, objektTeilen, recordEintraege, recordTeilen, seiteZiel, seitenZiel, type Ziel } from './hilfen';
import { istObj, text, type Kontext, type Regel, type Seite, type Teilung } from './typen';

// ── Aufgaben (tasks): die Hauptaufgabe entscheidet, Mandanten-Space nach Mandat-Bezug, sonst Business ──
export const aufgaben: Regel = {
  id: 'aufgaben',
  teilen(roh, ctx) {
    const t = objektTeilen(roh, {
      tasks: e => seiteZiel(ctx.aufgabeSeite.get(text(e.id) ?? '')),
      projects: e => seitenZiel(ctx.projektSeiten.get(text(e.id) ?? '')),
      listen: e => seitenZiel(ctx.listeSeiten.get(text(e.id) ?? '')),
      gruppen: e => seitenZiel(ctx.projektSeiten.get(text(e.projektId) ?? ''), 'beide'),
      statusEigen: e => (text(e.spaceId) ? spaceSeite(text(e.spaceId), undefined, ctx) ?? 'business' : 'beide'),
    });
    return t;
  },
  eintraege: objektEintraege,
};

/** Projekt-/Aufgaben-Dateien folgen der Aufgabe, sonst der Liste, sonst dem Projekt. */
export function dateiSeite(e: Record<string, unknown>, ctx: Kontext): Ziel {
  const a = text(e.aufgabeId); if (a && ctx.aufgabeSeite.has(a)) return ctx.aufgabeSeite.get(a)!;
  const l = text(e.listeId); if (l && ctx.listeSeiten.has(l)) return seitenZiel(ctx.listeSeiten.get(l));
  const p = text(e.projektId); if (p && ctx.projektSeiten.has(p)) return seitenZiel(ctx.projektSeiten.get(p));
  return e.bereich === 'privat' ? 'privat' : 'business';
}
export const aufgabenDateien: Regel = {
  id: 'aufgaben-dateien',
  teilen: (roh, ctx) => objektTeilen(roh, { eintraege: e => dateiSeite(e, ctx) }),
  eintraege: objektEintraege,
};

// ── Ziele (je Horizont eine Liste, dazu `fokus` mit Schlüsseln `privat:`/`business:`) ──
export const ziele: Regel = {
  id: 'ziele',
  teilen(roh, ctx) {
    if (!istObj(roh)) return { privat: roh, business: roh };
    const listen: Record<string, (e: Record<string, unknown>) => Ziel> = {};
    for (const [k, v] of Object.entries(roh)) if (Array.isArray(v)) listen[k] = e => seiteZiel(ctx.zielSeite.get(text(e.id) ?? ''));
    const t = objektTeilen(roh, listen);
    // Fokus: Schlüssel `privat:<…>` nur privat, `business:<…>` nur Business, gemeinsame (ohne Präfix) auf beide.
    if (istObj(roh.fokus)) {
      const f = recordTeilen(roh.fokus, (_w, k) => (k.startsWith('privat:') ? 'privat' : k.startsWith('business:') ? 'business' : 'beide'));
      (t.privat as Record<string, unknown>).fokus = f.privat;
      (t.business as Record<string, unknown>).fokus = f.business;
    }
    return t;
  },
  eintraege: w => recordEintraege(w, ['fokus']),
};

export const meilensteine: Regel = {
  id: 'meilensteine',
  teilen: (roh, ctx) => objektTeilen(roh, { meilensteine: e => seiteZiel(ctx.meilensteinSeite.get(text(e.id) ?? '')) }),
  eintraege: objektEintraege,
};

/** Austausch am Meilenstein (`raeume: Record<msId, Raum>`) folgt dem Meilenstein; unbekannte Meilensteine bleiben im Business. */
export const meilensteinRaum: Regel = {
  id: 'meilenstein-raum',
  teilen(roh, ctx) {
    if (!istObj(roh)) return { business: roh };
    const r = recordTeilen(roh.raeume, (_w, k) => seiteZiel(ctx.meilensteinSeite.get(k)));
    return { privat: { ...roh, raeume: r.privat }, business: { ...roh, raeume: r.business }, zahlen: { 'raeume.privat': Object.keys(r.privat).length, 'raeume.business': Object.keys(r.business).length } };
  },
  eintraege: w => recordEintraege(w, ['raeume']),
};

export const routinen: Regel = {
  id: 'routinen',
  teilen: roh => objektTeilen(roh, { routinen: e => routineSeiteVon(e), bloecke: e => blockSeiteVon(e) }),
  eintraege: objektEintraege,
};

// ── Zeit (`tage: Record<tag, { auto, bewusst, bloecke }>`) und Wochenplan ──
const schluesselSeite = (k: string): Ziel => (k.startsWith('privat:') ? 'privat' : k.startsWith('business:') ? 'business' : 'beide');

/** Fokus-Block der Selbstständigkeit (Einheit, Mandat oder Aufgabe privat) bucht ins Privat um. */
function blockPrivat(b: Record<string, unknown>, ctx: Kontext): boolean {
  if (einheitPrivat(b.einheit)) return true;
  if (text(b.mandatId) && ctx.kdcMandate.has(b.mandatId as string)) return true;
  if (text(b.aufgabeId) && ctx.aufgabeSeite.get(b.aufgabeId as string) === 'privat') return true;
  return false;
}

function zeitTeilen(roh: unknown, ctx: Kontext): Teilung {
  if (!istObj(roh) || !istObj(roh.tage)) return { privat: roh, business: roh };
  const tageP: Record<string, unknown> = {}, tageB: Record<string, unknown> = {};
  let umgebucht = 0;
  for (const [tag, t] of Object.entries(roh.tage)) {
    if (!istObj(t)) { tageP[tag] = t; tageB[tag] = t; continue; }
    const auto = recordTeilen<number>(t.auto, (_w, k) => schluesselSeite(k));
    const bewusst = recordTeilen<number>(t.bewusst, (_w, k) => schluesselSeite(k));
    const bp: unknown[] = [], bb: unknown[] = [];
    for (const b of Array.isArray(t.bloecke) ? t.bloecke : []) {
      if (!istObj(b)) { bp.push(b); bb.push(b); continue; }
      const k = text(b.schluessel) ?? '';
      const s = schluesselSeite(k);
      if (s === 'business' && blockPrivat(b, ctx)) {
        // Sekunden vom Business-Schlüssel auf den gleichen Bereich unter Privat (wie `blockUmbuchen`).
        const sek = typeof b.sek === 'number' ? b.sek : 0;
        const neu = 'privat:' + k.slice('business:'.length);
        if (k in bewusst.business) bewusst.business[k] = Math.max(0, (bewusst.business[k] ?? 0) - sek);
        bewusst.privat[neu] = (bewusst.privat[neu] ?? 0) + sek;
        // Der Block bleibt auch im Business (Nachweis, gleiche Kennung), dort ohne Sekunden-Wirkung — die Zeit zählt nur privat.
        bp.push({ ...b, schluessel: neu }); bb.push(b);
        umgebucht++;
        continue;
      }
      if (s !== 'business') bp.push(b);
      if (s !== 'privat') bb.push(b);
    }
    tageP[tag] = { ...t, auto: auto.privat, bewusst: bewusst.privat, bloecke: bp };
    tageB[tag] = { ...t, auto: auto.business, bewusst: bewusst.business, bloecke: bb };
  }
  return { privat: { ...roh, tage: tageP }, business: { ...roh, tage: tageB }, zahlen: { 'tage': Object.keys(roh.tage).length, 'fokusbloecke.umgebucht': umgebucht } };
}

/** Wochenplan (alte Form): Listen von Blöcken mit `art` nach Bereich; was keine Art trägt, auf beide Seiten. */
function wochenplanTeilen(roh: unknown): Teilung {
  const geh = (v: unknown): [unknown, unknown] => {
    if (Array.isArray(v)) {
      const p: unknown[] = [], b: unknown[] = [];
      for (const e of v) {
        if (istObj(e) && typeof e.art === 'string') { (blockSeiteVon(e) === 'privat' ? p : b).push(e); continue; }
        const [x, y] = geh(e); p.push(x); b.push(y);
      }
      return [p, b];
    }
    if (istObj(v)) {
      const p: Record<string, unknown> = {}, b: Record<string, unknown> = {};
      for (const [k, w] of Object.entries(v)) { const [x, y] = geh(w); p[k] = x; b[k] = y; }
      return [p, b];
    }
    return [v, v];
  };
  const [privat, business] = geh(roh);
  return { privat, business };
}

/** Einträge der Zeit: je Tag die Schlüssel und Blöcke. Wochenplan: alle Blöcke (mit Art). */
function zeitEintraege(w: unknown): string[] {
  if (!istObj(w)) return w === undefined ? [] : ['*'];
  if (!istObj(w.tage)) {
    const l: string[] = [];
    const geh = (v: unknown, pfad: string) => {
      // Blöcke mit Art ohne Kennung: am Inhalt erkannt (sie werden beim Teilen nicht verändert) — die Stelle verschiebt sich (29.11.).
      if (Array.isArray(v)) v.forEach((e, i) => (istObj(e) && typeof e.art === 'string' ? l.push(`${pfad}:${text(e.id) ?? JSON.stringify(e)}`) : geh(e, `${pfad}[${i}]`)));
      else if (istObj(v)) for (const [k, x] of Object.entries(v)) geh(x, `${pfad}.${k}`);
    };
    geh(w, '');
    return l;
  }
  const l: string[] = [];
  for (const [tag, t] of Object.entries(w.tage)) {
    if (!istObj(t)) { l.push(tag); continue; }
    for (const k of Object.keys(istObj(t.auto) ? t.auto : {})) l.push(`${tag}:auto:${k}`);
    for (const k of Object.keys(istObj(t.bewusst) ? t.bewusst : {})) l.push(`${tag}:bewusst:${k}`);
    // Fokus-Blöcke tragen keine Kennung — erkannt an von/bis (29.11.: die Stelle in der Liste verschiebt sich beim Teilen, der Wächter
    // meldete sonst an gemischten Tagen einen Block als verloren). Nur ohne von/bis zählt die Stelle.
    for (const [i, b] of (Array.isArray(t.bloecke) ? t.bloecke : []).entries()) {
      const k = istObj(b) ? text(b.id) ?? (text(b.von) && text(b.bis) ? `${b.von}|${b.bis}` : undefined) : undefined;
      l.push(`${tag}:block:${k ?? i}`);
    }
  }
  return l;
}
export const zeit: Regel = {
  id: 'zeit',
  teilen: (roh, ctx, name) => (name.startsWith('wochenplan') ? wochenplanTeilen(roh) : zeitTeilen(roh, ctx)),
  eintraege: zeitEintraege,
};

export type { Seite };
