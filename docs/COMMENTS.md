# Comentários e documentação

Regras para todo comentário em `api/`, `app/`, `admin/`, `reader/` e `backup/`
e para os Markdown de `docs/`. Seguem os guias de estilo do Google para Go, TypeScript e
documentação.

## Idioma

Português do Brasil. Identificadores, comandos, nomes de bibliotecas e mensagens
de erro citadas ficam como no código.

## O que comentar

Comente o porquê. O como é o código. Um comentário vale a linha quando registra:

- uma restrição que o código não mostra;
- por que o óbvio não foi feito;
- um bug de plataforma ou biblioteca e o contorno;
- um acoplamento com outro arquivo.

Apague o que repete a linha de baixo, banners, explicações da linguagem e
roteiros passo a passo. Remover um comentário é um bom resultado.

## Tamanho

Uma linha, duas no máximo. Precisa de mais? Escreva no README do componente e
aponte para a seção.

## Forma

- **Go:** o comentário de um identificador exportado é uma frase que começa pelo
  nome dele: `// ResolveLogoPlate valida a placa antes do upload.`
- **TypeScript:** documentação para quem usa um símbolo exportado vai em
  `/** ... */`; comentário de implementação usa `//`. Não repita nome nem tipo,
  e não use `@param`/`@returns` só para repetir a assinatura.
- Diretivas não são comentários: `//go:`, `//nolint`, `eslint-disable`,
  `@ts-expect-error`, `-- +goose` e `-- name:` do sqlc ficam intactos.
- Comentário desatualizado é pior que nenhum. Corrija no mesmo commit.

```go
// Confirma a transação.                              ← apagar: repete o código
if err := tx.Commit(ctx); err != nil {

// Os dois sistemas de auth assinam com o mesmo segredo JWT; só subject_type
// impede uma sessão de marca de entrar em rota de staff.  ← manter: é uma decisão
```

## Documentação

Documentação mínima e atual. Escreva para quem vai mudar o código: o que é, como
rodar, onde estão as armadilhas. Frases curtas, voz ativa, uma ideia por frase.
Doc que ninguém mantém se apaga; o histórico fica no git. Specs e planos já
entregues não ficam no repositório.
