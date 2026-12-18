'use client';

// ─── Inbox 2 — ein Gespräch: Nachrichten, „Manni schlägt vor“, Kontext, Antworten (06.10.2026; vorher GmailDetail) ────────
// Front-Muster: das Gespräch und daneben (bzw. am Handy darunter, eingeklappt) der Kontext — Person/Firma mit Link in die Akte, offene
// Deals, offene Aufgaben zur Person (Aufgaben-Stand im Browser), letzter/nächster Termin (/api/kalender/bezug). Alle Vorschläge sind
// Knöpfe — nichts passiert ohne Klick, und jeder Klick nutzt den bestehenden Schreibweg des Moduls (Aufgaben, Kalender, CRM-Follow-up,
// Kontakt-Anfrage, Beleg lesen → übernehmen, Zuordnen). Text ist reiner Text (nie HTML), Bilder nie geladen, Anhänge nur als Download.
// WhatsApp (07.10. abends): Etikett, Profilname + Nummer, Uhr des 24-h-Fensters, Zustellstand; Medien nur auf Klick (Bild-Vorschau,
// Audio-Element, sonst Download — WaMedium); Antworten über WaAntwortInbox statt des Mail-Editors; „Kontakt anlegen“ mit der Nummer,
// „Zuordnen zu …“, wenn mehrere Akten die Nummer tragen (nie automatisch).
// Teilen (08.10., Lücke 6): eigenes Gespräch → „Übergeben an …“ (Kopie, nur an Personen, die den Bereich sehen dürfen); Gespräch eines
// Team-Postfachs bzw. WhatsApp → „Wer kümmert sich“ (Stand/409). Gesendet wird im Team-Postfach ALS dieses Postfach.
// Flows (09.10., Kevin: „antworten, Dokumente wegsortieren oder Aufgabe erstellen — saubere Flows“): EIN Aktions-Block mit drei Hauptwegen
// Antworten · Ablegen · Aufgabe (Flows.tsx, Ziel-Vorschlag lib/inbox/flows.ts), darunter die Rückmeldung „Aus diesem Gespräch“ mit Links;
// „danach erledigen“ (je Browser gemerkt) legt das Gespräch nach jeder dieser Aktionen ab.
// Arbeitsfläche (29.10., Kevin: „Aufteilung … schlecht von der Darstellung her“): der Mailtext steht voll im Gespräch (kein eigener Scrollkasten — die
// Detail-Spalte rollt); der Kontext steht nur daneben, wenn er etwas zeigt UND das Gespräch breit genug ist (`KONTEXT_DANEBEN_AB`), sonst klappbar
// darunter. Ohne Person in der Kartei: eine kurze Zeile oben mit „Kontakt anlegen“ statt einer leeren Spalte.

import { neueKennung } from '@/lib/kennung';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';
import { useTasks } from '@/context/TasksContext';
import { localDay } from '@/lib/zeit';
import { WEG } from '@/lib/wege';
import { followUpAusGespraech, kontaktAusGespraech, kontaktAnlegenErlaubt, firmaVorschlag, spaceVon, terminVorgabe } from '@/lib/inbox/aus-gespraech';
import { FACH_LABEL } from '@/lib/inbox/faecher';
import { Knopf, Chip, Hinweis, Ueberschrift, Karte, LEUCHT, useBreit, useBreite, useArbeitsflaeche } from '../ui';
import { NeuerTermin } from '../kalender/NeuerTermin';
import { GmailText } from './GmailText';
import { Antwort } from './Antwort';
import { BelegAusMail } from './BelegAusMail';
import { WaMedium } from '../whatsapp';
import { WaAntwortInbox, WaEtikett, WaKopf, WaZustell } from './WhatsappTeile';
import { KuemmertWahl, UebergebenFeld } from './Teilen';
import { FlowAblegen, FlowAufgabe, FlowErgebnisse, useDanachErledigen } from './Flows';
import type { AblageArt } from '@/lib/inbox/flows';
import { aktion, anhangLink, datumLang, groesse, holen, naechsterMontag, senden, tagIn, type Ansicht } from './daten';

