# Sator — passagem do sistema

Para quem nunca viu o repositório e precisa mudá-lo com segurança. Este documento dá o
mapa e os invariantes; o detalhe fica no README de cada componente (`api/`, `app/`,
`admin/`, `reader/`), apontado por seção. Regras permanentes e armadilhas: `CLAUDE.md`,
que vale uma leitura inteira antes da primeira mudança grande. Estado de branch, dívida
aberta e o que está estacionado: `docs/STATUS.md`.

## 1. O produto

O Sator calcula **SPV (Sementes Puras Viáveis)** para compradores de sementes forrageiras.
Do rótulo do lote (pureza, viabilidade, germinação, PMS) e de uma taxa de semeadura, dá
sementes viáveis e plantas estabelecidas por m² e por metro linear, e custo por hectare.

- **`app/`**: cliente. Calculadora, catálogo de cultivares, comparação de dois cálculos,
  relatórios PDF. Instalável, offline, celular primeiro.
- **`admin/`**: equipe. Cultivares e detalhes agronômicos, parceiros e marcas, padrões e
  tabelas de PMS por marca, usuários e papéis, analytics de login, relatórios.
- **`api/`**: Go. Fonte da verdade de toda regra abaixo. Os frontends espelham regras
  pela interface; nunca são donos de uma.
- **`reader/`**: lê páginas do Pasto Certo em Chromium headless para a `api/` (§2.5).
- **`backup/`**: job noturno que salva banco e logos, cifrados, em outro bucket (§6).

Cliente não tem conta. Um **código** (um parceiro vendedor vendendo uma marca) entra com
quatro dígitos, e essa sessão é a identidade de tudo no `app/`. Vários parceiros podem
vender uma marca, cada um com seu código, e todos veem os padrões dela. Fora de escopo,
salvo pedido: auto-cadastro público, pagamentos, multi-tenancy além de parceiro/marca,
app nativo.

A interface sai em pt, en e es; o português é a fonte. `<html lang>` segue o idioma
escolhido: o script de boot do `index.html` resolve na primeira pintura,
`LanguageProvider` mantém depois de uma troca.

## 2. Regras de domínio

Todas são impostas na `api/`. Os frontends repetem algumas para resposta imediata, de
propósito.

### 2.1 O cálculo de SPV

Autoridade: `app/src/features/calculator/utils/spvCalculations.ts`, curto o bastante
para ler inteiro.

```
pure seeds per gram          = (1000 / PMS) × purity
pure viable seeds per gram   = pure seeds per gram × viability
pure viable seeds per m²     = pure viable seeds per gram × kg/ha × 0.1
established plants per m²    = pure viable seeds per m² × germination
investment per hectare       = price per kg × kg/ha
```

O vendedor também pede o kg/ha que atinge uma meta de plantas estabelecidas por m² (por
metro linear em linha). Todo resultado é linear em kg/ha, então a fórmula é resolvida
para ele (`requiredWeightPerHectare` em `utils/formState.ts`; espaçamento em cm no
formulário, em m aqui):

```
kg/ha (broadcast) = target × 10 ÷ (pure viable seeds per gram × germination)
kg/ha (inline)    = target × 10 ÷ (pure viable seeds per gram × spacing m × germination)
```

O resultado arredonda **para cima** em 0,1, para cumprir a meta, com um epsilon para que
ruído de float (30.000000000000004) não some um passo. O valor vai para o formulário e o
cálculo direto roda sobre ele.

- **Nada arredonda antes da view formatar.** `computeRawResults` devolve números crus e a
  comparação deriva dela, então tabela e relatório não divergem. Exceção: dinheiro, fixo
  em duas casas, porque artefato de float em moeda parece bug. O arredondamento de
  contagens na exibição (§2.6) não deve migrar para cima.
- **Valores por metro linear dependem do espaçamento** e só se comparam entre duas
  semeaduras em linha; a comparação os omite quando os métodos diferem.

### 2.2 PMS e padrões

PMS é do lote, não da cultivar. Um **padrão** é uma tabela nomeada de PMS de uma marca,
um valor por cultivar; escolhê-lo preenche o PMS da calculadora. Três casos:

1. O padrão tem valor para a cultivar: usa, somente leitura.
2. O usuário escolhe "Outro": editável.
3. **O padrão não tem valor para a cultivar**: editável. Estado normal, não erro.

