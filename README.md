# Mesa — aventuras de RPG

O Mesa reúne gerador de aventuras, fichas, dados, RPG solo com IA e recursos para jornadas compartilhadas. A interface mais recente está em `public/`; o backend é uma API Express que usa PostgreSQL para dados e sessões e Gemini para recursos de IA.

Este documento descreve a configuração presente no código. Ele não confirma a situação de nenhuma implantação ou serviço externo.

## Antes de implantar

- `api/index.js` e `vercel.json` configuram uma entrada para a Vercel; confirme as variáveis e o banco no ambiente escolhido antes de publicar.
- A configuração `render.yaml` é anterior ao backend atual: aponta para SQLite e usa `npm ci` sem um `package-lock.json` versionado. **Não use esse Blueprint como instrução de implantação atual** até revisá-lo para PostgreSQL, Gemini e dependências.
- O workflow do GitHub Pages publica `index.html`, `style.css`, `app.js` e `config.js` da raiz, não a interface de `public/`. As duas interfaces não devem ser presumidas equivalentes.
- `public/config.js` configura automaticamente a API apenas em domínios terminados em `.vercel.app`; um domínio próprio ou outra hospedagem exige configuração e testes adicionais. Verifique também a origem permitida no backend.
- `supabase/` e `sql/` contêm alterações de banco para funcionalidades específicas. Elas dependem de tabelas anteriores e de um esquema compatível; não há neste repositório uma sequência completa comprovada para criar um banco novo. Antes de executar qualquer SQL, confirme o esquema e faça backup. Nunca teste migrações diretamente em um banco de produção sem um plano de recuperação.

## Variáveis de ambiente

Use `.env.example` como ponto de partida local. Não publique `.env`, senhas, chaves ou tokens no GitHub, logs ou mensagens.

| Variável | Uso |
|---|---|
| `DATABASE_URL` | Obrigatória: conexão PostgreSQL privada, com credenciais protegidas. Se usar Supabase, considere o pooler apropriado à implantação. |
| `DATABASE_CA_CERT` | Certificado CA em PEM, quando necessário para a conexão TLS; sem ele, o cliente usa as autoridades confiáveis do ambiente. |
| `SESSION_SECRET` | Obrigatória: segredo aleatório com pelo menos 32 caracteres para assinar sessões. |
| `ADMIN_BOOTSTRAP_TOKEN` | Obrigatório em produção, com pelo menos 32 caracteres; use um segredo diferente do de sessão. |
| `GEMINI_API_KEY` | Obrigatória para iniciar o servidor; mantenha-a somente no backend. |
| `GEMINI_MODEL` | Opcional; escolha um modelo disponível para sua chave. O exemplo define `gemini-2.5-flash`; o código usa outro valor padrão quando a variável é omitida. |
| `NODE_ENV` | `production` ativa verificações de origem e cookie seguro para implantação HTTPS. |
| `FRONTEND_ORIGIN` | Em produção, obrigatória: origem HTTPS exata do frontend, sem caminho ou barra final; também usada na verificação de origem das requisições. |
| `PORT` | Porta do servidor local; padrão `3000`. |
| `RESEND_API_KEY`, `RESET_EMAIL_FROM`, `PASSWORD_RESET_URL` | Configuram a recuperação de senha por e-mail. Use um remetente num domínio próprio verificado no Resend. No Mesa público, a URL é `https://historiasrpg.vercel.app/`; deve usar HTTPS e não ter parâmetros ou fragmento. Sem as três variáveis, a recuperação fica indisponível. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Configuração de armazenamento de avatares; a chave de serviço é secreta e deve ficar exclusivamente no servidor. |

As variáveis de banco e IA devem apontar para recursos isolados quando estiver testando. Não reutilize segredos locais em produção.

## Administrador inicial

Na criação de conta, o servidor confere o token de bootstrap e só atribui administração quando ainda não há administrador e o token informado é válido. O endereço de e-mail, por si só, não concede esse papel.

**Mantenha `ADMIN_BOOTSTRAP_TOKEN` configurado e privado em produção:** a versão atual do servidor o exige em toda inicialização. Removê-lo depois do primeiro cadastro impede o próximo reinício ou deploy. Se for necessário alterar o procedimento, primeiro ajuste e teste o servidor.

## Executar e testar localmente

1. Use Node.js 22.9 ou superior.
2. Instale as dependências com `npm install --ignore-scripts --no-audit --no-fund`. Como ainda não há lockfile versionado, uma instalação pode resolver versões diferentes dentro dos intervalos declarados; revise e versione um lockfile ao padronizar o ambiente.
3. Copie `.env.example` para `.env` e preencha com credenciais de **teste**, incluindo PostgreSQL compatível, `SESSION_SECRET` e `GEMINI_API_KEY`. O exemplo usa `NODE_ENV=production`: ajuste-o para desenvolvimento local e configure a origem de acordo com o endereço de teste.
4. Execute `npm start` para iniciar a API ou `npm run dev` para reinício em alterações.

O servidor local entrega o HTML de `public/` na raiz, mas não serve seus arquivos estáticos por conta própria. Além disso, `public/config.js` deixa a URL da API vazia fora de `.vercel.app`. Para testar a interface inteira localmente, é necessário configurar a entrega dos arquivos e a URL da API para o ambiente de teste; iniciar a API sozinho não valida o frontend.

Execute `npm test` para os testes de módulos, dados e sessões. O workflow de segurança também verifica sintaxe e fontes protegidas e executa um teste anônimo em uma URL configurada. Testes autenticados, integração com o banco, chamadas reais de IA e uso em navegador precisam de ambiente e contas de teste adequados; aprovação dos testes unitários não prova que esses fluxos funcionam em produção.

## Validação da interface: celular e desktop

Toda atualização de interface do Mesa deve incluir o mesmo fluxo em celular e desktop. Confira pelo menos uma tela estreita (320 ou 390 px) e uma larga (1280 px), sem depender de passar o mouse para acessar ações. Alterações de animação devem ser testadas com movimento ativo e com a preferência de reduzir movimento, incluindo a passagem da tela de carregamento para o início.

Os cenários do navegador ficam em `tests/solo-mobile-smoke.py`. Com Python, Playwright e Chromium instalados, execute `CHROMIUM=/caminho/do/chromium python tests/solo-mobile-smoke.py`. Essa suíte usa respostas simuladas da API, sem escrever nas campanhas reais.

## Segurança e operação

- Mantenha os cookies e a configuração de origem coerentes com o endereço HTTPS utilizado. Quando frontend e API estão em sites diferentes, navegadores podem bloquear cookies de terceiros.
- Configure backups do PostgreSQL e teste sua restauração. Os dados e as sessões do backend atual não são gravados no disco SQLite indicado pelo antigo Blueprint.
- A remoção de um segredo de um arquivo ou da versão atual não o remove necessariamente do histórico Git. Revogue e substitua qualquer credencial que tenha sido exposta.
- Nenhuma configuração externa ou implantação é realizada automaticamente por estas instruções.
