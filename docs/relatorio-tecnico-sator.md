# Relatório Técnico — Sator

**Data:** 09/10/2026 · **Versão:** 5.3.0 · **Código analisado:** branch `main`,
commit `7885f46` (09/10/2026). O código do produto é o mesmo desde `fecb3af`
(09/09/2026); o commit de hoje só corrige o ambiente de teste.

**Autor:** Samuel de Oliveira Krabbe, desenvolvedor do sistema.

Os números foram medidos no repositório e nos serviços em produção nesta data. O
método está na seção 11, e qualquer pessoa com acesso ao código pode repetir a
medição. Onde algo não foi verificado, o texto diz.

---

## Resumo

**O que é.** Um sistema para empresas de sementes forrageiras calcularem **SPV —
Sementes Puras e Viáveis** e gerarem relatório em PDF com a própria marca. Tem três
partes: um backend (API), um app para vendedores em campo, que funciona sem
internet, e um painel para a equipe interna cadastrar cultivares, parceiros, marcas
e usuários.

**Estado hoje.** Em produção: a API responde em `api.calculadoraspv.com.br` na
versão 5.3.0, o app em `www.calculadoraspv.com.br` e o painel em
`admin.calculadoraspv.com.br`. A última alteração do produto é de 09/09/2026; de
lá até hoje só houve, em 09/10, a correção do CI descrita na seção 3.

| Área | Situação em 09/10/2026 |
|---|---|
| Funcionalidade | Completa para o escopo definido: cálculo, comparação, PDF, cadastro, modo offline. |
| Testes | 1.066 testes automatizados, todos passando, localmente e no CI. |
| CI (verificação automática) | Verde desde 09/10/2026. **Antes disso, o pipeline do app falhou em toda execução por oito semanas** (15/08 a 09/10), por uma falha do ambiente de teste, não do produto (seção 3). |
| Dependências | **14 atualizações propostas pelo Dependabot sem aplicar**, a mais antiga de 29/08/2026, incluindo saltos de versão maior. |
| Segurança | Revisão de autenticação e varredura feitas pelo próprio desenvolvedor, contra o ambiente de desenvolvimento. Sem teste de invasão externo, sem varredura contra produção. |
| LGPD | Política, registro de aceite no servidor e retenção de 6 meses implementados. Não há registro de revisão jurídica. |
| Propriedade do código | **Do desenvolvedor, pessoa física.** Desenvolvido sem contrato com a empresa e com recursos próprios do desenvolvedor; nesse caso, a Lei 9.609/1998 (art. 4º, § 2º) atribui os direitos a quem desenvolveu. A empresa usa o sistema com autorização do titular, ainda não formalizada em contrato (seção 6). |
| Backup | **Não existe backup do banco de dados.** |
| Monitoramento | Nenhum alerta de erro nem de deploy bloqueado. |
| Ambientes | Só produção. A API de desenvolvimento foi desativada por decisão em 07/10/2026. |
| Equipe | **Um desenvolvedor.** Nenhuma segunda pessoa conhece o sistema a fundo. |
| Documentação | Extensa, em inglês. Parte das pendências listadas está desatualizada (seção 9). |

**O que pesa a favor.** Código de tamanho modesto (~41 mil linhas de produção) numa
stack de mercado (Go, PostgreSQL, React). Poucas dependências no backend. Uma linha
de teste para cada duas de produção. Regras de negócio, decisões e armadilhas
conhecidas estão escritas, não só na cabeça de quem fez.

**O que pesa contra.** Dependência de uma única pessoa, que também é a titular do
código; o uso pela empresa ainda não está formalizado em contrato. CI vermelho por oito semanas
sem diagnóstico (corrigido em 09/10), o que tornou manual toda publicação da API
nesse período. Manutenção de dependências atrasada. Nenhum backup do banco e
nenhum monitoramento. Segurança validada apenas internamente.

**O que este relatório não cobre:** número de usuários e volume de uso em produção,
e custo mensal de hospedagem e serviços — nada disso foi medido.

---

## 1. O que o sistema faz

**App do cliente (vendedores em campo)**

- Calcula o SPV a partir de cultivar, PMS (Peso de Mil Sementes, vindo do padrão da
  marca ou digitado), pureza, viabilidade, germinação, kg/ha, espaçamento entre
  linhas e preço por kg. Resultado: sementes viáveis e plantas estabelecidas por m²
  e por metro linear, e investimento por hectare.
- Compara dois cálculos em até dez indicadores.
- Mostra a memória de cálculo: a conta passo a passo, para o cliente refazer no
  papel.