O caso 3 já quebrou duas vezes. Derive a editabilidade a cada render, do formulário, da
cultivar e da lista de padrões. Nunca de um valor digitado ser null: isso só
ressincroniza quando muda o *padrão* e fica velho quando muda a *cultivar*.

**Compartilhar** aponta dois padrões para um `pms_set`: editar um muda os dois.
**Copiar** bifurca os valores na criação. Desanexar bifurca para um set novo e limpa o
compartilhamento dos dois lados. Apagar um lado não leva o set; ele morre com o último
padrão que aponta para ele. Apagar uma *marca* cascateia no banco e pula a limpeza de
órfãos do serviço, então outra marca no mesmo set precisa seguir funcionando. Os
cenários estão numerados em `api/internal/server/integration_test.go`; leia antes de
mexer.

### 2.3 Cultivares BRS e licença da marca d'água

Cultivares BRS são restritas pela EMBRAPA. Só algumas marcas podem vendê-las, e o
relatório de uma leva os logos de uma marca licenciada.

Resolução (`api/internal/partner_brands`): a marca que o código vende, se licenciada
(`can_sell_brs`); senão a única marca BRS padrão. A licença é da marca: todo código que
vende Ponto Alto ou Nova Safra a herda, e a marca própria de uma loja cai na padrão. Sem
nenhuma, a resolução **falha** e o PDF aborta; marca d'água sem licença é o que o recurso
impede. A mesma resolução escolhe os padrões, então padrão e logo não divergem.

- No máximo uma marca padrão (índice único parcial); conceder tira o detentor atual na
  mesma transação.
- Check constraint proíbe padrão sem licença. O formulário do `admin/` espelha, para que
  desmarcar a licença não gere estado que o backend rejeita.
- `can_sell_brs` vem na resposta de auth da marca e o `app/` decide localmente: marca
  licenciada nunca chama `GET /standards/brs` nem `GET /brs-brand` (ambos resolvem para
  ela mesma). Só a não licenciada busca; `StandardsProvider` pré-carrega no boot e
  guarda em cache.
- Mudança de licença viaja no frame `session_refresh` (§3.3), não como entidade SSE.

### 2.4 Espécies

