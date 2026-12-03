// O marcador é interno. Não impede campanhas antigas de continuar, mas torna
// novos vínculos permanentes mesmo se a campanha for apagada posteriormente.
const CAMPO = '_mesaVinculoAventura';
const {isDeepStrictEqual} = require('node:util');
const ERRO_USO = 'Esta ficha já pertence a outra aventura. Crie uma nova ficha para esta jornada.';
function dadosPublicos(dados) {
  const copia = {...dados};
  delete copia[CAMPO];
  return copia;
}
function mesmoDestino(marca, destino) {
  return Boolean(destino && marca && typeof marca === 'object' &&
    marca.tipo === destino.tipo && String(marca.id) === String(destino.id));
}
function mesmoEstado(a,b) {
  return Boolean(a && b && ['nome','dados','xp','aquisicoes_rpg'].every(chave=>isDeepStrictEqual(a[chave],b[chave])));
}
// Deve ser chamado dentro da transação que cria o vínculo. Todos os caminhos
// de vínculo bloqueiam primeiro a mesma ficha, serializando usos simultâneos.
async function reservar(client, {personagemId, usuarioId, destino = null}) {
  const ficha = (await client.query('SELECT id,nome,dados,xp,aquisicoes_rpg FROM public.personagens_dnd WHERE id=$1 AND usuario_id=$2 FOR UPDATE',[personagemId,usuarioId])).rows[0];
  if (!ficha) return {status:404, erro:'A ficha precisa estar salva na sua própria conta.'};
  const marca = ficha.dados?.[CAMPO];
  if (marca != null && !mesmoDestino(marca,destino)) return {status:409,erro:ERRO_USO};
  const soloId=destino?.tipo==='solo'?destino.id:null;
  const solo=await client.query('SELECT 1 FROM public.mesa_solo_campanhas WHERE personagem_id=$1 AND ($2::bigint IS NULL OR id<>$2) LIMIT 1',[personagemId,soloId]);
  if(solo.rowCount) return {status:409,erro:ERRO_USO};
  // Algumas instalações antigas ainda não possuem as tabelas compartilhadas.
  const tabela=await client.query("SELECT to_regclass('public.mesa_campanha_membros') AS nome");
  if(tabela.rows[0]?.nome){
    const grupoId=destino?.tipo==='compartilhada'?destino.id:null;
    const grupo=await client.query('SELECT 1 FROM public.mesa_campanha_membros WHERE personagem_id=$1 AND ($2::bigint IS NULL OR campanha_id<>$2 OR usuario_id<>$3) LIMIT 1',[personagemId,grupoId,usuarioId]);
    if(grupo.rowCount) return {status:409,erro:ERRO_USO};
  }
  return {status:200, ficha};
}
async function marcar(client, personagemId, usuarioId, destino) {
  const marca=JSON.stringify({tipo:destino.tipo,id:String(destino.id)});
  await client.query("UPDATE public.personagens_dnd SET dados=jsonb_set(dados,'{_mesaVinculoAventura}',$3::jsonb,true) WHERE id=$1 AND usuario_id=$2",[personagemId,usuarioId,marca]);
}
module.exports={CAMPO, ERRO_USO, dadosPublicos, mesmoDestino, mesmoEstado, reservar, marcar};
