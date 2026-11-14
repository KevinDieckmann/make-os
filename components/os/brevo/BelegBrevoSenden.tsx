'use client';
// ─── „Über Brevo senden“ für Angebot und Vertrag (14.11.) ─────────────────────────────────────────────────────────────────────────────
// Kevin 14.11.: „Abschlüsse bzw. Angebot und Vertragserstellung müssen über MAKE OS laufen und dann zu Brevo und die Mail wird geschickt.“
// EIN Knopf für beide Belege: erst die Vorschau (`brevo-vorschau`, sendet nichts) → Rückfrage mit Empfänger (maskiert), Absender MAKE Innovation,
// Anhang, Betreff und den Warnungen (Werbesperre, werbliche Wörter, schon gesendet / unklar) → erst „Senden“ schickt `brevo-senden` mit einer
// festen anfrageId je Versuch (doppelte Klicks senden nie zweimal). Ein Nein des Servers (409 rueckfrage · uwg · schon · unklar) fragt noch
// einmal und schickt mit genau dieser einen Bestätigung. Die Entscheidung trifft immer die Person — der Server prüft alles noch einmal.
// P4 (14.11.): daneben der Stand der Zustellung aus Brevos Rückmeldungen (zugestellt · geöffnet · verzögert); „kam nicht an — Adresse prüfen“
// steht als kritischer Hinweis (die zuständige Person hat dazu EIN Follow-up). Gerechnet nur in lib/brevo/beleg.ts (`belegRueckText`).

import { useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Knopf, Hinweis, useRueckfrage } from '../ui';
import { BELEG_ABSENDER_NAME, BELEG_NAME, belegBrevoText, belegRueckText, type BelegArt, type BelegBrevoStand } from '@/lib/brevo/beleg';

export interface BelegPostAntwort { status: number; d: Record<string, unknown> & { ok?: boolean; fehler?: string; code?: string; text?: string } }

const neueAnfrage = (art: BelegArt) => `brevo-${art}-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Math.random()).slice(2)}`;

interface Vorschau {
  ok?: boolean; fehler?: string; bereit?: boolean; absenderFehlt?: string; an?: string; absender?: { name: string; email?: string };
  anhang?: string; betreff?: string; werbesperre?: boolean; uwg?: { woerter: string[] }; zuletzt?: BelegBrevoStand;
}

/**
 * `post` schickt an die Route des Belegs (`/api/crm/angebot` bzw. `/api/vertraege`) — mit `id` und ggf. `stand` ergänzt vom Aufrufer.
 * `onGesendet` bekommt die Antwort des Servers (Angebot: neu laden; Vertrag: `vertrag` aus der Antwort übernehmen).
 */