interface AkteTermin { titel: string; start: string; ganztags?: boolean; abgesagt?: boolean }

/** Ab dieser Breite des Gesprächs steht der Kontext als Spalte daneben (darunter klappbar unter dem Gespräch). */
const KONTEXT_DANEBEN_AB = 880;

const KONTEXT_TERMIN = (iso: string, ganztags?: boolean) => new Date(iso.length === 19 ? `${iso}` : iso).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', ...(ganztags ? {} : { hour: '2-digit', minute: '2-digit' }) });

export function GespraechAnsicht({ id, person, meldung, onGeaendert, onZurueck, startAntwort }: {
  id: string; person: string; meldung: (t: string, rueck?: () => void) => void; onGeaendert: () => void; onZurueck?: () => void; startAntwort?: boolean;
}) {
  const { state } = useTasks();
  const breit = useBreit();
  // In der Arbeitsfläche zählt, ob Liste und Gespräch nebeneinander stehen (sonst trägt das Gespräch „‹ Zurück zur Liste“).
  const flaeche = useArbeitsflaeche();
  const nebeneinander = flaeche ? flaeche.zwei : breit;
  const [wurzel, eigeneBreite] = useBreite();
  const [a, setA] = useState<Ansicht | null>(null);
  const [fehler, setFehler] = useState('');
  const [offen, setOffen] = useState<string | null>(null);
  const [antwort, setAntwort] = useState<null | { allen: boolean; zoe?: string }>(null);
  const [termin, setTermin] = useState(false);
  const [beleg, setBeleg] = useState<false | { nachricht: string; teil: string; name: string; typ: string } | 'vorschlag'>(false);
  const [flow, setFlow] = useState<null | { art: 'aufgabe'; datum?: string } | { art: 'ablegen'; start?: AblageArt }>(null);
  const [ergebnisse, setErgebnisse] = useState<{ text: string; href: string }[]>([]);
  const [danachErledigen, setDanachErledigen] = useDanachErledigen();
  const [spaeterAuf, setSpaeterAuf] = useState(false);
  const [kontextAuf, setKontextAuf] = useState(false);
  const [termine, setTermine] = useState<{ kommend?: AkteTermin; vergangen?: AkteTermin } | null>(null);
  const heute = localDay();

  const laden = useCallback(async () => {
    const r = await holen<Ansicht>(`/api/inbox/gespraech?id=${encodeURIComponent(id)}`);
    if (!r.d.ok) { setFehler(r.d.fehler ?? 'Das Gespräch ließ sich nicht laden.'); setA(null); return null; }
    setFehler(''); setA(r.d as Ansicht); return r.d as Ansicht;
  }, [id]);

  useEffect(() => {
    setA(null); setOffen(null); setAntwort(startAntwort ? { allen: false } : null); setTermin(false); setBeleg(false); setSpaeterAuf(false); setTermine(null); setFlow(null); setErgebnisse([]);
    void laden().then(x => {
      // Öffnen = gelesen (zurückgeschrieben an Gmail bzw. IMAP \Seen).
      if (x?.gespraech.ungelesen) void aktion(id, 'gelesen').then(() => onGeaendert());
      const k = x?.kontext.kontakt?.id;
      if (k) void holen<{ kommend?: AkteTermin[]; vergangen?: AkteTermin[] }>(`/api/kalender/bezug?kontakte=${encodeURIComponent(k)}`).then(t => {
        if (t.d.ok) setTermine({ kommend: t.d.kommend?.find(z => !z.abgesagt), vergangen: t.d.vergangen?.find(z => !z.abgesagt) });
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (fehler) return <Hinweis art="kritisch" rolle="alert" aktion={<Knopf leise onClick={() => void laden()}>Noch einmal laden</Knopf>}>{fehler}</Hinweis>;
  if (!a) return <div style={{ fontSize: TYP.bedien, color: C.inkLeise, padding: 8 }}>lädt …</div>;

  const g = a.gespraech;
  const z = g.zuordnung;
  const space = spaceVon(g);
  const wa = g.quelle === 'whatsapp' && g.whatsapp ? g.whatsapp : null;
  const kandidaten = a.kontext.kandidaten ?? [];
  // „Kontakt anlegen“ steht in der Zeile oben (ohne Person in der Kartei) — dann nicht noch einmal unter „Manni schlägt vor“.
  const kontaktKnopfOben = !a.kontext.kontakt && g.fach !== 'info' && !g.zuordnung && kandidaten.length < 2 && kontaktAnlegenErlaubt(g.bereich);
  const vorschlaege = a.vorschlaege.filter(v => !(kontaktKnopfOben && v.art === 'kontakt'));
  const tu = async (was: string, extra: Record<string, unknown> = {}, rueck?: string) => {
    const r = await aktion(id, was, extra);
    meldung(r.d.ok ? String(r.d.text ?? 'Erledigt.') : String(r.d.fehler ?? 'Das ging nicht.'), r.d.ok && rueck ? () => { void aktion(id, rueck).then(() => onGeaendert()); } : undefined);
    if (r.d.ok) onGeaendert();
    return r.d.ok;
  };
  /** Nach einer der drei Hauptaktionen: Rückmeldung mit Link — und, wenn gewünscht, das Gespräch ablegen (mit Rückgängig). */
  const nachAktion = (text: string, href?: string) => {
    if (href) setErgebnisse(l => [...l, { text, href }]);
    if (!danachErledigen) { meldung(text); return; }
    void tu('erledigt', {}, 'zurueck').then(ok => { if (ok && onZurueck) onZurueck(); });
  };
  const aufgabe = (faellig?: string) => { setFlow({ art: 'aufgabe', ...(faellig ? { datum: faellig } : {}) }); setAntwort(null); };
  const followUp = async (faellig: string, text: string) => {
    const f = followUpAusGespraech(g, faellig, text);
    if (!f) { meldung('Ein Follow-up hängt an einer Person — erst „Kontakt anlegen“.'); return; }
    const r = await senden('/api/crm/followup', f);
    meldung(r.d.ok ? `Follow-up am ${faellig.slice(8, 10)}.${faellig.slice(5, 7)}. angelegt.` : String(r.d.fehler ?? 'Follow-up nicht angelegt.'));
  };
  const kontaktAnlegen = async () => {
    const n = [...a.nachrichten].reverse().find(x => !x.vonUns);
    // 1.9 (09.10.): der Server prüft das Postfach (nur Business) über `gespraechId`; die Firma kommt aus der Mail-Domain (`firmaVorschlag`).
    const r = await senden('/api/crm/anfrage', { aktion: 'anlegen', anfrageId: neueKennung('anf'), gespraechId: g.id, ...kontaktAusGespraech({ ...g, gegenueber: { ...g.gegenueber, name: n?.von.name ?? g.gegenueber.name } }, (n?.text ?? '').slice(0, 300), heute) });
    meldung(r.d.ok ? `${String(r.d.text ?? 'Kontakt angelegt.')}${wa ? ' Jetzt „Zuordnen“, damit das Gespräch im Verlauf der Akte steht.' : ''}` : String(r.d.fehler ?? 'Kontakt nicht angelegt.'));
    if (r.d.ok) { await laden(); onGeaendert(); }
  };
  /** Firma aus der Mail-Domain (1.9) — steht am Knopf, damit man sieht, wohin der Lead geht. */
  const firmaAusMail = firmaVorschlag(g);
  /** Mehrdeutige Nummer: die Person wählt die Akte (nie automatisch) — derselbe Weg wie „Zuordnen“. */
  const zuordnenZu = (kontaktId: string) => void tu('zuordnen', { kontaktId }, 'loesen').then(() => laden());
  const vorschlag = (v: Ansicht['vorschlaege'][number]) => {
    if (v.art === 'aufgabe') return aufgabe(v.datum);
    if (v.art === 'termin') return setTermin(true);
    if (v.art === 'beleg') return setBeleg('vorschlag');
    if (v.art === 'zuordnen') return void tu('zuordnen', {}, 'loesen').then(() => laden());
    if (v.art === 'deal') return void followUp(tagIn(7), `Deal „${z?.dealTitel ?? ''}“: nachfassen`);
    if (v.art === 'kontakt') return void kontaktAnlegen();
    if (v.art === 'nachfassen') return setAntwort({ allen: false, zoe: 'Freundlich nachfassen, kurz.' });
  };

  const aufgabenZurPerson = z ? state.tasks.filter(t => t.status !== 'done' && t.bezug?.kontaktId === z.kontaktId).slice(0, 4) : [];
  const anhaenge = (n: Ansicht['nachrichten'][number]) => n.anhaenge.filter(x => !x.eingebettet);
  const kopf = (n: Ansicht['nachrichten'][number]) => (wa ? (
    <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginBottom: 6, overflowWrap: 'anywhere' }}>
      <b style={{ color: n.vonUns ? C.inkDim : C.ink }}>{n.vonUns ? 'Du' : n.von.name ?? n.von.email}</b> · {datumLang(n.am)}
      {n.wa?.vorlage && <> · Vorlage „{n.wa.vorlage}“</>}
      {n.vonUns && <WaZustell wa={n.wa} />}
    </div>
  ) : (
    <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginBottom: 6, overflowWrap: 'anywhere' }}>
      <b style={{ color: n.vonUns ? C.inkDim : C.ink }}>{n.vonUns ? 'Du' : n.von.name ?? n.von.email}</b>{!n.vonUns && n.von.name ? ` <${n.von.email}>` : ''} · {datumLang(n.am)}
      {n.automatisch && <> · <span style={{ color: LEUCHT.achtung }}>automatische Antwort</span></>}
      {n.an.length > 0 && <> · an {n.an.slice(0, 3).map(x => x.name ?? x.email).join(', ')}{n.an.length > 3 ? ` +${n.an.length - 3}` : ''}{n.cc.length ? ` (Cc ${n.cc.length})` : ''}</>}
    </div>
  ));
  /** WhatsApp: „[Bild]“ & Co. ist nur der Platzhalter für die Liste — im Gespräch steht das Medium selbst. */
  const nurPlatzhalter = (n: Ansicht['nachrichten'][number]) => !!wa && n.anhaenge.length > 0 && /^\[[^\]]{1,40}\]$/.test(n.text.trim());

  const kontext: ReactNode = (
    <div style={{ display: 'grid', gap: 12 }}>
      <Ueberschrift>Kontext</Ueberschrift>
      {a.kontext.kontakt ? (
        <div style={{ display: 'grid', gap: 6 }}>
          <Link href={WEG.akte(a.kontext.kontakt.id)} style={{ color: C.ink, fontWeight: 700, fontSize: TYP.body, textDecoration: 'none', minHeight: 32 }}>{a.kontext.kontakt.name} ›</Link>
          {a.kontext.kontakt.firma && <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>{a.kontext.kontakt.firma}</div>}
          {a.kontext.kontakt.sperre && <Chip farbe={LEUCHT.achtung}>{a.kontext.kontakt.sperre === 'eingeschraenkt' ? 'Verarbeitung eingeschränkt (Art. 18)' : 'Werbesperre'}</Chip>}
          {g.zugeordnet ? <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Steht im Verlauf der Akte · <button type="button" onClick={() => void tu('loesen').then(() => laden())} style={{ background: 'none', border: 'none', color: C.inkLeise, textDecoration: 'underline', cursor: 'pointer', fontSize: TYP.bedien, padding: 0, minHeight: 32 }}>lösen</button></span> : null}
        </div>
      ) : null}
      {a.kontext.deals.length > 0 && (
        <div style={{ display: 'grid', gap: 4 }}>
          <div style={{ fontSize: TYP.mikro, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise }}>Offene Deals</div>
          {a.kontext.deals.map(d => <div key={d.id} style={{ fontSize: TYP.bedien, color: C.inkDim }}>{d.titel} · {d.stufe}</div>)}
        </div>
      )}
      {aufgabenZurPerson.length > 0 && (
        <div style={{ display: 'grid', gap: 4 }}>
          <div style={{ fontSize: TYP.mikro, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise }}>Offene Aufgaben</div>
          {aufgabenZurPerson.map(t => <div key={t.id} style={{ fontSize: TYP.bedien, color: C.inkDim }}>{t.title}{t.dueDate ? ` · bis ${t.dueDate.slice(8, 10)}.${t.dueDate.slice(5, 7)}.` : ''}</div>)}
        </div>
      )}
      {termine && (termine.kommend || termine.vergangen) && (
        <div style={{ display: 'grid', gap: 4 }}>
          <div style={{ fontSize: TYP.mikro, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise }}>Termine</div>
          {termine.kommend && <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>Nächster: {termine.kommend.titel} · {KONTEXT_TERMIN(termine.kommend.start, termine.kommend.ganztags)}</div>}
          {termine.vergangen && <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Letzter: {termine.vergangen.titel} · {KONTEXT_TERMIN(termine.vergangen.start, termine.vergangen.ganztags)}</div>}
        </div>
      )}
    </div>
  );

  const inhalt = (
    <div data-inbox="gespraech" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, minWidth: 0 }}>
      {onZurueck && !nebeneinander && <div><Knopf leise onClick={onZurueck}>‹ Zurück zur Liste</Knopf></div>}
      <div style={{ display: 'grid', gap: 6 }}>
        <div style={{ fontFamily: SCHRIFT.display, fontSize: 20, fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{g.betreff}</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Chip umbrechen farbe={C.inkDim}>{a.antwort.postfach}{a.antwort.bereichName && !a.antwort.postfach.includes(a.antwort.bereichName) ? ` · ${a.antwort.bereichName}` : ''}</Chip>
          {wa && <WaEtikett />}
          {g.fach !== 'geblockt' && <Chip farbe={g.fach === 'warten' && g.nachfassen ? LEUCHT.achtung : C.inkLeise}>{FACH_LABEL[g.fach]}{g.fach === 'warten' && g.wartetTage !== undefined ? ` · ${g.wartetTage} T.` : ''}</Chip>}
          {z && <Chip umbrechen farbe={z.sperre ? LEUCHT.achtung : LEUCHT.gut}>gehört zu {z.name}{z.firma ? ` · ${z.firma}` : ''}</Chip>}
          {g.team?.postfach && <Chip farbe={C.inkDim}>Team-Postfach{g.team.postfach.eigenes ? '' : ` · von ${g.team.postfach.besitzerName}`}</Chip>}
        </div>
        {wa && <WaKopf nummer={wa.nummer} profilname={wa.profilname} akte={z?.name} fenster={wa.fenster} />}
        {g.team && <KuemmertWahl gespraech={id} team={g.team} person={person} meldung={t => meldung(t)} onGeaendert={() => { void laden(); onGeaendert(); }} />}
      </div>

      {/* Ohne Person in der Kartei (29.10.): eine kurze Zeile statt einer leeren Kontext-Spalte — mit dem Weg „Kontakt anlegen“. */}
      {!a.kontext.kontakt && g.fach !== 'info' && (
        <div data-inbox="kontext-leer" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '6px 10px 6px 12px', borderRadius: 12, background: 'rgba(255,255,255,.03)', border: `1px solid ${C.linie}` }}>
          <span style={{ fontSize: TYP.bedien, color: C.inkLeise, flex: '1 1 200px' }}>{kandidaten.length > 1 ? 'Mehrere Personen tragen diese Nummer — unten zuordnen.' : 'Noch keine Person in der Kartei.'}</span>
          {!z && kandidaten.length < 2 && kontaktAnlegenErlaubt(g.bereich) && <Knopf leise onClick={() => void kontaktAnlegen()} titel={firmaAusMail ? `Firma aus der Mail-Domain: ${firmaAusMail}` : undefined}>{firmaAusMail ? `Kontakt anlegen · ${firmaAusMail}` : 'Kontakt anlegen'}</Knopf>}
        </div>
      )}
      {kandidaten.length > 1 && !z && (
        <Hinweis art="info" titel="Wem gehört diese Nummer?">
          Die Nummer steht bei {kandidaten.length} Personen in der Kartei — MAKE OS ordnet sie nicht von selbst zu. Wähle die richtige:
          <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            {kandidaten.map(k => <Knopf key={k.id} leise onClick={() => zuordnenZu(k.id)}>{k.name}{k.firma ? ` · ${k.firma}` : ''}</Knopf>)}
          </span>
        </Hinweis>
      )}

      {vorschlaege.length > 0 && (
        <div role="group" aria-label="Manni schlägt vor" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, padding: 12, borderRadius: 16, background: 'rgba(255,255,255,.03)', border: `1px solid ${C.linie}` }}>
          <div style={{ fontSize: TYP.mikro, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise }}>Manni schlägt vor · nur auf Klick</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{vorschlaege.map(v => <Knopf key={v.art + v.text} leise onClick={() => vorschlag(v)} style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', maxWidth: '100%', textAlign: 'left' }}>{v.text}</Knopf>)}</div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }}>
        {a.nachrichten.map((n, i) => {
          const letzte = i === a.nachrichten.length - 1;
          // WhatsApp ist ein Chat aus kurzen Nachrichten (oft mit Bild/Sprachnachricht) — alle offen, nicht nur die jüngste.
          const auf = letzte || offen === n.id || !!wa;
          return (
            <div key={n.id} style={{ borderTop: i ? `1px solid ${C.linie}` : undefined, paddingTop: i ? 10 : 0 }}>
              <div onClick={() => !letzte && !wa && setOffen(auf ? null : n.id)} style={{ cursor: letzte || wa ? 'default' : 'pointer' }}>
                {kopf(n)}
                {!auf && <div style={{ fontSize: TYP.bedien, color: C.inkLeise, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.text.replace(/\s+/g, ' ').slice(0, 200)}</div>}
              </div>
              {/* Voll im Gespräch (29.10.): kein eigener Scrollkasten — es rollt die Spalte, nicht ein Kasten darin. */}
              {auf && !nurPlatzhalter(n) && <div style={{ minWidth: 0 }}><GmailText text={n.text} bilder={n.bilder} gekuerzt={n.gekuerzt} /></div>}
              {auf && anhaenge(n).length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8, minWidth: 0 }}>
                  {anhaenge(n).map(x => (x.teil === 'wa' && wa ? <WaMedium key={x.teil} nachricht={n.id} name={x.name} typ={x.typ} groesse={x.groesse} zustand={n.wa?.medium} art={n.wa?.art} /> : (
                    <a key={x.teil} href={anhangLink(g.quelle, n.id, x.teil)} download rel="noopener noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '8px 12px', borderRadius: 10, background: 'rgba(255,255,255,.05)', color: C.ink, fontSize: TYP.bedien, textDecoration: 'none', fontFamily: SCHRIFT.text, overflowWrap: 'anywhere' }}>
                      {x.name} <span style={{ color: C.inkLeise, marginLeft: 6 }}>{groesse(x.groesse)}</span>
                    </a>
                  )))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!antwort && (
        <div role="group" aria-label="Was tun mit diesem Gespräch?" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 10 }}>
          {/* Drei Hauptwege (09.10.): Antworten · Ablegen · Aufgabe — jeder öffnet seinen Flow, nichts passiert ohne Klick. */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Knopf onClick={() => { setFlow(null); setAntwort({ allen: false }); }}>Antworten</Knopf>
            {(a.antwort.empfaenger.allen.an.length + a.antwort.empfaenger.allen.cc.length > 1) && <Knopf leise onClick={() => { setFlow(null); setAntwort({ allen: true }); }}>Allen antworten</Knopf>}
            <Knopf leise onClick={() => setFlow(f => (f?.art === 'ablegen' ? null : { art: 'ablegen' }))}>{`Ablegen${g.anhaenge ? ` (${g.anhaenge})` : ''}`}</Knopf>
            <Knopf leise onClick={() => (flow?.art === 'aufgabe' ? setFlow(null) : aufgabe())}>Aufgabe</Knopf>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, fontSize: TYP.bedien, color: C.inkDim, cursor: 'pointer' }}>
              <input type="checkbox" checked={danachErledigen} onChange={e => setDanachErledigen(e.target.checked)} style={{ width: 20, height: 20 }} />
              danach erledigen
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', borderTop: `1px solid ${C.linie}`, paddingTop: 10 }}>
            <Knopf leise onClick={() => void tu('erledigt', {}, 'zurueck').then(ok => { if (ok && onZurueck) onZurueck(); })}>Erledigt</Knopf>
            <Knopf leise onClick={() => setSpaeterAuf(x => !x)}>Später ▾</Knopf>
            <Knopf leise onClick={() => void tu(g.ungelesen ? 'gelesen' : 'ungelesen')}>{g.ungelesen ? 'Gelesen' : 'Ungelesen'}</Knopf>
            {!z && a.kontext.kontakt && g.fach !== 'info' && kandidaten.length < 2 && kontaktAnlegenErlaubt(g.bereich) && <Knopf leise onClick={() => void kontaktAnlegen()} titel={firmaAusMail ? `Firma aus der Mail-Domain: ${firmaAusMail}` : undefined}>{firmaAusMail ? `Kontakt anlegen · ${firmaAusMail}` : 'Kontakt anlegen'}</Knopf>}
            {/* Kevin 07.10.: unbekannte WhatsApp-Nummern kommen direkt in „Antworten“ — Blocken bleibt hier möglich (mit Rückgängig). */}
            {wa && !z && <Knopf leise onClick={() => void tu('blocken', {}, 'offen').then(ok => { if (ok && onZurueck) onZurueck(); })}>Nummer blocken</Knopf>}
            {!(a.vorschlaege.some(v => v.art === 'termin')) && <Knopf leise onClick={() => setTermin(t => !t)}>Termin</Knopf>}
          </div>
        </div>
      )}
      {flow?.art === 'aufgabe' && (
        <FlowAufgabe key={`${id}-aufgabe-${flow.datum ?? ''}`} g={g} person={person} datum={flow.datum} onZu={() => setFlow(null)}
          onAngelegt={(tid, t) => { setFlow(null); nachAktion(`Aufgabe angelegt: ${t}`, WEG.aufgabe(tid)); }} />
      )}
      {flow?.art === 'ablegen' && (
        <FlowAblegen key={`${id}-ablegen`} g={g} a={a} start={flow.start} onZu={() => setFlow(null)}
          onAbgelegt={(t, href) => { setFlow(null); nachAktion(t, href); }}
          onBeleg={x => { setFlow(null); setBeleg(x); }} />
      )}
      <FlowErgebnisse gespraechId={id} ergebnisse={ergebnisse} />
      {!antwort && a.uebergabe && (a.uebergabe.personen.length > 0 || a.uebergabe.bestehend.length > 0) && (
        <UebergebenFeld gespraech={id} personen={a.uebergabe.personen} bestehend={a.uebergabe.bestehend}
          anhaenge={a.nachrichten.flatMap(n => n.anhaenge.filter(x => !x.eingebettet).map(x => ({ nachricht: n.id, teil: x.teil, name: x.name, groesse: x.groesse })))}
          meldung={t => meldung(t)} onGeaendert={() => { void laden(); onGeaendert(); }} />
      )}
      {spaeterAuf && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Wieder vorlegen:</span>
          {([['Morgen', tagIn(1)], ['Montag', naechsterMontag()], ['In einer Woche', tagIn(7)]] as const).map(([l, d]) => <Knopf key={l} leise onClick={() => { setSpaeterAuf(false); void tu('spaeter', { bis: d }, 'zurueck').then(ok => { if (ok && onZurueck) onZurueck(); }); }}>{l}</Knopf>)}
        </div>
      )}
      {termin && (
        <NeuerTermin vorgabe={terminVorgabe(g, heute, person, typeof window === 'undefined' ? '' : window.location.origin)}
          heute={heute} standardDauer={60} kalender={[]} bereich={space} onZu={() => setTermin(false)}
          onAngelegt={x => { setTermin(false); meldung(x.uid ? (x.gaeste ? `Termin angelegt — Einladung an ${x.gaeste} ${x.gaeste === 1 ? 'Person' : 'Personen'} verschickt.` : 'Termin angelegt.') : 'Angelegt.'); }} />
      )}
      {beleg && <BelegAusMail quelle={g.quelle} bereich={g.bereich} vorschlag={beleg === 'vorschlag' ? a.vorschlaege.find(v => v.art === 'beleg')?.anhang : beleg} onZu={() => setBeleg(false)} meldung={t => { if (/^Übernommen/.test(t)) nachAktion(t); else meldung(t); }} />}
      {antwort && wa && (
        <WaAntwortInbox key={`${id}-wa`} gespraech={id} fenster={wa.fenster} hinweis={antwort.zoe} meldung={t => meldung(t)} onZu={() => setAntwort(null)}
          onGesendet={() => { setAntwort(null); void laden(); onGeaendert(); if (danachErledigen) nachAktion('Gesendet.'); }} />
      )}
      {antwort && !wa && (
        <Antwort key={`${id}-${antwort.allen}`} allen={antwort.allen} onZu={() => setAntwort(null)} meldung={t => meldung(t)}
          onGesendet={() => { setAntwort(null); void laden(); onGeaendert(); if (danachErledigen) nachAktion('Gesendet.'); }}
          v={{ gespraech: id, betreff: g.betreff, empfaenger: a.antwort.empfaenger, von: a.antwort.von, signatur: a.antwort.signatur, hinweis: a.antwort.hinweis, postfach: a.antwort.postfach, bereichName: a.antwort.bereichName, ...(antwort.zoe ? { start: { zoeHinweis: antwort.zoe } } : {}) }} />
      )}
    </div>
  );

  // Kontext nur, wenn er etwas zeigt (Person, Deals, Aufgaben, Termine) — ohne Person steht oben die kurze Zeile.
  const hatKontext = !!a.kontext.kontakt || a.kontext.deals.length > 0 || aufgabenZurPerson.length > 0 || !!(termine && (termine.kommend || termine.vergangen));
  if (!hatKontext) return <div ref={wurzel}>{inhalt}</div>;
  // Eigenes Raster mit minmax(0, …): lange Zeilen (Adressen, Ausschnitte) dürfen die Kontext-Spalte nie überlappen. Daneben nur, wenn das Gespräch
  // selbst breit genug ist (gemessen, nicht das Fenster) — die Spalte klebt oben in der rollenden Detail-Spalte.
  if ((eigeneBreite ?? 0) >= KONTEXT_DANEBEN_AB) return <div ref={wurzel} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(220px, 1fr)', gap: 18, alignItems: 'start' }}>{inhalt}<div style={{ position: 'sticky', top: 0 }}><Karte flach i={0}>{kontext}</Karte></div></div>;
  return (
    <div ref={wurzel} style={{ display: 'grid', gap: 12 }}>
      {inhalt}
      <Karte flach i={0}>
        <button type="button" onClick={() => setKontextAuf(x => !x)} aria-expanded={kontextAuf} style={{ background: 'none', border: 'none', color: C.inkDim, fontFamily: SCHRIFT.text, fontSize: TYP.bedien, fontWeight: 600, cursor: 'pointer', minHeight: 44, padding: 0, width: '100%', textAlign: 'left' }}>
          {kontextAuf ? 'Kontext ausblenden' : `Kontext${z ? ` · ${z.name}` : ''} ›`}
        </button>
        {kontextAuf && kontext}
      </Karte>
    </div>
  );
}
