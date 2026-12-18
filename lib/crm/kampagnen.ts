// ─── CRM — Kampagnen nach bewährtem Vorgehen (rein, getestet) ──────────────
// Kevin, 24.09.: „Wenn wir in das Thema Kampagnen gehen, müssen wir immer
// wieder auf Best Practice zurückgreifen und neue Kampagnen planen können auf
// Basis der Kunden, die wir haben — und das muss der Head of Marketing genauso
// wie der Head of Sales ausführen können.“
// Deshalb: Playbooks als Daten (warum es wirkt, Zielgruppe, Kanal, Schritte,
// Rechtshinweis), ein Kundenprofil aus den echten Mandaten und „Kunden wie
// unsere besten“ (ähnliche Firmen in der Kartei). Versendet wird nichts —
// Schritte werden Aufgaben, Ergebnisse landen im Verlauf der Person.

import type { Kontakt } from '@/lib/make-one/crm';
import type { CrmBestand, Firma, Kampagne, SegmentKriterien } from './typen';
import { mandatLage } from './kunden';
import { kontextAus, segmentAuswerten, segmentFirmen } from './segmente';
import { firmaKanalStatus, type KanalStatus } from './recht';
import { firmenSchluessel } from './firmen';
import { vernetzenStandard } from './netzwerk';
import { firmenDerPerson } from './stationen';

export interface Playbook {
  id: string; name: string; kurz: string;
  /** Warum es wirkt — die Begründung aus der Praxis. */
  warum: string;
  zielgruppe: SegmentKriterien;
  /** Zusätzlicher Filter, den Kriterien allein nicht ausdrücken (z. B. Health grün). */
  zusatz?: 'health_gruen' | 'laufzeit_90' | 'lookalike';
  kanal: Kampagne['kanal'];
  schritte: { text: string; tag: number }[];
  kennzahl: string;
  recht: string;
  fuer: ('head-sales' | 'head-marketing')[];
  /**
   * Restpunkte (24.10., Playbooks bearbeitbar — lib/crm/vorlagen-anpassung.ts): Segment-Vorschlag (ein gespeichertes Segment ersetzt Zielgruppe und Filter
   * der Vorgabe), `angepasst` = der Haushalt hat Felder dieser Code-Vorlage geändert, `eigen` + `basis` = eine eigene Kopie (Recht, Filter, Zuständigkeit aus
   * `basis`). Fehlen sie, ist es die Vorgabe im Code. Gelesen nur über `playbooksFuer` (lib/crm/vorlagen-anpassung-server.ts).
   */
  segmentId?: string;
  angepasst?: boolean;
  eigen?: boolean;
  basis?: string;
}

