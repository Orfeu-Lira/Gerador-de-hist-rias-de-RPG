(() => {
  'use strict';
  const modules = window.MesaExtrasModules ??= {};
  const nom = {
    pessoas: {
      inicios: ['Ael','Bel','Cori','Dora','Eri','Fara','Ilo','Jas','Liora','Mire','Nai','Oru','Ravi','Sael','Thal','Una','Vai','Ziri'],
      finais: ['a','an','alha','ara','dan','el','essa','in','ira','io','lis','mir','na','or','ren','sai','um','vel']
    },
    locais: {
      inicios: ['Alto','Bosque','Cais','Campina','Colina','Enseada','Fenda','Farol','Jardim','Lago','Passo','Ponte','Porto','Praça','Refúgio','Torre','Vale'],
      finais: ['da Aurora','da Bruma','das Agulhas','das Cinzas','das Lanternas','das Pétalas','das Três Fontes','de Âmbar','de Vidro','do Eco','do Gelo','do Sino','dos Andorinhões','dos Cedros','dos Escrivães','dos Lírios']
    },
    faccoes: {
      inicios: ['Aliança','Assembleia','Círculo','Companhia','Conclave','Conselho','Coro','Corte','Guarda','Guilda','Irmandade','Liga','Ordem','Pacto','Vigília'],
      finais: ['da Bússola Partida','da Estrela Pálida','da Maré','da Porta Vazia','da Rosa de Ferro','das Sete Chaves','de Âmbar','do Fio de Prata','do Sol Poente','do Vento Norte','dos Mapas Velados','dos Sinos Azuis']
    }
  };
  const categorias = {
    relacoes: {
      titulo:'Relações de NPCs e facções', item:'relação', vazio:'Nenhuma relação registrada.',
      descricao:'Mapeie quem ajuda, enfrenta ou deve algo a quem.',
      campos:[
        {key:'origem',label:'NPC ou facção de origem',max:80,required:true},
        {key:'tipo',label:'Tipo de relação',max:65,required:true,placeholder:'Ex.: Aliança, dívida ou rivalidade'},
        {key:'destino',label:'NPC ou facção de destino',max:80,required:true},
        {key:'descricao',label:'Detalhes da relação',max:400,multiline:true}
      ],
      nome:r=>r.origem+' → '+r.destino, detalhes:r=>[r.tipo,r.descricao]
    },
    eventos: {
      titulo:'Linha do tempo do mundo', item:'evento', vazio:'Nenhum evento registrado.',
      descricao:'Use o calendário do seu mundo. A posição numérica, do menor pro maior, define a ordem.',
      campos:[
        {key:'titulo',label:'Nome do evento',max:100,required:true},
        {key:'data',label:'Data ou período',max:75,required:true,placeholder:'Ex.: 3º ciclo da lua rubra'},
        {key:'ordem',label:'Posição na linha do tempo',number:true,required:true,placeholder:'Ex.: 10, 20, 30'},
        {key:'descricao',label:'O que aconteceu?',max:400,multiline:true}
      ],
      nome:r=>r.titulo, detalhes:r=>['Posição '+r.ordem+' · '+r.data,r.descricao]
    },
    locais: {
      titulo:'Índice de locais', item:'local', vazio:'Nenhum local registrado.',
      descricao:'Encontre lugares por nome, descrição ou etiqueta.',
      campos:[
        {key:'nome',label:'Nome do local',max:100,required:true},
        {key:'etiquetas',label:'Etiquetas (separe por vírgulas)',max:150,placeholder:'Ex.: capital, ruínas, litoral'},
        {key:'descricao',label:'Resumo do local',max:400,multiline:true}
      ],
      nome:r=>r.nome, detalhes:r=>[r.etiquetas?'Etiquetas: '+r.etiquetas:'',r.descricao]
    }
  };
  const dobrar = valor => String(valor??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
  function el(tag, text, cls) {
    const e=document.createElement(tag);
    if(text)e.textContent=text;
    if(cls)e.className=cls;
    return e;
  }
  function campo(form,cid,def) {
    const id=cid+'-'+def.key;
    const label=el('label',def.label);label.htmlFor=id;
    const e=el(def.multiline?'textarea':'input');
    e.id=id;
    if(def.multiline)e.rows=2;
    if(def.number){e.type='number';e.min='-999999';e.max='999999';e.step='1';}
    else e.maxLength=def.max;
    if(def.placeholder)e.placeholder=def.placeholder;
    if(def.required)e.required=true;
    const grupo=el('div');grupo.append(label,e);form.append(grupo);
    return e;
  }
  function cartao(root,id,titulo,descricao) {
    const s=el('section','','mx-card');s.setAttribute('aria-labelledby',id);
    const h=el('h3',titulo);h.id=id;
    s.append(h,el('p',descricao,'mx-muted'));root.append(s);
    return s;
  }
  function registro(root,chave,storage) {
    const def=categorias[chave],id='mx-bastidores-'+chave;
    const container=cartao(root,id,def.titulo,def.descricao);
    const dados=()=>storage.atual[chave];
    const form=el('form','','mx-card'),inputs={};
    const estado=el('p','','mx-muted');estado.setAttribute('role','status');
    const lista=el(chave==='eventos'?'ol':'ul','','mx-list');lista.setAttribute('aria-label',def.titulo);
    let busca=null,editando=null;
    if(chave==='locais'){
      busca=campo(container,id,{key:'busca',label:'Buscar local',max:100,placeholder:'Nome, descrição ou etiqueta'});
      busca.type='search';busca.addEventListener('input',()=>render());
    }
    for(const d of def.campos)inputs[d.key]=campo(form,id,d);
    const controles=el('div','','mx-row');
    const gravar=el('button','Adicionar '+def.item,'principal');gravar.type='submit';
    const cancelar=el('button','Cancelar edição');cancelar.type='button';cancelar.hidden=true;
    const primeiro=inputs[def.campos[0].key];
    controles.append(gravar,cancelar);form.append(controles);container.append(lista,form,estado);

    function forma(idn=null,r=null) {
      editando=idn;
      for(const [k,input] of Object.entries(inputs))input.value=r?.[k]??'';
      gravar.textContent=idn?'Salvar alteração':'Adicionar '+def.item;
      cancelar.hidden=!idn;
    }
    function render() {
      lista.replaceChildren();
      let registros=[...dados()];
      if(busca?.value.trim()){
        const termos=dobrar(busca.value.trim()).split(/\s+/);
        registros=registros.filter(r=>{
          const texto=dobrar([r.nome,r.etiquetas,r.descricao].join(' '));
          return termos.every(t=>texto.includes(t));
        });
      }
      if(chave==='eventos')registros.sort((a,b)=>a.ordem-b.ordem);
      if(!registros.length)lista.append(el('li',dados().length?'Nenhum local corresponde à busca.':def.vazio,'mx-muted'));
      for(const r of registros){
        const item=el('li','','mx-card');
        item.append(el('strong',def.nome(r)));
        for(const t of def.detalhes(r).filter(Boolean))item.append(el('p',t,'mx-muted'));
        const botoes=el('div','','mx-row'),editar=el('button','Editar'),remover=el('button','Remover');
        editar.type='button';remover.type='button';
        editar.setAttribute('aria-label','Editar: '+def.nome(r));
        remover.setAttribute('aria-label','Remover: '+def.nome(r));
        editar.addEventListener('click',()=>{forma(r.id,r);estado.textContent='Editando: '+def.nome(r);primeiro.focus();});
        remover.addEventListener('click',()=>{
          if(!window.confirm('Remover '+def.item+': '+def.nome(r)+'?'))return;
          const persistiu=storage.escrever(chave,dados().filter(x=>x.id!==r.id));
          if(editando===r.id)forma();
          render();estado.textContent=persistiu?'Registro removido.':'Removido apenas nesta visita: o navegador não salvou a alteração.';primeiro.focus();
        });
        botoes.append(editar,remover);item.append(botoes);lista.append(item);
      }
    }
    cancelar.addEventListener('click',()=>{forma();estado.textContent='Edição cancelada.';primeiro.focus();});
    form.addEventListener('submit',ev=>{
      ev.preventDefault();const registro={};
      for(const d of def.campos){
        const input=inputs[d.key],valor=input.value.trim();
        if((!valor&&d.required)||(d.number&&(!Number.isInteger(Number(valor))||Math.abs(Number(valor))>999999))){
          estado.textContent='Preencha corretamente: '+d.label+'.';input.focus();return;
        }
        registro[d.key]=d.number?Number(valor):valor.slice(0,d.max);
      }
      const alterando=Boolean(editando);
      if(!alterando&&dados().length>=150){estado.textContent='Limite de 150 registros. Remova um para adicionar outro.';return;}
      registro.id=editando||globalThis.crypto.randomUUID();
      const novos=alterando?dados().map(r=>r.id===editando?registro:r):[...dados(),registro];
      const persistiu=storage.escrever(chave,novos);
      if(busca?.value)busca.value='';
      forma();render();estado.textContent=persistiu?(alterando?'Alteração salva neste navegador.':'Registro salvo neste navegador.'):'Guardado apenas nesta visita: o navegador não salvou o registro.';primeiro.focus();
    });
    render();
  }
  function gerador(root) {
    const s=cartao(root,'mx-bastidores-nomes','Gerador de nomes','Ideias fictícias pra povoar seu cenário. Não usa IA nem envia dados.');
    const label=el('label','Estilo do nome');label.htmlFor='mx-bastidores-estilo';
    const estilo=el('select');estilo.id=label.htmlFor;
    for(const [k,t] of [['pessoas','Pessoas'],['locais','Locais'],['faccoes','Facções']]){
      const o=el('option',t);o.value=k;estilo.append(o);
    }
    const gerar=el('button','Gerar nomes','principal');gerar.type='button';
    const opcoes=el('ul','','mx-list');opcoes.setAttribute('aria-label','Nomes gerados');
    const status=el('p','','mx-muted');status.setAttribute('role','status');
    const pick=a=>a[Math.floor(Math.random()*a.length)];
    gerar.addEventListener('click',()=>{
      const qual=estilo.value||'pessoas',base=nom[qual],todos=base.inicios.flatMap(x=>base.finais.map(y=>x+(qual==='pessoas'?'':' ')+y));
      const nomes=[];
      for(let i=0;i<5;i++){
        const nome=pick(todos);nomes.push(nome);todos.splice(todos.indexOf(nome),1);
      }
      opcoes.replaceChildren(...nomes.map(n=>el('li',n)));status.textContent='Cinco nomes gerados.';
    });
    const linha=el('div','','mx-row');linha.append(estilo,gerar);s.append(label,linha,opcoes,status);
  }
  modules.bastidores=(root,{load,save})=>{
    const fallback={relacoes:[],eventos:[],locais:[]},salvo=load(fallback);
    const store={
      atual:{...fallback,...Object.fromEntries(Object.keys(fallback).filter(k=>Array.isArray(salvo?.[k])).map(k=>[k,salvo[k].filter(r=>r&&typeof r.id==='string').slice(0,150)]))},
      escrever(k,registros){
        const novo={...this.atual,[k]:registros};
        this.atual=novo;
        try{return save(novo)!==false;}catch{return false;}
      }
    };
    const grade=el('div','','mx-grid');
    root.append(el('p','Registros privados, salvos somente neste navegador. Não são compartilhados nem sincronizados.','mx-muted'),grade);
    for(const k of Object.keys(categorias))registro(grade,k,store);
    gerador(grade);
  };
})();
