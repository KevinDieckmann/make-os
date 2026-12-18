// ─── Spracherkennung auf dem eigenen Server (30.11. für „Reden“, seit 14.12. neutral — auch für Manni) ─────────────────────────────────────
// Ton verlässt den Server nie: ffmpeg + whisper.cpp laufen HIER (lib/social/werkstatt/werkzeuge.ts), je Stück ein eigener Arbeitsordner (0700),
// der danach IMMER gelöscht wird — der Ton liegt nur Sekunden im Temp-Ordner, nie im Datenordner, nie in einer Sicherung. Was mit dem Text
// geschieht, entscheidet der Aufrufer (Reden: Abschrift auf Zeit; Manni: nur die Antwort, nichts gespeichert).
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ausfuehren, ffmpegPfad, imArbeitsordner, werkstattThreads, werkzeugStand, whisperModell, whisperPfad } from '@/lib/social/werkstatt/werkzeuge';

/** Ist Zuhören auf dieser Instanz möglich (ffmpeg, whisper.cpp und Modell da)? */
export async function zuhoerenMoeglich(): Promise<boolean> {
  const w = await werkzeugStand();
  return w.ffmpeg && w.whisper;
}

/** Ein Stück Ton → Text. Der Ton liegt nur im Arbeitsordner, der danach gelöscht wird. */
export async function tonAbschreiben(ton: Uint8Array): Promise<{ ok: true; text: string } | { ok: false; fehler: string }> {
  return imArbeitsordner(async ordner => {
    const ein = path.join(ordner, 'ton.bin'), wav = path.join(ordner, 'ton.wav'), aus = path.join(ordner, 'text');
    await fs.writeFile(ein, ton, { mode: 0o600 });
    const x = await ausfuehren(ffmpegPfad(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', ein, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav], { zeitMs: 60_000, ordner });
    await fs.rm(ein, { force: true });
    if (!x.ok) return { ok: false as const, fehler: 'Der Ton ließ sich nicht lesen.' };
    const y = await ausfuehren(whisperPfad(), ['-m', whisperModell(), '-f', wav, '-l', 'de', '-otxt', '-of', aus, '-t', String(werkstattThreads()), '-np'], { zeitMs: 5 * 60_000, ordner });
    await fs.rm(wav, { force: true });
    if (!y.ok) return { ok: false as const, fehler: y.zeitUeber ? 'Die Spracherkennung brauchte zu lange.' : 'Die Spracherkennung brach ab.' };
    const text = (await fs.readFile(`${aus}.txt`, 'utf8').catch(() => '')).replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
    return { ok: true as const, text };
  });
}
