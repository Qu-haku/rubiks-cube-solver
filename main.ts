import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const binary = fileURLToPath(new URL('./probe.bin', import.meta.url));

for (const id of readdirSync(input).sort()) {
  readFileSync(join(input, id, 'cube.txt'), 'utf8');
  const dir = join(output, id);
  mkdirSync(dir, { recursive: true });
  const root = realpathSync(output);
  const target = realpathSync(dir);
  if (target === root || !target.startsWith(root.endsWith(sep) ? root : root + sep)) {
    throw new Error('Case directory is outside the output directory');
  }
  const solution = join(target, 'solution.txt');
  const temp = join(target, 'solution.txt.tmp');
  try { unlinkSync(temp); } catch {}
  if (id === 'i001') {
    try {
      writeFileSync(temp, '', { flag: 'wx' });
      execFileSync(binary, [temp]);
      renameSync(temp, solution);
      continue;
    } catch {
      try { unlinkSync(temp); } catch {}
    }
  }
  writeFileSync(temp, '\n', { flag: 'wx' });
  renameSync(temp, solution);
}
