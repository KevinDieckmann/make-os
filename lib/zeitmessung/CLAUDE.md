# Bereichsregeln `lib/zeitmessung`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Zeit & Fokus (26.09. spät, nur lokal)
- **Modell:** `lib/zeitmessung/modell.ts` (rein, getestet): Zeit je Person, Tag und Schlüssel
  `space:bereich`, zwei Arten — `auto` (Anwesenheits-Ping alle 30 s, Differenz ≤ 90 s zählt)
  und `bewusst` (Fokus-Zähler). `bild(datei, heute)` liefert heute/7 Tage je Space und Bereich,
  Fokus-Tage (≥ 25 min bewusst), Blöcke. Bereich aus der Adresse: `lib/zeitmessung/bereich.ts`
  (Menüpunkte der Spaces + feste Namen home/heute/wachstum/system/zoe/inbox/kalender).
- **Speicher:** `lib/zeitmessung/speicher.ts`, Bestand `zeit`/`zeit--<person>`; Pings werden
  120 s gepuffert (keine Schreibung alle 30 s). Route `/api/state/zeit` (GET Bild, POST Fokus-Block).
  Der Ping in `components/os/Mitarbeit.tsx` schickt `pfad`, `suche`, `space`; verbucht wird in
  `app/api/state/anwesenheit/route.ts`.
- **Kopf (`components/os/Kopf.tsx`):** seit 08.10./10.10. Schalter Privat · Business, Suche, Glocke und der Fokus-Knopf (Abschnitt „Spaces Privat/Business“ › Kopf und „Fokus-Steuerung“);
  der Score und `WachstumsZahl` stehen nicht mehr im Kopf. Der laufende Fokus (Merker `make-fokus`, `lib/zeitmessung/fokus-laufend.ts`) wird über `components/os/zeit/fokus-beenden.ts` beendet. Ereignis `make-zeit-geaendert` frischt auf.
- **Säule `fz` „Fokus & Zeit“** in beiden Indizes: `lib/zeitmessung/kennzahlen.ts` (`FZ_SAEULE`,
  `fzKennzahlen(space)`, `fzMessen`). Gewicht 10 %, andere Säulen ×0,9 (Verhältnis bleibt; Tests
  prüfen das). Unter 1 h in 7 Tagen: Lücke, keine Note (`MIN_MESSUNG_SEK`). Die Zeit ist
  persönlich: `privatStand(haushalt, heute, zeit, person)` trägt die Person im Memo-Schlüssel,
  `bestandFuer(roh, scope, zeit)` im Business; Routen `/api/privat`, `/api/business` und
  `lib/performance.ts` laden `zeitBildFuer(person)`.
- Widget `zeit` in `components/os/flaeche/widgets.tsx` (Einstellung `space`; seit 27.09. spät `nach: einheit` + `zeitraum`/`wer`).
- **Zeit je Einheit (27.09. spät):** `FokusBlock` trägt optional `aufgabeId`/`einheit` (nur Business). Säuberung NUR über
  `zuordnungSaeubern` (`lib/zeitmessung/einheiten.ts`: Einheit der Aufgabe gewinnt, `sauberEinheit`, Privat/Gemeinsam verwirft);
  Auswertung dort rein (`zeitJeEinheit`, Tage nach Berliner Wandzeit, Einheit live aus der Aufgabe, Block-Wert = Rückfall).
  Wege: POST `/api/state/zeit` `fokus` (+ Zuordnung) / `zuordnen`; GET `/api/state/zeit/einheiten?zeitraum=woche|monat&stichtag=`
  (Haushalt je Person + gesamt, `merken` mit `zeitBloeckeStand()` im Schlüssel — `zeit` ist Memo-Rauschen). Laufender Fokus im
  Browser nur über `lib/zeitmessung/fokus-laufend.ts` (`fokusMerken`, `fokusFuerAufgabe`, Ereignis `make-fokus-geaendert`).
  Oberfläche `components/os/zeit/` (`ZuordnungWahl`, `ZeitJeEinheitKarte`, `FokusBloeckeKarte`); Tests `tests/zeit-einheiten.test.ts`.
- **Umbuchen Privat ↔ Business (27.09. spät):** POST `/api/state/zeit` `{ aktion: 'umbuchen', von, space }` — nur eigene Blöcke
  (`personStreng`, alle POST ohne Person 401; fremder Block 404, es wird nichts angelegt). `blockUmbuchen` (modell.ts) verschiebt die
  bewussten Sekunden im selben Tag auf den neuen Schlüssel; nach Privat fallen `aufgabeId`/`einheit` weg. Zeit je Einheit zählt nur
  Business-Blöcke — Privat-Zeit der anderen Person erscheint dort nie (Test `tests/zeit-route.test.ts`).
- **Mandat an Zielen und Zeit (28.09.):** Ziel, Meilenstein und `FokusBlock` tragen optional `mandatId`/`firmaId` (nur Business).
  Rein in `lib/planung/mandat.ts`: `bezugSaeubern` (nur Form, CRM-Kennung), `mandatKurzListe` (Einheit über `einheitAusBezug`,
  Monatshonorar netto), `mitMandatBezug` (Firma + Einheit aus dem Mandat; Mandat gewinnt vor Aufgabe/Wahl). Schreibwege Ziele,
  Meilensteine, `/api/state/zeit` leiten ab (`mandateFuerBezug` liest das CRM nur, wenn eine `mandatId` kommt). Chip
  `components/os/zeit/MandatWahl.tsx` (GET `/api/crm/mandat-wahl`, Haushalt des Inhabers); Zeit je Mandat `lib/zeitmessung/mandate.ts`
  + GET `/api/state/zeit/mandate` (Karte auf Fokus, „Zeit“ in der Mandatsakte, „≈ €/h“ nur grober Hinweis). Tote Bezüge: Verbindungsprüfung
  `ziel-/meilenstein-/zeit-mandat-tot` (`lib/crm/verbindungen-planung.ts`, reparierbar = Bezug entfernen) — bewusst keine Löschsperre.
  Tests `tests/mandat-bezug.test.ts`.
