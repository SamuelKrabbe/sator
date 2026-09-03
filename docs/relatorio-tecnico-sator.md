# Relatório Técnico — Sator

**Data:** 02/09/2026 · **Código analisado:** branch `development`, versão `5.2.0`

Todo número foi medido no repositório nessa data, com ferramentas de linha de comando
padrão, e é reproduzível por qualquer pessoa com acesso ao código.

---

## 1. O sistema

Sator calcula **SPV — Sementes Puras e Viáveis** para empresas de sementes
forrageiras, e mantém o cadastro de cultivares, parceiros, marcas e a identidade
visual de cada uma nos relatórios que gera.

| Aplicação | O que é | Quem usa |
|---|---|---|
| **Backend** (`api/`) | Serviço Go + PostgreSQL. Fonte da verdade das regras de negócio. | As duas aplicações abaixo |
| **App do cliente** (`app/`) | Progressive Web App, funciona offline | Vendedores em campo |
| **Painel** (`admin/`) | Progressive Web App, sem modo offline | Equipe interna |

Três aplicações independentes, sem código compartilhado entre elas. Progressive Web
App: instala pelo navegador, vira ícone na tela inicial, abre em tela cheia, não
passa por loja de aplicativos. Não existe versão nativa.

---

## 2. Funcionalidades

**Cálculo e relatório (app do cliente)**

- Entrada: cultivar, padrão de marca (ou PMS — Peso de Mil Sementes digitado),
  pureza, viabilidade, germinação, kg/ha, espaçamento entre linhas, preço por kg.
- Saída: sementes puras e viáveis por m² e por metro linear, plantas estabelecidas
  por m² e por metro linear, investimento por hectare.
- **Comparação** de dois cálculos em até dez indicadores — plantas por hectare,
  custo por hectare, custo por 1.000 plantas, índice de eficiência e outros. O
  veredito usa três deles; o resto é informativo.
- **Memória de cálculo:** folha com a aritmética passo a passo — valores digitados,
  fórmula de cada etapa já com os números substituídos, resultado com três casas
  decimais. Permite ao cliente refazer a conta no papel.
- **PDF** gerado no próprio celular, sem passar pelo servidor, com a marca d'água da
  marca do usuário. Para cultivares BRS (licenciamento restrito), leva duas marcas.

**Cadastro (painel)**

- Cultivares e detalhes agronômicos, parceiros, marcas, usuários e permissões.
- **Padrões de marca:** conjuntos de valores de PMS por cultivar, copiáveis ou
  compartilháveis entre marcas.
- **Espécies:** lista fixa de 19 binômios de forrageiras brasileiras, no código.
- **Fundo do logo:** cada parceiro e cada marca escolhe entre fundo claro e escuro,
  porque a arte enviada é tinta fixa e não pode ser recolorida. Já no envio do
  arquivo o painel mostra o logo ampliado sobre o fundo escolhido, mede o contraste
  de cada fundo e recomenda um; depois o mesmo exame pode ser reaberto pelo cadastro,
  com a marca d'água do PDF ao lado. Foi o que resolveu uma marca cuja palavra branca
  era invisível em produção.

**Comum às duas aplicações**

- Dois sistemas de autenticação separados — equipe interna e usuários de marca — com
  sessão, renovação de token e proteção CSRF.
- Três idiomas (pt/en/es), com detecção pelo navegador e troca manual, documentos
  legais inclusos. Atualização de tela em tempo real via SSE: alteração no painel
  aparece nas telas abertas sem recarregar.
- Imagens (parceiro, marca, usuário) em storage compatível com S3, sem URL pública —
  acesso só por link assinado e temporário. Aceita PNG, JPEG, GIF, WebP e SVG, e
  converte tudo para PNG. O fundo sobre o qual cada logo é pintado é gravado junto,
  e vale para as duas aplicações.
- Textos agronômicos traduzidos automaticamente (DeepL) e gravados por idioma.
- Telemetria de login por marca, com geolocalização resolvida por base MaxMind
  baixada pelo próprio servidor — nenhum IP sai para terceiros.