export const PLAYBOOKS: Playbook[] = [
  {
    id: 'empfehlung', name: 'Empfehlungen aus dem Bestand', kurz: 'Zufriedene Kunden und Multiplikatoren um ein Intro bitten',
    warum: 'Empfehlungen sind in der Beratung die Quelle mit der höchsten Abschlussquote; ein Intro mit doppelter Zustimmung (erst die Zielperson fragen) schützt beide Seiten.',
    zielgruppe: { lebensphase: ['kunde', 'multiplikator', 'partner'] }, zusatz: 'health_gruen', kanal: 'persoenlich',
    schritte: [{ text: 'Liste: wen kennt die Person, der zu unserem Zielbild passt?', tag: 0 }, { text: 'Im nächsten Termin konkret um ein Intro bitten (Name nennen)', tag: 3 }, { text: 'Intro-Text zum Weiterleiten schicken, erst nach Zusage der Zielperson', tag: 5 }, { text: 'Danke sagen, egal wie es ausgeht', tag: 14 }],
    kennzahl: 'Intros je angesprochener Person', recht: 'Keine „Empfehlungs-Mails“ an Dritte aus dem System (BGH I ZR 208/12) — der Vermittler fragt selbst.', fuer: ['head-sales', 'head-marketing'],
  },
  {
    id: 'reaktivierung', name: 'Reaktivierung', kurz: 'Kreis A/B und Ex-Kunden, die still geworden sind',
    warum: 'Menschen, die uns kennen, reagieren um ein Vielfaches häufiger als Kaltkontakte; ein konkreter Anlass (Neuigkeit, Artikel, Einladung) macht den Kontakt natürlich.',
    zielgruppe: { kreis: ['A', 'B'], ohneKontaktSeitTagen: 90 }, kanal: 'telefon',
    schritte: [{ text: 'Je Person einen echten Anlass notieren (Neuigkeit, Glückwunsch, Frage)', tag: 0 }, { text: 'Anrufen oder persönlich schreiben — ein Anliegen, kein Pitch', tag: 2 }, { text: 'Bei Interesse: Termin; sonst in 90 Tagen wieder', tag: 7 }],
    kennzahl: 'Gespräche je Versuch', recht: 'Anruf nur mit Anlass aus der Beziehung (mutmaßliche Einwilligung); Mail nur mit Einwilligung oder als Bestandskunde.', fuer: ['head-sales'],
  },
  {
    id: 'lookalike', name: 'Kunden wie unsere besten', kurz: 'Firmen, die unseren besten Mandanten ähneln',
    warum: 'Die ähnlichsten Firmen zu den besten Kunden haben den gleichen Schmerz; mit Referenz aus derselben Branche ist der Einstieg glaubwürdiger.',
    zielgruppe: { firmaRolle: ['zielkunde', 'offen'] }, zusatz: 'lookalike', kanal: 'linkedin',
    schritte: [{ text: 'Top 10 ähnliche Firmen prüfen, Entscheider benennen', tag: 0 }, { text: 'Warm-Intro über gemeinsame Kontakte suchen', tag: 2 }, { text: 'Sonst: Vernetzen ohne Werbebotschaft, dann Inhalt teilen', tag: 5 }, { text: 'Nach Reaktion: Gespräch anbieten mit Branchenreferenz', tag: 14 }],
    kennzahl: 'Erstgespräche aus der Liste', recht: 'LinkedIn-Nachrichten zählen als elektronische Post — ohne Einwilligung nur Vernetzen.', fuer: ['head-marketing', 'head-sales'],
  },
  {
    id: 'fallstudie', name: 'Fallstudie & Referenz', kurz: 'Erfolge sichtbar machen — mit Freigabe',
    warum: 'Ein konkretes Ergebnis mit Namen überzeugt stärker als jede Behauptung; die Anfrage stärkt zugleich die Kundenbeziehung.',
    zielgruppe: { lebensphase: ['kunde'] }, zusatz: 'health_gruen', kanal: 'persoenlich',
    schritte: [{ text: 'Ergebnis mit Zahlen aus dem Mandat festhalten', tag: 0 }, { text: 'Kunden persönlich um Freigabe bitten (schriftlich)', tag: 3 }, { text: 'Beitrag im Redaktionsplan anlegen', tag: 7 }, { text: 'Kunden die Endfassung zeigen, dann veröffentlichen', tag: 14 }],
    kennzahl: 'Freigaben und ausgelöste Gespräche', recht: 'Kundennamen nur mit ausdrücklicher Freigabe; keine erfundenen Zahlen.', fuer: ['head-marketing'],
  },
  {
    id: 'event', name: 'Einladung zum eigenen Format', kurz: 'Stammtisch/Dinner mit bewusster Gästemischung',
    warum: 'Kunden als sozialer Beweis neben Zielkunden: das Gespräch am Tisch verkauft besser als jede Präsentation.',
    zielgruppe: { lebensphase: ['kunde', 'interessent', 'multiplikator'] }, kanal: 'event',
    schritte: [{ text: 'Event anlegen (Ziel, Format, Datum)', tag: 0 }, { text: 'Persönlich einladen — Mail nur mit Grundlage', tag: 7 }, { text: 'Erinnern', tag: 21 }, { text: 'Nachfassen binnen 48 Stunden', tag: 30 }],
    kennzahl: 'Folgegespräche je Event (Ziel ≥ 3)', recht: 'Eine Einladung zum eigenen Event ist Werbung (§ 7 UWG); Teilnahme ist keine Einwilligung.', fuer: ['head-marketing', 'head-sales'],
  },
  {
    id: 'upsell', name: 'Nächste Stufe für Bestandskunden', kurz: 'Einstieg → Kern → Premium',
    warum: 'Bestehende Kunden kaufen die nächste Stufe deutlich leichter als Neukunden die erste; Voraussetzung ist sichtbare Wirkung.',
    zielgruppe: { lebensphase: ['kunde'] }, zusatz: 'health_gruen', kanal: 'persoenlich',
    schritte: [{ text: 'Wirkung des laufenden Mandats zusammenfassen', tag: 0 }, { text: 'Im Review den nächsten Engpass ansprechen', tag: 7 }, { text: 'Drei Optionen aus dem Leistungskatalog anbieten', tag: 14 }],
    kennzahl: 'Zusatzmandate', recht: 'Kommunikation im laufenden Mandat ist frei; Werbung per Mail mit Widerspruchshinweis.', fuer: ['head-sales'],
  },
  {
    id: 'verlaengerung', name: 'Verlängerung sichern', kurz: 'Mandate mit Laufzeitende in 90 Tagen',
    warum: 'Risiken zeigen sich früh — wer 90 Tage vorher über Ergebnisse spricht, verlängert öfter als wer auf die Kündigungsfrist wartet.',
    zielgruppe: { lebensphase: ['kunde'] }, zusatz: 'laufzeit_90', kanal: 'persoenlich',
    schritte: [{ text: 'Ergebnisse gegen die Ziele aufbereiten', tag: 0 }, { text: 'Review-Termin mit dem Entscheider', tag: 5 }, { text: 'Verlängerungsangebot mit Optionen', tag: 14 }],
    kennzahl: 'Verlängerungsquote', recht: 'Im laufenden Mandat frei.', fuer: ['head-sales'],
  },
  {
    // Kevin 25.09.: „erst vernetzen, dann schreiben … ein kompletter Flow in die Bearbeitung der Leute.“
    id: 'vernetzen', name: 'LinkedIn: vernetzen & anschreiben', kurz: 'Erst vernetzen, nach der Annahme persönlich schreiben — Texte je Kampagne',
    warum: 'Wer vernetzt ist, sieht unsere Beiträge und nimmt eine Nachricht an; die Vernetzung selbst ist keine Werbung. Die Nachricht danach öffnet das Gespräch — mit der Erlaubnisfrage rechtlich sauber, und ein Ja ist eine Einwilligung.',
    zielgruppe: { prio: ['A', 'B'], firmaRolle: ['zielkunde', 'offen', 'kunde', 'partner'] }, kanal: 'linkedin',
    schritte: [
      { text: 'LinkedIn-Export importieren und fehlende Profile über den Suchlink ergänzen', tag: 0 },
      { text: 'Vernetzen-Runde: jeden Werktag die Tagesportion anfragen', tag: 0 },
      { text: 'Nach der Annahme: Nachricht aus dieser Kampagne schicken', tag: 2 },
      { text: 'Ohne Reaktion nach den Folgetagen: nachfassen oder anrufen', tag: 10 },
    ],
    kennzahl: 'Annahmen und Gespräche aus der Vernetzung', recht: 'Vernetzen ist keine Werbung; die Nachricht danach ist elektronische Post (§ 7 UWG) — ohne Einwilligung nur ohne Werbung. Jede Vorlage trägt ihre Ampel.', fuer: ['head-marketing'],
  },
  {
    id: 'newsletter', name: 'Einwilligungen aufbauen', kurz: 'Kreis A–C für den Newsletter gewinnen',
    warum: 'Ohne Double-Opt-in kein Newsletter; die Einwilligung holt man am besten im Gespräch — mit echtem Nutzen statt „Anmeldung“.',
    zielgruppe: { kreis: ['A', 'B', 'C'] }, kanal: 'persoenlich',
    schritte: [{ text: 'Nutzen des Newsletters in einem Satz festlegen', tag: 0 }, { text: 'Im nächsten Gespräch fragen und Wortlaut festhalten', tag: 3 }, { text: 'Double-Opt-in-Mail auslösen (Versandwerkzeug)', tag: 4 }],
    kennzahl: 'Neue Double-Opt-ins', recht: 'Nachweis mit Zeitpunkt und Wortlaut; eine Visitenkarte ist keine Einwilligung.', fuer: ['head-marketing'],
  },
  {
    // Kampagne „Homepage“ (30.10., KAMPAGNE_HOMEPAGE_PLAN.md): Betriebe ohne bzw. mit schlechter Website — der Abendlauf findet sie (lib/funde/lauf.ts),
    // die Freigabe im Manni-Stapel übernimmt sie in die Kartei (Label `homepage-funnel`). Mail/Anruf nur auf eigenes Risiko des Inhabers (Ampel bleibt rot).
    id: 'homepage-funde', name: 'Homepage-Funde', kurz: 'Betriebe ohne oder mit schlechter Website — Vorschau ihrer neuen Seite',
    warum: 'Ein konkreter, sichtbarer Mangel (keine Seite, nicht mobil, unsicher) und ein fertiger Entwurf machen den Nutzen sofort greifbar — der Betrieb muss sich nichts vorstellen.',
    // Kanal „mix“ (Mail nur auf eigenes Risiko, Anruf, Brief, Besuch): die Personen-Schranke werblicher Kampagnen (rote Mail-Ampel → nicht hinein)
    // gilt für Mail-Kampagnen; hier bleibt die Ampel rot und der Versand hängt allein am Schalter „eigenes Risiko“ (lib/funde/uebernehmen.ts).
    zielgruppe: { herkunft: ['recherche'], label: ['homepage-funnel'] }, kanal: 'mix',
    schritte: [
      { text: 'Funde des Abends im Manni-Stapel prüfen und freigeben', tag: 0 },
      { text: 'Ohne Antwort nach 72 h: einmal anrufen (Leitfaden am Fund)', tag: 3 },
      { text: 'Bei Interesse: Angebot „Website“ aus dem Katalog stellen', tag: 5 },
    ],
    kennzahl: 'Anfragen und Abschlüsse je gesendeter Mail',
    recht: 'Werbe-Mail und Werbeanruf ohne Einwilligung sind auch an Firmen unzulässig (§ 7 Abs. 2 UWG) — die Ampel bleibt rot; Versand nur, wenn ein Inhaber „eigenes Risiko“ eingeschaltet hat. Brief und Besuch vor Ort sind die zulässigen Wege. Art. 14 DSGVO: Hinweis in der ersten Nachricht.',
    // Der Head of Marketing darf sie vorschlagen; „Einrichten“ (lib/funde/einrichten.ts) nimmt eine offene Kampagne dieses Playbooks, statt eine zweite anzulegen.
    fuer: ['head-marketing'],
  },
  {
    // ICP Start-ups (31.10., lib/funde/icp.ts): innovative Start-ups und Unternehmer aus öffentlichen Förder-/Portfolio-Listen — Import als Funde (Profil
    // `startup`), Freigabe im Manni-Stapel übernimmt die Firma (Label `icp-startups`). Eigene Kampagne/Segment, nie mit dem Homepage-Funnel gemischt.
    id: 'icp-startups', name: 'ICP Start-ups', kurz: 'Innovative Start-ups und Unternehmer — Vertrieb und Sichtbarkeit',
    warum: 'Wer ein Produkt am Markt hat, scheitert oft am Vertrieb; ein konkreter Anlass (Stelle im Vertrieb, Förderung, schwache Seite) und eine Einladung zum Abend öffnen das Gespräch.',
    // Kanal „mix“: Vernetzen ohne Werbebotschaft und Brief/Einladung sind zulässig; Mail und Anruf nur nach Reaktion bzw. Einwilligung (Ampel bleibt rot).
    zielgruppe: { herkunft: ['recherche'], label: ['icp-startups'] }, kanal: 'mix',
    schritte: [
      { text: 'Funde im Manni-Stapel prüfen und freigeben (Stufe A zuerst)', tag: 0 },
      { text: 'Geschäftsführung bei LinkedIn vernetzen — ohne Nachricht', tag: 1 },
      { text: 'Brief mit Einladung zu unserem nächsten Abend', tag: 3 },
      { text: 'Nach Reaktion: Gespräch (Leitfaden am Fund)', tag: 10 },
    ],
    kennzahl: 'Gespräche und Abend-Zusagen je übernommener Firma',
    recht: 'Werbe-Mail, LinkedIn-Nachricht und Werbeanruf ohne Einwilligung sind auch an Firmen unzulässig (§ 7 UWG) — die Ampel bleibt rot. Zulässig: Vernetzen ohne Werbebotschaft, Brief, persönliche Einladung. Art. 14 DSGVO: Quelle und Widerspruch in der ersten Nachricht.',
    fuer: ['head-marketing', 'head-sales'],
  },
  {
    // ICP Scale-ups (31.10., Kevin: „die brauchen auch immer Struktur im Sales … müssen anders angesprochen werden“): eigene Liste, eigenes Label.
    id: 'icp-scaleups', name: 'ICP Scale-ups', kurz: 'Scale-ups im Vertriebsausbau — Struktur im Sales',
    warum: 'Wachsende Teams verlieren im Vertrieb an Tempo, wenn Abläufe, Pipeline und Einarbeitung nicht mitwachsen — ein konkreter Anlass (Stellen im Vertrieb, Finanzierungsrunde) öffnet das Gespräch.',
    zielgruppe: { herkunft: ['recherche'], label: ['icp-scaleups'] }, kanal: 'mix',
    schritte: [
      { text: 'Funde im Manni-Stapel prüfen und freigeben (Stufe A zuerst)', tag: 0 },
      { text: 'Geschäftsführung bzw. Vertriebsleitung bei LinkedIn vernetzen — ohne Nachricht', tag: 1 },
      { text: 'Brief: Struktur im wachsenden Vertrieb + Einladung zu unserem nächsten Abend', tag: 3 },
      { text: 'Nach Reaktion: Gespräch (Leitfaden am Fund)', tag: 10 },
    ],
    kennzahl: 'Gespräche und Abend-Zusagen je übernommener Firma',
    recht: 'Werbe-Mail, LinkedIn-Nachricht und Werbeanruf ohne Einwilligung sind auch an Firmen unzulässig (§ 7 UWG) — die Ampel bleibt rot. Zulässig: Vernetzen ohne Werbebotschaft, Brief, persönliche Einladung. Art. 14 DSGVO: Quelle und Widerspruch in der ersten Nachricht.',
    fuer: ['head-sales', 'head-marketing'],
  },
  {
    // ICP innovative Unternehmer (31.10.): inhabergeführt, fertiges Produkt, Neugeschäft oft nur über Empfehlung — planbar machen.
    id: 'icp-unternehmer', name: 'ICP Innovative Unternehmer', kurz: 'Inhabergeführte Innovatoren — planbares Neugeschäft',
    warum: 'Ein gutes Produkt verkauft sich oft über Empfehlung, aber nicht planbar; eine Auszeichnung oder Förderung ist ein belegter Anlass, und der Inhaber entscheidet selbst.',
    zielgruppe: { herkunft: ['recherche'], label: ['icp-unternehmer'] }, kanal: 'mix',
    schritte: [
      { text: 'Funde im Manni-Stapel prüfen und freigeben (Stufe A zuerst)', tag: 0 },
      { text: 'Inhaber bzw. Geschäftsführung bei LinkedIn vernetzen — ohne Nachricht', tag: 1 },
      { text: 'Brief: planbares Neugeschäft + Einladung zu unserem nächsten Abend', tag: 3 },
      { text: 'Nach Reaktion: Gespräch (Leitfaden am Fund)', tag: 10 },
    ],
    kennzahl: 'Gespräche und Abend-Zusagen je übernommener Firma',
    recht: 'Werbe-Mail, LinkedIn-Nachricht und Werbeanruf ohne Einwilligung sind auch an Firmen unzulässig (§ 7 UWG) — die Ampel bleibt rot. Zulässig: Vernetzen ohne Werbebotschaft, Brief, persönliche Einladung. Art. 14 DSGVO: Quelle und Widerspruch in der ersten Nachricht.',
    fuer: ['head-sales', 'head-marketing'],
  },
];

