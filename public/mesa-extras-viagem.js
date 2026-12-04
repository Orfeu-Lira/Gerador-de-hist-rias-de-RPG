/* Planejamento manual de viagem. Nenhum cálculo altera fichas ou a campanha. */
(function (init) {
  if (typeof module === 'object' && module.exports) module.exports = init();
  else (window.MesaExtrasModules ??= {}).viagem = init().mount;
})(() => {
  'use strict';
  const format = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  const formata = valor => valor > 0 && valor < 0.01 ? 'menos de 0,01' : format.format(valor);
  const CONSOLIDADO = [
    ['cobre', 'Cobre'], ['prata', 'Prata'], ['ouro', 'Ouro'], ['platina', 'Platina']
  ];
  const MAX_ETAPAS = 30;
  function numero(value, min, max, inteiro = false) {
    if ((typeof value !== 'number' && typeof value !== 'string') || !String(value).trim()
        || (typeof value === 'string' && !/^\d+(?:[.,]\d+)?$/.test(value.trim()))) return null;
    const n = Number(String(value).trim().replace(',', '.'));
    return Number.isFinite(n) && n >= min && n <= max && (!inteiro || Number.isInteger(n)) ? n : null;
  }
  const texto = (v, lim) => typeof v === 'string' ? v.trim().slice(0, lim) : '';
  function dados(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const nome = (s.roster && typeof s.roster === 'string') ? s.roster.slice(0, 700) : '';
    const etapas = Array.isArray(s.etapas) ? s.etapas.slice(0, MAX_ETAPAS)
      .map(e => ({ nome: texto(e?.nome, 60), distancia: numero(e?.distancia, 0.01, 100000) }))
      .filter(e => e.nome && e.distancia !== null) : [];
    return {
      etapas, ritmo: numero(s.ritmo, 0.1, 500) ?? 4, jornada: numero(s.jornada, 1, 24) ?? 8,
      pessoas: numero(s.pessoas, 1, 100, true) ?? 4, dias: numero(s.dias, 0.25, 365) ?? 3,
      comida: numero(s.comida, 0, 50) ?? 1, agua: numero(s.agua, 0, 100) ?? 2,
      roster: nome, vigilia: numero(s.vigilia, 0.25, 24) ?? 8, turno: numero(s.turno, 5, 1440, true) ?? 120,
      saquePessoas: numero(s.saquePessoas, 1, 100, true) ?? 4,
      moedas: Object.fromEntries(CONSOLIDADO.map(([k]) => [k, numero(s.moedas?.[k], 0, 1000000000, true) ?? 0]))
    };
  }
  function rota(etapas, ritmo, jornada) {
    const km = etapas.reduce((n, e) => n + e.distancia, 0);
    const horas = km / ritmo;
    return { km, horas, dias: horas / jornada };
  }
  function provisoes(pessoas, dias, comida, agua) {
    return {
      comidaTotal: pessoas * dias * comida, aguaTotal: pessoas * dias * agua,
      comidaPessoa: dias * comida, aguaPessoa: dias * agua
    };
  }
  function nomes(raw) {
    const visto = new Set();
    return raw.split(/[\n,]+/).map(x => texto(x, 45)).filter(nome => {
      const key = nome.toLocaleLowerCase('pt-BR');
      if (!key || visto.has(key)) return false;
      visto.add(key);
      return true;
    });
  }
  function escala(roster, horas, turno) {
    const lista = nomes(roster);
    if (!lista.length || lista.length > 20) return null;
    const fim = Math.round(horas * 60);
    return Array.from({ length: Math.ceil(fim / turno) }, (_, i) => ({
      nome: lista[i % lista.length], desde: i * turno, ate: Math.min((i + 1) * turno, fim)
    }));
  }
  function repartir(moedas, pessoas) {
    return Object.fromEntries(CONSOLIDADO.map(([k]) => [
      k, { cada: Math.floor(moedas[k] / pessoas), resto: moedas[k] % pessoas }
    ]));
  }
  function tempo(min) {
    const h = Math.floor(min / 60), m = min % 60;
    return (h ? h + 'h' : '') + (m ? (h ? ' ' : '') + m + 'min' : (h ? '' : '0min'));
  }

  function mount(root, { load, save }) {
    const d = root.ownerDocument;
    let storage;
    try { storage = load({}); } catch { storage = {}; }
    let s = dados(storage);
    const area = add(root, 'div', '', 'mx-grid');
    const status = add(root, 'p', '', 'mx-muted');
    status.setAttribute('role', 'status');
    function add(p, tag, text, classe) {
      const n = d.createElement(tag);
      if (classe) n.className = classe;
      if (text) n.textContent = text;
      p.append(n);
      return n;
    }
    function persist() {
      try {
        if (save(s) === false) status.textContent = 'Não foi possível salvar neste navegador. Os valores seguem visíveis até fechar a ferramenta.';
        else status.textContent = '';
      } catch {
        status.textContent = 'Não foi possível salvar neste navegador. Os valores seguem visíveis até fechar a ferramenta.';
      }
    }
    function card(titulo, descricao) {
      const article = add(area, 'article', '', 'mx-card');
      add(article, 'h3', titulo);
      add(article, 'p', descricao, 'mx-muted');
      return article;
    }
    function botao(p, titulo, fn, principal = false) {
      const b = add(p, 'button', titulo, principal ? 'principal' : '');
      b.type = 'button';
      if (fn) b.addEventListener('click', fn);
      return b;
    }
    function campo(p, rotulo, value, opts = {}) {
      const l = add(p, 'label', '');
      add(l, 'span', rotulo);
      const input = add(l, opts.area ? 'textarea' : 'input', '');
      input.value = value;
      if (opts.area) input.rows = opts.rows ?? 3;
      else input.type = opts.n ? 'number' : 'text';
      if (opts.n) {
        input.min = opts.min; input.max = opts.max;
        input.step = opts.i ? '1' : 'any';
        input.inputMode = opts.i ? 'numeric' : 'decimal';
      }
      if (opts.maxLength) input.maxLength = opts.maxLength;
      if (opts.obrigatorio) input.required = true;
      return input;
    }
    function valor(inpt, min, max, inteiro = false) {
      const n = numero(inpt.value, min, max, inteiro);
      inpt.setCustomValidity(n === null ? `Informe um valor ${inteiro ? 'inteiro ' : ''}de ${format.format(min)} a ${format.format(max)}.` : '');
      return n;
    }
    function vincular(inpt, min, max, inteiro, ler, gravar, atualizar) {
      inpt.addEventListener('input', () => {
        const n = valor(inpt, min, max, inteiro);
        if (n === null) return;
        gravar(n); persist(); atualizar();
      });
      inpt.addEventListener('change', () => {
        if (valor(inpt, min, max, inteiro) === null) {
          inpt.value = ler(); inpt.setCustomValidity('');
          status.textContent = 'Valor inválido. Mantive o último valor aceito.';
        }
      });
    }

    const viagem = card('Roteiro de viagem', 'Monte as etapas e estime o tempo a partir do ritmo e das horas de marcha do seu grupo.');
    const ajustes = add(viagem, 'div', '', 'mx-row');
    const ritmo = campo(ajustes, 'Ritmo (km/h)', s.ritmo, { n: true, min: 0.1, max: 500 });
    const jornada = campo(ajustes, 'Marcha por dia (h)', s.jornada, { n: true, min: 1, max: 24 });
    const form = add(viagem, 'form');
    const campos = add(form, 'div', '', 'mx-row');
    const nomeEtapa = campo(campos, 'Nome da etapa', '', { maxLength: 60, obrigatorio: true });
    const distanciaEtapa = campo(campos, 'Distância (km)', '', { n: true, min: 0.01, max: 100000, obrigatorio: true });
    const acoes = add(form, 'div', '', 'mx-row');
    const gravarEtapa = botao(acoes, 'Adicionar etapa', null, true);
    gravarEtapa.type = 'submit';
    const cancelar = botao(acoes, 'Cancelar edição', limparEdicao);
    const resumo = add(viagem, 'p');
    resumo.setAttribute('aria-live', 'polite');
    const lista = add(viagem, 'ol', '', 'mx-list');
    let editando = null;
    function limparEdicao() {
      editando = null; form.reset(); nomeEtapa.setCustomValidity(''); distanciaEtapa.setCustomValidity('');
      cancelar.hidden = true; gravarEtapa.textContent = 'Adicionar etapa';
      gravarEtapa.disabled = s.etapas.length >= MAX_ETAPAS;
    }
    function exibirRota() {
      lista.replaceChildren();
      const r = rota(s.etapas, s.ritmo, s.jornada);
      resumo.textContent = s.etapas.length
        ? `Total: ${formata(r.km)} km · ${formata(r.horas)} h em marcha · ${formata(r.dias)} dia(s) de viagem. Sem contar paradas extras.${s.etapas.length >= MAX_ETAPAS ? ' Limite de 30 etapas.' : ''}`
        : 'Nenhuma etapa no roteiro.';
      s.etapas.forEach((e, i) => {
        const li = add(lista, 'li');
        add(li, 'p', `${e.nome} · ${formata(e.distancia)} km · ${formata(e.distancia / s.ritmo)} h`);
        const row = add(li, 'div', '', 'mx-row');
        const editar = botao(row, 'Editar', () => {
          editando = i; nomeEtapa.value = e.nome; distanciaEtapa.value = e.distancia;
          nomeEtapa.setCustomValidity(''); distanciaEtapa.setCustomValidity(''); cancelar.hidden = false;
          gravarEtapa.textContent = 'Salvar etapa'; gravarEtapa.disabled = false; nomeEtapa.focus();
        });
        editar.setAttribute('aria-label', 'Editar etapa ' + e.nome);
        const remover = botao(row, 'Remover', () => {
          s.etapas.splice(i, 1); limparEdicao(); persist(); exibirRota(); nomeEtapa.focus();
        });
        remover.setAttribute('aria-label', 'Remover etapa ' + e.nome);
      });
    }
    nomeEtapa.addEventListener('input', () => nomeEtapa.setCustomValidity(''));
    distanciaEtapa.addEventListener('input', () => distanciaEtapa.setCustomValidity(''));
    form.addEventListener('submit', ev => {
      ev.preventDefault();
      const nome = texto(nomeEtapa.value, 60);
      nomeEtapa.setCustomValidity(nome ? '' : 'Informe um nome para a etapa.');
      const distancia = valor(distanciaEtapa, 0.01, 100000);
      if (!form.reportValidity() || !nome || distancia === null) return;
      const etapa = { nome, distancia };
      if (editando !== null) s.etapas[editando] = etapa;
      else if (s.etapas.length < MAX_ETAPAS) s.etapas.push(etapa);
      limparEdicao(); persist(); exibirRota(); nomeEtapa.focus();
    });
    vincular(ritmo, 0.1, 500, false, () => s.ritmo, n => s.ritmo = n, exibirRota);
    vincular(jornada, 1, 24, false, () => s.jornada, n => s.jornada = n, exibirRota);
    limparEdicao(); exibirRota();

    const suprimentos = card('Provisões do grupo', 'Informe o consumo que faz sentido para sua mesa. O Mesa não aplica regras automáticas.');
    const rowSup = add(suprimentos, 'div', '', 'mx-row');
    const sup = [
      ['pessoas', 'Pessoas', 1, 100, true],
      ['dias', 'Dias', 0.25, 365, false],
      ['comida', 'Porções por pessoa/dia', 0, 50, false],
      ['agua', 'Litros por pessoa/dia', 0, 100, false]
    ];
    const resultadoSup = add(suprimentos, 'p');
    resultadoSup.setAttribute('aria-live', 'polite');
    function exibirSup() {
      const p = provisoes(s.pessoas, s.dias, s.comida, s.agua);
      resultadoSup.textContent = `Grupo: ${formata(p.comidaTotal)} porções e ${formata(p.aguaTotal)} L. Por pessoa: ${formata(p.comidaPessoa)} porções e ${formata(p.aguaPessoa)} L no total.`;
    }
    sup.forEach(([k, titulo, min, max, i]) => {
      const f = campo(rowSup, titulo, s[k], { n: true, min, max, i });
      vincular(f, min, max, i, () => s[k], n => s[k] = n, exibirSup);
    });
    exibirSup();

    const guarda = card('Escala de vigília', 'Organize os plantões do acampamento. Os horários são relativos ao início da vigília, não ao relógio.');
    const roster = campo(guarda, 'Personagens (um por linha ou separados por vírgula)', s.roster, { area: true, maxLength: 700 });
    const rowGuarda = add(guarda, 'div', '', 'mx-row');
    const vigilia = campo(rowGuarda, 'Duração da vigília (h)', s.vigilia, { n: true, min: 0.25, max: 24 });
    const turno = campo(rowGuarda, 'Duração do plantão (min)', s.turno, { n: true, i: true, min: 5, max: 1440 });
    const aviso = add(guarda, 'p', '', 'mx-muted');
    aviso.setAttribute('aria-live', 'polite');
    const escalaList = add(guarda, 'ol', '', 'mx-list');
    function exibirEscala() {
      escalaList.replaceChildren();
      const g = escala(s.roster, s.vigilia, s.turno);
      if (!g) {
        aviso.textContent = nomes(s.roster).length > 20 ? 'Reduza a lista para no máximo 20 personagens.' : 'Adicione os personagens para montar a escala.';
        return;
      }
      aviso.textContent = `${g.length} plantão(ões), em rodízio pela ordem da lista.`;
      for (const p of g) add(escalaList, 'li', `${p.nome}: +${tempo(p.desde)} até +${tempo(p.ate)}`);
    }
    roster.addEventListener('input', () => { s.roster = roster.value.slice(0, 700); persist(); exibirEscala(); });
    vincular(vigilia, 0.25, 24, false, () => s.vigilia, n => s.vigilia = n, exibirEscala);
    vincular(turno, 5, 1440, true, () => s.turno, n => s.turno = n, exibirEscala);
    exibirEscala();

    const saque = card('Divisão de saque', 'Divida as moedas por igual. A sobra aparece por moeda, sem conversão nem alteração nas fichas.');
    const rowSaque = add(saque, 'div', '', 'mx-row');
    const q = campo(rowSaque, 'Pessoas na divisão', s.saquePessoas, { n: true, min: 1, max: 100, i: true });
    const saldo = add(saque, 'ul', '', 'mx-list');
    saldo.setAttribute('aria-live', 'polite');
    function exibirSaque() {
      saldo.replaceChildren();
      const repartido = repartir(s.moedas, s.saquePessoas);
      CONSOLIDADO.forEach(([k, titulo]) => {
        if (s.moedas[k] <= 0) return;
        const { cada, resto } = repartido[k];
        add(saldo, 'li', `${titulo}: ${formata(cada)} por pessoa · sobra ${formata(resto)}`);
      });
      if (!saldo.children.length) add(saldo, 'li', 'Informe as moedas para dividir.');
    }
    vincular(q, 1, 100, true, () => s.saquePessoas, n => s.saquePessoas = n, exibirSaque);
    CONSOLIDADO.forEach(([k, titulo]) => {
      const f = campo(rowSaque, 'Moedas de ' + titulo.toLocaleLowerCase('pt-BR'), s.moedas[k], { n: true, min: 0, max: 1000000000, i: true });
      vincular(f, 0, 1000000000, true, () => s.moedas[k], n => s.moedas[k] = n, exibirSaque);
    });
    exibirSaque();
  }
  return { mount, numero, dados, rota, provisoes, nomes, escala, repartir, tempo };
});