- Gera o PDF no próprio celular, sem passar pelo servidor, com a marca d'água da
  empresa. Cultivares BRS (licenciamento restrito) levam duas marcas.
- Funciona sem internet: cultivares, padrões e parceiros ficam guardados no
  aparelho, separados por marca. O único dado criado offline é o formulário de
  feedback, enviado quando a conexão volta; o resto é só leitura, então não há
  conflito de edição.

**Painel (equipe interna)**

- Cadastro de cultivares e detalhes agronômicos, parceiros, marcas, usuários e
  permissões, e padrões de PMS por marca.
- Escolha de fundo claro ou escuro para cada logo, com medição de contraste.
- Histórico de login por marca, com localização aproximada calculada no próprio
  servidor.
- Textos agronômicos traduzidos automaticamente (DeepL).
- As espécies são uma lista fixa de 19 no código: incluir uma espécie nova exige
  alteração de código e deploy.

**Nas duas aplicações:** três idiomas (pt/en/es); uma alteração feita no painel
aparece nas telas abertas sem recarregar (SSE). Limite: quem estava sem conexão no
momento só vê a mudança na próxima abertura.

**Fora do escopo, por decisão:** pagamentos, cadastro público de usuários,
aplicativo nativo de loja e uso por várias empresas isoladas na mesma instalação
(multi-inquilino).

---

## 2. Como é construído

| Parte | Tecnologia | Onde roda |
|---|---|---|
| Backend (`api/`) | Go 1.25 e PostgreSQL. Sem framework web, SQL escrito à mão e convertido em código tipado (sqlc), sem ORM. 13 dependências diretas. | Railway (servidor nos EUA) |
| App (`app/`) e painel (`admin/`) | React 19, TypeScript 5.9, Vite 7, Chakra UI 3.36.1. Progressive Web App: instala pelo navegador, sem loja de aplicativos. | Vercel |
| Imagens | Cloudflare R2, sem URL pública — acesso só por link assinado e temporário. | Cloudflare |
| Serviços de terceiros | Resend (e-mail), DeepL (tradução), MaxMind (base de geolocalização baixada pelo servidor; nenhum IP é enviado a terceiros), Vercel Analytics (só no app). | — |

As três aplicações não compartilham código. Os sete arquivos que precisam ser
idênticos nos dois frontends são comparados byte a byte no CI, o que impede que
divirjam em silêncio — mas uma correção comum aos dois é feita duas vezes.

**Perfil para manter:** Go e React. React 19 e Chakra UI 3 são recentes e diferentes
o bastante das versões anteriores para exigir experiência específica.

**Tamanho**

| | Linhas de produção | Linhas de teste | Arquivos de teste | Testes |
|---|---|---|---|---|
| `api/` | 12.105 | 6.692 | 46 | 324 |
| `app/` | 13.807 | 8.061 | 70 | 440 |
| `admin/` | 15.300 | 5.823 | 46 | 302 |
| **Total** | **41.212** | **20.576** | **162** | **1.066** |

Mais: 61 rotas de API, 26 migrações de banco, 4 pipelines de CI, 1.064 commits entre
10/01/2026 e 09/10/2026 (~9 meses).

---

## 3. Testes e CI

- **1.066 testes, todos passando em 09/10/2026**, localmente e no CI. O backend
  roda com o detector de concorrência do Go (`-race`).
- **Quatro pipelines no GitHub Actions**: backend, app, painel, e um que compara os
  arquivos que precisam ser idênticos entre os dois frontends.
- **O pipeline do app falhou em toda execução de 15/08 a 09/10/2026** — oito
  semanas. Desde 29/08 o motivo é sempre o mesmo: `Worker exited
  unexpectedly`, com um arquivo de teste a menos no total e nenhum teste apontado
  como falho.
- **Causa, encontrada em 09/10/2026:** ao receber foco, um campo numérico agenda uma
  rolagem para 300 ms depois. O simulador de navegador usado nos testes (jsdom) não
  implementa essa rolagem. Na máquina do desenvolvedor o arquivo de teste termina
  antes dos 300 ms; no servidor de CI, mais lento, não termina, e o erro derruba o
  processo de teste. É uma lacuna do ambiente de teste, não um defeito do produto:
  em navegador real a rolagem existe.
- **Como passou despercebido:** em 02/09 uma falha com o mesmo sintoma foi atribuída
  a outra causa, corrigida e conferida só com execuções locais, que nunca reproduziam
  o problema. O CI continuou vermelho.
