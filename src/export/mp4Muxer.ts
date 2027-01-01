// Junta o vídeo (H.264) e o som (AAC ou Opus), já comprimidos pelo navegador, num arquivo MP4.
// O MP4 é uma árvore de "caixas": 4 bytes de tamanho, 4 de nome e o conteúdo.
// Roda dentro do worker (videoWorker.ts): não use nada da página aqui.

export interface EncodedSample {
  data: Uint8Array<ArrayBuffer>;
  key: boolean;
}
export interface Mp4Video {
  width: number;
  height: number;
  fps: number;
  description: Uint8Array;
  samples: EncodedSample[];
}
export interface Mp4Audio {
  codec: 'aac' | 'opus';
  sampleRateHz: number;
  channels: number;
  bitrate: number;
  description: Uint8Array | null; // a ficha que o compressor devolve (no Opus, o cabeçalho "OpusHead")
  samples: EncodedSample[];
}
interface Chunk {
  value: number;
  when: number;
  samples: EncodedSample[];
  where?: number;
}
interface Track {
  type: string;
  scale: number;
  step: number;
  samples: EncodedSample[];
  entrance: Uint8Array;
  skip?: number; // amostras do começo que o player não deve tocar
  chunks?: Chunk[];
}

// A "avcC" diz ao player como decodificar o vídeo: leva os blocos SPS e PPS do H.264. O Firefox
// pode entregar essa ficha com um byte repetido, e o leitor do Windows recusa o arquivo. Quando o
// primeiro quadro traz os mesmos blocos (caso do Firefox), a ficha é montada a partir deles
export function videoDescription({ description, samples }: Pick<Mp4Video, 'description' | 'samples'>) {
  const frame = samples[0].data;
  const blocks = new Map<number, Uint8Array>();
  // cada bloco do quadro vem depois do próprio tamanho, em 4 bytes; o tipo está no primeiro byte
  for (let at = 0; at + 4 < frame.length;) {
    const size = new DataView(frame.buffer, frame.byteOffset + at).getUint32(0);
    const block = frame.subarray(at + 4, at + 4 + size);
    blocks.set(block[0] & 31, block);
    at += 4 + size;
  }
  const sps = blocks.get(7);
  const pps = blocks.get(8);
  if (!sps || !pps) return description;
  // o perfil High (100) termina com o formato de cor: 4:2:0, 8 bits, sem bloco extra
  const highProfile = sps[1] === 100 ? [0xfd, 0xf8, 0xf8, 0] : [];
  const start = [1, ...sps.subarray(1, 4), 0xff, 0xe1];
  return new Uint8Array([...start, 0, sps.length, ...sps, 1, 0, pps.length, ...pps, ...highProfile]);
}