**Modo offline (só no app do cliente)**

- Cultivares, padrões, parceiros e detalhes ficam em IndexedDB, separados por marca;
  o app continua calculando e gerando PDF sem rede.
- O único dado criado offline é o formulário de feedback, que fica em fila até a
  conexão voltar. O resto é somente leitura no cliente, então não há conflito de
  edição a resolver. *Limite:* o SSE é ao vivo — quem estava desconectado quando algo
  mudou só vê o dado atualizado na próxima abertura.

---

## 3. Tamanho

| Métrica | Valor |
|---|---|
| Linhas de código versionado | **60.459** |
| — produção | 40.828 |
| — teste | 19.631 |
| Código gerado por ferramenta (sqlc), fora da conta | 3.735 |
| Documentação em Markdown | 15.042 linhas |
| Migrações de banco | 26 |
| Rotas de API registradas | 61 |
| Arquivos de teste | 154 |
| Casos de teste | 1.012 |
| Pipelines de CI | 4 |
| Commits em `main` | 1.052 |
| Período | 10/01/2026 → 02/09/2026 (~7,7 meses) |

| | Produção | Teste | Arquivos de teste | Casos de teste |
|---|---|---|---|---|
| `api/` | 12.105 | 6.692 | 46 | 323 |
| `app/` | 13.592 | 7.469 | 65 | 407 |
| `admin/` | 15.131 | 5.470 | 43 | 282 |

Excluídos da contagem: dependências, arquivos de lock e o código gerado pelo sqlc.
Os 323 casos do backend incluem subtestes de tabela. Uma linha de teste para cada
duas de produção.

---

## 4. Stack

**Backend**

- Go 1.25, PostgreSQL. Sem framework web — roteamento pelo `net/http` da biblioteca
  padrão, migrações por Goose, consultas SQL explícitas convertidas em Go tipado pelo
  sqlc, sem ORM.
- 13 dependências diretas, nenhuma legada. Composição explícita num único arquivo,
  sem injeção automática.
- Cada escrita grava o dado e o evento de auditoria na mesma transação, e só depois
  notifica os clientes conectados.

**Frontends**

- React 19, TypeScript 5.9, Vite 7, Chakra UI 3 (fixado em 3.36.1 nas duas), Vitest 4.
- Service worker próprio, não gerado por plugin, para o modo offline e a atualização
  de versão.
- React 19 e Chakra 3 são recentes e diferentes o bastante das versões anteriores
  para exigir familiaridade específica — conhecer React em geral não basta.

**Serviços externos:** Railway (backend e banco), Vercel (dois frontends, mais
métricas de uso via Vercel Analytics no app do cliente), Cloudflare R2 (imagens),
Resend (e-mail), DeepL (tradução), MaxMind (base de geolocalização, baixada e lida
localmente). Os fornecedores de hospedagem, armazenamento, e-mail e geolocalização são
sediados nos Estados Unidos; a DeepL é alemã. A Vercel serve os dois frontends a
partir da borda de São Paulo. O e-mail sai por API HTTPS, não SMTP, porque a
hospedagem bloqueia saída SMTP.

---

## 5. Testes e CI

- **1.012 casos automatizados, todos passando em 02/09/2026.** O backend roda com
  detector de concorrência (`-race`).
- **Quatro pipelines no GitHub Actions**, por push e por pull request, filtrados por
  caminho: `api-ci` (formatação, `go vet`, testes, build), `app-ci` e `admin-ci`
  (tokens de design, testes, build, hashes de CSP, service worker), e
  `cross-app-guards`.
- `cross-app-guards` compara byte a byte os sete arquivos que precisam ser idênticos
  entre as duas aplicações: sem pacote compartilhado, é o build que impede a
  divergência silenciosa, em vez da disciplina de quem edita.
