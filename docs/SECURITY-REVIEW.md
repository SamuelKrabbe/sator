# Revisão de segurança — 2026-08-16

Revisão da fronteira de autenticação e autorização do Sator: leitura estática do código
de auth da `api/`, sondagem ativa de uma stack local e sondagem não destrutiva dos hosts
de desenvolvimento autorizados. Registra o que foi testado, o que foi achado e como foi
corrigido.

## Escopo e autorização

- **Local:** a stack inteira via `./run`, sondada com um conjunto de requisições em
  script.
- **Remoto, autorizado pelo dono:** `dev.calculadoraspv.com.br` (app),
  `dev.admin.calculadoraspv.com.br` (admin) e a API `dev.api.calculadoraspv.com.br`. Só
  ambientes de desenvolvimento, sondagem **não destrutiva**: nenhuma escrita e nenhum
  flood de rate limit contra a máquina de dev compartilhada.
- Hosts de produção ficaram **fora do escopo** e não foram tocados.

## O que resistiu

Estático e contra a API de dev ao vivo:

- **Acesso anônimo.** Toda rota protegida responde 401 sem sessão.
- **Forja de token.** Token `alg=none` que alega `is_superuser` é recusado; o keyfunc só
  aceita HMAC. Lixo é recusado.
- **Fronteira de subject type.** Sessão de staff não alcança rota de marca, e vice-versa.
  Com um só segredo JWT para os dois sistemas, é o controle mais importante, e resiste.
  Staff numa rota de marca recebe 401, não 403: o middleware de marca lê só o cookie de
  marca, que staff nunca tem. É o desenho documentado.
- **CSRF.** Requisição que muda estado vinda de `Origin` fora da lista, ou sem `Origin`,
  recebe 403, inclusive nas rotas de login.
- **CORS.** A API devolve `Access-Control-Allow-Origin` só para origens da allowlist.
- **Enumeração de usuário.** `forgot-password` responde 202 para e-mail cadastrado ou
  não; o tempo é igualado fazendo o trabalho numa goroutine de fundo.
- **Força bruta no login.** Staff e marca limitam por IP, e o login de marca tem um
  anteparo global, porque quatro dígitos sem ele caem fácil.
- **SQL injection.** Nenhuma query é montada por concatenação; tudo passa por queries
  parametrizadas do `sqlc`.
- **XSS.** O Markdown não repassa HTML cru e não há `dangerouslySetInnerHTML` com dado de
  usuário.
- **Mascaramento de erro.** Respostas 5xx trocam a mensagem por uma genérica; entrada
  malformada é recusada antes de chegar a um parser.
- **Transporte.** HSTS, `X-Content-Type-Options`, `Referrer-Policy` e CSP com
  `frame-ancestors` nos dois frontends. `TRACE` é recusado (405).

## Achados

Todos estão fechados. F-4 deixa uma suposição de réplica única e F-5 um acoplamento entre
o script de boot e o hash fixado; os dois seguem em `docs/STATUS.md`.

### F-1 — Corpo JSON sem limite — **corrigido**

**Severidade:** média. `helpers.ParseJSON` decodificava o corpo sem limite (o helper de
multipart já limitava uploads a 10 MB). Um corpo de 286 MB sem autenticação em
`/auth/login` era lido e decodificado antes de checar credenciais: DoS por pressão de
memória num container com memória limitada.

**Correção:** `ParseJSON` envolve o corpo em `http.MaxBytesReader` com teto de 1 MB
(`MaxJSONBodyBytes`), muito acima do maior corpo legítimo (um presign em lote de 200 ids
tem ~8 KB). Corpo maior falha no decode e responde 400. Teste:
`TestParseJSON_RejectsOversizedBody`.

### F-2 — Faltavam headers de frame e de permissões — **corrigido**

**Severidade:** baixa. Os frontends tinham `Content-Security-Policy: frame-ancestors
'none'`, mas não `X-Frame-Options` nem `Permissions-Policy`.

**Correção:** os dois `vercel.json` ganharam `X-Frame-Options: DENY` (reforço do
`frame-ancestors` para motores antigos) e uma `Permissions-Policy` que nega câmera,
microfone, geolocalização e FLoC, que nenhum dos SPAs usa. O HSTS ganhou
`includeSubDomains`.

### F-3 — Presign de imagem sem checagem de dono — **corrigido**

