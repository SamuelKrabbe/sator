# Sator — API

API REST em Go: Postgres via `pgx` e `sqlc`, migrações Goose, sessões JWT,
broadcasts SSE. É a fonte da verdade das regras de negócio; `app/` e `admin/`
as espelham.

Convenções e armadilhas do repositório estão no `CLAUDE.md` da raiz; estado do
branch e dívida aberta, em `docs/STATUS.md`; o sistema inteiro (domínio, auth,
eventos, deploy, runbook), em `docs/HANDOFF.md`.

## Comandos

```sh
./run.sh                # postgres no Podman, depois go run ./cmd/api/main.go
./run.sh migrate        # aplica as migrations pendentes
./run.sh migrate-status # sai 0 em dia, 1 pendente, 2 erro
go build ./...
go vet ./...
go test ./...           # -tags=integration roda a suíte com Postgres
                        # (-p 1 e POSTGRES_SSL=false no contêiner local)
gofmt -l .
sqlc generate           # depois de editar internal/db/{migrations,queries}
```

`internal/db/sqlc/` é gerado. Nunca edite à mão nem inclua em busca-e-troca de
refatoração.

## Configuração

Copie `example.env` para `.env`; cada variável está documentada lá. As que mudam
comportamento, não credencial:

| Variável | Efeito |
| --- | --- |
| `TRUST_PROXY_HEADERS` | Lê o endereço do cliente de `X-Real-IP`, que a borda do Railway define. Só `true` atrás de proxy que o sobrescreve; senão o valor é do atacante e o limite de login por IP cai. `X-Forwarded-For` nunca é lido |
| `ALLOWED_ORIGINS` | Allowlist de origens para CORS *e* CSRF |
| `INVITE_ALLOWED_ORIGINS` | Origens que podem mandar o próprio `appURL` num convite, para nenhum domínio de deploy ficar fixo aqui |
| `READER_URL` / `READER_TOKEN` | O leitor do Pasto Certo (`reader/`) pela rede privada. Qualquer um vazio responde toda leitura com `reader_unavailable`; não impede a subida |
| `MAXMIND_ACCOUNT_ID` / `MAXMIND_LICENSE_KEY` | Ambos vazios desligam o geo; não impede a subida |

## Estrutura

```text
cmd/api/main.go        # entrada e todos os subcomandos de operador
config/                # leitura do env
internal/
├── auth/              # JWT compartilhado, middleware, CSRF, rate limiting
├── cultivar/          # cultivares, detalhes, lista de espécies aceitas
├── db/                # migrations, queries, sqlc gerado
├── footer/            # entradas do rodapé: do parceiro ou próprias, ordenadas, no máximo 4
├── image/             # storage compatível com S3 para imagens de parceiro/marca/usuário
├── legal/             # registro no servidor das versões de documento aceitas
├── loginanalytics/    # telemetria por login
├── pastocerto/        # cliente do reader, mapa de rótulos e parsing para "Preencher pelo Pasto Certo"
├── negotiation/       # PDFs entregues e resumos: escrita pela marca, relatórios da equipe, CSV
├── reportquery/       # parser de consulta de relatório (períodos, comparação, filtros) de negotiation e usage
├── usage/             # ping diário de uso e relatórios de uso da equipe
├── my_errors/         # erros de domínio e seus status HTTP
├── partner/           # parceiros
├── partner_brands/    # códigos (um parceiro vendendo uma marca) e o auth de marca
├── brand/             # marcas: o produto, de um parceiro
├── server/            # raiz de composição, rotas, ligação do SSE
├── standard/          # padrões por marca e valores de PMS
└── user/              # usuários da equipe e o auth da equipe
```

`cmd/api/main.go` → `server.InitServer` → `MapHandlers` é a raiz de composição.
Tudo é ligado à mão; não há contêiner de DI. Cada pacote de domínio é
handler / service / model+mapper / dto.

## O que quem mantém precisa saber

### Dois sistemas de auth, um segredo

Sessões de staff (`internal/user/auth`) e de marca (`internal/partner_brands/auth`)
são sistemas separados sobre o mesmo `internal/auth` e assinam com o mesmo
segredo JWT. A assinatura não prova *qual* sistema emitiu o token: a claim
`subject_type` prova, e `RequireSubjectType` a exige. Sem ela, uma sessão de
marca, obtida com um código de 4 dígitos adivinhado, alcançaria toda rota de
admin.

