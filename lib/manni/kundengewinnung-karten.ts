// ─── Manni bedient die Kundengewinnung wie die Oberfläche — weitere Karten von `crm_vorschlag` (22.12.) ──────────────────────────────────
// Lücken der Prüfung „kann Manni alles, was die Oberfläche kann“ (Kundengewinnung): Lead außerhalb der Runde (SQL · abgeben · übernehmen · raus),
// Follow-up absagen, Marketing-Einstellung (Positionierung, ICP, Ton, Säulen), Homepage-Funde (Fund von Hand · verwerfen · Abendlauf jetzt).
// Alles NUR als Karte im Freigabe-Stapel (Stapel-Art „crm“, dieselbe Freigabe-Mechanik wie die übrigen Arten) — dieses Modul plant (liest, prüft,
// ändert nichts) und führt nach dem Klick über den VORHANDENEN Schreibweg aus:
//   lead_sql · lead_uebernehmen  → POST /api/crm/lead (innen(), dieselben Prüfungen wie die Leads-Liste)
//   lead_abgeben                 → `uebergeben` (lib/crm/uebergabe.ts) — wie die Route, als Übergabe von Manni mit `freigegebenVon`
//   lead_raus                    → `leadParkenOderRaus` (lib/crm/lead-parken-server.ts) — dieselbe Stelle wie Route und „Lead parken“
//   followup_absagen             → POST /api/crm/followup `absagen` (innen(), Stand vom Vorbereiten → 409)
//   marketing_einstellung        → POST /api/crm/marketing `einstellung` (innen(), Stand der ganzen Einstellung vom Vorbereiten → 409)
//   fund_hand · fund_verwerfen · funde_lauf → POST /api/crm/funde wie ein Klick der Person — die Route nimmt den Dienstweg nie an, darum NUR mit
//                                  `opt.sitzung` (Klick aus der eigenen Sitzung; über einen Kanal bleibt die Karte offen).
// Nur Modus Business (Sicht Privat → `fehlschlag('rechte', …)` VOR jedem Lesen). Keine Namen, Firmen, Beträge im Code.

import { fingerabdruck } from '@/lib/store/fingerabdruck';
import { suchPasst } from '@/lib/text/such-norm';
import { BAU_KOPF, bauKennung } from '@/lib/bau/kennung';
import { BEIDE, TEAM } from '@/lib/crm/team-liste';
import { eindeutig, type CrmSicht } from './crm-sicht';
import { innen } from './innen';
import { fehlschlag, istWerkzeugErgebnis, type WerkzeugErgebnis } from '@/lib/werkzeuge/vertrag';

type Eingabe = Record<string, unknown>;
interface Plan { titel: string; vorher?: string; nachher: string; eingabe: Eingabe; bezugId: string }
export type KgErgebnis = { ok: true; text: string } | { ok: false; status: 400 | 403 | 404 | 409 | 413; fehler: string };

/** Die neuen Arten (in VORSCHLAG_ARTEN von crm-vorschlag.ts eingehängt). */
export const KG_KARTEN_ARTEN = ['lead_sql', 'lead_abgeben', 'lead_uebernehmen', 'lead_raus', 'followup_absagen', 'marketing_einstellung', 'fund_hand', 'fund_verwerfen', 'funde_lauf'] as const;
export type KgKartenArt = typeof KG_KARTEN_ARTEN[number];
export const istKgKartenArt = (a: string): a is KgKartenArt => (KG_KARTEN_ARTEN as readonly string[]).includes(a);

export const KG_TITEL: Record<KgKartenArt, string> = {
  lead_sql: 'Lead als SQL markieren', lead_abgeben: 'Lead abgeben', lead_uebernehmen: 'Lead übernehmen', lead_raus: 'Lead aus den Leads nehmen',
  followup_absagen: 'Follow-up absagen', marketing_einstellung: 'Marketing-Einstellung ändern',
  fund_hand: 'Fund von Hand anlegen', fund_verwerfen: 'Fund verwerfen', funde_lauf: 'Abendlauf der Funde jetzt starten',
};

