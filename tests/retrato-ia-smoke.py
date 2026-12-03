"""Portrait pilot, with login, provider and avatar storage simulated."""
import base64
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"
HOST = "https://mesa-retratos.test"
FOTO = "UklGRkwAAABXRUJQVlA4IEAAAABwAwCdASogACAAPm00lkekIyIhKAgAgA2JZQDKLoB+AABBlBAA/vCbQ//ILlhdcjX/8gP+QH/ID/+PfYwoMAAA"
TYPES = {".js":"application/javascript", ".html":"text/html", ".css":"text/css", ".svg":"image/svg+xml"}

def testar(browser, width, permitido, papel, motivo=None):
    page=browser.new_page(viewport={"width":width,"height":740}, is_mobile=width<850,
                          has_touch=width<850, service_workers="block", reduced_motion="reduce")
    errors, writes=[], []
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_default_timeout(9000)

    def route(r):
        u=urlsplit(r.request.url)
        if u.netloc!=urlsplit(HOST).netloc:return r.abort()
        if u.path=="/config.js":
            return r.fulfill(content_type=TYPES[".js"],body="window.MESA_CONFIG={apiBaseUrl:location.origin};")
        if u.path.startswith("/api/"):
            if u.path=="/api/personagens/7/avatar":
                if r.request.method=="GET":
                    return r.fulfill(content_type="image/webp",body=base64.b64decode(FOTO))
                assert r.request.method=="POST"
                body=json.loads(r.request.post_data)
                assert set(body)=={"imagem"} and 0<len(body["imagem"])<524288
                writes.append("salvar")
                return r.fulfill(json={"ok":True})
            if u.path=="/api/personagens/7/avatar/gerar":
                assert permitido and r.request.method=="POST"
                assert json.loads(r.request.post_data)=={"descricao":"Elfa de capa verde", "estilo":"tinta"}
                writes.append("gerar")
                return r.fulfill(json={"imagem":FOTO})
            fixtures={
                "/api/eu":{"logado":True,"papel":papel,"perfilSessao":"retrato","nome":"Orfeu"},
                "/api/avatar-ia/status":{"habilitado":permitido,"motivo":motivo},
                "/api/personagens":[{"id":7,"nome":"Lyra","dados":{"nome":"Lyra","classe":"Mago","nivel":1,"atributos":{"FOR":8,"DES":12,"CON":10,"INT":15,"SAB":14,"CAR":8}},"aquisicoes_rpg":{}}],
                "/api/personagens/7/xp":{"xp":None,"historico":[]},
                "/api/publico/informacoes":{"conteudos":[],"avisos":[],"config":{}},
            }
            return r.fulfill(json=fixtures.get(u.path,[]))
        p=PUBLIC/(u.path.lstrip("/") or "index.html")
        if p.is_file():return r.fulfill(path=p,content_type=TYPES.get(p.suffix))
        return r.fulfill(status=404)

    page.route("**/*",route)
    page.goto(HOST+"/?tela=personagens",wait_until="domcontentloaded")
    page.locator("#mesa-cookies-entendi").click()
    page.get_by_role("button",name="Lyra · Nível 1").click()
    expect(page.locator("#p-avatar-img")).to_be_visible()
    painel=page.locator("#p-avatar-ia")
    if papel!="admin":
        expect(painel).to_be_hidden()
    else:
        painel.locator("summary").click()
        if not permitido:
            if motivo=="saldo_insuficiente":
                expect(page.locator("#p-avatar-ia-estado")).to_contain_text("Sem créditos")
                expect(page.locator("#p-avatar-ia-estado")).to_contain_text("Nenhuma tentativa foi usada")
            else:
                expect(page.locator("#p-avatar-ia-estado")).to_have_text("Geração de retratos ainda não ativada. O envio manual continua disponível.")
            expect(page.locator("#p-avatar-ia-gerar")).to_be_hidden()
            assert not writes
        else:
            original=page.locator("#p-avatar-img").get_attribute("src")
            page.locator("#p-avatar-ia-descricao").fill("Elfa de capa verde")
            page.locator("#p-avatar-ia-estilo").select_option("tinta")
            page.locator("#p-avatar-ia-gerar").click()
            expect(page.locator("#p-avatar-ia-preview")).to_be_visible()
            assert writes==["gerar"]
            assert page.locator("#p-avatar-img").get_attribute("src")==original
            page.locator("#p-avatar-ia-descartar").click()
            assert writes==["gerar"]
            assert page.locator("#p-avatar-img").get_attribute("src")==original
            painel.locator("summary").click()
            page.locator("#p-avatar-ia-descricao").fill("Elfa de capa verde")
            page.locator("#p-avatar-ia-estilo").select_option("tinta")
            page.locator("#p-avatar-ia-gerar").click()
            page.locator("#p-avatar-ia-usar").click()
            expect(page.locator("#p-avatar-info")).to_contain_text("Retrato salvo!")
            expect(page.locator("#p-avatar-ia-preview")).to_be_hidden()
            assert writes==["gerar","gerar","salvar"]
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert not errors,errors
    page.close()

if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width in [320,390,1280]:
            testar(browser,width,True,"admin")
            print(f"Retrato: {width}px OK")
        testar(browser,390,False,"admin")
        testar(browser,390,False,"admin","saldo_insuficiente")
        testar(browser,1280,False,"usuario")
        print("Piloto desligado e conta não autorizada: OK")
