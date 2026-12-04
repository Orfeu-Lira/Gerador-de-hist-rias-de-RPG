"""Isolated browser smoke: platform permission / subscription mocked, real registration and UI."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import os
from pathlib import Path
import threading
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright


class Static(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kw):
        super().__init__(*args, directory=str(Path(__file__).resolve().parents[1] / 'public'), **kw)
    def log_message(self, *_):
        pass


MOCK = """
  localStorage.setItem('mesa-aviso-privacidade-v1','1');
  window.contagemPush=0;
  Object.defineProperty(Notification,'permission',{configurable:true,get:()=>window.permissaoMesa||'default'});
  Notification.requestPermission=async()=>{
    window.contagemPush++;window.permissaoMesa=window.negarPush?'denied':'granted';return window.permissaoMesa;
  };
  const endpoint='https://fcm.googleapis.com/fcm/send/teste';
  PushManager.prototype.getSubscription=async()=>window.inscricaoMesa||null;
  PushManager.prototype.subscribe=async options=>{
    if(!options.userVisibleOnly||!options.applicationServerKey.length)throw Error('Chave ausente');
    return window.inscricaoMesa={endpoint,toJSON:()=>({endpoint,keys:{p256dh:'teste',auth:'teste'}}),
      unsubscribe:async()=>{window.inscricaoMesa=null;return true;}};
  };
"""


def verificar(b, host, width, ios=False):
    options = dict(viewport={"width": width, "height": 720}, is_mobile=width < 800,
                   has_touch=width < 800, reduced_motion="reduce")
    if ios:
        options['user_agent'] = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
    c = b.new_context(**options)
    c.add_init_script(MOCK)
    p = c.new_page()
    chamadas, erros, ativo = [], [], False

    def api(route):
        nonlocal ativo
        path = urlsplit(route.request.url).path
        if path.startswith('/api/notificacoes/push/'):
            op = path.rsplit('/', 1)[-1]
            chamadas.append(op)
            if op == 'ativar':
                ativo = True
            elif op == 'desativar':
                ativo = False
            data = {'chavePublica': 'eA'} if op == 'config' else {'ativo': ativo, 'enviado': op == 'teste'}
        elif path == '/api/eu':
            data = {'logado': True, 'perfilSessao': 'teste', 'nome': 'RPG', 'papel': 'usuario'}
        elif path == '/api/publico/informacoes':
            data = {'avisos': [], 'conteudos': [], 'config': {}}
        elif path == '/api/comunidade/notificacoes':
            data = {'avisos': []}
        else:
            data = []
        route.fulfill(json=data)

    def intercept(route):
        u = urlsplit(route.request.url)
        if not route.request.url.startswith(host + '/'):
            return route.abort()
        if u.path == '/config.js':
            return route.fulfill(content_type='application/javascript', body='window.MESA_CONFIG={apiBaseUrl:location.origin};')
        if u.path.startswith('/api/'):
            return api(route)
        route.continue_()

    p.on('pageerror',lambda e: erros.append(str(e)))
    p.route('**/*',intercept)
    p.goto(host + '/?aviso=push')
    alternar=p.locator('#mesa-push-alternar')
    estado=p.locator('#mesa-push-estado')
    expect(p.locator('#notificacoes-painel')).to_be_visible()
    assert p.url == host + '/'
    assert p.evaluate('contagemPush') == 0
    if ios:
        expect(estado).to_contain_text('Adicionar à Tela de Início')
        expect(alternar).to_be_hidden()
        assert not chamadas
    else:
        expect(alternar).to_be_enabled()
        assert alternar.bounding_box()['height'] >= 44
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        assert chamadas == ['config']
        alternar.click()
        expect(estado).to_contain_text('Ativas neste aparelho')
        assert p.evaluate('contagemPush') == 1
        p.locator('#mesa-push-teste').click()
        expect(estado).to_contain_text('Teste enviado')
        alternar.click()
        expect(estado).to_contain_text('desativadas')
        assert chamadas == ['config','ativar','teste','desativar']
        p.evaluate('window.negarPush=true')
        alternar.click()
        expect(estado).to_contain_text('bloqueadas')
        expect(alternar).to_be_disabled()
        assert chamadas == ['config','ativar','teste','desativar']
    assert not erros, erros
    print(f'OK {width}px{" (iPhone não instalado)" if ios else ""}',flush=True)
    c.close()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Static) as servidor:
        threading.Thread(target=servidor.serve_forever,daemon=True).start()
        host=f'http://127.0.0.1:{servidor.server_port}'
        try:
            with sync_playwright() as pw:
                b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
                for w in (320,390,1280):
                    verificar(b,host,w)
                verificar(b,host,390,ios=True)
                b.close()
        finally:
            servidor.shutdown()
