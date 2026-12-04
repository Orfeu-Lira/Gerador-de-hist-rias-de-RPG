'use strict';
// Busca por título em registros aos quais a conta já tem acesso. Nunca retorna conteúdo.
const tipos=Object.freeze(['tudo','solo','mesa','ficha','historia']);
function entrada(corpo){
 const q=typeof corpo?.q==='string'?corpo.q.trim():'';
 const tipo=corpo?.tipo??'tudo';
 if(q.length<2||q.length>100||/[\u0000-\u001f\u007f]/.test(q)||!tipos.includes(tipo))return null;
 return {tipo,q};
}
const dobra=expressao=>"translate(lower("+expressao+"),'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ','aaaaaaeeeeiiiiooooouuuucnyy')";
const sql=`WITH candidatos AS (
 SELECT 'solo'::text AS tipo,s.id,s.titulo,(s.recursos->>'encerradaEm' IS NOT NULL) AS encerrada
 FROM public.mesa_solo_campanhas s WHERE s.usuario_id=$1 AND $3 IN ('tudo','solo')
 UNION ALL
 SELECT 'mesa',c.id,c.titulo,c.encerrada
 FROM public.mesa_campanhas_online c JOIN public.mesa_campanha_membros m ON m.campanha_id=c.id
 WHERE m.usuario_id=$1 AND m.estado='ativo' AND $3 IN ('tudo','mesa')
 AND NOT EXISTS (SELECT 1 FROM public.mesa_bloqueios b WHERE (b.autor=$1 OR b.alvo=$1) AND
  (CASE WHEN b.autor=$1 THEN b.alvo ELSE b.autor END = c.mestre
   OR EXISTS (SELECT 1 FROM public.mesa_campanha_membros peer
      WHERE peer.campanha_id=c.id AND peer.estado='ativo'
      AND peer.usuario_id=CASE WHEN b.autor=$1 THEN b.alvo ELSE b.autor END)))
 UNION ALL
 SELECT 'ficha',p.id,p.nome,false FROM public.personagens_dnd p WHERE p.usuario_id=$1 AND $3 IN ('tudo','ficha')
 UNION ALL
 SELECT 'historia',a.id,a.conteudo->>'titulo',false FROM public.aventuras a WHERE a.usuario_id=$1 AND $3 IN ('tudo','historia')
), valores AS (
 SELECT tipo,id,left(titulo,160) AS titulo,encerrada,${dobra('titulo')} AS normal,${dobra('$2::text')} AS termo
 FROM candidatos WHERE titulo IS NOT NULL AND btrim(titulo)<>''
), ordenados AS (
 SELECT tipo,id,titulo,encerrada,row_number() OVER(PARTITION BY tipo
 ORDER BY (normal=termo) DESC,(strpos(normal,termo)=1) DESC,encerrada,id DESC) AS pos
 FROM valores WHERE strpos(normal,termo)>0
)
SELECT tipo,id::text,titulo,encerrada FROM ordenados WHERE pos <= CASE WHEN $3='tudo' THEN 6 ELSE 30 END
ORDER BY CASE tipo WHEN 'solo' THEN 1 WHEN 'mesa' THEN 2 WHEN 'ficha' THEN 3 ELSE 4 END,pos`;
module.exports={entrada,sql};
