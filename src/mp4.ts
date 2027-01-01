// Junta o vídeo (H.264) e o som (AAC), já comprimidos pelo navegador, num arquivo MP4.
// O MP4 é uma árvore de "caixas": 4 bytes de tamanho, 4 de nome e o conteúdo.
// Roda dentro do worker (trabalhador.ts): não use nada da página aqui.

export interface Amostra {
  dados: Uint8Array<ArrayBuffer>;
  chave: boolean;
}
export interface VideoDoMp4 {
  largura: number;
  altura: number;
  fps: number;
  descricao: Uint8Array;
  amostras: Amostra[];
}
export interface SomDoMp4 {
  taxa: number;
  canais: number;
  bitrate: number;
  descricao: Uint8Array;
  amostras: Amostra[];
}
interface Pedaco {
  numero: number;
  quando: number;
  amostras: Amostra[];
  onde?: number;
}
interface Trilha {
  tipo: string;
  escala: number;
  passo: number;
  amostras: Amostra[];
  entrada: Uint8Array;
  pedacos?: Pedaco[];
}

export function criarMp4(video: VideoDoMp4, som: SomDoMp4 | null) {
  const juntar = (partes: Uint8Array[]) => {
    const tudo = new Uint8Array(partes.reduce((soma, p) => soma + p.length, 0));
    let onde = 0;
    for (const parte of partes) {
      tudo.set(parte, onde);
      onde += parte.length;
    }
    return tudo;
  };
  const u8 = (...v: number[]) => new Uint8Array(v);
  const u16 = (...v: number[]) => juntar(v.map(n => u8(n >> 8, n)));
  const u32 = (...v: number[]) => juntar(v.map(n => u8(n >>> 24, n >>> 16, n >>> 8, n)));
  const texto = (t: string) => u8(...Array.from(t, letra => letra.charCodeAt(0)));
  const zeros = (n: number) => new Uint8Array(n);
  const caixa = (nome: string, ...conteudo: Uint8Array[]): Uint8Array<ArrayBuffer> => {
    const corpo = juntar(conteudo);
    return juntar([u32(corpo.length + 8), texto(nome), corpo]);
  };
  const completa = (nome: string, marcas: number, ...conteudo: Uint8Array[]) => caixa(nome, u32(marcas), ...conteudo); // com versão e marcas
  const matriz = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

  // cada trilha conta o tempo na própria escala: 1000 por quadro, ou 1 por amostra de som
  const trilhas: Trilha[] = [
    {
      tipo: 'vide',
      escala: video.fps * 1000,
      passo: 1000,
      amostras: video.amostras,
      entrada: caixa(
        'avc1',
        zeros(6),
        u16(1),
        zeros(16),
        u16(video.largura, video.altura),
        u32(0x480000, 0x480000, 0),
        u16(1),
        zeros(32),
        u16(24, 0xffff),
        caixa('avcC', video.descricao),
      ),
    },
  ];
  if (som) {
    // o "esds" é a ficha do AAC, em blocos aninhados (número do bloco, tamanho, conteúdo)
    const bloco = (numero: number, ...conteudo: Uint8Array[]) => {
      const c = juntar(conteudo);
      return juntar([u8(numero, c.length), c]);
    };
    const esds = bloco(
      3,
      u16(1),
      u8(0),
      bloco(4, u8(0x40, 0x15, 0, 0, 0), u32(som.bitrate, som.bitrate), bloco(5, som.descricao)),
      bloco(6, u8(2)),
    );
    trilhas.push({
      tipo: 'soun',
      escala: som.taxa,
      passo: 1024,
      amostras: som.amostras,
      entrada: caixa(
        'mp4a',
        zeros(6),
        u16(1),
        zeros(8),
        u16(som.canais, 16, 0, 0),
        u32(som.taxa * 65536),
        completa('esds', 0, esds),
      ),
    });
  }

  // no arquivo, um segundo de vídeo e um de som se alternam, para tocar sem ir e voltar
  const pedacos: Pedaco[] = [];
  trilhas.forEach((trilha, numero) => {
    const porPedaco = Math.ceil(trilha.escala / trilha.passo);
    trilha.pedacos = [];
    for (let i = 0; i < trilha.amostras.length; i += porPedaco) {
      const pedaco: Pedaco = {
        numero,
        quando: (i * trilha.passo) / trilha.escala,
        amostras: trilha.amostras.slice(i, i + porPedaco),
      };
      trilha.pedacos!.push(pedaco);
      pedacos.push(pedaco);
    }
  });
  pedacos.sort((a, b) => a.quando - b.quando || a.numero - b.numero);

  const duracaoEmMs = Math.round(Math.max(...trilhas.map(t => (t.amostras.length * t.passo) / t.escala)) * 1000);

  function descreverTrilha(trilha: Trilha, numero: number) {
    const { tipo, escala, passo, amostras } = trilha;
    const total = amostras.length * passo;
    const ehVideo = tipo === 'vide';
    const tabelas = [
      completa('stsd', 0, u32(1), trilha.entrada),
      completa('stts', 0, u32(1, amostras.length, passo)),
      completa(
        'stsc',
        0,
        u32(trilha.pedacos!.length),
        ...trilha.pedacos!.map((p, i) => u32(i + 1, p.amostras.length, 1)),
      ),
      completa('stsz', 0, u32(0, amostras.length), ...amostras.map(a => u32(a.dados.length))),
      completa('stco', 0, u32(trilha.pedacos!.length), ...trilha.pedacos!.map(p => u32(p.onde!))),
    ];
    if (ehVideo) {
      // os quadros completos, por onde o player consegue pular
      const chaves = amostras.flatMap((a, i) => (a.chave ? [i + 1] : []));
      tabelas.push(completa('stss', 0, u32(chaves.length, ...chaves)));
    }
    return caixa(
      'trak',
      completa(
        'tkhd',
        3,
        u32(0, 0, numero + 1, 0, duracaoEmMs),
        zeros(8),
        u16(0, 0, ehVideo ? 0 : 0x100, 0),
        matriz,
        u32(ehVideo ? video.largura * 65536 : 0, ehVideo ? video.altura * 65536 : 0),
      ),
      caixa(
        'mdia',
        completa('mdhd', 0, u32(0, 0, escala, total), u16(0x55c4, 0)),
        completa('hdlr', 0, u32(0), texto(tipo), zeros(12), u8(0)),
        caixa(
          'minf',
          ehVideo ? completa('vmhd', 1, zeros(8)) : completa('smhd', 0, zeros(4)),
          caixa('dinf', completa('dref', 0, u32(1), completa('url ', 1))),
          caixa('stbl', ...tabelas),
        ),
      ),
    );
  }

  const descrever = () =>
    caixa(
      'moov',
      completa(
        'mvhd',
        0,
        u32(0, 0, 1000, duracaoEmMs, 0x10000),
        u16(0x100),
        zeros(10),
        matriz,
        zeros(24),
        u32(trilhas.length + 1),
      ),
      ...trilhas.map(descreverTrilha),
    );

  // a descrição vai na frente (o vídeo abre mais rápido) e diz onde cada pedaço começa:
  // como isso depende do tamanho dela, é montada duas vezes
  const tipoDoArquivo = caixa('ftyp', texto('isom'), u32(512), texto('isomiso2avc1mp41'));
  pedacos.forEach(p => {
    p.onde = 0;
  });
  let onde = tipoDoArquivo.length + descrever().length + 8;
  const dados: Uint8Array<ArrayBuffer>[] = [];
  for (const pedaco of pedacos) {
    pedaco.onde = onde;
    for (const amostra of pedaco.amostras) {
      dados.push(amostra.dados);
      onde += amostra.dados.length;
    }
  }
  const tamanhoDosDados = dados.reduce((soma, d) => soma + d.length, 8);
  return new Blob([tipoDoArquivo, descrever(), u32(tamanhoDosDados), texto('mdat'), ...dados], { type: 'video/mp4' });
}