- **Correção publicada em 09/10/2026** (commit `7885f46`), com um teste que reproduz
  a falha. O pipeline do app passou no GitHub no mesmo dia: 70 arquivos, 440 testes.
- **Consequência enquanto durou:** a API de produção só é publicada sozinha com o CI
  verde. De 29/08 a 09/10/2026 nenhuma publicação da API foi automática: as seis
  foram feitas à mão depois de a automática ficar `SKIPPED`. Nada avisa quando isso
  acontece — e isso continua valendo para a próxima vez.
- As atualizações do Dependabot que tocam o app ficaram vermelhas pelo mesmo motivo;
  nas duas conferidas (13/09) a falha não vinha das dependências. Elas precisam ser
  refeitas sobre o código corrigido para mostrar o resultado real.

**O que os testes não cobrem:**

- **Comportamento visual.** Os testes de tela rodam em jsdom, que não desenha nada.
  Defeitos de sobreposição, foco e camadas apareceram só em navegador real, com a
  suíte verde; por isso cada mudança visual é conferida à mão em Chromium.
- **Service worker** (modo offline e atualização do app): só é testável num telefone
  Android físico, à mão.
- **A chamada real à DeepL.** Os testes usam simulação; a API real foi exercitada uma
  única vez, em 16/08/2026.
- **Testes com banco de dados real** existem, mas não rodam no CI.

---

## 4. Segurança

O que foi feito, por quem e contra o quê:

- **Varredura nikto em 03/08/2026, contra o ambiente de desenvolvimento.** Nenhuma
  vulnerabilidade explorável. Faltavam seis cabeçalhos de segurança, corrigidos no
  mesmo dia.
- **Revisão de autenticação em 16/08/2026** (`docs/SECURITY-REVIEW.md`): leitura do
  código e sondagem de uma instalação local e dos hosts de desenvolvimento.
  Confirmado: rotas protegidas recusam acesso anônimo, tokens forjados são
  rejeitados, sessão de cliente não acessa rotas da equipe interna nem o contrário,
  proteção CSRF ativa inclusive no login, CORS só para origens permitidas, a
  recuperação de senha não revela se um e-mail existe, e há limite de tentativas de
  login por IP.
- **Cabeçalhos em produção, conferidos em 09/10/2026.** App e painel enviam os seis
  (CSP, HSTS de um ano com subdomínios, `X-Content-Type-Options`, `Referrer-Policy`,
  `X-Frame-Options`, `Permissions-Policy`). **A API não envia nenhum deles,
  inclusive HSTS.**
- **Segredos:** nenhum encontrado no repositório por busca de padrões conhecidos;
  `.env` está fora do versionamento.

**Limites.** Tudo acima foi feito pelo próprio desenvolvedor. Não houve teste de
invasão por terceiros, e a produção nunca foi varrida.

**Risco estrutural.** Os dois sistemas de login (equipe interna e clientes) assinam
os tokens com o mesmo segredo. O que separa uma sessão de cliente das rotas
administrativas é um campo do token e a verificação que o lê. Funciona e está
testado, mas uma rota nova registrada sem a verificação certa atravessa essa
fronteira.

---

## 5. LGPD

- **Política de privacidade** reescrita em 29/08/2026 nos três idiomas: base legal
  por finalidade (art. 7º), transferência internacional (art. 33), direitos do
  titular (art. 19), comunicação de incidente (art. 48), restrição a maiores de 18
  anos e prazos de retenção.
- **Controlador:** ALEXANDRE AULER KRABBE LTDA, CNPJ 35.340.897/0001-87.
  **Encarregado:** Samuel de Oliveira Krabbe — o próprio desenvolvedor.
- **Retenção:** os registros de login guardavam IP sem prazo. Um gatilho no banco
  agora apaga o que passa de seis meses, o prazo do Marco Civil (art. 15).
- **Aceite registrado no servidor**, com titular, versão do documento e data/hora.
  Antes ficava só no navegador, o que não serve como prova (art. 8º, § 2º).
- **Limites:** a política foi redigida pelo desenvolvedor; não há registro de revisão
  por advogado. Quem assumir o sistema assume também o papel de Encarregado, e a
  política precisa ser republicada com o novo nome — nada no sistema lembra disso.

---

## 6. Propriedade do código e licenças

- **Titular dos direitos: o desenvolvedor.** O arquivo `LICENSE` do repositório
  declara o código, a documentação, a identidade visual e o esquema do banco como
  propriedade de **Samuel de Oliveira Krabbe, pessoa física**, com todos os direitos
  reservados.
