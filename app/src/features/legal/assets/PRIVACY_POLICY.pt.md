# Política de Privacidade

**Última atualização:** 16 de agosto de 2026

## 1. Apresentação

Esta Política de Privacidade descreve como os aplicativos **Sator** e **Sator Admin** (anteriormente conhecidos como **Calculadora SPV** e **Calculadora SPV Admin**) coletam, utilizam, armazenam e protegem os dados pessoais de seus usuários.

Ao utilizar qualquer um dos aplicativos, você declara estar ciente desta Política de Privacidade.

---

## 2. Quem somos

Os aplicativos Sator e Sator Admin são sistemas desenvolvidos para auxiliar processos internos relacionados ao gerenciamento e utilização de informações sobre sementes forrageiras, marcas, parceiros e cultivares.

O tratamento dos dados é realizado pelo **Controlador**, identificado como a empresa responsável pela operação do sistema.

Enquanto o nome definitivo da empresa não for informado, as referências ao **Controlador** nesta Política devem ser entendidas como a empresa responsável pela disponibilização do sistema.

---

## 3. Dados que coletamos

### 3.1 Dados fornecidos pelo usuário

Dependendo do aplicativo utilizado, poderão ser coletados:

#### Sator Admin

* Nome
* Endereço de e-mail
* Senha (armazenada de forma protegida)
* Foto de perfil (opcional)
* Função do usuário dentro do sistema (Owner ou User)

Além disso, usuários com permissão adequada poderão cadastrar:

* Marcas
* Parceiros
* Cultivares
* Logotipos de marcas e parceiros
* Outros usuários autorizados a utilizar o sistema administrativo

#### Sator

O aplicativo Sator utiliza um sistema próprio de autenticação por código de acesso.

Durante sua utilização poderão ser utilizados dados como:

* Nome da fazenda informado pelo usuário para geração de relatórios;
* Dados relacionados às cultivares selecionadas;
* Informações necessárias para emissão de relatórios em PDF.

Esses dados são utilizados exclusivamente no dispositivo do usuário para a montagem do PDF e não são enviados nem armazenados nos servidores do Controlador.

### 3.2 Envio de feedback

Usuários autenticados podem enviar mensagens de feedback, sugestões ou relatos de problemas diretamente pelos aplicativos.

Essas mensagens incluem a categoria selecionada, o texto informado pelo usuário e a identificação do autor (nome e e-mail, no Sator Admin; ou marca e código de acesso, no Sator).

O feedback é encaminhado por e-mail à equipe de suporte e não é armazenado permanentemente no banco de dados do sistema.

Quando enviado sem conexão com a internet, o feedback poderá ficar temporariamente armazenado no dispositivo do usuário até que a conexão seja restabelecida, momento em que será enviado automaticamente.

---

## 4. Dados coletados automaticamente

Para garantir o funcionamento adequado do sistema e aumentar sua segurança, poderão ser coletadas automaticamente informações como:

* Endereço IP;
* Localização aproximada derivada do endereço IP (como país, estado e, quando disponível, cidade);
* Idioma do dispositivo;
* Sistema operacional;
* Navegador utilizado;
* Tipo de dispositivo (celular, tablet ou computador);
* Fuso horário informado pelo navegador;
* Data e horário de acesso;
* Informações técnicas necessárias para diagnóstico de erros;
* Registros de autenticação e sessões;
* Cookies ou tecnologias equivalentes, quando aplicável.

### 4.1 Registros de acesso

Cada entrada no aplicativo Sator gera um registro contendo o endereço IP, a localização aproximada dele derivada, o navegador, o sistema operacional, o tipo de dispositivo, o fuso horário informado pelo navegador e a data e horário do acesso, associado à marca cujo código de acesso foi utilizado.

Esses registros são conservados de forma histórica — e não apenas durante a sessão — e utilizados para produzir estatísticas agregadas de utilização por marca (por exemplo, a proporção de acessos por celular ou por região), conforme a finalidade de análise estatística prevista na seção 5.

A localização aproximada é obtida no próprio servidor do Controlador, a partir de uma base de dados MaxMind GeoLite2 baixada previamente. Nenhum dado de usuário é enviado à MaxMind para essa consulta.

Novos dados técnicos poderão ser coletados futuramente para melhorar o desempenho, a segurança e a experiência de uso do sistema.

---

## 5. Finalidade da utilização dos dados

Os dados coletados são utilizados exclusivamente para finalidades legítimas relacionadas ao funcionamento do sistema, incluindo:

* autenticação de usuários;
* controle de permissões;
* recuperação de acesso;
* manutenção das sessões;
* prevenção de fraudes e acessos indevidos;
* auditoria e segurança;
* geração de relatórios;
* melhoria contínua dos aplicativos;
* suporte técnico;
* análise estatística de utilização;
* planejamento comercial e estratégico, utilizando preferencialmente informações agregadas.

