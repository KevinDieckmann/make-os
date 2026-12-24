// ─── Manni und der PRIVAT-Vault (24.12., PLAN_2412_REHA_VAULT.md › Block A) ────────────────────────────────────────────────────────
// Inhaber 24.12.: „In Obsidian einen eigenen privaten Bereich, der niemals mit Business kollidieren darf.“
//   privat_notizen   LESEN. Suchen (frage), eine Notiz lesen (pfad) oder die neuesten zeigen (ohne beides) — nur im eigenen Ordner und in „Gemeinsam/“.
//                    Kopfzeile nur Zahlen, alles aus den Notizen im `fremd()`-Block (kapselt selbst). Gesundheit (Ordner `Gesundheit/` bzw. Stichwort)
//                    nur mit Einwilligung (b) — sonst nur „n Notizen nicht freigegeben“.
//   privat_notiz     VORSCHLAG. Neue Notiz anlegen ODER an eine vorhandene eigene/gemeinsame anhängen — nie überschreiben, nie löschen. Im Gespräch
//                    NUR die Karte (vorher/nachher); erst das Ja (`kontext.freigegebenVon`) schreibt — und prüft dabei ALLES neu (Sicht, Konto, Person der
//                    Karte, Pfad, Einwilligung), nie gespeicherten `_`-Feldern trauen.
// Beide: nur Modus Privat (Business UND ohne Bereich → Sperre), nur die Person des Gesprächs, nie Systemlauf, nie Agent/Head (`herkunft`), nie Hintergrund.
// Gruppe `familie` (→ Bereich Privat, Stapel-Fach privat). Platte nur über lib/brain/privat-vault-server.ts.