Os cookies têm escopo no host da API, não na origem do frontend, e `www.` e
`admin.` são um só site: o navegador manda sessão de staff e de marca em toda
requisição. Por isso `staffOnly` e `brandOnly` usam `RequireAuth` com *um* nome de
cookie cada, `/auth/me` e as duas rotas de logout têm escopo de subject, e
`handleSessionLogout` limpa só o próprio par de cookies. Rotas abertas aos dois
leem os dois cookies e escolhem pela audiência: o `aud` do access token é a
Origin que fez login ou refresh, e `RequireAuth` pega o cookie emitido para a
Origin da requisição e pula o de outra (401, para aquele app renovar o seu). Só
sem Origin ou sem `aud` vale o primeiro cookie utilizável.

Um terceiro tipo de subject exige mexer nos desvios de `routes.go`,
`handleSessionRefresh` e `handleSessionMe`; não há registro central.

### Escritas, eventos e broadcasts

Uma escrita é: abrir transação pgx, criar `sqlc.New(tx)`, escrever, `CreateEvent`
na mesma transação, commit e só então `Broadcast`. Broadcast antes do commit
anuncia uma linha que pode nunca existir. Nunca segure transação aberta durante
chamada HTTP externa; faça a chamada antes de `s.db.Begin`.

Erros de domínio ficam em `internal/my_errors` e entram no switch de
`HTTPStatus`. As respostas trazem um `code` legível por máquina; os frontends
desviam por ele, nunca pelo texto da mensagem.

### Códigos são credenciais

Uma linha de `partner_brands` é um código: um parceiro vendedor vendendo uma
marca. O `code` de 4 dígitos é a única credencial, então trocá-lo revoga os
refresh tokens do código e marca `partner_brands.sessions_revoked_at` na mesma
transação. `RequireActivePartner` recusa com 403 `sessions_revoked` todo access
token emitido antes da marca, então um token já emitido morre na próxima
requisição em vez de esperar expirar. A marca é truncada no segundo para casar
com o `iat` do JWT; um login no mesmo segundo da revogação sobrevive.

No refresh, `RefreshAccessToken` emite o token novo e só depois apaga o
apresentado: uma falha de banco antes do delete deixa o token do cliente válido e
o próximo refresh funciona. Por isso, um subject que falha a checagem pós-refresh
não pode ser revogado só pelo valor do cookie, cuja linha já sumiu. Revogar
*todos* os tokens do subject é o que encerra o acesso, em todo dispositivo, não
só no que chamou a rota. Quando a checagem falha por erro de banco, o handler
ainda define o cookie rotacionado antes do 500.

Só um token inexistente, ou cujo subject sumiu, responde 401. `app/` faz logout
num 401 de refresh, então falha de banco responde 500, que o app trata como
transitório. Emitir um token poda as linhas expiradas do subject, e apagar um
usuário apaga os tokens na mesma transação: não há chave estrangeira desde a
migração 00013.

### Entradas do rodapé

`footer_entries` é a lista do rodapé em ordem de posição, no máximo **4** (o
rodapé de 360px). Uma linha é *entrada de parceiro* (só `partner_id`; nome, logo,
placa e site vêm ao vivo do parceiro via `COALESCE` em `ListFooterEntries`, então
editar o parceiro edita a entrada) ou *entrada própria* (`name`, `logo_image_id`,
`logo_plate`, `website_url` opcional); um `CHECK` permite exatamente um formato.
Tabela vazia faz os clientes mostrarem Basso e MHM embutidos; a migração não
semeia nada, então remover todas as entradas restaura o padrão.

| Rota | Quem | Corpo |
|---|---|---|
| `GET /footer-entries` | sessões de staff e de marca | — |
| `POST /footer-entries` | staff | multipart: `partner_id`, ou `name`, `logo` (arquivo), `logo_plate`, `website_url` |
| `PATCH /footer-entries/{id}` | staff | multipart, só entradas próprias: qualquer de `name`, `logo`, `logo_plate`, `website_url` (vazio limpa) |
| `DELETE /footer-entries/{id}` | staff | — |
| `PUT /footer-entries/order` | staff | JSON `{"ids": [...]}`, cada entrada exatamente uma vez |

`GET` e `PUT /footer-entries/order` respondem `[{id, position, partner_id | null, name,
logo_image_id, logo_plate, website_url | null}]`. Códigos: `footer_full`,
`partner_already_in_footer`, `partner_in_footer` (apagar parceiro que está no rodapé),
`footer_entry_is_partner` (409); `footer_entry_not_found` (404); `footer_order_mismatch`,
`footer_entry_name_required`, `footer_entry_logo_required`, `footer_entry_shape_invalid` (400).

