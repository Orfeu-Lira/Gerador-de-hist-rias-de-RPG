(function () {
  'use strict';
  let cena = null, tela = null;
  function criar(tag, texto='') {
    const el=document.createElement(tag);el.textContent=texto;return el;
  }
  function dados() {
    if(tela)return tela;
    const atalho=document.getElementById('discord-voz-atalho'), config=document.getElementById('discord-voz-config');
    if(!atalho||!config)return null;
    const a=criar('a','Voz no Discord ↗');
    a.className='discord-voz-link';a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';
    a.setAttribute('aria-label','Abrir voz no Discord, em outra aba ou no app');
    atalho.append(a);
    const titulo=criar('h3','Voz no Discord');
    const aviso=criar('p','Cole o link de um canal de voz ou um convite criado no próprio canal. Só os participantes da mesa veem o link. A chamada e as permissões ficam no Discord; o Mesa não liga o microfone.');
    aviso.className='discord-voz-instrucoes';aviso.id='discord-voz-instrucoes';
    const form=criar('form');form.className='formulario discord-voz-form';
    const label=criar('label','Link do canal ou convite');
    label.htmlFor='discord-voz-endereco';
    const campo=criar('input');campo.type='url';campo.inputMode='url';campo.autocomplete='off';campo.spellcheck=false;
    campo.id=label.htmlFor;campo.maxLength=180;campo.placeholder='https://discord.gg/…';
    campo.setAttribute('aria-describedby',aviso.id);
    const acoes=criar('div');acoes.className='discord-voz-acoes';
    const salvar=criar('button','Salvar link');salvar.type='submit';
    const remover=criar('button','Remover link');remover.type='button';remover.hidden=true;
    const status=criar('p');status.setAttribute('role','status');status.className='discord-voz-status';
    acoes.append(salvar,remover);form.append(label,campo,acoes,status);
    form.onsubmit=ev=>{ev.preventDefault();if(campo.value.trim())enviar(campo.value.trim());};
    remover.onclick=()=>enviar(null);
    config.append(titulo,aviso,form);
    tela={atalho,config,a,campo,salvar,remover,status};return tela;
  }
  function seguro(link) {
    if(typeof link!=='string')return null;
    return /^https:\/\/(?:discord\.gg\/[A-Za-z0-9_-]{2,32}|discord\.com\/channels\/[1-9][0-9]{16,19}\/[1-9][0-9]{16,19})$/.test(link)?link:null;
  }
  function atalhoAtualizar(d) {
    d.atalho.hidden=!cena.link;
    if(cena.link)d.a.href=cena.link;else d.a.removeAttribute('href');
    d.remover.hidden=!cena.link;
    d.salvar.disabled=cena.pendente;
    d.remover.disabled=cena.pendente;
    d.campo.readOnly=cena.pendente;
    d.campo.required=true;
  }
  function limpar() {
    cena=null;
    const d=dados();if(!d)return;
    d.atalho.hidden=true;d.config.hidden=true;d.a.removeAttribute('href');d.status.textContent='';d.campo.value='';
  }
  function mostrar({id,link,anfitriao,encerrada,salvar}) {
    const d=dados();if(!d)return;
    if(encerrada||id==null){limpar();return;}
    const novo=seguro(link);
    if(!cena||cena.id!==String(id)){
      cena={id:String(id),link:novo,salvar,pendente:false};
      d.campo.value=novo||'';d.status.textContent='';
    }else{
      if(!cena.pendente&&cena.link!==novo){
        if(d.campo.value===(cena.link||''))d.campo.value=novo||'';
        cena.link=novo;
      }
      cena.salvar=salvar;
    }
    d.config.hidden=!anfitriao;
    atalhoAtualizar(d);
  }
  async function enviar(link) {
    const d=dados(), atual=cena;
    if(!d||!atual||atual.pendente||d.config.hidden||typeof atual.salvar!=='function')return;
    atual.pendente=true;d.status.textContent='Salvando…';atalhoAtualizar(d);
    try{
      const r=await atual.salvar(link);
      if(cena!==atual)return;
      atual.link=seguro(r.link);d.campo.value=atual.link||'';d.status.textContent=atual.link?'Link de voz salvo.':'Link de voz removido.';
    }catch(e){if(cena===atual)d.status.textContent=e.message||'Não foi possível salvar o link de voz.';}
    finally{if(cena===atual){atual.pendente=false;atalhoAtualizar(d);}}
  }
  window.mesaDiscordVoz=Object.freeze({mostrar,limpar});
})();
