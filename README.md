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

## Como rodar no computador

Precisa do [Node.js](https://nodejs.org) 22.18 ou mais novo.

```bash
npm install               # só na primeira vez
npm run dev               # abre um servidor local que atualiza ao salvar
npm run tipos             # confere os tipos do app e dos testes
npm run build             # confere os tipos e gera a pasta dist/, a mesma que é publicada
npm run lint              # procura erros comuns (ESLint)
npm run formatar          # formata o código em src/ e testes/ (Prettier)
npm run conferir-formato  # avisa o que está fora do formato
npm test                  # testa as contas e as regras de dependência
npm run comparar          # compara com o site publicado (usa o Chrome)
```

A publicação no GitHub Pages é automática a cada push na `master`
(veja [publicar.yml](.github/workflows/publicar.yml)).

## Como funciona

```
foto → amostragem → partículas → placa de vídeo
```

1. A foto é reduzida até que cada pixel corresponda a um número.
2. Cada pixel vira uma partícula com posição, cor e um dígito sorteado.
3. A placa de vídeo desenha todas de uma vez e calcula o movimento de cada uma.

## Organização

```
├── index.html          estrutura da página
├── vite.config.js      compilação
├── eslint.config.js    regras do verificador de código
├── .prettierrc.json    regras de formatação
├── css/estilo.css      aparência
├── testes/             testes automáticos
│   └── comparacao/     compara a versão nova com o site publicado
└── src/
    ├── principal.ts    ponto de entrada: liga os módulos
    ├── dom.ts          atalhos da página
    ├── estado.ts       o que várias partes precisam saber (a foto, o vídeo em andamento)
    ├── utilidades.ts   funções pequenas de uso geral
    ├── tipos.ts        formato dos dados trocados entre os módulos
    ├── foto.ts         abre e amostra a imagem
    ├── enquadrar.ts    posiciona a foto dentro do retrato
    ├── controlesDoQuadro.ts os controles do enquadramento
    ├── particulas.ts   gera os dados de cada número
    ├── shaders.ts      programas GLSL (movimento e cor)
    ├── renderizador.ts conversa com o WebGL
    ├── animacoes.ts    listas de entradas e movimentos
    ├── caracteres.ts   conjuntos de caracteres
    ├── texto.ts        copiar o retrato como texto
    ├── mensagem.ts     a mensagem escondida no retrato
    ├── abas.ts         as abas do painel
    ├── telacheia.ts    retrato em tela cheia
    ├── baixar.ts       a janela Baixar, com as opções de cada formato
    ├── mural/          montagem de várias fotos numa imagem só
    │   ├── mural.ts    entrada: ponteiro, teclado e imagem final
    │   ├── estado.ts   as fotos e o que está sendo feito com elas
    │   ├── pecas.ts    adicionar, remover e reordenar
    │   ├── desenho.ts  pinta a prévia e a imagem final
    │   ├── vista.ts    atualiza a lista e os botões
    │   ├── editor.ts   girar, recortar e restaurar uma foto
    │   ├── painel.ts   os controles de edição
    │   ├── grade.ts    grade e alinhamento
    │   ├── geometria.ts contas de posição e tamanho
    │   ├── imagens.ts  cor e miniaturas
    │   └── tipos.ts    tipos usados só no mural
    ├── menu.ts         o que aparece no menu em cada situação
    ├── video.ts        pede o vídeo ao Web Worker
    ├── trabalhador.ts  o worker: desenha e comprime o vídeo
    ├── mp4.ts          monta o arquivo MP4
    ├── audio.ts        toca e analisa a música
    ├── musica.ts       o elemento de música e o trecho escolhido
    ├── corte.ts        início e fim do trecho da música
    ├── combinacoes.ts  os temas prontos
    ├── estilos.ts      lista dos estilos de cor
    ├── app.ts          controles, câmera e animação
    ├── gif.ts          codificador de GIF
    └── exportar.ts     salva o PNG, gera o GIF e grava o vídeo
```

Cada arquivo é um módulo ES: declara com `import` o que usa e expõe com `export` só o que os
outros precisam. O `index.html` carrega apenas o `principal.ts`, que chama o `iniciar()` de cada
módulo numa ordem fixa, pois ela decide a ordem em que os eventos são tratados. Por serem
módulos, a página precisa de um servidor (`npm run dev`) e não abre com duplo clique.
