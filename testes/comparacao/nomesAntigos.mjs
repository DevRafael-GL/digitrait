// Nomes do HTML antes da tradução para o inglês. A comparação com uma versão antiga do site
// usa esta tabela para achar cada elemento. Cada linha é "antigo=novo".
const tabela = texto =>
  Object.fromEntries(
    texto
      .trim()
      .split(/\s+/)
      .map(par => par.split('=').reverse()),
  );

// de novo para antigo
export const IDS = tabela(`
  arquivo=photo-input abrir-mural=open-mural aba-aparencia=tab-appearance aba-animacao=tab-animation
  aba-musica=tab-music aba-mensagem=tab-message painel-aparencia=panel-appearance painel-animacao=panel-animation
  painel-musica=panel-music painel-mensagem=panel-message combinacoes=presets estilos=color-styles
  valor-estilo=color-style-value caracteres=charset texto=custom-text valor-colunas=columns-value colunas=columns
  enquadrar=framing valor-quadro-zoom=framing-zoom-value quadro-zoom=framing-zoom quadro-x=framing-x
  quadro-y=framing-y centralizar=center-photo valor-brilho=brightness-value brilho=brightness
  valor-contraste=contrast-value contraste=contrast valor-granulado=grain-value granulado=grain
  valor-nitidez=sharpness-value nitidez=sharpness opcao-fundo=background-option fundo=colored-background
  opcao-numeros=hide-characters-option sem-numeros=hide-characters animacao=animation movimento=movement
  repetir=replay opcao-mouse=mouse-option reagir=react-to-mouse opcoes-mouse=mouse-settings
  valor-alcance=mouse-radius-value alcance=mouse-radius valor-forca=mouse-strength-value forca=mouse-strength
  arquivo-audio=music-input sem-musica=no-music-note opcoes-audio=music-settings nome-musica=music-name
  tocar=toggle-music remover-musica=remove-music corte=clip valor-corte-inicio=clip-start-value
  corte-inicio=clip-start valor-corte-fim=clip-end-value corte-fim=clip-end posicao-musica=music-position
  marcar-inicio=mark-start marcar-fim=mark-end estilo-som=sound-style dica-aneis=rings-hint
  valor-intensidade=sound-intensity-value intensidade=sound-intensity controle-circulo=circle-control
  valor-circulo=circle-size-value circulo=circle-size valor-mensagem=message-length mensagem=message
  sem-mensagem=no-message-note local=pick-spot revelar=reveal abrir-baixar=open-download
  video-andamento=video-status video-etapa=video-stage video-progresso=video-progress video-cancelar=video-cancel
  janela-baixar=download-dialog titulo-baixar=download-title fechar-baixar=close-download
  dica-qualidade=quality-hint salvar=save-png qualidade-video=video-quality opcao-duracao=duration-option
  duracao-video=video-duration resumo-video=video-summary video=save-video gif=save-gif largura-texto=text-width
  copiar=copy-text janela-mural=mural-dialog titulo-mural=mural-title formato-mural=mural-aspect
  fechar-mural=close-mural previa-mural=mural-preview editar-peca=edit-piece lista-mural=mural-list
  arquivos-mural=mural-input aviso-mural=mural-notice grade-mural=mural-grid gerar-mural=mural-export
  editor-mural=mural-editor cancelar-editor=cancel-edit titulo-editor=editor-title concluir-editor=finish-edit
  numero-mural=mural-size-number tamanho-mural=mural-size valor-zoom-mural=mural-zoom-value zoom-mural=mural-zoom
  valor-endireitar=mural-straighten-value endireitar-mural=mural-straighten foto-inteira=show-full-photo
  valor-cantos=mural-corners-value cantos-mural=mural-corners valor-borda=mural-border-value
  borda-mural=mural-border cor-borda-mural=mural-border-color valor-esfumado=mural-feather-value
  esfumado-mural=mural-feather valor-brilho-mural=mural-brightness-value brilho-mural=mural-brightness
  valor-contraste-mural=mural-contrast-value contraste-mural=mural-contrast
  valor-saturacao-mural=mural-saturation-value saturacao-mural=mural-saturation
  valor-temperatura-mural=mural-temperature-value temperatura-mural=mural-temperature
  restaurar-peca=restore-piece remover-peca=remove-piece palco=stage tela=canvas aviso=notice
  tela-cheia=fullscreen-button
`);

export const CLASSES = tabela(`
  aba=tab-panel abas=tabs abas-editor=editor-tabs ajustes=settings amostras=swatches andamento=progress-box
  botao=button coluna=column combinacoes=presets controle=control controles=controls corpo=dialog-body
  divisoria=divider dupla=pair escolha=chooser escolhas=photo-choices estilos=color-styles fim=editor-footer
  formato=format-section formatos=formats giros=rotations grupo=group ja-com-foto=with-photo-only
  janela=dialog-content linha=row miniaturas=thumbnails moldura=frame nota=note oculto=visually-hidden
  opcao=option painel=panel palco=preview-area par=button-row principal=primary quadros=crop-ratios
  qualidade=radio-group recorte=crop-control salvar=download-bar secao=section-title sem-foto=without-photo-only
  simbolo=symbol so-celular=mobile-only so-desktop=desktop-only so-montagem=layout-only tamanho=size-field
  titulo=dialog-header topo-editor=editor-header vazio=empty-state arrastando=dragging com-foto=has-photo
  ligado=switched-on cheia=fullscreen editando=editing ativo=active
`);

export const ATRIBUTOS = tabela(`
  data-aba=data-tab data-cor-borda=data-border-color data-ctl=data-control data-escolhe=data-chooses
  data-espelha=data-mirror data-formato=data-format data-giro=data-rotate data-quadro=data-ratio
`);

// valores dos atributos data-*
export const VALORES_DE_DADOS = {
  ferramenta: tabela('recorte=crop girar=rotate forma=outline cor=color'),
  controle: tabela(`borda=border brilho=brightness cantos=corners contraste=contrast endireitar=straighten
    esfumado=feather giro=rotation quadro=crop saturacao=saturation tamanho=size temperatura=temperature`),
  formato: tabela('imagem=image texto=text'),
};

// nomes dos botões de escolha única (radio)
export const NOMES_DE_GRUPO = tabela('formato=format qualidade=quality estilo=color-style');

// valores de campos, por id novo
export const VALORES = {
  animation: tabela(`Nenhuma=none Redemoinho=swirl Chuva=rain Explosão=explosion Espiral=spiral Onda=wave
    Digitação=typing Blocos=blocks Encontro=converge Decodificação=decoding`),
  movement: tabela('Nenhum=none Bandeira=flag Água=water Respirar=breathe Reflexo=shine Crista=crest Cintilar=sparkle'),
  charset: tabela('Números=numbers Letras=letters Símbolos=symbols ASCII=ascii Pixels=pixels'),
  'sound-style': tabela('Pulso=pulse Equalizador=equalizer Anéis=rings'),
  'video-quality': tabela('padrao=standard alta=high maxima=maximum'),
  'video-duration': tabela('trecho=clip'),
};
// nomes antigos com espaço não cabem na tabela acima
Object.assign(VALORES.animation, { fromLights: 'Das luzes' });
Object.assign(VALORES.movement, { relief3d: 'Relevo 3D', codeRain: 'Chuva de código' });
Object.assign(VALORES.charset, { binary: '0 e 1', custom: 'Meu texto' });
