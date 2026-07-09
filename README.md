# Sator

Sator é uma plataforma desenvolvida para auxiliar o cálculo de **Sementes Puras Viáveis (SPV)**, oferecendo uma forma rápida, precisa e padronizada de realizar cálculos relacionados à utilização de sementes forrageiras.

O projeto é composto por uma aplicação principal utilizada pelos clientes e uma aplicação administrativa destinada ao gerenciamento dos dados utilizados pela plataforma.

> **Status:** Em desenvolvimento

---

## Estrutura do projeto

```text
.
├── admin/      # Aplicação administrativa
├── api/        # API e regras de negócio
├── app/        # Aplicação principal
├── docs/       # Documentação legal
└── VERSION     # Versão atual do projeto
```

---

## Componentes

### Sator

Aplicação utilizada pelos clientes para:

* Calcular Sementes Puras Viáveis (SPV);
* Consultar cultivares disponíveis;
* Gerar relatórios em PDF;
* Utilizar informações oficiais cadastradas pela administração.

---

### Sator Admin

Aplicação destinada à administração da plataforma.

Permite o gerenciamento de:

* Cultivares;
* Marcas;
* Parceiros;
* Usuários administrativos;
* Permissões de acesso;
* Logotipos de marcas e parceiros.

---

## Tecnologias

### Frontend

* React
* TypeScript
* Vite
* Chakra UI

### Backend

* Go
* PostgreSQL
* sqlc
* Goose
* JWT

### Infraestrutura

* Railway
* Vercel
* Cloudinary

---

## Documentação

A documentação legal encontra-se na pasta `docs/`.

* Política de Privacidade
* Termos de Uso
* Licença

---

## Segurança

Caso seja identificada alguma vulnerabilidade de segurança, entre em contato por meio do e-mail:

**[suporte.calculadoraspv@gmail.com](mailto:suporte.calculadoraspv@gmail.com)**

Solicitamos que vulnerabilidades não sejam divulgadas publicamente antes de serem analisadas.

---

## Licença

Este software é proprietário.

Todos os direitos sobre o código-fonte, documentação, identidade visual e demais componentes pertencem ao respectivo titular dos direitos.

É proibida a reprodução, modificação ou distribuição deste software sem autorização prévia.

---

© 2026. Todos os direitos reservados.
