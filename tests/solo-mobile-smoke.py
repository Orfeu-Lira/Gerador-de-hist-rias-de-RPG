"""UI smoke test with a fake API. Run: python tests/solo-mobile-smoke.py (Playwright + Chromium)."""
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"
HOST = "https://mesa-ui.test"
TITLE = "O mistério da coroa de cristal e as aventuras dos viajantes esquecidos na cidade do Vale"
NOW = "2026-12-02T15:00:00Z"
CAMPAIGN = dict(id=1, titulo=TITLE, turno_atual=1, atualizado_em=NOW, progressao="xp", personagem_id=5)
ARCHIVED = dict(id=2, titulo="A ponte esquecida", encerrada=True, encerradaEm=NOW)
TYPES = {".svg": "image/svg+xml",".html": "text/html", ".css": "text/css", ".js": "application/javascript"}


def open_page(browser, width, logged_in, height=844, large_text=False):
    page = browser.new_page(viewport={"width": width, "height": height}, service_workers="block",
                            reduced_motion="no-preference" if width in (320, 390) and logged_in else "reduce", has_touch=width < 851)
    page.set_default_timeout(7000)
    errors, created = [], []
    persisted = {}
    test = {"nome": "Examinar fechadura", "dado": 20, "quantidade": 1, "modificador": 3,
            "dificuldade": 12, "explicacao": "A fechadura está escondida.", "tipo": "teste"}
    page.add_init_script("""window.mesaMotionEvents = [];
        document.addEventListener('animationstart', event => window.mesaMotionEvents.push(event.animationName));""")
    if large_text:
        page.add_init_script("localStorage.setItem('mesa-a11y-v1', JSON.stringify({fonte:true,movimento:true}));")
    if width == 1280:
        page.add_init_script("localStorage.setItem('mesa-preferencias-v1', JSON.stringify({tema:'escuro'}));")
    page.on("pageerror", lambda error: errors.append(str(error)))

    def route_request(route):
        url = urlsplit(route.request.url)
        if url.netloc != "mesa-ui.test":
            return route.abort()
        location = url.path
        if location == "/config.js":
            return route.fulfill(content_type="application/javascript",
                                 body="window.MESA_CONFIG = {apiBaseUrl: location.origin};")
        if location.startswith("/api/"):
            payload = {
                "/api/eu": {"logado": logged_in, "nome": "Orfeu", "papel": "usuario", "perfilSessao": "fake"},
                "/api/solo/campanhas": [ARCHIVED] if "encerradas" in url.query else [CAMPAIGN],
                "/api/solo/campanhas/1": {"campanha": CAMPAIGN,
                    "xp": {"personagem": "Guardião das Bibliotecas", "nivel": 1, "total": 30,
                           "proximo": 300, "base": 0},
                    "recursos": {"pv": 7, "pvMax": 7, "mana": 10, "manaMax": 10, "nivel": 1,
                                 "dnd": True, "itens": [], "habilidades": []},
                    "mensagens": [{"papel": "mestre", "texto": "Você chega à biblioteca." +
                                   (" Uma longa estante guarda os relatos antigos desta região." * 18),
                                   "numero": i} for i in range(1, 4)]},
                "/api/solo/campanhas/2": {"campanha": ARCHIVED, "mensagens": []},
                "/api/comunidade/notificacoes": {"itens": []},
            }.get(location, [])
            if location == "/api/solo/campanhas/1" and persisted:
                payload["campanha"] = dict(CAMPAIGN, recursos={"preferencias": persisted})
            if location == "/api/solo/campanhas/1/preferencias":
                persisted.update(json.loads(route.request.post_data)["preferencias"])
                payload = {"preferencias": persisted}
            if location == "/api/solo/campanhas/1/turnos":
                turn = json.loads(route.request.post_data)
                if turn["tipo"] == "rolagem":
                    payload = {"narracao": "Você encontrou a entrada.", "numero": 5, "teste": None,
                               "rolagem": {"nome": test["nome"], "valores": [14], "modificador": 3,
                                           "total": 17, "passou": True}}
                else:
                    payload = {"narracao": "O Mestre pede um teste.", "numero": 4, "teste": test}
            if location == "/api/solo/campanhas" and route.request.method == "POST":
                created.append(json.loads(route.request.post_data))
                payload = {"campanha": dict(CAMPAIGN, titulo=created[-1]["titulo"]),
                           "mestre": "A aventura começou na biblioteca."}
            return route.fulfill(json=payload)
        path = PUBLIC / location.lstrip("/") if location != "/" else PUBLIC / "index.html"
        if path.is_file():
            return route.fulfill(path=path, content_type=TYPES.get(path.suffix))
        route.fulfill(status=404)

    page.route("**/*", route_request)
    page.goto(HOST + "/", wait_until="domcontentloaded", timeout=30000)
    return page, errors, created


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"),
                                          args=["--no-sandbox"])
    page, errors, _ = open_page(browser, 390, False)
    login = page.locator("#f-login button[type=submit]")
    notice = page.locator("#mesa-cookies-aviso")
    expect(login).to_be_visible()
    expect(notice).to_be_visible()
    assert notice.bounding_box()["y"] >= login.bounding_box()["y"] + login.bounding_box()["height"]
    page.locator("#mesa-cookies-entendi").click()
    expect(notice).to_be_hidden()
    page.reload(wait_until="domcontentloaded", timeout=30000)
    expect(notice).to_be_hidden()
    assert not errors, errors
    page.close()
    for width, height, large_text in ((320, 620, True), (390, 800, False), (1280, 844, False)):
        print(f"Testando {width}×{height}, texto ampliado: {large_text}", flush=True)
        page, errors, created = open_page(browser, width, True, height, large_text)
        home = page.locator(".mesa-home-modos")
        expect(home.get_by_role("button")).to_have_count(3)
        expect(home.get_by_role("button").first).to_contain_text("Jogar RPG Solo")
        expect(home.locator(".mesa-home-destaque")).to_contain_text("Mestre IA")
        expect(page.locator("body")).to_have_css("--console-ice", "#f5d18a")
        assert home.evaluate("element => getComputedStyle(element.querySelector('button')).backgroundImage.includes('linear-gradient')")
        portal = page.locator(".mesa-portal-arte img")
        expect(portal).to_be_visible()
        page.wait_for_function("document.querySelector('.mesa-portal-arte img').naturalWidth > 0")
        expect(portal).to_have_css("animation-name", "mesa-d20-orbitar" if width == 390 else "none")
        expect(page.locator(".mesa-portal-orbita")).to_have_css("animation-name", "mesa-runa-orbita" if width == 390 else "none")

        if os.getenv("MESA_SCREENSHOTS") and width in (390, 1280):
            page.screenshot(path=f"/tmp/mesa-home-{width}.png", full_page=True)
        home.get_by_role("button", name="Criar NPC").click()
        expect(page.locator("#f-gerar-npc")).to_be_visible()
        page.locator(("#mesa-mobile-nav" if width < 851 else "#nav") + " button[data-tela=inicio]").click()
        home.get_by_role("button", name="Jogar RPG Solo").click()
        expect(page.locator("#solo-form")).to_be_hidden()
        saved = page.get_by_role("button", name=TITLE)
        expect(saved).to_be_visible()
        saved.click()
        expect(page.locator("#solo-mensagens")).to_contain_text("Você chega à biblioteca.")
        if width == 1280:
            expect(page.locator("body")).to_have_attribute("data-mesa-tema", "escuro")
            expect(page.locator(".solo-mensagem.mestre").first).to_have_css("background-color", "rgb(33, 49, 44)")
        if os.getenv("MESA_SCREENSHOTS") and width in (390, 1280):
            page.screenshot(path=f"/tmp/mesa-solo-{width}.png", full_page=True)
        assert "mesa-mensagem-entrada" not in page.evaluate("window.mesaMotionEvents"), "O histórico salvo não deve ser reanimado"
        title = page.locator("#solo-jogo-titulo")
        assert title.bounding_box()["width"] > (width - 50 if width < 851 else 140)
        hud = page.locator("#solo-resumo-recursos")
        expect(hud.get_by_role("progressbar")).to_have_count(3)
        if large_text:
            expect(page.locator("body")).to_have_class(re.compile("mesa-fonte-grande"))
        assert page.evaluate("""() => {
            const hudTop = document.querySelector('#solo-resumo-recursos').getBoundingClientRect().top;
            const buttons = ['#solo-voltar', '#solo-personagem-abrir', '#solo-menu-abrir', '#mesa-acessibilidade-abrir'];
            return buttons.every(selector => document.querySelector(selector).getBoundingClientRect().bottom <= hudTop);
        }"""), "O HUD encobre os botões no cabeçalho do Solo"
        if width < 851:
            messages = page.locator("#solo-mensagens")
            messages.evaluate("(element) => element.scrollTop = 0")
            latest = page.locator("#solo-ultima-mensagem")
            expect(latest).to_be_visible()
            transcript = messages.bounding_box()
            assert transcript["height"] >= 110, "A narração ficou sem espaço útil"
            assert latest.bounding_box()["y"] >= transcript["y"] + transcript["height"] - 1, (
                "O atalho para a mensagem recente encobre a narração"
            )
            latest.click()
            expect(latest).to_be_hidden()
        page.locator("#solo-menu-abrir").click()
        expect(page.locator("#solo-menu-dialog")).to_be_visible()
        page.locator("#solo-ajustes-abrir").click()
        expect(page.locator("#solo-ajustes-dialog")).to_be_visible()
        page.keyboard.press("Escape")
        page.locator("#solo-personagem-abrir").click()
        expect(page.locator("#solo-personagem-dialog")).to_be_visible()
        page.keyboard.press("Escape")
        page.locator("#mesa-acessibilidade-abrir").click()
        expect(page.locator("#mesa-acessibilidade-painel")).to_be_visible()
        if width == 390:
            contrast = page.locator("#mesa-alto-contraste")
            contrast.check()
            expect(page.locator("body")).to_have_class(re.compile("mesa-alto-contraste"))
            expect(page.locator("#solo-acao-form")).to_have_css("background-color", "rgb(255, 255, 255)")
            contrast.uncheck()
        page.locator("#mesa-acessibilidade-fechar").click()
        page.locator("#solo-guia-direto").click()
        expect(page.locator("#solo-guia-dialog")).to_be_visible()
        expect(page.locator("#solo-guia-dialog")).to_have_css("animation-name", "mesa-dialog-entrada" if width == 390 else "none")
        page.keyboard.press("Escape")
        tip = page.locator("#solo-modo-dica")
        expect(tip).to_contain_text("Dica: escreva o que você tenta")
        if width == 390:
            page.locator("#solo-tipo").select_option("ajuste")
            expect(tip).to_contain_text("fora do personagem")
            page.locator("#solo-tipo").select_option("acao")
            page.locator("#solo-acao").fill("Examino a fechadura.")
            page.locator("#solo-enviar").click()
            expect(tip).to_contain_text("o Mestre pediu um teste")
            page.wait_for_function("window.mesaMotionEvents.includes('mesa-mensagem-entrada')")
            card = page.locator(".solo-teste")
            expect(card).to_contain_text("A fechadura está escondida.")
            expect(card).to_contain_text("1d20 + 3")
            page.locator("#solo-ir-rolagem").click()
            expect(card.locator("[data-solo-rolar]")).to_be_focused()
            card.locator("[data-solo-rolar]").click()
            expect(page.locator("#solo-passo-pendente")).to_be_hidden()
            expect(page.locator(".solo-mensagem-rolagem")).to_contain_text("Sucesso")
            page.wait_for_function("window.mesaMotionEvents.includes('mesa-rolagem-luz')")
            expect(tip).to_contain_text("Dica: escreva o que você tenta")
            expect(page.locator("#solo-mensagens")).to_contain_text("Você encontrou a entrada.")
            page.locator("#solo-menu-abrir").click()
            page.locator("#solo-guia-abrir").click()
            tutorial = page.locator("#solo-guia-dialog")
            expect(tutorial).to_be_visible()
            expect(tutorial).to_contain_text("Você controla seu personagem.")
            page.locator("#solo-guia-preferencias").click()
            page.locator("#solo-editar-guia").select_option("nao")
            page.locator("#solo-preferencias-salvar").click()
            expect(page.locator("#solo-preferencias-status")).to_contain_text("Preferências salvas")
            expect(tip).not_to_contain_text("Dica:")
            page.keyboard.press("Escape")
            page.locator("#solo-voltar").click()
            saved.click()
            expect(tip).not_to_contain_text("Dica:")
        page.locator("#solo-voltar").click()
        page.locator(".solo-arquivo summary").click()
        page.get_by_role("button", name=ARCHIVED["titulo"]).click()
        expect(page.locator("#solo-acao-form")).to_be_hidden()
        page.locator("#solo-menu-abrir").click()
        expect(page.locator("#solo-preferencias-abrir")).to_be_hidden()
        page.keyboard.press("Escape")
        page.locator("#solo-voltar").click()
        page.locator("#solo-criar-btn").click()
        expect(page.locator("#solo-form")).to_be_visible()
        expect(page.locator("#solo-dificuldade")).to_be_hidden()
        page.locator(".solo-opcoes-criacao summary").click()
        page.locator("#solo-dificuldade").select_option("desafiadora")
        page.locator("#solo-titulo-campanha").fill("Biblioteca esquecida")
        page.locator("#solo-continuar-btn").click()
        page.locator("#solo-criar-btn").click()
        expect(page.locator("#solo-titulo-campanha")).to_have_value("Biblioteca esquecida")
        page.locator("#solo-criar").click()
        expect(page.locator("#solo-jogo-titulo")).to_have_text("Biblioteca esquecida")
        assert created[0]["preferencias"]["dificuldade"] == "desafiadora"
        assert created[0]["preferencias"]["guia"] == "sim"
        expect(tip).to_contain_text("Dica: escreva o que você tenta")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        assert not errors, errors
        page.close()
    browser.close()
print("Login mobile, atalhos, biblioteca Solo, opções, ficha, acessibilidade e criação: OK (320/390/1280 px).")
