// ─── Privat-Umzug: Kontext aus dem Altbestand (rein) ───────────────────────────────────────────────────────────────────────
// Die Selbstständigkeit (`kdc`) ist hier FEST privat — nie über `bereichVon` der laufenden Instanz (NEXT_PUBLIC_MAKE_OS_EINHEITEN könnte
// sie ins Business stellen). Alles andere, was rechnet (kdv, ug, g-…), ist Business.

import { istObj, liste, text, type Kontext, type Seite } from './typen';

/** Gehört eine Gesellschaft / Einheit / ein Ort zur privaten Instanz? (`privat`, `kdc`, Kern-Name `selbststaendigkeit`) */
export const einheitPrivat = (e: unknown): boolean => e === 'kdc' || e === 'privat' || e === 'selbststaendigkeit';
export const einheitBusiness = (e: unknown): boolean => typeof e === 'string' && !!e && !einheitPrivat(e);

export interface Quelle {
  crm?: unknown; kontakte?: unknown; tasks?: unknown; finanzplan?: unknown; meilensteine?: unknown; ziele?: unknown[];
}

const firmaVon = (o: Record<string, unknown>): string | undefined => text(o.firmaId);

/** Kontakt-Kennungen aus einem CRM-Eintrag (kontaktIds, kontaktId). */
const kontakteVon = (o: Record<string, unknown>): string[] => [
  ...(Array.isArray(o.kontaktIds) ? o.kontaktIds.filter((x): x is string => typeof x === 'string') : []),
  ...(text(o.kontaktId) ? [o.kontaktId as string] : []),
];

export function leererKontext(): Kontext {
  return {
    kdcMandate: new Set(), bizMandate: new Set(), kdcChancen: new Set(), kdcAngebote: new Set(), kdcLeistungen: new Set(), kdcRechnungen: new Set(),
    firmenNurKdc: new Set(), firmenBeide: new Set(), kontakteNurKdc: new Set(), kontakteBeide: new Set(), mandatFirma: new Map(),
    aufgabeSeite: new Map(), projektSeiten: new Map(), listeSeiten: new Map(), meilensteinSeite: new Map(), zielSeite: new Map(), kartei: [],
    zielPepper: null, quellPepper: null, zielFormat: 'v2',
  };
}

// ── Seite je Eintrag ──

/** Ziel: Space fehlt = Business (wie lib/planung); privat bei Space privat, Einheit der Selbstständigkeit oder deren Mandat. */
export function zielSeiteVon(z: Record<string, unknown>, ctx: Kontext): Seite {
  if (z.space === 'privat' || einheitPrivat(z.einheit)) return 'privat';
  if (text(z.mandatId) && ctx.kdcMandate.has(z.mandatId as string)) return 'privat';
  return 'business';
}
/** Meilenstein: wie Ziel; Altfeld `bereich: gesundheit|privat` = privat; ein Meilenstein am privaten Ziel folgt dem Ziel. */
export function meilensteinSeiteVon(m: Record<string, unknown>, ctx: Kontext): Seite {
  if (m.space === 'privat' || m.bereich === 'gesundheit' || m.bereich === 'privat' || einheitPrivat(m.einheit)) return 'privat';
  if (text(m.mandatId) && ctx.kdcMandate.has(m.mandatId as string)) return 'privat';
  if (text(m.zielId) && ctx.zielSeite.get(m.zielId as string) === 'privat') return 'privat';
  return 'business';
}
/** Routine: Space fehlt = privat. */
export const routineSeiteVon = (r: Record<string, unknown>): Seite => (r.space === undefined || r.space === 'privat' || einheitPrivat(r.einheit) ? 'privat' : 'business');
/** Block (Wochenvorlage, Wochenplan): Art ≠ business oder Einheit der Selbstständigkeit = privat. */
export const blockSeiteVon = (b: Record<string, unknown>): Seite => (b.art !== 'business' || einheitPrivat(b.einheit) ? 'privat' : 'business');

