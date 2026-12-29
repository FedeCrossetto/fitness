import { describe, expect, it } from 'vitest';
import { clip3dAssets } from './exercise3d';

function clip(header: object): Uint8Array {
  const json = JSON.stringify(header);
  const start = Math.ceil((8 + json.length) / 16) * 16;
  const bytes = new Uint8Array(start + 16).fill(32, 8, start);
  new DataView(bytes.buffer).setUint32(4, start, true);
  for (let i = 0; i < json.length; i += 1) bytes[8 + i] = json.charCodeAt(i);
  return bytes;
}

describe('clip3dAssets', () => {
  it('sin equipamiento pide solo el cuerpo', () => {
    expect(clip3dAssets(clip({ rig: 'body-palm-male' }))).toEqual(['rigs/body-palm-male.json', 'rigs/body-palm-male.bin']);
  });

  it('suma cada equipo una sola vez', () => {
    const paths = clip3dAssets(clip({ rig: 'body-grip-male', prop: 'bar', stationary: 'bench', pieces: [['plate', 0, 0], ['plate', 1, 0]], rigid: ['lever'] }));
    expect(paths.filter((path) => path.endsWith('.bin'))).toEqual([
      'rigs/body-grip-male.bin', 'equipment/bar.bin', 'equipment/bench.bin', 'equipment/plate.bin', 'equipment/lever.bin',
    ]);
  });
});
