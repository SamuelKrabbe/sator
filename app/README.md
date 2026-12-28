# Sator — app do cliente

React 19 + TypeScript + Vite + Chakra UI 3. O cliente calcula **Sementes Puras
Viáveis (SPV)**, consulta cultivares, compara dois cálculos e exporta relatórios
em PDF. É um PWA offline-first.

Convenções, regras e armadilhas do repositório: `CLAUDE.md` na raiz. Estado do
branch e dívida aberta: `docs/STATUS.md`. Sistema inteiro (regras de domínio,
auth, eventos, deploy, runbook): `docs/HANDOFF.md`.

## Comandos

```sh
npm install
npm run dev           # servidor de dev do Vite
npm run build         # tsc -b, depois vite build
npm run lint          # eslint
npm test              # vitest run
npm run check:tokens  # guarda de tokens sobre scripts/migrated-files.json
npm run check:csp     # confere o hash CSP do boot script inline de dist/index.html
npm run check:sw      # dist/sw.js é script clássico e trata SKIP_WAITING
npm run preview       # serve o build de produção
```

`check:csp` e `check:sw` leem `dist/`: rode depois de um build. O CI
(`app-ci.yml`) roda tudo acima menos o lint; rode o lint localmente.
`cross-app-guards-ci.yml` também compara o que este app divide byte a byte com
`admin/`.

Para checar tipos sem build, use `./node_modules/.bin/tsc --noEmit -p
tsconfig.app.json`. `npx tsc --noEmit` resolve o `tsconfig.json` de solução
(`"files": []`) e passa sem checar nada. `tsconfig.app.json` **exclui
`src/sw.ts`**: o service worker fica em `tsconfig.worker.json`, que só
`npm run build` (`tsc -b`) alcança.

## Configuração

Copie `example.env` para `.env`:

| Variável | Significado |
| --- | --- |
| `VITE_APP_NAME` | Nome do PWA e namespace do IndexedDB |
| `VITE_APP_SHORT_NAME` | Nome curto do PWA |
| `VITE_API_BASE` | Origem do backend; string vazia passa pelo proxy de dev |

A URL base real acrescenta a versão major da API (`/api/v{major}`), lida do
`VERSION` deste app. `../bump-version.sh` o mantém igual ao da raiz; nunca edite
à mão.

## Estrutura

```text
src/
├── App.tsx, main.tsx
├── assets/        # originais dos ícones; os publicados ficam em public/
├── components/    # primitivas compartilhadas (common/, layout/, ui/)
├── constants/
├── features/      # auth, brs, calculator, cultivars, events, feedback,
│                  # footer, images, legal, negotiations, partners, standards,
│                  # usage, whatsNew
├── i18n/          # translations/{pt,en,es}.ts — as três precisam de toda chave
├── lib/           # db (IndexedDB), pdf, pwa (registro do worker e atualização silenciosa)
├── sw.ts          # o service worker, gerado pelo injectManifest
├── styles/
├── test/          # setup do vitest e helpers de render
├── theme/         # tokens, papéis semânticos, recipes, densidade, springs
└── utils/
```

