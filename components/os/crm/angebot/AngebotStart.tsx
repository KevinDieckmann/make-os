'use client';

// ─── Markttraktion · Angebot (28.09.) ────────────────────────────────────────
// Kevin: „Das Angebots-Tool, direkt verbunden mit Kunden, Mandaten, Produktinhalten
// und Preisen. Im Call muss es extrem schnell gehen.“
// Schnittstelle fest (A2 rendert aus der Adresse `?s=angebot&k=<angebot>&kontakt=&firma=&deal=`):
//   · ohne Kennung und ohne Vorbelegung → Liste „Angebote“ (Filter Status, Gesellschaft, Suche) — seit 31.10. eine Arbeitsfläche (`huelle`)
//   · mit Vorbelegung (Kontakt öffnen, Deal-Akte, Umsatz-Reiter) → neuer Entwurf, vorbelegt
//   · mit Kennung → Entwurf (Editor) bzw. gestelltes Angebot (Ansicht)
// Ein neuer Entwurf bekommt seine Kennung sofort; nach dem ersten Speichern steht sie in
// der Adresse (replace — derselbe Ort). Öffnen/Liste = push (Ort wechseln).

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { CrmApi } from '../daten';
import { neueId } from '../daten';
import { Karte, Leer, Knopf } from '../../ui';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { angebotLink } from '@/lib/crm/adresse';
import type { Gesellschaftskennung } from '@/lib/einheiten';
import { offenerEntwurfFuerDeal } from '@/lib/crm/angebote';
import { useAngebote } from './angebot-daten';
import { Editor, type Gestellt, type Vorbelegung } from './Editor';
import { Ansicht } from './Ansicht';
import { AngebotListe } from './Liste';

export interface AngebotStartProps {
  api: CrmApi;
  /** Vorbelegung aus der Adresse bzw. dem Aufrufer (Kontakt öffnen, Deal-Akte). */
  kontaktId?: string | null;
  firmaId?: string | null;
  dealId?: string | null;
  /** Ein bestehendes Angebot öffnen (Kennung aus der Adresse `k`). */
  angebotId?: string | null;
  zuKontakt?: (id: string) => void;
  zuDeal?: (id: string) => void;
  /**
   * Arbeitsfläche (31.10.): die Liste ist die Seite selbst (Kopf „Angebote“); alles andere (Editor, Ansicht, Laden) steht im Rahmen der Seite.
   * `huelle(inhalt, liste)` legt den Rahmen an — ohne gilt der Inhalt allein. `kopf` = die Kopf-Teile der Seite für die Liste (Manni daneben, „⋯“).
   */
  huelle?: (inhalt: ReactNode, liste: boolean) => ReactNode;
  kopf?: { neben?: ReactNode; mehr?: ReactNode };
  /** Nur die Angebote dieser Gesellschaft listen und neue mit ihr als Absender anlegen (private App › Unternehmen). */
  nurGesellschaft?: Gesellschaftskennung;
  /** Adresse eines Angebots (bzw. der Liste ohne Kennung) — Vorgabe: Markttraktion. Die private App bleibt damit auf ihrer Seite. */
  linkFuer?: (angebotId?: string) => string;
}

