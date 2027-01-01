// Junta o vídeo (H.264) e o som (AAC), já comprimidos pelo navegador, num arquivo MP4.
// O MP4 é uma árvore de "caixas": 4 bytes de tamanho, 4 de nome e o conteúdo.
// Roda dentro do worker (trabalhador.ts): não use nada da página aqui.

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
  sampleRateHz: number;
  channels: number;
  bitrate: number;
  description: Uint8Array;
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
  chunks?: Chunk[];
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
        box('avcC', video.description),
      ),
    },
  ];
  if (sound) {
    // o "esds" é a ficha do AAC, em blocos aninhados (número do bloco, tamanho, conteúdo)
    const block = (value: number, ...content: Uint8Array[]) => {
      const c = join(content);
      return join([u8(value, c.length), c]);
    };
    const esds = block(
      3,
      u16(1),
      u8(0),
      block(4, u8(0x40, 0x15, 0, 0, 0), u32(sound.bitrate, sound.bitrate), block(5, sound.description)),
      block(6, u8(2)),
    );
    tracks.push({
      type: 'soun',
      scale: sound.sampleRateHz,
      step: 1024,
      samples: sound.samples,
      entrance: box(
        'mp4a',
        zeros(6),
        u16(1),
        zeros(8),
        u16(sound.channels, 16, 0, 0),
        u32(sound.sampleRateHz * 65536),
        isComplete('esds', 0, esds),
      ),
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

  const durationInMs = Math.round(Math.max(...tracks.map(t => (t.samples.length * t.step) / t.scale)) * 1000);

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
        u32(0, 0, value + 1, 0, durationInMs),
        zeros(8),
        u16(0, 0, isVideo ? 0 : 0x100, 0),
        matrix,
        u32(isVideo ? video.width * 65536 : 0, isVideo ? video.height * 65536 : 0),
      ),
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
