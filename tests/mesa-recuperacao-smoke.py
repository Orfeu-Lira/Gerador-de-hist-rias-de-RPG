"""Exercita o fluxo público em navegadores simulados, sem enviar e-mails."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"
HOST = "https://mesa-reset.test"
TOKEN = "1" * 64

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM"),
                                args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width in (320, 390, 1280):
        page = browser.new_page(viewport={"width": width, "height": 900},
                                is_mobile=width < 800, has_touch=width < 800,
                                service_workers="block", reduced_motion="reduce")
        page.set_default_timeout(5000)
        page.add_init_script("localStorage.setItem('mesa-aviso-privacidade-v1','1');")
        errors, received = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        state = {"available": False, "used": False}

        def respond(route):
            url = urlsplit(route.request.url)
            if url.netloc != urlsplit(HOST).netloc:
                return route.abort()
            if url.path == "/config.js":
                return route.fulfill(content_type="application/javascript",
                                     body="window.MESA_CONFIG={apiBaseUrl:location.origin};")
            if url.path == "/api/eu":
                return route.fulfill(json={"logado": False})
            if url.path == "/api/senha/solicitar":
                received.append(route.request.post_data_json)
                if not state["available"]:
                    return route.fulfill(status=503, json={"erro":"Envio de links indisponível.",
                                                         "codigo":"recuperacao_indisponivel"})
                return route.fulfill(json={"mensagem":"Se o e-mail estiver cadastrado, confira também o spam."})
            if url.path == "/api/senha/redefinir":
                data = route.request.post_data_json
                received.append(data)
                if state["used"]:
                    return route.fulfill(status=400, json={"codigo":"link_invalido", "erro":"O link expirou."})
                state["used"] = True
                return route.fulfill(json={"ok":True})
            file = PUBLIC / (url.path.lstrip("/") or "index.html")
            return route.fulfill(path=file) if file.is_file() else route.fulfill(status=404)

        def submit(form):
            button = page.locator(f"#{form} button[type=submit]")
            if width < 800:
                button.click()
            else:
                button.press("Enter")

        page.route("**/*", respond)
        page.goto(HOST)
        page.wait_for_function("document.body.classList.contains('mesa-sem-sessao')")
        assert not errors, errors
        page.locator("#l-email").fill("jogador@example.test")
        page.locator("#ir-recuperar").click()
        expect(page.locator("#r-email")).to_be_focused()
        expect(page.locator("#r-email")).to_have_value("jogador@example.test")
        submit("f-recuperar")
        expect(page.locator("#recuperar-ajuda a")).to_be_visible()
        state["available"] = True
        submit("f-recuperar")
        expect(page.locator("#recuperar-status")).to_contain_text("spam")
        expect(page.locator("#recuperar-ajuda")).to_be_hidden()
        for sep in ("?origem=teste#", "?"):
            page.goto(HOST + "/" + sep + "reset_token=" + TOKEN)
            expect(page.locator("#nova-senha")).to_be_focused()
            assert TOKEN not in page.url
            page.locator("#nova-senha").fill("senha-ficticia123")
            page.locator("#nova-senha-confirmacao").fill("senha-ficticia456")
            submit("f-redefinir")
            expect(page.locator("#redefinir-status")).to_contain_text("não coincidem")
            page.locator("#nova-senha-confirmacao").fill("senha-ficticia123")
            submit("f-redefinir")
            if sep.endswith("#"):
                expect(page.locator("#aviso")).to_contain_text("Senha atualizada")
            else:
                expect(page.locator("#recuperar-status")).to_contain_text("expirou")
        assert received == [{"email":"jogador@example.test"}] * 2 + [{"token":TOKEN, "senha":"senha-ficticia123"}] * 2
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.close()
        print(f"{width}px: solicitação, falha, redefinição, link antigo e reuso")
    browser.close()
