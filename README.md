# Digitrait

Transforma uma foto em um retrato animado feito de milhares de dígitos, direto no navegador.
Feito com HTML, CSS, TypeScript e WebGL 2, **sem bibliotecas** no app (Vite, TypeScript, ESLint e Prettier são usados só para desenvolver e publicar).

## Como usar

1. Abra https://devrafael-gl.github.io/digitrait/
2. Escolha uma foto, ou arraste uma para a página.

A foto é processada no seu computador e não é enviada a lugar nenhum.

| Ação | O que faz |
|---|---|
| Tela cheia (⛶) | O retrato ocupa a janela toda, sem o menu; **✕** ou Esc volta |
| Enquadrar a foto | Move e redimensiona a foto dentro do retrato; com a seção aberta, arraste e role sobre ele |
| Desenhar com: Pixels | Sem caracteres: cada ponto é um pixel da foto (até 2 milhões) e recebe as animações |
| Detalhe | Quantidade de números por linha, até 720 (480 em telas de toque) |
| Brilho | Clareia o retrato, principalmente as sombras |
| Contraste | Separa mais (ou menos) as luzes das sombras |
| Granulado | Grão fino de filme por cima da imagem pronta, como nos editores de foto |
| Nitidez | Realça contornos da foto, como olhos e boca |
| Mural (**Juntar várias fotos** ou **Adicionar fotos**) | Várias fotos para arrastar, redimensionar e sobrepor, em 4:5, 9:16, quadrado, 16:9 ou no formato da primeira; as bordas "grudam" no alinhamento (Alt solta), arrastar as miniaturas muda a ordem (com a grade, as fotos trocam de lugar) e **Organizar em grade** deixa todas iguais. O botão **Editar foto** (ou duplo clique) edita a foto escolhida: recorte, girar, endireitar, espelhar, cantos arredondados, borda colorida, bordas esfumadas, tamanho, brilho, contraste, saturação e temperatura. **Gerar retrato** transforma o conjunto em números |
| Desenhar com | Números, 0 e 1, letras, símbolos, ASCII (o caractere segue o brilho) ou o seu próprio texto |
| Mensagem escondida | Frase escrita dentro do retrato; **Revelar** aproxima e a destaca. O botão **⌖** escolhe o local com um clique |
| Temas | Um toque define todo o visual (cor, caracteres, animações, detalhe, brilho, contraste, nitidez e fundo): Clássico, Terminal, Cinema, Oceano, Retrô ou Rosé |
| Entrada | Nenhuma (o retrato já aparece formado), redemoinho (padrão), chuva, explosão, espiral, onda, das luzes, digitação, blocos, encontro (cada metade vem de um lado) ou decodificação (os caracteres giram até travar) |
| Cor | Cores da foto (padrão), rosado, sépia, verde terminal, âmbar, azul gelo ou preto e branco |
| Fundo colorido | Preenche o preto entre os números com a cor da foto |
| Esconder os caracteres | Com o fundo colorido, deixa só os quadradinhos de cor |
| Movimento | Nenhum, bandeira, água, respirar, reflexo, relevo 3D, crista, chuva de código ou cintilar (os dois últimos e a decodificação não existem no modo Pixels) |
| Reagir ao mouse | Os números se afastam do cursor e voltam; ligado, mostra os ajustes |
| Cortar a música | Escolhe o início e o fim do trecho que toca e vai para o vídeo; o arquivo não é alterado |
| Aba Música | Mostra o arquivo escolhido, permite tocar, pausar ou remover e reúne os ajustes de som |
| Escolher música | Aceita áudio ou vídeo (do vídeo, só o som). O retrato reage ao som em três estilos: Pulso, Equalizador ou Anéis (a foto num círculo com a borda dançando; o tamanho do círculo é ajustável; com o movimento Água, ondas no ritmo saem dele) |
| Alcance e força do mouse | Tamanho e intensidade do efeito |
| Rolar sobre o retrato | Aproxima e afasta na direção do cursor |
| Arrastar | Move o retrato ampliado |
| Clicar no retrato | Aproxima a câmera; outro clique volta |
| Baixar | Um só botão: escolha Imagem, Vídeo, GIF ou Texto e aparecem as opções do formato |
| Qualidade da imagem | Tamanho do PNG: padrão, média ou alta |
| Copiar texto | Retrato em ASCII para colar num chat (largura para celular, Discord ou grande) |
| Baixar PNG | Imagem parada, na qualidade escolhida |
| Baixar GIF | Gera um GIF da animação desde o início, com 4 s de movimento depois de formado; com a música tocando, o retrato reage a ela, sem som (400 px de largura; imagens deitadas saem mais largas, até 960 px) |
| Baixar vídeo | Gera um MP4 (1080, 1440 ou 2160 px no lado menor, conforme a **Qualidade do vídeo**) em segundo plano, com barra de progresso, sem travar o uso. Com a música tocando, ela vai junto (15 s, 30 s, 1 min ou o trecho inteiro). Em navegadores sem esse recurso, grava a animação da tela |

