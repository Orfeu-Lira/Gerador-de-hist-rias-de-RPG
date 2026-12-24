"""Desktop and mobile UI with real Mesa scripts and mocked authenticated Solo API."""
import json, os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

PUBLIC=Path(__file__).resolve().parents[1]/'public'
HOST='https://mesa-imersao-solo.test'
CAMPAIGN=dict(id=1,titulo='Lendas da floresta',turno_atual=1,personagem_id=5,progressao='nenhuma')
R=dict(pv=10,pvMax=10,mana=3,manaMax=3,nivel=1,dnd=True,itens=[],habilidades=[])
TYPES={'.svg':'image/svg+xml','.html':'text/html','.js':'application/javascript','.css':'text/css'}

def testar(browser,w,mobile,reduce):
    p=browser.new_page(viewport={'width':w,'height':844},is_mobile=mobile,has_touch=mobile,reduced_motion=reduce,service_workers='block')
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script("Object.defineProperty(navigator,'vibrate',{value:pattern=>{window.vibracoes=(window.vibracoes||[]).concat([pattern]);return true;}})")
    def responder(route):
        u=urlsplit(route.request.url);path=u.path
        if u.netloc!=urlsplit(HOST).netloc:return route.abort()
        if path=='/config.js':return route.fulfill(content_type='application/javascript',body='window.MESA_CONFIG={apiBaseUrl:location.origin};')
        if path.startswith('/api/'):
            data={'/api/eu':dict(logado=True,papel='usuario',perfilSessao='fake',nome='Orfeu'),'/api/solo/campanhas':[CAMPAIGN],
                  '/api/solo/campanhas/1':dict(campanha=CAMPAIGN,diario=dict(notas='',revisaoNotas=0,objetivos=[],cenas=[]),companheiros=[],recursos=R,fichaSolo=dict(inventario=[],feiticos=[],habilidades=[],evolucao=[]),mensagens=[dict(papel='mestre',texto='Na floresta há neblina. É noite.',numero=1)]),
                  '/api/solo/campanhas/1/turnos':dict(narracao='Você entra no castelo. A chuva cessa; amanhece.\nMira: “Bem-vindo!”',numero=2,recursos=dict(R,pv=7),fichaSolo=dict(inventario=[],feiticos=[],habilidades=[],evolucao=[])),
                  '/api/comunidade/notificacoes':dict(itens=[])}.get(path,[])
            if path=='/api/solo/campanhas' and 'encerradas' in u.query:data=[]
            return route.fulfill(json=data)
        f=PUBLIC/(path.lstrip('/') or 'index.html')
        return route.fulfill(path=f,content_type=TYPES.get(f.suffix)) if f.is_file() else route.fulfill(status=404)
    p.route('**/*',responder)
    p.goto(HOST+'/?tela=solo',wait_until='domcontentloaded')
    p.locator('#mesa-cookies-entendi').click()
    p.get_by_role('button',name=CAMPAIGN['titulo'],exact=True).click()
    view=p.locator('.imersao-cena[data-imersao-modo=solo]')
    expect(view).to_be_visible()
    expect(view).to_have_attribute('data-cenario','floresta')
    expect(view).to_have_attribute('data-clima','neblina')
    expect(view).to_have_attribute('data-periodo','noite')
    expect(view).to_have_attribute('data-qualidade','leve' if reduce=='reduce' else 'completo')
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+2')
    p.locator('#solo-acao').fill('Eu entro.')
    p.locator('#solo-enviar').click()
    expect(view).to_have_attribute('data-cenario','castelo')
    expect(view).to_have_attribute('data-clima','limpo')
    expect(view).to_have_attribute('data-periodo','dia')
    expect(view.locator('.imersao-npc')).to_contain_text('Mira')
    expect(view.locator('.imersao-evento')).to_contain_text('3 PV')
    p.locator('#solo-menu-abrir').click()
    p.locator('#solo-ajustes-abrir').click()
    options=p.locator('#solo-ajustes-dialog .imersao-opcoes')
    options.locator('summary').click()
    visual=options.get_by_label('Cenários e efeitos')
    visual.select_option('desligado');expect(view).to_be_hidden()
    visual.select_option('leve');expect(view).to_be_visible()
    expect(view).to_have_attribute('data-qualidade','leve')
    options.get_by_label('Ambiente do Solo').select_option('taverna')
    expect(view).to_have_attribute('data-cenario','taverna')
    options.get_by_label('Vibração ao rolar dados (opcional)').check()
    p.evaluate("MesaImersao.dado('solo',true)") # result hook: mock capability; no physical device claimed
    if reduce=='reduce':assert p.evaluate('window.vibracoes||[]')==[]
    else:assert p.evaluate('window.vibracoes')==[[35,45,55]]
    assert not errors,errors
    p.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w,m,r in [(320,True,'reduce'),(390,True,'no-preference'),(1280,False,'no-preference')]:
        testar(b,w,m,r)
        print('OK',w,r)
    b.close()
