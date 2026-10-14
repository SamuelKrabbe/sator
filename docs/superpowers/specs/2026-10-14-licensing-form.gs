// Google Apps Script: paste into a new project at script.google.com and run
// createLicensingForm. The edit and response links appear in the execution log.

function createLicensingForm() {
  const form = FormApp.create('Calculadora SPV: lojas e marcas');
  form
    .setDescription('Basta tocar nas respostas. Se nenhuma servir, use "Outro" e escreva. Uns 10 minutos.')
    .setProgressBar(true)
    .setConfirmationMessage('Obrigado!');

  form.addSectionHeaderItem().setTitle('Quem usa o aplicativo');
  addCheckbox(form, 'Quem usa o aplicativo no dia a dia?', [
    'Vendedores das lojas',
    'Representantes da Basso',
    'Vendedores da Sempre',
    'O próprio produtor rural',
    'Não sei',
  ]);
  addChoice(form, 'Os códigos da Basso para Ponto Alto e Nova Safra estão em uso em cerca de 7 aparelhos cada. Quem usa?', [
    'Representantes da Basso',
    'Lojas que receberam o código da Basso',
    'Os dois',
    'Não sei',
  ]);
  addChoice(form, 'Quem decide qual loja pode vender qual marca?', ['Você', 'A Basso', 'A Basso pede e você libera', 'Não sei']);

  addPage(form, 'Lojas vendendo Ponto Alto e Nova Safra', 'Hoje a Sempre tem um código para Ponto Alto e outro para Nova Safra, e o aplicativo mostra a logo da Sempre.');
  addChoice(form, 'As outras lojas (por exemplo, a Vetmais) devem funcionar igual à Sempre?', ['Sim', 'Não', 'Não sei']);
  addChoice(
    form,
    'Uma loja que vende várias marcas deve ter:',
    ['Um código para cada marca', 'Um código só, e escolhe a marca dentro do aplicativo', 'Tanto faz'],
    'Com um código por marca, para trocar de marca o vendedor sai e entra com outro código.'
  );
  addChoice(form, 'A loja usa os mesmos tratamentos e a mesma tabela de PMS da marca que revende?', [
    'Sempre os mesmos da marca',
    'Os mesmos, e algumas lojas têm tratamentos a mais',
    'Cada loja tem os seus',
    'Não sei',
  ]);
  addCheckbox(form, 'No aplicativo, o vendedor da loja vê a logo de quem?', ['Da loja', 'Da marca', 'Da Basso']);
  addCheckbox(form, 'No PDF que a loja entrega ao produtor, quais logos saem?', ['Logo da loja', 'Logo da marca', 'Logo da Basso']);
  addCheckbox(form, 'Quando quem vende é a própria Basso, quais logos saem no PDF?', ['Logo da Basso', 'Logo da marca']);
  addChoice(
    form,
    'Se a logo não carregar na hora (por exemplo, sem sinal), o PDF:',
    ['Espera até carregar', 'Sai sem essa logo', 'Sai com a logo da Basso no lugar', 'Tanto faz'],
    'Hoje ele sai com as logos da MHM e da Basso, seja qual for a loja.'
  );

  addPage(form, 'Marcas próprias das lojas', 'Albor (Alvorada), Casa da Lavoura Premium, Maranata (Casa da Roça) e Germano Golden (Sementes Germano).');
  addChoice(form, 'O que são essas marcas?', [
    'Semente Ponto Alto / Nova Safra na embalagem da loja',
    'Semente de outros produtores',
    'Depende da marca',
    'Não sei',
  ]);
  addChoice(form, 'Uma loja pode vender a marca própria de outra loja (por exemplo, alguém vendendo Albor)?', ['Sim', 'Não', 'Não sei']);

  addPage(form, 'Comparação', 'O vendedor pode comparar dois cálculos e entregar o resultado em PDF ao produtor.');
  addCheckbox(form, 'O que o vendedor compara?', [
    'Ponto Alto ou Nova Safra x semente de concorrente',
    'Ponto Alto x Nova Safra',
    'Marca própria da loja x Ponto Alto ou Nova Safra',
    'Dois tratamentos da mesma marca',
    'Não sei',
  ]);
  addChoice(form, 'Quando a comparação tem duas marcas, o PDF mostra:', [
    'As duas logos',
    'Só a logo da marca que a loja vende',
    'Só os nomes, sem logo',
    'Tanto faz',
  ]);

  addPage(
    form,
    'BRS (Embrapa)',
    'As cultivares BRS são da Embrapa. Enquanto estão protegidas (15 anos), só empresas licenciadas podem vender a semente. Hoje só Ponto Alto e Nova Safra vendem BRS com a própria marca; em qualquer outro código, o PDF de uma BRS sai como Ponto Alto.'
  );
  addChoice(form, 'Quem tem hoje a licença da Embrapa para BRS?', ['Ponto Alto e Nova Safra, como antes', 'Passou para a Basso', 'É da MHM', 'Não sei']);
  addChoice(
    form,
    'A regra de BRS vale para:',
    ['Toda cultivar BRS', 'Só as ainda protegidas (as mais novas)', 'Não sei'],
    'A BRS Piatã, por exemplo, já é livre: qualquer um pode vender.'
  );
  addChoice(form, 'Uma loja que revende Nova Safra calcula uma BRS. O PDF sai como:', ['Nova Safra', 'Ponto Alto (como é hoje)', 'Tanto faz']);
  addChoice(form, 'Uma loja que não revende Ponto Alto nem Nova Safra pode calcular BRS?', [
    'Sim, saindo como Ponto Alto (como é hoje)',
    'Não',
    'Não sei',
  ]);
  addChoice(
    form,
    'A marca própria de uma loja pode sair no PDF de uma BRS?',
    ['Não, nunca', 'Sim, se a BRS já for livre', 'Não sei'],
    'A Albor vende BRS Xaraés com a marca dela.'
  );

  addPage(form, 'Quando uma loja para de vender uma marca');
  addChoice(form, 'O código dela para de funcionar:', [
    'Na hora, mesmo no meio de um atendimento',
    'Na próxima vez que abrir o aplicativo',
    'Tanto faz',
  ]);
  addChoice(form, 'Sem sinal no campo, por quanto tempo o vendedor ainda pode usar a marca depois do corte?', [
    'Até voltar o sinal',
    'No máximo 1 dia',
    'No máximo 1 semana',
    'Tanto faz',
  ]);
  addChoice(form, 'A liberação para uma loja tem prazo?', ['Não, vale até cancelar', 'Sim, o prazo do contrato', 'Não sei']);

  addPage(form, 'Códigos, lojas e prazos');
  addChoice(form, 'Uma loja pode ver o que outra loja tem no aplicativo (logo, tratamentos, PDFs)?', ['Não, nunca', 'Tanto faz']);
  addChoice(
    form,
    'Para uma loja não conseguir entrar no aplicativo como se fosse outra, o código precisa ser:',
    [
      '6 números sorteados pelo sistema',
      '4 números sorteados pelo sistema (mais fácil de digitar, mas dá para descobrir)',
      'Deixar como está',
    ],
    'Hoje os códigos são números repetidos: quem tentar entra na hora. Mesmo sorteado, um código de 4 números se descobre em cerca de um dia de tentativas. Trocar os códigos obriga todo mundo a digitar o novo uma vez.'
  );
  addChoice(form, 'Se for trocar os códigos:', ['Pode trocar já', 'Avisar as lojas antes', 'Não trocar']);
  form
    .addCheckboxGridItem()
    .setTitle('Quais lojas precisam de código, e para quais marcas?')
    .setHelpText('Deixe a linha em branco se a loja não precisa.')
    .setRows(['Vetmais', 'Alvorada', 'Casa da Lavoura', 'Casa da Roça', 'Sementes Germano', 'Outras lojas, ainda fora do aplicativo'])
    .setColumns(['Ponto Alto', 'Nova Safra']);
  addChoice(form, 'Para quando?', ['Este mês', 'Até o fim do ano', 'Começo do ano que vem', 'Sem pressa']);
  addChoice(form, 'Quantas lojas devem usar o aplicativo daqui a um ano?', ['Até 10', '11 a 30', '31 a 100', 'Mais de 100', 'Não sei']);
  addChoice(form, 'Se não der para fazer tudo de uma vez, o que vem primeiro?', [
    'Lojas vendendo Ponto Alto e Nova Safra com a própria logo',
    'Corrigir a logo errada no PDF',
    'Trocar os códigos',
    'Regras de BRS',
  ]);

  addPage(form, 'A história das empresas', 'Só para entendermos. Não muda o aplicativo.');
  addChoice(form, 'Hoje, quem é o dono das marcas Ponto Alto e Nova Safra?', ['A Basso', 'A MHM', 'As duas', 'Não sei']);
  addCheckbox(form, 'O que a Basso fez quando a Ponto Alto quase quebrou?', [
    'Comprou as marcas',
    'Comprou a indústria de Campo Grande',
    'Virou sócia',
    'Passou a distribuir as sementes',
    'Não sei',
  ]);
  addChoice(form, 'A indústria de Campo Grande hoje é de quem?', ['Da Basso', 'Da MHM', 'De outra empresa', 'Não sei']);
  addCheckbox(form, 'O que a MHM, do Celso Junior, faz hoje?', [
    'Produz as sementes Ponto Alto e Nova Safra',
    'Cuida da indústria de Campo Grande',
    'Vende para a Basso',
    'Não tem mais ligação com Ponto Alto e Nova Safra',
    'Não sei',
  ]);
  addChoice(form, 'As lojas compram Ponto Alto e Nova Safra de quem?', ['Da Basso', 'Direto da indústria de Campo Grande', 'Das duas formas', 'Não sei']);

  // Newer Forms start unpublished; setPublished only exists where that model applies.
  if (typeof form.setPublished === 'function') form.setPublished(true);

  Logger.log('Editar: ' + form.getEditUrl());
  Logger.log('Responder: ' + form.getPublishedUrl());
}

function addPage(form, title, help) {
  const page = form.addPageBreakItem().setTitle(title);
  if (help) page.setHelpText(help);
}

function addChoice(form, title, choices, help) {
  const item = form.addMultipleChoiceItem().setTitle(title).setChoiceValues(choices).showOtherOption(true).setRequired(true);
  if (help) item.setHelpText(help);
}

function addCheckbox(form, title, choices) {
  form.addCheckboxItem().setTitle(title).setChoiceValues(choices).showOtherOption(true).setRequired(true);
}
