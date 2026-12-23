// ─── Vertriebs-Nachlauf im Takt (23.12., Manni führt den Vertrieb) — Regeln rein in lib/crm/vertrieb-nachlauf.ts ─────────────────────────────
// Aufgerufen aus `manniAusloeserImTakt` (lib/manni/ausloeser-server.ts) — dieselben Leitplanken: fail-closed Sperre der Instanz (prüft der Aufrufer),
// nur Business-Personen im Haushalt, ohne Modell, nur Stapel-Karten (Freigabe per Klick), feste Kennungen (`einmalig`) je Bezug.
//   1. Empfehlung erfragen  — Deal seit `EMPFEHLUNG.nachTagen` gewonnen → Text zum Kopieren (Mail-Ampel nicht rot), sonst Aufgabe „anrufen“.
//   2. Warum gewonnen?      — frisch gewonnener Deal ohne Grund → Aufgabe „Grund festhalten“ (mit den festen Gewinngründen).
//   3. Angebot nachfassen   — gestelltes Angebot ohne Reaktion seit `ANGEBOT_NACHFASSEN.nachTagen` → Follow-up-Regel-Karte am Angebot (vorab freigegebener Text).
// Zustand dieses Laufs: nur „wann zuletzt“ im Prozess (kein Bestand); die Karten selbst tragen die Wiederholungs-Sperre.

import type { CrmSicht } from './crm-sicht';
import type { Chance } from '@/lib/crm/typen';

export interface NachlaufBericht { gelaufen: boolean; karten: { empfehlung: number; gewinngrund: number; angebot: number } }

const LAUF_SCHLUESSEL = '__makeVertriebNachlauf';
const lauf = (): { laeuft: boolean; zuletzt: number } => ((globalThis as Record<string, unknown>)[LAUF_SCHLUESSEL] ??= { laeuft: false, zuletzt: 0 }) as { laeuft: boolean; zuletzt: number };
const leer = (gelaufen: boolean): NachlaufBericht => ({ gelaufen, karten: { empfehlung: 0, gewinngrund: 0, angebot: 0 } });

const frei = (s: CrmSicht, id: string | undefined) => { const k = id ? s.kontakt(id) : undefined; return k && !k.werbesperre && !s.eingeschraenkt.has(k.id) ? k : null; };
const ersterFreier = (s: CrmSicht, c: Pick<Chance, 'kontaktIds'>) => c.kontaktIds.map(id => frei(s, id)).find(Boolean) ?? null;

/**
 * Der Lauf. `personen` = Business-Personen im Haushalt, `rueckfall` = Haupt-Inhaber (Zuständigkeit ohne Besitzer), `einmalig` = Kennungen im Stapel,
 * `regelAb` = Angebote mit schon vorbereiteter Follow-up-Regel-Karte. Wirft nie. `o.sofort` (Tests) überspringt den Abstand.
 */