// ── Kundenprofil und ähnliche Firmen ────────────────────────────────────────

const woerter = (t?: string) => new Set((t ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9äöüß]+/).filter(w => w.length > 3 && !['gmbh', 'und', 'dienstleistung', 'dienstleistungen', 'sonstige'].includes(w)));
function groesse(ma?: string): number | null { const n = Number(String(ma ?? '').replace(/[^0-9].*$/, '')); return Number.isFinite(n) && n > 0 ? n : null; }

export interface Kundenprofil { firmen: Firma[]; branchen: string[]; staedte: string[]; groesse: { min: number; max: number } | null; mrrJeKunde: { kunde: string; mrr: number; health: number | null }[] }

/** Wer sind unsere Kunden? Aus aktiven Mandaten und Firmen mit Rolle „Kunde“. */
export function kundenprofil(crm: CrmBestand, heute: string): Kundenprofil {
  const namen = new Set(crm.mandate.filter(m => m.status === 'aktiv').map(m => firmenSchluessel(m.kunde)));
  const firmen = crm.firmen.filter(f => f.rolle === 'kunde' || namen.has(firmenSchluessel(f.name)));
  const zaehl = (l: (string | undefined)[]) => Array.from(l.filter(Boolean).reduce((m, x) => m.set(x!, (m.get(x!) ?? 0) + 1), new Map<string, number>()).entries()).sort((a, b) => b[1] - a[1]).map(([x]) => x);
  const gr = firmen.map(f => groesse(f.mitarbeiter)).filter((x): x is number => x !== null);
  const mrrJeKunde = Array.from(crm.mandate.filter(m => m.status === 'aktiv').reduce((m, x) => m.set(x.kunde, (m.get(x.kunde) ?? 0) + (x.honorar.basis === 'monat' ? x.honorar.betrag : 0)), new Map<string, number>()).entries())
    .map(([kunde, mrr]) => ({ kunde, mrr, health: crm.mandate.filter(m => m.kunde === kunde).map(m => mandatLage(m, heute).health).find(h => h !== null) ?? null }))
    .sort((a, b) => b.mrr - a.mrr);
  return { firmen, branchen: zaehl(firmen.map(f => f.branche)).slice(0, 8), staedte: zaehl(firmen.map(f => f.stadt)).slice(0, 5), groesse: gr.length ? { min: Math.min(...gr), max: Math.max(...gr) } : null, mrrJeKunde };
}

