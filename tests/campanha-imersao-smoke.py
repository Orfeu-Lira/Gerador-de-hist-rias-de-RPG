"""Browser coverage for shared direction of scenes, with simulated campaign API."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"
HOST = "https://mesa-imersao-ui.test"
BASE = "/api/comunidade/campanhas"
TYPES = {".svg":"image/svg+xml", ".html":"text/html", ".js":"application/javascript", ".css":"text/css"}
IMERSAO = dict(cenario="castelo", clima="tempestade", periodo="noite", evento="chefe",
               personagem="Guardiã", expressao="ameacadora")


def testar(browser, largura, altura, mobile):
    erros = []
    sessao = {k: dict(revisao=0, conteudo=None) for k in ("cena", "resumo")}
    sala = dict(id="11", titulo="A torre", descricao="Teste de direção", estado="ativo", modo_mestre="humano",
                mestre="orfeu", encerrada=False)
    membros = [dict(eu=False,mestre=True,apelido="orfeu",estado="ativo"),
               dict(eu=False,mestre=False,apelido="lyra",estado="ativo")]

    def responder(route, mestre):
        u = urlsplit(route.request.url)
        if u.netloc != urlsplit(HOST).netloc:
            return route.abort()
        path = u.path
        if path == "/config.js":
            return route.fulfill(content_type="application/javascript",body="window.MESA_CONFIG={apiBaseUrl:location.origin};")
        if path.startswith("/api/"):
            resp = []
            if path == "/api/eu":
                nome = "orfeu" if mestre else "lyra"
                resp = dict(logado=True,papel="usuario",perfilSessao=nome,nome=nome)
            elif path == BASE:
                resp = [dict(sala,minha=mestre)]
            elif path == BASE+"/11":
                resp = dict(sala,minha=mestre,modoMestre="humano",modoRecursos="padrao",membros=membros,grupo=[],
                            eventos=[],origem={},conversa=[],iaOcupada=False,iaIniciada=False,sessao=sessao)
            elif path == BASE+"/11/painel-mestre":
                assert mestre
                resp = dict(revisao=0,notas="",encontro=dict(rodada=1,atual=None,combatentes=[]))
            elif path == BASE+"/11/sessao/cena":
                assert mestre and route.request.method=="PATCH"
                body=json.loads(route.request.post_data)
                if body["revisao"]!=sessao["cena"]["revisao"]:
                    return route.fulfill(status=409,json={"erro":"Mudou em outra aba."})
                sessao["cena"]=dict(revisao=body["revisao"]+1,conteudo=body["conteudo"])
                resp=sessao
            return route.fulfill(json=resp)
        f=PUBLIC/(path.lstrip("/") or "index.html")
        return route.fulfill(path=f,content_type=TYPES.get(f.suffix)) if f.is_file() else route.fulfill(status=404)

    def abrir(mestre):
        page=browser.new_page(viewport={"width":largura,"height":altura},is_mobile=mobile,has_touch=mobile,
                              reduced_motion="reduce",service_workers="block")
        page.set_default_timeout(10000)
        page.on("pageerror", lambda e:erros.append(str(e)))
        page.route("**/*",lambda r:responder(r,mestre))
        page.goto(HOST+"/?tela=campanhas",wait_until="domcontentloaded")
        # Capture revisions at the integration boundary and keep the actual renderer.
        page.evaluate("""() => {
          window.direcoes=[]; const original=window.MesaImersao.campanhaCena;
          window.MesaImersao.campanhaCena=(...a)=>{direcoes.push(a);original(...a)};
        }""")
        page.locator("#mesa-cookies-entendi").click()
        page.get_by_role("button",name="Abrir mesa",exact=True).click()
        expect(page.locator("#campanha-sala-titulo")).to_have_text("A torre")
        return page

    player=abrir(False)
    mestre=abrir(True)
    expect(player.locator("#sessao-editor")).to_be_hidden()
    mestre.locator("#campanha-mestre-aba").click()
    mestre.locator("[data-mestre-area=sessao]").click()
    mestre.locator("#sessao-editor summary").click()
    expect(mestre.locator("#sessao-imersao-campos")).to_be_hidden()
    mestre.locator("#sessao-ed-titulo").fill("A guardiã desperta")
    mestre.locator("#sessao-ed-texto").fill("A guardiã abre os olhos.")
    mestre.locator("#sessao-imersao-ativar").check()
    expect(mestre.locator("#sessao-imersao-campos")).to_be_visible()
    for k,v in IMERSAO.items():
        locator=mestre.locator("#sessao-ed-"+k)
        if k=="personagem": locator.fill(v)
        else: locator.select_option(v)
    assert mestre.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    mestre.get_by_role("button",name="Revelar ao grupo").click()
    expect(mestre.locator("#sessao-form-cena [role=status]")).to_contain_text("publicada")
    assert sessao["cena"]["conteudo"]["imersao"]==IMERSAO
    expect(player.locator("#sessao-cena-titulo")).to_have_text("A guardiã desperta",timeout=12000)
    expect(player.locator("#sessao-editor")).to_be_hidden()
    assert player.evaluate("direcoes.filter(a=>a[2]===1)") == [[IMERSAO,"A guardiã desperta",1]]
    assert player.evaluate("MesaImersao.current()") == IMERSAO
    expect(mestre.locator("#sessao-ed-cenario")).to_have_value("castelo")
    expect(mestre.locator("#sessao-imersao-ativar")).to_be_checked()

    # A later publication without direction clears the synchronized atmosphere.
    mestre.locator("#sessao-ed-titulo").fill("O repouso")
    mestre.locator("#sessao-imersao-ativar").uncheck()
    mestre.get_by_role("button",name="Revelar ao grupo").click()
    expect(mestre.locator("#sessao-form-cena [role=status]")).to_contain_text("publicada")
    assert "imersao" not in sessao["cena"]["conteudo"]
    expect(player.locator("#sessao-cena-titulo")).to_have_text("O repouso",timeout=12000)
    assert player.evaluate("direcoes.filter(a=>a[2]===2)") == [[None,"O repouso",2]]
    assert player.evaluate("MesaImersao.current().cenario") == "neutro"
    assert player.evaluate("direcoes.filter(a=>a[2]===1).length") == 1
    player.locator("#campanha-voltar").click()
    assert player.evaluate("direcoes.at(-1)") == [None,"",-1]
    assert not erros,erros
    mestre.close()
    player.close()


if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for w,h,mobile in [(320,650,True),(1280,760,False)]:
            testar(browser,w,h,mobile)
            print(f"Direção compartilhada: {w}px, mestre e jogador verificados.",flush=True)
        browser.close()
