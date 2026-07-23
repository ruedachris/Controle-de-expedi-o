# 💰 Controle Financeiro — Google Apps Script

Sistema web completo de controle de finanças pessoais, publicado como **Web App do Google Apps Script**, com banco de dados em Planilha Google (criada automaticamente) e suporte a **múltiplos usuários com dados totalmente segregados**.

## Funcionalidades

- **Painel (dashboard)**: receitas, despesas e saldo do mês, saldo geral acumulado, gráfico de despesas por categoria (pizza), evolução de 6 meses (colunas) e últimos lançamentos.
- **Lançamentos**: cadastro de receitas e despesas com data, categoria, valor, forma de pagamento e status (pago/pendente); edição, exclusão, alternância rápida de status, filtros por mês/ano/tipo/categoria/status, busca por descrição e **exportação CSV**.
- **Categorias**: segregadas por tipo (receita/despesa), com cor personalizada; cada usuário tem o próprio conjunto (11 categorias padrão criadas automaticamente). Categorias em uso são desativadas em vez de excluídas, preservando o histórico.
- **Relatório anual**: totais mês a mês, gráfico anual e total movimentado por categoria.
- **Multiusuário com segregação total**:
  - Cada usuário enxerga **somente os próprios lançamentos e categorias** — o filtro é aplicado no servidor, em todas as operações de leitura e escrita.
  - Perfis **admin** e **usuário**. O admin gerencia contas (criar, bloquear/desbloquear, alterar perfil, redefinir senha), mas **não vê os dados financeiros dos demais**.
  - **Bloqueio de usuário**: um usuário bloqueado não consegue entrar e tem a sessão derrubada imediatamente na próxima requisição.
- **Segurança**:
  - Senhas com hash SHA-256 + salt individual (nunca armazenadas em texto puro).
  - Sessões por token aleatório com validade de 6 horas (renovada a cada uso).
  - Limite de 5 tentativas de login por e-mail a cada 15 minutos.
  - A planilha de dados fica **na conta do proprietário do script** — os usuários finais nunca a acessam diretamente.

## Estrutura

```
financeiro/
├── README.md
├── .clasp.json.example      # modelo de configuração do clasp
└── src/
    ├── appsscript.json      # manifesto (fuso, runtime V8, config do web app)
    ├── Code.gs              # doGet, include, info do app
    ├── Database.gs          # planilha-banco, criação de abas, CRUD genérico
    ├── Auth.gs              # login, sessões, hash de senha, gestão de usuários
    ├── Categorias.gs        # categorias por usuário (com padrão automático)
    ├── Transacoes.gs        # lançamentos (CRUD + filtros)
    ├── Dashboard.gs         # agregações do painel e relatório anual
    ├── Index.html           # interface (SPA)
    ├── CSS.html             # estilos
    └── JS.html              # lógica do cliente
```

### Modelo de dados (planilha criada automaticamente)

| Aba | Colunas |
|---|---|
| `Usuarios` | Email, Nome, SenhaHash, Salt, Perfil, Status, CriadoEm |
| `Categorias` | ID, Email, Nome, Tipo, Cor, Ativa |
| `Transacoes` | ID, Email, Data, Tipo, CategoriaID, Descricao, Valor, FormaPagamento, Status, CriadoEm, AtualizadoEm |

## Instalação

### Opção A — Manual (sem ferramentas, ~5 minutos)

1. Acesse [script.google.com](https://script.google.com) e crie um **Novo projeto**.
2. Em **⚙️ Configurações do projeto**, marque *“Mostrar arquivo de manifesto appsscript.json”* e cole o conteúdo de `src/appsscript.json`.
3. Renomeie `Código.gs` para `Code` e cole o conteúdo de `src/Code.gs`.
4. Crie os demais arquivos de script (**+ › Script**): `Database`, `Auth`, `Categorias`, `Transacoes`, `Dashboard` — colando o conteúdo dos respectivos `.gs`.
5. Crie os arquivos HTML (**+ › HTML**): `Index`, `CSS`, `JS` — colando o conteúdo dos respectivos `.html`.
6. Salve tudo (Ctrl+S).

### Opção B — Com [clasp](https://github.com/google/clasp)

```bash
npm install -g @google/clasp
clasp login
clasp create --type webapp --title "Controle Financeiro" --rootDir ./src
# ou, para um projeto existente: copie .clasp.json.example para .clasp.json e informe o scriptId
clasp push
```

## Publicação (deploy)

1. No editor do Apps Script: **Implantar › Nova implantação › Tipo: App da Web**.
2. Configure:
   - **Executar como:** `Eu` (sua conta — dona da planilha de dados)
   - **Quem pode acessar:** `Qualquer pessoa`
3. Clique em **Implantar**, autorize as permissões e copie a **URL do app**.

> A opção “Qualquer pessoa” é segura aqui porque o próprio aplicativo exige login (e-mail + senha cadastrados). Quem não tiver conta criada pelo administrador só vê a tela de login.

## Primeiro acesso

1. Abra a URL do app: será exibida a tela de **configuração inicial**.
2. Crie a conta do **administrador** (nome, e-mail e senha). Essa etapa só existe enquanto não há usuários cadastrados.
3. Logado como admin, vá em **👥 Usuários › ＋ Novo usuário** para cadastrar as demais pessoas, definindo uma senha temporária para cada uma.
4. Oriente cada usuário a trocar a senha em **⚙️ Minha conta**.

## Gestão de usuários

| Ação | Efeito |
|---|---|
| 🔒 Bloquear | O usuário não entra mais; sessão ativa é derrubada na próxima requisição |
| 🔓 Desbloquear | Restaura o acesso |
| 🛡️ Alternar perfil | Promove a admin ou rebaixa a usuário comum |
| 🔑 Redefinir senha | Define nova senha temporária |

Proteções embutidas: o admin não pode bloquear a si mesmo, não pode remover o próprio perfil de admin e o sistema nunca fica sem um administrador ativo.

## Atualizando o sistema

Após alterar o código, use **Implantar › Gerenciar implantações › ✏️ › Nova versão** para que a URL existente passe a servir a nova versão.

## Limitações conhecidas

- O CacheService guarda sessões por até 6 horas; em raras evicções de cache o usuário precisa apenas entrar novamente.
- Planilhas Google suportam milhões de células — mais do que suficiente para uso pessoal/familiar; para dezenas de milhares de lançamentos, considere arquivar anos antigos em outra aba/planilha.
- O horário e o fuso são os do script (`America/Sao_Paulo`, ajustável no manifesto).