export interface Aehnlich { firma: Firma; punkte: number; gruende: string[] }

/** „Kunden wie unsere besten“: Branche (Wortüberschneidung), Ort, Größe; nur Firmen, die noch keine Kunden sind. */
export function aehnlicheFirmen(crm: CrmBestand, heute: string, n = 25): Aehnlich[] {
  const p = kundenprofil(crm, heute);
  if (!p.firmen.length) return [];
  const kundenIds = new Set(p.firmen.map(f => f.id));
  const kundenWoerter = p.firmen.map(f => ({ f, w: woerter(f.branche), g: groesse(f.mitarbeiter) }));
  const raus: Aehnlich[] = [];
  for (const f of crm.firmen) {
    if (kundenIds.has(f.id) || ['kunde', 'ex_kunde', 'dienstleister', 'wettbewerb', 'investor'].includes(f.rolle)) continue;
    const w = woerter(f.branche), g = groesse(f.mitarbeiter);
    let best: Aehnlich | null = null;
    for (const k of kundenWoerter) {
      const gemeinsam = Array.from(w).filter(x => k.w.has(x));
      // Ohne gemeinsame Branche ist es keine Ähnlichkeit — Ort und Größe verfeinern nur.
      if (!gemeinsam.length) continue;
      let punkte = gemeinsam.length * 30;
      const gruende: string[] = [`Branche wie ${k.f.name} (${gemeinsam.slice(0, 2).join(', ')})`];
      if (f.stadt && k.f.stadt && f.stadt.toLowerCase() === k.f.stadt.toLowerCase()) { punkte += 8; gruende.push(`auch in ${f.stadt}`); }
      if (g && k.g && g >= k.g / 3 && g <= k.g * 3) { punkte += 7; gruende.push(`ähnliche Größe (${g} MA)`); }
      if (!best || punkte > best.punkte) best = { firma: f, punkte, gruende };
    }
    if (best) raus.push(best);
  }
  return raus.sort((a, b) => b.punkte - a.punkte).slice(0, n);
}