- **Base legal.** Pela Lei nº 9.609/1998 (Lei do Software), art. 4º, o programa
  pertence ao empregador ou contratante quando é desenvolvido dentro de contrato de
  trabalho ou de prestação de serviços que tenha esse desenvolvimento por objeto; e
  pertence com exclusividade a quem o desenvolveu quando é criado sem relação com
  contrato desse tipo e sem uso de recursos, informações, materiais ou equipamentos
  da empresa (§ 2º). O Sator se enquadra no segundo caso: não houve contrato de
  trabalho nem de prestação de serviços com a empresa para desenvolvê-lo, o
  desenvolvedor não foi remunerado pela empresa para isso, e foram usados
  computador, contas e tempo próprios dele. A proteção não depende de registro (art. 2º, § 3º); o registro
  no INPI é opcional e serve como prova de data e autoria.
- **A empresa.** ALEXANDRE AULER KRABBE LTDA é a controladora dos dados perante a
  LGPD e opera o sistema com autorização do titular. Essa autorização ainda não está
  formalizada em contrato. Um contrato de licença de uso, ou de cessão, dá segurança
  às duas partes: à empresa, para continuar usando e evoluindo o sistema mesmo que a
  manutenção mude de mãos; ao titular, para deixar claros os termos. É também o
  documento que uma avaliação de valor, uma compra ou um investimento vão pedir.
- **Contas.** O repositório no GitHub (privado) e o projeto na Railway estão em contas
  pessoais do desenvolvedor. As contas da Vercel, Cloudflare, Resend, DeepL e MaxMind
  e o registro do domínio não foram verificados.
- **Assistência de IA.** Parte do código foi escrita com assistência de IA (seção 8).
  A proteção por direito autoral de trechos gerados por IA não está pacificada no
  Brasil; é mais um ponto para a revisão jurídica, não um impedimento conhecido.
- **Componentes de terceiros.** O sistema usa bibliotecas de código aberto, listadas
  com a licença de cada uma em `docs/THIRD_PARTY_LICENSES.md` (gerado
  automaticamente). Todas são de licença permissiva — MIT, Apache-2.0, BSD, ISC; nos
  frontends, uma é MPL-2.0 (`@vercel/analytics`), que só obriga a publicar alterações
  feitas nos arquivos dela, e nenhuma foi alterada. Não há GPL nem AGPL. Nada nelas
  impede o uso comercial de um sistema fechado.

Este relatório descreve o que está registrado; não é parecer jurídico.

---

## 7. Operação

- **Publicação.** A API publica sozinha a partir do `main`, mas só quando o commit
  altera `api/` e o CI está verde (ver seção 3); fora disso, o deploy é manual. Os
  dois frontends, na Vercel, **não esperam o CI** — por isso frontend e API podem
  ficar em versões diferentes. Aconteceu em 02/09: app na 5.2.0, API na
  5.1.11.
- **Armadilha de deploy.** A Vercel só reconstrói um frontend se o *último* commit
  tocar nele. Um commit só de documentação por cima faz o build ser pulado sem aviso.
  Está documentado, não automatizado.
- **Versões.** O número de versão maior é o prefixo das rotas da API (`/api/v5`). Por
  convenção, mudança incompatível sobe esse número e obriga a republicar os
  frontends. É convenção; nada impede uma quebra sem a troca de versão.
- **Atualização do app nos celulares:** silenciosa, aplicada ao abrir o app ou ao
  voltar a ele depois de 30 minutos em segundo plano, nunca durante o uso. Um
  telefone que fica aberto roda a versão anterior até lá.
- **Ambientes:** só produção. A API de desenvolvimento foi desativada por decisão em
  07/10/2026; os frontends de desenvolvimento continuam no ar, sem backend. Sem
  ambiente intermediário, uma mudança vai da máquina do desenvolvedor direto para
  produção.
- **Backup do banco: não existe.** Uma perda do banco na Railway perde todos os
  cadastros — cultivares, parceiros, marcas, padrões, usuários e registros de aceite.
- **Monitoramento e alertas:** nenhum. Erro em produção ou deploy
  bloqueado só é percebido se alguém olhar.
- **Base de geolocalização:** baixada de novo a cada deploy (~60 MB), contra uma cota
  gratuita de 30 downloads por dia. A correção (volume persistente) não foi feita.
- **Dependências:** 14 atualizações do Dependabot abertas. Entre elas, saltos de
  versão maior: TypeScript 5.9 → 7.0, ESLint 9 → 10, Go 1.25 → 1.27, imagem Alpine
  3.20 → 3.24. Nenhuma foi aplicada desde 29/08/2026.