/** Space-Kennung einer Hauptaufgabe → Seite. Mandanten-Space nach den Mandaten der Firma, bei beiden nach dem Mandat am Bezug. */
export function spaceSeite(space: string | undefined, bezugMandat: string | undefined, ctx: Kontext): Seite | null {
  if (!space) return null;
  if (space === 'privat' || space === 'kdc') return 'privat';
  if (space === 'kdv' || space === 'ug' || space.startsWith('g-')) return 'business';
  if (space.startsWith('m-')) {
    const art = ctx.mandatFirma.get(space.slice(2));
    if (art === 'kdc') return 'privat';
    if (art === 'beide') return bezugMandat && ctx.kdcMandate.has(bezugMandat) ? 'privat' : 'business';
    return 'business';
  }
  return 'business';
}

// ── Aufbau ──

export function kontextBauen(q: Quelle, basis: Partial<Kontext> = {}): Kontext {
  const ctx = { ...leererKontext(), ...basis };
  const crm = istObj(q.crm) ? q.crm : {};
  const kontaktKdc = new Set<string>(), kontaktBiz = new Set<string>();
  const firmaKdc = new Set<string>(), firmaBiz = new Set<string>();
  const merke = (o: Record<string, unknown>, kdc: boolean) => {
    for (const k of kontakteVon(o)) (kdc ? kontaktKdc : kontaktBiz).add(k);
    const f = firmaVon(o);
    if (f) (kdc ? firmaKdc : firmaBiz).add(f);
  };
  for (const m of liste(crm.mandate)) {
    const id = text(m.id); if (!id) continue;
    const kdc = m.gesellschaft === 'kdc';
    (kdc ? ctx.kdcMandate : ctx.bizMandate).add(id);
    merke(m, kdc);
  }
  for (const c of liste(crm.chancen)) { const id = text(c.id); if (!id) continue; const kdc = c.gesellschaft === 'kdc'; if (kdc) ctx.kdcChancen.add(id); merke(c, kdc); }
  for (const a of liste(crm.angebote)) { const id = text(a.id); if (!id) continue; const kdc = a.gesellschaft === 'kdc'; if (kdc) ctx.kdcAngebote.add(id); merke(a, kdc); }
  for (const l of liste(crm.leistungen)) { const id = text(l.id); if (id && l.gesellschaft === 'kdc') ctx.kdcLeistungen.add(id); }
  // Alles Übrige im CRM, das Personen nennt (Teilnahmen, Kampagnen, Follow-ups ohne Bezug auf kdc …), zählt als Business-Verbindung.
  for (const t of liste(crm.teilnahmen)) merke(t, false);
  for (const k of liste(crm.kampagnen)) for (const p of liste(k.kontakte)) { const id = text(p.kontaktId) ?? text(p.id); if (id) kontaktBiz.add(id); }
  const fp = istObj(q.finanzplan) ? q.finanzplan : {};
  for (const r of liste(fp.rechnungen)) { const id = text(r.id); if (id && r.firmaId === 'kdc') ctx.kdcRechnungen.add(id); }

  for (const f of new Set([...firmaKdc, ...firmaBiz])) {
    if (firmaKdc.has(f) && firmaBiz.has(f)) { ctx.firmenBeide.add(f); ctx.mandatFirma.set(f, 'beide'); }
    else if (firmaKdc.has(f)) { ctx.firmenNurKdc.add(f); ctx.mandatFirma.set(f, 'kdc'); }
    else ctx.mandatFirma.set(f, 'biz');
  }
  // Personen einer reinen kdc-Firma gehören mit (Ansprechpartner), solange sie sonst nichts mit dem Business verbindet.
  const kartei = istObj(q.kontakte) ? liste(q.kontakte.kontakte) : [];
  ctx.kartei = kartei;
  for (const k of kartei) {
    const id = text(k.id); if (!id) continue;
    const firmen = new Set<string>([...(text(k.firmaId) ? [k.firmaId as string] : []), ...liste(k.stationen).map(s => text(s.firmaId)).filter((x): x is string => !!x)]);
    const anKdcFirma = [...firmen].some(f => ctx.firmenNurKdc.has(f));
    const anBizFirma = [...firmen].some(f => ctx.mandatFirma.get(f) === 'biz');
    if (anKdcFirma) kontaktKdc.add(id);
    if (anBizFirma) kontaktBiz.add(id);
  }
  for (const k of kontaktKdc) (kontaktBiz.has(k) ? ctx.kontakteBeide : ctx.kontakteNurKdc).add(k);

  // Ziele, dann Meilensteine (ein Meilenstein am privaten Ziel folgt dem Ziel), dann Aufgaben.
  for (const datei of q.ziele ?? []) {
    if (!istObj(datei)) continue;
    for (const [h, l] of Object.entries(datei)) {
      if (h === 'fokus' || !Array.isArray(l)) continue;
      for (const z of liste(l)) { const id = text(z.id); if (id) ctx.zielSeite.set(id, zielSeiteVon(z, ctx)); }
    }
  }
  // Abgeleitete Ziele (`<eltern>~<ebene>`) folgen ihrem Ursprung.
  for (const datei of q.ziele ?? []) {
    if (!istObj(datei)) continue;
    for (const [h, l] of Object.entries(datei)) {
      if (h === 'fokus' || !Array.isArray(l)) continue;
      for (const z of liste(l)) { const id = text(z.id), von = text(z.abgeleitetVon); if (id && von && ctx.zielSeite.has(von)) ctx.zielSeite.set(id, ctx.zielSeite.get(von)!); }
    }
  }
  for (const m of liste(istObj(q.meilensteine) ? q.meilensteine.meilensteine : [])) { const id = text(m.id); if (id) ctx.meilensteinSeite.set(id, meilensteinSeiteVon(m, ctx)); }
  aufgabenSeitenRechnen(q.tasks, ctx);
  return ctx;
}

