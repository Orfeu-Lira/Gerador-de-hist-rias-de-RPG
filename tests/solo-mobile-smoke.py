"""UI smoke test with a fake API. Run: python tests/solo-mobile-smoke.py (Playwright + Chromium)."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"
HOST = "https://mesa-ui.test"
TITLE = "O castelo de cristal e as aventuras dos viajantes esquecidos"
NOW = "2026-12-02T15:00:00Z"
CAMPAIGN = dict(id=1, titulo=TITLE, turno_atual=1, atualizado_em=NOW, progressao="nenhuma")
ARCHIVED = dict(id=2, titulo="A ponte esquecida", encerrada=True, encerradaEm=NOW)
TYPES = {".html": "text/html", ".css": "text/css", ".js": "application/javascript"}


def open_page(browser, width, logged_in):
    page = browser.new_page(viewport={"width": width, "height": 844}, service_workers="block",
                            reduced_motion="reduce")
    page.set_default_timeout(7000)
    errors, created = [], []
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
                "/api/solo/campanhas/1": {"campanha": CAMPAIGN, "mensagens": [
                    {"papel": "mestre", "texto": "Você chega à biblioteca.", "numero": 1}
                ]},
                "/api/solo/campanhas/2": {"campanha": ARCHIVED, "mensagens": []},
                "/api/comunidade/notificacoes": {"itens": []},
            }.get(location, [])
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
    for width in (320, 390, 1280):
        print(f"Testando {width} px", flush=True)
        page, errors, created = open_page(browser, width, True)
        home = page.locator(".mesa-home-modos")
        expect(home.get_by_role("button")).to_have_count(3)
        home.get_by_role("button", name="Criar NPC").click()
        expect(page.locator("#f-gerar-npc")).to_be_visible()
        page.locator(("#mesa-mobile-nav" if width < 851 else "#nav") + " button[data-tela=inicio]").click()
        home.get_by_role("button", name="Jogar RPG Solo").click()
        expect(page.locator("#solo-form")).to_be_hidden()
        saved = page.get_by_role("button", name=TITLE)
        expect(saved).to_be_visible()
        saved.click()
        expect(page.locator("#solo-mensagens")).to_contain_text("Você chega à biblioteca.")
        title = page.locator("#solo-jogo-titulo")
        assert title.bounding_box()["width"] > (width - 50 if width < 851 else 140)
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
        page.locator("#mesa-acessibilidade-fechar").click()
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
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        assert not errors, errors
        page.close()
    browser.close()
print("Login mobile, atalhos, biblioteca Solo, opções, ficha, acessibilidade e criação: OK (320/390/1280 px).")