**O gênero exibido é nome comercial, não a primeira palavra do binômio**: o mercado diz
*Brachiaria* e *Panicum* onde a taxonomia diz *Urochloa* e *Megathyrsus*. Leia o campo
ou `GET /cultivars/species`; nunca quebre o binômio (`api/README.md`, "Espécies não são
parseadas").

### 2.5 Detalhes de cultivar e Pasto Certo

Detalhes guardam **só valores publicados**, rastreáveis a uma fonte: usos, ciclo,
propagação, nove níveis O5 (1 = baixa … 5 = alta), seis faixas `numrange` e `sources`,
lista jsonb ordenada de `{type, title, url, checked_on}`, no máximo 10, `type` em
`embrapa`/`unipasto`/`other`. A primeira é a principal; a ordem
do dono é Embrapa, Unipasto, o resto. Sem texto livre, nada se traduz; o DeepL saiu.
`PATCH` substitui os detalhes como enviados.

A migração `00039` arquivou cada linha antiga inteira em `cultivar_details_archive`, em
vez de converter valores sem fonte. A `00040` virou as colunas `source*` numa lista de
um. As duas mantêm as colunas antigas para que uma imagem de rollback suba; uma migração
futura as apaga. A taxa de semeadura (`seeding_rate_kg_spv_ha`) saiu do produto em 5.34:
ignora o fator de estabelecimento e confundia o vendedor ao lado do cálculo; a coluna fica
até a mesma limpeza.

O Pasto Certo da Embrapa é uma casca que o navegador preenche via API assinada, então a
`api/` não consegue buscá-lo: `POST /pasto-certo/read` (só staff) chama o `reader/`, que
abre a página em Chromium headless, e mapeia os rótulos em `internal/pastocerto`. Nada é
salvo; a equipe revisa e clica Salvar. Só a falta de rótulo **obrigatório** (Cultivar,
fertilidade) falha a leitura; outras lacunas vêm por campo. Escala: baixa/desfavorável 1,
média/intermediária 3, alta/favorável 5, "muito" satura, duas palavras dão o passo entre
vizinhos ("Média a Alta" 4), pares sazonais (seca, águas) viram uma faixa. O Pasto Certo
não mostra ciclo; a equipe digita. Erros: `api/README.md`, "Leituras do Pasto Certo";
diagnóstico no §6.

### 2.6 A comparação e o veredito

Dois cálculos, nunca três: um terceiro é recusado em vez de descartar o mais antigo, e um
par idêntico também (daria 0% e duas linhas indistinguíveis). Cada recusa tem seu toast;
o usuário não perde o cálculo que acabou de fazer. Entradas vivem só no `sessionStorage`.

O app explica as duas regras do veredito, porque o cliente não consegue conferi-las:

- **O percentual é sobre o menor valor**: `(high − low) / low × 100`. "A é 50% melhor"
  significa A = 1,5 × B.
- **Vence a maioria de dois em três** entre plantas estabelecidas por hectare, custo por
  1.000 plantas estabelecidas e índice de eficiência. As linhas de vantagem repetem esses
  números e ficam fora da contagem.

`utils/calculationTrace.ts` refaz cada passo do formulário guardado via
`computeRawResults`, então a explicação não se afasta da aritmética. É pura e sensível ao
locale, pronta para um apêndice de PDF sem segunda fonte da verdade.

**Contagens arredondam só na exibição.** `formatCount` mostra inteiros de 10 para cima e
uma casa abaixo, onde 0,4 planta/m² viraria "0". Duas entradas podem mostrar "127" com
delta abaixo de 1% (127,4 contra 126,4).

**Uma entrada é editável.** "Editar" remove a entrada e carrega formulário e área na
calculadora por estado do router (`openInCalculator`), consumido uma vez e trocado por
`null`, porque `history.state` sobrevive a reload. Desfazer devolve a entrada ao índice
antigo. "Calcular com esta cultivar" usa o mesmo canal. Do histórico, `openInComparison`
passa um `comparisonLoad` a `/comparison` (`readComparisonLoad` não confia em nada),
consumido uma vez, com toast de desfazer quando substituiu entradas.

## 3. Como as peças se encaixam

### 3.1 Backend

`cmd/api/main.go` → `server.InitServer` → `MapHandlers` é a raiz de composição, ligada à
mão, sem DI. Cada `internal/<domain>/` é handler / service / model+mapper / dto. Banco via
`pgx` e `sqlc`; `internal/db/sqlc/` é gerado, nunca editado à mão nem incluído num
rename. Toda escrita: transação, escrita, evento na mesma transação, commit, e só então
broadcast. HTTP externo roda antes da transação. Erros de domínio em `internal/my_errors`,
no switch de `HTTPStatus`; os frontends decidem pelo `code`, nunca pela mensagem.
Detalhe: `api/README.md`, "Escritas, eventos e broadcasts".

### 3.2 Os dois sistemas de auth

Staff (`internal/user/auth`, e-mail e senha, `admin/`; superusuário é um flag) e código
(`internal/partner_brands/auth`, quatro dígitos, `app/`) assinam com o mesmo segredo JWT.
A assinatura não diz qual sistema emitiu o token; a claim `subject_type` diz, e
`RequireSubjectType` a impõe. Sem ela, uma sessão de marca (um chute entre dez mil
códigos) alcança toda rota de admin. **É o invariante mais importante do código.**

A sessão de código tem subject type `partner_brand` e subject id um `partner_brands.id`:
parceiro *vendedor* e marca vendida. O guard lê o `is_active` do vendedor; desativar o
dono da marca mantém o código de uma loja, desativar a loja o encerra. `www.` e `admin.`
são o mesmo site, então o navegador manda as duas sessões; cookies, audiência e o que um
terceiro subject type exige: `api/README.md`, "Dois sistemas de auth, um segredo".

O código é a única credencial. Trocá-lo revoga seus refresh tokens e grava
`sessions_revoked_at`, que mata access tokens já emitidos na próxima requisição
(`api/README.md`, "Códigos são credenciais"). Não há revogação avulsa: encerrar sem
trocar o código só fazia todos redigitarem o mesmo código. Apagar um código, ou
desativar o parceiro, revoga todo refresh token do subject e envia `session_revoked`: o
app aberto sai na hora.

Força bruta: limitador em memória por IPv4 ou /64 de IPv6, mais um contador global,
cobrado por código errado, que fecha o login de marca na janela depois de 100; é o
anteparo contra quem troca de endereço. O IP é `X-Real-IP` com `TRUST_PROXY_HEADERS`
ligado, o header que a borda do Railway documenta; ligado sem esse proxy, o limite por
IP vira resetável. Os limitadores supõem uma réplica só (`docs/SECURITY-REVIEW.md`,
F-4). O anteparo desacelera a enumeração de dez mil códigos, não impede. Aceito: códigos
seguem com quatro dígitos por decisão do dono, porque um código descoberto não importa.

### 3.3 Eventos e SSE

Escritas gravam evento e fazem broadcast (`internal/sse`). O payload leva só
identificadores (id, tipo, entidade, quem, quando); o cliente rebusca o que já podia
ler. Sessão de marca vê só a allowlist `brandVisibleEntities`; staff vê tudo.

- Reconexão reenvia só o **evento mais novo por entidade** desde o `lastEventID`
  guardado; cliente sem id não recebe nada.
- As strings de entidade do backend e do frontend são mantidas separadas
  (`features/events/types/entities.ts` em cada app). Erro de digitação falha em
  silêncio: a tela só não atualiza. Assine por `useEntitySync` (`CLAUDE.md`).
- `EventSource` não manda header nem renova cookie: com o access expirado o stream
  morria em 401. Os providers chamam `refreshSession()` antes de reconectar e recuam de
  3s a 60s, zerando no `open`; importe-o **pelo caminho**, porque o barrel de auth
  importa o provider de volta.

Dois frames de controle sem número, nunca persistidos nem reenviados (o que precisa
sobreviver a uma queda reconcilia no mount; `AuthProvider` chama `getMe()` no boot):

- `session_revoked` encerra a sessão com `{"reason": ...}`, o
  `partner_inactive`/`sessions_revoked` que o guard daria; escolhe o banner de login.
- `session_refresh` manda uma marca, ou todas quando o detentor BRS padrão muda,
  rebuscar a própria marca e os padrões.

Existem para que mudanças de marca alcancem a sessão sem pôr `brands` ou
`partner_brands` na allowlist: um código se obtém chutando quatro dígitos e não pode
observar a equipe. Mover um código para outra marca também emite `brand_standards`, a
única entidade em que o app recarrega padrões.

### 3.3a Entradas do rodapé

`footer_entries` é a lista ordenada do rodapé, no máximo 4: entrada de parceiro (lida ao
vivo do parceiro) ou própria. Escritas só de staff, sob um advisory lock, emitindo
`footer_entries`, que está na allowlist de marca. Tabela vazia: os clientes caem nos
Basso e MHM embutidos (`app/src/constants/footer.ts`). Parceiro no rodapé não pode ser
apagado (`partner_in_footer`). A equipe edita na página Rodapé (`/footer`). Chamava-se
"credits" até a 5.9.0, que lia como dinheiro; a migração 00030 renomeou a tabela. Rotas e
códigos: `api/README.md`, "Entradas do rodapé"; cache: `app/README.md`.

### 3.3b Negociações

Todo PDF compartilhado ou baixado e todo resumo em texto compartilhado ou copiado,
reenvios do histórico incluídos, vira uma *negociação* (`negotiations` e
`negotiation_items`, migrações `00031` e `00034`). Não é venda, e o console nunca diz
que é. O vendedor fica gravado por nome; um trigger apaga linhas com mais de 5 anos
desde o recebimento, a retenção da política de privacidade. Guarda nome do cliente e da
fazenda, nunca IP: cidade, estado e país vêm do IP no recebimento.

- `POST /negotiations` (`brandOnly`) é idempotente pelo id gerado no aparelho.
  `negotiations` não está na allowlist de marca.
- Relatórios são `staffOrForbidBrand`. Tudo que mostra cliente (nomes, lista, detalhe,
  CSV, anonimização, dimensão `client`) exige superusuário, lido do banco a cada
  requisição: rebaixar vale na hora.
- Relatórios contam *cotações*, não envios (migração `00035`): `quote_key` junta um
  resumo, seu PDF e os reenvios numa negociação datada pelo primeiro envio, via a view
  `negotiation_quotes`. Anonimizar um envio limpa a cotação inteira. O relatório de uso
  conta cada envio.
- Dias e meses de Brasília. BRL e USD nunca são convertidos. O CSV neutraliza fórmula
  com `'`.

O `app/` enfileira cada registro em `${appName}_outbox` e envia sob a sessão da marca que
o criou, mesmo após logout (até 30 dias). O `admin/` lê em Relatórios › Negociações.
Registro LGPD art. 10 §3: `docs/LEGITIMATE_INTEREST_ASSESSMENT.md`. Rotas, regras de
contagem e formato do CSV: `api/README.md`, "Negociações"; fila e aviso no PDF:
`app/README.md`, "Negociações".

### 3.3c Uso

Uma vez por dia de Brasília por marca, o `app/` manda `POST /usage/ping` (`brandOnly`,
204, sem evento) com um id de aparelho aleatório que sobrevive ao logout. O servidor
grava em `usage_days` (migração `00032`) o próprio dia de Brasília e a geo do IP, sem o
IP: uma linha por código, aparelho e dia. Linhas cruas são registros de acesso e vivem
seis meses (Marco Civil art. 15, necessidade da LGPD).

Um trigger de statement dobra cada mês completo em `usage_monthly_codes` e
`usage_monthly_places`, sem aparelho, reivindicando o mês em `usage_rollup_months` para
nunca contar duas vezes, e depois expurga. Protocolo da reivindicação:

- `INSERT ... ON CONFLICT DO NOTHING RETURNING`: um statement concorrente bloqueia até o
  primeiro fazer commit (e então pula) ou abortar (e então reivindica).
- Do mês mais antigo ao mais novo, para que dois statements não entrem em deadlock. O
  expurgo só roda depois de reivindicado todo mês com linhas.
- Um mês é reivindicável a partir do dia 2 do seguinte (`usage_claim_horizon`, `00033`):
  a reivindicação é final, e um ping carimbado antes da meia-noite pode fazer commit
  depois.
- Linhas gravam o código; apagar o código só anula `partner_brand_id`, e o uso ainda
  dobra sob ele.

`/reports/usage/{summary,breakdown,inactive}` são `staffOrForbidBrand`, abertas a toda a
equipe. Intervalo além da janela crua lê os rollups: aparelhos null, granularidade mês,
flags `rollup` ligados (começar no meio do mês lê o mês inteiro), e os breakdowns
`device_type` e `os` respondem 400. Rotas: `api/README.md`, "Uso".

### 3.3d Códigos de teste

A equipe testa com códigos reais. `partner_brands.is_test` (migração `00037`) tira o
código dos dois relatórios na leitura, então marcar esconde também o passado. Apagar um
código de teste apaga negociações e uso dele (trigger `BEFORE DELETE`). Código de teste é
credencial que nenhum relatório vigia, então só entra liberado: "Liberar um acesso"
(`POST /partner-brands/{id}/unlock-login`, migração `00038`) abre dez minutos e um login;
travado, responde como código inexistente e cobra o anteparo global. Marcar como teste
revoga as sessões. Logins de teste não vão para `login_analytics_events`; o evento da
liberação nomeia quem liberou. Detalhe: `api/README.md`, "Uso".

### 3.4 Imagens

Logos de parceiro e marca e avatares passam por `internal/image` para storage S3 (R2 em
produção, MinIO local), deduplicados por SHA-256: duas entidades podem dividir um
objeto, e apagar uma não remove o arquivo da outra. Não há URL pública; o cliente troca
o id por uma URL pré-assinada curta. Uma sessão de marca vê só o seu parceiro vendedor,
a marca que vende, a marca BRS padrão e o dono dela, e os logos do rodapé.

**CORS do bucket.** Ler os bytes com `fetch` exige política CORS no bucket. Já falhou em
produção em silêncio: `200` sem `Access-Control-Allow-Origin`, todo relatório nos logos
embutidos, e o objeto seguia aparecendo num `<img>` (carga no-cors não precisa do
header). Dois consumidores: a marca d'água do PDF no `app/` e a medição de contraste da
prévia de logo no `admin/`, então **as duas origens** entram em `ALLOWED_ORIGINS`, e o
`app/` é **`www.`** (origens casam como string exata). O R2 não manda `Vary: Origin`:
depois que um `<img>` carrega uma URL, um `fetch` lê do cache a cópia sem header; daí
`cache: "no-store"` em `features/images/logos.ts`. `sync-cors` e o token que ele exige:
`api/README.md`, "Comandos de operador".

Todo upload vira PNG transparente. SVG é detectado pela tag raiz no primeiro kilobyte e
rasterizado com `oksvg` na caixa de 1024px, não no `viewBox`. O `oksvg` **descarta
`<text>` sem erro**: logo sobe com texto em contornos, ou como raster.

Arte é tinta fixa, então a placa é da entidade, não do tema: `logo_plate` (`light`/`dark`)
em `partners` e `brands`, validada por `image.ResolveLogoPlate` antes do upload
(`api/README.md`, "A placa do logo"). O `admin/` a escolhe na prévia, que mede o contraste
em cada placa e indica a que passa AA (`admin/README.md`, "Prévia do logo").

A marca d'água leva o parceiro vendedor e a marca (Basso é o vendedor quando o código é
da própria Basso), a 9% de alpha sobre branco, sem placa; a prévia mostra esse painel
com legenda para evitar o chamado "por que meu logo sai tão fraco". Os dois rodapés, do
app e do relatório, desenham as entradas do §3.3a, iguais para todos; o logo do próprio
vendedor fica no painel de conta, sob a linha do parceiro.