/**
 * Die Funde-Route nimmt nur den Klick einer Person an — die Karte wirkt darum nur per Klick aus der eigenen Sitzung. Seit 23.12. (Härtung 3) ebenso
 * Lead abgeben · übernehmen · raus: die Lead-Route nimmt diese Aktionen nie über den Dienstweg an (`VON_HAND` in app/api/crm/lead/route.ts) —
 * ein Ja über Telegram/WhatsApp oder der Dienstweg darf sie darum auch über die Karte nicht auslösen.
 */
export const KG_SITZUNG_ARTEN: ReadonlySet<string> = new Set<KgKartenArt>(['fund_hand', 'fund_verwerfen', 'funde_lauf', 'lead_abgeben', 'lead_uebernehmen', 'lead_raus']);
export const KG_NUR_SITZUNG = 'Homepage-Funde ändert nur ein Klick aus der eigenen Sitzung — über einen Kanal wird hier nichts übernommen. Die Karte bleibt offen.';
export const KG_LEAD_NUR_SITZUNG = 'Einen Lead abgeben, übernehmen oder aus den Leads nehmen geht nur per Klick aus der eigenen Sitzung (wie in der Leads-Liste) — über einen Kanal oder den Dienstweg wird hier nichts übernommen. Die Karte bleibt offen.';
/** Der Satz, mit dem eine Karte ohne Sitzung offen bleibt (je Art). */
export const kgNurSitzungText = (art: string): string => (art.startsWith('lead_') ? KG_LEAD_NUR_SITZUNG : KG_NUR_SITZUNG);
export const KG_KARTEN_NUR_BUSINESS = 'Das gehört zur Kundengewinnung (Business) — im Modus Privat bereite ich dafür nichts vor. Wechsle oben auf Business, dann geht es.';

const text = (v: unknown, n = 300) => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, n);
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const tagOk = (v: unknown) => (typeof v === 'string' && TAG.test(v) ? v : undefined);
const kurz = (t: string, n = 90) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const stand = (e: unknown) => (e ? fingerabdruck(e as Record<string, unknown>) : '');
const ART18 = () => fehlschlag('sperre', 'Nicht vorgeschlagen: Die Verarbeitung dieser Person ist eingeschränkt (Art. 18 DSGVO).');
const teamIds = () => TEAM.map(t => t.id);
/**
 * Fingerabdruck einer Lead-Zeile (23.12., Härtung 3): Personen (sortiert), Status, Zuständige(r), „ohne Zuständige“ und offener Deal — beim Vorbereiten
 * festgehalten (`_stand`), beim Klick neu gerechnet. Weicht er ab, hat sich der Lead seit der Karte geändert → 409, nichts übernommen.
 */
export function leadStand(z: { personen: { id: string }[]; status: string; besitzer: string; ohneBesitzer: boolean; deal?: { id: string; offen: boolean } }): string {
  return fingerabdruck({ personen: z.personen.map(p => p.id).sort(), status: z.status, besitzer: z.besitzer, ohneBesitzer: z.ohneBesitzer, deal: z.deal?.offen ? z.deal.id : '' });
}
const LEAD_GEAENDERT: KgErgebnis = { ok: false, status: 409, fehler: 'Der Lead hat sich geändert — bitte neu vorbereiten. Nichts übernommen.' };
/** Die Lead-Zeile, wie sie JETZT ist (verarbeitbare Kartei, Art. 18 fehlt) — null, wenn es sie nicht mehr gibt. */
async function leadJetzt(id: unknown) {
  const [{ kontakteFuerVerarbeitung }, { ladeCrm }, { leads }, { localDay }] = await Promise.all([import('@/lib/crm/verarbeitung'), import('@/lib/crm/speicher'), import('@/lib/crm/leads'), import('@/lib/zeit')]);
  return leads(await kontakteFuerVerarbeitung(), await ladeCrm(), localDay()).find(z => z.id === id) ?? null;
}
/** Stand prüfen: fehlt der Lead → 404, ohne/anderer Stand → 409. Sonst die aktuelle Zeile. */
async function leadPruefen(e: Eingabe) {
  const z = await leadJetzt(e.leadId);
  if (!z) return { ok: false, status: 404, fehler: 'Lead nicht mehr da.' } as KgErgebnis;
  if (typeof e._stand !== 'string' || !e._stand || leadStand(z) !== e._stand) return LEAD_GEAENDERT;
  return z;
}
const KONFLIKT: KgErgebnis = { ok: false, status: 409, fehler: 'Inzwischen geändert — der Datensatz ist nicht mehr so wie beim Vorschlag. Nichts übernommen; bitte neu vorschlagen lassen oder von Hand ändern.' };
const statusVon = (n: number): 400 | 403 | 404 | 409 | 413 => (n === 400 || n === 403 || n === 404 || n === 409 || n === 413 ? n : 409);
const aus = (a: { status: number; json: Record<string, unknown> }, erfolg: string): KgErgebnis =>
  (a.status >= 400 || a.json.ok === false ? { ok: false, status: statusVon(a.status), fehler: String(a.json.fehler ?? a.json.error ?? `Abgelehnt (${a.status}).`) } : { ok: true, text: erfolg });

