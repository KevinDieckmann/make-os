'use client';

// ─── Markttraktion · Marketing — ansprechbar sein, nicht laut ─────────────────────────
// Oben der Head of Marketing (Lauf, Vorschläge zur Freigabe). Darunter sieben
// Reiter:
//   Übersicht       Marketing-Strecke (Reichweite → Resonanz → Anfragen →
//                   Übergabe, Kosten je Anfrage/SQL), Wirkung, Einwilligungs-
//                   bestand, Art. 14, Quellen der Deals, Stimme der Kunden
//   Anfragen        der Eingang (27.09.): Anfrage erfassen → Person, Verlauf,
//                   Follow-up, Lead; Liste der letzten 30 Tage
//   (Innovations-Check, Kontaktformular, Bausteine: seit 31.10. unter Markttraktion › Website — components/os/crm/website/)
//   Homepage-Funde     Kampagne „Homepage“ (30.10.): Abendlauf, Funde, Vorschau, Freigabe (components/os/crm/marketing/Funde.tsx)
//   Segmente        gespeicherte Filter über die Kartei, Export nur mit Ampel
//   Kampagnen       Playbooks auf Basis der Kunden (./Kampagnen.tsx)
//   Redaktionsplan  Beiträge von der Idee bis zur Wirkung je Person
//   Newsletter      Ausgaben, Empfänger nur mit Double-Opt-in
//   Positionierung  Positionierung, Zielgruppe, Ton, Themensäulen
// Gemessen wird an Gesprächen und Chancen — keine Likes, keine Öffnungsraten.
// Nach außen geht nur, was eine Person per Klick freigibt: der Mail-Stapel der Kampagnen und Social-Folgen (nach den Leitplanken des
// Kanals). Redaktionsplan und Newsletter veröffentlicht bzw. versendet MAKE OS nicht selbst.
//
// Zu zweit (25.09.): Marketing verantwortet Malin (lib/crm/team.ts) — die
// Zeile ganz oben sagt, wer führt. Beide sehen alles und arbeiten überall
// mit; was auf dein Okay wartet oder zurückkam, zählt an den Reitern
// („· 2 für dich“), und aus der Übersicht springt ein Klick direkt in den
// Beitrag oder die Ausgabe.
// Start (27.09.): Ohne Positionierung und ohne Beitrag zeigt die Übersicht den
// Startassistenten (drei Schritte) — bis er fertig ist oder übersprungen wurde.

import { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { verantwortlich } from '@/lib/crm/team';
import { freigabeLage, liegtBei, einstellungAus } from '@/lib/crm/marketing';
import { anfragenListe } from '@/lib/crm/anfragen';
import { HeadPanel } from './HeadPanel';
import { Person, AuchHier } from './team';
import { Pillen } from './teile';
import type { CrmApi } from './daten';
import { Kampagnen } from './Kampagnen';
import { Uebersicht } from './marketing/Uebersicht';
import { Anfragen } from './marketing/Anfragen';
import { Funde } from './marketing/Funde';
import { Start } from './marketing/Start';
import { Segmente } from './marketing/Segmente';
import { Redaktionsplan } from './marketing/Redaktionsplan';
import { Newsletter } from './marketing/Newsletter';
import { Positionierung } from './marketing/Positionierung';
import { MailVorlagen } from './marketing/MailVorlagen';
import { Social } from './social/Social';
import { BREVO_MARKETING_START, marketingAnsichtUnterBrevo } from '@/lib/brevo/sicht';

type Unter = 'uebersicht' | 'anfragen' | 'funde' | 'segmente' | 'kampagnen' | 'redaktion' | 'social' | 'newsletter' | 'vorlagen' | 'positionierung';
const UNTER: { id: Unter; label: string }[] = [
  { id: 'uebersicht', label: 'Übersicht' }, { id: 'anfragen', label: 'Anfragen' }, { id: 'funde', label: 'Homepage-Funde' }, { id: 'segmente', label: 'Segmente' }, { id: 'kampagnen', label: 'Kampagnen' },
  { id: 'redaktion', label: 'Redaktionsplan' }, { id: 'social', label: 'Social' }, { id: 'newsletter', label: 'Newsletter' }, { id: 'vorlagen', label: 'Mail-Vorlagen' }, { id: 'positionierung', label: 'Positionierung' },
];
/** Der Start wurde in dieser Sitzung übersprungen — nicht wieder aufdrängen. */
const START_SCHLUESSEL = 'crm-marketing-start-uebersprungen';
/** Kampagnen-Ansicht liest diesen Schlüssel und öffnet den Planer mit dem Segment. */
const KAMPAGNE_SEGMENT_SCHLUESSEL = 'crm-kampagne-segment';

/**
 * `nurInhalte` (13.11., Brevo führt das CRM): nur Social, Redaktionsplan, Newsletter und Positionierung — Start Social (lib/brevo/sicht.ts). Die übrigen
 * Ansichten leitet die Seite serverseitig auf die Kennzahlen um; hier stehen sie gar nicht erst als Reiter.
 */
export function Marketing({ api, zuKontakt, start, onAnsicht, nurInhalte = false }: { api: CrmApi; zuKontakt: (id: string) => void; start?: string; onAnsicht?: (a: string) => void; nurInhalte?: boolean }) {
  const params = useSearchParams();
  const wunsch = start ?? params.get('a') ?? undefined;
  const reiter = nurInhalte ? UNTER.filter(u => marketingAnsichtUnterBrevo(u.id)) : UNTER;
  const vorgabe: Unter = nurInhalte ? BREVO_MARKETING_START : 'uebersicht';
  const [lokal, setLokal] = useState<Unter>(reiter.find(u => u.id === wunsch)?.id ?? vorgabe);
  // Die Ansicht steht in der Adresse — Zurück im Browser und Links führen wieder genau hierher (auch zurück zur Übersicht).
  const unter: Unter = onAnsicht ? reiter.find(u => u.id === wunsch)?.id ?? vorgabe : (reiter.some(u => u.id === lokal) ? lokal : vorgabe);
  const waehle = (u: Unter) => { setLokal(u); onAnsicht?.(u); };
  const zuKampagne = (segmentId: string) => {
    try { sessionStorage.setItem(KAMPAGNE_SEGMENT_SCHLUESSEL, segmentId); } catch { /* ohne Speicher öffnet der Planer leer */ }
    waehle('kampagnen');
  };
  // Aus der Übersicht in einen Beitrag oder eine Ausgabe springen — die Ansicht öffnet ihn aufgeklappt.
  // Auch aus einem Link (?a=redaktion&k=<beitrag>) — z. B. aus dem Traktions-Index (26.09.).
  const [fokus, setFokus] = useState<{ ansicht: Unter; id: string } | null>(() => {
    const k = params.get('k');
    return k && (wunsch === 'redaktion' || wunsch === 'newsletter') ? { ansicht: wunsch, id: k } : null;
  });
  useEffect(() => {
    const k = params.get('k');
    if (k && (unter === 'redaktion' || unter === 'newsletter')) setFokus({ ansicht: unter, id: k });
  }, [params, unter]);
  const zuEintrag = (ansicht: 'redaktion' | 'newsletter', id: string) => { setFokus({ ansicht, id }); waehle(ansicht); };
  const ich = api.ich;
  const fuerMich = useMemo(() => {
    const l = api.crm ? freigabeLage(api.crm.stand).filter(x => liegtBei(x, ich)) : [];
    return { redaktion: l.filter(x => x.art === 'beitrag').length, newsletter: l.filter(x => x.art === 'newsletter').length } as Partial<Record<Unter, number>>;
  }, [api.crm, ich]);
  // Social-Freigaben (02.11., M3): Folgen im Entwurf ohne Freigabe zählen am Reiter „Social“ mit — nur die Zahl, gefiltert auf dem Server.
  const [socialFreigabe, setSocialFreigabe] = useState(0);
  useEffect(() => {
    let weg = false;
    fetch('/api/social?nur=zaehler', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => { if (!weg && j?.ok && typeof j.zurFreigabe === 'number') setSocialFreigabe(j.zurFreigabe); }).catch(() => { /* ohne Zahl bleibt der Reiter ohne Zusatz */ });
    return () => { weg = true; };
  }, [unter]);
  const anfragen = useMemo(() => (api.crm ? anfragenListe(api.kontakte ?? [], api.crm.stand, api.crm.heute) : []), [api.crm, api.kontakte]);
  const n = { anfragen: anfragen.length, segmente: api.crm?.stand.segmente?.length ?? 0, kampagnen: api.crm?.stand.kampagnen?.length ?? 0, redaktion: api.crm?.stand.beitraege?.length ?? 0, newsletter: api.crm?.stand.newsletter?.length ?? 0 } as Partial<Record<Unter, number>>;
  const offeneAnfragen = anfragen.filter(a => a.offen).length;
  // Start (27.09.): leer heißt keine Positionierung UND kein Beitrag — einmal beim Laden entschieden, damit der Assistent nicht mitten im ersten Schritt verschwindet.
  const [startAktiv, setStartAktiv] = useState<boolean | null>(null);
  useEffect(() => {
    if (startAktiv !== null || !api.crm) return;
    let uebersprungen = false;
    try { uebersprungen = sessionStorage.getItem(START_SCHLUESSEL) === '1'; } catch { /* ohne Speicher zeigen */ }
    setStartAktiv(!uebersprungen && !einstellungAus(api.crm.stand).positionierung.trim() && !(api.crm.stand.beitraege ?? []).length);
  }, [api.crm, startAktiv]);
  const startBeenden = (merken: boolean) => { setStartAktiv(false); if (merken) { try { sessionStorage.setItem(START_SCHLUESSEL, '1'); } catch { /* egal */ } } };
  const liste = reiter.map(u => ({ id: u.id, label: `${n[u.id] ? `${u.label} ${n[u.id]}` : u.label}${fuerMich[u.id] ? ` · ${fuerMich[u.id]} für dich` : ''}${u.id === 'anfragen' && offeneAnfragen ? ` · ${offeneAnfragen} offen` : ''}${u.id === 'social' && socialFreigabe ? ` · ${socialFreigabe} zur Freigabe` : ''}` }));
  const fuehrt = verantwortlich('marketing');

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: TYP.bedien, color: C.inkLeise }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>Verantwortung: <Person id={fuehrt} name /></span>
        <span>beide sehen alles und arbeiten überall mit</span>
        <span style={{ flex: 1 }} />
        <AuchHier passt={p => p.includes('s=marketing')} was="im Marketing" />
      </div>
      {/* Die Kampagnen-Ansicht bringt ihren eigenen Head-Lauf (Modus „kampagne“) mit. Seit 02.11. (M2) auch im Social-Reiter: der Head kennt Social. */}
      {unter !== 'kampagnen' && <HeadPanel head="marketing" standardModus="wochenplan" zuKontakt={zuKontakt} i={0} />}
      <div style={{ overflowX: 'auto', scrollbarWidth: 'none' }}><Pillen einzeilig liste={liste} aktiv={unter} onWahl={u => { setFokus(null); waehle(u); }} /></div>
      {unter === 'uebersicht' && (startAktiv ? <Start api={api} onFertig={() => startBeenden(false)} onUeberspringen={() => startBeenden(true)} /> : <Uebersicht api={api} zuKontakt={zuKontakt} zu={zuEintrag} zuAnsicht={a => { setFokus(null); waehle(a); }} />)}
      {unter === 'anfragen' && <Anfragen api={api} zuKontakt={zuKontakt} />}
      {unter === 'funde' && <Funde zuKontakt={zuKontakt} />}
      {unter === 'segmente' && <Segmente api={api} zuKontakt={zuKontakt} zuKampagne={zuKampagne} />}
      {unter === 'kampagnen' && <Kampagnen api={api} zuKontakt={zuKontakt} />}
      {unter === 'redaktion' && <Redaktionsplan api={api} zuKontakt={zuKontakt} fokus={fokus?.ansicht === 'redaktion' ? fokus.id : undefined} />}
      {unter === 'newsletter' && <Newsletter api={api} fokus={fokus?.ansicht === 'newsletter' ? fokus.id : undefined} />}
      {unter === 'vorlagen' && <MailVorlagen />}
      {unter === 'positionierung' && <Positionierung api={api} />}
      {unter === 'social' && <Social />}
    </>
  );
}
