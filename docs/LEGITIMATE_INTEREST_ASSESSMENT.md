# Avaliação de legítimo interesse: registros de negociação

Registro do controlador conforme a LGPD, art. 10, §3º. Controlador: ALEXANDRE AULER KRABBE
LTDA (CNPJ 35.340.897/0001-87). Data desta avaliação e da próxima revisão: 2026-10-19.
Revisar novamente quando mudar o que uma negociação armazena ou, no máximo, em um ano.

## Finalidade

Quando um vendedor compartilha ou baixa um relatório em PDF, o Sator registra que um
relatório foi enviado: qual cultivar, qual volume, em qual cidade e estado, por qual
código, parceiro e marca, e os nomes do cliente e da fazenda que o vendedor digitou. O
legítimo interesse (art. 7º, IX) é o acompanhamento comercial: parceiros e marcas, e o
proprietário do Sator, veem como a ferramenta é usada em campo, quais cultivares são ofertadas
onde e quais vendedores estão ativos. Um registro mostra que um relatório saiu do app, não
que uma venda aconteceu.

## Necessidade

Coletado: nome do cliente e nome da fazenda (ambos opcionais, como digitados), as entradas
e os resultados do cálculo, volume e valor, compartilhamento ou download, o código do
vendedor com os nomes do parceiro e da marca naquela data, cidade, estado e país
aproximados, e os horários de entrega e de recebimento. O nome do cliente é o que permite
ao proprietário ver negociações repetidas com o mesmo cliente; é o único dado que identifica uma
pessoa.

Não coletado: nenhum endereço IP (a localização é derivada do IP quando o registro chega e
só cidade, estado e país são mantidos), telefone, e-mail, número de documento ou endereço
do cliente, nem o próprio arquivo do relatório. Totais e detalhamentos funcionam sem
nomes, então os nomes são visíveis apenas a superusuários. Sem o registro o proprietário não
tem visão nenhuma do uso em campo, e nenhum dado menos intrusivo responde "para quem isto
está sendo enviado"; onde a identidade do cliente não é necessária, ela não é exibida.

## Ponderação

Um cliente que recebe um relatório de um vendedor espera que o vendedor guarde seu nome
para o negócio. O Sator guardar uma cópia, visível ao proprietário, é menos esperado, então o
PDF informa o cliente: quando há nome de cliente ou de fazenda, o rodapé traz "Nome e
fazenda registrados no Sator" com o contato de privacidade, e a política (seções 3.2, 5, 7
e 9) descreve o registro. O dado é de baixa sensibilidade: o nome de um contato comercial
e uma fazenda, ligados a uma cotação de sementes. Não é categoria especial nos termos do
art. 5º, II. Não há perfilamento do cliente, decisão automatizada, publicidade, venda nem
transferência a terceiros para fins próprios. O efeito sobre o cliente se limita a que o
proprietário possa ler que um relatório lhe foi enviado. O lado do vendedor é coberto pelo
mesmo registro: o código e a localização são do vendedor, exibidos à equipe que já
administra esses códigos. A ponderação favorece o tratamento, dadas as salvaguardas
abaixo.

## Salvaguardas

- Nomes de cliente e de fazenda só podem ser lidos por superusuários, condição que a API
  relê do banco a cada requisição, de modo que retirá-la tem efeito imediato.
- Qualquer cliente pode pedir, pelo canal de contato da política, que seu nome e sua
  fazenda sejam anonimizados em todas as negociações; o console pode anonimizar um
  registro ou todos os de um cliente. O restante do registro, que não identifica ninguém,
  é mantido.
- A retenção é de 5 anos a partir do recebimento; depois a linha é apagada por um trigger
  do banco. Registros aguardando no aparelho de um vendedor são descartados após 30 dias.
- Nenhum IP é armazenado; a localização é só no nível de cidade.
- A exportação CSV é exclusiva de superusuários e protege contra injeção de fórmula em
  planilha.
- O tratamento segue a seção 6 da política: os provedores de hospedagem e armazenamento
  estão listados ali, incluindo a base para a transferência internacional (art. 33, II).
- Os titulares dos dados podem pedir esta avaliação pelo canal da seção 16 da política.