export function createMp4(video: Mp4Video, sound: Mp4Audio | null) {
  const join = (parts: Uint8Array[]) => {
    const everything = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
    let where = 0;
    for (const part of parts) {
      everything.set(part, where);
      where += part.length;
    }
    return everything;
  };
  const u8 = (...v: number[]) => new Uint8Array(v);
  const u16 = (...v: number[]) => join(v.map(n => u8(n >> 8, n)));
  const u32 = (...v: number[]) => join(v.map(n => u8(n >>> 24, n >>> 16, n >>> 8, n)));
  const text = (t: string) => u8(...Array.from(t, letter => letter.charCodeAt(0)));
  const zeros = (n: number) => new Uint8Array(n);
  const box = (name: string, ...content: Uint8Array[]): Uint8Array<ArrayBuffer> => {
    const body = join(content);
    return join([u32(body.length + 8), text(name), body]);
  };
  const isComplete = (name: string, marks: number, ...content: Uint8Array[]) => box(name, u32(marks), ...content); // com versão e marcas
  const matrix = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

  // cada trilha conta o tempo na própria escala: 1000 por quadro, ou 1 por amostra de som
  const tracks: Track[] = [
    {
      type: 'vide',
      scale: video.fps * 1000,
      step: 1000,
      samples: video.samples,
      entrance: box(
        'avc1',
        zeros(6),
        u16(1),
        zeros(16),
        u16(video.width, video.height),
        u32(0x480000, 0x480000, 0),
        u16(1),
        zeros(32),
        u16(24, 0xffff),
        box('avcC', videoDescription(video)),
      ),
    },
  ];
  // a ficha do AAC
  function aacEntry(sound: Mp4Audio) {
    // o "esds" é a ficha do AAC, em blocos aninhados (número do bloco, tamanho, conteúdo)
    const block = (value: number, ...content: Uint8Array[]) => {
      const c = join(content);
      return join([u8(value, c.length), c]);
    };
    const esds = block(
      3,
      u16(1),
      u8(0),
      block(4, u8(0x40, 0x15, 0, 0, 0), u32(sound.bitrate, sound.bitrate), block(5, sound.description!)),
      block(6, u8(2)),
    );
    return soundEntry('mp4a', sound, isComplete('esds', 0, esds));
  }

  // os campos que toda trilha de som tem, seguidos da ficha do formato
  function soundEntry(name: string, { channels, sampleRateHz }: Mp4Audio, details: Uint8Array) {
    return box(name, zeros(6), u16(1), zeros(8), u16(channels, 16, 0, 0), u32(sampleRateHz * 65536), details);
  }

  if (sound) {
    const isOpus = sound.codec === 'opus';
    // o OpusHead guarda os números com o byte menor primeiro; o MP4, com o maior
    const preSkip = isOpus && sound.description ? sound.description[10] | (sound.description[11] << 8) : 312;
    tracks.push({
      type: 'soun',
      scale: sound.sampleRateHz,
      step: isOpus ? 960 : 1024, // amostras por pacote: 20 ms no Opus
      skip: isOpus ? preSkip : 0,
      samples: sound.samples,
      entrance: isOpus
        ? soundEntry(
            'Opus',
            sound,
            box('dOps', u8(0, sound.channels), u16(preSkip), u32(sound.sampleRateHz), u16(0), u8(0)),
          )
        : aacEntry(sound),
    });
  }

  // no arquivo, um segundo de vídeo e um de som se alternam, para tocar sem ir e voltar
  const chunks: Chunk[] = [];
  tracks.forEach((track, value) => {
    const perChunk = Math.ceil(track.scale / track.step);
    track.chunks = [];
    for (let i = 0; i < track.samples.length; i += perChunk) {
      const chunk: Chunk = {
        value,
        when: (i * track.step) / track.scale,
        samples: track.samples.slice(i, i + perChunk),
      };
      track.chunks!.push(chunk);
      chunks.push(chunk);
    }
  });
  chunks.sort((a, b) => a.when - b.when || a.value - b.value);

  // a duração não conta o aquecimento, que o player não toca
  const millis = (t: Track) => Math.round(((t.samples.length * t.step - (t.skip ?? 0)) / t.scale) * 1000);
  const durationInMs = Math.max(...tracks.map(millis));

  function describeTrack(track: Track, value: number) {
    const { type, scale, step, samples } = track;
    const total = samples.length * step;
    const isVideo = type === 'vide';
    const tables = [
      isComplete('stsd', 0, u32(1), track.entrance),
      isComplete('stts', 0, u32(1, samples.length, step)),
      isComplete('stsc', 0, u32(track.chunks!.length), ...track.chunks!.map((p, i) => u32(i + 1, p.samples.length, 1))),
      isComplete('stsz', 0, u32(0, samples.length), ...samples.map(a => u32(a.data.length))),
      isComplete('stco', 0, u32(track.chunks!.length), ...track.chunks!.map(p => u32(p.where!))),
    ];
    if (track.skip) {
      // grupo "roll": ao pular para um ponto, decodificar antes 4 pacotes (80 ms), como o Opus pede
      tables.push(
        box('sgpd', u32(0x1000000), text('roll'), u32(2, 1), u16(0xfffc)), // versão 1; -4 pacotes
        box('sbgp', u32(0), text('roll'), u32(1, samples.length, 1)),
      );
    }
    if (isVideo) {
      // os quadros completos, por onde o player consegue pular
      const keys = samples.flatMap((a, i) => (a.key ? [i + 1] : []));
      tables.push(isComplete('stss', 0, u32(keys.length, ...keys)));
    }
    return box(
      'trak',
      isComplete(
        'tkhd',
        3,
        u32(0, 0, value + 1, 0, track.skip ? millis(track) : durationInMs),
        zeros(8),
        u16(0, 0, isVideo ? 0 : 0x100, 0),
        matrix,
        u32(isVideo ? video.width * 65536 : 0, isVideo ? video.height * 65536 : 0),
      ),
      // o Opus começa com um trecho de aquecimento: a lista de edição manda pular
      ...(track.skip ? [box('edts', isComplete('elst', 0, u32(1, millis(track), track.skip, 0x10000)))] : []),
      box(
        'mdia',
        isComplete('mdhd', 0, u32(0, 0, scale, total), u16(0x55c4, 0)),
        isComplete('hdlr', 0, u32(0), text(type), zeros(12), u8(0)),
        box(
          'minf',
          isVideo ? isComplete('vmhd', 1, zeros(8)) : isComplete('smhd', 0, zeros(4)),
          box('dinf', isComplete('dref', 0, u32(1), isComplete('url ', 1))),
          box('stbl', ...tables),
        ),
      ),
    );
  }

  const describe = () =>
    box(
      'moov',
      isComplete(
        'mvhd',
        0,
        u32(0, 0, 1000, durationInMs, 0x10000),
        u16(0x100),
        zeros(10),
        matrix,
        zeros(24),
        u32(tracks.length + 1),
      ),
      ...tracks.map(describeTrack),
    );

  // a descrição vai na frente (o vídeo abre mais rápido) e diz onde cada pedaço começa:
  // como isso depende do tamanho dela, é montada duas vezes
  const fileType = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41'));
  chunks.forEach(p => {
    p.where = 0;
  });
  let where = fileType.length + describe().length + 8;
  const data: Uint8Array<ArrayBuffer>[] = [];
  for (const chunk of chunks) {
    chunk.where = where;
    for (const sample of chunk.samples) {
      data.push(sample.data);
      where += sample.data.length;
    }
  }
  const dataSize = data.reduce((sum, d) => sum + d.length, 8);
  return new Blob([fileType, describe(), u32(dataSize), text('mdat'), ...data], { type: 'video/mp4' });
}
