# Sator Admin

React 19 + TypeScript + Vite + Chakra UI 3. Console da equipe: cultivares,
parceiros, as marcas deles, os códigos que deixam um parceiro vender uma marca
(`/codes`), padrões de marca, usuários da equipe e papéis de superusuário, e os
logos de parceiro, marca e usuário.

Convenções, regras e armadilhas conhecidas ficam no `CLAUDE.md` da raiz; estado
da branch e dívida aberta, em `docs/STATUS.md`. O documento do sistema inteiro
(regras de domínio, auth, eventos, deploy, runbook) é `docs/HANDOFF.md`.

## Comandos

```sh
npm install
npm run dev           # servidor de dev do Vite
npm run build         # tsc -b, depois vite build
npm run lint          # eslint
npm test              # vitest run
npm run check:tokens  # guarda de tokens de design sobre scripts/migrated-files.json
npm run check:csp     # a CSP fixa por hash o script de boot inline de dist/index.html
npm run check:sw      # dist/sw.js é script clássico e trata SKIP_WAITING
npm run preview       # serve o build de produção
```

`check:csp` e `check:sw` leem `dist/`: rode depois de um build. O CI
(`admin-ci.yml`) roda tudo acima menos o lint; rode o lint localmente.
`cross-app-guards-ci.yml` também compara o que este app divide byte a byte com
`app/`.

Para checar tipos sem build, use `./node_modules/.bin/tsc --noEmit -p
tsconfig.app.json`. `npx tsc --noEmit` puro resolve o `tsconfig.json` de solução
(`"files": []`) e reporta sucesso sem checar nada. `tsconfig.app.json` **exclui
`src/sw.ts`**: o service worker é checado por `tsconfig.worker.json`, que só
`npm run build` (`tsc -b`) alcança.

## Configuração

Copie `example.env` para `.env`:

| Variável | Significado |
| --- | --- |
| `VITE_APP_NAME` | Nome do PWA e namespace do IndexedDB |
| `VITE_APP_SHORT_NAME` | Nome curto do PWA |
| `VITE_CLIENT_APP_NAME` | Nome do app do cliente nos textos da equipe; opcional, padrão `Sator` |
| `VITE_API_BASE` | Origem do backend; string vazia passa pelo proxy de dev |

A URL base real acrescenta a versão major da API (`/api/v{major}`), lida do
`VERSION` deste app, que `../bump-version.sh` mantém igual ao da raiz. Nunca
edite à mão.

## Estrutura

```text
src/
├── App.tsx, main.tsx
├── components/    # common/, layout/, ui/ (AppSelect, HeaderActionOverlay, …)
├── constants/
├── features/      # auth, cultivars, events, footer, images, legal,
│                  # partners, reports, standards, users
├── i18n/          # translations/{pt,en,es}.ts — os três precisam de toda chave
├── lib/           # cliente da API, db, pwa (registro do worker e atualização)
├── sw.ts          # o service worker, gerado por injectManifest
├── styles/
├── test/          # setup do vitest e helpers de render
├── theme/         # tokens, papéis semânticos, recipes, density, springs
└── utils/
```

## Notas para quem mantém

### Ações da página

A página chama `usePageHeader(titleKey)` e envolve os controles em
`PageActions`, na ordem busca, filtro, criar, omitindo slots vazios. A partir de
`md` eles ficam no lugar, numa toolbar acima da lista que afetam, com criar no
fim, como no Cloud Console: no header ficavam longe do que mudavam, e em 768px
quatro deles empurravam o título para fora. Abaixo de `md` vão por portal para o
header de 52px e viram ícones (`HeaderActionOverlay.tsx`); por isso o header é
`position: relative`. Só um overlay abre por vez, e isso é uma flag no provider,
não estado por componente: dois painéis absolutos na mesma linha não têm
vencedor definido.

Criar é a exceção: é `CreateAction`, que abaixo de `md` vira um FAB M3 acima da
barra de navegação, como no Gmail e no Drive, em vez de um ícone no header. Um
quadrado preenchido ao lado do título pesava mais que ele, e em três páginas não
tinha nome acessível. O FAB vai por portal para `body` e `App.tsx` reserva a
altura dele no conteúdo, para a última linha e a paginação rolarem livres.