// ── Zielgruppe einer Kampagne ───────────────────────────────────────────────

/**
 * Die Zielgruppe eines Playbooks (Restpunkte 24.10.): mit Segment-Vorschlag die Kriterien des gespeicherten Segments (ohne den Filter der Vorgabe), sonst die
 * der Vorgabe. Ein gelöschtes Segment gilt nicht — dann wieder die Vorgabe (die Bearbeitung zeigt es an).
 */
export function zielKriterien(crm: Pick<CrmBestand, 'segmente'>, pb: Pick<Playbook, 'zielgruppe' | 'zusatz' | 'segmentId'>): { kriterien: SegmentKriterien; zusatz: Playbook['zusatz']; segmentId?: string } {
  const seg = pb.segmentId ? (crm.segmente ?? []).find(s => s.id === pb.segmentId && !s.geloeschtAm) : undefined;
  return seg ? { kriterien: seg.kriterien, zusatz: undefined, segmentId: seg.id } : { kriterien: pb.zielgruppe, zusatz: pb.zusatz };
}

export function zielgruppe(kontakte: Kontakt[], crm: CrmBestand, pb0: Pick<Playbook, 'zielgruppe' | 'zusatz' | 'segmentId'>, heute: string): Kontakt[] {
  const ctx = kontextAus(crm, heute);
  const z = zielKriterien(crm, pb0);
  const pb = { zielgruppe: z.kriterien, zusatz: z.zusatz };
  let l = segmentAuswerten(kontakte, pb.zielgruppe, ctx).mitglieder;
  if (pb.zusatz === 'health_gruen') {
    const gruen = new Set(crm.mandate.filter(m => m.status === 'aktiv' && (mandatLage(m, heute).ampel ?? 'gruen') !== 'rot').flatMap(m => m.kontaktIds));
    l = l.filter(k => gruen.has(k.id) || k.lebensphase !== 'kunde');
  }
  if (pb.zusatz === 'laufzeit_90') {
    const bald = new Set(crm.mandate.filter(m => m.status === 'aktiv' && (mandatLage(m, heute).endeIn ?? 999) <= 90).flatMap(m => m.kontaktIds));
    l = l.filter(k => bald.has(k.id));
  }
  if (pb.zusatz === 'lookalike') {
    const ids = new Set(aehnlicheFirmen(crm, heute, 40).map(a => a.firma.id));
    l = l.filter(k => firmenDerPerson(k).some(id => ids.has(id)));
  }
  return l;
}

