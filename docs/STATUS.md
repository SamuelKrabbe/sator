# Estado, dívida aberta e o porquê das regras

O `CLAUDE.md` traz as regras. Este arquivo traz o estado dos branches, o que
está aberto e o motivo por trás das regras. O histórico fica no git: confira
`git status` e `git log` antes de confiar num hash daqui. O documento de
passagem do sistema é o `docs/HANDOFF.md`, não este.

## Estado atual

- Em 2026-12-28, `main` e `development` estão na 5.35.4 (backup diário, imagem
  regravada no reenvio). Última migration: `00040`. `LEGAL_VERSION`: `2026-10-19.3`.
- Tags de rollback: `v5.29.0` (a mais nova) e `v5.13.3`.
- O CI roda só em push para `main` e em PRs para os dois branches (desde
  2026-10-30). Um commit enviado só para `development` não passa por CI.

## Pendências do dono e de operação

- **Backup diário ligado em 2026-12-28.** Serviço `sator-backup` na Railway, 06:00
  UTC (`backup/README.md`). O primeiro arquivo foi baixado e restaurado: 23 tabelas,
  as mesmas contagens do dump manual do dia, 20 logos íntegros. O plano Hobby não
  tira snapshot de volume, então este é o único backup automático.
- **Duas linhas de `images` sem arquivo no R2** (`22f01708...` e `33e15089...`, de
  2026-07), já sem dono no dump de 2026-08-28. Inofensivas: reenviar um hash
  conhecido regrava o arquivo.
- **Serviço `reader`.** Existe na Railway (root `/reader`, branch `development`,
  rede privada). `dev-sator-api` e `sator-api` têm `READER_URL` e `READER_TOKEN`.
  Em 2026-12-28 o preenchimento da BRS Piatã funcionou no admin do dev.
- **A política de privacidade ainda cita a DeepL** como operadora, e não diz que
  dados apagados seguem até 30 dias nos backups. O texto depende de decisão do
  dono.
- **Fontes da Aruana.** Recadastrar os sete links de referência no formato da
  5.33.
- **Códigos de teste.** Marcar os códigos do dono como teste no console. Depois
  de marcar, o dono entra de novo em cada aparelho de teste (marcar encerra as
  sessões do código).
- **Confirmações jurídicas da 5.29**, pendentes com o dono:
  - foro de Campo Grande/MS;
  - retenção de 1 ano da caixa de suporte;
  - o motivo para guardar negociações por 5 anos;
  - que o `SUPPORT_EMAIL` de produção é a caixa do Gmail;
  - o Gmail não tem DPA e o Google Workspace tem. A seção de transferência não
    alega cláusulas-padrão da ANPD, porque ninguém conferiu os DPAs dos
    fornecedores; ela se apoia no art. 33, IX e nos termos de tratamento.
- **Controlador e Encarregado.** O controlador é ALEXANDRE AULER KRABBE LTDA (AK
  Soluções Integradas), CNPJ 35.340.897/0001-87, Rua Cinderela 152, Carandá
  Bosque, Campo Grande/MS, 79032-520. O Encarregado (art. 41) é o Samuel, em
  `suporte.calculadoraspv@gmail.com`, que também é o suporte geral. Os dois
  passam junto com o sistema. Quem assumir precisa republicar a política com o
  novo nome. As nove cópias ficam em `docs/` e em `features/legal/assets/` de
  cada app.
- **Migration `00028`** cria o índice único em `lower(email)` só se não houver
  colisão. Com duplicata só de caixa em produção, ela loga um WARNING e pula.
  Confira o log do deploy.
- **GeoIP.** O banco do MaxMind fica no filesystem do contêiner. Cada deploy
  baixa ~60MB contra o limite grátis de 30 downloads/dia. Um volume da Railway
  resolve; um serviço em crash loop queima a cota antes.

## Dependências

Atualização manual, sem Dependabot. A última foi em 2026-12-28: `npm audit` de 32
para 4 avisos no `app/` e de 30 para 4 no `admin/` (todos moderados, só no build, sob
o `vite-plugin-pwa`); `govulncheck` de 15 para 0 na `api/` e 0 no `reader/`.

- **`pdfjs-dist` fica em `~5.5.207`.** O GHSA-hq66-cqwq-w95j atinge da 5.6.83 até
  antes da 6.2.108. A 6 corrige, mas exige Safari 18: sem `Promise.withResolvers`
  (iOS anterior ao 17.4), a prévia do PDF cai no texto de navegador sem suporte.
- **`eslint-plugin-react-hooks` fica em `~7.0.1`.** A 7.1 acusa 37 `setState` em
  efeito que já existiam.
- **Chromium do `reader/` (160).** A CI não abre navegador: ao trocar a tag, rode o
  teste `chromium_e2e` e compare uma leitura real com a da imagem anterior.
- **Saltos de versão maior não feitos:** TypeScript 7, ESLint 10, Vite 8, Vitest 5,
  motion 15, vite-plugin-pwa 2 e jsdom 31.

## Dívida de código

**Detalhes de cultivar (5.30–5.33)**

- Uma migration de limpeza ainda vai remover as colunas anteriores à `00039`,
  as quatro colunas `source*` que a `00040` manteve e `seeding_rate_kg_spv_ha`, que
  nenhum código lê nem grava desde 5.34.