A partir de `lg` a sidebar nomeia a página, então o `<h1>` do header é
`srOnly`: segue sendo o primeiro heading para leitor de tela, mas não é pintado.
Abaixo de `lg` não há sidebar e o título aparece, como a top app bar do M3.

Ramifique por breakpoint com `useBreakpointValue(..., { ssr: false })` e um único
return antecipado, nunca com toggle de `display` no CSS: duas superfícies
montadas assinam o mesmo estado e o `hideOthers()` de cada uma marca a outra
`aria-hidden`, então uma esconde a outra, inclusive a que acabou de ser clicada.

Todo select é `components/ui/AppSelect.tsx`. Um `NativeSelect` entrega ao
Android o seletor do sistema, que ignora o tema.

### Listas e páginas de registro

Parceiros, marcas e códigos são tabela a partir de `md` e lista de duas linhas
abaixo. A linha de parceiro ou marca abre a página dele (`/partners/:id`,
`/brands/:id`, como cultivares abrem `/cultivars/:id`); código não tem página,
então a linha abre o histórico de acesso dele. Toda página preenche a área de
conteúdo, como no Cloud Console; só as páginas legais (largura de leitura) e
Profile (uma coluna de configurações) limitam a largura. O gutter é só do
`App.tsx`; a página não põe padding próprio.

As três páginas de registro usam `components/common/recordPage.tsx`: header,
Editar mais ⋮ (`RecordActions`; ícone de lápis abaixo de `md`), abas, o card
Sobre. Para subir de nível há o `BackLink`, botão de seta e rótulo a partir de
`lg` (um link de breadcrumb sozinho parecia legenda e as pessoas se perdiam),
compartilhado com a página de negociação; abaixo de `lg` ele dá lugar à seta da
app bar, que `usePageHeader(titleKey, backTo)` liga. As abas ficam em `?tab=` via
`useTabParam`: nenhuma é a visão geral, e a troca usa `replace`, para o Voltar
sair do registro em vez de percorrer as abas. Abas de lista são
`BrandsListContent`/`CodesListContent` com `partnerId` ou `brandId`: somem o
filtro e a coluna correspondentes e a página mantém o próprio título. O botão de
adicionar é o mesmo botão preenchido em todo lugar. A aba Padrões de uma marca é
o mesmo `StandardsSection` que a página Padrões mostra para uma marca. Abaixo de
`md` os dois filtros de códigos empilham sobre a lista, em vez de virar dois
funis idênticos na app bar.

O switch "Código de teste" do formulário tira o código dos dois relatórios (um
chip "Teste" marca a linha), e excluir um código assim avisa que as negociações e
o uso dele vão junto. O menu de um código de teste oferece "Liberar um acesso" no
lugar do histórico de acesso, que não é guardado; a linha abre o formulário do
código. Switches usam o recipe M3 de `recipes.ts`.

### Relatórios

Relatórios › Negociações (`/reports/negotiations`) e a página de detalhe
(`/:id`) ficam em `features/reports`, lazy e importadas por caminho. Uma
negociação é um PDF que o vendedor enviou ou baixou, ou um resumo em texto
(`format: "summary"`) compartilhado ou copiado (`delivery: "copied"`, só
resumos), não uma venda; a página diz isso e nenhum texto diz "venda". A API
conta *cotações*, não envios: o mesmo conteúdo comercial enviado de novo (um PDF
depois de um resumo, um reenvio do histórico) é uma negociação só, no período do
primeiro envio. A linha da lista mostra "N envios" quando `sends > 1`; o header
do detalhe diz quando foi enviada ("Primeiro envio em" para cotação reenviada), e
só cotação reenviada lista os envios em "Envios", do mais antigo ao mais novo.
"Uso" continua contando cada envio.

Intervalo de datas, "Comparar com" (período anterior ou o mesmo período do ano
passado), filtros, dimensão, ordenação e página são search params da URL. O
gráfico é SVG próprio (colunas, a comparação como linha e uma tabela oculta para
tecnologia assistiva). Toda linha de detalhamento mostra a variação contra o
período de comparação e "Última negociação". Nomes de clientes, o scorecard de
clientes, a lista, o export CSV e a anonimização (um registro, ou todos de um
cliente) só aparecem para superusuário (`userIsSuperuser`); a API aplica a mesma
regra. Totais em BRL e USD ficam separados. Negociações chegam pela entidade
`negotiations` via `useEntitySync`.