/**
 * Die Betriebe ohne Person einer Zielgruppe (M1, 01.11.: Segment → Kampagne nahm bis dahin nur Personen mit) — dieselbe Regel wie das Segment
 * (`segmentFirmen`, lib/crm/segmente.ts; gesperrte Betriebe sind nie Mitglied). Die Zusätze „Mandat grün“/„Laufzeit 90 Tage“ gelten nur für Personen
 * (dann keine Betriebe), „Kunden wie unsere besten“ filtert auf die ähnlichen Firmen. Rein.
 */
export function zielgruppeFirmen(kontakte: Kontakt[], crm: CrmBestand, pb0: Pick<Playbook, 'zielgruppe' | 'zusatz' | 'segmentId'>, heute: string): Firma[] {
  const z = zielKriterien(crm, pb0);
  if (z.zusatz === 'health_gruen' || z.zusatz === 'laufzeit_90') return [];
  const l = segmentFirmen(crm.firmen, kontakte, z.kriterien, kontextAus(crm, heute));
  if (z.zusatz !== 'lookalike') return l;
  const ids = new Set(aehnlicheFirmen(crm, heute, 40).map(a => a.firma.id));
  return l.filter(f => ids.has(f.id));
}

/**
 * Die Firmen-Ampel beim Planen (M1, 01.11.) — wie `kampagnenAmpel` für Personen (lib/crm/personen-schranke.ts): nur bei werblichem Kanal (Mail,
 * LinkedIn, Newsletter). Rot (abmahnfähig bzw. keine Adresse) kommt nicht in die Kampagne, gelb mit Hinweis. Mail/Newsletter über `firmaKanalStatus`
 * (eine Stelle); eine LinkedIn-Nachricht an einen Betrieb ohne Einwilligung ist Werbung wie eine Mail. Rein.
 */