- Rollback para 5.32: a imagem 5.32 lê as colunas `source*` como estavam no
  upgrade, e as edições dela se perdem na 5.33 (o backfill rodou uma vez). Um
  rollback que vá receber edições roda `goose down` antes: ele copia a primeira
  fonte de volta, e a volta para 5.33 refaz o backfill.
- De propósito: a calculadora não recusa cultivar de muda, e o PDF de comparação
  não tem bloco Cultivares.
- No diálogo de edição, erros e estado "tocado" são indexados por posição. Depois
  de mover uma fonte, um erro pode ficar no vizinho até ser corrigido.
- O arquivo de exportação está na versão 2. Um arquivo versão 1 (5.32) é
  recusado; exporte de novo.

**Admin**

- `PartnerDialog` envia nome e descrição sem `trim`.
- Há vários ciclos de barrel dentro de features (um arquivo importando o próprio
  `index.ts`) em cultivars, partners, standards, legal e `utils`.
- Um guard de toast que dispara sem condição está longe da precondição dele.
  Hoje é inalcançável.

**Revisão jurídica (5.29)**

- O e-mail de feedback leva o código de acesso inteiro.
- `feedback_queue` não expira e sobrevive ao logout.
- Logins de staff não são registrados. O art. 15 do Marco Civil exige 6 meses de
  registros de acesso.
- `legal_acceptances` não tem FK nem poda. A política promete até 5 anos após o
  fim da relação; as linhas de usuário ou código apagado ficam para sempre.
- `docs/LEGITIMATE_INTEREST_ASSESSMENT.md` é anterior às bases do art. 7, IX e
  aos resumos em texto.
- Os documentos legais não são separados por app; só o conteúdo compartilhado é
  atualizado.

**Negociações e uso**

- O outbox guarda nome de cliente e fazenda em IndexedDB sem criptografia por até
  30 dias e sobrevive ao logout. Escolha deliberada para não perder um envio; a
  política diz isso.
- "Anonimizar todas deste cliente" casa o nome com `trim` e sem diferenciar
  caixa, mas exato. Um erro de grafia é outro cliente.
- Uma negociação sobrevive ao código ou à marca com o nome da época (FKs `ON
  DELETE SET NULL`, nomes como snapshot). Só a poda de 5 anos ou a anonimização
  apagam o nome do cliente.
- As podas por trigger rodam no insert, como a `00024`. Um sistema parado guarda
  linhas vencidas até o próximo insert.
- A view `negotiation_quotes` (`quote_key`, `00035`) varre a tabela inteira por
  funções de janela; o índice em `delivered_at` não ajuda mais. Se os relatórios
  ficarem lentos, materialize as cotações na escrita. A mesma cotação enviada a
  dois clientes conta uma vez.
- Nada limita os device ids por código: um cliente pode inflar a própria contagem
  de aparelhos.
- Um período que começa no meio do mês na era dos rollups lê o mês inteiro. A
  nota `rollup` da página avisa.

**App**

- O histórico abre com uma long task de 430ms e 240ms na primeira tecla. O custo
  é o Chakra/zag montando 30 menus, não a formatação (medido com CPU 6x).
- `formatCurrency` imprime `US$` sobre o número sem conversão fora do português.
  Risco aceito; a correção é em `utils/formatting.ts`.
- Sobras do axe: um `target-size` no resultado e um artefato de scroll em que a
  barra fixa cobre um botão.
- O ícone não tem master vetorial. Tudo em `public/` é raster corrigido à mão.
  Isso bloqueia um `favicon.svg` transparente e mantém a semente como círculo,
  não gota.
- Os toques no `admin/` ficam em 36–44px (tamanhos do Chakra), acima dos 24px do
  WCAG 2.5.8. Os recipes ficaram assim de propósito.

**Limites de taxa**

- Os limitadores ficam em memória, por processo. Isso pressupõe uma réplica.
  Escalar `dev-sator-api` ou a API de produção além de uma réplica multiplica os
  dois orçamentos; antes, mova `internal/auth/ratelimit.go` para estado
  compartilhado.
- O backstop global do login de marca cobra cada código errado, 100 por 15
  minutos. Cerca de 20 endereços fecham o login de marca por uma janela, e
  códigos de quatro dígitos seguem enumeráveis nesse ritmo. Os códigos continuam
  com quatro dígitos por decisão do dono (2026-10-17).

**Flakes vistos uma vez, sem causa**

- `admin/` "reactivates in one tap" falhou uma vez na 5.30.0 (`Unable to find
  role="menuitem" and name "Ativar"`). O dump do DOM veio truncado.
- `CultivarsTable > filters cultivars by the displayed trade genus` falhou uma
  vez (`role "combobox" and name /gênero/i`). O filtro só existe acima de `md`.
  Se voltar, olhe a resolução do `useBreakpointValue`, não a query.

## Verificações devidas

Nada abaixo foi visto no meio indicado. jsdom não conta.

**Num Android real**

- O gesto de voltar fechando sheets (5.31; só provado no Chromium) e as mudanças
  de histórico da 5.28.
- A barra de sistema escura e os toasts do `admin/` da 5.33.1. A splash só muda
  depois de reinstalar ou quando o Chrome renova o WebAPK (checado na
  abertura, cerca de uma vez por dia).
- A limpeza de cache com o worker parado, o preview de PDF num WebView antigo, o
  replay do SSE depois de perder sinal e o toast sobre o teclado real.