export function AngebotStart({ api, kontaktId, firmaId, dealId, angebotId, zuKontakt, zuDeal, huelle, kopf, nurGesellschaft, linkFuer }: AngebotStartProps) {
  const link = (angebotId?: string) => (linkFuer ? linkFuer(angebotId) : angebotLink({ angebotId }));
  const router = useRouter();
  const daten = useAngebote();
  const [neu, setNeu] = useState<{ id: string; vorbelegung: Vorbelegung } | null>(null);
  const [gestellt, setGestellt] = useState<Gestellt | null>(null);

  // Vorbelegung in der Adresse (ohne Kennung) → neuer Entwurf für genau diese Vorbelegung. 25.10. (Kern-Bau-Test 2): hat der Deal schon einen offenen Entwurf, öffnet
  // „Angebot erstellen“ DIESEN (`offenerEntwurfFuerDeal`) — vorher entstand bei jedem Öffnen über den Deal ein neuer, verwaister Entwurf. Erst entschieden, wenn die
  // Angebote geladen sind.
  const schluessel = !angebotId && (kontaktId || firmaId || dealId) ? `${kontaktId ?? ''}|${firmaId ?? ''}|${dealId ?? ''}` : null;
  const geladen = daten.angebote !== null;
  useEffect(() => {
    if (!schluessel || !geladen) return;
    const vorhanden = offenerEntwurfFuerDeal(daten.angebote ?? [], dealId);
    if (vorhanden) { setNeu(null); router.replace(linkFuer ? linkFuer(vorhanden) : angebotLink({ angebotId: vorhanden })); return; }
    setNeu(alt => (alt && alt.id && `${alt.vorbelegung.kontaktId ?? ''}|${alt.vorbelegung.firmaId ?? ''}|${alt.vorbelegung.dealId ?? ''}` === schluessel ? alt : { id: neueId('ang'), vorbelegung: { kontaktId, firmaId, dealId, ...(nurGesellschaft ? { gesellschaft: nurGesellschaft } : {}) } }));
  }, [schluessel, geladen]); // eslint-disable-line react-hooks/exhaustive-deps

  const oeffnen = useCallback((id: string) => { setNeu(null); setGestellt(null); router.push(link(id)); }, [router]);
  const zurListe = useCallback(() => { setNeu(null); setGestellt(null); router.push(link()); }, [router]);
  const gespeichert = useCallback((id: string) => { router.replace(link(id)); }, [router]);

  const rahmen = (inhalt: ReactNode, liste = false) => <>{huelle ? huelle(inhalt, liste) : inhalt}</>;
  if (daten.gesperrt) return rahmen(<Karte i={0}><Leer>Angebote gehören zum Haushalt des Inhabers — für dieses Konto nicht freigegeben.</Leer></Karte>);
  if (!api.crm || !api.kontakte || daten.angebote === null) {
    return rahmen(<Karte i={0}><Leer>{daten.fehler ?? api.fehler ?? 'Angebote laden …'}</Leer>{(daten.fehler || api.fehler) && <div style={{ marginTop: 8 }}><Knopf leise onClick={async () => { await Promise.all([daten.laden(), api.laden(true)]); }}>Noch einmal</Knopf></div>}</Karte>);
  }

  const offenId = angebotId ?? neu?.id ?? null;
  if (!offenId) return rahmen(<AngebotListe api={api} daten={nurGesellschaft ? { ...daten, angebote: daten.angebote.filter(x => x.gesellschaft === nurGesellschaft) } : daten} onOeffnen={oeffnen} hrefFuer={linkFuer ? (id => linkFuer(id)) : undefined} onNeu={fuer => setNeu({ id: neueId('ang'), vorbelegung: { ...(fuer ?? {}), ...(nurGesellschaft ? { gesellschaft: nurGesellschaft } : {}) } })} kopf={kopf} />, true);

  const a = daten.angebote.find(x => x.id === offenId) ?? null;
  if (a && a.status !== 'entwurf') {
    const start = gestellt && gestellt.angebot.id === a.id
      ? { text: `Angebot ${a.nummer} gestellt.${gestellt.hinweise.length ? ` Hinweis: ${gestellt.hinweise.join(' ')}` : ''}`, mailto: gestellt.mailto, pdf: gestellt.pdf, ...(gestellt.gmail ? { gmail: gestellt.gmail } : {}) } : null;
    return rahmen(<Ansicht key={a.id} a={a} api={api} daten={daten} meldungStart={start} onOeffnen={oeffnen} onListe={zurListe} zuKontakt={zuKontakt} zuDeal={zuDeal} />);
  }
  if (!a && neu?.id !== offenId) {
    return rahmen(
      <Karte i={0}>
        <Leer>Dieses Angebot gibt es nicht (mehr).</Leer>
        <div style={{ marginTop: 8, fontSize: TYP.bedien, color: C.inkDim }}><Knopf leise onClick={zurListe}>Zu allen Angeboten</Knopf></div>
      </Karte>,
    );
  }
  return rahmen(
    <Editor key={offenId} api={api} daten={daten} id={offenId} start={a} vorbelegung={neu?.id === offenId ? neu.vorbelegung : nurGesellschaft ? { gesellschaft: nurGesellschaft } : {}}
      onGespeichert={gespeichert} onListe={zurListe}
      onGestellt={g => { setGestellt(g); router.replace(link(g.angebot.id)); }} />,
  );
}