**`GET /partners` é só staff e responde 403 à sessão de marca, não 401.** O rodapé o
buscava e deixava uma loja ver as outras; um 401 faria o app instalado girar o refresh
token a cada carga. `GET /partners/{id}` responde à marca só para o próprio vendedor. O
app limpa a store `partners` e grava só o próprio parceiro, numa transação.

### 3.5 Aceite dos documentos legais

`LEGAL_VERSION` (data em string, uma por frontend) é a versão da política e dos termos no
build. Subi-la pede novo aceite a todos. O aceite é gravado duas vezes:

- **`localStorage` é o portão**, um flag de UX, não prova. `App.tsx` o lê para
  renderizar `AcceptTerms` em vez do router, e funciona sem sessão porque fica acima do
  login. Versão antiga recebe `TermsUpdateDialog` sobre o app: um botão de aceite, sem
  fechar, oculto em `/legal/*` para os links serem legíveis. Até aceitar nada é gravado;
  o ping de uso espera.
- **`legal_acceptances` é a prova** (subject id e type, versão, hash, timestamp), via
  `POST /legal/acceptance` de `useLegalAcceptanceSync`, que dispara do `App.tsx` com
  sessão e versão atual aceita. Idempotente em `(subject, version)`; um POST falho deixa
  `legalAcceptanceSynced` vazio e o próximo mount tenta de novo. A rota é `protected`:
  os dois subject types aceitam os mesmos documentos.

