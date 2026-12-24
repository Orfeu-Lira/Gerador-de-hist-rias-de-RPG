"""Real UI, isolated mock API: touch/mouse, shake without roll, cancel, quick mode,
server-authoritative Solo and online outcomes. Never writes production data."""
import json, os, re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

PUBLIC=Path(__file__).resolve().parents[1]/'public'
HOST='https://mesa-gesture.test'
TYPES={'.svg':'image/svg+xml','.html':'text/html','.js':'application/javascript','.css':'text/css'}
CSP=json.loads((PUBLIC.parent/'vercel.json').read_text())['headers'][0]['headers'][0]['value']
BASE='/api/comunidade/campanhas'
SOLO=dict(id=1,titulo='Solo teste',turno_atual=1,personagem_id=5,progressao='nenhuma')
TEST=dict(nome='Examinar porta',dado=20,quantidade=1,modificador=3,dificuldade=12,explicacao='Examine a porta.',tipo='teste')
REC=dict(pv=10,pvMax=10,mana=0,manaMax=0,nivel=1,dnd=True,itens=[],habilidades=[])
FICHA=dict(inventario=[],feiticos=[],habilidades=[],evolucao=[])
HUMAN=dict(id='11',titulo='Mesa humana',descricao='Teste',estado='ativo',encerrada=False,modo_mestre='humano',mestre='orfeu',minha=True)
IA=dict(HUMAN,id='12',titulo='Mesa IA',modo_mestre='ia')
def testar(browser,w,mobile,reduce):
    p=browser.new_page(viewport={'width':w,'height':800},is_mobile=mobile,has_touch=mobile,reduced_motion=reduce,service_workers='block')
    p.set_default_timeout(7000)
    errors=[]; posts=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    def responder(route):
        u=urlsplit(route.request.url); path=u.path
        if u.netloc!=urlsplit(HOST).netloc:return route.abort()
        if path=='/config.js':return route.fulfill(content_type='application/javascript',body='window.MESA_CONFIG={apiBaseUrl:location.origin};')
        if path.startswith('/api/'):
            data={'/api/eu':dict(logado=True,papel='usuario',perfilSessao='fake',nome='Orfeu'),'/api/solo/campanhas':[SOLO],
                  '/api/solo/campanhas/1':dict(campanha=SOLO,diario=dict(notas='',revisaoNotas=0,objetivos=[],cenas=[]),companheiros=[],recursos=REC,fichaSolo=FICHA,mensagens=[dict(papel='mestre',texto='A porta está fechada.',numero=1,teste=TEST)]),
                  '/api/comunidade/notificacoes':dict(itens=[]),BASE:[HUMAN,IA]}.get(path,[])
            if path=='/api/solo/campanhas' and 'encerradas' in u.query:data=[]
            if path=='/api/solo/campanhas/1/turnos':
                posts.append((path,json.loads(route.request.post_data)))
                data=dict(rolagem=dict(nome=TEST['nome'],valores=[14],adicionais=[],modificador=3,total=17,passou=True,dificuldade=12,expressao='1d20 + 3',dado=20),narracao='A porta se abre.',numero=2,recursos=REC,fichaSolo=FICHA)
            if path in [BASE+'/11',BASE+'/12']:
                m=HUMAN if path.endswith('11') else IA
                j=dict(apelido='orfeu',eu=True,precisa=True,disponivel=True,feito=False,teste=dict(nome=TEST['nome'],config=dict(quantidade=1,lados=20,critico=False,extraQuantidade=0,modificador=3,alvo=12,vantagem='normal')))
                data=dict(m,modoMestre=m['modo_mestre'],modoRecursos='padrao',membros=[dict(eu=True,mestre=True,apelido='orfeu',estado='ativo')],grupo=[],eventos=[],origem={},iaOcupada=False,iaIniciada=True,rodada=dict(fase='testes',jogadores=[j],total=1,prontos=0,pronta=False,chave='1') if m==IA else None)
            if path.endswith('/eventos') and route.request.method=='POST':
                posts.append((path,json.loads(route.request.post_data)));data=dict(ok=True)
            if path.endswith('/painel-mestre'):data=dict(revisao=0,notas='',encontro=dict(rodada=1,atual=None,combatentes=[]))
            return route.fulfill(json=data)
        f=PUBLIC/(path.lstrip('/') or 'index.html')
        return route.fulfill(path=f,headers={'Content-Security-Policy':CSP},content_type=TYPES.get(f.suffix)) if f.is_file() else route.fulfill(status=404)
    p.route('**/*',responder)
    p.goto(HOST+'/?tela=dados',wait_until='domcontentloaded')
    p.locator('#mesa-cookies-entendi').click()
    roll=p.locator('#dados button',has_text='d20');dialog=p.locator('#mesa-gesto-dialog');total=p.locator('#total')
    roll.click();expect(dialog).to_be_visible();expect(total).to_have_text('–')
    box=dialog.bounding_box(); assert box['x']>=0 and box['x']+box['width']<=w
    expect(dialog.locator('[data-gesto-modo=copo]')).to_have_attribute('aria-pressed','true')
    stage=p.locator('#mesa-gesto-palco');assert 'radial-gradient' in stage.evaluate('e=>getComputedStyle(e).backgroundImage');assert p.locator('#mesa-gesto-lancar').evaluate('e=>getComputedStyle(e).backgroundColor')=='rgb(231, 194, 125)'
    b=stage.bounding_box(); x=b['x']+b['width']/2;y=b['y']+b['height']*.7
    cdp=p.context.new_cdp_session(p) if mobile else None
    def down(x,y):
        if mobile:cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
        else:p.mouse.move(x,y);p.mouse.down()
    def move(x,y):
        if mobile:cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y}]})
        else:p.mouse.move(x,y)
    def up():
        if mobile:cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        else:p.mouse.up()
    down(x,y);move(x+35,y);move(x-35,y);move(x,y)
    if reduce!='reduce':
        assert p.locator('#mesa-gesto-dados svg').evaluate("e=>getComputedStyle(e).animationName")=='gesto-dados-no-copo'
        p.wait_for_timeout(150)
        if os.environ.get('GESTO_SCREENSHOTS') and w==390:p.screenshot(path='/tmp/gesto-copo-sacode.png')
    up()
    expect(dialog).to_be_visible();expect(total).to_have_text('–')
    # Pour, release copies and cancel before the real roll.
    if reduce!='reduce':
        p.locator('#mesa-gesto-lancar').click()
        expect(stage).to_have_attribute('data-fase','lancando')
        assert p.locator('#mesa-gesto-objeto').evaluate("e=>getComputedStyle(e).animationName")=='gesto-virar-copo'
        expect(p.locator('#mesa-gesto-voo svg')).to_have_count(1)
        assert p.locator('#mesa-gesto-voo svg').evaluate("e=>e.getAnimations().length")>=1
        if os.environ.get('GESTO_SCREENSHOTS') and w==390:
            p.wait_for_timeout(470);p.screenshot(path='/tmp/gesto-copo-virado.png')
        p.locator('#mesa-gesto-cancelar').click();expect(dialog).to_be_hidden()
        expect(total).to_have_text('–');expect(p.locator('#mesa-gesto-voo svg')).to_have_count(0)
        roll.click();p.locator('#mesa-gesto-lancar').click();expect(dialog).to_be_hidden()
        expect(total).to_have_text(re.compile(r'^(?:[1-9]|1[0-9]|20)$'))
        roll.click()
    total_before=total.inner_text()
    dialog.locator('[data-gesto-modo=mao]').click();expect(dialog).to_have_attribute('data-modo','mao')
    # Cancel without consuming a die.
    p.locator('#mesa-gesto-cancelar').click();expect(dialog).to_be_hidden();expect(total).to_have_text(total_before)
    roll.click();expect(dialog).to_have_attribute('data-modo','mao');down(x,y)
    if reduce!='reduce':
        p.wait_for_timeout(180)
        assert float(p.locator('.gesto-mao-fechada').evaluate("e=>getComputedStyle(e).opacity"))>.95
        if os.environ.get('GESTO_SCREENSHOTS') and w==390:p.screenshot(path='/tmp/gesto-mao-fechada.png')
    move(x,y-80);up()
    if reduce!='reduce':
        expect(stage).to_have_attribute('data-fase','lancando')
        assert p.locator('#mesa-gesto-objeto').evaluate("e=>getComputedStyle(e).animationName")=='gesto-arremessar-mao'
        expect(p.locator('#mesa-gesto-voo svg')).to_have_count(1)
        if os.environ.get('GESTO_SCREENSHOTS') and w==390:
            p.wait_for_timeout(400);p.screenshot(path='/tmp/gesto-mao-arremesso.png')
    expect(dialog).to_be_hidden();expect(total).to_have_text(re.compile(r'^(?:[1-9]|1[0-9]|20)$'))
    roll.click();expect(dialog).to_be_visible();p.locator('#mesa-gesto-direto').click();expect(dialog).to_be_hidden()
    p.locator('#v-dados [data-gesto-rapido]').check();roll.click();expect(dialog).to_be_hidden()
    p.locator('#v-dados [data-gesto-rapido]').uncheck()
    p.goto(HOST+'/?tela=solo',wait_until='domcontentloaded');p.get_by_role('button',name=SOLO['titulo'],exact=True).click()
    p.locator('[data-solo-rolar]').click();expect(dialog).to_be_visible();assert not posts
    p.locator('#mesa-gesto-cancelar').click();assert not posts
    p.locator('[data-solo-rolar]').click();p.locator('#mesa-gesto-lancar').click()
    expect(p.locator('.solo-dado-animacao .mesa-dado-numero')).to_have_text('14')
    assert len(posts)==1 and posts[0][1]['tipo']=='rolagem',posts
    p.goto(HOST+'/?tela=campanhas',wait_until='domcontentloaded')
    p.locator('article').filter(has_text='Mesa humana').get_by_role('button',name='Abrir mesa').click()
    p.locator('#campanha-dados-livres summary').click();p.locator('#campanha-rolar').click()
    expect(dialog).to_be_visible();assert len(posts)==1
    p.locator('#mesa-gesto-lancar').click();expect(dialog).to_be_hidden()
    p.wait_for_timeout(200);assert len(posts)==2 and posts[-1][1]['tipo']=='dado',posts
    p.locator('#campanha-voltar').click()
    p.locator('article').filter(has_text='Mesa IA').get_by_role('button',name='Abrir mesa').click()
    p.locator('#campanha-teste-rolar').click();expect(dialog).to_be_visible()
    p.locator('#mesa-gesto-direto').click();p.wait_for_timeout(200)
    assert len(posts)==3 and posts[-1][1]['tipo']=='dado',posts
    assert not errors,errors
    print('OK',w,reduce,'touch' if mobile else 'mouse',flush=True);p.close()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    for w,m,r in [(320,True,'reduce'),(390,True,'no-preference'),(1280,False,'no-preference')]:testar(browser,w,m,r)
    browser.close()