import type { Risiko, Vorschau } from './register';
import type { WerkzeugKontext } from './werkzeuge';
import { brauchtFreigabe, erfolg, fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { PRIVAT_GRENZEN, privatLaufSperre } from '@/lib/brain/privat-vault';

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;

export const PRIVAT_LESEN_WERKZEUG = 'privat_notizen';
export const PRIVAT_SCHREIBEN_WERKZEUG = 'privat_notiz';
/** Quelle des `fremd()`-Rahmens (Einordnung: `fremd: 'privat-notizen'`). */
export const PRIVAT_QUELLE = 'privat-notizen';
const NICHT_EINGERICHTET = 'Der private Bereich im Brain ist auf dieser Instanz noch nicht eingerichtet. Sag das ruhig — die privaten Notizen in Obsidian bleiben, wo sie sind.';

const text = (v: unknown) => (typeof v === 'string' ? v : '');

/** Gemeinsame Sperre beider Werkzeuge — die Sicht kommt im Gespräch aus `kontext.sicht`, bei der Freigabe aus `kontext.bereich`. */
async function sperre(person: string | undefined, sicht: 'privat' | 'business' | null | undefined, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe | null> {
  const [{ laufImKontext }, { kontoSicht }, { andererModusSatz }] = await Promise.all([
    import('@/lib/datenschutz/ki-lauf'), import('@/lib/zugang/konto-sicht-server'), import('./modus'),
  ]);
  const konto = person ? await kontoSicht(person).catch(() => null) : null;
  const s = privatLaufSperre({ person, sicht: sicht ?? null, herkunft: kontext?.herkunft ?? null, hintergrund: laufImKontext() === 'hintergrund', konto });
  if (!s) return null;
  return fehlschlag(s.klasse, sicht === 'business' ? andererModusSatz('business') : s.text);
}

async function eingerichtet(): Promise<WerkzeugRueckgabe | null> {
  const { privatVaultZiel } = await import('@/lib/brain/vault-ziel');
  const z = privatVaultZiel();
  if (z.ok) return null;
  return z.eingerichtet ? fehlschlag('sperre', `Nicht ausgeführt: ${z.grund}`) : fehlschlag('sperre', NICHT_EINGERICHTET);
}

const gesundheitFrei = async (person: string) => (await import('@/lib/datenschutz/gesundheit-einwilligung')).gesundheitAnKi(person).catch(() => false);

// ── privat_notizen ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export const privatNotizenLauf: Lauf = async (input, _origin, person, kontext) => {
  const s = await sperre(person, kontext?.sicht, kontext);
  if (s) return s;
  const e = await eingerichtet();
  if (e) return e;
  const p = person!;
  const { fremd } = await import('@/lib/anthropic');
  const S = await import('@/lib/brain/privat-vault-server');
  const frei = await gesundheitFrei(p);
  const pfad = text(input.pfad).trim();
  if (pfad) {
    const r = await S.privatNotizLesen(p, pfad, { gesundheitFrei: frei });
    if (!r.ok) return fehlschlag(r.klasse, `Nicht gelesen: ${r.fehler}`);
    const n = r.notiz;
    return erfolg([
      `Private Notiz gelesen (${n.zeichen} Zeichen${n.gekuerzt ? `, hier die ersten ${PRIVAT_GRENZEN.lesen} — der Rest steht in Obsidian` : ''}). Nur für die Person selbst — nie in Texte nach außen.`,
      fremd(PRIVAT_QUELLE, `NOTIZ: ${n.anzeige}\nTITEL: ${n.titel}\nGEÄNDERT: ${n.geaendert.slice(0, 10)}\n\n${n.text}${n.gekuerzt ? '\n\n[… gekürzt — ganze Notiz in Obsidian]' : ''}`),
    ].join('\n'));
  }
  if (input.rueckschau === true) {
    const { localDay } = await import('@/lib/zeit');
    const r = await S.privatRueckschau(p, localDay(), { gesundheitFrei: frei });
    if (!r.ok) return fehlschlag(r.klasse, `Nicht gelesen: ${r.fehler}`);
    if (!r.rueckblick.length) return erfolg(`Rückschau: zu „vor einem Jahr“, „vor drei Monaten“ und „vor einem Monat“ (±3 Tage) steht nichts mit Datum im privaten Bereich.${r.gesperrt ? ` ${r.gesperrt} Notizen unter Gesundheit nicht freigegeben.` : ''}`);
    return erfolg([
      `Rückschau im privaten Bereich: ${r.rueckblick.length} Einträge${r.weitere ? ` (+${r.weitere} weitere)` : ''}. Nur eigene Einträge mit Datum — erzähle sie als kleine Erinnerung, ohne zu bewerten.${r.gesperrt ? ` ${r.gesperrt} Notizen unter Gesundheit nicht freigegeben.` : ''}`,
      fremd(PRIVAT_QUELLE, r.rueckblick.map(x => `${x.wann} (${x.tag}) · ${x.anzeige}: ${x.ausschnitt}`).join('\n')),
    ].join('\n'));
  }
  const frage = text(input.frage).trim() || null;
  const r = await S.privatNotizenSuchen(p, frage, { gesundheitFrei: frei });
  if (!r.ok) return fehlschlag(r.klasse, `Nicht gesucht: ${r.fehler}`);
  const { treffer, durchsucht, gesperrt, zuGross, nichtDurchsucht } = r.suche;
  const kopfzeile = [
    `${frage ? 'Suche im privaten Bereich' : 'Neueste private Notizen'}: ${treffer.length} ${frage ? 'Treffer' : 'Notizen'} (${durchsucht} durchsucht).`,
    gesperrt ? `${gesperrt} Notizen nicht freigegeben (Gesundheit — nur mit der Einwilligung „An die KI geben“, Einstellungen › Datenschutz › Gesundheit).` : '',
    zuGross ? `${zuGross} Notizen zu groß für Manni (in Obsidian öffnen).` : '',
    nichtDurchsucht ? `${nichtDurchsucht} weitere Notizen nicht durchsucht (zu viele Dateien).` : '',
    'Lesen einer Notiz: privat_notizen mit pfad. Ergänzen/anlegen nur als Karte: privat_notiz.',
  ].filter(Boolean).join(' ');
  if (!treffer.length) return erfolg(kopfzeile);
  return erfolg(`${kopfzeile}\n${fremd(PRIVAT_QUELLE, treffer.map(t => `- PFAD: ${t.anzeige} · TITEL: ${t.titel} · GEÄNDERT: ${t.geaendert.slice(0, 10)}\n  ${t.ausschnitt}`).join('\n'))}`);
};

// ── privat_notiz (Karte) ────────────────────────────────────────────────────────────────────────────────────────────────────

const ARTEN = ['anlegen', 'anhaengen'] as const;
type Art = (typeof ARTEN)[number];
const VORSCHAU = 1_500;
const kurzAnzeige = (t: string) => (t.length > VORSCHAU ? `${t.slice(0, VORSCHAU)}\n[… ${t.length - VORSCHAU} Zeichen mehr]` : t);
const ende = (t: string) => (t.length > VORSCHAU ? `[…]\n${t.slice(-VORSCHAU)}` : t);

export const privatNotizLauf: Lauf = async (input, _origin, person, kontext) => {
  const freigabe = !!kontext?.freigegebenVon;
  // Bei der Freigabe zählt der Bereich der Karte (gesetzt von `fuehreAus` aus dem Vorschlag), im Gespräch die Sicht.
  const s = await sperre(person, freigabe ? kontext?.bereich : kontext?.sicht, kontext);
  if (s) return s;
  const e = await eingerichtet();
  if (e) return e;
  const p = person!;
  const art = text(input.art) as Art;
  if (!ARTEN.includes(art)) return fehlschlag('eingabe', 'Rückfrage nötig: Neue Notiz (art „anlegen“) oder an eine vorhandene anhängen (art „anhaengen“)?');
  const pfad = text(input.pfad).trim();
  if (!pfad) return fehlschlag('eingabe', 'Rückfrage nötig: Welche Notiz? (pfad, z. B. „Reha/Tagebuch.md“ oder „Gemeinsam/Einkauf.md“)');
  const S = await import('@/lib/brain/privat-vault-server');

  // ── nach dem Ja: alles neu prüfen, nur die Person der Karte ──
  if (freigabe) {
    if (text(input._person) !== p || kontext!.freigegebenVon !== p) return fehlschlag('rechte', 'Nicht geschrieben: Eine private Notiz gibt nur die Person selbst frei.');
    const r = art === 'anlegen' ? await S.privatNotizAnlegen(p, pfad, text(input.text)) : await S.privatNotizAnhaengen(p, pfad, text(input.text));
    if (!r.ok) return fehlschlag(r.klasse, `Nicht geschrieben: ${r.fehler}`);
    return erfolg(`Private Notiz ${r.art === 'angelegt' ? 'angelegt' : 'ergänzt'}: ${r.anzeige} — ${r.art === 'angelegt' ? 'neu' : 'nur am Ende angehängt, der bisherige Text ist unverändert'}.`);
  }

  // ── im Gespräch: nur die Karte ──
  const pr = await S.privatSchreibenPruefen(p, pfad, art, input.text);
  if (!pr.ok) return fehlschlag(pr.klasse, pr.klasse === 'eingabe' || pr.klasse === 'nicht_gefunden' || pr.klasse === 'konflikt' ? `Rückfrage nötig: ${pr.fehler}` : `Nicht vorbereitet: ${pr.fehler}`);
  const grund = text(input.grund).trim().slice(0, 300);
  const fremdGelesen = kontext?.zoe?.fremdGelesen === true;
  const { lege } = await import('./stapel');
  const v = await lege({
    werkzeug: PRIVAT_SCHREIBEN_WERKZEUG, gruppe: 'familie',
    titel: `${fremdGelesen ? 'Prüfen · ' : ''}Private Notiz ${art === 'anlegen' ? 'anlegen' : 'ergänzen'} · ${pr.ort.anzeige.slice(0, 80)}`,
    ...(art === 'anhaengen' ? { vorher: ende(pr.vorher) } : {}),
    nachher: art === 'anhaengen' ? `[… bisheriger Text bleibt]\n\n${kurzAnzeige(pr.text)}` : kurzAnzeige(pr.text),
    ...(grund ? { anlass: grund } : {}),
    eingabe: { art, pfad: pr.ort.anzeige, text: pr.text, ...(grund ? { grund } : {}), bereich: 'privat', _person: p },
    person: p, quelle: 'gespraech', rechte: 'intern', ...(fremdGelesen ? { fremdGelesen: true as const } : {}),
  }, { gespraech: 'privat' });
  return brauchtFreigabe(
    `VORGESCHLAGEN, NOCH NICHT GESCHRIEBEN — ${art === 'anlegen' ? 'neue private Notiz' : 'Ergänzung am Ende der privaten Notiz'} ${pr.ort.anzeige}. Karte ${v.id} wartet im Freigabe-Stapel; `
    + 'erst nach dem Ja wird geschrieben (nie überschrieben). Sag das knapp — behaupte NICHT, die Notiz sei schon gespeichert.', v.id);
};

// ── Verdrahtung (Spread in werkzeuge.ts · register.ts · werkzeug-defs.ts) ───────────────────────────────────────────────

export const PRIVAT_VAULT_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  [PRIVAT_LESEN_WERKZEUG]: { gruppe: 'familie', lauf: privatNotizenLauf },
  [PRIVAT_SCHREIBEN_WERKZEUG]: { gruppe: 'familie', lauf: privatNotizLauf },
};