Os documentos vão no bundle (`features/legal/assets/*.md`). Cada `vite.config.ts` gera
`__LEGAL_HASH__` no build: sha256 sobre os seis arquivos em ordem de nome, cada nome e
corpo seguido de NUL. O POST exige o hash (`document_hash`, 64 hex minúsculos, migração
`00036`), então o registro nomeia o texto exato mesmo se uma edição esqueceu de subir a
versão. O hash não pede novo aceite; só `LEGAL_VERSION` pede. Registros anteriores à
5.26.0 não têm hash.

### 3.6 O `app/` é offline-first

Renderiza do IndexedDB e reconcilia com a rede depois; offline vem do precache do
Workbox, não do que o `index.html` pré-carrega. Subir `DB_VERSION` cria uma
store; stores por marca gravam o id da marca e tratam divergência como cache miss, e o
logout as limpa; registros em cache são anteriores aos campos novos. Detalhe:
`app/README.md`, "Offline-first é restrição, não feature flag".

Há três bancos. Os outros dois existem para nunca subir o `DB_VERSION` de `lib/db`:
IndexedDB não faz downgrade, e uma subida quebraria o rollback em todo aparelho.

- `${appName}_local`: histórico de cálculos e, desde a 5.20.0, comparações entregues. Só
  do aparelho, por marca, apagado no logout (`app/README.md`, "Histórico de cálculos").
