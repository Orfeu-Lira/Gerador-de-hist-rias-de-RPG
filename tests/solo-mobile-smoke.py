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
GENERATED = dict(id=12, criado_em=NOW, genero="Fantasia épica", tom="Épico", conteudo={"titulo":"O farol de bruma","gancho":"A névoa esconde o último navio."})
CAMPAIGN = dict(id=1, titulo=TITLE, turno_atual=1, atualizado_em=NOW, progressao="xp", personagem_id=5)
ARCHIVED = dict(id=2, titulo="A ponte esquecida", encerrada=True, encerradaEm=NOW)
ALLY = dict(nome="Coruja das Cinzas", tipo="familiar", descricao="Vigia da biblioteca.", ativo=True,
            pv=10, pvMax=10, visual={"forma": "ave"})
TORCH = dict(id="tocha", nome="Tocha", quantidade=1, nivelMin=1, origem="aventura")
ROPE = dict(nome="Corda", quantidade=1, origem="ficha")
BOOK_SPELL = dict(id="escudo", nome="Escudo", circulo=1, grimorio=True, preparada=True)
FICHA = dict(inventario=[TORCH, ROPE], feiticos=[BOOK_SPELL], habilidades=[], evolucao=[])
RECURSOS = dict(pv=7, pvMax=7, mana=10, manaMax=10, nivel=1, dnd=True, itens=[TORCH], habilidades=[],
                grimorio=dict(conhecidas=[BOOK_SPELL], preparadas=["escudo"], max=[2, 1], gastos=[0, 0],
                              modo="mana", limite=1, permissao="fechada"))
TYPES = {".svg": "image/svg+xml",".html": "text/html", ".css": "text/css", ".js": "application/javascript"}