Relatórios › Uso (`/reports/usage`, `nav.usage`, também uma linha no painel de
conta mobile) mostra o ping diário de uso: scorecards, `UsageBreakdownTable` e
`InactiveCodesTable`, aberto a toda a equipe. Os scorecards escolhem a métrica do
gráfico pelo param `sort` da URL, e "PDFs enviados" e "Resumos enviados"
(contagens separadas) levam a Negociações com o mesmo período. `useUsageReport`
faz as dimensões que só existem nos dados brutos (tipo de dispositivo, SO)
esperarem o resumo do intervalo atual. Além da janela de dados brutos a API não
devolve contagem por dispositivo e passa a granularidade mensal; a página avisa
isso e também que um intervalo começado no meio do mês lê o mês inteiro.

### Diálogos e popovers

As armadilhas (`Dialog.CloseTrigger` sem filho, `size="full"` perdendo para a
geometria base do recipe, o override de z-index no `positioner`,
`Popover.Trigger asChild` descartando as props clonadas) estão em "Overlays,
portals and motion" no `CLAUDE.md` da raiz. Uma a mais só morde aqui:
`Popover.Trigger` também *mescla* o onClick, então um trigger com handler próprio
dispara a abertura duas vezes.

Todo diálogo de formulário passa por `components/common/FormDialog.tsx`; nunca
monte um `Dialog.Root` à mão em volta de um formulário. Abaixo de `md` ele é um
diálogo full-screen M3: barra superior fixa com ícone de fechar, o título e a
confirmação como botão de texto, o corpo rolando por baixo, insets de safe-area
em todas as bordas e sem rodapé. A partir de `md`, e em qualquer largura para
formulário de um campo (`fullScreenBelowMd={false}`: convite, renomear), é um
diálogo básico com Cancelar em texto, uma confirmação preenchida e sem ícone de
fechar. A confirmação é um botão `type="submit"` ligado por `form=`, então Enter
num campo de uma linha envia nos dois layouts. `onSubmit` devolve `false` quando
a validação falha, e o diálogo foca o primeiro campo `aria-invalid`. O user-event
ignora no Enter um submitter ligado por `form=`, então os testes em jsdom clicam
na confirmação; confira o caminho do Enter no Chromium.

Regras de campo, compartilhadas com as páginas de auth e de perfil:

- **Campo opcional diz isso no rótulo** ("Site (opcional)"). Campo obrigatório
  não leva asterisco; o `required` do `FormField` só define `aria-required`.
- **Erros seguem o tempo do Google** (`useFieldErrors`): o erro aparece quando o
  campo perde o foco ou o formulário é enviado, e depois atualiza a cada tecla.
  Os botões de envio ficam habilitados, porque é o envio falho que revela os
  erros e move o foco (`useFocusFirstInvalid` numa página inteira). Respostas do
  servidor (nome em uso, upload falho) aparecem na hora.
- **O texto de apoio fica sob o campo, e o erro toma o lugar dele.** Contador só
  existe onde a API impõe tamanho: o código de 4 dígitos.
- Logos passam por `LogoUploadField`: ele faz a checagem de tipo e tamanho, e o
  seletor e o limpar são botões de verdade.
- Abaixo de `md`, inputs e o combobox têm 48px (tamanho `md` do input em
  `recipes.ts`), e toda linha de radio, switch e checkbox tem pelo menos 48px.

### Prévia do logo

Clicar na placa do logo de um card abre
`components/common/LogoPreviewDialog.tsx`. Ele mostra o logo grande na placa que
a entidade usa de fato, ao lado da marca d'água do PDF no alfa real de 9%. Cada
prévia nomeia o destino pelo nome configurado do app (`__CLIENT_APP_NAME__`, um
define com padrão `Sator`, já que não há pacote compartilhado de onde ler o
`VITE_APP_NAME` do app do cliente, e `__APP_NAME__`), nunca pelos nomes de pasta
`app` e `admin`, que são nossos e não da equipe.

