#!/usr/bin/env node
// Erzeugt ein VAPID-Schlüsselpaar für Web-Push (einmal je Instanz) und gibt die zwei Zeilen für die `.env` aus.
// Die Werte gehören NUR in die Umgebung der Instanz (deploy/env.server.beispiel) — nie in den Code, nie ins Repo.
// Neue Schlüssel = alle Geräte müssen Push neu einschalten (die alten Abos gelten dann nicht mehr).
import { createECDH } from 'node:crypto';

const e = createECDH('prime256v1');
e.generateKeys();
console.log(`MAKE_OS_PUSH_PUBLIC=${e.getPublicKey().toString('base64url')}`);
const d = e.getPrivateKey();
console.log(`MAKE_OS_PUSH_PRIVATE=${Buffer.concat([Buffer.alloc(32 - d.length), d]).toString('base64url')}`);