## Navegadores testados

Testado no Windows:

| Navegador | O que foi testado | Som do vídeo |
|---|---|---|
| Chrome | o app e a geração dos arquivos | AAC |
| Edge | o vídeo com música | AAC |
| Firefox 162 | o vídeo, com e sem música | Opus |

Safari, celulares, Linux e macOS ainda não foram testados: o app pode funcionar neles, mas sem garantia.
Vídeos com som em Opus, como os gerados no Firefox, podem ficar sem som em aparelhos da Apple.

## Como rodar no computador

Precisa do [Node.js](https://nodejs.org) 22.18 ou mais novo.

```bash
npm install               # só na primeira vez
npm run dev               # abre um servidor local que atualiza ao salvar
npm run typecheck         # confere os tipos do app e dos testes
npm run build             # confere os tipos e gera a pasta dist/, a mesma que é publicada
npm run lint              # procura erros comuns (ESLint)
npm run format            # formata o código em src/ e tests/ (Prettier)
npm run format:check      # avisa o que está fora do formato
npm test                  # testa as contas e as regras de dependência
npm run compare           # compara com o site publicado (usa o Chrome)
```

A publicação no GitHub Pages é automática a cada push na `master`, e só acontece se os tipos,
o lint, a formatação e os testes passarem
(veja [publicar.yml](.github/workflows/publicar.yml)).

## Como funciona

```
foto → amostragem → partículas → placa de vídeo
```

1. A foto é reduzida até que cada pixel corresponda a um número.
2. Cada pixel vira uma partícula com posição, cor e um dígito sorteado.
3. A placa de vídeo desenha todas de uma vez e calcula o movimento de cada uma.

## Organização

Os arquivos ficam em pastas por assunto:

```
├── index.html            estrutura da página
├── vite.config.js        compilação
├── eslint.config.js      regras do verificador de código
├── .prettierrc.json      regras de formatação
├── css/styles.css        aparência
├── tests/                testes automáticos
│   └── compare/          compara a versão nova com o site publicado
└── src/
    ├── main.ts           ponto de entrada: liga os módulos
    ├── app.ts            dá a partida e roda a animação
    ├── core/             a base, usada por todas as outras pastas
    │   ├── dom.ts          atalhos da página
    │   ├── state.ts            o que várias partes compartilham (a foto, o retrato, a câmera)
    │   ├── notice.ts       os avisos curtos na tela
    │   ├── types.ts            formato dos dados trocados entre os módulos
    │   ├── utils.ts        funções pequenas de uso geral
    │   ├── animations.ts   listas de entradas e movimentos
    │   ├── charsets.ts     conjuntos de caracteres
    │   └── colorStyles.ts  lista dos estilos de cor
    ├── portrait/         da foto aos números na tela
    │   ├── photo.ts          abre e amostra a imagem
    │   ├── particles.ts      gera os dados de cada número
    │   ├── hiddenMessage.ts  a mensagem escondida no retrato
    │   ├── shaders.ts        programas GLSL (movimento e cor)
    │   ├── renderer.ts       desenha os números com o WebGL
    │   ├── webgl.ts          compila e liga os shaders
    │   ├── characterStrip.ts desenha a tira de caracteres
    │   ├── screenPasses.ts   reduz para a tela e aplica o granulado
    │   ├── stage.ts          o canvas e o ajuste ao tamanho da janela
    │   ├── camera.ts         zoom e posição do cursor no retrato
    │   ├── draw.ts           desenha um quadro com as escolhas do menu
    │   └── composition.ts    monta o retrato: amostra, caracteres e cores
    ├── audio/            a música
    │   ├── soundReaction.ts  toca e analisa o som
    │   ├── musicPlayer.ts    o elemento de música e o trecho escolhido
    │   └── musicClip.ts      início e fim do trecho
    ├── export/           o que sai do app
    │   ├── exportFiles.ts  salva o PNG, gera o GIF e grava a tela
    │   ├── videoExport.ts  pede o vídeo ao Web Worker
    │   ├── videoWorker.ts  o worker: desenha e comprime o vídeo
    │   ├── mp4Muxer.ts     monta o arquivo MP4
    │   ├── nv12.ts         converte as cores quando o navegador erra
    │   ├── encoderProbe.ts testa os defeitos do compressor
    │   ├── gifEncoder.ts   codificador de GIF
    │   ├── textExport.ts   copiar o retrato como texto
    │   └── exportSize.ts   o tamanho do PNG em cada qualidade
    ├── mural/            montagem de várias fotos numa imagem só
    │   ├── mural.ts            entrada: abrir, fechar e gerar a imagem final
    │   ├── thumbnails.ts       arrastar as miniaturas para reordenar
    │   ├── previewGestures.ts  mover e redimensionar na prévia
    │   ├── toolbar.ts          os botões de edição
    │   ├── state.ts            as fotos e o que está sendo feito com elas
    │   ├── pieces.ts           adicionar, remover e reordenar
    │   ├── drawing.ts          pinta a prévia e a imagem final
    │   ├── view.ts             atualiza a lista e os botões
    │   ├── editor.ts           girar, recortar e restaurar uma foto
    │   ├── panel.ts            os controles de edição
    │   ├── grid.ts             grade e alinhamento
    │   ├── geometry.ts         contas de posição e tamanho
    │   ├── images.ts           cor e miniaturas
    │   └── types.ts            tipos usados só no mural
    └── ui/               partes da interface
        ├── portraitView.ts        cursor, mensagem revelada e recomeço da animação
        ├── compositionView.ts     monta o retrato e atualiza a interface
        ├── appearanceControls.ts  aparência e animação
        ├── messageControls.ts     a mensagem escondida
        ├── musicControls.ts       escolher, tocar e remover a música
        ├── photoInput.ts          escolher ou arrastar a foto
        ├── cameraGestures.ts      rolar, arrastar e clicar no retrato
        ├── tabs.ts                as abas do painel
        ├── menu.ts                o que aparece no menu em cada situação
        ├── presets.ts             os temas prontos
        ├── framingGestures.ts     posiciona a foto dentro do retrato
        ├── framingControls.ts     os controles do enquadramento
        ├── downloadDialog.ts      a janela Baixar, com as opções de cada formato
        └── fullscreen.ts          retrato em tela cheia
```

A regra principal: `core/` não importa nada das outras pastas. Assim a base pode ser usada em
qualquer lugar sem criar dependências circulares, e um teste impede que a regra seja quebrada.
Na outra ponta, só o `main.ts` importa o `app.ts`, e o `portrait/` não conhece a interface.
As relações entre as pastas e os motivos das decisões estão em [docs/arquitetura.md](docs/arquitetura.md).

Cada arquivo é um módulo ES: declara com `import` o que usa e expõe com `export` só o que os
outros precisam. O `index.html` carrega apenas o `main.ts`, que chama o `init()` de cada
módulo numa ordem fixa, pois ela decide a ordem em que os eventos são tratados. Por serem
módulos, a página precisa de um servidor (`npm run dev`) e não abre com duplo clique.

## Como foi feito

Desenvolvido com o apoio do Claude Code. As decisões, os testes e a revisão de cada etapa foram
acompanhados por mim, como projeto de estudo de arquitetura de software.
