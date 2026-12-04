"""Busca e navegação em conta fictícia; somente a busca envia POST, sem alterar dados."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

HOST='https://mesa-busca.test'
PUBLIC=Path(__file__).resolve().parents[1]/'public'


def testar(browser,w):
    c=browser.new_context(viewport={'width':w,'height':820},is_mobile=w<800,has_touch=w<800,
                          service_workers='block',reduced_motion='reduce')
    c.add_init_script("localStorage.setItem('mesa-aviso-privacidade-v1','1')")
    p=c.new_page()
    p.set_default_timeout(7000)
    erros,consultas,abertos=[],[],[]
    p.on('pageerror',lambda e:erros.append(str(e)))
    solo={'id':'12','titulo':'Cripta Solo','turno_atual':2,'atualizado_em':'2026-12-01T02:00:00Z'}
    mesa={'id':'8','titulo':'Cripta em mesa','estado':'ativo','modo_mestre':'humano','encerrada':False}
    historia={'id':'42','conteudo':{'titulo':'Cripta salva','gancho':'O portão da cripta.'}}
    ficha={'id':'33','nome':'Cripta personagem','dados':{'nome':'Cripta personagem','cenario':'Fantasia épica','classe':'Mago','nivel':1}}
    itens=[{'tipo':k,'id':id,'titulo':t,'encerrada':False} for k,id,t in [
        ('solo','12',solo['titulo']),('mesa','8',mesa['titulo']),('ficha','33',ficha['nome']),('historia','42',historia['conteudo']['titulo'])]]
    def servir(route):
        u=urlsplit(route.request.url)
        path=u.path
        if not route.request.url.startswith(HOST+'/'):return route.abort()
        if path=='/config.js':
            return route.fulfill(content_type='application/javascript',body='window.MESA_CONFIG={apiBaseUrl:location.origin};')
        if path.startswith('/api/'):
            if route.request.method!='GET':
                assert path=='/api/biblioteca/busca' and route.request.method=='POST' and not u.query
                corpo=json.loads(route.request.post_data)
                consultas.append(corpo)
                out=[r for r in itens if corpo['q']=='cripta' and (corpo['tipo']=='tudo' or corpo['tipo']==r['tipo'])]
                return route.fulfill(json={'itens':out})
            if (path,u.query) in [('/api/personagens','abrir=33'),('/api/aventuras','abrir=42')] or path in ['/api/solo/campanhas/12','/api/comunidade/campanhas/8']:
                abertos.append(path)
            data={
                '/api/eu':{'logado':True,'nome':'Orfeu','email':'teste@example.test','perfilSessao':'sessao','papel':'usuario'},
                '/api/publico/informacoes':{'avisos':[],'conteudos':[],'config':{}},
                '/api/comunidade/notificacoes':{'avisos':[]},
                '/api/solo/campanhas':[], '/api/comunidade/campanhas':[],
                '/api/solo/campanhas/12':{'campanha':solo,'mensagens':[{'papel':'mestre','tipo':'narracao','texto':'O portão range.','numero':1}]},
                '/api/comunidade/campanhas/8':dict(mesa,modoMestre='humano',modoRecursos='padrao',minha=False,membros=[],eventos=[],grupo=[],compartilhar=False,conversa=[]),
                '/api/aventuras':[historia] if u.query=='abrir=42' else [],
                '/api/personagens':[ficha] if u.query=='abrir=33' else [],
            }.get(path,[])
            return route.fulfill(json=data)
        f=PUBLIC/(path.lstrip('/') or 'index.html')
        return route.fulfill(path=f) if f.is_file() else route.fulfill(status=404)
    p.route('**/*',servir)
    p.goto(HOST)
    caixa=p.locator('#mesa-busca')
    def busca(tipo='tudo',termo='cripta'):
        if not caixa.evaluate('(e)=>e.open'):caixa.locator('summary').click()
        caixa.get_by_label('Nome ou parte do nome').fill(termo)
        caixa.get_by_label('Categoria').select_option(tipo)
        caixa.get_by_role('button',name='Buscar',exact=True).click()
    busca(termo='não existe')
    expect(caixa.get_by_text('Nenhum resultado.',exact=False)).to_be_visible()
    busca()
    expect(caixa.get_by_role('status')).to_have_text('4 resultados.')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    for b in caixa.get_by_role('button').all():
        r=b.bounding_box();assert r['x']>=0 and r['x']+r['width']<=w+1 and r['height']>=43.9
    for k,texto,alvo in [
        ('solo',solo['titulo'],'#solo-jogo-titulo'),('mesa',mesa['titulo'],'#campanha-sala-titulo'),
        ('ficha',ficha['nome'],'#p-nome'),('historia',historia['conteudo']['titulo'],'#saida-hist h2')]:
        busca(k)
        expect(caixa.get_by_role('status')).to_have_text('1 resultado.')
        caixa.get_by_role('button',name=texto,exact=True).click()
        if k=='ficha':expect(p.locator(alvo)).to_have_value(texto)
        else:expect(p.locator(alvo)).to_have_text(texto)
        p.go_back()
        expect(p.locator('#v-inicio')).to_be_visible()
        assert not caixa.evaluate('(e)=>e.open')
    assert len(consultas)==6 and len(set(abertos))==4, (consultas,abertos)
    assert not erros,erros
    print(f'OK {w}px: agrupamento, filtro, zero resultados e 4 destinos diretos',flush=True)
    c.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
        for w in (320,390,1280):testar(b,w)
        b.close()
