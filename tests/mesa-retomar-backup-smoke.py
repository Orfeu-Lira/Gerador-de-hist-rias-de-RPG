"""Smoke responsivo com API simulada; não grava campanhas ou registros de produção."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

HOST='https://mesa-retomar.test'
PUBLIC=Path(__file__).resolve().parents[1]/'public'
PAUTA='Conversar com a guardiã'
OUTRA='Ideia local que não pode sumir'


def executar(browser, width):
    ctx=browser.new_context(viewport={'width':width,'height':820},is_mobile=width<800,has_touch=width<800,
                            reduced_motion='reduce',service_workers='block',accept_downloads=True)
    ctx.add_init_script("localStorage.setItem('mesa-aviso-privacidade-v1','1')")
    p=ctx.new_page()
    p.set_default_timeout(7000)
    erros,mutacoes=[],[]
    email='primeira@example.test'
    p.on('pageerror',lambda e:erros.append(str(e)))
    solo={'id':12,'titulo':'A Cripta','turno_atual':2,'atualizado_em':'2026-12-01T02:00:00Z'}
    online={'id':'8','titulo':'Mesa dos Corvos','estado':'ativo','modo_mestre':'humano','encerrada':False}
    def servir(route):
        url=urlsplit(route.request.url)
        path=url.path
        if not route.request.url.startswith(HOST+'/'):
            return route.abort()
        if path=='/config.js':
            return route.fulfill(content_type='application/javascript',body='window.MESA_CONFIG={apiBaseUrl:location.origin};')
        if path.startswith('/api/'):
            if route.request.method!='GET': mutacoes.append(path)
            data={
                '/api/eu':{'logado':True,'nome':'Jogador','email':email,'perfilSessao':email,'papel':'usuario'},
                '/api/publico/informacoes':{'avisos':[],'conteudos':[],'config':{}},
                '/api/comunidade/notificacoes':{'avisos':[]},
                '/api/solo/campanhas':[solo,{'id':13,'titulo':'Solo finalizado','encerrada':True}] if 'encerradas' not in url.query else [],
                '/api/solo/campanhas/12':{'campanha':solo,'mensagens':[{'papel':'mestre','tipo':'narracao','texto':'O portão range.','numero':1}]},
                '/api/comunidade/campanhas':[online,dict(online,id='9',titulo='Convite não aceito',estado='convidado')],
                '/api/comunidade/campanhas/8':dict(online,modoMestre='humano',modoRecursos='padrao',minha=False,membros=[],eventos=[],grupo=[],
                                                 compartilhar=False,encerrada=False,conversa=[]),
            }.get(path,[])
            return route.fulfill(json=data)
        f=PUBLIC/(path.lstrip('/') or 'index.html')
        return route.fulfill(path=f) if f.is_file() else route.fulfill(status=404)

    def checar_largura(scope):
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), p.url
        for b in scope.get_by_role('button').all():
            if b.is_visible():
                x=b.bounding_box()
                assert x['x']>=-1 and x['x']+x['width']<=width+1 and x['height']>=43.9,(b.inner_text(),x)

    def area(k):
        p.locator(f'[data-mx-area={k}]').click()
    def assunto(t):
        p.get_by_label('Assunto da pauta').fill(t)
        p.get_by_role('button',name='Adicionar à pauta',exact=True).click()
        expect(p.get_by_text(t,exact=True)).to_be_visible()
    def arquivo(v):
        p.locator('#mx-backup-arquivo').set_input_files({'name':'mesa.json','mimeType':'application/json','buffer':v})

    p.route('**/*',servir)
    p.goto(HOST)
    painel=p.locator('#mesa-retomar')
    continuar=painel.get_by_role('button',name='Continuar Solo: A Cripta')
    expect(continuar).to_be_visible()
    abrir=painel.get_by_role('button',name='Abrir mesa: Mesa dos Corvos')
    expect(abrir).to_be_visible()
    assert not painel.get_by_text('Convite não aceito').count()
    assert not painel.get_by_text('Solo finalizado').count()
    checar_largura(painel)
    continuar.click()
    expect(p.locator('#solo-jogo-titulo')).to_have_text('A Cripta')
    expect(p.locator('#solo-jogo')).to_be_visible()
    p.go_back()
    abrir.click()
    expect(p.locator('#campanha-sala-titulo')).to_have_text('Mesa dos Corvos')
    expect(p.locator('#campanha-sala')).to_be_visible()

    p.goto(HOST+'/?tela=extras&area=ritmo')
    assunto(PAUTA)
    area('backup')
    expect(p.get_by_role('heading',name='Cópia de segurança das ferramentas')).to_be_visible()
    checar_largura(p.locator('#v-extras'))
    with p.expect_download() as info:
        p.get_by_role('button',name='Baixar cópia').click()
    d=info.value
    conteudo=Path(d.path()).read_bytes()
    pacote=json.loads(conteudo)
    assert pacote['areas']['ritmo']['pauta'][0]['texto']==PAUTA and email.encode() not in conteudo
    arquivo(b'{"versao":0}')
    expect(p.get_by_text('Formato ou versão de backup incompatível.')).to_be_visible()
    arquivo(conteudo)
    expect(p.get_by_text('Nenhum dado foi alterado.',exact=False)).to_be_visible()
    choice=p.get_by_role('checkbox',name='Ritmo da sessão',exact=False)
    expect(choice).not_to_be_checked()
    area('ritmo')
    assunto(OUTRA)
    area('backup')
    arquivo(conteudo)
    choice.check()
    p.once('dialog',lambda d:d.dismiss())
    p.get_by_role('button',name='Restaurar áreas selecionadas').click()
    area('ritmo')
    expect(p.get_by_text(OUTRA,exact=True)).to_be_visible()

    email='segunda@example.test'
    p.goto(HOST+'/?tela=extras&area=backup')
    expect(p.get_by_role('heading',name='Cópia de segurança das ferramentas')).to_be_visible()
    arquivo(conteudo)
    expect(choice).to_be_checked()
    p.get_by_role('button',name='Restaurar áreas selecionadas').click()
    expect(p.get_by_text('Restauração concluída.',exact=False)).to_be_visible()
    area('ritmo')
    expect(p.get_by_text(PAUTA,exact=True)).to_be_visible()
    expect(p.get_by_text(OUTRA,exact=True)).not_to_be_visible()
    p.reload()
    area('ritmo')
    expect(p.get_by_text(PAUTA,exact=True)).to_be_visible()
    assert not mutacoes and not erros,(mutacoes,erros)
    print(f'OK {width}px: retomar Solo e online, exportar, recusar substituição e restaurar',flush=True)
    ctx.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
        for width in (320,390,1280):
            executar(browser,width)
        browser.close()