export function kampagnenFirmenAmpel(kanal: string | undefined, firmen: readonly Firma[], crm: Pick<CrmBestand, 'mandate' | 'chancen'>): { rot: { id: string; grund: string }[]; gelb: { id: string; grund: string }[] } {
  const raus = { rot: [] as { id: string; grund: string }[], gelb: [] as { id: string; grund: string }[] };
  if (kanal !== 'mail' && kanal !== 'linkedin' && kanal !== 'newsletter') return raus;
  for (const f of firmen) {
    const ctx = { hatMandat: crm.mandate.some(m => m.status === 'aktiv' && m.firmaId === f.id), hatChance: crm.chancen.some(c => c.firmaId === f.id && !['gewonnen', 'verloren'].includes(c.stufe)) };
    const st: Pick<KanalStatus, 'farbe' | 'grund'> = kanal === 'linkedin'
      ? (f.werbesperre ? { farbe: 'rot', grund: `Werbesperre seit ${f.werbesperre.seit}` } : { farbe: 'rot', grund: 'LinkedIn-Nachricht an einen Betrieb ohne Einwilligung ist Werbung (§ 7 UWG) — Brief oder Besuch' })
      : firmaKanalStatus(f, kanal, ctx);
    if (st.farbe === 'rot') raus.rot.push({ id: f.id, grund: st.grund });
    else if (st.farbe === 'gelb') raus.gelb.push({ id: f.id, grund: st.grund });
  }
  return raus;
}