- **Dependabot** semanal em cinco ecossistemas (Go, Docker, npm ×2, GitHub Actions),
  abrindo PR contra o branch de trabalho, nunca direto na produção.

**O que os testes não cobrem, declarado no próprio projeto:**

- **A chamada real à API de tradução.** Todos os testes usam dublê; a DeepL foi
  exercitada uma vez contra a API real em 16/08/2026, e essa execução é a evidência.
- **Comportamento visual.** Os testes de tela rodam em jsdom, que não pinta nada, e
  não valem como evidência para camadas, foco, portais ou ordem de pintura. Doze
  defeitos deste projeto apareceram só em navegador real, com a suíte verde — por
  isso a verificação em navegador é tratada como requisito.
- **Service workers**, que exigem um telefone Android físico.

---

## 6. Segurança

- **Varredura nikto, 03/08/2026**, contra os ambientes de **desenvolvimento**
  (produção ficou fora do escopo). Nenhuma vulnerabilidade explorável. Faltavam seis
  cabeçalhos de segurança padrão (CSP, HSTS, `X-Content-Type-Options`,
  `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`), corrigidos no mesmo
  dia. Os seis foram conferidos nos **dois hosts de produção** em 01/09/2026 e estão
  presentes, com HSTS de um ano incluindo subdomínios e `frame-ancestors 'none'`.
- **Revisão de autenticação, 16/08/2026** (`docs/SECURITY-REVIEW.md`): leitura
  estática mais sondagem de uma instalação local e dos hosts de desenvolvimento.
  Resistiram ao teste: acesso anônimo bloqueado em toda rota protegida, tokens
  forjados rejeitados, a fronteira entre os dois tipos de sessão respeitada nos dois
  sentidos, CSRF rejeitado inclusive nas rotas de login, CORS refletido só para
  origens permitidas, sem enumeração de usuários na recuperação de senha, e limite de
  tentativas de login por IP nos dois sistemas.
- **Ponto de atenção estrutural:** os dois sistemas de autenticação assinam com o
  mesmo segredo JWT. O que separa uma sessão de marca das rotas administrativas é um
  campo do token e o middleware que o verifica. Funciona e está testado, mas concentra
  risco — um terceiro sistema de autenticação, ou uma rota registrada sem o middleware
  certo, atravessa a fronteira.
- **Segredos:** nenhum no repositório. Varredura por padrões conhecidos não retorna
  nada, `.env` está fora do versionamento, e o que se versiona são arquivos de exemplo
  com valores marcadores.

---

## 7. LGPD

- Política de privacidade reescrita em 29/08/2026 nos três idiomas para atender à Lei
  nº 13.709/2018: base legal por finalidade (art. 7º), transferência internacional
  (art. 33, II), direitos do titular com os prazos do art. 19, comunicação de
  incidente (art. 48), restrição a maiores de 18 anos e tabela de prazos de retenção.
- **Controlador e Encarregado nomeados** nas nove cópias da política (três idiomas ×
  `docs/`, app e painel — cada aplicação embarca a sua para funcionar offline).
  Controlador: ALEXANDRE AULER KRABBE LTDA, CNPJ 35.340.897/0001-87. Encarregado:
  Samuel de Oliveira Krabbe.
- **Retenção com prazo.** Os eventos de login guardavam IP sem limite de tempo — a
  maior exposição do banco. Um gatilho no PostgreSQL apaga o que passou de seis meses,
  prazo que o Marco Civil (Lei nº 12.965/2014, art. 15) obriga a guardar.
- **Aceite registrado no servidor**, com titular, tipo de titular, versão do documento
  e data/hora, e índice único por titular e versão. Antes existia só no navegador, o
  que não serve como prova — o art. 8º, § 2º põe o ônus sobre o controlador.

---

## 8. Operação

- **Hospedagem:** backend e banco na Railway, os dois frontends na Vercel. Cada
  serviço publica sozinho a partir do branch de produção, e só publica se as
  verificações automáticas daquele commit passarem.