Toda escrita no rodapé toma antes um advisory lock de transação
(`LockFooterEntries`); é ele que mantém o limite, o `max(position)+1` e a
renumeração do delete corretos sob concorrência. `position` é `UNIQUE DEFERRABLE
INITIALLY DEFERRED` para um reorder reescrever todas as linhas numa transação, e
as posições ficam compactas em `0..n-1`. Escritas emitem evento `footer_entries`,
e `PATCH /partners/{id}` também, quando o parceiro está no rodapé.
`footer_entries` está na allowlist SSE das sessões de marca porque o rodapé do
app é uma sessão de marca. Uma sessão de marca pode pré-assinar qualquer logo do
rodapé (`IsImageVisibleToBrand`), e o logo de uma entrada própria conta como
referenciado em `CheckImageIsReferenced`; logo próprio trocado ou apagado é
removido após o commit. `footer_entries.partner_id` é `ON DELETE RESTRICT`:
`DeletePartner` checa antes e também mapeia o nome dessa constraint para
`partner_in_footer`, não `brand_resold`.

### Negociações

Uma negociação é um orçamento entregue: PDF ou resumo em texto (`format` `pdf` ou
`summary`, migração `00034`; `delivery` é `shared`/`downloaded` para PDF e
`shared`/`copied` para resumo, garantido por check constraint e validação). As
linhas ficam em `negotiations`, mais `negotiation_items` na posição 0 e, numa
comparação, 1 (migração `00031`). O vendedor é copiado (`code`, `partner_name`,
`brand_name`), as FKs são `ON DELETE SET NULL` e um trigger por statement apaga
linhas com mais de 5 anos a partir de `received_at`.

Cada linha é um *envio*; relatórios contam *orçamentos* (migração `00035`). A API
grava `quote_key`, um sha256 de partner brand, tipo, moeda e área e
`calculation.form` de cada item, e a view `negotiation_quotes` funde os envios com
a mesma chave numa linha datada pelo primeiro envio, nomeada pelo envio mais
recente que nomeia cliente, com a entrega mais recente no formato do próprio
orçamento. Forma ou área diferente é outro orçamento; o mesmo orçamento em outro
idioma também, porque a moeda muda. O cliente não entra no hash: um resumo se
junta ao seu PDF, e o mesmo orçamento enviado a dois clientes conta uma vez.

| Rota | Quem | Notas |
|---|---|---|
| `POST /negotiations` | sessão de marca (`brandOnly`) | `format` obrigatório (`pdf`\|`summary`); id gerado no dispositivo: 201 novo, 200 duplicata do próprio chamador (sem segundo evento), 409 `negotiation_id_conflict` se outro código o tem; nomes acima de 200 caracteres são cortados, não recusados |
| `GET /reports/negotiations/summary` | staff | totais, totais de comparação, série, granularidade |
| `GET /reports/negotiations/breakdown` | staff | `dimension=brand\|partner\|code\|city\|state\|cultivar\|client`, 25 por página |
| `GET /reports/negotiations`, `/{id}`, `/export` | superuser | lista (uma linha por orçamento, com `sends` e `last_delivered_at`), registro completo (o id de qualquer envio resolve para seu orçamento, com `sends` e `deliveries`), CSV |
| `POST /reports/negotiations/{id}/anonymize`, `POST /reports/negotiations/anonymize?client=` | superuser | limpa nomes; a primeira pega todo envio daquele orçamento, a segunda todo registro daquele cliente |

Toda rota de relatório é `staffOrForbidBrand` (sessão de marca recebe 403, nunca
401). A checagem de superuser fica no service, que lê o usuário do banco a cada
requisição: um rebaixamento vale na hora, e quem não é superuser recebe
`ErrForbidden` no filtro e na dimensão `client` e `clients: null` nos totais.
Query params: `from`, `to`, `compare_from`, `compare_to` (YYYY-MM-DD, cada
intervalo com no máximo 3 anos), opcionais `brand_id`, `partner_id`, `state`,
`client`. Erros: `invalid_negotiation` e `invalid_report_query` (400).

Regras:

- Baldes de dia e mês são `America/Sao_Paulo` sobre `delivered_at`.
- Uma comparação conta só pelo item 0.
- BRL (idioma do vendedor `pt`) e USD nunca são convertidos.
- Negociação sem área conta em `no_area` com 0 kg.
- `delivered_at` é limitado aos últimos 30 dias, para um relógio errado no
  dispositivo não perder nada.
- O geo vem do IP da requisição no recebimento (consultado antes de
  `s.db.Begin`); o IP nunca é gravado.
