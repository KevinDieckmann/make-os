# Rückweg — die EINE Datei, um zurückzukommen

Stand: 25.12.2026. Diese Datei ersetzt das Suchen in vielen Notizen. Sie sagt nur, **wohin** man zurück kann und **wie**.
Einzelheiten zum Ausrollen stehen weiter in DEPLOY.md und NOTFALL.md.

## 1. Nur das Aussehen zurück (ohne Code-Änderung)

Graphit ist seit 24.12. die Vorgabe (`CI_VORGABE` in `lib/make-one/ci.ts`). Zurück zum alten Bild genügt eine Zeile in der Umgebung:

| Wunsch | Zeile in `.env` / `.env.local` |
| --- | --- |
| Aurora (lila Welt, Stand bis 23.12.) | `MAKE_OS_CI=aurora` |
| Klar (Petrol, der Ur-Stand) | `MAKE_OS_CI=klar` |

Danach die App neu starten (`docker compose up -d` bzw. Vorschau neu starten). Daten bleiben unberührt — die Wahl ist nur Darstellung.

## 2. Code zurück auf einen Stand (Marken)

| Marke | Was sie ist |
| --- | --- |
| `vor-graphit-2412` | letzter Stand vor dem Graphit-Umbau der ganzen Software (Branch `manni`) |
| `vor-update-2312` | der Stand, der live läuft (online seit 23.12.) |

Ältere Marken `vor-update-*` bleiben als Geschichte stehen; gebraucht wird im Notfall nur die jüngste.

Zurück auf einen Stand (lokal, ohne etwas zu verlieren):

```bash
git switch -c rueckweg vor-graphit-2412
```

## 3. Live zurück (nur auf Kevins Wort)

Wie in NOTFALL.md › „Rückweg zum alten Stand nach einem Upload“: `main` auf die Marke `vor-update-2312` setzen, ausrollen. Vorher immer die Server-Sicherung
(`deploy/sicherung.sh`). Daten werden dabei nie zurückgedreht — Updates erweitern nur (Live-Daten-Regel in CLAUDE.md).

## 4. Was beim Zurückgehen bleibt

- Neue Bestände eines späteren Standes (z. B. `manni-autonomie-privat--*`/`manni-autonomie-business--*`) bleiben liegen und stören den alten Stand nicht.
- Format der Verschlüsselung: unverändert „kompatibel“ — der Rückweg ist offen.
