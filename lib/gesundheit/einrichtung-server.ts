// ─── Gesundheit einrichten — Fakten lesen (25.12.) ─────────────────────────────────────────────────────────────────────────────────────────────
// Liest NUR die EIGENEN Bestände der Person über die vorhandenen Lader (Einwilligung, WHOOP roh, Körper, Sport, Ernährung, Alltag, Erholung, Routinen,
// Konto, Kapazität, Gesundheits-Agent) und liefert ja/nein und Zähler — nie einen Wert, nie einen Titel. Lesen schreibt nie (WHOOP roh wie die
// Onboarding-Prüfung, nie `whoopStatus`). Jeder Teil in `sicher()`: ein Lesefehler zählt als „nicht eingerichtet“ (nie still grün).

import { loadJson } from '@/lib/store/local-db';
import { speicherFuer } from '@/lib/manni/raum';
import { EINRICHTUNG_LEER, einrichtungLage, type EinrichtungFakten, type EinrichtungLage } from './einrichtung';

async function sicher<T>(f: () => Promise<T>, rueckfall: T): Promise<T> {
  try { return await f(); } catch { return rueckfall; }
}

export async function einrichtungFakten(person: string): Promise<EinrichtungFakten> {
  const [stand, whoop, koerper, sport, ernaehrung, alltag, erholung, routinen, konto, kopf, agent] = await Promise.all([
    sicher(async () => (await import('@/lib/datenschutz/gesundheit-einwilligung')).gesundheitStandFuer(person), null),
    sicher(async (): Promise<EinrichtungFakten['whoop']> => {
      const { whoopFehlt, verbindungName } = await import('@/lib/whoop/konfig');
      if (whoopFehlt().length) return 'aus';
      const v = await loadJson<{ v?: number; status?: string; refreshToken?: string }>(verbindungName(person));
      if (!v || v.v !== 1 || typeof v.refreshToken !== 'string') return 'offen';
      return v.status === 'verbunden' ? 'verbunden' : 'getrennt';
    }, 'offen' as const),
    sicher(async () => {
      const [{ koerperLaden }, { koerperHatInhalt }] = await Promise.all([import('@/lib/gesundheit/koerper-server'), import('@/lib/gesundheit/koerper')]);
      return koerperHatInhalt((await koerperLaden(person)).koerper);
    }, false),
    sicher(async () => {
      const st = await loadJson<{ einstieg?: { fertig?: unknown }; ziele?: unknown }>(speicherFuer('sport', person));
      return { einstieg: st?.einstieg?.fertig === true, ziele: Array.isArray(st?.ziele) ? (st!.ziele as unknown[]).length : 0 };
    }, { einstieg: false, ziele: 0 }),
    sicher(async () => {
      const f = await loadJson<{ profile?: { person?: string; bedarf?: unknown; ziel?: unknown; unvertraeglich?: unknown }[] }>('ernaehrung');
      const p = (Array.isArray(f?.profile) ? f!.profile! : []).find(x => !!x && x.person === person);
      return !!p && ((typeof p.bedarf === 'string' && !!p.bedarf.trim()) || (typeof p.ziel === 'string' && !!p.ziel.trim()) || (Array.isArray(p.unvertraeglich) && p.unvertraeglich.length > 0));
    }, false),
    sicher(async () => (await (await import('@/lib/gesundheit/alltag-server')).alltagLaden(person)).alltag, null),
    sicher(async () => (await (await import('@/lib/gesundheit/erholung-server')).erholungLaden(person)).erholung, null),
    sicher(async () => {
      const d = await loadJson<{ routinen?: { aktiv?: boolean; owner?: string; kategorie?: string }[] }>('routinen');
      return (d?.routinen ?? []).filter(r => r?.aktiv && r.owner === person && (r.kategorie === 'gesundheit' || r.kategorie === 'erholung')).length;
    }, 0),
    sicher(async () => (await import('@/lib/zugang/konten')).kontoFuerSpeicher(person), undefined),
    sicher(async () => !!(await (await import('@/lib/kapazitaet/server')).ladeKapaDatei()).personen?.[person]?.erholungAm, false),
    sicher(async () => {
      const [{ KATALOG }, { unterlagenHead }, { einstellungFuer }, { unterlagenAnzahl }, { haushaltDesInhabers }] = await Promise.all([
        import('@/lib/agenten/katalog'), import('@/lib/agenten/unterlagen-werkzeug'), import('@/lib/agenten/skills-lesen'), import('@/lib/gesundheit/unterlagen-server'),
        import('@/lib/zugang/haushalt-inhaber'),
      ]);
      if ((await unterlagenAnzahl(person)) > 0) return true;
      const heads = KATALOG.filter(unterlagenHead);
      const haushalt = await haushaltDesInhabers();
      const e = heads.length && haushalt ? await einstellungFuer(haushalt, person) : null;
      return !!e && heads.some(h => !!e.heads[h.id]?.auftrag);
    }, false),
  ]);
  const erinnerungen = erholung?.einstellungen?.erinnerungen as Record<string, { an?: boolean } | undefined> | undefined;
  return {
    ...EINRICHTUNG_LEER,
    verarbeiten: !!stand?.verarbeiten.an, ki: !!stand?.ki.an, partner: !!stand?.partner.an,
    whoop, koerper, sport, ernaehrung,
    schlaf: !!(alltag?.schlaf.aufstehenZiel || alltag?.schlaf.aufstehen || alltag?.schlaf.schlafziel),
    check: Array.isArray(alltag?.check?.fragen),
    routinen,
    erholung: { programme: erholung?.programme.length ?? 0, ziele: erholung?.ziele.length ?? 0 },
    erinnerungen: !!erinnerungen && Object.values(erinnerungen).some(e => e?.an === true),
    plaene: (erholung?.plaene ?? []).filter(p => p.status === 'aktiv').length,
    teilt: konto?.teilt?.gesundheit?.length ?? 0,
    kopfEnergie: kopf, agent,
  };
}

export async function einrichtungLesen(person: string): Promise<EinrichtungLage> {
  return einrichtungLage(await einrichtungFakten(person));
}
