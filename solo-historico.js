'use strict';

// A mesma coluna JSONB guarda pedidos nas falas do mestre e o resultado
// confirmado nas falas do jogador. A projeção mantém os dois tipos separados.
function lerMensagens(query,id){
 return query(`SELECT id,numero,papel,tipo,texto,criado_em,recursos_evento,
  CASE WHEN papel='mestre' THEN teste END AS teste,
  CASE WHEN papel='jogador' THEN teste->'rolagem' END AS rolagem
  FROM public.mesa_solo_mensagens
  WHERE campanha_id=$1 ORDER BY numero ASC,CASE WHEN papel='jogador' THEN 0 ELSE 1 END ASC`,[id]);
}
function registrarTurno(client,id,numero,{acao,narracao,tipo,teste,rolagem}){
 return client.query(`INSERT INTO public.mesa_solo_mensagens(campanha_id,numero,papel,tipo,texto,teste)
  VALUES($1,$2,'jogador',$6,$3,$7::jsonb),($1,$2,'mestre',$6,$4,$5::jsonb)`,[
  id,numero,acao,narracao,JSON.stringify(teste??null),tipo==='ajuste'?'ajuste':'acao',
  tipo==='rolagem'&&rolagem?JSON.stringify({rolagem}):null
 ]);
}
module.exports={lerMensagens,registrarTurno};