- Um ping de uso por dia com o app aberto duas vezes.
- Se o WhatsApp no Android mantém a legenda ou só a cópia colada chega.
- Wake lock, seletor de cultivar em 360px com teclado, ícone de offline depois
  de 5s, `beforeinstallprompt` sintético antes do load.
- Os PDFs para celular (5.17), o error boundary da 5.17.1 e o histórico da 5.18.
- `calc()`/`env(safe-area-inset-bottom)` do rodapé num celular de 390px.

**No navegador**

- A página Uso só foi vista com respostas stub, não com uma API populada.
- O diálogo de exportar comparação nunca rodou no navegador com
  `useCultivars`, `useAuth` e um logo real; a marca d'água BRS numa comparação
  não está provada de ponta a ponta.
- A checagem de rodapé e PDF da revenda (Task 14), que exige o banco local
  migrado e semeado.
- Os itens de desktop da 5.1.11 em `www.calculadoraspv.com.br` em tela cheia:
  `BottomSheet` como diálogo de 1100px, ícones do `ClientDataHeader`, posição
  vertical dos diálogos, rail desde `md`.
- O layout de janela larga (painel de resultado, lista e detalhe de cultivares,
  tabelas da comparação) com dados reais; só foi visto no Chromium com stubs.
- O material claro do toast nos apps reais (só num render isolado).
- Se o `navigate` imperativo de `clearSession` vence o redirect do
  `ProtectedRoute` quando a desativação chega numa rota protegida.
- O clique em Suporte no popover de desktop, isolado.
- O contraste da placa de logo do AccountPanel com arte real enviada.
- As superfícies autenticadas do `app/` com ícones Material, e a linha de
  espécie no card mobile de cultivar.
- O gate de screenshots da P5b Task 9 (390/1440 × claro/escuro dos diálogos,
  painel de conta e nav).

**Contra Postgres**

- `TestCultivarSpecies` (tag `integration`) não tem registro de execução.

## Como verificar fora do jsdom

### Service worker num Android real (adb + CDP)

Só um aparelho real testa service worker de verdade.

1. Gere o `dist/` e sirva por `adb reverse`. `localhost` é contexto seguro, então
   o worker é real.
2. Conecte com `adb forward tcp:9222 localabstract:chrome_devtools_remote` e o
   `connectOverCDP` do Playwright.
3. O worker não tem `clientsClaim`. O primeiro load nunca é controlado: registre
   e recarregue, ou `navigator.serviceWorker.controller` fica `null`.
4. Para testar update, gere outro build com outro `VERCEL_GIT_COMMIT_SHA` e chame
   `registration.update()`. Sem Vercel, `__BUILD_ID__` usa
   `Date.now().toString(36)`.
5. `ServiceWorker.stopWorker` reproduz o worker parado. Para o PWA congelado:
   mande para o fundo com um intent HOME e use `Page.setWebLifecycleState:
   frozen`.
6. Use um `<img>`, nunca `fetch()`, para testar a rota de imagens: só um elemento
   real tem `request.destination === 'image'`.
7. Resete o aparelho entre rodadas. Uma rodada herdou o worker quebrado da
   anterior e pareceu falha.
8. Não confie em medida tirada antes do precache terminar. Uma página carregada
   durante a instalação é legitimamente não controlada.

A mesma conexão serve para o PWA instalado em produção. Para quem só um aparelho
mostra o defeito, é a técnica certa.

### Fluidez de animação

Olho não é evidência. Na mesma conexão CDP, rode `Tracing.start` com
`disabled-by-default-devtools.timeline.frame`, `cc`, `gpu` e `viz`. Marque cada
abertura com `performance.mark` e conte os estados `PipelineReporter`
(`STATE_DROPPED`) e `RenderSurfaceReasonCount` por abertura. Conecte só a um page
id que surgiu depois do início, ou um swipe mata a rodada. `page.addStyleTag`
testa uma correção A/B sem deploy.

### Navegador e PDF

- Chromium pela skill `playwright-chromium`. Instale browsers pela CLI do próprio
  driver, nunca `npx playwright install`, que apaga builds de outras versões.
- Screenshot de *elemento* no Playwright corta no container de scroll. Canvas
  pela metade ali é artefato.
- PDF: extraia os bytes e renderize com `pdftoppm`, não confie no visualizador do
  app.
- No `vite preview`, `/_vercel/insights/script.js` cai no `index.html` e lança
  `Unexpected token '<'`. É artefato local; o arquivo existe no Vercel.
- Ao contar requisições, filtre só a API: `/standards/brs` também casa com o
  `standards/brsApi.ts` do Vite em dev.
- `body` é o box de scroll. Para overflow horizontal, olhe
  `document.body.scrollWidth`, não o da raiz.

### Stack local

- O prefixo da API é `/api/v{major}` e muda com o `VERSION`.
- Todo método não seguro precisa de um header `Origin` de `ALLOWED_ORIGINS`, ou o
  `csrfProtect` responde 403.
- `./run up` não sobe com migration pendente, e `./run migrate` precisa do
  postgres no ar. Suba antes só o serviço `postgres` do compose.

## Testes e CI

### Corridas assíncronas no CI (sete até agora)

Uma query ou asserção síncrona contra algo que um portal, fetch ou effect escreve
passa local e perde a corrida no runner mais lento do CI. Só a sétima reproduziu
local; nas outras o argumento é o mecanismo, não as rodadas. Pergunte qual escrita a
asserção disputa. Nunca adicione retry.