/** Seite je Aufgabe: die Hauptaufgabe entscheidet, Unteraufgaben folgen (Schutz gegen Kreise). Projekte/Listen: jede Seite ihrer Aufgaben. */
export function aufgabenSeitenRechnen(tasks: unknown, ctx: Kontext): void {
  if (!istObj(tasks)) return;
  const aufgaben = liste(tasks.tasks);
  const projekte = new Map(liste(tasks.projects).map(p => [text(p.id) ?? '', p]));
  const nachId = new Map(aufgaben.map(t => [text(t.id) ?? '', t]));
  const eigene = (t: Record<string, unknown>): Seite => {
    const b = istObj(t.bezug) ? t.bezug : {};
    const s = spaceSeite(text(t.spaceId), text(b.mandatId), ctx);
    if (s) return s;
    if (t.space === 'privat' || einheitPrivat(t.einheit)) return 'privat';
    if (t.space === 'business') return 'business';
    const p = projekte.get(text(t.projectId) ?? '');
    if (p) { const ps = spaceSeite(text(p.spaceId), undefined, ctx); if (ps) return ps; return p.category === 'business' ? 'business' : 'privat'; }
    // Meilenstein-Liste: folgt dem Meilenstein.
    const l = text(t.listeId);
    if (l?.startsWith('lm-') && ctx.meilensteinSeite.has(l.slice(3))) return ctx.meilensteinSeite.get(l.slice(3))!;
    return 'business';
  };
  const wurzel = (t: Record<string, unknown>): Record<string, unknown> => {
    let x = t; const gesehen = new Set<string>();
    while (text(x.parentId) && nachId.has(x.parentId as string) && !gesehen.has(x.parentId as string)) { gesehen.add(text(x.id) ?? ''); x = nachId.get(x.parentId as string)!; }
    return x;
  };
  const dazu = (m: Map<string, Set<Seite>>, id: string | undefined, s: Seite) => { if (!id) return; if (!m.has(id)) m.set(id, new Set()); m.get(id)!.add(s); };
  for (const t of aufgaben) {
    const id = text(t.id); if (!id) continue;
    const s = eigene(wurzel(t));
    ctx.aufgabeSeite.set(id, s);
    dazu(ctx.projektSeiten, text(t.projectId), s);
    dazu(ctx.listeSeiten, text(t.listeId), s);
  }
  // Projekte/Listen ohne Aufgaben: nach ihrem eigenen Space.
  for (const p of liste(tasks.projects)) {
    const id = text(p.id); if (!id || ctx.projektSeiten.has(id)) continue;
    dazu(ctx.projektSeiten, id, spaceSeite(text(p.spaceId), undefined, ctx) ?? (p.category === 'business' ? 'business' : 'privat'));
  }
  for (const l of liste(tasks.listen)) {
    const id = text(l.id); if (!id || ctx.listeSeiten.has(id)) continue;
    for (const s of ctx.projektSeiten.get(text(l.projektId) ?? '') ?? new Set<Seite>(['business'])) dazu(ctx.listeSeiten, id, s);
  }
}
