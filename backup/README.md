# backup

Salva o banco de produção e os logos num arquivo cifrado, num bucket R2 só para isso, e
termina. A Railway o executa toda madrugada. É um serviço à parte porque o Postgres de
produção só responde pela rede privada da Railway e a imagem da API não tem `pg_dump`.

## Como uma execução funciona

1. `pg_dump` do banco. Um dump sem tabelas é falha.
2. Um tar com `db.dump` e `images/<chave no R2>`, cifrado com [age](https://age-encryption.org)
   para as chaves públicas de `BACKUP_AGE_RECIPIENTS`.
3. Envio como `sator-AAAA-MM-DDTHHMMSSZ.tar.age` (hora UTC) e conferência do tamanho
   gravado.
4. E-mail **se falhar**, com o erro. No dia 1º, também quando dá certo: é o lembrete de
   baixar a cópia do mês e a prova de que o agendamento ainda roda. **Se o e-mail do dia
   1º não chegar, o backup parou.**

A execução morre em 10 minutos: a Railway não encerra um cron travado, e ele bloqueia
todos os seguintes.

## O que protege o arquivo

- **Cifra.** A Railway só tem a chave pública. Quem invadir a Railway ou a Cloudflare não
  lê um backup. **Sem a chave privada ninguém lê, nem nós**: guarde-a em dois lugares
  fora das duas contas.
- **Tokens separados.** O da API não alcança o bucket dos backups; o que este job usa nos
  logos só lê.
- **Trava de 30 dias** no bucket: nem o token do job apaga ou sobrescreve um backup antes
  disso. A regra de ciclo de vida os apaga depois.
- **Cópia mensal** fora da Cloudflare, para o caso de a conta inteira se perder.

Um cliente apagado do Sator continua nos backups até eles vencerem. A política de
privacidade (seção 7) promete no máximo 35 dias. Por isso, a cada dia 1º, a cópia mensal
nova substitui a anterior, que é apagada: guardar mais de uma descumpre a política.

## Configurar

**1. Chave**, num computador da equipe:

```
age-keygen -o sator-backup-key.txt
```

O arquivo é a chave privada. A linha `# public key: age1...` dentro dele é a pública, que
vai em `BACKUP_AGE_RECIPIENTS`. Guarde o arquivo em dois lugares.

**2. Cloudflare → R2:**

1. Crie o bucket `sator-backups`, na mesma jurisdição do bucket dos logos e sem acesso
   público.
2. Em *Settings*, *Bucket lock rules*: regra para o bucket inteiro, 30 dias.
3. Em *Settings*, *Object lifecycle rules*: apagar objetos após 30 dias.
4. Em *API Tokens*, *Manage*, crie dois tokens com *Create Account API token*, cada um
   preso a **um** bucket: *Object Read & Write* em `sator-backups` e *Object Read only*
   no bucket dos logos. Não use *User API token*: ele para de funcionar quando a pessoa
   sai da conta.
5. Confira que o token da API está preso ao bucket dos logos. Um token de todos os
   buckets alcança os backups.

**3. Railway**, no projeto de produção, serviço novo a partir do repositório:

| Ajuste | Valor |
|---|---|
| Branch | `main` |
| Root directory | `/backup` |
| Watch path | `/backup/**` |
| Cron schedule | `0 6 * * *` (UTC; 02:00 em Campo Grande) |
| Restart policy | *Never*: outra política repete a falha e o e-mail |
| Domínio público | nenhum |

Variáveis: as de `example.env`. `DATABASE_URL` é referência ao serviço do Postgres;
`STORAGE_ENDPOINT`, `RESEND_API_KEY` e `EMAIL_FROM`, à `sator-api`.

**4. Prove.** Rode uma vez fora do horário: *Cron Runs*, *Run now*. O log termina em
`backup done` com o número de tabelas e imagens. Baixe o arquivo e restaure como abaixo:
backup que nunca foi restaurado não conta.

## Restaurar

Precisa de `age`, da chave privada e de Podman ou Docker.

```
age -d -i sator-backup-key.txt -o sator.tar sator-AAAA-MM-DDTHHMMSSZ.tar.age
tar xf sator.tar
```

Saem `db.dump` e `images/`. Para conferir num banco descartável:

```
podman run -d --name restauro -e POSTGRES_PASSWORD=local docker.io/library/postgres:17
podman exec restauro createdb -U postgres sator
podman exec -i restauro pg_restore -U postgres -d sator --no-owner --no-privileges --exit-on-error < db.dump
podman exec restauro psql -U postgres -d sator -c 'select count(*) from partner_brands'
podman rm -f restauro
```

Para voltar a produção, restaure num **banco novo e vazio** e só então aponte o
`DATABASE_URL` da API para ele; restaurar por cima do banco com defeito perde o que ainda
dava para salvar:

```
podman run --rm -i -e DB_URL docker.io/library/postgres:17 sh -c 'pg_restore --no-owner --no-privileges --exit-on-error -d "$DB_URL"' < db.dump
```

`DB_URL` é o endereço público do banco novo (Railway → Postgres → *Networking* → TCP
Proxy; desligue depois). Os logos só voltam se o bucket deles se perdeu: copie o conteúdo
de `images/` para a raiz do bucket, com os mesmos nomes, que são os que o banco guarda.

```
rclone copy images r2:<bucket dos logos>
```

O backup traz de volta o que foi apagado depois dele, e a política promete refazer. As
exclusões e anonimizações feitas no console estão na tabela `events` do banco antigo, se
ele ainda abrir; os pedidos de titulares, na caixa de e-mail do suporte.

Apague `sator.tar`, `db.dump` e `images/` ao terminar: estão decifrados.

## Se falhar

O job tenta de novo na noite seguinte; *Run now*, em *Cron Runs*, tenta já. O erro do
e-mail diz a etapa:

- `missing environment variables`: faltam as variáveis listadas.
- `pg_dump: ... server version mismatch`: o Postgres mudou de major. Troque
  `postgresql17-client` no `Dockerfile`.
- `pg_dump: ... password authentication failed` ou `could not translate host name`:
  `DATABASE_URL` não é a referência ao serviço do banco.
- `list logos` / `read logo`: token ou nome do bucket dos logos. `bucket is empty` é o
  nome de um bucket que existe mas não é o dos logos.
- `upload backup`: token ou nome do bucket de backups.
- `signal: killed`: passou dos 10 minutos.

`notification failed` só aparece no log: o e-mail é que não saiu.

## Rodar

```
podman build -t sator-backup . && podman run --rm --env-file .env sator-backup
```

No `.env` do Podman os valores vão **sem aspas**. `go test ./...`, `go vet ./...`,
`gofmt -l .`; os testes não acessam a rede.