1. **Um fetch.** `app/` `CultivarList.test.tsx` "renders cultivar cards and opens
   details": as linhas de spec esperam o fetch de detalhes e as asserções
   estavam fora de `waitFor` (`109b9db`).
2. **Commit portalizado do `PageActions`.** `admin/` `CultivarsTable`: o
   `PageActions` portaliza no slot do header um commit depois do corpo, e o
   `getByText` síncrono perdia (`b0b05f3`).
3. **De novo o commit portalizado do `PageActions`**, em outro teste.
4. **Default de 5000ms numa sequência pesada.** O teste de ênfase do
   `SPVCalculator` rodava a sequência mais pesada do arquivo no default, e os
   dez vizinhos usam `}, 15000)`.
5. **Seed de `sessionStorage` sobrescrito por um effect de persistência.**
   `SignIn` semeava `spv-calculator-form` com `useSpvCalculator` montado, e o
   effect gravava o form vazio por cima. O `''` do CI era
   `emptyForm.cultivarName`, não uma chave ausente.
6. **`aria-describedby` lido antes do texto montar.**

7. **Cache do teste anterior.** O `fake-indexeddb` sobrevive ao teste, e o
   `PartnersProvider` pinta o cache antes da resposta do servidor. Em
   `CodesList > badges a test code` (2026-10-30) o `findByText('4321')` resolveu
   na linha velha; em `PartnersList > reactivates in one tap` (2026-12-28) o menu
   abriu no card velho, que sumiu, e o deploy da API 5.35.1 foi pulado. Este
   reproduz local: atrase o `getPartnersMock` em 150ms. O `setup.ts` do `admin/`
   apaga os bancos depois de cada teste.

### Corridas que só existem no jsdom

- zag não considera nada focável sem layout. Um select aberto devolve o foco ao
  próprio trigger quando o usuário toca o input, e o frame do `setFinalFocus`
  fechava um select que o avanço tinha aberto. O avanço espera um frame.
- O combobox do zag reescreve o input num effect entre teclas, e o CI perdia
  letras ("Joã iva" para "João Silva") mesmo com 20ms de atraso. O Chromium
  manteve todas as teclas com CPU 1x, 6x e 20x. Os testes colam o nome num único
  evento de input.

### Por que o worker do vitest morre sem teste falhando

O sintoma é `64 passed (65)` e `Worker exited unexpectedly`. Um timer ou uma
rejeição dispara depois do fim do arquivo, vira `uncaughtException`, e o handler
do `setup.ts` relança e derruba o worker. Causas já vistas:

- **Rede.** Sem stub de `fetch`, os bootstraps chamavam `VITE_API_BASE`
  (`api.example.com.br` no CI). Por isso os dois setups devolvem 503.
- **Diálogo aberto no fim do arquivo.** O focus trap do zag agenda um timer de
  retorno de foco que roda contra um `document` desmontado (`ReferenceError:
  document is not defined`, atribuído a outro arquivo). O cleanup do Testing
  Library roda depois do `afterEach` e rearma o timer, por isso o `setup.ts`
  chama `cleanup()` e cede um macrotask.
- **`ResizeObserver`.** O popper do zag dirige o `autoUpdate` do
  `@floating-ui` num rAF que sobrevive ao teste.
- **`scrollIntoView`.** Todo foco em `NumericField` adia um `scrollIntoView` por
  300ms. Local, o arquivo terminava ~200ms depois; no CI, o timer disparava no
  meio do próximo. `app-ci` ficou vermelho de 2026-08-15 a 2026-10-09 por isso
  (voltou a verde em `7885f46`). `src/utils/dom.test.ts` fixa o scroll adiado e
  um timer depois do unmount.

### Node 22

O CI usa Node 22. Lá, `new Response(new Blob(...))` com um `Blob` do jsdom lança
`object.stream is not a function`; no Node 24 passa. Isso deixou o `app-ci`
vermelho de 5.5.5 a 5.7.0, e a API ficou em 5.5.3. Rode as suítes com
`nvm exec 22` antes de commitar e faça stub de `fetch` com um objeto
`{ ok, status, blob }`.

## Deploy e branches

- **Por que só `main` dispara CI.** Em outubro de 2026 a conta bateu o limite do
  Actions: 390 execuções, ~1.390 minutos. A maior parte era o mesmo SHA
  construído duas vezes, porque `main` e `development` sobem juntos. O Dependabot
  era ~11% e foi removido; atualizações de dependência são manuais. Os alertas de
  segurança do repositório são outra configuração e continuam.
- **Wait for CI olha a suíte inteira do commit.** Um workflow de frontend
  vermelho marca o deploy da API como `SKIPPED`. Skips instantâneos sem `reason`
  são o watch path ignorando commits só de app; os que esperam em `WAITING` e
  depois pulam são o gate de CI. O registro só aparece com "Show Skipped".
- **O job de deploy do `api-ci.yml` foi removido.** Ele fazia POST de
  `environmentTriggersDeploy` com `serviceId` fixo em `dev-sator-api` em todo
  branch, e um redeploy forçado fura o watch path e o Wait for CI.
- **`development` atrasado põe o dev em versão velha.** Ele ficou 208 commits
  atrás, em 5.0.0. Faça fast-forward depois de cada entrega.