- `${appName}_outbox`: fila de negociações, o único que o logout não limpa, porque o
  registro offline precisa chegar à marca que o fez (`app/README.md`, "Negociações").

O **service worker** custou mais depuração que tudo o resto. É escrito à mão
(`src/sw.ts`, `injectManifest`) para que `SKIP_WAITING` se ligue de forma síncrona.
Atualizações são **silenciosas e aplicadas só no início** (ou na volta após 30 minutos
oculto), sem prompt e nunca no meio da sessão: o vendedor vende com o app aberto. Worker,
registro (`src/lib/pwa.ts`) e testes são idênticos byte a byte nos dois apps e comparados
no CI; só o precache difere (o `app/` guarda tudo, o `admin/` o bastante para instalar).
Detalhe e medições: `app/README.md`, "Atualizações do service worker".

### 3.7 Páginas do `admin/`

A página não renderiza as próprias ações: chama `usePageHeader(titleKey, backTo)` e
posiciona ações com `PageActions` (`components/layout/PageHeaderContext.tsx`), toolbar a
partir de `md`, ícones no header abaixo, uma aberta por vez. Ramificação por breakpoint é
JavaScript com um early return, nunca toggle de `display`: duas cópias montadas se
escondem uma à outra via `hideOthers()`. Detalhe: `admin/README.md`, "Ações da página".
Relatórios › Negociações e › Uso: `admin/README.md`, "Relatórios". Quem não é
superusuário nunca vê dado de cliente; a API impõe, a página esconde os controles.