/** POST der Funde-Route im Prozess — wie ein Klick der Person (kein Dienstschlüssel; Rechte, Bau-Prüfung, Grenzen der Route). */
export async function fundeKlick(person: string, body: Eingabe): Promise<{ status: number; json: Record<string, unknown> }> {
  const { POST } = await import('@/app/api/crm/funde/route');
  const bau = bauKennung();
  const res = await POST(new Request('http://intern/api/crm/funde', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': person, ...(bau ? { [BAU_KOPF]: bau } : {}) }, body: JSON.stringify(body) }));
  return { status: res.status, json: await res.json().catch(() => ({})) as Record<string, unknown> };
}

/** Den EINEN Lead finden (Firma f-… oder Person c-… oder eindeutiger Name) — in der Sicht, Art. 18 fehlt ganz. */
async function leadAus(s: CrmSicht, i: Eingabe) {
  const { leads } = await import('@/lib/crm/leads');
  const h = text(i.lead ?? i.firma ?? i.kontakt, 160);
  if (!h) return fehlschlag('eingabe', 'Fehlgeschlagen: lead fehlt (Firma f-… oder Person c-… bzw. eindeutiger Name).');
  if (s.eingeschraenkt.has(h)) return ART18();
  const r = eindeutig(leads(s.kontakte, s.crm, s.heute), h, z => [z.name], suchPasst);
  if (!r) return fehlschlag('nicht_gefunden', 'Fehlgeschlagen: Kein Lead zu dieser Angabe — erst mit qualifizierung_lage oder crm_suche nachsehen.');
  if (Array.isArray(r)) return fehlschlag('eingabe', `Fehlgeschlagen: Mehrdeutig — ${r.map(z => `${z.name} [${z.id}]`).join(' oder ')}. Bitte mit Kennung.`);
  return r;
}
const leadBezug = (z: { art: string; id: string }) => (z.art === 'firma' ? `firma:${z.id}` : `kontakt:${z.id}`);

/** Planen: liest, prüft, ändert nichts. */
export async function kgPlanen(art: KgKartenArt, i: Eingabe, s: CrmSicht): Promise<Plan | WerkzeugErgebnis> {
  const { heute, crm } = s;
  switch (art) {
    case 'lead_sql': {
      const z = await leadAus(s, i); if (istWerkzeugErgebnis(z)) return z;
      if (z.deal?.offen) return fehlschlag('konflikt', `Nicht vorgeschlagen: „${z.name}“ hat schon einen offenen Deal — dafür deal_aendern.`);
      const schritt = text(i.naechster_schritt), datum = tagOk(i.faellig);
      if (!schritt || !datum) return fehlschlag('eingabe', 'Fehlgeschlagen: naechster_schritt und faellig (YYYY-MM-DD) sind Pflicht — ohne nächsten Schritt verliert sich der Deal.');
      if (datum < heute) return fehlschlag('eingabe', `Fehlgeschlagen: ${datum} liegt in der Vergangenheit.`);
      const { salesBereit, fehltBisSqlZeile } = await import('@/lib/crm/leads');
      const trotzdem = i.trotzdem === true;
      if (!salesBereit(z) && !trotzdem) return fehlschlag('eingabe', `Nicht vorgeschlagen: Noch kein SQL — es fehlt: ${fehltBisSqlZeile(z).join(', ') || '—'}. Nur wenn die Person es ausdrücklich will: trotzdem true (der Deal wird dann „direkt angelegt“, der Lead bleibt in der Qualifizierung).`);
      const monat = Number(i.wert_monat) > 0 ? Math.round(Number(i.wert_monat)) : 0, einmal = Number(i.wert_einmalig) > 0 ? Math.round(Number(i.wert_einmalig)) : 0;
      const wert = monat ? { betrag: monat, basis: 'monat' } : { betrag: einmal, basis: 'einmalig' };
      const titel = text(i.titel, 160) || z.name;
      const zust = text(i.zustaendig, 20);
      if (zust && (!teamIds().includes(zust) || zust === BEIDE)) return fehlschlag('eingabe', `Fehlgeschlagen: zustaendig ist eine Kennung aus dem Team (${teamIds().join(', ')}).`);
      return {
        titel: `${KG_TITEL.lead_sql}: ${z.name}`, bezugId: leadBezug(z), vorher: `Status ${z.status}`,
        nachher: [`Deal „${kurz(titel, 60)}“ in Stufe SQL`, wert.betrag ? `${wert.betrag} € ${wert.basis === 'monat' ? 'im Monat' : 'einmalig'}` : 'ohne Wert', `nächster Schritt ${datum}: ${schritt}`, trotzdem && 'DIREKT ANGELEGT (SQL-Kriterien bewusst übergangen)'].filter(Boolean).join(' · '),
        eingabe: { art, leadId: z.id, _stand: leadStand(z), deal: { titel, betrag: wert.betrag, basis: wert.basis, schritt: { text: schritt, datum }, ...(tagOk(i.erwartet_am) ? { erwartetAm: i.erwartet_am } : {}), ...(zust ? { besitzer: zust } : {}) }, ...(trotzdem ? { trotzdem: true } : {}), ...(z.art === 'firma' ? { firmaId: z.id } : {}) },
      };
    }
    case 'lead_abgeben': {
      const z = await leadAus(s, i); if (istWerkzeugErgebnis(z)) return z;
      const an = text(i.an, 20);
      if (!an || an === BEIDE || !teamIds().includes(an)) return fehlschlag('eingabe', `Fehlgeschlagen: an ist EINE Person aus dem Team (${teamIds().join(', ')}).`);
      const notiz = text(i.notiz, 2000);
      if (notiz.length > 600) return fehlschlag('grenze', 'Fehlgeschlagen: Die Notiz ist länger als 600 Zeichen — nichts vorgeschlagen.');
      if (!z.personen.length) return fehlschlag('eingabe', 'Nicht vorgeschlagen: An diesem Lead hängt keine Person, die übergeben werden kann.');
      return {
        titel: `${KG_TITEL.lead_abgeben}: ${z.name} → ${an}`, bezugId: leadBezug(z), vorher: `zuständig ${z.besitzer}`,
        nachher: [`${z.personen.length} Person(en) gehen an ${an}`, 'Übergabe im Verlauf, Aufgabe für die andere Person', notiz && `Notiz: ${kurz(notiz, 120)}`].filter(Boolean).join(' · '),
        eingabe: { art, leadId: z.id, an, _stand: leadStand(z), ...(notiz ? { notiz } : {}), ...(z.art === 'firma' ? { firmaId: z.id } : {}) },
      };
    }
    case 'lead_uebernehmen': {
      const z = await leadAus(s, i); if (istWerkzeugErgebnis(z)) return z;
      const an = text(i.an, 20) || s.person;
      if (!an || an === BEIDE || !teamIds().includes(an)) return fehlschlag('eingabe', `Fehlgeschlagen: an ist EINE Person aus dem Team (${teamIds().join(', ')}) — ohne Angabe du selbst.`);
      if (!z.ohneBesitzer) return fehlschlag('konflikt', `Nicht vorgeschlagen: „${z.name}“ hat schon eine zuständige Person (${z.besitzer}) — dafür lead_abgeben.`);
      return {
        titel: `${KG_TITEL.lead_uebernehmen}: ${z.name} → ${an}`, bezugId: leadBezug(z), vorher: 'ohne Zuständige',
        nachher: `die Personen ohne Zuständige gehen an ${an} (Verlauf „übernommen“); eingeschränkte Personen bleiben unberührt`,
        eingabe: { art, leadId: z.id, an, _stand: leadStand(z), ...(z.art === 'firma' ? { firmaId: z.id } : {}) },
      };
    }
    case 'lead_raus': {
      const z = await leadAus(s, i); if (istWerkzeugErgebnis(z)) return z;
      const { ausscheidenGesperrt } = await import('@/lib/crm/leads');
      const gesperrt = ausscheidenGesperrt(z); if (gesperrt) return fehlschlag('konflikt', `Nicht vorgeschlagen: ${gesperrt}`);
      const { GRUND_RAUS, istGrundRaus } = await import('@/lib/crm/lead-grund');
      const grundArt = i.grund_art ?? i.grundArt;
      if (!istGrundRaus(grundArt)) return fehlschlag('eingabe', `Fehlgeschlagen: grund_art ist eine von ${GRUND_RAUS.map(g => g.id).join(', ')}.`);
      const grund = text(i.grund, 1000);
      if (grund.length > 300) return fehlschlag('grenze', 'Fehlgeschlagen: Der Grund ist länger als 300 Zeichen — nichts vorgeschlagen.');
      return {
        titel: `${KG_TITEL.lead_raus}: ${z.name}`, bezugId: leadBezug(z), vorher: `Status ${z.status}`,
        nachher: `Kein Fit (${grundArt}) — aus der Runde und den offenen Leads; Personen, Firma und Verlauf bleiben, der Grund zählt in der Auswertung${grund ? ` · ${kurz(grund, 100)}` : ''}`,
        eingabe: { art, leadId: z.id, grundArt, _stand: leadStand(z), ...(grund ? { grund } : {}), ...(z.art === 'firma' ? { firmaId: z.id } : {}) },
      };
    }
    case 'followup_absagen': {
      const id = text(i.followup, 120);
      if (!id) return fehlschlag('eingabe', 'Fehlgeschlagen: followup (Kennung aus der Akte bzw. sales_lage) fehlt.');
      if (id.startsWith('v:')) return fehlschlag('eingabe', 'Nicht vorgeschlagen: Ein nächster Schritt bzw. eine Wiedervorlage wird verschoben (followup_verschieben), nicht abgesagt.');
      const f = crm.followups.find(x => x.id === id);
      if (!f) return fehlschlag('nicht_gefunden', 'Fehlgeschlagen: Follow-up nicht gefunden.');
      if (f.kontaktId && s.eingeschraenkt.has(f.kontaktId)) return ART18();
      if (f.status !== 'offen') return fehlschlag('konflikt', 'Nicht vorgeschlagen: Das Follow-up ist nicht mehr offen.');
      const roh = (await (await import('@/lib/crm/speicher')).ladeCrm()).followups.find(x => x.id === id);
      return {
        titel: `${KG_TITEL.followup_absagen}: ${kurz(f.text, 60)}`, bezugId: f.kontaktId ? `kontakt:${f.kontaktId}` : 'markttraktion', vorher: `offen, fällig ${f.faellig}`,
        nachher: `abgesagt${f.faellig < heute ? ' (überfällig → zählt als verpasst)' : ''} — eine Kadenz rückt nur einen Takt weiter`,
        eingabe: { art, followupId: id, _stand: stand(roh) },
      };
    }
    case 'marketing_einstellung': {
      const { einstellungAus, EINSTELLUNG_GRENZEN: G } = await import('@/lib/crm/marketing');
      const alt = einstellungAus(crm);
      const neu = { ...alt, saeulen: [...alt.saeulen] };
      const geaendert: string[] = [];
      for (const k of ['positionierung', 'icp', 'ton'] as const) {
        if (i[k] === undefined) continue;
        if (typeof i[k] !== 'string') return fehlschlag('eingabe', `Fehlgeschlagen: ${k} ist Text.`);
        const v = String(i[k]).replace(/\u0000/g, '').trim();
        if (v.length > G[k]) return fehlschlag('grenze', `Fehlgeschlagen: ${k} ist länger als ${G[k]} Zeichen — nichts vorgeschlagen.`);
        neu[k] = v; geaendert.push(k);
      }
      if (i.saeulen !== undefined) {
        if (!Array.isArray(i.saeulen)) return fehlschlag('eingabe', 'Fehlgeschlagen: saeulen ist eine Liste aus { name, beschreibung } — sie ersetzt die bisherigen Säulen ganz.');
        if (i.saeulen.length > G.saeulen) return fehlschlag('grenze', `Fehlgeschlagen: höchstens ${G.saeulen} Säulen — nichts vorgeschlagen.`);
        const liste: { id: string; name: string; beschreibung: string }[] = [];
        for (const x of i.saeulen) {
          const o = (x && typeof x === 'object' ? x : {}) as Eingabe;
          const name = String(o.name ?? '').trim(), beschreibung = String(o.beschreibung ?? '').trim();
          if (!name) return fehlschlag('eingabe', 'Fehlgeschlagen: jede Säule braucht einen name.');
          if (name.length > G.name || beschreibung.length > G.beschreibung) return fehlschlag('grenze', `Fehlgeschlagen: Säulen-Name höchstens ${G.name}, Beschreibung höchstens ${G.beschreibung} Zeichen — nichts vorgeschlagen.`);
          // Bestehende Säule gleichen Namens behält ihre Kennung (Beiträge hängen daran).
          const da = alt.saeulen.find(a => a.name.toLowerCase() === name.toLowerCase());
          liste.push({ id: da?.id ?? '', name, beschreibung });
        }
        neu.saeulen = liste; geaendert.push('saeulen');
      }
      if (!geaendert.length) return fehlschlag('eingabe', 'Fehlgeschlagen: nichts zu ändern — positionierung, icp, ton und/oder saeulen angeben.');
      const roh = einstellungAus(await (await import('@/lib/crm/speicher')).ladeCrm());
      // 23.12. (Härtung 3): die Karte zeigt GENAU, was geschrieben wird — volle Texte, Säulen mit Beschreibung (nie gekürzt; die Grenzen oben sind
      // klein genug, `nachher` hat keine Grenze und die Stapel-Oberflächen zeigen die volle Zeile).
      const zeile = (k: string, v: string) => `${k}: ${v || '—'}`;
      const saeulenText = (l: readonly { name: string; beschreibung?: string }[]) => `Säulen: ${l.map(x => (x.beschreibung ? `${x.name} („${x.beschreibung}“)` : x.name)).join(', ') || '—'}`;
      return {
        titel: `${KG_TITEL.marketing_einstellung}: ${geaendert.join(', ')}`, bezugId: 'marketing',
        vorher: geaendert.map(k => (k === 'saeulen' ? saeulenText(alt.saeulen) : zeile(k, alt[k as 'ton']))).join(' · '),
        nachher: geaendert.map(k => (k === 'saeulen' ? saeulenText(neu.saeulen) : zeile(k, neu[k as 'ton']))).join(' · '),
        eingabe: { art, einstellung: { ...neu, saeulen: neu.saeulen.map(x => ({ ...(x.id ? { id: x.id } : {}), name: x.name, beschreibung: x.beschreibung })) }, felder: geaendert, _stand: stand(roh) },
      };
    }
    case 'fund_hand': {
      const { handEingabeSaeubern } = await import('@/lib/funde/einrichten');
      const { ladeFunde } = await import('@/lib/funde/speicher');
      let f;
      try { f = handEingabeSaeubern(i.fund); } catch (e) { return fehlschlag((e as { status?: number }).status === 413 ? 'grenze' : 'eingabe', `Fehlgeschlagen: ${(e as Error).message} (fund: name, branche, optional strasse, plz, ort, website, email, telefon).`); }
      if (!(await ladeFunde()).einstellungen.kampagneId) return fehlschlag('konflikt', 'Nicht vorgeschlagen: Die Kampagne „Homepage“ ist noch nicht eingerichtet (Markttraktion › Marketing › Homepage-Funde → „Einrichten“).');
      return {
        titel: `${KG_TITEL.fund_hand}: ${kurz(f.name, 60)}`, bezugId: 'marketing',
        nachher: [`Branche ${f.branche}`, [f.strasse, f.plz, f.ort].filter(Boolean).join(' '), f.website && 'mit Website', f.email && 'mit Mail', f.telefon && 'mit Telefon', 'landet als Fund im Stapel — angeschrieben wird niemand ohne Klick'].filter(Boolean).join(' · '),
        eingabe: { art, fund: f },
      };
    }
    case 'fund_verwerfen': {
      const { ladeFunde } = await import('@/lib/funde/speicher');
      const id = text(i.fund_id ?? i.fund, 120);
      if (!id) return fehlschlag('eingabe', 'Fehlgeschlagen: fund_id fehlt (Kennung des Funds).');
      const f = (await ladeFunde()).funde.find(x => x.id === id);
      if (!f) return fehlschlag('nicht_gefunden', 'Fehlgeschlagen: Diesen Fund gibt es nicht (mehr).');
      if (f.status !== 'neu' && f.status !== 'vorbereitet') return fehlschlag('konflikt', 'Nicht vorgeschlagen: Der Fund ist schon übernommen oder verworfen.');
      const grund = text(i.grund, 1000);
      if (grund.length > 200) return fehlschlag('grenze', 'Fehlgeschlagen: Der Grund ist länger als 200 Zeichen — nichts vorgeschlagen.');
      return {
        titel: `${KG_TITEL.fund_verwerfen}: ${kurz(f.name, 60)}`, bezugId: 'marketing', vorher: f.status,
        nachher: `verworfen${grund ? ` (${kurz(grund, 80)})` : ''} — bleibt bekannt und kommt nie wieder`,
        eingabe: { art, fundId: id, ...(grund ? { grund } : {}) },
      };
    }
    case 'funde_lauf': {
      const [{ darfSteuern, NUR_STEUERN }, { ladeFunde }] = await Promise.all([import('@/lib/zugang/steuern'), import('@/lib/funde/speicher')]);
      if (!(await darfSteuern(s.person))) return fehlschlag('rechte', NUR_STEUERN);
      const e = (await ladeFunde()).einstellungen;
      if (!e.kampagneId) return fehlschlag('konflikt', 'Nicht vorgeschlagen: Die Kampagne „Homepage“ ist noch nicht eingerichtet.');
      const naechstes = e.gebiete.length ? e.gebiete[e.gebietIndex % e.gebiete.length] : null;
      return {
        titel: KG_TITEL.funde_lauf, bezugId: 'marketing',
        nachher: [`nächstes Gebiet ${naechstes ? kurz(naechstes, 40) : '—'}`, `Branchen ${e.branchen.join(', ') || '—'}`, `bis zu ${e.jeAbend} Funde`, 'läuft im Hintergrund — Funde landen im Stapel, gesendet wird nichts'].join(' · '),
        eingabe: { art },
      };
    }
  }
}

/** Ausführen nach dem Klick — über den vorhandenen Schreibweg, als die freigebende Person. */
export async function kgAusfuehren(e: Eingabe, person: string, vid: string): Promise<KgErgebnis> {
  const art = String(e.art ?? '') as KgKartenArt;
  switch (art) {
    case 'lead_sql': {
      const p = await leadPruefen(e); if ('ok' in p) return p;
      const r = await innen('/api/crm/lead', 'POST', { aktion: 'sql', id: e.leadId, deal: e.deal, ...(e.trotzdem === true ? { trotzdem: true } : {}) }, person);
      return aus(r, r.json.text ? String(r.json.text) : 'Deal angelegt.');
    }
    case 'lead_uebernehmen': {
      const p = await leadPruefen(e); if ('ok' in p) return p;
      const r = await innen('/api/crm/lead', 'POST', { aktion: 'uebernehmen', id: e.leadId, an: e.an }, person);
      return aus(r, `Übernommen: ${Number(r.json.uebernommen ?? 0)} Person(en) → ${String(r.json.an ?? e.an)}${r.json.hinweis ? ` · ${String(r.json.hinweis)}` : ''}.`);
    }
    case 'lead_abgeben': {
      // Dieselbe Regel wie die Route (Personen des Leads frisch, Art. 18 fehlt), Übergabe von Manni mit der freigebenden Person — nur, wenn der Lead
      // noch so ist wie beim Vorbereiten (sonst gingen andere Personen an jemand anderen als auf der Karte stand).
      const zeile = await leadPruefen(e); if ('ok' in zeile) return zeile;
      const { uebergeben } = await import('@/lib/crm/uebergabe');
      const r = await uebergeben({ art: 'kontakte', ids: zeile.personen.map(p => p.id), an: String(e.an ?? ''), notiz: typeof e.notiz === 'string' ? e.notiz : undefined }, person, { art: 'zoe', person }, { quelle: 'zoe', freigegebenVon: person });
      return r.ok ? { ok: true, text: `„${zeile.name}“ → ${r.an}${r.aufgabe ? ' · Aufgabe angelegt' : ''}.` } : { ok: false, status: statusVon(r.status), fehler: r.fehler };
    }
    case 'lead_raus': {
      const p = await leadPruefen(e); if ('ok' in p) return p;
      const { leadParkenOderRaus } = await import('@/lib/crm/lead-parken-server');
      const r = await leadParkenOderRaus({ aktion: 'raus', id: String(e.leadId ?? ''), grundArt: e.grundArt, grund: e.grund }, person, { art: 'zoe', person });
      return r.ok ? { ok: true, text: r.text } : { ok: false, status: statusVon(r.status), fehler: r.fehler };
    }
    case 'followup_absagen': {
      const f = (await (await import('@/lib/crm/speicher')).ladeCrm()).followups.find(x => x.id === e.followupId);
      if (!f) return { ok: false, status: 404, fehler: 'Follow-up nicht mehr da.' };
      if (f.status !== 'offen') return { ok: true, text: 'Follow-up ist schon nicht mehr offen — nichts doppelt.' };
      if (stand(f) !== e._stand) return KONFLIKT;
      return aus(await innen('/api/crm/followup', 'POST', { aktion: 'absagen', id: e.followupId }, person), 'Follow-up abgesagt.');
    }
    case 'marketing_einstellung': {
      const { einstellungAus } = await import('@/lib/crm/marketing');
      const jetzt = einstellungAus(await (await import('@/lib/crm/speicher')).ladeCrm());
      if (stand(jetzt) !== e._stand) return KONFLIKT;
      return aus(await innen('/api/crm/marketing', 'POST', { aktion: 'einstellung', einstellung: e.einstellung }, person), `Marketing-Einstellung gespeichert (${Array.isArray(e.felder) ? (e.felder as unknown[]).join(', ') : 'geändert'}).`);
    }
    case 'fund_hand': return aus(await fundeKlick(person, { aktion: 'hand', fund: e.fund }), 'Fund angelegt — er wartet im Stapel; angeschrieben wird niemand ohne Klick.');
    case 'fund_verwerfen': return aus(await fundeKlick(person, { aktion: 'verwerfen', id: e.fundId, ...(e.grund ? { grund: e.grund } : {}) }), 'Fund verworfen — er kommt nie wieder.');
    case 'funde_lauf': {
      void vid;
      const r = await fundeKlick(person, { aktion: 'lauf' });
      return aus(r, r.json.text ? String(r.json.text) : 'Lauf gestartet.');
    }
    default: return { ok: false, status: 400, fehler: 'Unbekannte Art — nichts übernommen.' };
  }
}