`utils/logoPlate.ts` guarda a parte pura: `contrastRatio` e `analyseInk`, que
divide os pixels não transparentes da arte numa população escura e numa clara e
pontua cada placa candidata pela **pior** população, porque uma placa que serve
uma metade e apaga a outra é o defeito que isso existe para pegar. Também informa
`hasTransparency`, que sai como uma linha de texto e não como prévia
quadriculada: a placa escura já mostra uma caixa branca embutida, então faltava a
explicação, não outra imagem.

O diálogo tem dois painéis acima de `md` e uma coluna abaixo. O seletor de placa
fica no primeiro painel, sob a prévia que ele repinta, para o layout de celular
não pôr uma segunda prévia entre a arte e o controle dela.

A prévia e o seletor são um par compartilhado (`LogoPlateField` e
`LogoInkReadout` em `components/common/logoArtwork.tsx`, sobre `useLogoFacts` em
`logoInk.ts`), usado por este painel e pelos dois formulários de upload
(`PartnerDialog`, `BrandFormDialog`): uma mudança vale nos três. Nos formulários
ele lê a object URL do `File` recém-escolhido, que é same-origin: a arte ampliada
**e** os números de contraste funcionam ali sem CORS do bucket, e é por isso que
a placa se decide no upload e não só depois. Ele só renderiza quando há arte para
ver.

A amostra sai de um segundo `Image` com `crossOrigin`, nunca do que está na tela:
um bucket cuja política de CORS omite esta origem deve custar os números, não a
prévia. As duas falhas (load bloqueado e canvas contaminado) avisam e degradam
para sem medição.

A placa se escolhe aqui e em nenhum outro lugar. Um radio no formulário de
criação seria um chute: na criação o arquivo ainda não subiu, então não há nada
para ver.

### Dados e eventos

Os três providers (`partners`, `cultivars`, `users`; `partners` também guarda
marcas e códigos, carregados como entidades separadas) montam na raiz e fazem
bootstrap assim que a sessão autentica: o login é navegação no cliente, então
eles nunca remontam e precisam rodar de novo explicitamente. Padrões e PMS não
têm cache offline, então o refetch pelo SSE é o único jeito de um grid ver uma
edição feita em outro lugar.

As entradas de rodapé não são provider: só `/footer` (Rodapé) as lê, então
`useFooterEntries` busca ao montar e de novo a cada evento `footer_entries`.
Reordenar é otimista e envia todos os ids (`PUT /footer-entries/order`); uma
recusa restaura a ordem antiga e busca de novo, porque `footer_order_mismatch`
quer dizer que a lista mudou em outro lugar. Abaixo de `sm` as setas de subir e
descer vão para o menu da linha: ao lado dela deixavam uns 80px para o nome numa
linha de 360px.

O SSE compara `lastEvent.entity` com um literal por provider, e a string que o
backend transmite é mantida separada da checagem do frontend. Um erro de
digitação falha em silêncio.

O stream também morre sempre que o cookie de acesso expira: `EventSource` não
envia header e não renova cookie. `EventsProvider` chama `refreshSession()` antes
de cada reconexão e recua de 3s a 60s, zerando no `open`. Sem o refresh ele
tentava de novo contra um `401` a cada três segundos, sem fim: noventa vezes num
único log de produção.

### Exportar e importar detalhes de cultivares

Dev e prod têm UUIDs diferentes, então o catálogo de cultivares viaja como
arquivo e as cultivares casam por `name` (com trim, sem diferenciar maiúsculas,
Unicode NFC). A lista Cultivares tem um menu de overflow antes de Criar:
"Exportar cultivares" grava todas, em ordem de nome, e "Importar cultivares" lê
um arquivo de volta por um plano revisado. O menu da página de registro tem o
mesmo par para uma cultivar.

O arquivo é um envelope JSON único para os dois fluxos, então o arquivo de um
funciona no outro:
`{ "format": "sator-cultivar-details", "version": 2, "exported_at": ISO, "cultivars": [{ "name", "is_brs", "species" | null, "details": CultivarDetailsRequest | null }] }`.
`species` é o valor de espécie da API, nunca um gênero tirado do binômio. A
versão 2 (5.33.0) traz `details.sources`, lista ordenada de `{ type, title, url,
checked_on }`; esta tela só lê a versão 2. `sources` é um campo só: o arquivo
que o traz substitui a lista inteira, o que o omite mantém a lista gravada. O
formato e o plano ficam em `features/cultivars/types/detailsFile.ts`; o gravador
sequencial, em `detailsImport.ts`.