## 4. Rodando

```sh
./run                 # postgres + api + app + admin, da raiz do repo
./run down            # para tudo; senão a porta 8080 fica ocupada
```

Por componente: na `api/`, `./run.sh` (Postgres no Podman e `go run`) e
`./run.sh migrate`; nos frontends, `npm run dev`.

| Componente | Verificação, igual ao CI |
| --- | --- |
| `api/` | `gofmt -l .`, `go vet ./...`, `go test -race ./...`, `go build ./...` |
| `app/`, `admin/` | `npm run lint`, `check:tokens`, `npm test`, `npm run build`, `check:csp`, `check:sw` |

`check:csp` e `check:sw` leem `dist/` e rodam depois do build. O `lint` **não** está nos
workflows de frontend; rode localmente. `cross-app-guards-ci.yml` compara byte a byte o
que os frontends compartilham (tema, caminho do PWA, `useEntitySync`, bottom sheet; lista
no workflow) e rejeita ícones fora de `react-icons/md`.

Typecheck sem build: `./node_modules/.bin/tsc --noEmit -p tsconfig.app.json`; `npx tsc
--noEmit` não checa nada e reporta sucesso. `src/sw.ts` só é alcançado por
`npm run build` (`tsc -b`).

A suíte Go `integration` precisa de Postgres real e é pulada, não falha, sem ele. `go
test ./...` verde **não** significa que os caminhos transacionais rodaram.

## 5. Deploy e ambientes

| Componente | Plataforma | Notas |
| --- | --- | --- |
| `api/` | Railway, de `api/Dockerfile` | Migrações no comando de pré-deploy |
| `reader/` | Railway, só rede privada | Raiz `/reader`, watch path `/reader/**` |
| `backup/` | Railway, cron diário | Raiz `/backup`, watch path `/backup/**`; só produção |
| `app/`, `admin/` | Vercel, um `vercel.json` cada | Rewrite de SPA e headers de segurança |
| Banco | Postgres no Railway | Migrações Goose |
| Object storage | Cloudflare R2 | MinIO local |
| E-mail | API HTTPS do Resend | Alguns hosts bloqueiam SMTP de saída |
| Geo | MaxMind GeoLite2 | Baixado no start, atualizado por semana |

**O Railway faz deploy no push e migra antes de alguém olhar.** Acerte variáveis e
backfills de que a migração dependa antes do push.

A imagem **não** migra sozinha: `ENTRYPOINT ["./main"]` com `CMD ["serve"]`, e
`runMigrations` só roda pelo subcomando `migrate`. Quem migra é o **comando de
pré-deploy** do serviço, `./main migrate`. Sem ele o serviço sobe contra schema não
migrado; configurá-lo faz parte de provisionar um ambiente.

Branches de deploy, Wait for CI e o `ignoreCommand` da Vercel estão em `CLAUDE.md`,
"Branches and deploys". O essencial: `sator-api` sai de `main` e `dev-sator-api` de
`development`, pelo watcher do Railway (watch path `/api/**`); `api-ci.yml` não tem job
de deploy. Qualquer workflow vermelho no commit, inclusive `app-ci` ou `reader-ci`,
marca o deploy da API como `SKIPPED` sem alerta. A Vercel compara só `HEAD^ HEAD`: um
commit só de docs por cima pula o build. Depois de integrar, faça fast-forward de
`development`.

O reader divide `READER_TOKEN` com a API, cujo `READER_URL` aponta para ele.

A major da API é o prefixo `/api/v{major}`: subi-la quebra e força redeploy dos
frontends. O `VERSION` da raiz é a verdade; `./bump-version.sh` o propaga. Nunca edite as
cópias dos subdiretórios à mão.

Variáveis de ambiente: documentadas em `api/example.env`; as que mudam comportamento, em
vez de levar credencial, estão destacadas em `api/README.md`.

## 6. Runbook

**Saiu um deploy mas o usuário vê o build antigo.** Esperado até a próxima abertura, ou
a volta após 30 minutos oculto (§3.6). Se a mesma atualização volta a cada abertura, o
reload está vindo antes do worker ativar; veja `src/lib/pwa.ts`. *Service worker ignored
SKIP_WAITING; dropping it and reloading* no console diz que a atualização chegou pelo
fallback caro, com o worker congelado. É o sinal para ir a um aparelho real.

