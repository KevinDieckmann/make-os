#!/usr/bin/env bash
# ─── MAKE OS · Das Hirn hochladen — seit 03.12.2026 NUR noch als Business-Ausgabe ───────────────────────────────────
# Bis 03.12. lud dieses Skript den GANZEN Mac-Vault in ein Git-Repo, aus dem sich der Business-Server bedient — samt
# Privatem. Seit Brain v4 und Kevins Freigabe der drei Ausgaben (00. Fundament/Brain_Entwicklung/Bots_ans_Brain_2026-12-03.md)
# geht auf den Business-Server nur noch die Business-Ausgabe aus scripts/ausgaben.py, in ein EIGENES Repo.
# Dieses Skript bleibt als bekannter Aufruf und reicht an deploy/ausgabe-hochladen.sh weiter.
#
# Aufruf:  bash ~/Claude/Projects/MakeOS/deploy/vault-hochladen.sh [vault-ordner] [repo]
#   repo: zweites Argument oder MAKE_AUSGABE_REPO_BUSINESS (NICHT das alte Voll-Vault-Repo — dessen Verlauf enthält Privates)
set -euo pipefail
HIER="$(cd "$(dirname "$0")" && pwd)"
[ -n "${1:-}" ] && export MAKE_VAULT_DIR="$1"
exec bash "$HIER/ausgabe-hochladen.sh" business ${2:+"$2"}
