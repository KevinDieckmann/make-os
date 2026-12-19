// ─── MAKE OS — Brain-Kugel: alle Datensätze serverseitig sammeln (05.10.2026) ─
// EINE Stelle, die liest (nie schreibt, nie ein Netzaufruf): je Bestand die vorhandene Lesefunktion MIT ihrer Sicht-Regel,
// dann markiert je Punkt `privat` (Privat-Space) und `gehoert` (eine Person allein). Entschieden wird in der reinen
// Filterstelle `kugelPunkteFuer` (lib/brain/kugel.ts). Jede Quelle ist mit `sicher()` gekapselt — fehlt eine, fehlt sie.
//   Kontakte   `kontakteFuerVerarbeitung` (Art.-18-Eingeschränkte fehlen), ohne Archiv; nur Name — nie Notizen/Adressen
//   Firmen · Deals · Mandate   `ladeCrm` (Papierkorb ist dort schon weg), ohne Archiv
//   Aufgaben   `ladeAufgabenSicht(person)` (fremde „nur ich“ samt Kette, Papierkorb weg) + `nurIchBesitzer`
//   Ziele      `haushaltsZiele` (eigene Ziele tragen ihre Person) · Meilensteine (fremde eigene Ziele → deren Person)
//   Termine    `termineFuerZoe(person)` — maskierte (fremde private) und Gesundheitstermine fallen weg, M365-Spiegel ohne Link
//              ebenso (kein Punkt ins Leere)
//   Notizen    Vault `bestand()` + `darfSehen` (private nur für die Eigentümerin) — nur Titel, Gruppe (Ordner-Bereich), Stichworte, Links
//              (Wikilinks aus Rumpf und Kopf, über Titel, Pfad UND Alias wie Obsidian; seit 18.12. ohne den allgemeinen Deckel), nie Text;
//              seit 19.12. auch große Notizen (Knoten ohne ausgewertete Links) und Geisterknoten (Links auf Notizen, die es nirgends gibt)
//   Gesellschaften  Register des Haushalts (`ladeRegister`) — nur mit Zugang zur Firmen-Akte, nie eine Privat-Einheit (`einheitenSichtFuer`)
// Gesundheit wird NIE ein Punkt (Art. 9): keine Gesundheitstermine, keine Gesundheits-Meilensteine/-Ziele, keine Notizen
// mit Gesundheitsbezug im Pfad/Titel/Stichwort. Keine Personendaten in Logs.