**Analytics de login sem localização.** Geo exige `TRUST_PROXY_HEADERS=true` atrás do
proxy *e* credenciais do MaxMind. Endereços privados, loopback e NAT de operadora não
resolvem, de propósito. A base fica no filesystem do container: todo deploy baixa uns 60
MB, contra um limite gratuito de 30 por dia. Um crash loop queima a cota.

**"Preencher pelo Pasto Certo" falha.** `reader_unavailable`: `READER_URL` ou
`READER_TOKEN` vazio na API, token diferente do reader, ou reader fora.
`pasto_certo_not_loaded`: nenhuma aba renderizou nos 30s do reader; o Pasto Certo pode
estar lento, tente de novo antes de depurar. `pasto_certo_unreachable`: a navegação do
Chromium falhou (`net::ERR_*` no log do reader); o site caiu, não nós.
`pasto_certo_page_unrecognised`: sumiu um rótulo obrigatório; atualize os rótulos de
`internal/pastocerto/mapping.go` contra uma leitura nova.

**Um vendedor não deve mais ter acesso.** Apagar o código, ou desativar o parceiro
vendedor, encerra o acesso na próxima requisição ou refresh, em todo aparelho. Desativar
o *dono* da marca não. Trocar o código com a caixa de revogação marcada encerra toda
sessão na próxima requisição, inclusive access tokens já emitidos.

**Perda ou corrupção do banco ou dos logos.** Restaure o backup da última noite num banco
novo, nunca por cima do defeituoso: `backup/README.md`, "Restaurar". Precisa da chave
privada do age, que não está na Railway nem na Cloudflare. Perde-se o que entrou desde a
última madrugada.

**Chegou "Backup do Sator FALHOU", ou não chegou o e-mail do dia 1º.**
`backup/README.md`, "Se falhar".

**Alguém precisa de conta de staff.** Convites saem do `admin/`. O primeiro superusuário
nasce no boot de `SUPERUSER_EMAIL` / `SUPERUSER_PASSWORD`. Não há cadastro público e
`Register` não tem endpoint HTTP.

**O convite não chegou ou expirou (48h).** *Reenviar convite*, no menu da linha de um
usuário pendente: `POST /users/{id}/invite` (só superusuário, corpo `appURL` + `lang`
como no create). Grava token e validade novos num statement, matando o link anterior, e
reenvia o e-mail após o commit; a resposta traz `emailSent`. Usuário que já aceitou: 409
`user_not_pending`.

**O relatório sai com MHM e Basso embutidos em vez dos logos do vendedor e da marca.**
Nada dá erro: `chrome.ts` captura o fetch e carimba o fallback, com um `warn` no console.
É o CORS do bucket (§3.4). Confira `access-control-allow-origin` numa URL pré-assinada
com `curl -D - -H 'Origin: https://www.calculadoraspv.com.br'` e rode `sync-cors` com um
token de storage elevado temporariamente. `ALLOWED_ORIGINS` deve listar o host `www.`
primeiro: é onde o `app/` roda.

## 7. Trabalhando com segurança

As regras completas estão em `CLAUDE.md`. As que mais custaram:

- **jsdom verde não prova nada sobre camadas.** Dez defeitos (camadas dispensáveis,
  foco, empilhamento, timing de portal, ordem de pintura) só apareceram no navegador real
  com tudo verde. Teste no Chromium, e service worker num Android real.
- **Verde local não prova** quando uma asserção síncrona corre contra uma escrita
  assíncrona: o runner do CI é mais lento e perde a corrida. Ache a escrita; não use
  retry. Casos em `docs/STATUS.md`.
- **Nenhum teste toca a rede.** Uma rejeição sem stub que chega após o fim do arquivo
  derruba o worker do vitest: `64 passed (65)`, nenhum teste falho para olhar.
- **Os frontends são paralelos, não compartilhados**, por decisão. Os arquivos do §4 são
  cópias idênticas: edite uma e copie para a outra. `recipes.ts`, `density.ts` e as
  listas de precache ficam fora de propósito; o resto diverge livremente.
- **Leia o tema antes de estilizar.** Papéis de `theme/semantic.ts`, `textStyle` e raios
  por papel. `npm run check:tokens` impõe isso aos arquivos de
  `scripts/migrated-files.json`; inclua o arquivo no commit que o migra.