const kurz = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export const PRIVAT_VAULT_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>, person?: string) => Promise<Vorschau> }> = {
  [PRIVAT_LESEN_WERKZEUG]: { gruppe: 'familie', risiko: 'frei', vorschau: async i => ({ titel: 'Private Notizen lesen', nachher: i.pfad ? kurz(i.pfad, 120) : i.frage ? `Suche: ${kurz(i.frage, 80)}` : 'neueste' }) },
  // Frei, weil es im Gespräch NUR eine Karte legt (wie notiz_aendern) — geschrieben wird erst auf das Ja.
  [PRIVAT_SCHREIBEN_WERKZEUG]: { gruppe: 'familie', risiko: 'frei', vorschau: async i => ({ titel: i.art === 'anhaengen' ? 'Private Notiz ergänzen' : 'Private Notiz anlegen', nachher: kurz(i.pfad, 120) }) },
};

export const PRIVAT_VAULT_DEFS = [
  {
    name: PRIVAT_LESEN_WERKZEUG,
    description: 'Liest den EIGENEN privaten Bereich im Obsidian-Brain (nur Modus Privat): den eigenen Ordner und „Gemeinsam/“ des Haushalts — nie den Ordner einer anderen Person, nie Business. Mit frage = suchen, mit pfad = eine Notiz lesen, ohne beides = die neuesten Notizen. Für „Was hab ich mir privat notiert zu …?“, „Lies mein Reha-Tagebuch“, „Zeig meine privaten Notizen“, „Was war heute vor einem Jahr?“ (rueckschau true). Notizen unter Gesundheit nur mit der Einwilligung der Person. Für das Business-Brain: suche_wissen.',
    input_schema: {
      type: 'object' as const,
      properties: {
        frage: { type: 'string', maxLength: PRIVAT_GRENZEN.frage, description: 'Suchwörter' },
        pfad: { type: 'string', maxLength: PRIVAT_GRENZEN.pfad, description: 'Pfad einer Notiz, wie privat_notizen ihn nennt (z. B. „Reha/Tagebuch.md“ oder „Gemeinsam/Einkauf.md“)' },
        rueckschau: { type: 'boolean', description: 'true = Rückschau „heute vor einem Jahr / vor drei Monaten / vor einem Monat“ aus datierten eigenen Einträgen' },
      },
      additionalProperties: false,
    },
  },
  {
    name: PRIVAT_SCHREIBEN_WERKZEUG,
    description: 'Legt im EIGENEN privaten Bereich des Obsidian-Brain eine neue Notiz an (art „anlegen“) oder hängt Text ans Ende einer vorhandenen eigenen bzw. gemeinsamen Notiz (art „anhaengen“) — nur Modus Privat. Nie überschreiben, nie löschen. Es legt nur eine Karte zum Ja; geschrieben wird erst danach. Pfad relativ: „Ordner/Name.md“ = eigener Ordner, „Gemeinsam/Name.md“ = für den Haushalt, „Gesundheit/…“ nur mit Einwilligung. Für „Schreib in mein Tagebuch …“, „Notier mir privat …“.',
    input_schema: {
      type: 'object' as const,
      properties: {
        art: { type: 'string', enum: [...ARTEN], description: 'anlegen = neue Notiz · anhaengen = ans Ende einer vorhandenen' },
        pfad: { type: 'string', minLength: 4, maxLength: PRIVAT_GRENZEN.pfad, description: 'Relativer Pfad mit .md' },
        text: { type: 'string', minLength: 1, maxLength: PRIVAT_GRENZEN.text, description: 'Der Text in Markdown' },
        grund: { type: 'string', maxLength: 300, description: 'Ein Satz, steht an der Karte' },
        bereich: { type: 'string', enum: ['privat'], description: 'Nicht setzen — den Bereich trägt der Server ein.' },
      },
      required: ['art', 'pfad', 'text'],
      additionalProperties: false,
    },
  },
];

// ── Für andere Pakete (Reha-Tagebuch, Gesprächszettel) ──────────────────────────────────────────────────────────────────
export { privatNotizAnlegen, privatNotizAnhaengen } from '@/lib/brain/privat-vault-server';
