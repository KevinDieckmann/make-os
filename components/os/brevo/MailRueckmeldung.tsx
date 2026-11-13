'use client';
// ─── Kontaktakte: Rückmeldungen aus Brevo (13.11.2026) ─────────────────────────────────────────────────────────────────────
// Eine Zeile unter den E-Mail-Adressen: „Mail vom TT.MM.: zugestellt · geöffnet“ für die jüngsten Mails an diese Person, dazu der
// Hinweis „Adresse unzustellbar — Adresse prüfen“, wenn die Haupt-Adresse als Rückläufer markiert ist. Die Stufen holt die Akte
// über GET /api/brevo/rueckmeldung/kontakt (nur Kennungen, nie Adressen); der Rückläufer steht am Kontakt selbst.
// Client-sicher: nur aus lib/crm/ruecklaeufer und lib/brevo/rueckmeldung-text — nie aus lib/brevo/rueckmeldung (node:crypto).

import { useEffect, useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { LEUCHT } from '../ui';
import type { Kontakt } from '@/lib/make-one/crm';
import { hauptUnzustellbar } from '@/lib/crm/ruecklaeufer';
import type { MailStand } from '@/lib/brevo/rueckmeldung-text';

const tagText = (tag: string) => { const [j, m, t] = tag.split('-'); return j && m && t ? `${t}.${m}.` : tag; };

export function MailRueckmeldung({ k }: { k: Kontakt }) {
  const [mails, setMails] = useState<MailStand[] | null>(null);
  useEffect(() => {
    let weg = false;
    setMails(null);
    fetch(`/api/brevo/rueckmeldung/kontakt?id=${encodeURIComponent(k.id)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (!weg) setMails(Array.isArray(j?.mails) ? (j.mails as MailStand[]) : []); })
      .catch(() => { if (!weg) setMails([]); });
    return () => { weg = true; };
  }, [k.id]);
  const unz = hauptUnzustellbar(k);
  const zeigen = (mails ?? []).slice(0, 3); // nur Anzeige: die drei jüngsten
  if (!unz && !zeigen.length) return null;
  return (
    <div style={{ display: 'grid', gap: 4, paddingLeft: 26 }}>
      {unz && (
        <span role="status" style={{ fontSize: TYP.bedien, color: LEUCHT.achtung }}>
          Adresse unzustellbar (Rückläufer seit {tagText(unz.seit)}) — Adresse prüfen
        </span>
      )}
      {zeigen.map((m, i) => (
        <span key={`${m.messageId ?? ''}-${i}`} style={{ fontSize: TYP.bedien, color: C.inkLeise }}>
          {m.quelle === 'k' ? 'Newsletter' : 'Mail'}{m.kampagneName ? ` „${m.kampagneName}“` : ''} vom {tagText(m.tag)}: {m.stufen.length ? m.stufen.join(' · ') : 'versendet'}
        </span>
      ))}
    </div>
  );
}