/**
 * Eine Kampagne aus einem Playbook — mit der GANZEN aktuellen Zielgruppe als Auswahl. Bis 28.09. übernahm sie still
 * nur die ersten 40 (Integritätsprüfung: „nie abschneiden“); jetzt alle — wer weniger will, wählt in der Kampagne
 * bewusst aus. `max` nur für einen ausdrücklich gewollten Ausschnitt (die Route prüft die Grenze, 413).
 */
export function planen(pb: Playbook, kontakte: Kontakt[], crm: CrmBestand, heute: string, id: string, von: Kampagne['von'] = 'hand', max?: number): Kampagne {
  const alle = zielgruppe(kontakte, crm, pb, heute);
  const l = max != null && max >= 0 ? alle.slice(0, max) : alle;
  const z = zielKriterien(crm, pb);
  return {
    id, name: pb.name, playbook: pb.id, ziel: pb.kennzahl, zielgruppe: z.kriterien, ...(z.segmentId ? { segmentId: z.segmentId } : {}), kanal: pb.kanal, status: 'entwurf', start: heute,
    schritte: pb.schritte.map((s, i) => ({ id: `s${i}`, text: s.text, tag: s.tag, erledigt: false })),
    kontaktIds: l.map(k => k.id), ergebnisse: [], von, geaendert: new Date().toISOString(),
    ...(pb.id === 'vernetzen' ? { vernetzen: vernetzenStandard() } : {}),
  };
}

/**
 * Zahlen einer Kampagne. Seit M1 (01.11.): Ziele = Personen + Betriebe (`firmenErgebnisse`), und der Trichter ist KUMULATIV — wer je reagiert hat,
 * zählt als reagiert, auch wenn danach „Gespräch“ oder „Interesse“ kam (bis dahin zählte nur das letzte Ergebnis, ein Gespräch fiel aus „reagiert“).
 * `keinInteresse` bleibt das letzte Ergebnis.
 */
export interface KampagnenZahlen { personen: number; firmen: number; ziele: number; angesprochen: number; reagiert: number; gespraeche: number; chancen: number; keinInteresse: number; offen: number; schritteOffen: number; schritteFaellig: number }
const REAGIERT_KUMULATIV = new Set(['reagiert', 'gespraech', 'chance', 'kein_interesse']);
const GESPRAECH_KUMULATIV = new Set(['gespraech', 'chance']);
export function kampagnenZahlen(k: Kampagne, heute: string): KampagnenZahlen {
  const alle = [
    ...k.ergebnisse.map(e => ({ ziel: `c:${e.kontaktId}`, ergebnis: e.ergebnis, am: e.am })),
    ...(k.firmenErgebnisse ?? []).map(e => ({ ziel: `f:${e.firmaId}`, ergebnis: e.ergebnis, am: e.am })),
  ].sort((a, b) => a.am.localeCompare(b.am));
  const letzte = new Map<string, string>();
  const je = new Map<string, Set<string>>();
  for (const e of alle) { letzte.set(e.ziel, e.ergebnis); je.set(e.ziel, (je.get(e.ziel) ?? new Set()).add(e.ergebnis)); }
  const hat = (s: ReadonlySet<string>) => Array.from(je.values()).filter(v => Array.from(v).some(x => s.has(x))).length;
  const plus = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const offene = k.schritte.filter(s => !s.erledigt);
  const firmen = k.firmaIds ?? [];
  return {
    personen: k.kontaktIds.length, firmen: firmen.length, ziele: k.kontaktIds.length + firmen.length, angesprochen: letzte.size,
    reagiert: hat(REAGIERT_KUMULATIV), gespraeche: hat(GESPRAECH_KUMULATIV), chancen: hat(new Set(['chance'])),
    keinInteresse: Array.from(letzte.values()).filter(v => v === 'kein_interesse').length,
    offen: k.kontaktIds.filter(id => !letzte.has(`c:${id}`)).length + firmen.filter(id => !letzte.has(`f:${id}`)).length,
    schritteOffen: offene.length, schritteFaellig: k.start ? offene.filter(s => plus(k.start!, s.tag) <= heute).length : 0,
  };
}
