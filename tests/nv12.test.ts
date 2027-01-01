import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rgbaToNv12 } from '../src/export/nv12.ts';

const block = (r: number, g: number, b: number) =>
  new Uint8ClampedArray([r, g, b, 255].concat(...Array(3).fill([r, g, b, 255])));

test('converte preto, branco e vermelho pela fórmula BT.709', () => {
  const close = (rgb: [number, number, number], expected: number[]) => {
    const nv12 = rgbaToNv12(block(...rgb), 2, 2);
    assert.equal(nv12.length, 6); // 4 de brilho e 1 par de cor
    const got = [nv12[0], nv12[4], nv12[5]];
    got.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) <= 1, `${rgb}: ${got} ≠ ${expected}`));
  };
  close([0, 0, 0], [16, 128, 128]);
  close([255, 255, 255], [235, 128, 128]);
  close([255, 0, 0], [63, 102, 240]);
});
