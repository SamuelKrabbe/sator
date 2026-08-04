# Relatório Técnico — Sator

**Data:** 04/08/2026

---

## 1. O sistema

Sator automatiza o cálculo de Sementes Puras e Viáveis (SPV) para empresas de sementes forrageiras e organiza cadastro de cultivares, empresas parceiras, marcas e a identidade visual de cada uma nos relatórios gerados.

Três aplicações separadas, sem código compartilhado entre si:

- **Backend** — em Go. Regras de negócio, banco de dados, autenticação. As outras duas dependem dele.
- **Aplicativo do cliente** — Progressive Web App (PWA). Calculadora, consulta de cultivares, geração de relatório em Portable Document Format (PDF). Funciona offline.
- **Painel administrativo** — PWA. Cadastro de cultivares, parceiros, marcas e usuários. Não é offline-first como o aplicativo do cliente.

---

## 2. Funcionalidades implementadas

- Autenticação separada para staff interno e usuários de marcas parceiras, com sessão, renovação de token e proteção Cross-Site Request Forgery (CSRF) em cada fluxo.
- Cadastro e busca de cultivares.
- Calculadora de SPV com geração de relatório em PDF — tela redesenhada recentemente.
- Aplicativo do cliente offline-first: IndexedDB local, sync automático quando a conexão volta.
- Gestão de parceiros e marcas, com hierarquia de permissões até superusuário.
- Padrões de marca (valores de Peso de Mil Sementes, PMS) por marca parceira, com cópia/compartilhamento entre marcas.
- Cultivares BRS (categoria com licenciamento restrito): o relatório mostra o logo do parceiro do usuário junto com o logo da marca BRS licenciada, e a lista de padrões de marca na calculadora é filtrada de acordo.
- Armazenamento de imagens (parceiro/marca/usuário) via storage compatível com Simple Storage Service (S3), sem URL pública direta.
- Server-Sent Events (SSE) para atualização de tela em tempo real.
- Suporte a três idiomas (português, inglês, espanhol) no aplicativo do cliente e no painel administrativo, com detecção automática do idioma do navegador e troca manual. Documentos legais (política de privacidade, termos de uso) também traduzidos nos três.

---

## 3. Tamanho e ritmo do projeto

| Métrica | Valor |
|---|---|
| Código escrito à mão (sem geração automática) | ~40.700 linhas, nas três aplicações |
| Migrações de banco | 19 |
| Endpoints de Application Programming Interface (API) | 57 |
| Início → commit mais recente | 10/01/2026 → 03/08/2026 (~7 meses, ritmo contínuo) |
| Commits | 522 |
| Arquivos de teste automatizado | 62 (24 no backend, 21 no aplicativo do cliente, 17 no painel administrativo) |
| Integração Contínua (CI) | 4 pipelines configurados e ativos |

---

## 4. Stack

Go + PostgreSQL no backend; React + TypeScript nos dois frontends (Vite, Chakra UI). Versões atuais, sem dependência legada. React 19 e Chakra 3 são recentes — quem assumir o sistema precisa conhecê-las.

---

## 5. Segurança

Scan de segurança (nikto) nos dois ambientes em produção — aplicativo do cliente e painel administrativo, hospedados na Vercel — em 03/08/2026. Nenhuma vulnerabilidade explorável encontrada. Faltavam alguns cabeçalhos de segurança padrão de mercado (política de conteúdo, HSTS, entre outros); corrigidos no mesmo dia.

---

## 6. Pendências

Há um plano em andamento de reformulação de navegação e sistema visual, dividido em oito etapas. Quatro já concluídas: correção de 13 problemas de layout/acessibilidade, unificação dos tokens visuais entre os dois aplicativos (checagem automática no CI impede que os dois divirjam), atualização da base tipográfica e visual, e os ajustes de marca d'água/logo nos relatórios BRS descritos acima.

As outras quatro etapas ainda não foram construídas:

- Navegação adaptável para tablets/telas maiores — já especificada e planejada, não iniciada. Hoje o aplicativo do cliente não tem layout adequado acima do tamanho de celular.
- Reformulação do menu de conta/perfil, revisão geral de componentes visuais, e reformulação da tela de comparação de cálculos — ainda sem plano detalhado, não iniciadas.

Também existem dois planos documentados e revisados, mas deliberadamente não priorizados: internacionalização dos detalhes de cultivar, e analytics de login. Nenhum código implementado ainda para os dois.

---

## 7. Limitações

- **Desenvolvedor único.** Todos os 524 commits são de uma pessoa só. Parte do desenvolvimento usa assistência de IA (Claude Code), sob supervisão do desenvolvedor — commits com IA envolvida trazem `Co-Authored-By` no histórico do Git. Não há segunda pessoa com conhecimento profundo do sistema hoje.
- **Zero código compartilhado** entre as três aplicações — decisão deliberada, reforçada por checagem automática no CI, mas ainda assim implica mais esforço de manutenção do que um sistema unificado.
- **SSE é live-only**: quem estava desconectado quando algo mudou não recebe a notificação depois, só vê o dado atualizado na próxima abertura.
- **Parte do plano de navegação/visual ainda não entregue**: quatro das oito etapas, incluindo a navegação adaptável para tablets, ainda não foram construídas.
- Nenhum indício de segredo/credencial exposta no repositório; `.env` fora do versionamento.
- Existem pastas de um protótipo antigo no ambiente de dev, fora do controle de versão — não fazem parte do que está em produção.