- **O `ignoreCommand` do Vercel** roda `git diff --quiet HEAD^ HEAD -- .`. Um
  merge `--no-ff` faz o primeiro pai ser a `main` antiga, então o diff cobre
  todos os commits do merge. Foi assim na 5.2.0, cujo último
  commit só tocava `admin/` e `docs/`.
- **Push aplica migrations.** A Railway faz deploy automático e a migration roda
  no banco do serviço antes de alguém olhar. Configure variáveis e backfills de
  que ela dependa antes do push.
- **Vercel não espera o Actions.** No merge da 5.2.0 o CI ficou vermelho, o app
  publicou 5.2.0 e a API ficou em 5.1.11 sem rodar a `00026`.
- **A API recusa campos desconhecidos.** Um frontend que manda um campo novo a
  uma API antiga recebe 400. Confirme que o deploy da API não ficou `SKIPPED`.

### Como `main` e `development` foram unidos (2026-08-28)

Os dois tinham raízes separadas (`05d7ba5` e `177313a`), e `git merge` recusa
isso. O merge foi montado à mão, sem force-push:

```sh
NEW=$(git commit-tree development^{tree} -p main -p development -m "...")
git merge --ff-only "$NEW"
```

A árvore ficou igual à de `development`, e as duas raízes são pais. Se um merge
voltar a recusar com *unrelated histories*, um branch foi recriado em vez de
ramificado.

`Design Tokens` na barra lateral do Actions é o workflow apagado
`design-tokens-ci.yml`, absorvido por `cross-app-guards-ci.yml` em `bcb0d91`. O
GitHub mantém a entrada de qualquer workflow com histórico.

## API

### Auth e sessões

- **IP do cliente vem de `X-Real-IP`, nunca de `X-Forwarded-For`**, cuja entrada
  mais à esquerda o cliente escreve. IPv6 limita por /64, porque um assinante tem
  um /64 inteiro. `TRUST_PROXY_HEADERS` é `true` em produção (confirmado
  2026-10-17).
- **Um 401 no refresh significa só "token não existe".** Falha de banco responde
  500. Um refresh apaga o token apresentado só depois de emitir o substituto, e
  um refresh de marca que falha na checagem de ativo por erro de banco responde
  500 (não 403) e ainda manda o cookie rotacionado.
- **Revogação durável.** `partner_brands.sessions_revoked_at` (`00023`) é lido
  junto com `is_active` em `GetBrandSessionGuardByID`. Um token com `iat`
  anterior recebe **403 `sessions_revoked`**. É 403 e não 401 porque o
  `withRefresh` tenta de novo um 401 pelo refresh e engole a falha. O carimbo usa
  `date_trunc('second', NOW())` porque `iat` tem precisão de segundo; um carimbo
  com fração derrubaria o login feito no mesmo segundo. Token sem `iat` falha
  fechado.
- **Trocar o código revoga** os refresh tokens na mesma tx. O diálogo de edição
  pergunta, com revogar como padrão, porque o código de 4 dígitos é a credencial
  inteira da marca. Não existe ação separada de "encerrar sessões": encerrar sem
  trocar o código só faz todos digitarem os mesmos quatro dígitos.
- **`session_revoked` vale para quem está ao vivo.** O frame não tem número, não
  persiste e não entra no replay. O `app/` também roda `getMe` ao voltar a ficar
  visível; é isso que desloga um celular pego depois. O carimbo `revokedAt` no
  cliente é consumido uma vez: um revoke que chega deslogado não derruba a
  próxima sessão.
- **Licença BRS.** `can_sell_brs` vem obrigatório na resposta de auth. Mudanças
  chegam às sessões pelo frame de controle `session_refresh`, não ampliando a
  allowlist de entidades: uma marca se acessa com um código de quatro dígitos
  adivinhado e não pode observar a gestão de marcas.
- **Reset de senha revoga sessões antes de gastar o token de reset.** Uma falha
  na revogação deixa a senha antiga e o link ainda válido.
- Emitir um refresh token poda os vencidos do sujeito. Apagar um usuário apaga os
  tokens dele; não há FK desde a `00013`.
- **Código de teste (5.27).** Staff libera um login por vez no menu do código:
  dez minutos, um uso (`00038`). Segue o "entrar sem 2SV por 10 minutos" do
  Google Workspace. Um código por e-mail foi rejeitado: segunda tela no app,
  inundação de e-mails por quem tem o código, e caixa de entrada é prova mais
  fraca que uma sessão de staff.

### SSE

`Broadcast` envia para um snapshot dos clientes. Por isso o canal `events` de um
stream nunca é fechado: um envio depois do close derrubava o processo. Eventos
de sessão de marca vão sem id de staff (`created_by` zerado).

### Logo e imagens

- **`logo_plate` não segue o tema.** Na Sementes Germano Golden, a marca verde lê
  4,33:1 no branco e 4,07:1 no `gray.900`; o "GOLDEN" quase branco lê 1,03:1 e
  10,29:1. Não há tom intermediário (`gray.400` dá 1,70:1 e 1,49:1). A placa é
  escolha da entidade.
- `ResolveLogoPlate` valida antes do upload para um valor recusado não deixar
  objeto órfão no bucket. Dois mappers de marca e o DTO de auth já perderam o
  campo em silêncio; cada projeção tem teste.
