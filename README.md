# Mesa — RPG de mesa

O Mesa prioriza campanhas com mestre humano, fichas, regras 5e, encontros e dados. O RPG solo e os geradores de aventuras e NPCs são ferramentas opcionais de IA. A interface mais recente está em `public/`; o backend é uma API Express que usa PostgreSQL para dados e sessões e Gemini para recursos de IA.

Este documento descreve a configuração presente no código. Ele não confirma a situação de nenhuma implantação ou serviço externo.

## Núcleo de regras 5e

- A experiência inicia em Minhas campanhas, Personagens, Compêndio e Solo. A preparação com geradores fica no menu opcional.
- Base de referência: SRD 5.2.1 (regras revisadas em 2024), sob CC BY 4.0. O compêndio no Mesa traz resumos próprios; a fonte integral está em https://www.dndbeyond.com/srd.
- Novos personagens podem registrar bônus de antecedente, proficiências de perícias, armadura, escudo e ajustes autorizados. O motor compartilhado calcula atributos finais, PV, CA, salvaguardas, perícias, iniciativa, percepção passiva e parâmetros mágicos.
- A ficha guarda os campos opcionais em `dados.regras5e` (JSONB existente), sem migração SQL; valores antigos continuam válidos sem os campos novos.
- O controlador de encontros é local e temporário: não altera os dados do banco ou da campanha compartilhada. O mestre ainda decide empates, condições, ações bônus permitidas, movimentos especiais, dano dos monstros e regras não automatizadas.
- Catálogo local SRD 5.2.1: 12 classes × 20 níveis, 12 subclasses de referência e 342 magias com nome original, círculo, escola e categorias de componentes. O compêndio inclui busca e filtros. As tabelas são compartilhadas entre servidor e interface.
- O grimório controla limites, truques gratuitos, círculos, espaços e Magia de Pacto nas oito classes conjuradoras de classe única; consumo no Solo e campanhas com IA, e ao enviar uma ação em mesa humana. Descansos manuais em mesa humana exigem confirmação do jogador de que o mestre aprovou. O modo mana continua uma variante opcional. O Mago conserva aprendizado via evolução.
- Ficha opcional com 4 antecedentes e 9 espécies SRD; valida distribuição de três pontos, acrescenta perícias de origem sem acumular, iniciativa de Alert e PV extra do anão. Deslocamento base de espécie; linhagens, talentos e outras características exigem revisão do mestre.
- Ainda não automatizados: multiclasses, efeitos de subclasses, Arcano Místico, magias sempre preparadas, trocas específicas de truques, concentração e duração, aplicação integral de efeitos, talentos, proficiências de equipamento e condições. Catálogo não contém textos integrais de feitiços.
- Novas mesas online usam mestre humano por padrão; modo de recursos padrão 5e, mana alternativa opcional. Campanhas anteriores mantêm suas regras. Não há mudança retroativa de XP ou mana.
- Testes de regressão: `node --test mesa-5e.test.js` e `npm test` após instalação das dependências.

This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

Adaptação e tradução em português pelo Mesa.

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
| `PASSWORD_RESET_URL` | URL pública HTTPS do Mesa (em produção, `https://historiasrpg.vercel.app/`), sem parâmetros ou fragmento. |
| `RESET_EMAIL_PROVIDER` | `resend` (padrão) ou `brevo`. Apenas o provedor selecionado é usado. |
| `RESEND_API_KEY`, `RESET_EMAIL_FROM` | Credenciais do Resend. O remetente precisa pertencer a um domínio verificado. |
| `BREVO_API_KEY`, `BREVO_RESET_FROM` | Credenciais da Brevo. Informe apenas o endereço verificado do remetente (sem nome ou sinais `<>`). |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Configuração de armazenamento de avatares; a chave de serviço é secreta e deve ficar exclusivamente no servidor. |

As variáveis de banco e IA devem apontar para recursos isolados quando estiver testando. Não reutilize segredos locais em produção.

## Recuperação com Brevo sem domínio próprio

1. Valide um remetente na conta da Brevo e confirme que o envio transacional está ativo. A [Brevo pode substituir o endereço exibido](https://help.brevo.com/hc/pt/articles/14925263522578-Satisfazer-os-requisitos-do-Gmail-Yahoo-e-Microsoft-para-remetentes-de-e-mail) por um do próprio serviço quando não há domínio autenticado.
2. Antes de usar dados reais, configure [privacidade de rastreamento](https://help.brevo.com/hc/en-us/articles/37114679474706-About-email-tracking-pixels-and-the-CNIL-recommendation-in-Brevo) com o consentimento por contato (o Mesa envia `false`) e [retenção mínima](https://help.brevo.com/hc/en-us/articles/4415743225746-Configure-a-custom-retention-period-for-your-transactional-logs-and-email-previews) de prévias e registros. Defina os registros para um mês e selecione “Never store previews”; só configure usuários autorizados, pois a mensagem contém um link de redefinição temporário.
3. Configure `RESET_EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, `BREVO_RESET_FROM` e `PASSWORD_RESET_URL` nas variáveis protegidas da Vercel, sem enviar chave em chat. Gere novo deploy. Teste em ambiente isolado com um usuário e caixa de teste: confira entrega, endereço exibido, URL direta, validade, uso único e novo login.
4. Habilite em produção só após o teste e a aprovação do responsável. Sem configuração completa, o Mesa mantém o suporte como alternativa e não aceita solicitações de envio.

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
