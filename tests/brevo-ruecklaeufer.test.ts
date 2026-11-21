// Rückläufer der Bestätigungsmail einer Newsletter-Anmeldung (14.11.2026) — rein: `ruecklaeuferAnwenden` (Treffer nur über message-id UND Adresse,
// nur unbestätigt, hart > blockiert > verzögert, zugestellt nimmt nur „verzögert“ weg, idempotent) und `standVon` („Mail kam nicht an“).
// Der Weg über den Webhook steht in tests/brevo-webhook.test.ts. Nur erfundene Adressen.
import { describe, it, expect } from 'vitest';
import { ruecklaeuferAnwenden, standVon, MAIL_ZURUECK_TEXT, type AnmeldungenBestand, type NewsletterAnmeldung, type AnmeldungRueckmeldung } from '@/lib/newsletter/regeln';

const JETZT = new Date('2026-11-14T10:00:00.000Z');
const anm = (id: string, email: string, x: Partial<NewsletterAnmeldung> = {}): NewsletterAnmeldung => ({
  id, email, angemeldet: '2026-11-13T09:00:00.000Z', gueltigBis: '2026-11-20T09:00:00.000Z', wortlaut: 'Ja, bitte.', fassung: 'newsletter-einwilligung-1',
  mailBrevo: { messageId: `<${id}@smtp-relay.example.invalid>`, vorlageId: 3 }, ...x,
});
const bestand = (): AnmeldungenBestand => ({ anmeldungen: [
  anm('na-1', 'leser.eins@example.invalid'),
  anm('na-2', 'leser.zwei@example.invalid', { bestaetigt: '2026-11-13T10:00:00.000Z' }),
  anm('na-3', 'leser.drei@example.invalid', { mailBrevo: undefined }),
] });
const rm = (art: AnmeldungRueckmeldung['art'], x: Partial<AnmeldungRueckmeldung> = {}): AnmeldungRueckmeldung =>
  ({ messageId: '<na-1@smtp-relay.example.invalid>', adresse: 'leser.eins@example.invalid', art, am: '2026-11-14', ...x });

describe('ruecklaeuferAnwenden', () => {
  it('vorher → nachher: Hard-Bounce setzt „hart“ mit Tag, Stand „mail-zurueck“; nur diese Anmeldung', () => {
    const b = bestand();
    expect(standVon(b.anmeldungen[0], JETZT)).toBe('wartet');
    const r = ruecklaeuferAnwenden(b, [rm('hard')]);
    expect(r.geaendert).toEqual(['na-1']);
    expect(r.bestand.anmeldungen[0].mailZurueck).toEqual({ art: 'hart', am: '2026-11-14' });
    expect(standVon(r.bestand.anmeldungen[0], JETZT)).toBe('mail-zurueck');
    expect(r.bestand.anmeldungen.slice(1)).toEqual(b.anmeldungen.slice(1));
    expect(b.anmeldungen[0].mailZurueck).toBeUndefined(); // rein: Eingabe unverändert
    expect(MAIL_ZURUECK_TEXT.hart).toMatch(/kam nicht an/);
  });

  it('idempotent: dieselbe Rückmeldung noch einmal → derselbe Bestand, nichts geändert; der erste Tag bleibt', () => {
    const r1 = ruecklaeuferAnwenden(bestand(), [rm('hard')]);
    const r2 = ruecklaeuferAnwenden(r1.bestand, [rm('hard', { am: '2026-11-15' })]);
    expect(r2.bestand).toBe(r1.bestand);
    expect(r2.geaendert).toEqual([]);
    expect(r2.bestand.anmeldungen[0].mailZurueck?.am).toBe('2026-11-14');
  });

  it('Rangfolge hart > blockiert > verzögert; „zugestellt“ nimmt nur „verzögert“ weg', () => {
    const v = ruecklaeuferAnwenden(bestand(), [rm('soft')]).bestand;
    expect(v.anmeldungen[0].mailZurueck?.art).toBe('verzoegert');
    expect(standVon(v.anmeldungen[0], JETZT)).toBe('wartet'); // verzögert ist (noch) kein Rückläufer
    const z = ruecklaeuferAnwenden(v, [rm('zugestellt')]);
    expect(z.geaendert).toEqual(['na-1']);
    expect(z.bestand.anmeldungen[0].mailZurueck).toBeUndefined();
    const bl = ruecklaeuferAnwenden(v, [rm('blockiert')]).bestand;
    expect(bl.anmeldungen[0].mailZurueck?.art).toBe('blockiert');
    expect(ruecklaeuferAnwenden(bl, [rm('soft')]).geaendert).toEqual([]);
    expect(ruecklaeuferAnwenden(bl, [rm('zugestellt')]).geaendert).toEqual([]);
    const h = ruecklaeuferAnwenden(bl, [rm('hard')]).bestand;
    expect(h.anmeldungen[0].mailZurueck?.art).toBe('hart');
    expect(ruecklaeuferAnwenden(h, [rm('blockiert'), rm('zugestellt')]).geaendert).toEqual([]);
  });

  it('kein Treffer: andere message-id, andere Adresse, bestätigte Anmeldung, Anmeldung ohne Brevo-Mail', () => {
    const b = bestand();
    for (const x of [
      rm('hard', { messageId: '<anders@smtp-relay.example.invalid>' }),
      rm('hard', { adresse: 'jemand.anders@example.invalid' }),
      rm('hard', { messageId: '<na-2@smtp-relay.example.invalid>', adresse: 'leser.zwei@example.invalid' }),
      rm('hard', { messageId: '<na-3@smtp-relay.example.invalid>', adresse: 'leser.drei@example.invalid' }),
    ]) {
      const r = ruecklaeuferAnwenden(b, [x]);
      expect(r.bestand).toBe(b);
      expect(r.geaendert).toEqual([]);
    }
  });

  it('message-id mit oder ohne spitze Klammern, Adresse ohne Rücksicht auf Groß/klein', () => {
    const r = ruecklaeuferAnwenden(bestand(), [rm('hard', { messageId: 'na-1@smtp-relay.example.invalid', adresse: ' Leser.Eins@Example.invalid ' })]);
    expect(r.geaendert).toEqual(['na-1']);
  });

  it('gesperrt/bestätigt schlagen „Mail kam nicht an“ im Stand', () => {
    const a = anm('na-9', 'leser.neun@example.invalid', { mailZurueck: { art: 'hart', am: '2026-11-14' } });
    expect(standVon(a, JETZT)).toBe('mail-zurueck');
    expect(standVon({ ...a, gesperrt: 'werbesperre' }, JETZT)).toBe('gesperrt');
    expect(standVon({ ...a, bestaetigt: '2026-11-14T11:00:00.000Z', crm: { status: 'ok', am: '2026-11-14' } }, JETZT)).toBe('bestaetigt');
  });
});
