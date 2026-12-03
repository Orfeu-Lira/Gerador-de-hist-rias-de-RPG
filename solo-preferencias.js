// Preferências de campanhas novas, guardadas junto aos recursos da campanha.
// Uma campanha anterior sem preferências continua usando sua premissa original.
const OPCOES = {
  experiencia: ['primeira vez', 'iniciante', 'experiente'],
  regras: ['nao', 'basico', 'sim'],
  guia: ['sim', 'nao'],
  dificuldade: ['acolhedora', 'equilibrada', 'desafiadora'],
  risco: ['baixo', 'moderado', 'alto'],
  narracao: ['breve', 'equilibrada', 'detalhada'],
  tema: ['exploracao', 'misterio', 'heroismo', 'amizade', 'politica']
};
const EVITAR = ['violencia', 'terror', 'crueldade', 'sexual'];
function validar(entrada) {
  if (entrada === undefined || entrada === null) return null;
  if (typeof entrada !== 'object' || Array.isArray(entrada)) throw new TypeError('Preferências inválidas.');
  const chaves = [...Object.keys(OPCOES), 'evitar'];
  if (Object.keys(entrada).some(chave => !chaves.includes(chave))) throw new TypeError('Preferências inválidas.');
  const resultado = {};
  for (const [chave, valores] of Object.entries(OPCOES)) {
    if (!valores.includes(entrada[chave])) throw new TypeError('Preferências inválidas.');
    resultado[chave] = entrada[chave];
  }
  if (!Array.isArray(entrada.evitar) || entrada.evitar.length > EVITAR.length || entrada.evitar.some(x => !EVITAR.includes(x))) {
    throw new TypeError('Preferências inválidas.');
  }
  resultado.evitar = [...new Set(entrada.evitar)];
  return resultado;
}
function instrucoes(preferencias) {
  if (!preferencias) return null;
  // Campos são enumerados pelo servidor, não texto livre enviado pelo cliente.
  const p = validar(preferencias);
  const estilo = {breve:'Use descrições breves.', equilibrada:'Use descrições equilibradas.', detalhada:'Use descrições detalhadas, sem tomar decisões pelo jogador.'};
  const evitar = {violencia:'violência gráfica ou intensa', terror:'terror e cenas assustadoras', crueldade:'crueldade', sexual:'conteúdo sexual'};
  return [
    `Tema preferido: ${p.tema}. Dificuldade desejada: ${p.dificuldade}; risco desejado: ${p.risco}.`,
    'Respeite os resultados e as regras aplicáveis; ofereça oportunidades coerentes de recuperação sem alterar resultados.',
    p.regras === 'nao' || p.experiencia !== 'experiente' || p.guia === 'sim'
      ? 'Ensine com explicações curtas ao apresentar regras e testes, sem decidir as ações do jogador.'
      : 'Não interrompa a narrativa com explicações de regras, a menos que o jogador peça.',
    estilo[p.narracao],
    p.evitar.length ? `Evite completamente os temas escolhidos pelo jogador: ${p.evitar.map(x => evitar[x]).join(', ')}.` : '',
    'Se uma ação ou regra necessária estiver ambígua, peça esclarecimento antes de resolver.',
    'Não revele antecipadamente segredos, soluções ou acontecimentos futuros da aventura.'
  ].filter(Boolean).join('\n');
}
// Versões anteriores concatenavam este bloco fixo na premissa. Quando o
// jogador salva preferências novas, ignore apenas o bloco gerado pelo app no
// prompt, sem alterar a premissa armazenada nem suprimir texto livre.
function premissaAtual(premissa, preferencias) {
  if (!preferencias) return premissa;
  const antigo = /\[Preferências de jogo: experiência=(?:primeira vez|iniciante|experiente); regras=(?:nao|basico|sim); tutorial=(?:sim|nao)\. (?:Apresente instruções curtas sobre ações, testes e escolhas durante a primeira cena\.|Não faça tutorial inicial, explique regras quando solicitado\.) Não controle as ações do personagem\.\]/g;
  return premissa.replace(antigo, '');
}
module.exports = { validar, instrucoes, premissaAtual };
