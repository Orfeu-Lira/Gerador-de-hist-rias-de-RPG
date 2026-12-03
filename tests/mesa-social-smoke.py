"""Mocked community journeys. CHROMIUM=/path python tests/mesa-social-smoke.py."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"
HOST = "https://mesa-social-ui.test"
TYPES = {".svg": "image/svg+xml", ".html": "text/html", ".css": "text/css", ".js": "application/javascript"}
DATE = "2026-12-03T13:00:00Z"


def verificar(browser, width):
    mobile = width < 850
    page = browser.new_page(viewport={"width": width, "height": 680}, is_mobile=mobile,
                            has_touch=mobile, service_workers="block", reduced_motion="reduce")
    page.set_default_timeout(9000)
    errors, messages = [], [{"id":"1","minha":False,"criado_em":DATE,"texto":"Você vai jogar hoje?"}]
    page.on("pageerror", lambda error: errors.append(str(error)))

    def responder(route):
        u = urlsplit(route.request.url)
        if u.netloc != urlsplit(HOST).netloc:
            return route.abort()
        if u.path == "/config.js":
            return route.fulfill(content_type="application/javascript", body="window.MESA_CONFIG={apiBaseUrl:location.origin};")
        if u.path.startswith("/api/"):
            resposta = {
                "/api/eu": {"logado":True,"papel":"usuario","perfilSessao":"social-fixture","nome":"Orfeu"},
                "/api/conta/perfil/social": {"apelido":"orfeu","encontravel":True},
                "/api/comunidade/amigos": [{"apelido":"Lyra","estado":"aceita"},{"apelido":"Lumen","estado":"pendente","enviada":False}],
                "/api/comunidade/conversas": [{"apelido":"Lyra","nao_lidas":1},{"apelido":"Artemis","nao_lidas":0}],
                "/api/comunidade/mensagens": {"mensagens":messages,"mais":False},
                "/api/comunidade/fichas": {"enviadas":[],"recebidas":[{"id":"7","personagem":"Cartógrafa das Estrelas","apelido":"Lyra","ficha":{"classe":"Maga","nivel":4}}]},
                "/api/comunidade/notificacoes": {"mensagens":1,"avisos":[],"solicitacoes":1,"solicitantes":["Lumen"]},
                "/api/personagens": [{"id":"3","nome":"Sentinela"}],
                "/api/comunidade/buscar": [{"apelido":"Artemis"}],
            }.get(u.path, [])
            if u.path == "/api/comunidade/mensagens" and route.request.method == "POST":
                body = json.loads(route.request.post_data)
                assert body["apelido"] == "Lyra" and body["chave"]
                messages.append({"id":"2","minha":True,"criado_em":DATE,"texto":body["texto"]})
                resposta = {"ok":True}
            return route.fulfill(json=resposta)
        alvo = PUBLIC / (u.path.lstrip("/") or "index.html")
        if alvo.is_file():
            if alvo.name == "index.html":
                html = alvo.read_text()
                if "mesa-social.css" not in html:
                    html = html.replace("</head>", '<link rel="stylesheet" href="/mesa-social.css"></head>')
                return route.fulfill(body=html, content_type="text/html")
            return route.fulfill(path=alvo, content_type=TYPES.get(alvo.suffix))
        return route.fulfill(status=404)

    def navegar(tela):
        if mobile: page.locator("#menu-abrir-mobile").click()
        page.locator(f"#nav button[data-tela={tela}]").click()

    def largura_legivel():
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")

    page.route("**/*", responder)
    page.goto(HOST, wait_until="domcontentloaded")
    page.locator("#mesa-cookies-entendi").click()
    navegar("amigos")
    amigos = page.locator("#v-amigos")
    expect(amigos).to_be_visible()
    expect(amigos.locator("#amigos-recebidas")).to_contain_text("Lumen")
    expect(amigos.locator("#amigos-lista")).to_contain_text("Lyra")
    amigos.locator("#amigos-termo").fill("Arte")
    amigos.get_by_role("button", name="Pesquisar").click()
    expect(amigos.locator("#amigos-resultados")).to_contain_text("Artemis")
    largura_legivel()
    navegar("mensagens")
    conversa = page.locator("#v-mensagens")
    expect(conversa.locator("#mensagens-historico")).to_be_hidden()
    conversa.get_by_role("button", name="Lyra · 1 não lidas").click()
    expect(conversa.locator("#mensagens-historico")).to_contain_text("Você vai jogar hoje?")
    expect(conversa.get_by_role("button", name="Lyra · 1 não lidas")).to_have_attribute("aria-pressed","true")
    assert conversa.locator("#mensagens-historico").bounding_box()["height"] >= 250
    conversa.locator("#mensagens-texto").fill("Sim, na próxima rodada.")
    conversa.get_by_role("button", name="Enviar mensagem").click()
    expect(conversa.locator(".mesa-chat-bolha.minha")).to_contain_text("Sim, na próxima rodada.")
    largura_legivel()
    navegar("compartilhadas")
    expect(page.locator("#fichas-recebidas")).to_contain_text("Cartógrafa das Estrelas")
    expect(page.locator("#fichas-recebidas")).to_contain_text("Somente visualização")
    largura_legivel()
    page.evaluate("document.body.classList.add('mesa-alto-contraste')")
    page.locator("#notificacoes-abrir").click()
    expect(page.locator("#notificacoes-painel")).to_have_css("background-color","rgb(255, 255, 255)")
    expect(page.locator("#notificacoes-lista")).to_contain_text("Mensagens não lidas")
    largura_legivel()
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as tool:
        browser = tool.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width in [320,390,1280]:
            print(f"Comunidade: {width}px")
            verificar(browser,width)
        browser.close()