export function BelegBrevoSenden({ art, nummer, zuletzt, post, onGesendet, onAntwort, haupt }: {
  art: BelegArt; nummer?: string; zuletzt?: BelegBrevoStand;
  post: (body: Record<string, unknown>) => Promise<BelegPostAntwort>;
  onGesendet: (d: Record<string, unknown>) => void;
  /** Jede andere Antwort (z. B. 409 mit `aktuell`) — der Aufrufer übernimmt den neuen Stand. */
  onAntwort?: (d: Record<string, unknown>) => void;
  haupt?: boolean;
}) {
  const r = useRueckfrage();
  const [laeuft, setLaeuft] = useState(false);
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'achtung' | 'kritisch'; text: string } | null>(null);
  const name = `${BELEG_NAME[art]}${nummer ? ` ${nummer}` : ''}`;
  const stand = belegBrevoText(zuletzt);
  const rueck = belegRueckText(zuletzt);
  const kamNichtAn = rueck?.art === 'kritisch';

  async function senden(): Promise<void> {
    setMeldung(null);
    setLaeuft(true);
    try {
      const v = (await post({ aktion: 'brevo-vorschau' })).d as Vorschau;
      if (!v.ok) { setMeldung({ art: 'kritisch', text: v.fehler ?? 'Vorschau nicht möglich — nichts gesendet.' }); return; }
      if (!v.bereit) { setMeldung({ art: 'achtung', text: 'Senden über Brevo ist hier nicht eingerichtet — nimm einen der weiteren Wege.' }); return; }
      if (v.absenderFehlt) { setMeldung({ art: 'achtung', text: v.absenderFehlt }); return; }
      const warnungen = [
        v.werbesperre ? '• Die Person hat eine Werbesperre — das hier ist eine 1:1-Mail zu einem laufenden Vorgang.' : '',
        v.uwg?.woerter.length ? `• Der Text enthält werbliche Wörter (${v.uwg.woerter.join(', ')}) und die Mail-Ampel ist rot.` : '',
        v.zuletzt ? `• ${belegBrevoText(v.zuletzt)} — es geht eine zweite Mail hinaus.` : '',
      ].filter(Boolean);
      const text = [
        `An: ${v.an ?? '—'}`,
        `Von: ${v.absender?.name ?? BELEG_ABSENDER_NAME}${v.absender?.email ? ` <${v.absender.email}>` : ''} (Antworten gehen an dich)`,
        `Betreff: ${v.betreff ?? ''}`,
        `Anhang: ${v.anhang ?? `${name}.pdf`} — genau das festgeschriebene PDF`,
        ...(warnungen.length ? ['', ...warnungen] : []),
      ].join('\n');
      if (!(await r.bestaetigen({ titel: `${name} über Brevo senden?`, text, ja: warnungen.length ? 'Trotzdem senden' : 'Senden', gefahr: warnungen.length > 0 }))) return;
      // Die Person hat genau diese Warnungen gesehen und bestätigt — nur die schicken wir mit.
      const flags: Record<string, boolean> = {
        ...(v.werbesperre ? { trotzdemWerbesperre: true } : {}), ...(v.uwg?.woerter.length ? { uwgBestaetigt: true } : {}), ...(v.zuletzt ? { trotzdem: true } : {}),
      };
      await schicken(neueAnfrage(art), flags, 0);
    } finally { setLaeuft(false); }
  }

  async function schicken(anfrageId: string, flags: Record<string, boolean>, runde: number): Promise<void> {
    const a = await post({ aktion: 'brevo-senden', anfrageId, ...flags });
    if (a.status === 200 && a.d.ok !== false) {
      setMeldung({ art: 'gut', text: a.d.text ?? `${name} über Brevo gesendet.` });
      onGesendet(a.d);
      return;
    }
    onAntwort?.(a.d);
    const code = a.d.code;
    // Ein Nein, das eine Bestätigung braucht — einmal fragen (höchstens drei Runden, damit keine Schleife entsteht).
    const noch: Record<string, string> = { rueckfrage: 'trotzdemWerbesperre', uwg: 'uwgBestaetigt', schon: 'trotzdem', unklar: 'trotzdem' };
    if (a.status === 409 && code && noch[code] && runde < 3 && !flags[noch[code]]) {
      const titel = code === 'unklar' ? 'Versand unklar — noch einmal senden?' : code === 'schon' ? 'Schon gesendet — noch einmal senden?' : 'Trotzdem senden?';
      if (await r.bestaetigen({ titel, text: a.d.fehler ?? '', ja: 'Trotzdem senden', gefahr: true })) return schicken(anfrageId, { ...flags, [noch[code]]: true }, runde + 1);
      return;
    }
    setMeldung({ art: a.status === 502 ? 'achtung' : 'kritisch', text: a.d.fehler ?? `Nicht gesendet (Antwort ${a.status}).` });
  }

  return (
    <>
      {r.dialog}
      <Knopf haupt={haupt} aus={laeuft} onClick={senden}>{zuletzt?.zustand === 'gesendet' ? 'Erneut über Brevo senden' : 'Über Brevo senden'}</Knopf>
      {stand && !meldung && !kamNichtAn && <span style={{ fontSize: TYP.bedien, color: zuletzt?.zustand === 'unklar' ? C.inkDim : C.inkLeise, alignSelf: 'center' }}>{stand}</span>}
      {kamNichtAn && !meldung && (
        <div style={{ flexBasis: '100%' }}>
          <Hinweis art="kritisch" rolle="status">{`${name} ${rueck!.text}. Die Adresse in der Akte korrigieren, dann erneut senden — ein Follow-up dazu liegt bei der zuständigen Person.`}</Hinweis>
        </div>
      )}
      {meldung && <div style={{ flexBasis: '100%' }}><Hinweis art={meldung.art} rolle={meldung.art === 'kritisch' ? 'alert' : 'status'}>{meldung.text}</Hinweis></div>}
    </>
  );
}
