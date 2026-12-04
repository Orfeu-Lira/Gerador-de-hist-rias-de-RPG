"""Integrated Mesa flows with isolated authenticated browser fixtures and no network writes."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from collections import Counter
from playwright.sync_api import expect, sync_playwright

HOST = 'https://mesa-extras.test'
PUBLIC = Path(__file__).resolve().parents[1] / 'public'


def verificar(browser, largura):
    ctx = browser.new_context(viewport={'width': largura, 'height': 800}, is_mobile=largura < 800,
                              has_touch=largura < 800, reduced_motion='reduce', service_workers='block')
    p = ctx.new_page()
    p.set_default_timeout(5000)
    p.add_init_script("localStorage.setItem('mesa-aviso-privacidade-v1','1');")
    conta = 'teste-a'
    erros, requisicoes, mutacoes = [], Counter(), []
    p.on('pageerror', lambda e: erros.append(str(e)))

    def servir(route):
        u = urlsplit(route.request.url)
        if u.netloc != urlsplit(HOST).netloc:
            return route.abort()
        requisicoes[u.path] += 1
        if u.path == '/config.js':
            return route.fulfill(content_type='application/javascript',
                                 body='window.MESA_CONFIG={apiBaseUrl:location.origin};')
        if u.path.startswith('/api/'):
            if route.request.method != 'GET':
                mutacoes.append(u.path)
            data = {
                '/api/eu': {'logado': True, 'perfilSessao': conta, 'nome': 'Teste', 'email': conta+'@example.test',
                            'papel': 'usuario'},
                '/api/publico/informacoes': {'config': {}, 'avisos': [], 'conteudos': []},
                '/api/comunidade/notificacoes': {'avisos': []}
            }.get(u.path, [])
            return route.fulfill(json=data)
        f = PUBLIC / (u.path.lstrip('/') or 'index.html')
        return route.fulfill(path=f) if f.is_file() else route.fulfill(status=404)

    def area(area_id, titulos):
        p.locator(f'[data-mx-area={area_id}]').click()
        for t in titulos:
            expect(p.get_by_role('heading', name=t, exact=True)).to_be_visible()
        prefixo = '#v-extras '
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        for b in p.locator(prefixo+'button:not([hidden]):visible').all():
            rect = b.bounding_box()
            assert rect['x'] >= -1 and rect['x']+rect['width'] <= largura+1 and rect['height'] >= 43.9, (b.inner_text(), rect)

    p.route('**/*', servir)
    p.goto(HOST)
    expect(p.locator('#v-inicio')).to_be_visible()
    assert not any(path.startswith('/mesa-extras-') for path in requisicoes)
    p.locator('#v-inicio').get_by_role('button', name='Ferramentas de RPG').click()
    ritmos = ('Relógio da sessão','Temporizador de intervalo','Checklist da sessão','Pauta de sessão')
    area('ritmo', ritmos)
    assert requisicoes['/mesa-extras-ritmo.js'] == 1
    p.get_by_role('button', name='Iniciar sessão', exact=True).click()
    expect(p.get_by_role('button', name='Pausar sessão', exact=True)).to_be_enabled()
    p.get_by_label('Assunto da pauta').fill('Entrar na cripta')
    p.get_by_role('button', name='Adicionar à pauta', exact=True).click()
    expect(p.get_by_text('Entrar na cripta', exact=True)).to_be_visible()
    p.locator('#v-extras input[type=checkbox]').first.check()
    basicos = ('Cartões de ação', 'Rolagens favoritas','Histórico de rolagens','Contadores pessoais')
    area('jogador',basicos)
    expect(p.get_by_text('Atacar',exact=True)).to_be_visible()
    area('ritmo', ritmos)
    expect(p.get_by_role('button', name='Pausar sessão', exact=True)).to_be_enabled()
    expect(p.get_by_text('Entrar na cripta', exact=True)).to_be_visible()
    expect(p.locator('#v-extras input[type=checkbox]').first).to_be_checked()
    area('viagem',('Roteiro de viagem','Provisões do grupo','Escala de vigília','Divisão de saque'))
    p.get_by_label('Nome da etapa').fill('Ponte das Brumas')
    p.get_by_label('Distância (km)').fill('12')
    p.get_by_role('button', name='Adicionar etapa', exact=True).click()
    expect(p.get_by_text('Ponte das Brumas', exact=False).first).to_be_visible()
    area('bastidores',('Relações de NPCs e facções','Linha do tempo do mundo','Índice de locais','Gerador de nomes'))
    p.get_by_role('button', name='Gerar nomes', exact=True).click()
    expect(p.get_by_role('list', name='Nomes gerados').locator('li')).to_have_count(5)
    assert requisicoes['/mesa-extras-bastidores.js']==1
    p.goto(HOST+'/?tela=extras&area=ritmo')
    expect(p.get_by_text('Entrar na cripta',exact=True)).to_be_visible()
    assert 'Entrar na cripta' in p.evaluate('JSON.stringify(localStorage)')
    assert 'teste-a@example.test' not in p.evaluate('JSON.stringify(localStorage)')
    conta='teste-b'
    p.goto(HOST+'/?tela=extras&area=viagem')
    expect(p.get_by_role('heading',name='Roteiro de viagem',exact=True)).to_be_visible()
    assert not p.get_by_text('Ponte das Brumas',exact=False).count()
    area('ritmo',ritmos)
    assert not p.get_by_text('Entrar na cripta',exact=True).count()
    assert not mutacoes and not erros, (mutacoes,erros)
    print(f'OK {largura}px: 16 ferramentas, links, carregamento, dados locais e contas isoladas',flush=True)
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
        for l in (320,390,1280):
            verificar(b,l)
        b.close()
