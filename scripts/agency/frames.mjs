// Dev helper: node scripts/agency/frames.mjs <video.mp4> <tag> <sec> [<sec> ...]  -> small preview JPGs in the temp folder
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { FFMPEG } from './lib.mjs';
const [v, tag, ...ts] = process.argv.slice(2);
for (const t of ts) spawnSync(FFMPEG, ['-y', '-v', 'error', '-ss', t, '-i', v, '-frames:v', '1', '-vf', 'scale=480:-1', path.join(os.tmpdir(), `${tag}-${t}.jpg`)]);
console.log(os.tmpdir());