A importação pela lista nunca grava antes de o diálogo ser confirmado. O diálogo
lista cultivares novas (cada uma com checkbox, marcada por padrão), mudanças de
identidade (`is_brs` e `species`, do antigo para o novo), detalhes gravados pela
primeira vez versus substituídos, a contagem das inalteradas e as entradas
inválidas com o motivo; as inválidas são puladas. Um nome novo que difere de um
existente só por acentos ganha o aviso "parece ser X" e começa desmarcado. Chave
que o arquivo omite mantém o valor gravado; só campo que o arquivo traz como null
é limpo. Um arquivo tem no máximo 1000 entradas, para a revisão listar cada uma.
Nada é excluído nem renomeado. As gravações rodam uma por vez e as falhas saem
por nome; cultivar cuja criação falha não recebe detalhes. Rodar o mesmo arquivo
de novo é idempotente: o plano parte do estado atual do servidor, então a segunda
execução reporta tudo inalterado.

A importação pela página de registro é só de detalhes e nunca toca o nome, o
`is_brs` ou o `species` da cultivar aberta. Ela pega a entrada com o nome desta
cultivar; se o arquivo tem exatamente uma entrada com outro nome, usa essa e o
diálogo diz "Detalhes de X"; com várias entradas e nenhuma igual, recusa. Os
valores do arquivo abrem o diálogo "Editar detalhes" de sempre, cada campo
alterado marcado "Do arquivo", como o preenchimento do Pasto Certo marca os
seus, e nada é salvo antes de Salvar. Campo que o arquivo não tem mantém o valor
do registro.

### Atualizações do service worker

Este app também é PWA, e o caminho de atualização é **a mesma implementação do
`app/`**: `src/sw.ts`, `src/lib/pwa.ts` e `pwa.test.ts` são idênticos byte a
byte nos dois apps e comparados no CI. Edite a cópia do `app/` e traga com `cp`:
este app já rodou um fork velho cujo botão de atualizar não fazia nada, em
nenhum aparelho. O botão sumiu: as atualizações são silenciosas e só se aplicam
no início de uma visita, a partir do `main.tsx`. A seção de service worker do
`app/README.md` explica o resto e vale igual aqui.

Não fazer precache de chunks torna um import `lazy()` velho mais provável aqui,
não mais raro: qualquer deploy remove os hashes da aba aberta. `AppErrorBoundary`
é uma cópia por app da do `app/`, fora do diff do CI.

Por app é a lista de precache em `vite.config.ts`: `admin/` faz precache só do
`index.html` e dos ícones, o bastante para instalar e servir o fallback de
navegação do SPA. Ele **não** funciona offline. Divide as regras de runtime
caching do `app/` como consequência do worker compartilhado, não por necessidade
própria.

### Tema

Só papéis de `theme/semantic.ts`, nomes de `textStyle` e radii de papel; nunca
degraus de escala escolhidos à mão, tamanhos de fonte crus ou radii em pixel.
`check:tokens` aplica isso aos arquivos de `scripts/migrated-files.json`; inclua
o arquivo ali no commit que o migra. `tokens.ts`, `semantic.ts`, `springs.ts` e
`theme.test.ts` são idênticos byte a byte às cópias do `app/`, atrás do mesmo
diff de CI que guarda os arquivos de PWA: copie de lá, nunca edite os dois à mão.
`recipes.ts` e `density.ts` são por app e ficam fora dele de propósito. Ícones
vêm **só de `react-icons/md`**, e `cross-app-guards-ci.yml` rejeita qualquer
outra família.

## Deploy

Vercel (`vercel.json`), contra a API Go em `../api`.

A CSP do `vercel.json` fixa o script de boot inline do `index.html` pelo
`sha256-` do arquivo *gerado*, então editar esse script deixa o deploy em tela
branca até o hash ser recalculado; `npm run check:csp` pega isso e imprime o
substituto. Os scripts dos dois apps diferem (cada um lê a própria chave de
idioma no storage), então os hashes também; nunca copie o do `app/`. Um host
externo novo precisa também da própria entrada em `connect-src`/`img-src` ali.