- **Compatibilidade:** o número de versão maior é o prefixo de rota da API, então uma
  mudança que quebre compatibilidade força uma rota nova e um redeploy dos frontends.
  Não é possível quebrar um cliente antigo em silêncio.
- **Atualização do app nos celulares:** silenciosa e aplicada só na abertura — sem
  aviso, sem botão, nunca no meio de uma sessão, porque o usuário está vendendo com o
  app aberto. A versão nova baixa em segundo plano e assume na próxima abertura, ou
  depois de 30 minutos parado. O compromisso: um telefone aberto o dia inteiro roda a
  versão de ontem até ser aberto de novo.

---

## 9. O que falta construir

O plano de reformulação de navegação e sistema visual está concluído, e com ele os
dois planos antes despriorizados: internacionalização dos detalhes de cultivar e
telemetria de login.

1. **Apêndice em PDF da memória de cálculo.** O gerador já é uma função pura e ciente
   de idioma, escrita para o PDF poder consumi-la; falta ligar as duas.
2. **Teste automatizado da tradução contra a API real** — hoje a evidência é uma
   execução única.
3. **Original vetorial do ícone do app** — o conjunto de ícones é todo raster (PNG e
   ICO), sem master vetorial, o que impede um favicon SVG transparente.
4. **Carregamento sob demanda dos documentos legais no painel**, como o app já faz.
   Custo de tamanho inicial, não defeito.
5. **A designação de Encarregado acompanha o sistema.** Hoje é o próprio desenvolvedor.
   Quem assumir a manutenção assume o encargo do art. 41, e a política precisa ser
   republicada com o novo nome na transferência. Nada no código lembra disso.

---

## 10. Limitações e riscos

- **Desenvolvedor único.** Os 1.052 commits de `main` são de uma pessoa (duas
  identidades Git da mesma pessoa). Parte substancial do código foi escrita com
  assistência de Inteligência Artificial (Claude Code) sob supervisão e revisão do
  desenvolvedor; o rastro `Co-Authored-By` marca apenas 11 commits e **não** indica
  onde houve assistência. Não há hoje segunda pessoa com conhecimento profundo do
  sistema. É o maior risco do projeto, e nenhuma métrica de código o compensa.
- **Zero código compartilhado entre as três aplicações** — decisão deliberada, contida
  por verificação automática byte a byte. Ainda assim, uma correção nos dois frontends
  é feita duas vezes.
- **SSE é ao vivo** — quem estava desconectado não recebe a notificação depois.
- **A base de geolocalização é baixada de novo a cada deploy** — vive no contêiner,
  então cada deploy puxa ~60MB contra a cota gratuita de 30 downloads por dia. A
  correção é um volume persistente.
- **Fora de escopo por decisão:** pagamentos, cadastro público de usuários, aplicativo
  nativo e multi-inquilino.

---

## 11. Documentação

Documentação em inglês, para quem assume o sistema sem contexto prévio; o texto de
produto e os documentos legais permanecem em português.

| Arquivo | Conteúdo | Linhas |
|---|---|---|
| `docs/HANDOFF.md` | O sistema inteiro: regras de negócio, autenticação, modelo de eventos, deploy, runbook. Ponto de partida. | 543 |
| `docs/STATUS.md` | Estado do branch, dívidas abertas, histórico das decisões — inclusive as revertidas, com a medição que motivou a reversão. | 1.954 |
| `docs/SECURITY-REVIEW.md` | O que foi testado, o que resistiu, o que foi corrigido, o que ficou. | 225 |
| `CLAUDE.md` | Regras fixas e armadilhas conhecidas do repositório. | 216 |
| `api/`, `app/`, `admin/` READMEs | Comandos, configuração e armadilhas de cada componente. | 209 / 216 / 189 |
| Políticas, termos e licenças de terceiros | Documentos legais nos três idiomas; atribuição gerada automaticamente. | — |

14.062 linhas ao todo, sem contar este relatório nem o arquivo de licenças de
terceiros.