- Relatórios contam resumo como PDF (contagem, volume, valor), e um orçamento
  enviado nos dois formatos uma vez, com `format` `pdf`.
- O CSV usa `;` com BOM, uma linha por item de cada orçamento, tem `Formato`,
  `Envios` e `Último envio` depois de `Entrega`, mostra `kind`/`delivery`/`format`
  em português (`Cálculo`, `Compartilhado`, `Baixado`, `Copiado`, `PDF`, `Resumo`;
  código desconhecido passa direto), e célula começando com `=`, `+`, `-`, `@`,
  tab ou CR ganha um `'` na frente.
- `negotiations` não está na allowlist SSE das sessões de marca.

### Uso

`usage_days` guarda uma linha por código, dispositivo e dia `America/Sao_Paulo`
(migrações `00032`, `00033`); o dia do servidor é o dia do ping, o geo vem do IP
da requisição e o IP nunca é gravado. Cada linha copia o código, e apagar um
código só anula o vínculo: o uso continua agregado e reportado sob aquele código.
Renomear move todo armazenamento de uso para o código novo (trigger em
`partner_brands`). Um trigger por statement agrega cada mês completo em
`usage_monthly_codes` e `usage_monthly_places` (sem dispositivo), reservando-o em
`usage_rollup_months` com `ON CONFLICT DO NOTHING RETURNING`, e depois apaga
linhas brutas com mais de seis meses. `usage_claim_horizon` segura um mês até o
dia 2 do seguinte, para um ping gravado logo após a meia-noite cair no seu mês.

Um código com `is_test` (migração `00037`) fica fora de toda query de relatório
de uso e negociação, na leitura, então a flag alcança o passado e pode ser
desfeita; o detalhe e a anonimização de negociação ainda acham suas linhas. Um
trigger `BEFORE DELETE` em `partner_brands` apaga junto as negociações e o uso de
um código de teste, porque as linhas de um código apagado ficariam soltas. Um
código de teste só faz login numa janela de dez minutos e um login, aberta pelo
staff com `POST /partner-brands/{id}/unlock-login` (409 `not_test_code` para
qualquer outro código); trancado, responde como código errado. Seus logins não
são gravados e seu breakdown de login vem vazio.

| Rota | Quem | Notas |
|---|---|---|
| `POST /usage/ping` | sessão de marca (`brandOnly`) | corpo `{device_id}`; 204, sem evento |
| `GET /reports/usage/summary` | staff | totais (`pdfs_sent` e `summaries_sent`: todo envio, sem deduplicar por orçamento), totais de comparação, série, granularidade, flags `rollup` |
| `GET /reports/usage/breakdown` | staff | `dimension` inclusive `device_type`, `os` (só janela bruta) |
| `GET /reports/usage/inactive` | staff | códigos sem ping no período |

Toda rota de relatório é `staffOrForbidBrand` e aberta a todo staff. Os query
params são os de `reportquery`, como em negociações. Um intervalo que passa da
janela bruta lê os rollups: `active_devices`/`devices` vêm null, a granularidade
é forçada para `month`, um intervalo que começa no meio do mês lê o mês inteiro
(daí `rollup`), e `device_type`/`os` respondem `invalid_report_query` (400). Erro
do ping: `invalid_usage_ping` (400). Nada limita os device ids por código.

### Espécies não são parseadas

`internal/cultivar/species.go` tem os 19 binômios aceitos. `species_genus` é nome
comercial, não a primeira palavra do binômio; diverge em Urochloa/Brachiaria e
Megathyrsus/Panicum. Nunca parseie o binômio; leia o campo ou
`GET /cultivars/species`. Gênero e rótulo vêm de `LookupSpecies` no mapeamento e
nunca são gravados. `species: ""` vira `NULL` nas duas escritas.

### Leituras do Pasto Certo

`POST /pasto-certo/read` responde o que uma página do Pasto Certo diz, mapeado
nos campos de detalhes, e não grava nada. A página precisa de navegador, então a
API chama o serviço `reader/` e espera até 45s; o handler estende o próprio
prazo de escrita além de `SERVER_WRITE_TIMEOUT` só nessa rota. `AllowedURL` roda
aqui e no leitor, para uma URL ruim nunca acordar um serviço dormindo.

Os rótulos casam exatamente como o site os mostra (`mapping.go`). Faltar um
rótulo *obrigatório* falha a leitura: é o site mudando de formato. Outro rótulo
ausente vai em `missing`, e um valor que os parsers não leem vai em
`unrecognised` com o texto bruto, nunca um palpite. `testdata/` tem três leituras
reais de 2026-10-20; quando o site mudar, atualize-as com uma leitura real.