- **R2 não responde `Access-Control-Allow-Origin` sem CORS configurado.** O
  `<img>` renderiza sem o header e o `fetch` não, por isso o defeito ficou
  escondido. O R2 também não manda `Vary: Origin`: o `<img>` do avatar põe a URL
  pré-assinada no cache HTTP sem o header, e o `fetch` seguinte lê essa cópia e
  falha. O warm-up usa `no-store` (5.22.4). Em 2026-10-17 a política listava
  `admin.`, o domínio raiz e `www.`, só GET.
- **SVG.** `internal/image/svg.go` detecta a tag raiz no primeiro kilobyte (SVG
  não tem magic number) e rasteriza em `maxDim`, não no `viewBox`.
- **Rotas de imagem e presign.** O `CacheFirst` de imagens usa `origin +
  pathname`, porque `X-Amz-Signature` muda a cada presign. O cache de presign
  fica em `localStorage`. O logout limpa os dois; `lib/imageCache.ts` é
  independente para não fechar o ciclo `auth → images → auth`.
- Presign de imagem é escopado: uma sessão de marca vê o próprio logo, o do
  parceiro e o par da marca BRS (`IsImageVisibleToBrand`). Negação é 404, não 403.

### Contêiner

A imagem roda como `appuser` num `/app` de root. O download do GeoIP morria em
`mkdir geoip: permission denied`; o `Dockerfile` cria e faz chown do diretório.

### Pasto Certo (`reader/`)

- Só Cultivar e fertilidade são obrigatórios: cigarrinha falta em 23 de 46
  cultivares, sombra em 27. As outras lacunas voltam por campo. O site não tem
  rótulo de ciclo; staff preenche.
- Favorável/Intermediário/Desfavorável viram 5/3/1, porque o site mistura com
  Alta/Baixa na mesma variável. "Muito" vai para as pontas. Ensilagem "Sim
  (pré-secado)" conta como silagem; "Sementes e mudas" conta como semente.
- Negativos só no ganho diário. Limites `NaN` ou `Infinity` são recusados. Três
  valores do catálogo voltam `unrecognised`: o ganho da Guatã é uma frase;
  Sarandi e Planaltina dão a média com a faixa entre parênteses.
- **Egress.** O domínio Fetch do CDP nunca pausa handshakes de WebSocket, então
  uma página alcançava a rede privada por `ws://`. Cada leitura roda um proxy
  local que resolve, valida e disca o IP validado; o Chromium manda tudo por ele,
  loopback e WebRTC inclusos (tag `chromium_e2e`).

### Negociações e uso

O desenho está no `docs/HANDOFF.md` e no `api/README.md`. Os porquês:

- Nomes acima de 200 runas são cortados, não recusados: o app descarta registro
  que recebe 4xx, e uma recusa perdia a negociação.
- O upsert de uso espera um rename em andamento (`FOR KEY SHARE`), senão grava o
  texto antigo do código.
- Código de teste (`is_test`, `00037`) sai dos relatórios na leitura. O uso não
  guarda IP, então filtrar por IP não alcançaria o passado e quebra com CGNAT.
- `legal_acceptances.document_hash` (`00036`) é um sha256 dos documentos gerado
  no build. Os documentos ficam no bundle porque servi-los faria a tela de aceite
  depender da rede.
- As podas (`login_analytics_events` em seis meses pela `00024`, negociações em
  cinco anos, uso em seis meses) rodam por trigger na escrita, porque não há
  agendador.

## Frontends

### Atualização do PWA

- **Silenciosa e só na abertura.** Os usuários vendem com o app aberto na frente
  do produtor; um reload derruba a tela que estão mostrando. O custo: um celular
  aberto o dia todo roda o build de ontem até reabrir.
- **30 minutos em segundo plano contam como abertura.** O Android retoma um PWA
  congelado no *mesmo* documento, então um build que chegou durante o sono nunca
  seria aplicado. O poll de hora em hora continua baixando o próximo build antes.
- **Worker congelado ignora `SKIP_WAITING`.** Quatro mensagens com 3s de
  intervalo ficaram sem resposta no aparelho, como uma só; o retry foi revertido.
  O app congelado atualiza pelo fallback de unregister, que re-baixa ~5MB.
- **`injectManifest` existe por uma linha.** O listener de `message` fica no topo
  do `sw.ts`, síncrono. O `generateSW` o punha dentro do callback assíncrono
  `define(["./workbox-…"], …)`, que um worker parado nunca alcança.
- **`sw.ts` precisa da lib `WebWorker`**, que não convive com `DOM`. Por isso o
  `tsconfig.worker.json` e o `check:sw` (sem `import`/`export` e com handler de
  `SKIP_WAITING`).
- **SSE fora do worker.** A rota da API casava `/events`; o `cache.put` do
  `NetworkFirst` num stream infinito nunca resolve, e o `skipWaiting` só ativa
  quando o worker antigo não tem eventos pendentes. Com SSE aberto, o build novo
  ficava em `installed`.
- **Página não controlada.** Uma página carregada enquanto o primeiro worker
  instala fica sem controller a vida toda. Um gate em
  `navigator.serviceWorker.controller` impedia qualquer update.
- **O `admin/` precacheia todo o JS.** Com só o shell no precache, um
  `index.html` em cache sobrevivia aos assets. O Vercel reescreve asset ausente
  para `index.html` com `200 text/html`, o script falha no MIME estrito e o React
  nunca monta.
- **Chunk antigo depois de update.** Um `lazy()` que falha desmontava a raiz
  inteira. Os dois apps recarregam uma vez em `vite:preloadError` e envolvem
  `<App />` em `AppErrorBoundary`.