def open_page(browser, width, logged_in, height=844, large_text=False, motion=None, mobile_emulation=False):
    page = browser.new_page(viewport={"width": width, "height": height}, service_workers="block",
                            reduced_motion=motion or ("no-preference" if width in (320, 390) and logged_in else "reduce"),
                            has_touch=width < 851, is_mobile=mobile_emulation)
    page.set_default_timeout(7000)
    errors, created = [], []
    persisted = {}
    roll_count = 0
    saved_rolls = []
    diario = {"notas": "", "revisaoNotas": 0, "objetivos": [], "cenas": []}
    houve_conflito = False
    test = {"nome": "Examinar fechadura", "dado": 20, "quantidade": 1, "modificador": 3,
            "dificuldade": 12, "explicacao": "A fechadura está escondida.", "tipo": "teste"}
    page.add_init_script("""window.mesaMotionEvents = [];
        window.mesaPortalStarts = [];
        document.addEventListener('animationstart', event => {
            window.mesaMotionEvents.push(event.animationName);
            if (event.animationName === 'mesa-d20-orbitar') window.mesaPortalStarts.push(Boolean(document.querySelector('#mesa-abertura')));
        });""")
    if large_text:
        page.add_init_script("localStorage.setItem('mesa-a11y-v1', JSON.stringify({fonte:true,movimento:true}));")
    if width == 1280:
        page.add_init_script("localStorage.setItem('mesa-preferencias-v1', JSON.stringify({tema:'escuro'}));")
    page.on("pageerror", lambda error: errors.append(str(error)))

    def route_request(route):
        nonlocal roll_count, houve_conflito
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
                "/api/solo/campanhas/1": {"campanha": CAMPAIGN, "diario": diario, "companheiros": [ALLY],
                    "xp": {"personagem": "Guardião das Bibliotecas", "nivel": 1, "total": 30,
                           "proximo": 300, "base": 0},
                    "recursos": RECURSOS, "fichaSolo": FICHA,
                    "mensagens": [{"papel": "mestre", "texto": "Você chega à biblioteca." +
                                   (" Uma longa estante guarda os relatos antigos desta região." * 18),
                                   "numero": i} for i in range(1, 4)]},
                "/api/solo/campanhas/2": {"campanha": ARCHIVED, "mensagens": []},
                "/api/comunidade/notificacoes": {"itens": []},
                "/api/aventuras": [GENERATED],
            }.get(location, [])
            if location == "/api/solo/campanhas/1" and persisted:
                payload["campanha"] = dict(CAMPAIGN, recursos={"preferencias": persisted})
            if location in ("/api/solo/campanhas/1", "/api/solo/campanhas/2") and saved_rolls:
                payload["mensagens"].extend(saved_rolls if location.endswith("/1") else saved_rolls[:1])
                payload["mensagens"].append({"papel": "jogador", "tipo": "acao", "numero": 9,
                                             "texto": "[Rolagem validada pelo servidor: anotação antiga.]"})
                payload["mensagens"].append({"papel": "mestre", "tipo": "acao", "numero": 9,
                                             "texto": "Continuação da cena."})
            if location == "/api/solo/campanhas/1/diario":
                assert route.request.method == "PATCH"
                op = json.loads(route.request.post_data)
                if op["tipo"] == "notas":
                    if op["texto"] == "Rascunho concorrente" and not houve_conflito:
                        houve_conflito = True
                        diario["notas"] = "Alteração em outro dispositivo"
                        diario["revisaoNotas"] += 1
                    if diario["revisaoNotas"] != op["revisao"]:
                        return route.fulfill(status=409, json={"codigo": "notas_conflito", "erro": "As notas mudaram.", "diario": diario})
                    diario["notas"] = op["texto"]
                    diario["revisaoNotas"] += 1
                elif op["tipo"] == "objetivo-novo":
                    diario["objetivos"].append({"id": "objetivo-1", "texto": op["texto"], "feito": False})
                elif op["tipo"] == "objetivo-marcar":
                    diario["objetivos"][0]["feito"] = op["feito"]
                elif op["tipo"] == "objetivo-remover":
                    diario["objetivos"].clear()
                elif op["tipo"] == "cena":
                    if op["salvar"]:
                        diario["cenas"].append(op["numero"])
                    else:
                        diario["cenas"].remove(op["numero"])
                payload = {"diario": diario}
            if location == "/api/solo/campanhas/1/preferencias":
                persisted.update(json.loads(route.request.post_data)["preferencias"])
                payload = {"preferencias": persisted}
            if location == "/api/solo/campanhas/1/turnos":
                turn = json.loads(route.request.post_data)
                if turn["tipo"] == "rolagem":
                    roll_count += 1
                    outcomes = [
                        {"valores": [14], "total": 17, "passou": True, "comparacao": {"primeiro": 4, "segundo": 14, "escolhido": 14}},
                        {"valores": [20], "total": 23, "passou": True, "criticoNatural": True},
                        {"valores": [1], "total": 4, "passou": False, "falhaNatural": True},
                    ]
                    payload = {"narracao": "Você encontrou a entrada.", "numero": 5, "teste": None,
                               "recursos": RECURSOS, "fichaSolo": FICHA,
                               "rolagem": {"nome": test["nome"], "modificador": 3, "dificuldade": 12,
                                           **outcomes[(roll_count - 1) % len(outcomes)]}}
                    saved_rolls.append({"papel": "jogador", "tipo": "acao", "numero": roll_count + 3,
                                        "texto": "[Rolagem validada pelo servidor: novo resultado.]",
                                        "rolagem": {"dado": 20, "expressao": "1d20 + 3", **payload["rolagem"]}})
                else:
                    payload = {"narracao": "O Mestre pede um teste.", "numero": 4, "teste": test, "recursos": RECURSOS, "fichaSolo": FICHA}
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
    for width, mobile in ((390, True), (1280, False)):
        page, errors, _ = open_page(browser, width, True, 840, motion="no-preference", mobile_emulation=mobile)
        portal = page.locator(".mesa-portal-arte img")
        expect(portal).to_be_visible()
        page.wait_for_function("window.mesaPortalStarts.length >= 1")
        assert page.evaluate("window.mesaPortalStarts") == [False], "O dado começou por baixo da abertura"
        page.wait_for_function("""() => {
            const transform = getComputedStyle(document.querySelector('.mesa-portal-arte img')).transform;
            return transform !== 'none' && transform !== 'matrix(1, 0, 0, 1, 0, 0)';
        }""")
        if mobile:
            assert portal.bounding_box()["width"] >= 85, "O d20 no celular ficou pequeno demais"
        nav = "#mesa-mobile-nav" if mobile else "#nav"
        page.locator(".mesa-home-modos").get_by_role("button", name="Criar NPC").click()
        expect(page.locator("#f-gerar-npc")).to_be_visible()
        page.locator(nav + " button[data-tela=inicio]").click()
        page.wait_for_function("window.mesaPortalStarts.length >= 2")
        assert not any(page.evaluate("window.mesaPortalStarts"))
        assert not errors, errors
        page.close()
    for width, mobile in ((390, True), (1280, False)):
        page, errors, _ = open_page(browser, width, True, height=590, motion="reduce", mobile_emulation=mobile)
        other = dict(CAMPAIGN, id=22, titulo="A masmorra dos ecos")
        drafts_path = HOST + "/api/solo/campanhas"
        def lista_dupla(route):
            if "encerradas" in route.request.url:
                return route.fallback()
            return route.fulfill(json=[CAMPAIGN, other])
        page.route(re.compile(re.escape(drafts_path) + r"(?:\?.*)?$"), lista_dupla)
        page.route(drafts_path + "/22", lambda route: route.fulfill(json={"campanha": other, "mensagens": []}))
        page.locator("#mesa-cookies-entendi").click()
        home = page.locator("#v-inicio")
        home.get_by_role("button", name="Jogar RPG Solo").click()
        saved = page.get_by_role("button", name=TITLE)
        campo, tipo, aviso = (page.locator("#solo-" + k) for k in ("acao", "tipo", "rascunho-aviso"))
        saved.click()
        grupo = page.locator("#solo-aliados")
        resumo = grupo.locator("summary")
        expect(resumo).to_contain_text("Companheiros · 1")
        expect(grupo.locator(".solo-aliado-card")).to_be_hidden()
        conversa = page.locator("#solo-mensagens")
        expect(conversa).to_be_visible()
        fechado = grupo.bounding_box()["height"]
        assert conversa.bounding_box()["height"] >= 192
        resumo.click()
        expect(grupo.get_by_text(ALLY["nome"])).to_be_visible()
        assert grupo.bounding_box()["height"] > fechado + 35
        assert conversa.bounding_box()["height"] >= 192
        grupo.get_by_role("button", name="Detalhes do grupo").click()
        expect(page.locator("#solo-aliados-dialog")).to_contain_text(ALLY["descricao"])
        expect(page.locator("#solo-aliados-dialog")).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.locator("#solo-aliados-dialog")).to_be_hidden()
        resumo.focus()
        resumo.press("Enter")
        expect(grupo.locator(".solo-aliado-card")).to_be_hidden()
        assert conversa.bounding_box()["height"] >= 192
        tipo.select_option("ajuste")
        texto = "Pode repetir o nome da guardiã?"
        campo.fill(texto)
        expect(aviso).to_have_text("Rascunho salvo nesta aba.")
        page.locator("#solo-voltar").click()
        page.get_by_role("button", name=other["titulo"]).click()
        expect(campo).to_have_value("")
        expect(tipo).to_have_value("acao")
        expect(aviso).to_be_hidden()
        campo.fill("Abro a porta da masmorra.")
        page.locator("#solo-voltar").click()
        saved.click()
        expect(campo).to_have_value(texto)
        expect(tipo).to_have_value("ajuste")

        page.reload(wait_until="domcontentloaded", timeout=30000)
        if home.is_visible():
            home.get_by_role("button", name="Jogar RPG Solo").click()
        saved.click()
        expect(campo).to_have_value(texto)
        expect(tipo).to_have_value("ajuste")
        expect(aviso).to_have_text("Rascunho recuperado nesta aba.")
        def falhar_envio(route):
            assert json.loads(route.request.post_data) == {"acao": texto, "tipo": "ajuste", "uso": None}
            return route.fulfill(status=503, json={"erro": "Mestre indisponível no teste."})
        page.route(drafts_path + "/1/turnos", falhar_envio)
        page.locator("#solo-enviar").click()
        expect(page.locator("#solo-jogo-alerta")).to_contain_text("Mestre indisponível no teste.")
        expect(campo).to_have_value(texto)
        page.locator("#solo-voltar").click()
        saved.click()
        expect(campo).to_have_value(texto)
        page.unroute(drafts_path + "/1/turnos", falhar_envio)
        page.locator("#solo-enviar").click()
        expect(campo).to_have_value("")
        expect(aviso).to_be_hidden()
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.locator("#solo-voltar").click()
        saved.click()
        expect(campo).to_have_value("")
        page.locator("#solo-voltar").click()
        page.get_by_role("button", name=other["titulo"]).click()
        expect(campo).to_have_value("Abro a porta da masmorra.")
        campo.fill("")
        expect(aviso).to_be_hidden()
        page.locator("#solo-voltar").click()
        page.get_by_role("button", name=other["titulo"]).click()
        expect(campo).to_have_value("")
        assert not errors, errors
        page.close()
    for width, height, large_text in ((320, 620, True), (390, 800, False), (1280, 844, False)):
        print(f"Testando {width}×{height}, texto ampliado: {large_text}", flush=True)
        page, errors, created = open_page(browser, width, True, height, large_text)
        home = page.locator(".mesa-home-modos")
        expect(home.get_by_role("button")).to_have_count(4)
        expect(home.get_by_role("button", name="Campanhas online")).to_be_visible()
        expect(home.get_by_role("button").first).to_contain_text("Jogar RPG Solo")
        expect(home.locator(".mesa-home-destaque")).to_contain_text("Mestre IA")
        expect(page.locator("body")).to_have_css("--console-ice", "#f5d18a")
        assert home.evaluate("element => getComputedStyle(element.querySelector('button')).backgroundImage.includes('linear-gradient')")
        portal = page.locator(".mesa-portal-arte img")
        expect(portal).to_be_visible()
        page.wait_for_function("document.querySelector('.mesa-portal-arte img').naturalWidth > 0")
        expect(portal).to_have_css("animation-name", "mesa-d20-orbitar" if width == 390 else "none")
        expect(page.locator(".mesa-portal-orbita")).to_have_css("animation-name", "mesa-runa-orbita" if width == 390 else "none")
        if width != 390:
            assert page.evaluate("window.mesaPortalStarts") == [], "A redução de movimento deve impedir o efeito"

        if os.getenv("MESA_SCREENSHOTS") and width in (390, 1280):
            page.screenshot(path=f"/tmp/mesa-home-{width}.png", full_page=True)
        home.get_by_role("button", name="Criar NPC").click()
        expect(page.locator("#f-gerar-npc")).to_be_visible()
        page.locator(("#mesa-mobile-nav" if width < 851 else "#nav") + " button[data-tela=inicio]").click()
        page.get_by_role("button", name=re.compile("^Minhas aventuras Revise")).click()
        biblioteca = page.locator("#v-historico")
        expect(biblioteca.get_by_role("heading", name="Minhas aventuras")).to_be_visible()
        geradas = biblioteca.get_by_role("tab", name="Histórias geradas")
        solo = biblioteca.get_by_role("tab", name="Solo em andamento")
        expect(geradas).to_have_attribute("aria-selected", "true")
        biblioteca.get_by_role("button", name="Abrir história: O farol de bruma").click()
        expect(page.locator("#saida-hist")).to_contain_text("A névoa esconde o último navio.")
        if width == 390:
            primeira = [True]
            def falhar_primeira_leitura(route):
                if primeira[0]:
                    primeira[0] = False
                    route.fulfill(status=503, json={"erro":"Falha simulada"})
                else:
                    route.fallback()
            page.route(HOST + "/api/solo/campanhas", falhar_primeira_leitura)
        geradas.focus()
        geradas.press("ArrowRight")
        expect(solo).to_be_focused()
        expect(solo).to_have_attribute("aria-selected", "true")
        expect(page.locator("#biblioteca-geradas")).to_be_hidden()
        if width == 390:
            expect(biblioteca.get_by_role("status")).to_contain_text("Não foi possível carregar as campanhas Solo.")
            biblioteca.get_by_role("button", name="Tentar novamente").click()
            page.unroute(HOST + "/api/solo/campanhas", falhar_primeira_leitura)
        retomar = biblioteca.get_by_role("button", name="Retomar campanha: " + TITLE)
        expect(retomar).to_be_visible()
        expect(biblioteca.get_by_role("button", name=re.compile(ARCHIVED["titulo"]))).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        retomar.click()
        expect(page.locator("#solo-jogo-titulo")).to_have_text(TITLE)
        expect(page.locator("#solo-mensagens")).to_contain_text("Você chega à biblioteca.")
        expect(page.locator("#solo-form")).to_be_hidden()
        assert not created, "Retomar não deve criar outra campanha"
        page.get_by_role("button", name="Voltar para Minhas aventuras").click()
        expect(retomar).to_be_visible()
        expect(solo).to_have_attribute("aria-selected", "true")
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
        expect(title).to_be_visible()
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
        expect(page.locator("#solo-primeiro-passo")).to_be_visible()
        if width == 390:
            page.locator("#solo-diario-atalho").click()
            dialogo = page.get_by_role("dialog", name="Diário da campanha")
            expect(dialogo).to_be_visible()
            notas = dialogo.get_by_label("O que vale lembrar?")
            notas.fill("A coroa abre o portão.")
            dialogo.get_by_role("button", name="Salvar notas").click()
            expect(dialogo.get_by_role("status")).to_have_text("Diário salvo.")
            notas.fill("Rascunho concorrente")
            dialogo.get_by_role("button", name="Salvar notas").click()
            expect(dialogo.locator("#solo-diario-notas-salvas")).to_have_text("Alteração em outro dispositivo")
            expect(notas).to_have_value("Rascunho concorrente")
            expect(dialogo.get_by_role("button", name="Salvar notas")).to_be_disabled()
            dialogo.get_by_role("button", name="Manter meu rascunho").click()
            dialogo.get_by_role("button", name="Salvar notas").click()
            expect(dialogo.get_by_role("status")).to_have_text("Diário salvo.")
            dialogo.get_by_label("Novo objetivo").fill("Encontrar a coroa")
            dialogo.get_by_role("button", name="Adicionar objetivo").click()
            check = dialogo.get_by_role("checkbox", name="Encontrar a coroa")
            expect(check).to_be_visible()
            check.check()
            expect(dialogo.locator("#solo-diario-progresso")).to_have_text("1 de 1 concluídos.")
            page.keyboard.press("Escape")
            marcador = page.locator("[data-diario-marca='1']")
            marcador.click()
            expect(marcador).to_have_attribute("aria-pressed", "true")
            page.locator("#solo-diario-atalho").click()
            cena = dialogo.get_by_role("button", name=re.compile("^Cena 1"))
            expect(cena).to_be_visible()
            cena.click()
            expect(dialogo).to_be_hidden()
            expect(page.locator("[data-diario-cena='1']")).to_be_focused()
            page.locator("#solo-voltar").click()
            saved.click()
            page.locator("#solo-diario-atalho").click()
            expect(notas).to_have_value("Rascunho concorrente")
            expect(check).to_be_checked()
            expect(cena).to_be_visible()
            page.keyboard.press("Escape")
            campo = page.locator("#solo-acao")
            page.locator("#solo-exemplo-acao").click()
            expect(campo).to_have_value("Observo o ambiente ao meu redor, procurando algo fora do comum.")
            expect(campo).to_be_focused()
            assert not page.locator(".solo-mensagem.jogador").count()
            campo.fill("Meu rascunho.")
            page.locator("#solo-exemplo-acao").click()
            expect(campo).to_have_value("Meu rascunho.")
            page.locator("#solo-recursos-atalho").click()
            page.get_by_role("button", name="Citar Corda na ação").click()
            expect(campo).to_have_value("Meu rascunho.\nQuero usar Corda para ")
            expect(page.locator("#solo-uso")).to_have_value("")
            page.locator("#solo-recursos-atalho").click()
            page.get_by_role("button", name="Usar Tocha na ação").click()
            expect(page.locator("#solo-uso")).to_have_value("item:tocha")
            expect(page.locator("#solo-recurso-selecionado")).to_contain_text("Tocha")
            page.locator("#solo-recursos-atalho").click()
            page.locator("[data-solo-colecao=feiticos]").click()
            page.get_by_label("Círculo de Escudo").select_option("magia:escudo:2")
            page.get_by_role("button", name="Usar Escudo na ação").click()
            expect(page.locator("#solo-uso")).to_have_value("magia:escudo:2")
            expect(page.locator("#solo-recurso-selecionado")).to_contain_text("Escudo · 2º círculo")
            expect(campo).to_have_value("Meu rascunho.\nQuero usar Corda para ")
            page.locator("#solo-uso").select_option("")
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
            expect(card.locator(".solo-teste-primeiro")).to_be_visible()
            expect(page.locator("#solo-primeiro-passo")).to_be_hidden()
            page.evaluate("""() => {
                const messages=document.querySelector('#solo-mensagens');
                window.soloRevealOrder=[];
                const watcher=new MutationObserver(() => {
                    if (messages.querySelector('.solo-rolagem-resumo') && !window.soloRevealOrder.some(x=>x[0]==='dado')) window.soloRevealOrder.push(['dado',performance.now()]);
                    if (messages.textContent.includes('Você encontrou a entrada.') && !window.soloRevealOrder.some(x=>x[0]==='narração')) window.soloRevealOrder.push(['narração',performance.now()]);
                });
                watcher.observe(messages,{childList:true,subtree:true});
            }""")
            page.locator("#solo-ir-rolagem").click()
            expect(card.locator("[data-solo-rolar]")).to_be_focused()
            card.locator("[data-solo-rolar]").click()
            page.locator("#mesa-gesto-direto").click()
            expect(page.locator("#solo-passo-pendente")).to_be_hidden()
            expect(card).to_have_attribute("data-desfecho", "sucesso")
            expect(card.locator(".mesa-dado-numero")).to_have_text("14")
            expect(card.locator(".solo-rolagem-resumo")).to_contain_text("escolhido: 14")
            expect(card.locator(".solo-rolagem-total")).to_have_text("Total 17 · dificuldade 12")
            expect(page.locator(".solo-mensagem-rolagem")).to_contain_text("Sucesso")
            page.wait_for_function("window.mesaMotionEvents.includes('mesa-rolagem-luz')")
            expect(tip).to_contain_text("Dica: escreva o que você tenta")
            expect(page.locator("#solo-mensagens")).to_contain_text("Você encontrou a entrada.")
            page.wait_for_function("window.soloRevealOrder.length === 2")
            order = page.evaluate("window.soloRevealOrder")
            assert order[0][0] == "dado" and order[1][1] - order[0][1] >= 500, order
            for result, label, value in (("critico", "Acerto crítico", "20"), ("falha", "Falha automática", "1")):
                campo.fill("Tento mais uma vez.")
                page.locator("#solo-enviar").click()
                pending = page.locator(".solo-teste").last
                expect(pending.locator(".solo-teste-primeiro")).to_be_hidden()
                page.locator("#solo-ir-rolagem").click()
                pending.locator("[data-solo-rolar]").click()
                page.locator("#mesa-gesto-direto").click()
                expect(pending).to_have_attribute("data-desfecho", result)
                expect(pending.locator(".mesa-dado-numero")).to_have_text(value)
                expect(pending.locator(".solo-rolagem-desfecho")).to_contain_text(label)
                expect(page.locator("#solo-voltar")).to_be_enabled()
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
            expect(page.locator("#solo-primeiro-passo")).to_be_hidden()
            historico = page.locator(".solo-rolagem-registrada")
            expect(historico).to_have_count(3)
            expect(historico.first.locator(".mesa-dado-numero")).to_have_text("14")
            expect(historico.first.locator(".solo-rolagem-total")).to_have_text("Total 17 · dificuldade 12")
            expect(historico.nth(1)).to_contain_text("Acerto crítico")
            expect(historico.nth(2)).to_contain_text("Falha automática")
            expect(historico.first.locator(".mesa-dado-objeto")).to_have_css("animation-name", "none")
            expect(historico.locator("[data-solo-rolar]")).to_have_count(0)
            expect(page.locator("#solo-mensagens")).to_contain_text("anotação antiga.")
            expect(page.locator("#solo-mensagens")).not_to_contain_text("novo resultado.")
        page.locator("#solo-voltar").click()
        page.locator(".solo-arquivo summary").click()
        page.get_by_role("button", name=ARCHIVED["titulo"]).click()
        expect(page.locator("#solo-acao-form")).to_be_hidden()
        if width == 390:
            expect(page.locator(".solo-rolagem-registrada")).to_have_count(1)
            expect(page.locator(".solo-rolagem-registrada")).to_contain_text("Total 17")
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