Cada módulo de feature é `{api,components,context,storage,types}` e é importado
pelo barrel `index.ts`, menos o que fica atrás de `lazy()` (ver "Code
splitting").

## O que quem mantém precisa saber

### Offline-first é restrição, não feature flag

As telas renderizam do IndexedDB (`src/lib/db`) e reconciliam com a rede depois.
Store novo exige subir `DB_VERSION`. Uma aba antiga com conexão aberta bloqueia o
upgrade; o open trata `blocked` explicitamente, senão todo `await openDB()` do
app trava para sempre.

Stores por marca carimbam o id da marca da sessão e tratam divergência como cache
miss. Aparelhos são compartilhados: uma marca nunca pode ver os padrões em cache
de outra, e o logout limpa esses stores. Registros em cache são anteriores a
campos novos: trate formatos ausentes e legados, não só null.

Providers montados acima do router (`CultivarsProvider`, `useStandards`) esperam
o id da marca da sessão para iniciar. Sem isso disparam sem autenticação em
`/sign-in`, levam 401 e rodam de novo: duas idas à rede por cold start.

### Atualizações do service worker

`src/sw.ts` é o worker; `src/lib/pwa.ts`, o registro do lado da página. Os dois e
`pwa.test.ts` são **idênticos byte a byte às cópias de `admin/` e comparados no
CI**: edite aqui e copie com `cp`, nunca edite os dois à mão.

**Atualizações são silenciosas e só acontecem no início de uma visita.**
`main.tsx` chama `registerServiceWorker()` fora do React. Um build já em espera
assume enquanto a tela de boot está no ar. Um que chega depois espera o próximo
launch, ou a volta ao app após 30 minutos ou mais oculto
(`RESUME_APPLY_AFTER_MS`), que é a próxima visita num celular que nunca fecha o
app. Sem prompt, sem toast: o vendedor está no meio de uma visita a um
produtor, e um reload tira a tela que ele está mostrando. O custo aceito é um
build esperar a visita inteira.

O worker é escrito à mão (`strategies: 'injectManifest'`). O `generateSW` do
Workbox registra o listener de `message` dentro de um callback assíncrono de
módulo, que um worker parado no Android nunca alcança; o `SKIP_WAITING` não
chega. O nosso registra o listener de forma síncrona. Consequências: `sw.ts`
precisa da lib `WebWorker`, que não divide programa com `DOM`, e por isso vive
em `tsconfig.worker.json`; e `dist/sw.js` não pode ter `import`/`export`, porque
`pwa.ts` o registra como script clássico. `check:sw` guarda os dois.

O worker nunca pula a espera sozinho: assumir no meio da sessão troca o precache
sob uma página cujos chunks lazy apontam para hashes antigos. `pwa.ts` passa o
controle e recarrega **só quando o novo worker reporta activated**; um reload por
tempo volta no precache antigo e oferece a mesma atualização para sempre.

Um chunk lazy ainda pode faltar: a troca no início apaga o precache antigo com o
documento antigo na tela, e a Vercel responde a um hash ausente com `index.html`.
`reloadOnStaleChunk` recarrega uma vez por sessão em `vite:preloadError`, já no
build instalado. `AppErrorBoundary` em volta de `<App />` pega o resto; antes
dele, o root desmontava e sobrava só a cor da página.

O worker nunca roteia o stream SSE (`Accept: text/event-stream`). Um
`EventSource` tratado pelo worker é um fetch event que nunca termina, e um worker
em espera não ativa enquanto o antigo tem um em andamento: toda atualização
travava enquanto o app estivesse aberto.

Um worker congelado pelo celular não responde a nenhum `SKIP_WAITING`: nem ao
primeiro, nem a um quarto envio doze segundos depois (os dois medidos em
aparelho real). Por isso a ativação espera 4 s e então `discardAndReload()` desregistra e
recarrega. Custa um re-precache completo de ~5 MB, e mesmo assim é por onde um
app congelado se atualiza. A instalação mantém seus 15 s, porque o precache pode
mesmo demorar isso. Uma flag em `sessionStorage` limita tudo a um reload por
sessão; sem ela, um worker que nunca ativa cobraria esse preço a cada launch.

O sign-out envia `CLEAR_IMAGE_CACHE`, que limpa o cache de imagens atual *e* os
nomes aposentados ao lado; o worker também os descarta no `activate`. Um cache
renomeado não é podado por `cleanupOutdatedCaches()`, que só conhece os precaches
do Workbox, e continuava servindo imagens privadas depois do logout.

`api-cache` é indexado só pela URL, então também é limpo: `CLEAR_API_CACHE`,
enviado por `clearApiCache()` (`src/lib/apiCache.ts`) a cada fim de sessão e
quando a marca logada muda (no admin, o usuário). O worker responde dentro de
`event.waitUntil`, para que um worker parado termine a exclusão antes de dormir.

**jsdom não prova nada aqui**: todo defeito deste código apareceu só em Android
real. `docs/STATUS.md` explica como controlar um por adb + CDP.

### Relatórios PDF

Há dois layouts de página, escolhidos nos dois diálogos de PDF e guardados em
`localStorage` (`sator-pdf-layout`): `mobile` (105×187 mm, o padrão, lido no
celular sem zoom) e `a4` (para imprimir). `lib/pdf/layout.ts` deriva da escolha
um `PdfLayoutSpec` (página, margens, escala tipográfica, larguras de tabela,
cabeçalho, rodapé e limites da marca d'água) e todo builder o lê; nenhum tamanho
fica fixo em outro lugar. A página de celular segue o Material 3: nada abaixo de
10 pt, entrelinha 1,45, grade de 2 mm, divisórias finas entre linhas em vez de
zebra. Componentes importam `layout.ts` pelo caminho: o barrel tiraria o jsPDF
do chunk lazy.

`lib/pdf` gera os relatórios com jsPDF. Duas coisas ali foram medidas, não
escolhidas no olho. Marcas d'água têm **área de tinta igual** (2200 mm², limite
120×60 mm), não altura fixa: uma marca quase quadrada e um logotipo largo na
mesma altura parecem de tamanhos diferentes. Cada uma é reamostrada a 200 dpi
antes de o alpha ser gravado nos pixels. E o documento usa `compress: true`: o
mesmo relatório de uma página tem 3,9 MB sem e 110 KB com, e ele circula por
WhatsApp em dados móveis rurais.

O alpha vai nos pixels, não como opacidade do PDF, porque alguns renderizadores,
entre eles a prévia do WhatsApp, pintam um grupo de transparência como bloco
opaco. A marca d'água carimba o parceiro vendedor e a marca; os dois logos vêm de
URLs presigned do R2, então este é o código que depende da política de CORS do
bucket. Se o fetch falha, `chrome.ts` cai nos logos embutidos e só emite um
aviso. Os bytes ficam em cache por id de imagem no IndexedDB
(`features/images/logos.ts`, aquecido no login por `useWarmReportLogos`), então
um relatório offline ainda os leva. Esse fetch usa `cache: "no-store"`: o R2 não
manda `Vary: Origin`, então a cópia da mesma URL feita pelo `<img>` do avatar do
cabeçalho fica no cache HTTP sem o header de CORS e uma leitura do cache falha.

### Compartilhar um relatório

Os dois relatórios saem com uma mensagem ao cliente: "{cliente}, segue a análise
técnica da recomendação de plantio da cultivar {cultivar} {método}:" seguida do
mesmo resumo que "Enviar resumo" compartilha (`buildResultPdfMessage` e
`buildComparisonPdfMessage` em `features/calculator/utils/shareText.ts`). Sem nome
de cliente, a saudação some; numa comparação de dois métodos, o método some. O
WhatsApp costuma descartar o texto anexo a um arquivo compartilhado, então
`lib/pdf` copia a mensagem para a área de transferência *antes* de abrir o share
sheet ou salvar o arquivo. A cópia tem limite de 1 s e nunca lança; o toast de
sucesso só diz "Mensagem copiada" quando ela funcionou.

O card de resultado e a página de comparação põem "Enviar resumo" (tonal) antes
da ação de PDF (filled), na mesma linha. O gatilho do PDF diz "Gerar PDF"/"Export
PDF"/"Crear PDF" porque os rótulos mais longos cortavam num card de 360px; medido
no Chromium em 360 e 1280px nos três idiomas.

### A placa do logo

A marca da sessão traz `logo_plate` (`'light'` ou `'dark'`), e `Header` e
`AccountPanel` pintam o logo na placa indicada via `logoPlateBg` em
`utils/logoPlate.ts`. A arte enviada é tinta fixa: uma marca com logotipo branco
precisa da placa escura. A equipe escolhe em `admin/`, onde o contraste é medido;
este app só lê. Uma marca em cache anterior ao campo não traz valor, o que vale
`light`, a mesma placa em que já era desenhada; por isso não houve bump de
`DB_VERSION`.

A marca d'água não usa placa: é gravada a 9% de alpha sobre papel branco de
qualquer jeito.

### Entradas do rodapé

Os dois rodapés, o da tela e o do relatório, desenham as entradas que a equipe
ordena na página Rodapé de `admin/` (`GET /footer-entries`, no máximo quatro).
`FooterEntriesProvider` fica dentro do layout logado, mostra primeiro a cópia do
IndexedDB e a substitui pela rede ao montar e em eventos `footer_entries`. O
store é global, não por marca, e sobrevive ao sign-out. Os logos passam pelo
cache de logos do relatório, então um rodapé visto online ainda desenha offline.
Lista vazia, nunca buscada, ou sem nenhum logo obtido mostra Basso e depois MHM
embutidos (`BUNDLED_FOOTER_ITEMS`); enquanto o cache é lido, a placa fica vazia em
vez de piscar esse par.

Cada entrada tem sua própria placa. A linha mantém uma placa compartilhada para
arte de tinta escura; uma entrada `dark` ganha um recorte `logoPlateDark`
próprio, que no relatório fica recuado dentro do slot para não alcançar a linha
de texto abaixo.

### Code splitting

O que fica atrás de `lazy()` é importado pelo caminho e não pode sair no barrel
da feature. O código eager puxa o barrel, e o split deixa de emitir chunk sem
erro de compilação. Confira em `dist/assets/`, nunca lendo o código.
`__vitePreload` precisa de entrada própria em `manualChunks` no `vite.config.ts`,
senão o Rollup o põe num chunk de vendor e a entrada arrasta esse chunk como
eager.

### Janelas largas

Abaixo de `lg` (1024px) vale o layout de celular. A partir dali três telas mudam de
forma, por `useBreakpointValue(..., { ssr: false })` e nunca por `display` em CSS:

- **Calculadora**: formulário em grupos (`FormGroup`) à esquerda e um painel de
  resultado fixo à direita. Antes do cálculo o painel mostra `ResultsEmpty`: as mesmas
  linhas do resultado (`ResultMetrics`) com traços, a área já editável e o botão
  Calcular, que fica fora do `<form>` e o aciona pelo atributo `form`.
  Calcular não rola nem move o formulário.
  Os dois painéis têm a mesma altura em todo estado, com as ações na base do
  resultado; só uma janela mais baixa que o formulário encurta o painel.
- **Cultivares**: lista e detalhe lado a lado (`CultivarDetailsPane`), sem dialog. A
  cultivar do painel é derivada: a escolhida, senão a primeira visível na busca.
- **Comparação**: indicadores e cultivares viram tabela (`ComparisonTable`), com o
  nome no cabeçalho da coluna em vez de repetido em cada célula.

Os painéis grudam em `SIDE_PANE_TOP` e rolam por dentro até `SIDE_PANE_MAX_HEIGHT`
(`constants/layout.ts`). O rail começa pela Calculadora (`RAIL_ITEMS`); a barra do
celular a mantém no meio. Em teste, `stubWideWindow` (`src/test/wideWindow.ts`)
simula a janela larga; posição e rolagem só se provam no Chromium.

### Desfazer, não confirmar

Toques destrutivos na calculadora (limpar o formulário, remover ou editar uma
comparação) agem na hora e oferecem "Desfazer" num toast de 6s
(`components/ui/undoToast.ts`). Só um toast de desfazer existe por vez, e a troca
de rota o dispensa: um desfazer que restaura estado numa página que o usuário
deixou mudaria algo que ele não vê. Gerar PDF não limpa mais o formulário.

### O seletor de cultivar

`CultivarCombobox` substitui o select de cultivar: digitar filtra, sem distinguir
acento nem caixa (`utils/search.ts`), mantendo os grupos. A lista só monta aberta,
para um seletor fechado não duplicar todo nome de cultivar no DOM. Depois de uma
escolha, avança para o próximo campo em `onExitComplete` mais um frame: o zag
devolve o foco ao input um frame depois de fechar e fecharia um select aberto
antes disso.

### Cálculo reverso

Um controle segmentado acima do campo de peso alterna o formulário entre kg/ha e
meta de plantas (`FormState.quantityMode`, `plantTarget`). No modo meta,
`calculate()` deriva o kg/ha por `resolveQuantity` (`utils/spvCalculations.ts`) e
o resultado abre com "Quantidade necessária". Tudo que lê um formulário guardado
(o da sessão, as entradas de comparação) passa por `normalizeForm`, porque
snapshots anteriores à 5.16.0 não têm os dois campos e devem valer como modo
kg/ha. Detalhes: `docs/HANDOFF.md` §2.1.

### Negociações

Cada compartilhamento ou download de PDF, inclusive um reenvio do histórico, é
registrado como negociação (`features/negotiations`, `useRecordNegotiation`); um
compartilhamento cancelado não registra nada. Um reenvio registra o cliente e a
fazenda guardados, não os do formulário. Um texto de resumo ("Enviar resumo", e
"Compartilhar resumo" no histórico) também registra, com `format` `summary`, sem
cliente, `shared` ou `copied` conforme o que `shareOrCopyText` resolve. Todo envio
é registrado; a API junta envios do mesmo conteúdo numa cotação, então o app não
carrega id de cotação.

O registro entra numa fila em banco próprio, `${appName}_outbox` (store
`negotiation_queue`), porque um bump de versão de `_local` ou `lib/db` lançaria
VersionError num rollback. É o único store que o sign-out não toca: cada item
leva `sessionBrandId`, e `NegotiationSyncProvider` (ao lado de
`FeedbackSyncProvider`) só o envia sob a sessão dessa marca, para o registro da
marca A nunca ser creditado à B. O flush roda ao definir a marca, em `online`, na
volta ao primeiro plano e em `requestNegotiationFlush()`. Um 400 descarta o item.
Erro de rede ou 5xx o mantém, para a passada e tenta de novo após 5s, 15s, 30s e
depois a cada 60s, porque o Android dispara `online` antes de a rede passar
tráfego. 401, 403, 408 e 429 mantêm o item. O que está na fila há mais de 30 dias
é podado. A moeda é `BRL` para `pt`, senão `USD`.

Um PDF com nome de cliente ou fazenda ganha um aviso de uma linha no rodapé,
`pdf.clientDataNotice` (`withClientNotice` em `lib/pdf/layout.ts`), dizendo ao
cliente que o nome fica registrado no Sator; sem nenhum dos nomes, a linha não
aparece. Os diálogos mostram `history.clientDataNotice`.

### Ping de uso

`useUsagePing` (`features/usage`, montado em `Layout`, só após aceitar a versão
legal atual) envia `POST /usage/ping` uma vez por dia de Brasília por marca,
lembrado em `usage-ping:{brandId}`. O id do aparelho é um UUID aleatório em
`usage-device-id`, mantido após o sign-out. Offline, não envia; uma falha é
descartada e tentada de novo no próximo mount ou retorno. O corpo é só
`device_id`: o servidor decide o dia, então nenhum fuso é enviado.

### Novidades e "Novo"

`features/whatsNew`. `changelog.ts` guarda as entradas por idioma (texto de
produto que só cresce, por isso fora dos dicionários; todo idioma precisa da
mesma quantidade de itens). A aba da conta tem um painel Novidades; abri-lo grava
`whatsNewSeen`. Um ponto no avatar e na linha aparece enquanto a entrada mais
nova não foi vista. `useNewBadge('history' | 'plantTarget')` marca uma feature
como "Novo" até o primeiro uso ou 30 dias depois de mostrada pela primeira vez
(`newFeatures`). Os dois valem só para vendedores anteriores à feature:
`settleFirstRun()` em `main.tsx`, antes do gate de termos, marca como vista a
entrada mais nova de um vendedor novo. Nada abre sozinho.

### Histórico de cálculos

Cada Calcular grava num histórico só do aparelho (`features/history`), aberto do
cabeçalho em toda aba como bottom sheet (guarda comparações também, então não é
ação só da calculadora). Vive em banco IndexedDB próprio, `${appName}_local`,
porque um bump de `DB_VERSION` em `lib/db` quebraria um rollback: o IndexedDB não
faz downgrade. As gravações passam por uma fila em `useHistorySession`, para dois
Calcular rápidos não criarem duas entradas.

Uma sessão é uma sequência de Calcular sobre o mesmo cálculo: atualiza sua
entrada no lugar, e um formulário igual a uma entrada aberta sobe essa entrada.
Adicionar à comparação, carregar ou entregar um PDF a encerra. Um PDF entregue
congela a entrada com cliente e fazenda, gravados do snapshot do diálogo.
Entradas congeladas e fixadas nunca são reescritas. Retenção: 30 entradas não
fixadas e 90 dias, podadas na leitura; 10 fixadas, isentas. Sugestões de cliente
(`clientStorage.ts`) guardam 50 nomes por 90 dias e são salvas ao gerar PDF. O
sign-out limpa o banco inteiro.

"Reenviar PDF" reconstrói o relatório da entrada guardada, não registra nada e
espera a marca d'água BRS: `usePdfWatermark` reporta loading desde o primeiro
render.

Um PDF de comparação entregue entra na mesma lista. `HistoryEntry` é uma união:
`CalculationHistoryEntry` (`kind` ausente em linhas gravadas antes de comparações
serem registradas, então não precisam de migração) e `ComparisonHistoryEntry`
(`kind: 'comparison'`, sempre congelada, com os dois snapshots `ComparisonEntry`
congelados). `ComparisonPage` grava uma por `onPdfDelivered` em
`ComparisonPdfDialog`, montada por `buildComparisonHistoryEntry`; cada entrega
cria uma entrada nova. Limites, busca, fixação e "Limpar histórico" são comuns.
`listHistory` descarta, e apaga, uma linha de comparação cujo `entries` não seja
dois objetos com `form` e `result`. A linha mostra "A × B" (`comparisonLabels`:
nomes iguais caem para A/B mais o dado que difere). "Reenviar PDF" passa pela
prop `reshare` de `ComparisonPdfDialog`, o mesmo contrato de `GeneratePdfDialog`.
Tocar a linha abre o par: `openInComparison` navega para `/comparison` com
`replace`, e `ComparisonPage` consome o estado de router `comparisonLoad` uma vez
(`readComparisonLoad`), com toast de desfazer só quando substituiu uma entrada
guardada que não está no par.

### Indicador offline

`Header` mostra um botão `MdCloudOff` só enquanto `useOffline()` vale: o navegador
diz offline ou o stream de eventos falhou, por 5s. A dica dá a idade dos dados, a
mais antiga entre a última sincronização de cultivares e a de padrões
(`lib/syncStamps.ts`). Os carimbos só são gravados depois de uma escrita da rede
para o cache, pertencem a uma marca e saem com a sessão.

### Instalação

`features/install/installPrompt.ts` captura `beforeinstallprompt` antes de o
React montar (`main.tsx` o importa pelo caminho) e fica de propósito fora de
`lib/pwa.ts`, que é compartilhado com `admin/`. A aba da conta mostra "Instalar
aplicativo" enquanto a instalação é possível e o app não está standalone; no
Safari do iOS abre uma folha de passos. Depois do primeiro Calcular bem-sucedido
numa aba do navegador, um toast oferece a mesma ação uma única vez
(`sator-install-toast-shown` no localStorage).

### Overlays, gestos e animação

Todas as armadilhas daqui (o `motion` deixando quadrados os raios de token, o Ark
portalizando o conteúdo do diálogo um commit atrasado, `touch-action` mais
`touchmove` não passivo para arrastar, camadas dispensando umas às outras no
mesmo tick) estão em "Overlays, portals and motion" no `CLAUDE.md` da raiz. Leia
essa seção antes de mexer em diálogo, drawer, popover ou superfície de arrasto.

### Tema

Só papéis de `theme/semantic.ts`, nomes de `textStyle` e raios de papel; nunca
passos de escala escolhidos à mão, tamanhos de fonte crus ou raios em pixel.
`check:tokens` impõe isso para os arquivos de `scripts/migrated-files.json`;
inclua o arquivo ali no commit que o migra. `tokens.ts`, `semantic.ts`,
`springs.ts` e `theme.test.ts` são idênticos byte a byte às cópias de `admin/`,
sob o mesmo diff de CI dos arquivos do PWA: copie, nunca edite os dois à mão.
`recipes.ts` e `density.ts` são por app e ficam fora de propósito. Ícones só de
**`react-icons/md`**; `cross-app-guards-ci.yml` rejeita outra família. Os hexes da
paleta também estão duplicados à mão onde nada lê token ainda: a tela de boot do
`index.html` e o canvas da imagem de compartilhamento em
`exportCultivarSpecsImage.ts`.

### i18n

Português primeiro; os três dicionários precisam de toda chave. O `render` de
`src/test/utils.tsx` **não** envolve `LanguageProvider`: as asserções batem com o
português só porque o `t` padrão está ligado ao dicionário pt.

`<html lang>` é resolvido duas vezes: o script de boot do `index.html` espelha
`detectLanguage()` para o primeiro paint já sair certo, e depois
`LanguageProvider` o mantém atualizado. Se a ordem de resolução mudar, os dois
mudam juntos. A tela de boot **não tem texto** de propósito: uma string ali só
poderia estar num idioma fixo, então a marca e a barra de progresso dizem tudo e
o bloco é `aria-hidden`.

## Deploy

Vercel (`vercel.json`), contra a API Go em `../api`.

A CSP do `vercel.json` fixa o script de boot inline do `index.html` pelo `sha256-`
do arquivo *buildado*. Editar esse script deixa o deploy em tela branca até o
hash ser recalculado; `npm run check:csp` pega isso e imprime o substituto. Os
scripts dos dois apps diferem (cada um lê sua chave de idioma no storage), então
os hashes também; nunca copie o de `admin/`. Um host externo novo também precisa
de entrada própria em `connect-src`/`img-src` ali.