---

## 8. Riscos, do maior para o menor

1. **Desenvolvedor único.** Todos os commits são de uma pessoa. Parte substancial
   do código foi escrita com assistência de IA (Claude Code), sob supervisão e
   revisão do desenvolvedor; a marcação `Co-Authored-By` aparece
   em só 10 commits e não indica onde houve assistência. Não existe hoje segunda
   pessoa capaz de manter o sistema. Nenhuma métrica de código compensa isso.
2. **Nenhum backup do banco de dados** (seção 7). Uma perda na Railway não tem
   recuperação.
3. **Uso pela empresa ainda não formalizado em contrato** (seção 6). Hoje funciona
   pela autorização do titular; o contrato dá segurança às duas partes,
   principalmente se a manutenção mudar de mãos.
4. **CI vermelho por oito semanas sem diagnóstico**, com deploys bloqueados em
   silêncio (seção 3). A causa está corrigida; o risco que fica é que nada avisa.
5. **Dependências atrasadas**, com atualizações maiores acumulando (seção 7).
6. **Nenhum monitoramento**, e nenhum ambiente além de produção (seção 7).
7. **Segurança validada só internamente** e segredo de token compartilhado entre os
   dois logins (seção 4).
8. **Encarregado LGPD é uma pessoa, não um cargo** (seção 5).
9. **Código duplicado entre os dois frontends**, por decisão, contido por verificação
   automática.

---

## 9. Pendências conhecidas

**Operacionais (afetam a manutenção hoje):**

- Refazer as 14 atualizações de dependência sobre o código com a correção do CI, e
  então avaliá-las e aplicá-las.
- Criar backup do banco de dados.
- Formalizar em contrato o uso do sistema pela empresa — licença ou cessão (seção 6).
- Definir alertas mínimos (erro em produção, deploy bloqueado).
- Tirar do ar os frontends de desenvolvimento, que ficaram sem backend.
- Volume persistente para a base de geolocalização.
- Confirmar a configuração de CORS do armazenamento de imagens para o painel
  (pendente desde 02/09/2026): sem ela, a medição de contraste do logo não aparece
  para logos já salvos.
- A lista de pendências em `docs/STATUS.md` inclui conferências em navegador desde a
  versão 5.1.11 (29/08/2026) que não foram registradas como feitas.

**Funcionais:**

- Memória de cálculo no PDF — a lógica existe, falta ligá-la ao gerador.
- Teste automatizado da tradução contra a API real.
- Ícone do app em vetor (hoje só existe em PNG) e carregamento sob demanda dos
  documentos legais no painel — melhorias menores.

---

## 10. Documentação

Em inglês, escrita para quem assume o sistema sem contexto. Textos do produto e
documentos legais em português.

| Arquivo | Conteúdo | Linhas |
|---|---|---|
| `docs/HANDOFF.md` | O sistema inteiro: regras de negócio, autenticação, eventos, deploy, procedimentos. Ponto de partida. | 543 |
| `docs/STATUS.md` | Pendências abertas e histórico das decisões, inclusive as revertidas e por quê. | 2.140 |
| `docs/SECURITY-REVIEW.md` | O que foi testado, o que resistiu, o que foi corrigido, o que ficou. | 225 |
| `CLAUDE.md` | Regras fixas e armadilhas conhecidas do repositório. | 237 |
| READMEs de `api/`, `app/`, `admin/` | Comandos, configuração e armadilhas de cada parte. | 209 / 216 / 189 |

`STATUS.md` é longo e organizado como diário: a seção do topo é o que está aberto, o
resto é histórico para consulta.

---

## 11. Como os números foram medidos

- **Linhas de código:** `wc -l` sobre os arquivos `.go`, `.ts`, `.tsx`, `.sql`,
  `.html` e `.css` versionados em `api/`, `app/` e `admin/`. Excluídos: dependências,
  arquivos de lock e o código gerado pelo sqlc (3.735 linhas). Teste = arquivos
  `_test.go` e `.test.ts(x)`; o resto conta como produção.
- **Testes:** backend = linhas `--- PASS` de `go test -v ./...` (inclui subtestes de
  tabela); frontends = total do Vitest. Rodados em 09/10/2026.
- **Commits:** `git rev-list --count 7885f46`, incluindo 20 commits de merge.
- **Produção:** `GET /health` da API, cabeçalhos HTTP dos três hosts, registros de
  deploy da Railway e histórico do GitHub Actions, consultados em 09/10/2026.