- `clientsClaim` é `false`, então `controllerchange` nunca dispara para a página
  aberta; recarregue só quando o worker novo reportar `activated`.

### Sincronização e offline

- **`useEntitySync`** limita a uma sync por 800ms (borda inicial mais uma final).
  Staff salvando linhas em sequência mandava um evento por linha, e cada aparelho
  rodava a sync inteira para cada um.
- **Limpar e gravar na mesma transação** (`replaceCultivarCache`,
  `replaceAllStandards` e os quatro equivalentes do admin). Em duas transações,
  uma leitura no meio via a marca sem cultivares.
- **Seleção que deixa de existir.** O form guarda o *id* do padrão e o *nome* da
  cultivar. `findStaleSelection` diz qual quebrou e a calculadora limpa com um
  toast. Lista vazia conta como "ainda não carregou", ou um cold start apagaria o
  form restaurado.
- **Os diálogos de PDF congelam** cultivares e padrões ao abrir: um evento
  trocava `is_brs`, e com ele a marca d'água, com o diálogo aberto.
- **O histórico é outro banco IndexedDB** (`${appName}_local`). IndexedDB não faz
  downgrade, então um `DB_VERSION` novo em `lib/db` faria o rollback lançar
  `VersionError`. A fila de negociações também é separada
  (`${appName}_outbox`) e só sobe na sessão da marca que a criou.
- **Fila offline.** O dreno no evento `online` falhava no Android e nada
  repetia. Agora há backoff de 5s → 60s e dreno ao voltar ao primeiro plano.
- Um 4xx sem `code` (rota inexistente, página de proxy) não apaga item da fila.
- **Indicador offline:** `navigator.onLine === false` ou stream falho por 5s
  (`useOffline`), então a queda do stream num deploy da API não mostra nada.
- **Aceite legal.** O gate do `App.tsx` fica acima do router, antes de existir
  sessão, então o `localStorage` é o gate (flag de UX, não prova). O
  `useLegalAcceptanceSync` grava a prova a partir do `ProtectedRoute`; o endpoint
  é idempotente em `(subject, version)`. `features/legal/api/legal.ts` importa
  `fetchWithRefresh` por caminho, porque o `ProtectedRoute` está no barrel de
  auth.
- **BRS.** O `StandardsProvider` pré-carrega os padrões BRS no boot só para
  marcas sem licença. O `usePdfWatermark` de uma marca licenciada sintetiza a
  marca resolvida a partir da sessão, porque `brsWatermarkData` nulo desabilita o
  Gerar.
- O `beforeinstallprompt` é capturado em `features/install/installPrompt.ts`,
  não em `lib/pwa.ts`, que é idêntico ao do `admin/`. Capturá-lo suprime a
  mini-infobar do Chrome.

### Sheets, overlays e foco

- **Sem blur nem fade nos scrims.** Num Poco X6, um trace CDP mostrou 40 de ~95
  frames perdidos na primeira abertura e um `FinishPaintRenderPass` de 113ms na
  GPU: custo de primeiro uso de render surface. Tirar o `blur(4px)` ou o
  `fade-in` sozinho só adiava o travamento; tirar os dois zerou. Tirar também o
  blur dos diálogos foi por consistência, não medido.
- **Drag da sheet.** `overscroll-behavior-y: none` em `html, body` impede o
  pull-to-refresh de engolir o gesto. O offset fica até a sheet desmontar, senão
  ela volta à altura cheia por um frame antes de fechar.
- **Voltar fecha sheets.** As sheets de histórico e conta já vivem na URL; com
  duas entradas, o Escape tirava uma só e deixava `?history=1` aberto. O popover
  de conta no desktop fica fora do histórico, e o fechamento confere o
  `history.state.key` atual, porque o zag dispensa um clique rápido fora um
  frame depois do link já ter feito push. Aceito: voltar depois de um clique em
  link do painel com o menu aberto o reabre.
- **`whileTap` do `motion`** dá `tabIndex = 0` a um elemento sem `tabindex`. Os
  wrappers viravam paradas de Tab e o Enter não fazia nada. Todo `whileTap` num
  wrapper não focável leva `tabIndex={-1}`.
- **Menus de linha.** `CardActions` roda a ação depois da saída do menu, com o
  trigger focado. Antes, 12 de 19 diálogos abertos por menu devolviam o foco ao
  `<body>`.
- **Chakra 3.33** move o z-index do backdrop para uma variável que o zag
  sincroniza a partir do conteúdo. Por isso o override de `zIndex: "modal"` põe o
  backdrop acima do painel.
- **Positioner de diálogo.** O `20vh` de padding no topo somado a
  `alignItems: center` deixava todo diálogo de desktop ~110px abaixo do meio;
  agora é `6`.
- **`segment group` com 200% de texto.** O recipe põe `min-width: max-content` na
  raiz e empurrava o `body` a 531px em 390; `minW={0}` corrige. Grids com texto
  longo usam `minmax(0, 1fr)`.

### Tema e boot

- **Estilos de boot ficam em `@layer boot`.** CSS fora de layer vence qualquer
  layer, e uma regra de boot sem layer congelava o fundo do `body`.
  `theme.test.ts` fixa o layer.
- **`gray` declarado em `tokens.ts`.** As rampas são OKLCH no matiz 150; o Zinc
  padrão do Chakra é 286 e parece frio ao lado.
