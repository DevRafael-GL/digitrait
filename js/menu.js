// O que aparece no menu conforme as escolhas. As regras ficam juntas aqui, para
// nenhuma opção aparecer onde não tem efeito.

function atualizarMenu() {
  const pixels = modoPixel();
  const comFoto = !!foto;

  // no modo Pixels não há caracteres: somem os controles que só mexem neles
  $('colunas').parentElement.hidden = pixels;
  $('opcao-fundo').hidden = pixels;
  $('opcao-numeros').hidden = pixels || !$('fundo').checked;
  $('mensagem').disabled = pixels;
  $('sem-mensagem').hidden = !pixels;

  // sem animação de entrada não há o que repetir
  $('repetir').disabled = !comFoto || $('animacao').value === 'Nenhuma';
  $('opcao-mouse').hidden = telaDeToque; // em tela de toque não há cursor para seguir

  const comMusica = temAudio();
  $('sem-musica').hidden = comMusica;
  $('dica-aneis').hidden = ESTILOS_DE_SOM[$('estilo-som').selectedIndex] !== 'Anéis' || $('movimento').value === 'Água';
}

// direto nos controles (e não no painel), porque os temas disparam os eventos neles
for (const id of ['caracteres', 'animacao']) $(id).addEventListener('change', atualizarMenu);
for (const id of ['fundo', 'movimento', 'estilo-som']) $(id).addEventListener('input', atualizarMenu);
atualizarMenu();
