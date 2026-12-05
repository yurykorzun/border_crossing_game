import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ART } from '../../src/ui/art/pictures';

// Every picture in public/art/ can be made again (tools/art/generate.sh), so each one needs
// its recipe in scenes.json, and the sizes the page reserves (src/ui/art/pictures.ts) must be
// the files' own. The weight limits keep the offline download small (6j7.2).

const ROOT = join(import.meta.dirname, '..', '..');
const DIR = join(ROOT, 'public', 'art');
const json = JSON.parse(readFileSync(join(import.meta.dirname, 'scenes.json'), 'utf8')) as {
  style: string;
  scenes: Record<string, { model: string; prompt: string; width: number; height: number; seed: number; source?: string; out: { width: number; height: number } }>;
};
const files = readdirSync(DIR).filter((f) => f.endsWith('.webp')).sort();

/** Width and height from a WebP header: lossy (VP8), lossless (VP8L) or extended (VP8X). */
export function webpSize(buf: Buffer): [number, number] {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') throw new Error('not a WebP');
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
  if (chunk === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  throw new Error(`unknown WebP chunk ${chunk}`);
}

describe('public/art', () => {
  it('holds the pictures', () => {
    expect(files.length).toBeGreaterThan(0);
    expect(readdirSync(DIR).filter((f) => !f.endsWith('.webp'))).toEqual([]);
  });

  it.each(files)('%s has a scenes.json entry with prompt, size and seed, matching the file', (file) => {
    const name = file.replace(/\.webp$/, '');
    const scene = json.scenes[name];
    expect(scene, `${file} has no entry in tools/art/scenes.json`).toBeDefined();
    expect(scene.prompt.length).toBeGreaterThan(20);
    expect(Number.isInteger(scene.width) && Number.isInteger(scene.height) && Number.isInteger(scene.seed)).toBe(true);
    expect(['flux3', 'qwen-edit']).toContain(scene.model);
    if (scene.model === 'qwen-edit') expect(json.scenes[scene.source ?? '']).toBeDefined();
    const size = webpSize(readFileSync(join(DIR, file)));
    expect(size, `${file} size against scenes.json out`).toEqual([scene.out.width, scene.out.height]);
    // menu.webp and menu-wide.webp are the start menu's own <picture> (6j7.1, 9xq.2); every other picture is a scene.
    if (name !== 'menu' && name !== 'menu-wide') expect(ART[name as keyof typeof ART], `${file} in src/ui/art/pictures.ts`).toEqual(size);
  });

  it('every scene the game draws has its file', () => {
    expect(Object.keys(ART).map((n) => `${n}.webp`).filter((f) => !files.includes(f))).toEqual([]);
  });

  it('weighs at most 2500 kB in all, and no file is over 220 kB', () => {
    const sizes = files.map((f) => statSync(join(DIR, f)).size);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(2500 * 1024);
    for (const [i, size] of sizes.entries()) expect(size, files[i]).toBeLessThanOrEqual(220 * 1024);
  });
});

describe('webpSize', () => {
  it('reads a lossy, a lossless and an extended header', () => {
    const riff = (chunk: string, body: number[]) => Buffer.from([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBP'), ...Buffer.from(chunk), ...body]);
    // VP8: 4 size bytes, 3 frame tag bytes, 3 start code bytes, then 14-bit width and height.
    expect(webpSize(riff('VP8 ', [0, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a, 0x38, 0x04, 0x01, 0x02]))).toEqual([1080, 513]);
    // VP8L: 4 size bytes, the 0x2f signature, then width-1 and height-1 in 14 bits each.
    const bits = (720 - 1) | ((795 - 1) << 14);
    expect(webpSize(riff('VP8L', [0, 0, 0, 0, 0x2f, bits & 0xff, (bits >> 8) & 0xff, (bits >> 16) & 0xff, (bits >> 24) & 0xff]))).toEqual([720, 795]);
    // VP8X: 4 size bytes, 4 flag bytes, then width-1 and height-1 in 24 bits each.
    expect(webpSize(riff('VP8X', [0, 0, 0, 0, 0, 0, 0, 0, 0x37, 0x04, 0x00, 0x05, 0x02, 0x00]))).toEqual([1080, 518]);
  });
});
