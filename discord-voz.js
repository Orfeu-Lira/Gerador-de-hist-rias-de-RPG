'use strict';

// A configuração nunca busca a URL. Apenas aceita formatos oficiais e produz
// um endereço canônico para abrir no navegador, sem iniciar nenhuma chamada.
function normalizarLink(valor) {
  if (valor === null) return null;
  if (typeof valor !== 'string') throw new TypeError('Informe um link do Discord.');
  const link = valor.trim();
  if (link.length > 180) throw new TypeError('O link do Discord está longo demais.');
  const canal = /^https:\/\/discord\.com\/channels\/([1-9][0-9]{16,19})\/([1-9][0-9]{16,19})\/?$/i.exec(link);
  if (canal && canal.slice(1).every(id => BigInt(id) <= (1n << 64n) - 1n)) {
    return 'https://discord.com/channels/' + canal[1] + '/' + canal[2];
  }
  const convite = /^https:\/\/(?:discord\.gg\/|discord\.com\/invite\/)([A-Za-z0-9_-]{2,32})\/?$/i.exec(link);
  if (convite) return 'https://discord.gg/' + convite[1];
  throw new TypeError('Cole o link HTTPS de um canal de servidor ou um convite do Discord, sem parâmetros.');
}

function podeEditar(sala, bloqueado) {
  return Boolean(sala?.estado === 'ativo' && sala.minha && !sala.encerrada && !bloqueado);
}

async function salvar(client, id, valor) {
  const link = normalizarLink(valor);
  await client.query('UPDATE public.mesa_campanhas_online SET discord_voz=$2 WHERE id=$1', [id, link]);
  return link;
}

function rota(comCampanha) {
  return async (req, res) => {
    let link;
    try { link = normalizarLink(req.body?.link); }
    catch (erro) { return res.status(400).json({erro:erro.message}); }
    return comCampanha(req, res, async (client, sala, usuario, bloqueado) => {
      if (!podeEditar(sala, bloqueado)) return {status:403,dados:{erro:'Só o anfitrião pode editar a voz de uma mesa ativa.'}};
      return {dados:{link:await salvar(client, sala.id, link)}};
    });
  };
}

module.exports = {normalizarLink, podeEditar, salvar, rota};
