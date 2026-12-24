'use strict';

// Só testes puros de atributo são verificáveis com os dados atuais da ficha.
// Perícias, resistências, ataques e bônus temporários exigem informações que a
// ficha não representa de forma estruturada; não presumimos proficiência.
const mesa5e=require('./public/mesa-5e');
const xp=require('./xp');
const atributos = {forca:'for',destreza:'des',constituicao:'con',inteligencia:'int',sabedoria:'sab',carisma:'car'};
function corrigirTeste(teste, personagem) {
  if (!teste || teste.tipo !== 'teste' || teste.dado !== 20 || teste.quantidade !== 1 || personagem?.dados?.edicao !== '2024') return teste;
  const nome = typeof teste.nome === 'string' ? teste.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ') : '';
  const nomeAtributo = nome.replace(/^teste (?:de atributo |de )/, '');
  const chave = Object.hasOwn(atributos, nomeAtributo) ? atributos[nomeAtributo] : null;
  const bonus=mesa5e.bonusTeste(teste.nome,personagem.dados,xp.estado(personagem).nivel);
  if(bonus!==null)return {...teste,modificador:bonus,explicacao:'Bônus calculado pela ficha 5e. Efeitos temporários são conferidos com o mestre.'};
  const valor = chave && mesa5e.atributosFinais(personagem.dados)?.[chave];
  if (!Number.isInteger(valor) || valor < 1 || valor > 30) return teste;
  return {...teste, modificador:Math.floor((valor-10)/2), explicacao:'O modificador deste teste usa o atributo da ficha. Outros bônus não são calculados automaticamente.'};
}

// Antes de rolar um pedido salvo, compare-o com a ficha atual. Se o bônus
// mudou, o cliente deve apresentar o novo valor e enviá-lo explicitamente na
// próxima tentativa; nunca confiar em um bônus diferente do calculado agora.
function verificarTesteSalvo(teste, personagem, modificadorConfirmado) {
  const atual = corrigirTeste(teste, personagem);
  const mudou = atual !== teste && atual.modificador !== teste.modificador;
  const confirmado = Number.isInteger(modificadorConfirmado) && modificadorConfirmado === atual?.modificador;
  return {teste: atual, mudou, exigeConfirmacao: mudou && !confirmado};
}
module.exports = {corrigirTeste, verificarTesteSalvo};
