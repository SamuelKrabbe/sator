# reader

Abre uma página de cultivar do Pasto Certo no Chromium headless e devolve os pares
rótulo/valor que ela mostra. O "Preencher pelo Pasto Certo" do admin passa pela API
(`POST /api/v{major}/pasto-certo/read`), que chama este serviço, mapeia os pares nos
detalhes da cultivar e responde ao formulário. Nada é salvo até a equipe clicar em
Salvar.

É um serviço à parte porque só um navegador lê a página: o HTML é uma casca vazia,
e os dados vêm de uma API cujas requisições a própria página assina. O contêiner da
API não tem Chromium.

## Contrato

`POST /read` com `Authorization: Bearer $READER_TOKEN` e `{"url": "..."}`.

| Status | Corpo | Significado |
|---|---|---|
| 200 | `{"pairs": [{"tab", "label", "value"}]}` | todas as variáveis de todas as abas |
| 400 | `{"code": "url_not_allowed"}` | não é `https://www.pastocerto.com/details/...` |
| 401 | `{"code": "unauthorized"}` | token ausente ou errado |
| 503 | `{"code": "busy"}` | outra leitura segurou o navegador além do prazo |
| 504 | `{"code": "page_not_loaded"}` | nenhuma aba renderizou em 30s |
| 502 | `{"code": "site_unreachable"}` | a navegação falhou com `net::ERR_*`: o Pasto Certo caiu |
| 502 | `{"code": "read_failed"}` | o Chromium falhou |

`GET /health` responde 204.

O serviço não conhece os campos do Sator. Mapeamento de rótulos, parsing de valores
e a checagem de "a página mudou de formato" ficam em `api/internal/pastocerto`.

## Como uma leitura funciona

Cada leitura usa um perfil novo. Num perfil frio o site primeiro sincroniza o
catálogo inteiro no IndexedDB (~16MB, ~8s) e mostra página vazia até um reload, então
o reader recarrega a cada 8s até as abas aparecerem. Depois clica em cada aba e lê os
cards `[id^="varitem_"]` do window item dela. Uma leitura leva ~10s.

As leituras rodam uma por vez: cada uma é um processo Chromium.

## Rodar

```
READER_TOKEN=dev go run .            # precisa de headless-shell ou Chrome no PATH
podman build -t sator-reader . && podman run -e READER_TOKEN=dev -p 8080:8080 sator-reader
```

`go test ./...`, `go vet ./...`, `gofmt -l .`. Os testes nunca abrem navegador nem
acessam a rede; o caminho do Chromium foi verificado à mão contra o site real. A
fronteira de egress tem uma checagem com navegador real que a CI não roda:

```
READER_E2E_CHROME=/path/to/chrome-headless-shell go test -tags chromium_e2e -run TestChromiumEgress .
```

## Deploy

Serviço Railway com raiz em `/reader`, watch path `/reader/**`, build pelo
`Dockerfile` (`chromedp/headless-shell`, versão fixa). Variáveis: `READER_TOKEN` (o
mesmo `READER_TOKEN` da API) e `PORT` (do Railway). Acesse pela rede privada e
aponte o `READER_URL` da API para esse endereço. O serviço pode dormir ocioso: o
cliente da API espera 45s para cobrir o despertar.

## Egress

A página é código que não controlamos, então não pode alcançar a API, o Postgres
nem nada na rede privada. Cada leitura sobe um proxy de saída numa porta aleatória
do loopback (`proxy.go`) e o Chromium manda tudo por ele: http e https, WebSockets,
workers, redirects e até loopback (`--proxy-bypass-list=<-loopback>`). O WebRTC fica
preso a TCP pelo proxy (`disable_non_proxied_udp`), senão um servidor STUN vira um
pacote UDP cru para qualquer endereço.

O proxy resolve cada nome sozinho e recusa se algum endereço não for público
(`publicAddr` em `egress.go`: nada de privado, loopback, link-local, CGNAT
`100.64/10`, ULA `fd00::/8` da rede privada do Railway ou faixas reservadas). Depois
conecta no IP aprovado, não no nome, para que DNS rebinding não troque o destino.
Nomes sem ponto, `*.internal` e `*.local` são recusados sem resolver; qualquer porta
vale. O domínio Fetch do CDP também derruba URLs bloqueadas antes de saírem da
página, mas nunca pausa um handshake de WebSocket, então a fronteira é o proxy.
Recusas logam um aviso `blocked request`.