- **`size="full"`** perde para o `base` do diálogo em `recipes.ts` (positioner
  `pt` 10vh/20vh, padding lateral de 4 unidades, `maxH` `calc(80vh - 2rem)`/76vh).
  `PdfPreviewDialog.tsx` é o exemplo.
- **Splash.** O Android mascara o ícone em círculo. Com `background_color`
  diferente do fundo do ícone, a splash mostrava um círculo. O Chrome não tem cor
  de manifesto por tema, então a tela de boot se compromete com a cor da splash e
  o `BootHandoff` faz o fade. Ele remove o nó no `transitionend` com fallback de
  600ms, porque `transitionend` não dispara numa aba em segundo plano.
- **`theme_color`.** Num WebAPK instalado, o Chrome pinta a barra de navegação do
  Android com o `theme_color`, não com CSS: o WebAPK não é desenhado de ponta a
  ponta, então `env(safe-area-inset-bottom)` não chega lá.
- **Tela de boot sem texto.** O app tem três idiomas e markup estático só fixa
  um. O bloco é `aria-hidden`. O script de boot resolve `<html lang>` como o
  `detectLanguage()`, por isso os scripts dos dois apps diferem e cada
  `vercel.json` fixa o próprio `sha256-`.
- **Material claro do toast** é `rgba(242, 245, 243, 0.7)`. Branco com qualquer
  alfa sobre página branca dá branco. É literal porque o modificador de opacidade
  do Chakra não resolve dentro de recipe, e uma falha pinta transparente.

### Versões e guards

- Os dois apps fixam o Chakra em `3.36.1` exato. Com `^`, cada app resolvia uma
  versão diferente no `npm ci`, e o guard de arquivos idênticos não enxerga isso.
- O `check:tokens` vale só para os arquivos de `scripts/migrated-files.json`. Uma
  versão para o repo inteiro falharia nos arquivos não migrados.
- Os rodapés dos dois apps mostram só Basso e depois MHM, por decisão do gerente
  comercial (2026-10-16). O vendedor e a marca ficam na marca d'água do relatório,
  e o logo do vendedor fica no painel de conta.

### CSP

`script-src` fixa o script de boot de cada `index.html` pelo `sha256-` do arquivo
*gerado*. Editar o script sem recalcular publica uma página em branco; o
`check:csp` falha com o hash novo. O navegador achou três coisas: o preview de
PDF busca o próprio `blob:` e precisa dele em `connect-src`; imagens pré-assinadas
vêm do subdomínio do *bucket*, não do host da conta; e o html2canvas resolve URLs
de stylesheet por um `<base>`, então `base-uri` é `'self'`, não `'none'`. O
procedimento está em `docs/SECURITY-REVIEW.md`.

### Bundle

`LegalPage` é `lazy()` por caminho, e `LEGAL_VERSION` fica em `version.ts`: em
`documents.ts`, todo leitor da versão puxava os seis `.md`. O chunk de entrada do
`admin/` caiu de 700.917 para 470.167 bytes.

### Medição de tinta do logo

`analyseInk` empurrava um array por pixel e `mean()` alocava outro. Medido no V8:

| arte | antes | depois |
|---|---|---|
| 1024×1024 (limite da API) | 173 ms, +122 MB | 59 ms, +0 MB |
| 3000×3000 | 1254 ms, +674 MB | não alcança |
| 5000×5000 | 3107 ms, **+1535 MB** | não alcança |

Os diálogos mediam o arquivo local bruto, antes do limite de 1024 do
`ProcessLogo`. Amostragem por vizinho mais próximo perde um wordmark com menos de
~3 linhas num arquivo de 5000px e inverte a recomendação. A média do canvas é
pré-multiplicada, então tinta sobre transparente volta com a própria cor
(`#AACEBB` sobrevive exata). A amostra usa um segundo `Image`, nunca o da tela:
sem CORS, perde-se o número, não o preview.

### PDF

Uma marca quase quadrada e um wordmark na mesma altura de 28mm saíam 32×28mm e
67×28mm. Daí a área de tinta igual. O logo de 1024px embutido inteiro dava 3,9MB
para um relatório de uma página enviado por WhatsApp em dado móvel rural. O
WhatsApp mostra a opacidade do PDF como bloco opaco, por isso o alfa vai nos
pixels. O WhatsApp descarta a legenda de um arquivo, então a mensagem ao cliente
vai antes para a área de transferência.

### Comparação

- Arredondamento é só de exibição (`formatCount`: inteiro a partir de 10, uma
  casa abaixo). Toda porcentagem, veredito e projeção usa o valor sem arredondar.
  Duas entradas podem mostrar "127" com delta abaixo de 1%. Delta abaixo de 0,05%
  é empate.
- A base é m², que independe do espaçamento. As linhas por metro linear aparecem
  só com as duas entradas em linha; a nota de métodos diferentes usa
  `metrics.methodsDiffer`.
- Só o vencedor é marcado (cor, seta, porcentagem e a palavra "melhor"), para o
  sinal resistir a daltonismo e impressão em cinza.
- Vantagem de custo divide pelo maior valor quando `higherIsBetter` é falso, e
  não passa de 100%.
- Rótulo é a forma mais curta sem ambiguidade (`comparisonLabels`); chips A/B só
  quando o rótulo inteiro colide. O PDF nunca mostra a letra sozinha.
- `ComparisonDetails` precisa de `lazyMount` e `unmountOnExit` no
  `Collapsible.Root`.
