'use strict';

const crypto = require('node:crypto');
const { hash } = require('bcryptjs');

const duracao = 20;
const tokenValido = token => typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
const resumir = token => crypto.createHash('sha256').update(token).digest('hex');

function configurar(env) {
  if (!env.RESEND_API_KEY?.trim() || !env.RESET_EMAIL_FROM?.trim() || !env.PASSWORD_RESET_URL) return null;
  try {
    const url = new URL(env.PASSWORD_RESET_URL);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
    return { apiKey: env.RESEND_API_KEY.trim(), remetente: env.RESET_EMAIL_FROM.trim(), url: url.href };
  } catch {
    return null;
  }
}

async function transacao(pool, executar) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await executar(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (erro) {
    await cliente.query('ROLLBACK');
    throw erro;
  } finally {
    cliente.release();
  }
}

function criar({ pool, fetcher = globalThis.fetch, log = console.error }) {
  async function solicitar(email, config) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = resumir(token);
    const destino = new URL(config.url);
    destino.hash = new URLSearchParams({ reset_token: token }).toString();
    const usuario = await transacao(pool, async cliente => {
      const { rows: [conta] } = await cliente.query(
        'SELECT id,email FROM public.usuarios WHERE email=$1 FOR UPDATE', [email]
      );
      if (!conta) return null;
      const recente = await cliente.query(
        "SELECT 1 FROM public.redefinicoes_senha WHERE usuario_id=$1 AND criado_em > NOW() - INTERVAL '60 seconds' LIMIT 1",
        [conta.id]
      );
      if (recente.rowCount) return null;
      await cliente.query('DELETE FROM public.redefinicoes_senha WHERE usuario_id=$1 AND expira_em<=NOW()', [conta.id]);
      await cliente.query(
        "INSERT INTO public.redefinicoes_senha(token_hash,usuario_id,expira_em) VALUES($1,$2,NOW()+($3::int * INTERVAL '1 minute'))",
        [tokenHash, conta.id, duracao]
      );
      return conta;
    });
    if (!usuario) return;
    try {
      const resposta = await fetcher('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + config.apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: config.remetente, to: [usuario.email],
          subject: 'Mesa | Redefinição de senha',
          text: 'Use este link para definir uma nova senha no Mesa (válido por ' + duracao +
            ' minutos e de uso único):\n\n' + destino.href +
            '\n\nSe você não solicitou a troca, ignore este e-mail.'
        }),
        signal: AbortSignal.timeout(10000)
      });
      if (resposta.ok) return;
      log('Recuperação de senha: provedor recusou o envio (HTTP ' + resposta.status + ').');
    } catch {
      // O provedor pode ter aceitado o e-mail antes de a conexão falhar.
      // Mantém o token utilizável até expirar nessa situação de resultado incerto.
      log('Recuperação de senha: não foi possível confirmar o envio.');
      return;
    }
    await pool.query('DELETE FROM public.redefinicoes_senha WHERE token_hash=$1', [tokenHash]);
  }

  async function redefinir(token, senha) {
    const tokenHash = resumir(token);
    const senhaHash = await hash(senha, 12);
    return transacao(pool, async cliente => {
      // Mesma ordem de bloqueio da emissão: primeiro a conta, depois os tokens.
      const { rows: [conta] } = await cliente.query(
        `SELECT u.id FROM public.usuarios u
          JOIN public.redefinicoes_senha r ON r.usuario_id=u.id
          WHERE r.token_hash=$1 AND r.expira_em>NOW() FOR UPDATE OF u`, [tokenHash]
      );
      if (!conta) return false;
      const consumido = await cliente.query(
        'DELETE FROM public.redefinicoes_senha WHERE usuario_id=$1 AND token_hash=$2 AND expira_em>clock_timestamp() RETURNING token_hash',
        [conta.id, tokenHash]
      );
      if (!consumido.rowCount) return false;
      await cliente.query('UPDATE public.usuarios SET senha_hash=$1 WHERE id=$2', [senhaHash, conta.id]);
      await cliente.query('DELETE FROM public.redefinicoes_senha WHERE usuario_id=$1', [conta.id]);
      await cliente.query("DELETE FROM public.sessoes WHERE sessao->>'userId'=$1::text", [String(conta.id)]);
      return true;
    });
  }

  return { solicitar, redefinir };
}

module.exports = { criar, configurar, tokenValido };