**Severidade:** baixa. `ImageService.PresignDownloadURL` assinava uma URL para qualquer
id, sem checar se o subject podia ver a entidade dona. Qualquer sessão autenticada,
inclusive de marca, assinava qualquer imagem cujo UUID conhecesse.

**Correção:** o presign recebe um `image.Viewer` (subject type e id das claims) e autoriza
antes de assinar. Staff não tem escopo, porque o `admin/` mostra todo asset de parceiro,
marca e usuário. A sessão de marca fica limitada por `IsImageVisibleToBrand` ao que o
`app/` resolve: o logo da própria marca, o do seu parceiro e os logos da marca BRS da
marca d'água (ela mesma, se licenciada, senão a BRS padrão, sob outro parceiro). O resto
é `ErrImageNotFound` (404, não 403: um forbidden distinto confirmaria que o id existe). O
endpoint em lote descarta o que não resolve em vez de falhar inteiro, para uma grade do
admin não quebrar por um id ruim.

**Testes:** `internal/image/authz_test.go` (unitário, querier falso: marca negada, marca
permitida, staff nunca consultado, lote omite) e, contra Postgres real,
`TestSecurity_BrandPresignIsScopedToWhatItMaySee` e `TestSecurity_StaffPresignIsNotScoped`
em `internal/server/integration_test.go`. O teste de marca confirma que ela não assina um
avatar de staff nem o logo de outra marca, enquanto os quatro assets da marca d'água
resolvem.

**Armadilha:** uploads deduplicam por hash, então PNGs de fixture com as mesmas dimensões
viram *uma* linha de imagem e o teste de escopo passa contra si mesmo. Cada asset desses
testes tem dimensões próprias.

### F-4 — O anteparo global do login de marca era também um bloqueio global — **corrigido, depois revisto**

**Severidade:** baixa, troca de desenho. O limitador global do login de marca é o que
defende os dez mil códigos contra quem rotaciona IP, mas era cobrado a *toda* tentativa:
o tráfego comum andava na direção dele e um atacante bloqueava todas as marcas barato.

**Correção de 2026-08-16:** cobrar o global só uma vez por IP esgotado
(`AllowReportingExhaustion`).

**Estado atual** (`0a08149`): revisto. Quem rotaciona endereço para antes de cada limite
por IP, então cobrar só IPs esgotados nunca chegava ao anteparo. Hoje todo código errado
cobra o global, com orçamento de 100 em 15 minutos (`globalFailureBudget` em
`internal/partner_brands/auth/service.go`), bem acima do erro de digitação honesto, e
`Exhausted` fecha o login sem cobrar. O limite por IP é 5 em 15 minutos, por IPv4 ou /64
de IPv6. Testes: `TestLogin_OrdinaryFailuresNeverTripTheGlobalBackstop` e
`TestLogin_GlobalBackstopTripsUnderIPRotation`.

**Suposição de réplica única, que sustenta tudo isso.** Os limitadores ficam em memória
por processo: um restart os zera, e com mais de uma réplica cada uma tem seu orçamento,
então o limite por IP e o anteparo enfraquecem pelo número de réplicas. Hoje a API roda
uma réplica. Antes de passar disso, leve os dois limitadores para estado compartilhado
(Redis, ou tabela Postgres por IP com coluna de janela). A interface a reimplementar é
`Allow`, `Exhausted` e `Reset` em `internal/auth/ratelimit.go`; nada mais toca os
contadores.

### F-5 — CSP completa — **corrigido**

**Severidade:** baixa. A CSP restringia framing, mas não tinha `script-src` /
`default-src`, então não mitigava execução de script injetado. Os dois `vercel.json`
levam a política abaixo, verificada contra um `npm run build` real de cada app no
Chromium.

```
default-src 'self';
script-src 'self' 'sha256-<hash of the boot script in dist/index.html>';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https:;
font-src 'self' data:;
connect-src 'self' blob: https://api.calculadoraspv.com.br https://dev.api.calculadoraspv.com.br https://*.r2.cloudflarestorage.com;
worker-src 'self' blob:;
manifest-src 'self';
base-uri 'self';
object-src 'none';
form-action 'self';
frame-ancestors 'none'
```

O que força cada parte incômoda:

- **O script de boot inline é fixado por hash.** Cada `index.html` roda um `<script>`
  inline que lê a chave do next-themes para pôr `data-boot` e a chave de idioma para pôr
  `<html lang>` antes do React montar. Sem ele volta o flash branco num cold start escuro
  e todo locale recebe `pt-BR`; `'unsafe-inline'` tornaria a diretiva decorativa. O Vite
  não reescreve o script, mas os apps leem chaves de idioma diferentes
  (`sator-app-language`, `sator-admin-language`), então cada um fixa seu hash. **O hash é
  do arquivo construído e muda sempre que o script muda.** `npm run check:csp`
  (`scripts/check-csp-hashes.mjs`, por app, no CI após o build) recalcula o hash de todo
  script inline de `dist/index.html`, falha se a CSP não o fixa e imprime o substituto.
  Sem ele, a próxima edição do script publica uma página em branco.
- **`style-src` mantém `'unsafe-inline'`** pelo `<style>` de boot e pela injeção em
  runtime do Emotion.
- **`img-src` precisa de `data:`, `blob:` e `https:`**: o canvas da imagem de
  compartilhamento, o visualizador de PDF, URLs pré-assinadas e o fallback
  `ui-avatars.com` de parceiro no `admin/` (`PartnersGrid.tsx`).
- **`connect-src` precisa de `blob:`**, achado só no navegador: `PdfPreviewDialog` busca a
  própria object URL, e sem isso a prévia mostra "This browser can't display the PDF
  here" com todo teste jsdom verde.
- **`connect-src` precisa do host de storage como curinga.** URLs pré-assinadas vêm do
  subdomínio do *bucket* (`sator-images.<account>.r2.cloudflarestorage.com`), não do host
  da conta; a entrada por conta do rascunho bloquearia todo fetch de logo. O curinga
  também mantém o id da conta fora do repositório. Uma instalação com MinIO precisa
  acrescentar o próprio host.
- **`base-uri` é `'self'`, não `'none'`.** O html2canvas resolve URLs de stylesheet por um
  `<base>` num documento destacado, que `'none'` bloqueia. `'self'` ainda impede o
  sequestro de base cross-origin, que é o motivo da diretiva.
- **Vercel Analytics e Speed Insights não pedem hosts extras.** O build de produção os
  busca na mesma origem (`/_vercel/insights/script.js`); só o build de desenvolvimento fala
  com `va.vercel-scripts.com`.
- **Os dois apps registram service worker** (daí `worker-src`) e têm webmanifest (daí
  `manifest-src`).

**Como verificar** depois de mudar o que um app carrega: `npm run build` em cada app,
sirva `dist/` num servidor estático que aplica o header *lido do `vercel.json` daquele
app* (só a origem da API trocada por `http://localhost:8080`) e dirija o Chromium
capturando `securitypolicyviolation`. Em 2026-08-16, contra a stack local: `app/` (boot,
termos, login por código, calculadora, gerar relatório e prévia do PDF com páginas
renderizadas, imagem de compartilhamento dos detalhes da cultivar, comparação, legal) e
`admin/` (boot, termos, login de superusuário, cultivares, parceiros com grade de logos,
padrões, usuários, um diálogo de criação, perfil, legal). **Nenhuma violação nos dois.**
Uma rodada de controle do `admin/` com o header antigo, só de framing, deu o mesmo
conjunto de erros de console; isso prova que a única falha de imagem restante
(`ERR_BLOCKED_BY_ORB` num logo do R2) é anterior e não vem da CSP.

## Verificação remota (hosts de dev)

Toda sondagem não destrutiva contra a API de dev deu o resultado seguro: rotas protegidas
401, tokens forjados 401, nenhum reflexo de CORS para origem estranha, CSRF 403 em
mudança de estado e login de origem estranha, reset sem enumeração, `TRACE` 405, erros
mascarados. O dev se comporta como o local. Checagens autenticadas e de IDOR no presign
não rodaram remotamente: exigem credenciais de dev, que não foram presumidas.

## Mudanças desta passada

- `api/internal/helpers/json.go`: teto do corpo JSON (F-1), com teste.
- `app/vercel.json`, `admin/vercel.json`: headers de frame, permissões e HSTS (F-2) e a
  CSP completa (F-5), com `scripts/check-csp-hashes.mjs` e um passo `check:csp` no CI de
  cada app.
- `api/internal/image/authz.go` e `internal/db/queries/images.sql`: presign limitado ao
  que a sessão pode ver (F-3), com testes unitários e de integração.
- `api/internal/auth/ratelimit.go`: anteparo do login de marca (F-4), com testes
  unitários; revisto depois, ver F-4.
