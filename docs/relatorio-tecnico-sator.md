# Relatório Técnico — Sator

**Data:** 16/08/2026 · **Substitui:** versão de 04/08/2026

---

## 1. O sistema

Sator automatiza o cálculo de Sementes Puras e Viáveis (SPV) para empresas de sementes forrageiras e organiza cadastro de cultivares, empresas parceiras, marcas e a identidade visual de cada uma nos relatórios gerados.

Três aplicações separadas, sem código compartilhado entre si:

- **Backend** — em Go. Regras de negócio, banco de dados, autenticação. É a fonte da verdade: as outras duas espelham regras, não as definem.
- **Aplicativo do cliente** — Progressive Web App (PWA). Calculadora, consulta de cultivares, comparação de dois cálculos, geração de relatório em Portable Document Format (PDF). Funciona offline.
- **Painel administrativo** — PWA. Cadastro de cultivares, parceiros, marcas, usuários e permissões. Não é offline-first como o aplicativo do cliente.

---

## 2. Funcionalidades implementadas

- Autenticação separada para staff interno e usuários de marcas parceiras, com sessão, renovação de token e proteção Cross-Site Request Forgery (CSRF) em cada fluxo.
- Cadastro e busca de cultivares, com espécie (19 binômios aceitos) e filtro por gênero.
- Calculadora de SPV com geração de relatório em PDF, e tela de comparação entre dois cálculos.
- Aplicativo do cliente offline-first: IndexedDB local, sync automático quando a conexão volta.
- Gestão de parceiros e marcas, com hierarquia de permissões até superusuário.
- Padrões de marca (valores de Peso de Mil Sementes, PMS) por marca parceira, com cópia/compartilhamento entre marcas.
- Cultivares BRS (categoria com licenciamento restrito): o relatório mostra o logo do parceiro do usuário junto com o logo da marca BRS licenciada, e a lista de padrões de marca na calculadora é filtrada de acordo.
- Armazenamento de imagens (parceiro/marca/usuário) via storage compatível com Simple Storage Service (S3), sem URL pública direta. O envio aceita PNG, JPEG, GIF, WebP e SVG — o usuário não precisa saber qual formato tem em mãos; tudo é convertido para PNG com transparência. Ressalva: logos em SVG com texto vivo precisam ter o texto convertido em contornos, porque o rasterizador ignora elementos de texto silenciosamente.
- Server-Sent Events (SSE) para atualização de tela em tempo real.
- Suporte a três idiomas (português, inglês, espanhol) nas duas aplicações, com detecção automática do idioma do navegador e troca manual. Documentos legais (política de privacidade, termos de uso) também traduzidos nos três.
- **Novo desde o relatório anterior:** tradução automática dos textos agronômicos de cultivar (DeepL) gravada por idioma no banco, já em operação com chave real; telemetria de login por marca, com localização geográfica resolvida localmente por base MaxMind e funcionando no ambiente de desenvolvimento; envio de e-mail migrado para a Application Programming Interface (API) da Resend; e atualização de versão do PWA por confirmação do usuário, com service worker próprio.

---

## 3. Tamanho e ritmo do projeto

| Métrica | Valor | Antes (04/08) |
|---|---|---|
| Código escrito à mão (exclui o gerado por sqlc) | ~52.500 linhas | ~40.700 |
| Migrações de banco | 22 | 19 |
| Endpoints de API | 59 | 57 |
| Início → commit mais recente | 10/01/2026 → 16/08/2026 (~7 meses, ritmo contínuo) | — |
| Commits | 781 | 522 |
| Arquivos de teste automatizado | 129 (37 backend, 56 cliente, 36 administrativo) | 62 |
| Integração Contínua (CI) | 4 pipelines configurados e ativos | 4 |

O salto no número de testes vem da migração de telas e do trabalho de acessibilidade, não de uma mudança de política: a cobertura continua concentrada em lógica pura e comportamento de tela.

---

## 4. Stack

Go + PostgreSQL no backend; React + TypeScript nos dois frontends (Vite, Chakra UI). Versões atuais, sem dependência legada. React 19 e Chakra 3 são recentes — quem assumir o sistema precisa conhecê-las.

Serviços externos: Railway (backend e banco), Vercel (dois frontends), Cloudflare R2 (imagens), Resend (e-mail), DeepL (tradução), MaxMind (geolocalização).

---

## 5. Segurança

Scan de segurança (nikto) nos dois ambientes em produção — aplicativo do cliente e painel administrativo, hospedados na Vercel — em 03/08/2026. Nenhuma vulnerabilidade explorável encontrada. Faltavam alguns cabeçalhos de segurança padrão de mercado (política de conteúdo, HSTS, entre outros); corrigidos no mesmo dia.

Desde então, a política de conteúdo (Content Security Policy) passou a fixar por hash o script de boot de cada aplicação, com checagem automática no CI que quebra o build se o hash divergir do arquivo publicado.

A revisão de segurança detalhada, incluindo o acoplamento entre os dois sistemas de autenticação, está em `docs/SECURITY-REVIEW.md`.

### 5.1 Adequação à LGPD