import { loadJson } from '@/lib/store/local-db';
import { merken } from '@/lib/store/memo';
import { haushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import type { Meilenstein } from '@/lib/planung/typen';
import { gespeicherterSpace, spaceVonAufgabe } from '@/lib/make-one/space-regeln';
import { punktId, kugelPunkteFuer, type Betrachter, type KugelAntwort, type RohPunkt } from './kugel';

const sicher = async <T>(f: () => Promise<T>, sonst: T): Promise<T> => { try { return await f(); } catch { return sonst; } };
const tagPlus = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const mit = (...l: (string | null | undefined | false)[]) => l.filter((x): x is string => !!x);
/** Gesundheitsbezug an einer Notiz (Pfad, Titel, Stichworte) — solche Notizen werden nie Punkte. */
const GESUNDHEIT = /gesundheit|health|arzt|ärzt|diagnose|therapie|medizin|reha|krank|befund/i;
/** Fenster der Termine: drei Monate zurück und voraus (wie der Überblick). */
const TERMINE_TAGE = 92;

async function crm(): Promise<RohPunkt[]> {
  const [{ ladeCrm }, { kontakteFuerVerarbeitung }] = await Promise.all([import('@/lib/crm/speicher'), import('@/lib/crm/verarbeitung')]);
  const [c, kontakte] = await Promise.all([ladeCrm(), sicher(() => kontakteFuerVerarbeitung(), [])]);
  const aus: RohPunkt[] = [];
  for (const k of kontakte) {
    if ((k as { archiviertAm?: string }).archiviertAm || (k as { geloeschtAm?: string }).geloeschtAm) continue;
    aus.push({ art: 'kontakt', kennung: k.id, titel: [k.vorname, k.nachname].filter(Boolean).join(' '), datum: k.geaendertAm ?? k.letzterKontakt, links: mit(k.firmaId && punktId('firma', k.firmaId)) });
  }
  for (const f of c.firmen) {
    if (f.archiviertAm || f.geloeschtAm) continue;
    aus.push({ art: 'firma', kennung: f.id, titel: f.name, datum: f.geaendert, links: mit(f.mutterId && punktId('firma', f.mutterId)) });
  }
  for (const d of c.chancen) {
    aus.push({ art: 'deal', kennung: d.id, titel: d.titel, datum: d.geaendert, links: mit(d.firmaId && punktId('firma', d.firmaId), d.gesellschaft && punktId('gesellschaft', d.gesellschaft), ...(d.kontaktIds ?? []).map(k => punktId('kontakt', k))) });
  }
  for (const m of c.mandate) {
    if (m.geloeschtAm) continue;
    aus.push({ art: 'mandat', kennung: m.id, titel: m.titel || m.kunde, datum: (m as { geaendert?: string }).geaendert ?? m.start, links: mit(m.firmaId && punktId('firma', m.firmaId), m.chanceId && punktId('deal', m.chanceId), m.gesellschaft && punktId('gesellschaft', m.gesellschaft), ...(m.kontaktIds ?? []).map(k => punktId('kontakt', k))) });
  }
  return aus;
}

async function planung(person: string, ms0: Meilenstein[]): Promise<RohPunkt[]> {
  const [{ ladeAufgabenSicht, nurIchBesitzer }, { haushaltsZiele }, { meilensteinVonAufgabe, zielVonMeilenstein }, { meilensteinSpace }, { spaceVonZiel, zielThema }] = await Promise.all([
    import('@/lib/aufgaben/sicht'), import('@/lib/planung/ziel-farben-server'), import('@/lib/planung/meilenstein-aufgaben'), import('@/lib/planung/meilensteine'), import('@/lib/lichtfaeden/modell'),
  ]);
  const [s, ziele0, ohneAkte, akte] = await Promise.all([
    ladeAufgabenSicht(person), sicher(() => haushaltsZiele(), []),
    // Gründungsfahrplan (14.10., Abnahme-Reste 2): ohne Zugang zur Firmen-Akte weder sein Ziel noch seine Meilensteine (wie seine Aufgaben).
    sicher(async () => (await import('@/lib/planung/bereich-sicht-server')).fahrplanAusgeblendetFuer(person), true),
    import('@/lib/aufgaben/firmenakte-sicht'),
  ]);
  const ziele = ohneAkte ? akte.zieleOhneFahrplan(ziele0) : ziele0;
  const ms = ohneAkte ? akte.meilensteineOhneFahrplan(ms0) : ms0;
  const aus: RohPunkt[] = [];
  const zielPerson = new Map(ziele.map(z => [z.id, z.person]));
  const msJeZiel = new Map<string, Meilenstein[]>();
  for (const m of ms) { const z = zielVonMeilenstein(m); if (z) msJeZiel.set(z, [...(msJeZiel.get(z) ?? []), m]); }

  for (const z of ziele) {
    if (z.archiviertAm) continue;
    if (zielThema(z, msJeZiel.get(z.id) ?? []) === 'gesundheit') continue; // Art. 9
    aus.push({
      art: 'ziel', kennung: z.id, titel: z.titel, datum: z.erledigtAm ?? z.termin ?? null,
      privat: spaceVonZiel(z) === 'privat', gehoert: z.person,
      links: mit(z.abgeleitetVon && punktId('ziel', z.abgeleitetVon), z.mandatId && punktId('mandat', z.mandatId), z.firmaId && punktId('firma', z.firmaId)),
    });
  }
  for (const m of ms) {
    if (m.archiviertAm || m.bereich === 'gesundheit') continue; // Art. 9
    const zid = zielVonMeilenstein(m);
    aus.push({
      art: 'meilenstein', kennung: m.id, titel: m.titel, datum: m.erledigtAm ?? m.faellig ?? null,
      privat: meilensteinSpace(m) === 'privat', gehoert: zid ? zielPerson.get(zid) : undefined,
      links: mit(zid && punktId('ziel', zid), m.mandatId && punktId('mandat', m.mandatId), m.firmaId && punktId('firma', m.firmaId)),
    });
  }
  const nachId = new Map(s.tasks.map(t => [t.id, t]));
  for (const t of s.tasks) {
    if (t.archiviertAm || t.status === 'cancelled') continue;
    const besitzer = nurIchBesitzer(t, nachId);
    if (besitzer === null) continue; // „nur ich“ ohne bestimmbare Anlegerin sieht niemand
    const m = meilensteinVonAufgabe(t, ms);
    const b = t.bezug ?? {};
    aus.push({
      art: 'aufgabe', kennung: t.id, titel: t.title, datum: t.updatedAt ?? t.dueDate ?? null,
      // Privat auch im Firmen-Space einer Privat-Einheit (05.10.: Selbstständigkeit, `spaceVonAufgabe`) — Business-Konten sehen sie nicht.
      privat: gespeicherterSpace(t) === 'privat' || t.spaceId === 'privat' || spaceVonAufgabe(t) === 'privat', ...(besitzer ? { gehoert: besitzer } : {}),
      links: mit(m && punktId('meilenstein', m.id), t.parentId && punktId('aufgabe', t.parentId), b.kontaktId && punktId('kontakt', b.kontaktId), b.firmaId && punktId('firma', b.firmaId), b.mandatId && punktId('mandat', b.mandatId), b.dealId && punktId('deal', b.dealId)),
    });
  }
  return aus;
}

async function termine(person: string, heute: string): Promise<RohPunkt[]> {
  const [{ termineFuerManni }, { spaceVonKalender }, { istGesundheitsTermin }] = await Promise.all([
    import('@/lib/kalender/manni-sicht-server'), import('@/lib/kalender/space'), import('@/lib/kalender/manni-sicht'),
  ]);
  const k = await termineFuerManni(person, tagPlus(heute, -TERMINE_TAGE), tagPlus(heute, TERMINE_TAGE));
  const aus: RohPunkt[] = [];
  // Die Termine des Kalender-Lesepfads (iCloud/Mac/Google) — jeder hat einen Termin dahinter, den ein Link öffnet.
  for (const t of k.termine) {
    if (t.maskiert || t.abgesagt || istGesundheitsTermin(t)) continue;
    const privat = t.sichtbarkeit === 'privat';
    const b = t.bezug ?? {};
    aus.push({
      art: 'termin', kennung: t.id, titel: t.titel, datum: t.start,
      privat: privat || spaceVonKalender(k.einstellungen, t.kalender) === 'privat',
      ...(privat && t.wer && t.wer !== 'beide' ? { gehoert: t.wer } : {}),
      links: mit(b.kontaktId && punktId('kontakt', b.kontaktId), b.firmaId && punktId('firma', b.firmaId), b.mandatId && punktId('mandat', b.mandatId), b.dealId && punktId('deal', b.dealId), b.aufgabeId && punktId('aufgabe', b.aufgabeId)),
    });
  }
  return aus;
}

/** Links auf Anhänge (Bilder, PDF, Canvas …) sind keine Notizen — Obsidian zeigt sie nur als Anhang, nie als fehlende Notiz. */
const ANHANG = /\.(?:png|jpe?g|gif|svg|webp|bmp|avif|heic|pdf|mp3|mp4|m4a|wav|ogg|webm|mov|canvas|base|excalidraw|docx?|xlsx?|pptx?|csv|zip|txt|json|html?)$/i;
/** Längster Name, der noch ein Geisterknoten wird (längere sind eher kaputte Links als Notiznamen). */
const GEIST_NAME_MAX = 200;

async function notizen(person: string): Promise<RohPunkt[]> {
  const { bestand, darfSehen, sichtAufloesen, istPrivat, istAusgeschlossen, ordnerRegel, vaultPersonen } = await import('@/lib/manni/vault');
  const b = await bestand();
  const sicht = await sichtAufloesen({ person }); // aus den Konten (09.10.)
  // Große Notizen (19.12.) kommen als Knoten ohne ausgewertete Verknüpfungen dazu (`gross`); ihre Kopf-Sicht gilt wie bei jeder Notiz.
  const alle = [...b.notizen, ...(b.grosse ?? [])];
  const gesundheit = (n: (typeof alle)[number]) => GESUNDHEIT.test(`${n.id} ${n.titel} ${n.anzeige} ${n.stichworte.join(' ')} ${(n.textTags ?? []).join(' ')} ${(n.aliase ?? []).join(' ')}`);
  // Gesundheit (Art. 9) auch über Stichworte im TEXT (19.12.: `#gesundheit` im Rumpf ist in Obsidian ein Stichwort wie im Kopf).
  const sichtbar = alle.filter(n => darfSehen(n, sicht) && !gesundheit(n));
  const ziel = notizZiele(sichtbar);
  // Geisterknoten (19.12.): NUR, wenn der Link auf GAR KEINE Notiz zeigt — geprüft gegen ALLE gelesenen Notizen, auch die der Betrachter nicht sieht
  // (private der anderen Person, Gesundheit). So wird nie ein verborgener Name als Geist sichtbar. Auch nicht: Anhänge, Namen mit Gesundheitsbezug,
  // Namen, die einen Ordner/eine Datei der anderen Person nennen (`istPrivat` — solche Ordner liest der Bestand gar nicht) oder Ausgeschlossenes (`_App` …).
  const irgendeine = notizZiele(alle);
  const regel = ordnerRegel(await vaultPersonen());
  const geistErlaubt = (name: string) => {
    const t = name.replace(/\\+$/, '').trim();
    if (!t || t.length > GEIST_NAME_MAX || ANHANG.test(t) || GESUNDHEIT.test(t)) return false;
    return !t.split('/').some(seg => seg && (istPrivat(seg, regel) || istAusgeschlossen(seg)));
  };
  return sichtbar.map(n => {
    const links: string[] = [], geister: string[] = [];
    const sieh = (v: string, art: 'wiki' | 'md') => {
      const z = ziel(v, n.id, art);
      if (z) { links.push(punktId('notiz', z)); return; }
      if (!irgendeine(v, n.id, art) && geistErlaubt(v)) geister.push(v);
    };
    for (const v of n.verweise) sieh(v, 'wiki');
    for (const v of n.mdVerweise ?? []) sieh(v, 'md');
    return {
      art: 'notiz' as const, kennung: n.id, titel: n.anzeige, datum: n.geaendert,
      privat: n.scope === 'privat' || n.scope === 'familie' || n.bereich === 'Privat',
      ...(n.scope === 'privat' && n.owner ? { gehoert: n.owner } : {}),
      gruppe: n.bereich, tags: [...n.stichworte, ...(n.textTags ?? [])],
      ...(n.tagsMehr ? { tagsMehr: n.tagsMehr } : {}),
      ...(n.gross ? { gross: true } : {}),
      ...(geister.length ? { geister } : {}),
      links,
    };
  });
}

/** Vergleichsform eines Namens/Pfads: Unicode NFC (macOS legt Dateinamen auch als NFD ab — „Grünewald“ ≠ „Grünewald“), klein, `/` als Trenner. */
const vergleich = (s: string) => s.normalize('NFC').replace(/\\/g, '/').toLowerCase();

/**
 * Wikilink/Markdown-Link → Notiz-Kennung wie Obsidian (18.12., geschärft 19.12.):
 *   · `./X`, `../X` — relativ zum Ordner der verlinkenden Notiz, sonst nichts;
 *   · Markdown-Link `[t](Pfad.md)` — zuerst relativ zur Notiz, dann wie ein Wikilink;
 *   · `[[Ordner/Titel]]`, `[[…/Titel.md]]` — Pfad relativ zur Wurzel, mit oder ohne obersten Ordner; sonst das Pfad-ENDE (`[[Unterordner/Titel]]`);
 *   · `[[Titel]]` über den Dateinamen (nie über die Pfad-Tafel) — gibt es den Namen mehrfach, gewinnt die Notiz im eigenen Ordner, dann in den
 *     Ordnern darüber, dann dieselbe Wurzel, dann die Wurzel nach Rang (Brain vor Doku), dann der kürzeste Pfad, dann die zuerst gelesene;
 *   · Namen und Pfade in NFC verglichen, ohne Groß/Klein; `\` am Ende (Tabellen: `[[X\|Anzeige]]`) fällt weg.
 *   · `[[Alias]]` (19.12.) über `aliases:` im Kopf — erst, wenn kein Dateiname passt;
 * Passt kein Pfad, zählt der letzte Teil als Titel. Der Lader fragt zweimal: unter den SICHTBAREN Notizen (Kante) und unter ALLEN (gibt es sie überhaupt?) —
 * ein Link auf eine Notiz, die der Betrachter nicht sieht, wird weder Kante noch Geist (verrät sie nicht); nur ein Link ins Nichts wird ein Geisterknoten
 * wie in Obsidian (`GeistPunkt`, lib/brain/kugel.ts). Rein, exportiert für den Wächter.
 */
export function notizZiele(notizen: readonly { id: string; wurzel: string; titel: string; aliase?: readonly string[] }[]): (link: string, quelle?: string, art?: 'wiki' | 'md') => string | null {
  const nachTitel = new Map<string, { id: string; wurzel: string; ordner: string; tiefe: number; rang: number }[]>();
  // Aliasse (19.12.): `aliases:` im Kopf — `[[Alias]]` zeigt auf die Notiz. Ein gleichnamiger DATEINAME gewinnt immer (erst Titel, dann Alias);
  // tragen mehrere Notizen denselben Alias, gilt dieselbe Nähe-Regel wie bei gleichen Namen (eigener Ordner, darüber, Wurzel, kürzester Pfad).
  const nachAlias = new Map<string, { id: string; wurzel: string; ordner: string; tiefe: number; rang: number }[]>();
  const nachPfad = new Map<string, string>();
  const vollVon = new Map<string, { voll: string; wurzel: string }>();
  const wurzelRang = new Map<string, number>();
  notizen.forEach((n, rang) => {
    if (!wurzelRang.has(n.wurzel)) wurzelRang.set(n.wurzel, wurzelRang.size);
    const rel = n.id.startsWith(`${n.wurzel}/`) ? n.id.slice(n.wurzel.length + 1) : n.id;
    // Kennung = `<wurzel>/<Pfad relativ zum Obsidian-Vault>` (der Vault ist der Ordner ÜBER dem Brain) — Links tragen den Pfad mit oder ohne
    // diesen obersten Ordner, je nachdem, wo der Vault in Obsidian geöffnet ist: beides gilt.
    const voll = vergleich(rel).replace(/\.md$/, '');
    vollVon.set(n.id, { voll, wurzel: n.wurzel });
    if (!nachPfad.has(voll)) nachPfad.set(voll, n.id);
    const ohneOben = voll.slice(voll.indexOf('/') + 1);
    if (!nachPfad.has(ohneOben)) nachPfad.set(ohneOben, n.id);
    const t = vergleich(n.titel).replace(/\.md$/, ''); // „X.MD“ heißt in Links „X“
    const ordner = voll.includes('/') ? voll.slice(0, voll.lastIndexOf('/')) : '';
    const eintrag = { id: n.id, wurzel: n.wurzel, ordner, tiefe: voll.split('/').length, rang };
    nachTitel.set(t, [...(nachTitel.get(t) ?? []), eintrag]);
    for (const a of new Set((n.aliase ?? []).map(x => vergleich(String(x ?? '')).replace(/\.md$/, '').trim()).filter(Boolean))) {
      nachAlias.set(a, [...(nachAlias.get(a) ?? []), eintrag]);
    }
  });
  const ordnerVon = (quelle?: string) => { const v = quelle ? vollVon.get(quelle) : undefined; return v ? { ordner: v.voll.includes('/') ? v.voll.slice(0, v.voll.lastIndexOf('/')) : '', wurzel: v.wurzel } : null; };
  const relativ = (ordner: string, k: string) => {
    const teile = ordner ? ordner.split('/') : [];
    for (const s of k.split('/')) { if (s === '..') { if (!teile.length) return null; teile.pop(); } else if (s && s !== '.') teile.push(s); }
    return teile.join('/');
  };
  const naechster = (kand: { id: string; wurzel: string; ordner: string; tiefe: number; rang: number }[], q: { ordner: string; wurzel: string } | null) => {
    if (kand.length === 1) return kand[0].id;
    if (q) {
      // Eigener Ordner, dann die Ordner darüber (nächster zuerst).
      let o: string | null = q.ordner;
      while (o !== null) {
        const hier = kand.find(c => c.ordner === o && c.wurzel === q.wurzel);
        if (hier) return hier.id;
        o = o.includes('/') ? o.slice(0, o.lastIndexOf('/')) : o === '' ? null : '';
      }
    }
    // Dieselbe Wurzel wie die Quelle, dann die Wurzel nach Rang (Brain vor Doku), dann der kürzeste Pfad, dann die zuerst gelesene.
    const wr = (w: string) => wurzelRang.get(w) ?? Number.MAX_SAFE_INTEGER;
    return [...kand].sort((a, b) => (q ? Number(b.wurzel === q.wurzel) - Number(a.wurzel === q.wurzel) : 0) || wr(a.wurzel) - wr(b.wurzel) || a.tiefe - b.tiefe || a.rang - b.rang)[0].id;
  };
  return (link: string, quelle?: string, art: 'wiki' | 'md' = 'wiki') => {
    const k = vergleich(String(link ?? '').trim().replace(/\\+$/, '')).replace(/^\/+/, '').replace(/\.md$/, '').trim();
    if (!k) return null;
    const q = ordnerVon(quelle);
    if (/^\.\.?\//.test(k)) { const r = q ? relativ(q.ordner, k) : null; return r ? nachPfad.get(r) ?? null : null; }
    if (art === 'md' && q) { const r = relativ(q.ordner, k); const z = r ? nachPfad.get(r) : undefined; if (z) return z; }
    // Ein Pfad (`Ordner/Titel`) zuerst als Pfad; ein reiner Name NIE über die Pfad-Tafel (19.12., Runde 2): sonst gewann eine Notiz gleichen Namens
    // ganz oben (bzw. oben in der Doku-Wurzel) vor der im eigenen Ordner.
    const genau = k.includes('/') ? nachPfad.get(k) : undefined;
    if (genau) return genau;
    const titel = k.slice(k.lastIndexOf('/') + 1);
    const kand = nachTitel.get(titel) ?? [];
    if (k.includes('/')) {
      // Pfad-Ende wie Obsidian: `[[Unterordner/Titel]]` passt auf `…/Unterordner/Titel`.
      const ende = kand.filter(c => (vollVon.get(c.id)?.voll ?? '').endsWith(`/${k}`));
      if (ende.length) return naechster(ende, q);
    } else if (kand.length) return naechster(kand, q);
    // Alias (19.12.) — erst, wenn kein Dateiname passt; der ganze Link zählt (auch ein Alias mit `/`).
    const alias = nachAlias.get(k);
    if (alias?.length) return naechster(alias, q);
    return kand.length ? naechster(kand, q) : null;
  };
}

async function gesellschaften(person: string): Promise<RohPunkt[]> {
  const h = await haushaltDesInhabers();
  if (!h) return [];
  // Nur, was die Firmen-Akte der Person zeigt (15.10., Abnahme 2 A1): ohne Zugang (Konto „nur Business“: „nicht freigegeben“) keine einzige
  // Gesellschaft aus dem Register — und nie eine Privat-Einheit (die Selbstständigkeit gehört zu Privat, nicht zum Unternehmens-Register).
  const [{ ladeRegister }, { alleGesellschaften, anzeigeName, aktiveEintraege }, { einheitenSichtFuer }, { gehoertZuPrivat }] = await Promise.all([
    import('@/lib/gesellschaften/server'), import('@/lib/gesellschaften/modell'), import('@/lib/gesellschaften/sicht-server'), import('@/lib/einheiten'),
  ]);
  if (!(await einheitenSichtFuer(person)).register) return [];
  const d = await ladeRegister(h);
  if (!d) return [];
  return alleGesellschaften(d).filter(g => !gehoertZuPrivat(g.id)).map(g => ({
    art: 'gesellschaft' as const, kennung: g.id, titel: anzeigeName(g), datum: g.angelegt ?? null,
    links: mit(
      g.vorgaengerId && punktId('gesellschaft', g.vorgaengerId),
      ...aktiveEintraege(g.gesellschafter).map(x => (x.wer.art === 'kontakt' || x.wer.art === 'firma' || x.wer.art === 'gesellschaft') ? punktId(x.wer.art, x.wer.id) : null),
      ...aktiveEintraege(g.beteiligungen).map(x => punktId('firma', x.firmaId)),
    ),
  }));
}

/** Alle Rohpunkte, die die Sicht-Funktionen der Bestände für diese Person hergeben (vor der Kugel-Regel). */
export async function rohPunkteSammeln(person: string, heute: string): Promise<RohPunkt[]> {
  const ms = await sicher(async () => (await loadJson<{ meilensteine?: Meilenstein[] }>('meilensteine'))?.meilensteine ?? [], [] as Meilenstein[]);
  const teile = await Promise.all([
    sicher(crm, []),
    sicher(() => planung(person, ms), []),
    sicher(() => termine(person, heute), []),
    sicher(() => notizen(person), []),
    sicher(() => gesellschaften(person), []),
  ]);
  return teile.flat();
}

/** Die Quellen des Laders — je eine Lesefunktion mit ihrer Sicht-Regel (für Leser, die nur EINE brauchen, z. B. die Bühne von Vision Control). */
export type RohQuelle = 'crm' | 'planung' | 'termine' | 'notizen' | 'gesellschaften';

/**
 * Die Rohpunkte EINER Quelle für diese Person (18.12., lib/manni/buehne-datensatz-server.ts) — dieselben Lader und Merkmale wie `rohPunkteSammeln`,
 * ohne Deckel. Der Aufrufer entscheidet mit `darfPunktSehen` (lib/brain/kugel.ts); ob die Person zum Haushalt gehört, prüft er selbst.
 */
export async function rohPunkteAus(quelle: RohQuelle, person: string, heute: string): Promise<RohPunkt[]> {
  switch (quelle) {
    case 'crm': return sicher(crm, []);
    case 'planung': {
      const ms = await sicher(async () => (await loadJson<{ meilensteine?: Meilenstein[] }>('meilensteine'))?.meilensteine ?? [], [] as Meilenstein[]);
      return sicher(() => planung(person, ms), []);
    }
    case 'termine': return sicher(() => termine(person, heute), []);
    case 'notizen': return sicher(() => notizen(person), []);
    case 'gesellschaften': return sicher(() => gesellschaften(person), []);
  }
}

/** Die Kugel für den Betrachter — gemerkt je Person, Sicht und Tag (60 s; jede Schreibung in einen Bestand macht es ungültig). */
export function brainPunkteLaden(b: Betrachter, heute: string): Promise<KugelAntwort & { grossUngelesen: number }> {
  return merken(`brain-punkte:${b.person}:${b.privat ? (b.nurPrivat ? 'privat' : 'voll') : 'business'}:${heute}`, 60_000, async () => {
    const k = kugelPunkteFuer(await rohPunkteSammeln(b.person, heute), b);
    // Große Notizen, die nicht sicher gelesen werden konnten (19.12.: nie still weg) — nur die Zahl, kein Name, keine Sicht-Merkmale.
    const grossUngelesen = await sicher(async () => (await (await import('@/lib/manni/vault')).bestand()).grossUngelesen ?? 0, 0);
    return { ...k, grossUngelesen };
  });
}
