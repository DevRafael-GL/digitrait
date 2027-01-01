# Arquitetura do Digitrait

Como o código está organizado e por quê. A lista de arquivos está no [README](../README.md); aqui
ficam as relações entre eles.

## A ideia geral

O Digitrait roda inteiro no navegador: não há servidor, e a foto não sai do computador. Não usa
framework nem bibliotecas em tempo de execução. O TypeScript confere os tipos e o Vite junta os
módulos no que é publicado.

A interface é o próprio HTML de `index.html`. O TypeScript liga eventos aos elementos que já
existem, e cria só o que vem de uma lista (opções, botões de cor, miniaturas).

## As pastas

| Pasta | Assunto |
|---|---|
| `core/` | O que todos usam: estado, tipos, listas de opções e funções pequenas |
| `portrait/` | Da foto aos números na tela |
| `audio/` | Tocar a música e "escutá-la" |
| `ui/` | Ligar botões e gestos ao que o app faz |
| `export/` | Gerar PNG, GIF, vídeo e texto |
| `mural/` | Montar várias fotos numa imagem só |
| `main.ts` e `app.ts` | A partida e o laço de animação |

## Quem pode importar quem

```
main.ts ─> todos os init()
app.ts  ─> ui, portrait, audio, core

mural  ─> ui          (entrega a imagem pronta, por photoInput.ts)
ui    <─> export
ui, export ─> portrait ─> audio ─> core
```

Os testes em `tests/dependencies.test.ts` garantem estas regras:

- nenhum módulo depende de si mesmo por um círculo de importações;
- `core/` não importa nada das outras pastas, nem tipos;
- `portrait/` só conhece `portrait/`, `core/` e `audio/`;
- só o `main.ts` importa o `app.ts`;
- o Web Worker do vídeo não chega ao `core/dom.ts`, porque lá não existe página.

`ui/` e `export/` se usam nos dois sentidos. A interface precisa saber o tamanho do PNG e as
qualidades de vídeo, e a exportação precisa recomeçar a animação e revelar a mensagem. Não há
círculo entre arquivos, mas as duas pastas não são independentes.

"Não conhecer a interface", no caso do `portrait/`, quer dizer não importar `ui/`. Ele ainda **lê**
os valores dos controles na página (detalhe, brilho, conjunto de caracteres).

## Da foto até a tela

1. `ui/photoInput.ts` recebe o arquivo (ou o mural entrega a imagem) e guarda em `session.photo`.
2. `portrait/photo.ts` reduz a foto até cada pixel valer um número.
3. `portrait/particles.ts` cria uma partícula por número: posição, cor e caractere.
4. `portrait/hiddenMessage.ts` escreve a mensagem escondida, se houver.
5. `portrait/renderer.ts` envia tudo à placa de vídeo.
6. A cada quadro, `app.ts` move a câmera e chama `draw()`, só se algo mudou.

Na placa de vídeo, os números são desenhados numa imagem grande, que depois é reduzida para a tela
e recebe o granulado (`portrait/screenPasses.ts`). O movimento de cada número é calculado nos
shaders, e por isso centenas de milhares deles se mexem sem travar.

## Da tela até os arquivos

| Saída | Como é feita |
|---|---|
| PNG | Desenha o retrato parado em blocos, para passar do tamanho do canvas |
| GIF | Desenha cada instante, um por um, sem depender do relógio |
| Vídeo | Um Web Worker desenha num canvas próprio, comprime e monta o MP4 |
| Texto | Amostra a foto de novo e troca cada ponto por um caractere |

O vídeo é o caso mais interessante. No clique, `export/videoExport.ts` **copia** tudo o que o vídeo
usa e manda para o worker: assim dá para continuar mexendo na página sem alterar o arquivo. Se o
navegador não der conta, a tela é gravada em tempo real.

Antes de comprimir, o worker faz um teste com poucos quadros (`export/encoderProbe.ts`) para
descobrir os defeitos daquele compressor e só então escolhe os contornos. A decisão segue o que o
navegador **faz**, e não o nome dele. O borrão por controle de taxa não aparece num teste curto: a
correção dele acompanha os outros defeitos, e por isso vale conferir o Firefox a cada versão nova.

## O estado compartilhado

`core/state.ts` tem um objeto só, `session`, com o que mais de um módulo precisa saber: a foto, o
retrato, a câmera, se está exportando. Quem lê vê sempre o valor atual.

O preço é que qualquer módulo pode alterá-lo. O que só interessa a um módulo fica nele, como o
ponto onde o arraste começou, em `ui/cameraGestures.ts`.

## A partida

Cada módulo com eventos tem um `init()`, e o `main.ts` chama todos. **A ordem importa:** quando dois
módulos ouvem o mesmo evento do mesmo elemento, eles respondem na ordem em que foram ligados.

## Decisões e motivos

**A montagem devolve um resultado em vez de chamar a interface.** `portrait/composition.ts` diz o que
montou, e `ui/compositionView.ts` atualiza os botões e o contador. Assim o `portrait/` não precisa
saber que eles existem, e o fluxo se lê de cima para baixo.

**Círculos se resolvem com um módulo de base.** Os controles precisavam uns dos outros. O que era
comum desceu para `ui/portraitView.ts` e `ui/compositionView.ts`.

**Função longa nem sempre é problema.** A pergunta é quantos assuntos ela trata. `createMp4` e o
desenho de um quadro são longos, mas tratam de um assunto só e seguem uma sequência, então ficaram
inteiros.

**Regra que importa vira teste.** As dependências entre pastas e os nomes usados nos shaders são
conferidos automaticamente. O WebGL ignora um nome errado sem avisar.

## Como conferir uma mudança

```
npm run typecheck
npm run lint
npm run format:check
npm test
npm run compare
```

Os quatro primeiros rodam antes de cada publicação. O `compare` abre o app publicado e o da sua
máquina num Chrome sem janela e compara controles, gestos e os arquivos gerados.
