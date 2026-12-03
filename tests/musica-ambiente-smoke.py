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
    page.add_init_script("""
      window.ytVolume=[]; window.ytMuted=false; window.ytPausas=0;
      const emPlay=new WeakSet();
      Object.defineProperty(HTMLMediaElement.prototype,'paused',{get(){return !emPlay.has(this);}});
      HTMLMediaElement.prototype.play=function(){emPlay.add(this);return Promise.resolve();};
      HTMLMediaElement.prototype.pause=function(){emPlay.delete(this);};
    """)

    def route(r):
        u = urlsplit(r.request.url)
        if u.netloc == "www.youtube.com" and u.path == "/iframe_api":
            return r.fulfill(content_type=TYPES[".js"],body="""
              window.YT={Player: class {
                constructor(frame, op) {
                  window.ytFrame=frame;
                  setTimeout(()=>op.events.onReady({target:this}),20);
                }
                setVolume(v){window.ytVolume.push(v);}
                mute(){window.ytMuted=true;}
                unMute(){window.ytMuted=false;}
                isMuted(){return window.ytMuted;}
                pauseVideo(){window.ytPausas++;}
                destroy(){}
              }};
              window.onYouTubeIframeAPIReady();
            """)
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
        expect(volume).to_be_enabled()
        expect(fonte).to_have_attribute("href","https://www.youtube.com/watch?v="+id)
        expect(fonte).to_be_visible()
        expect(player).to_be_hidden()
        with page.expect_request(lambda r:"/embed/"+id in r.url):
            botao.click()
        expect(player.locator("iframe")).to_have_count(1)
        expect(player.locator("iframe")).to_have_attribute("src",re.compile(
            re.escape("https://www.youtube-nocookie.com/embed/"+id)+r"\?.*enablejsapi=1"))
        page.wait_for_function("window.ytFrame===document.querySelector('#musica-video iframe')")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert embeds==list(VIDEOS.values()), embeds
    page.wait_for_function("window.ytVolume.length===6")
    volume.evaluate("(e)=>{e.value='42';e.dispatchEvent(new Event('input',{bubbles:true}));}")
    expect(page.locator("#musica-mini-volume")).to_have_value("42")
    assert page.evaluate("window.ytVolume.at(-1)") == 42

    mini=page.locator("#musica-mini")
    page.locator("#musica-mini-tamanho").click()
    expect(mini).to_have_attribute("data-compacto","true")
    expect(player.locator("iframe")).to_be_visible()
    assert player.locator("iframe").bounding_box()["height"]>=200
    page.locator("#musica-mini-tamanho").click()
    expect(mini).to_have_attribute("data-compacto","false")
    page.evaluate("window.iframeAntes=window.ytFrame")
    page.locator("#musica-fechar").click()
    expect(page.locator("#v-inicio")).to_be_visible()
    expect(mini).to_have_attribute("data-compacto","true")
    expect(player.locator("iframe")).to_be_visible()
    assert page.evaluate("window.iframeAntes===document.querySelector('#musica-video iframe')")
    assert len(embeds)==len(VIDEOS), embeds
    # A área de leitura nunca fica por baixo do player recolhido.
    assert page.evaluate("""() => {
      const dock=document.querySelector('#musica-mini').getBoundingClientRect();
      const main=document.querySelector('body>main').getBoundingClientRect();
      return dock.left>=main.right || dock.top>=main.bottom;
    }""")
    assert player.locator("iframe").bounding_box()["width"]>=200

    page.locator("#musica-mini-volume").evaluate("(e)=>{e.value='0';e.dispatchEvent(new Event('input',{bubbles:true}));}")
    assert page.evaluate("window.ytVolume.at(-1)===0 && window.ytMuted")
    page.locator("#musica-mini-volume").evaluate("(e)=>{e.value='67';e.dispatchEvent(new Event('input',{bubbles:true}));}")
    expect(volume).to_have_value("67")
    assert page.evaluate("window.ytVolume.at(-1)===67 && !window.ytMuted")
    page.locator("#musica-mini-tamanho").click()
    expect(page.locator("#v-musica")).to_be_visible()
    expect(mini).to_have_attribute("data-compacto","false")
    assert page.evaluate("window.iframeAntes===document.querySelector('#musica-video iframe')")
    assert len(embeds)==len(VIDEOS), embeds

    # Fechar o YouTube não deixa áudio incorporado tocando sozinho.
    botao.click()
    expect(player.locator("iframe")).to_have_count(0)
    seletor.select_option("piratas")
    page.reload(wait_until="domcontentloaded")
    expect(seletor).to_have_value("piratas")
    expect(player.locator("iframe")).to_have_count(0)
    seletor.select_option("jornada")
    expect(volume).to_be_enabled()
    botao.click()
    expect(botao).to_have_text("❚❚ Pausar música")
    page.locator("#musica-mini-tamanho").click()
    expect(mini).to_have_attribute("data-compacto","true")
    expect(page.locator("#musica-mini-volume")).to_be_hidden()
    expect(page.locator("body")).to_have_attribute("data-mesa-dock-musica","inferior")
    page.locator("#musica-fechar").click()
    expect(page.locator("#v-inicio")).to_be_visible()
    expect(mini).to_be_visible()
    assert page.evaluate("!musicaGlobal.paused")
    page.locator("#musica-mini-fechar").click()
    expect(mini).to_be_hidden()
    assert page.evaluate("musicaGlobal.paused")
    assert not erros, erros
    page.close()


if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width, mobile in [(320,True),(390,True),(960,False),(1280,False)]:
            testar(browser,width,mobile)
            print(f"Música ambiente: {width}px OK")
        browser.close()
