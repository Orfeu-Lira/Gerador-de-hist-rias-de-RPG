// Recomendações locais, sem depender da IA e sem alterar escolhas do jogador.
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.MesaSoloRecomendacoes = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const mundos = {
    fantasia: 'Fantasia épica',
    ficcao: 'Ficção científica',
    investigacao: 'Investigação',
    terror: 'Terror',
    dnd: 'D&D clássico'
  };
  const porInteresse = {
    exploracao: 'Fantasia épica',
    misterio: 'Investigação',
    heroismo: 'Fantasia épica',
    amizade: 'Fantasia épica',
    politica: 'Fantasia épica'
  };
  function sugerir({mundo = 'indeciso', tema = 'exploracao', evitar = []} = {}) {
    const pediuTerror = mundo === 'terror';
    const evitaTerror = Array.isArray(evitar) && evitar.includes('terror');
    // A instrução atual do narrador evita terror integralmente ao marcar esta
    // opção. Sugira investigação para não gerar sinais contraditórios.
    const conflito = pediuTerror && evitaTerror;
    const genero = conflito ? 'Investigação' : mundos[mundo] || porInteresse[tema] || 'Fantasia épica';
    const dnd = genero === 'D&D clássico';
    return {
      genero,
      sistema: dnd
        ? 'D&D 2024, com ficha e apoio parcial às regras. Algumas regras ainda precisam ser conferidas; a opção sem mana é mais próxima do padrão de D&D.'
        : 'Regras narrativas do Mesa, com testes de dados e uma ficha narrativa quando desejada. Algumas regras ainda precisam ser conferidas.',
      motivo: conflito
        ? 'Você escolheu evitar terror intenso. Sugerimos investigação para manter um clima de mistério; você pode mudar suas escolhas.'
        : mundo === 'indeciso'
          ? 'Esta sugestão considera o que você gostaria de encontrar na aventura.'
          : 'Esta sugestão considera o mundo que você escolheu.'
    };
  }
  return {sugerir};
});