A política de privacidade foi reescrita em 29/08/2026 nos três idiomas para atender à Lei nº 13.709/2018: base legal declarada por finalidade (art. 7º), aviso de transferência internacional (art. 33, II — Railway, Cloudflare R2, Resend e DeepL operam fora do Brasil), lista completa dos direitos do titular com os prazos do art. 19, dever de comunicação de incidente (art. 48), restrição a maiores de 18 anos e tabela de prazos de retenção.

Duas mudanças acompanharam o texto no código:

- **Retenção dos registros de acesso passou a ter prazo.** Os eventos de login guardavam endereço IP sem limite de tempo — a maior exposição do banco. Passaram a ser apagados automaticamente após seis meses, prazo que o Marco Civil da Internet (Lei nº 12.965/2014, art. 15) obriga a guardar e que a política agora declara.
- **O aceite dos documentos passou a ser registrado no servidor**, com identificador do titular, versão do documento e data/hora. Antes existia apenas no navegador do usuário, o que serve para a interface mas não comprova nada.

---

## 6. Pendências

**O plano de reformulação de navegação e sistema visual foi concluído.** As oito etapas previstas no relatório anterior estão entregues, incluindo as quatro que ainda não haviam sido construídas: navegação adaptável para telas maiores (barra → trilho → gaveta), reformulação do menu de conta, revisão geral de componentes visuais e reformulação da tela de comparação de cálculos.

Os dois planos então despriorizados — internacionalização dos detalhes de cultivar e analytics de login — também foram implementados.

O que permanece aberto:

- **Verificação em navegador real** de um conjunto de telas listado em `docs/STATUS.md`. Dez defeitos deste projeto só apareceram em navegador real, depois de toda a suíte automatizada passar, o que faz dessa verificação um requisito e não um extra.
- **A suíte automatizada de tradução usa dublês.** A integração com a DeepL foi exercitada contra a API real e o backfill dos registros antigos rodou (16/08/2026), mas nenhum teste automatizado cobre a chamada real — essa parte se apoia naquela execução única.
- **O controlador ainda não está identificado na política.** Razão social, CNPJ e endereço permanecem como marcadores de texto. **Enquanto isso não for preenchido, a política não pode ser publicada** — o controlador é quem responde perante a ANPD, e um documento que não o nomeia não cumpre o art. 9º, III.
- **O Encarregado de Dados é hoje o próprio desenvolvedor, em caráter transitório.** A LGPD (art. 41) exige que o controlador nomeie um Encarregado pelo Tratamento de Dados Pessoais — a pessoa a quem titulares e a ANPD se dirigem — com identidade e canal de contato públicos (art. 41, § 1º). A política nomeia Samuel de Oliveira Krabbe e usa o endereço de suporte já existente (`suporte.calculadoraspv@gmail.com`), que passou a atender também os pedidos de exercício de direitos. **Essa designação acompanha o sistema:** quem assumir a manutenção assume o encargo, e a política precisa ser republicada com o novo nome no momento da transferência. É a etapa da entrega mais fácil de esquecer, porque nada no código a lembra.
- **A ligação entre `main` e o restante do histórico foi refeita em 28/08/2026.** Os dois branches não tinham ancestral comum — eram históricos independentes — e foram unidos por um commit de merge que carrega a árvore de `development` e mantém as duas raízes como pais. `main` passou a ser o branch de produção; `development` segue como branch de trabalho.

---

## 7. Limitações

- **Desenvolvedor único.** Todos os 838 commits são de uma pessoa só. Parte do desenvolvimento usa assistência de Inteligência Artificial (Claude Code) sob supervisão do desenvolvedor. O rastro `Co-Authored-By` no histórico do Git marca apenas 11 commits e portanto **não** é um índice confiável de onde houve assistência. Não há segunda pessoa com conhecimento profundo do sistema hoje.
- **Zero código compartilhado** entre as três aplicações — decisão deliberada, reforçada por checagem automática no CI que compara byte a byte os arquivos que precisam ser idênticos. Ainda assim implica mais esforço de manutenção do que um sistema unificado.
- **SSE é live-only**: quem estava desconectado quando algo mudou não recebe a notificação depois, só vê o dado atualizado na próxima abertura.
- **Deploy é automático a partir do push.** O Railway aplica migrações de banco assim que o código chega ao branch, antes de qualquer conferência humana. Variáveis de ambiente e backfills precisam estar resolvidos antes do push. As migrações rodam pelo *pre-deploy command* configurado no serviço (`./main migrate`), não pela imagem: o `CMD` é `serve`, que nunca migra. Um serviço sem esse comando sobe normalmente contra um schema desatualizado.
- Nenhum indício de segredo/credencial exposta no repositório; `.env` fora do versionamento.
- Existem pastas de um protótipo antigo no ambiente de dev, fora do controle de versão — não fazem parte do que está em produção.

---

## 8. Documentação

Escrita para quem assume o sistema sem contexto prévio, em inglês (o texto de produto permanece em português):

- `docs/HANDOFF.md` — o sistema inteiro: regras de negócio, os dois sistemas de autenticação, o modelo de eventos, deploy e runbook operacional. Ponto de partida.
- `api/README.md`, `app/README.md`, `admin/README.md` — comandos, configuração e as armadilhas de cada componente.
- `docs/STATUS.md` — estado do branch, dívidas abertas e o histórico das decisões.
- `CLAUDE.md` — regras fixas e convenções do repositório.
