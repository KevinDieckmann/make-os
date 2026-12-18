# Vision Control — Bauauftrag (18.12.2026 abends)

Verbindlich für alle, die an diesem Umbau arbeiten. Der Auftrag des Inhabers in seinen Worten: „Ich will eigentlich nur darüber steuern und
mit ihm reden, und alles dahinter soll geschehen und aufgemacht werden.“ · „Jeder einzelne Schritt muss immer visualisiert werden.“ · „Manni
soll vollen Zugriff auf alles haben, auf alles, was wichtig ist.“ · „Oben ein Bereich, wo ich auf Privat oder Business tauschen kann … das
muss aber immer bewusst gewechselt werden.“ · „Die Welt soll real aussehen … höchstes Level … alles wenn möglich in 4K.“

Der Entwurf, an dem sich Aussehen und Ablauf orientieren: `prototype/vision-control/index.html` (läuft unter
http://127.0.0.1:3231/vision-control/index.html), Standbilder in `prototype/vision-control/standbilder/`, Plan `VISION_CONTROL_PLAN.md`.

## 0 · Regeln für alle Pakete

1. **Erst Bestand prüfen.** Vorhandenes erweitern, nichts doppelt bauen. Lies die `CLAUDE.md` des Bereichs, den du anfasst, und `lib/manni/CLAUDE.md`.
2. **Human-in-the-Loop bleibt.** Wirkung nach außen, auf Geld oder Löschen: nur als Karte im Freigabe-Stapel, Freigabe nur per Klick aus der
   eigenen Sitzung, nie über einen Kanal, nie nach fremdem Text ohne Klick. Interne Handgriffe im eigenen Gespräch (Notiz, Aktivität,
   Aufgabe, Ablauf-Schritt) dürfen direkt wirken, wenn der Vertrag `intern` ist und kein fremder Text im Gespräch war.
3. **Privat und Business nie mischen.** Vision Control hat ab jetzt zwei Modi. Der Modus ist der Bereich des Kopf-Schalters (`useSpace().wahl`,
   `?space=`). Jede Route filtert serverseitig; die Antwort enthält nur, was der Modus sehen darf. Neue Bestände liegen je Bereich getrennt
   (`…--<haushalt>--business|privat`) und stehen im Speicher-Register in genau einer Liste. Manni wechselt den Modus NIE selbst — nur der Mensch
   über den Schalter. Gesundheit geht nur über die Art.-9-Wege mit Einwilligung an ein Modell.
4. **Live-Daten:** nur additiv. Keine Bestände umschreiben oder umbenennen, keine Felder verwerfen. Neue Bestände → Register
   (`lib/crm/speicher-register.ts`), Löschfrist, Art. 15/17 und Konto-Export, Saat für die Update-Probe (`scripts/update-probe/saat-zusatz.mjs`).
5. **Werkzeuge nur mit Vertrag** (`lib/werkzeuge/einordnung.ts`) + Schema (`lib/manni/werkzeug-defs.ts` bzw. Teilquelle) + Register
   (`lib/manni/register.ts`) + Zuordnung (`lib/manni/werkzeug-wahl.ts`, ≤ 20 je Zug) + Listen in `tests/werkzeug-vertraege.test.ts` (`NEU_SEIT_V3`)
   und `tests/manni-rechte.test.ts`. Fehlschläge über `fehlschlag(klasse, satz)`. Schreiben nur über die offizielle Route des Fachbereichs
   (`lib/manni/innen.ts`), nie `updateJson` auf Fach-Bestände.
6. **Routen:** Eintrag in `lib/zugang/routen-register.ts`, Tor-Zeile zuerst, `jsonBegrenzt`, `bauPruefen` bei Schreibwegen, GET mit
   `export const dynamic = 'force-dynamic'`, `ROUTEN_BEREICH`/`?space=`-Filter, Wächtertest „Sicht X bekommt nichts aus Y“ und „fremder Haushalt 403“.
7. **Nichts Persönliches im Code:** keine Namen, Firmen, Beträge, Gesundheitsangaben; Beispiele erfunden und neutral. Nie still kürzen (413).
   Kennungen über `neueKennung`, „heute“ über `localDay()`.
8. **Oberfläche:** Bausteine aus `components/os/ui`, Token aus `lib/make-one/design.ts` (keine Farb-Literale in Seiten), Wege über `WEG`,
   jede neue Einstellung mit Erklärung (`lib/erklaerungen`), Ziele ≥ 44 px, „weniger Bewegung“ beachten, Rückfall ohne WebGL.
9. **Zusammenarbeit:** Mehrere Agenten ändern GLEICHZEITIG Dateien in diesem Worktree. Lies jede Datei unmittelbar vor dem Edit neu, ändere
   nur deine Zeilen, überschreibe nie ganze fremde Dateien. In Sammel-Dateien (Register, Listen, `index.ts` von Katalogen) nur EINE Zeile bzw.
   einen kleinen Block anhängen. Kein Commit, kein Push, kein `git stash/checkout/reset`, kein Dev-Server, kein `next build`.
   Tests gezielt: `export PATH=~/.local/node22/bin:$PATH; nice -n 10 npx vitest run --maxWorkers=2 <dateien>`. Kein volles `tsc` (macht der
   Koordinator) — höchstens gezielt über die Tests. Das KI-Guthaben ist leer: keine echten Modellläufe; teste über reine Funktionen und Routen.
10. **Bericht am Ende:** geänderte und neue Dateien, was es schon gab, was neu ist, „So testet ihr“ in Klicks, Testergebnisse, und ehrlich,
    was offen ist oder nur mit echtem Modell prüfbar wäre.

## 1 · Gemeinsame Bausteine (genau so benennen, damit alle Pakete zusammenpassen)

### 1.1 Ablauf-Kern — `lib/ablauf/` (Paket F1)
Ein Ablauf ist eine Liste von Schritten mit Zustand AUF DEM SERVER. Die Oberfläche zeichnet nur, was der Server sagt.
```ts
type AblaufZustand = 'laeuft' | 'wartet' | 'fertig' | 'abgebrochen';
type SchrittZustand = 'offen' | 'laeuft' | 'wartet_ja' | 'fertig' | 'uebersprungen' | 'fehler';
interface AblaufSchritt { id: string; titel: string; zusatz?: string; zustand: SchrittZustand; ziel?: { seite: string; kennung?: string }; vorschlagId?: string; }
interface Ablauf { id: string /* ab-<uuid> */; art: string; bereich: 'business' | 'privat'; person: string; titel: string; zustand: AblaufZustand;
  schritte: AblaufSchritt[]; stelle: number; daten: Record<string, unknown> /* nur Kennungen, Zahlen, kurze eigene Angaben — nie Text Dritter */;
  start: string; geaendert: string; ende?: string; }
```
- Bestand `ablaeufe--<haushalt>--business` bzw. `…--privat` (nie gemischt), EINE Schreibstelle `lib/ablauf/server.ts`
  (`ablaufStarten · ablaufSchritt · ablaufAbschliessen · ablaufAbbrechen`, Stand/409, höchstens 3 laufende je Person und Bereich).
- **Arten als Daten:** je Art EINE Datei `lib/ablauf/arten/<art>.ts` (`AblaufArt { art, bereich, titel, schritteFuer(start), weiter(ablauf, eingabe) }`),
  eingetragen mit EINER Zeile in `lib/ablauf/arten/index.ts`. Fach-Pakete legen ihre Arten dort an.
- Route `GET /api/manni/ablauf?space=` (laufende und zuletzt beendete Abläufe der Person im Modus) · `POST` (`starten · weiter · abbrechen`).
- Manni-Werkzeuge: `ablauf_starten { art, … }` · `ablauf_weiter { ablauf, aktion, … }` · `ablauf_lage` (lesen). Rechteklasse `intern`; Wirkungen der
  Schritte laufen über die bestehenden Wege (interne direkt, alles andere als Karte — der Schritt steht dann auf `wartet_ja` mit `vorschlagId`).
- Oberfläche liest über `useAblauf(space)` (Paket F3) und hört auf das Ereignis `make-mission-neu`.

### 1.2 Bühne mit Kennung (Paket F2)
`buehnenZiel` und `ansicht_zeigen` nehmen zusätzlich `kennung` und ein Ziel aus einem geprüften Katalog `BUEHNEN_DATENSATZ` (Art → Prüfer → `WEG`):
`kontakt · firma · deal · angebot · rechnung · mandat · aufgabe · projekt · termin · notiz · prozess · ziel …`. Der Server prüft Existenz, Sicht und Rechte
mit dem vorhandenen Leser des Bereichs und gibt nur dann die Adresse zurück. Die Bühnen-Fassung einer Seite (`?fenster=1`) zeigt nur Inhalt.

### 1.3 Modus Privat / Business (Paket F4)
Vision Control (`/os/manni`) gibt es in beiden Modi. Schalter oben; Wechsel nur per Klick des Menschen, mit sichtbarem Stimmungswechsel und
eigener Gesprächsliste je Modus. Routen von Vision Control liefern je Modus nur dessen Inhalte. Privat hat eigene Instrumente
(Privat-Score, Erholung nur mit eigener Einwilligung, Familie, Haushalt, Routinen).

### 1.4 Die neue Hülle (Pakete F3a/F3b)
Erde (eigenes WebGL, keine neue Abhängigkeit; Bilder der NASA gemeinfrei, Quelle in `prototype/vision-control/erde/QUELLE.md`), Licht-Manni
(Shader aus `prototype/vision-control/licht.js`), Aufteilung links Gespräch · Mitte Bühne · darunter Schritt-Leiste · rechts „Wartet auf dich“ und „Läuft“.

## 2 · Pakete

| Kürzel | Paket | hängt ab von |
|---|---|---|
| F1 | Ablauf-Kern + erste Art „Power Hour“ (Server) | – |
| F2 | Bühne mit Kennung + Bühnen-Fassung der Seiten (`?fenster=1`) | – |
| F3a | Erde als Komponente (WebGL, Orte, Bögen, Kamerafahrt) | – |
| F4 | Modus Privat/Business in Vision Control (Server, Regeln, Tests) | – |
| F3b | Neue Hülle in Vision Control (Layout, Licht-Manni, Schritt-Leiste, Schalter, Start) | F1 F2 F3a F4 |
| A1 | Vertrieb komplett: Power Hour im Gespräch, Follow-up-, Qualifizierungs-Runde, Pipeline | F1 F2 |
| A2 | Finanzen Business: Liquidität, Rechnungs- und Forderungs-Lauf, Monatsabschluss | F1 F2 |
| A3 | Marketing, Netzwerken, Events | F1 F2 |
| A4 | Produkte, Mandate, Fulfillment, Prozesse | F1 F2 |
| A5a | Kalender und Planung: Termine lesen/vorbereiten/verknüpfen, Woche planen als Ablauf, Ziele, Meilensteine, Routinen, Kapazität | F1 F2 |
| A5b | Heute, Aufgaben und Projekte, Inbox (Mail und WhatsApp): Top 3, Briefing, Projekt-Struktur, Inbox-Durchgang als Ablauf | F1 F2 |
| A6 | Unternehmen, Brain, Agenten und Freigaben | F1 F2 |
| A7 | Privat: Gesundheit, Routinen, Sport, Ernährung · Familie · Haushalt und Privat-Finanzen · Journal | F1 F2 F4 |
| D1 | Software angleichen: Token und gemeinsame Bausteine im neuen Stil | F3b |
| D2 | Vertriebs-Seiten im neuen Stil (Power Hour, Akte, Deals, Angebote) | D1 |
| B1 | Morgen-Briefing über der Welt | F3a F3b |
| P | Prüf-Schleifen: unabhängige Gegenprüfung je Paket, Gesamtlauf, Vorschau, Durchklicken | alle |

Je Fach-Paket (A1–A7) dieselben vier Dinge: **lesen** (was fehlt Manni an Daten?), **tun** (welche Handgriffe der Seite kann Manni noch nicht?),
**öffnen** (welche Datensätze kommen auf die Bühne?), **führen** (welche Abläufe des Bereichs werden zu einer Ablauf-Art?).

## 3 · Bestandsaufnahme je Bereich

Was Manni je Bereich heute lesen, tun, öffnen und führen kann — und was fehlt — steht in `VISION_CONTROL_BESTAND.md` (Bereiche 1–15, die
Querschnitts-Fragen zur Bühnen-Fassung, zu vorhandenen Ablauf-Formaten und zu den Design-Hebeln, und die 15 größten Lücken). Jedes
Fach-Paket schließt die Lücken SEINES Bereichs aus dieser Liste. Für den Vertrieb gilt zusätzlich der Abschnitt „Sales / Power Hour“ in
`VISION_CONTROL_PLAN.md`.

## 4 · Stand nach Welle A (für alle Fach-Pakete verbindlich)

- **Ablauf-Kern ist da:** `lib/ablauf/` (Regeln in `lib/ablauf/CLAUDE.md` — zuerst lesen), Route `/api/manni/ablauf`, Werkzeuge `ablauf_starten ·
  ablauf_weiter · ablauf_lage` (`lib/manni/ablauf-werkzeuge.ts`), erste Art `lib/ablauf/arten/power-hour.ts` als Vorbild. Eine neue Art = EINE Datei
  unter `lib/ablauf/arten/` + EINE Zeile in `arten/index.ts`. Braucht deine Art eigene Felder in `ablauf_weiter`, ergänze sie ADDITIV im Schema
  (Datei unmittelbar vorher neu lesen; andere Pakete tun dasselbe) und prüfe sie in deiner Art.
- **Der Bestand eines Ablaufs trägt nie Namen oder Text Dritter** — nur Kennungen, Kategorien, Zahlen. Namen entstehen beim Lesen für die Oberfläche
  (`anzeige` der Art, mit der Sicht-Prüfung des Bereichs).
- **Damit Manni einen Ablauf im Gespräch führen kann, ohne dass jeder Schritt zur Karte wird:** Die Antworten der Ablauf-Werkzeuge an das Modell
  enthalten nur selbst gerechnete Angaben (Kennung, Kategorie, Zustand, Fälligkeit, Zahlen, feste Texte des Systems) und KEINEN Text Dritter
  (keine Namen aus Formularen, keine Notizen, keine Mail-Inhalte). Dann gilt das Gespräch nicht als „fremd gelesen“, und interne Schritte wirken
  direkt. Die Namen und Inhalte sieht der Mensch auf der Bühne. Will Manni Inhalte lesen, nimmt er das Lese-Werkzeug des Bereichs — ab dann
  werden Schritte zu Karten (das ist gewollt).
- **Wirkung eines Schritts:** intern (eigene Notiz, Aktivität, Aufgabe, Haken, Status) direkt über die offizielle Route; alles mit Außenwirkung,
  Geld oder Löschen als Karte — der Schritt steht dann auf `wartet_ja` mit `vorschlagId`.
- **Modus:** `lib/manni/modus.ts` ist die EINE Regel (was je Modus erlaubt ist). Eine neue Werkzeug-Gruppe/ein neuer Bereich in
  `lib/manni/werkzeug-wahl.ts` muss dort dem richtigen Modus zugeordnet sein (Business, Privat oder beide), sonst bietet Vision Control ihn nicht an.
- **Bühne mit Kennung:** `lib/manni/buehne-datensatz.ts` (+ `-server.ts`) ist der Katalog der Datensatz-Arten. Fehlt die Art deines Bereichs,
  ergänze sie dort mit Prüfer über den vorhandenen Leser (Sicht, Haushalt, „nur ich“, Art. 18) und einem Test.
