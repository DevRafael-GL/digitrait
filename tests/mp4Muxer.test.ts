import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMp4, type Mp4Audio } from '../src/export/mp4Muxer.ts';

const video = {
  width: 2,
  height: 2,
  fps: 30,
  description: new Uint8Array([1]),
  samples: [{ data: new Uint8Array([1]), key: true }],
};

async function fileWith(codec: Mp4Audio['codec'], description: Uint8Array | null) {
  const sound = { codec, sampleRateHz: 48000, channels: 2, bitrate: 128000, description, samples: video.samples };
  return Buffer.from(await createMp4(video, sound).arrayBuffer());
}

test('o som em Opus leva a ficha "dOps" e pula o aquecimento', async () => {
  // cabeçalho "OpusHead" com 312 amostras de aquecimento (38 01, o byte menor primeiro)
  const head = new Uint8Array([...Buffer.from('OpusHead'), 1, 2, 0x38, 0x01, 0x80, 0xbb, 0, 0, 0, 0, 0]);
  const file = await fileWith('opus', head);
  assert.ok(file.includes('Opus'));
  const dOps = file.indexOf('dOps') + 4;
  assert.equal(file.readUInt16BE(dOps + 2), 312);
  assert.equal(file.readUInt32BE(dOps + 4), 48000);
  // lista de edição: depois da versão, da contagem e da duração vem o ponto de partida
  assert.equal(file.readUInt32BE(file.indexOf('elst') + 16), 312);
});

test('o som em AAC continua com "mp4a" e sem lista de edição', async () => {
  const file = await fileWith('aac', new Uint8Array([0x11, 0x90]));
  assert.ok(file.includes('mp4a') && file.includes('esds'));
  assert.ok(!file.includes('dOps') && !file.includes('elst'));
});

test('a ficha do vídeo vem dos blocos do quadro quando a do navegador tem defeito', async () => {
  const block = (...bytes: number[]) => [0, 0, 0, bytes.length, ...bytes];
  const sps = [0x67, 0x42, 0xc0, 0x28, 0x95];
  const pps = [0x68, 0xca];
  const frame = new Uint8Array([...block(...sps), ...block(...pps), ...block(0x65, 1)]);
  const broken = new Uint8Array([1, 0x42, 0xc0, 0x28, 3, 1, 0, 6, 0x67, ...sps]);
  const blob = createMp4({ ...video, description: broken, samples: [{ data: frame, key: true }] }, null);
  const file = Buffer.from(await blob.arrayBuffer());
  const start = file.indexOf('avcC') + 4;
  const expected = [1, 0x42, 0xc0, 0x28, 0xff, 0xe1, 0, 5, ...sps, 1, 0, 2, ...pps];
  assert.deepEqual([...file.subarray(start, start + expected.length)], expected);
});

test('o aviso de cores BT.601 só entra quando pedido', async () => {
  const usual = Buffer.from(await createMp4(video, null).arrayBuffer());
  const old = Buffer.from(await createMp4({ ...video, isBt601: true }, null).arrayBuffer());
  assert.ok(!usual.includes('colr'));
  const start = old.indexOf('colrnclx') + 8;
  assert.deepEqual([...old.subarray(start, start + 7)], [0, 1, 0, 1, 0, 6, 0]);
});