Erros: `pasto_certo_url_invalid` (400), `reader_unavailable` (503),
`pasto_certo_unreachable` (502), `pasto_certo_not_loaded` (504),
`pasto_certo_page_unrecognised` (502). Um 5xx mantém o `code`; só a mensagem é
mascarada.

### Comandos de operador

`sync-cors` grava a política CORS do bucket e precisa de um token R2 "Admin
Read & Write", um nível acima do escopo "Object Read & Write" que o servidor usa.
Troque `STORAGE_ACCESS_KEY` / `STORAGE_SECRET_KEY` por chaves elevadas só nessa
execução.

Ele grava `ALLOWED_ORIGINS` literalmente, só GET, e substitui o que o dashboard
tiver: uma política editada à mão dura até a próxima execução. As origens casam
como strings exatas: `app/` é servido em `www.calculadoraspv.com.br`, e uma
allowlist só com o apex faz a marca d'água do PDF cair nos logos embutidos com
nada além de um aviso no console.

A política tem um segundo consumidor desde a 5.2.0: o preview de logo do
`admin/` amostra os pixels por um canvas para medir contraste, então a origem do
console também entra em `ALLOWED_ORIGINS`. Sem ela, o preview abre e a placa
continua selecionável; só os números medidos somem.

### A placa do logo

`partners.logo_plate` e `brands.logo_plate` são `'light'` ou `'dark'`,
`NOT NULL DEFAULT 'light'`, porque a arte enviada tem tinta fixa: um wordmark
branco some na placa clara que toda superfície usava antes. Valide com
`image.ResolveLogoPlate`, nunca com struct tag: os frontends desviam pelo código
de `ErrInvalidLogoPlate`, e falha de validator não traz código. Chame-o
**antes** de `s.img.UploadAndSave` nos dois caminhos de criação, ou uma placa
recusada deixa um objeto órfão no bucket.

Ponteiro nil significa campo omitido, e o valor atual fica; string vazia é
requisição malformada, não omissão. A coluna da marca também vai no DTO de
`partner_brands/auth`, um mapper separado do de admin; `app/` lê a marca da
sessão por ele e sem isso nunca saberia a placa.

### GeoIP numa imagem só-leitura

O contêiner roda como `appuser` num `/app` do root, então tudo que grava em disco
precisa do diretório criado e com chown no `Dockerfile`. `internal/geoip` baixa
um banco MaxMind na subida e o atualiza toda semana; sem esse chown, falha em
silêncio. Endereços privados, loopback e CGNAT retornam vazio em vez de erro,
então atrás de proxy é `TRUST_PROXY_HEADERS=true` que faz algo resolver.

### Alcance dos testes

Não há querier falso nem harness de transação pgx. O que vem depois de
`s.db.Begin` só é testável pelo harness `internal/testutil` com tag
`integration`, contra um Postgres real; testes unitários miram funções puras
extraídas. Uma suíte verde sem tag cobre só a camada pura.

`api/.env` aponta para o banco hospedado (`POSTGRES_SSL=true`) e o contêiner
local não fala TLS, então rode o bloco de integração com `POSTGRES_SSL=false`. A
suíte usa um banco `<POSTGRES_DB>_test`; tire as aspas de `POSTGRES_DB` ao
derivar o nome.

`GET /partners` passa por `staffOrForbidBrand`: sessão de marca recebe 403, não
401, porque um app instalado rotaciona o refresh token a cada 401.

## Deploy

Railway, a partir do `Dockerfile`. As migrações rodam no deploy, então acerte as
variáveis de ambiente e qualquer backfill antes do push. A versão major da API
define o prefixo `/api/v{major}`: bump de major quebra compatibilidade e força
redeploy dos frontends.

Elas rodam porque o serviço tem o comando de pré-deploy `./main migrate`, não
porque a imagem roda. `CMD` é `["serve"]`, e `serve` nunca chama `runMigrations`.
Um ambiente novo precisa desse comando, das variáveis `POSTGRES_*` e `GOOSE_*` e
de `JWT_SECRET`, a única cuja ausência é fatal (`config.go`,
`minJWTSecretBytes`). O resto degrada em silêncio: sem `STORAGE_*` as imagens
falham, sem `READER_URL` o "Preencher pelo Pasto Certo" falha, sem credenciais
MaxMind não há geo. O healthcheck fica verde em todos esses casos.