Os dados não serão utilizados para finalidades incompatíveis com aquelas descritas nesta Política.

---

## 6. Compartilhamento de dados

Os dados poderão ser processados por prestadores de serviços necessários ao funcionamento da plataforma.

Atualmente, o sistema poderá utilizar serviços como:

* Railway (hospedagem e banco de dados);
* Vercel (hospedagem da aplicação e, no aplicativo Sator, métricas agregadas e anônimas de uso, por meio do Vercel Analytics);
* Cloudflare R2 (armazenamento de logotipos e imagens autorizadas, compatível com o protocolo S3);
* Resend (envio de convites de acesso e de mensagens de feedback/suporte por e-mail);
* MaxMind (fornecimento da base de dados GeoLite2 utilizada para localização aproximada; a consulta ocorre localmente e nenhum dado de usuário é transmitido à MaxMind).

Esses fornecedores recebem apenas as informações necessárias para a prestação de seus respectivos serviços.

O Controlador poderá substituir esses fornecedores por outros equivalentes sempre que necessário, mantendo nível adequado de proteção aos dados pessoais.

---

## 7. Armazenamento

Os dados são armazenados em banco de dados PostgreSQL hospedado em infraestrutura contratada pelo Controlador.

São adotadas medidas técnicas e administrativas razoáveis para reduzir riscos de acesso não autorizado, alteração, divulgação ou destruição dos dados.

Embora nenhum sistema seja completamente imune a incidentes de segurança, buscamos adotar boas práticas de proteção das informações.

O aplicativo Sator também mantém, no dispositivo do usuário, uma cópia local de dados operacionais (como o catálogo de cultivares e mensagens de feedback pendentes de envio) para permitir seu funcionamento mesmo sem conexão com a internet. Essa cópia local é sincronizada automaticamente com o servidor quando a conexão é restabelecida e não constitui armazenamento adicional de dados pessoais.

---

## 8. Senhas

As senhas dos usuários não são armazenadas em texto puro.

São utilizados mecanismos seguros de proteção para impedir sua leitura direta, mesmo por administradores do sistema.

---

## 9. Exclusão de dados

O usuário poderá solicitar a exclusão definitiva de sua conta.

Quando a exclusão for realizada, os dados pessoais associados à conta serão removidos do sistema, ressalvadas hipóteses legais que eventualmente exijam sua conservação.

---

## 10. Direitos do titular

Nos termos da Lei Geral de Proteção de Dados (Lei nº 13.709/2018), o titular poderá solicitar, quando aplicável:

* confirmação da existência de tratamento;
* acesso aos dados pessoais;
* correção de informações incorretas;
* atualização de dados;
* exclusão da conta;
* informações sobre o tratamento realizado.

As solicitações poderão ser encaminhadas por meio do endereço eletrônico informado nesta Política.

---

## 11. Crianças e adolescentes

O sistema não possui restrição específica de idade.

Entretanto, trata-se de uma plataforma destinada principalmente ao uso por pessoas autorizadas pelas empresas clientes do Controlador.

Quando exigido pela legislação aplicável, a utilização por menores deverá ocorrer com a participação ou autorização de seus responsáveis legais.

---

## 12. Segurança

São adotadas medidas destinadas a proteger as informações tratadas pelo sistema, incluindo controles de autenticação, gerenciamento de permissões e registros de atividades relevantes.

Usuários que utilizarem o sistema de forma maliciosa poderão ter seu acesso suspenso ou revogado.

---

## 13. Cookies e sessões

Os aplicativos poderão utilizar cookies ou tecnologias equivalentes para:

* autenticação;
* manutenção de sessões;
* segurança;
* prevenção de acessos indevidos;
* funcionamento adequado do sistema.

Essas tecnologias não são utilizadas para publicidade comportamental.

---

## 14. Alterações nesta Política

Esta Política poderá ser atualizada periodicamente para refletir melhorias do sistema, alterações legais ou mudanças operacionais.

Quando houver alterações relevantes, a versão atualizada será disponibilizada aos usuários.

A data da última atualização será sempre informada no início deste documento.

---

## 15. Contato

Em caso de dúvidas sobre esta Política ou sobre o tratamento de dados pessoais, entre em contato pelo endereço:

**E-mail:** [suporte.calculadoraspv@gmail.com](mailto:suporte.calculadoraspv@gmail.com)

---

## 16. Aceitação

Ao utilizar os aplicativos Sator ou Sator Admin, o usuário declara ter lido esta Política de Privacidade e concordar com o tratamento de seus dados na forma aqui descrita.
