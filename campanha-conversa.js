// Called inside the room's authorized transaction, never from the narrator.
const CURSOR=/^(0|[1-9][0-9]{0,17})$/;
const UUID=/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
function mensagem(body){
 const texto=typeof body?.texto==='string'?body.texto.trim():'';
 return texto&&texto.length<=1200&&typeof body.chave==='string'&&UUID.test(body.chave)?{texto,chave:body.chave}:null;
}
function podeAcessar(s,bloqueado){return s.estado==='ativo'&&!bloqueado;}
async function listar(client,id,usuario,depois=null){
 const ordem=depois===null?'DESC':'ASC';
 const r=await client.query(`SELECT c.id::text AS id,c.texto,c.criado_em,p.apelido,c.autor=$3 AS minha
 FROM public.mesa_campanha_conversa c JOIN public.mesa_perfis p ON p.usuario_id=c.autor
 WHERE c.campanha_id=$1 AND ($2::bigint IS NULL OR c.id>$2)
 ORDER BY c.id ${ordem} LIMIT 60`,[id,depois,usuario]);
 return depois===null?r.rows.reverse():r.rows;
}
async function enviar(client,s,u,d){
 await client.query("SELECT pg_advisory_xact_lock(hashtextextended('mesa-conversa:'||$1::text,0))",[u.id]);
 const existente=(await client.query('SELECT id::text AS id,campanha_id::text AS campanha_id FROM public.mesa_campanha_conversa WHERE autor=$1 AND chave=$2',[u.id,d.chave])).rows[0];
 if(existente)return existente.campanha_id===String(s.id)?{dados:{id:existente.id}}:{status:409,dados:{erro:'Identificador já utilizado.'}};
 const {rows}=await client.query("SELECT count(*)::integer AS n FROM public.mesa_campanha_conversa WHERE autor=$1 AND criado_em>now()-interval '1 minute'",[u.id]);
 if(rows[0].n>=15)return {status:429,dados:{erro:'Você enviou várias mensagens. Aguarde um pouco.'}};
 const r=await client.query('INSERT INTO public.mesa_campanha_conversa(campanha_id,autor,chave,texto) VALUES($1,$2,$3,$4) RETURNING id::text AS id',[s.id,u.id,d.chave,d.texto]);
 return {dados:r.rows[0]};
}
module.exports={CURSOR,mensagem,podeAcessar,listar,enviar};
