"""Testa o catálogo de trilhas e o carregamento sob demanda do embed do YouTube."""
import os
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

HOST = "https://mesa-musica.test"
PUBLIC = Path(__file__).resolve().parents[1] / "public"
VIDEOS = {
    "piratas": "BuYf0taXoNw",
    "harrypotter": "wtHra9tFISY",
    "starwars": "e9lapdvLSGw",
    "senhoraneis": "CL_3mlOPnGI",
    "got": "eCemS3f-LDU",
    "frieren": "2E_qlyy5N-I",
}
TYPES = {".js":"application/javascript",".svg":"image/svg+xml",".css":"text/css",".html":"text/html"}


def testar(browser, width, mobile):
    page = browser.new_page(viewport={"width":width,"height":750}, is_mobile=mobile, has_touch=mobile,
                            reduced_motion="reduce", service_workers="block")
    embeds, erros = [], []
    page.on("pageerror", lambda e: erros.append(str(e)))

    def route(r):
        u = urlsplit(r.request.url)
        if u.netloc == "www.youtube-nocookie.com":
            assert r.request.resource_type == "document" and u.path.startswith("/embed/")
            assert "autoplay" not in parse_qs(u.query)
            embeds.append(u.path.rsplit("/",1)[-1])
            return r.fulfill(content_type="text/html", body="<title>Player simulado</title><p>Player simulado</p>")
        if u.netloc != "mesa-musica.test": return r.abort()
        path=u.path
        if path == "/api/eu":
            return r.fulfill(json={"logado":True,"nome":"Orfeu","papel":"usuario","perfilSessao":"teste"})
        if path.startswith("/api/"): return r.fulfill(json={"avisos":[],"conteudos":[],"config":{}})
        if path == "/config.js": return r.fulfill(content_type=TYPES[".js"],body="window.MESA_CONFIG={apiBaseUrl:location.origin};")
        p=PUBLIC/(path.lstrip("/") or "index.html")
        if p.is_file(): return r.fulfill(path=p,content_type=TYPES.get(p.suffix))
        return r.fulfill(status=404)

    page.route("**/*",route)
    page.goto(HOST+"/?tela=musica",wait_until="domcontentloaded")
    page.locator("#mesa-cookies-entendi").click()
    seletor, player = page.locator("#musica-faixa"), page.locator("#musica-video")
    botao, fonte, volume = [page.locator("#musica-"+s) for s in ("tocar","fonte","volume")]
    expect(page.locator("#v-musica")).to_be_visible()
    expect(seletor.locator('optgroup[label*="Filmes"] option')).to_have_count(len(VIDEOS))
    expect(fonte).to_have_attribute("href",re.compile(r"^https://commons\.wikimedia\.org/"))
    expect(volume).to_be_enabled()

    for faixa,id in VIDEOS.items():
        seletor.select_option(faixa)
        expect(volume).to_be_disabled()
        expect(fonte).to_have_attribute("href","https://www.youtube.com/watch?v="+id)
        expect(fonte).to_be_visible()
        expect(player).to_be_hidden()
        with page.expect_request(lambda r:"/embed/"+id in r.url):
            botao.click()
        expect(player.locator("iframe")).to_have_count(1)
        expect(player.locator("iframe")).to_have_attribute("src","https://www.youtube-nocookie.com/embed/"+id+"?rel=0&playsinline=1")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert embeds==list(VIDEOS.values()), embeds

    # Fechar o YouTube não deixa áudio incorporado tocando sozinho.
    botao.click()
    expect(player.locator("iframe")).to_have_count(0)
    seletor.select_option("piratas")
    page.reload(wait_until="domcontentloaded")
    expect(seletor).to_have_value("piratas")
    expect(player.locator("iframe")).to_have_count(0)
    seletor.select_option("jornada")
    expect(volume).to_be_enabled()
    assert not erros, erros
    page.close()


if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width, mobile in [(320,True),(390,True),(1280,False)]:
            testar(browser,width,mobile)
            print(f"Música ambiente: {width}px OK")
        browser.close()