export async function vertriebNachlaufImTakt(personen: ReadonlySet<string>, rueckfall: string | null, marken: { einmalig: Set<string>; regelAb: Set<string> }, jetzt: Date = new Date(), o: { sofort?: boolean } = {}): Promise<NachlaufBericht> {
  const [{ VERTRIEB_NACHLAUF }] = await Promise.all([import('@/lib/crm/vertrieb-nachlauf')]);
  const l = lauf();
  if (l.laeuft) return leer(false);
  if (!o.sofort && jetzt.getTime() - l.zuletzt < VERTRIEB_NACHLAUF.taktMin * 60_000) return leer(false);
  l.laeuft = true;
  const b = leer(true);
  try {
    l.zuletzt = jetzt.getTime();
    if (!personen.size || !rueckfall) return b;
    const [{ crmSicht }, r, { zustaendigAus }, { crmKarteAblegen }] = await Promise.all([
      import('./crm-sicht'), import('@/lib/crm/vertrieb-nachlauf'), import('./ausloeser-regeln'), import('./vertrieb-hebel-server'),
    ]);
    // Die Sicht des Inhabers zum FINDEN (nur Kennungen); geprüft und gelegt wird immer in der Sicht der zuständigen Person.
    const pruef = await crmSicht(rueckfall);
    if (!pruef) return b;
    const heute = pruef.heute;
    const sichten = new Map<string, CrmSicht | null>();
    const sichtVon = async (p: string) => { if (!sichten.has(p)) sichten.set(p, await crmSicht(p).catch(() => null)); return sichten.get(p) ?? null; };
    let n = 0;
    const voll = () => n >= VERTRIEB_NACHLAUF.kartenJeLauf;
    const gelegt = (k: string) => { marken.einmalig.add(k); n += 1; };

    // 1 · Empfehlung erfragen
    for (const c of r.empfehlungFaellig(pruef.crm.chancen, heute)) {
      if (voll()) break;
      const kennung = r.nachlaufKennung('empfehlung', c.id);
      if (marken.einmalig.has(kennung) || marken.einmalig.has(`${kennung}:aufgabe`)) continue;
      const person = zustaendigAus([c.besitzer], personen, rueckfall);
      const s = person ? await sichtVon(person) : null;
      const k = s ? ersterFreier(s, c) : null;
      if (!person || !s || !k) continue;
      const anlass = `Deal ${c.id} seit ${r.EMPFEHLUNG.nachTagen} Tagen gewonnen — nach einer Empfehlung fragen`;
      const mail = await crmKarteAblegen(person, { art: 'nachricht_entwurf', kontakt: k.id, kanal: 'mail', betreff: r.EMPFEHLUNG_VORLAGE.betreff, text: r.EMPFEHLUNG_VORLAGE.text }, kennung, anlass, 'lauf');
      if (mail.ok) { gelegt(kennung); b.karten.empfehlung += 1; continue; }
      // Mail-Kanal nicht zulässig (Ampel rot o. Ä.) → eine Aufgabe „anrufen und fragen“ (kein Text an Dritte).
      const auf = await crmKarteAblegen(person, { art: 'aufgabe', titel: r.EMPFEHLUNG_VORLAGE.aufgabe, faellig: heute, kontakt: k.id, deal: c.id }, `${kennung}:aufgabe`, anlass, 'lauf');
      if (auf.ok) { gelegt(`${kennung}:aufgabe`); b.karten.empfehlung += 1; }
    }

    // 2 · Warum gewonnen?
    for (const c of r.gewinngrundOffen(pruef.crm.chancen, heute)) {
      if (voll()) break;
      const kennung = r.nachlaufKennung('gewinngrund', c.id);
      if (marken.einmalig.has(kennung)) continue;
      const person = zustaendigAus([c.besitzer], personen, rueckfall);
      if (!person || !(await sichtVon(person))) continue;
      const k = await crmKarteAblegen(person, { art: 'aufgabe', titel: r.GEWINNGRUND_AUFGABE.titel, text: r.GEWINNGRUND_AUFGABE.text, faellig: heute, deal: c.id }, kennung, `Deal ${c.id} gewonnen — Grund fehlt`, 'lauf');
      if (k.ok) { gelegt(kennung); b.karten.gewinngrund += 1; }
    }

    // 3 · Angebot nachfassen (nur, wenn noch keine Regel/Karte am Angebot hängt — auch nicht vom Auslöser „Angebot gestellt“)
    const akt = new Map(pruef.kontakte.map(k => [k.id, k.aktivitaeten ?? []] as const));
    const wartend = r.angeboteWarten(pruef.crm.angebote ?? [], akt, heute);
    if (wartend.length) {
      const [{ regelnLageFuer }, { FOLLOWUP_REGEL_WERKZEUGE, FOLLOWUP_REGEL_WERKZEUG }, { istWerkzeugErgebnis }] = await Promise.all([
        import('@/lib/crm/followup-regel-server'), import('./followup-regel-werkzeuge'), import('@/lib/werkzeuge/vertrag'),
      ]);
      for (const w of wartend) {
        if (voll()) break;
        const kennung = r.nachlaufKennung('angebot', w.angebotId);
        if (marken.regelAb.has(w.angebotId) || marken.einmalig.has(kennung)) continue;
        const a = pruef.crm.angebote?.find(x => x.id === w.angebotId);
        const deal = a?.dealId ? pruef.crm.chancen.find(c => c.id === a.dealId) : undefined;
        const person = zustaendigAus([deal?.besitzer, a?.gestelltVon], personen, rueckfall);
        const s = person ? await sichtVon(person) : null;
        if (!person || !s || !frei(s, w.kontaktId)) continue;
        // Gibt es schon eine Regel an diesem Angebot (auch beendet)? Fail-closed: nicht lesbar → nichts.
        const regeln = await regelnLageFuer(person, { kontaktId: w.kontaktId }).catch(() => null);
        if (!regeln || regeln.some(x => x.ab?.id === w.angebotId)) continue;
        const res = await FOLLOWUP_REGEL_WERKZEUGE[FOLLOWUP_REGEL_WERKZEUG].lauf({ kontakt: w.kontaktId, ab: `angebot:${w.angebotId}`, stufen: r.angebotNachfassStufen(w.basis, heute) }, '', person, { sicht: 'business' });
        if (!istWerkzeugErgebnis(res) || res.art !== 'braucht_freigabe') continue;
        marken.regelAb.add(w.angebotId); gelegt(kennung); b.karten.angebot += 1;
      }
    }
    return b;
  } catch (e) {
    console.warn('[manni/vertrieb-nachlauf]', e instanceof Error ? e.message.slice(0, 160) : e);
    return b;
  } finally {
    l.laeuft = false;
  }
}
