"""Responsive audit of Mesa routes against an isolated, simulated account."""
import os
import re
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"
HOST = "https://mesa-layout.test"
NOW = "2026-12-03T13:00:00Z"
AUDIT_CONTROLES = (Path(__file__).with_name("controles-visuais.cjs")).read_text()


def verificar(browser, width, admin=False):
    mobile = width < 850
    page = browser.new_page(viewport={"width": width, "height": 720}, is_mobile=mobile,
                            has_touch=mobile, service_workers="block", reduced_motion="reduce")
    page.set_default_timeout(5000)
    requests, errors, visited = Counter(), [], []
    page.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=HOST)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("localStorage.setItem('mesa-aviso-privacidade-v1','1');")
    falha_publicacoes = False
    data = {
        "/api/eu": {"logado": True, "papel": "admin" if admin else "usuario",
                    "perfilSessao": "teste", "nome": "Orfeu"},
        "/api/publico/informacoes": {"config": {}, "avisos": [
            {"categoria": "novidade", "titulo": "Correções no Mesa", "corpo": "Primeiro item.\nSegundo item.", "criado_em": NOW},
            {"categoria": "aviso", "titulo": "Comunicado da comunidade", "corpo": "Um aviso anterior.", "criado_em": NOW}],
            "conteudos": [{"categoria": "artigo", "titulo": "Como começar", "corpo": "Escolha o personagem.", "criado_em": NOW}]},
        "/api/aventuras": [{"id": 1, "genero": "Fantasia épica", "tom": "Misterioso", "criado_em": NOW,
                             "conteudo": {"titulo": "Uma expedição para além das Montanhas de Prata"}}],
        "/api/personagens": [{"id": 2, "nome": "A guardiã das Montanhas de Prata",
                               "dados": {"nome": "A guardiã das Montanhas de Prata", "nivel": 2, "cenario": "Fantasia épica", "classe": "Mago"}}],
        "/api/personagens/2/xp": {"xp": {}, "historico": []},
        "/api/conta/perfil": {"nome": "Orfeu", "limite": 5, "restantes": 4},
        "/api/conta/perfil/social": {"apelido": "Orfeu", "encontravel": True},
        "/api/comunidade/notificacoes": {"avisos": [], "mensagens": 0},
        "/api/comunidade/amigos": [{"apelido": "Lyra", "estado": "aceita"}],
        "/api/comunidade/mensagens": {"mensagens": [
            {"id": str(i), "minha": False, "criado_em": NOW, "texto": f"Mensagem {i}: " + "Uma pista para a aventura. " * 6}
            for i in range(1, 14)], "mais": False},
        "/api/comunidade/mensagens/lidas": {"ok": True},
        "/api/comunidade/conversas": [{"apelido": "Lyra", "nao_lidas": 0}],
        "/api/comunidade/fichas": {"enviadas": [], "recebidas": []},
        "/api/suporte": [{"assunto": "Dúvida sobre as fichas", "status": "aberto", "criado_em": NOW,
                           "mensagem": "Mensagem de teste.", "resposta": "Resposta de teste."}],
    }

    def responder(route):
        u = urlsplit(route.request.url)
        if u.netloc != urlsplit(HOST).netloc:
            return route.abort()
        requests[u.path] += 1
        if u.path == "/api/publico/informacoes" and falha_publicacoes:
            return route.fulfill(status=503, json={"erro": "Indisponível"})
        if u.path == "/config.js":
            return route.fulfill(content_type="application/javascript", body="window.MESA_CONFIG={apiBaseUrl:location.origin};")
        if u.path.startswith("/api/"):
            return route.fulfill(json=data.get(u.path, []))
        alvo = PUBLIC / (u.path.lstrip("/") or "index.html")
        if alvo.is_file():
            return route.fulfill(path=alvo)
        return route.fulfill(status=404)

    def medir(tela):
        alvo = page.locator("#v-" + tela)
        expect(alvo).to_be_visible()
        width_actual, width_available = page.evaluate("[document.documentElement.scrollWidth, innerWidth]")
        overflow = alvo.evaluate("""node => [...node.querySelectorAll('input, select, textarea, button, h1, h2, h3')]
           .filter(e => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1)
           .map(e => e.id || e.textContent.trim().slice(0, 25))""")
        if os.getenv("AUDIT_SHOTS"):
            path = Path(os.environ["AUDIT_SHOTS"])
            path.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=path / f"{width}-{tela}.png", animations="disabled")
        if os.getenv("AUDIT_BASELINE"):
            if width_actual > width_available or overflow:
                print(f"  {tela}: {width_actual}/{width_available}, controles={overflow}")
        else:
            assert width_actual <= width_available + 1, (tela, width_actual, width_available)
            assert not overflow, (tela, overflow)
        # Confere cor de texto e contorno nas ações de maior prioridade em cada estado.
        controles = page.evaluate(AUDIT_CONTROLES, f"#v-{tela} button.principal, #v-{tela} summary")
        for c in controles:
            if c["disabled"]:
                assert c["tipoBorda"] == "dashed", (tela,c)
            else:
                assert c["contraste"] >= 4.5 and c["larguraBorda"] >= 1, (tela,c)
                assert c["altura"] >= 43.9, (tela,c)
        if tela in ("gerador","amigos","musica","tutorial","suporte") and width==390:
            selecao=f"#v-{tela} button.principal:not(:disabled), #v-{tela} summary"
            page.evaluate("document.body.dataset.mesaTema='escuro'")
            assert all(c["contraste"]>=4.5 for c in page.evaluate(AUDIT_CONTROLES,selecao)),(tela,"escuro")
            page.evaluate("document.body.classList.add('mesa-alto-contraste')")
            assert all(c["contraste"]>=7 for c in page.evaluate(AUDIT_CONTROLES,selecao)),(tela,"alto contraste")
            page.evaluate("document.body.classList.remove('mesa-alto-contraste'); document.body.dataset.mesaTema='claro'")
        if os.getenv("AUDIT_CONTROLES"):
            todos=page.evaluate(AUDIT_CONTROLES,f"#v-{tela} button:not(.dado,.link)")
            criticos=[(x["id"],round(x["contraste"],2)) for x in todos if x["contraste"]<4.5 and not x["disabled"]]
            print(f"{width}/{tela} {len(todos)} controles, contraste insuficiente: {criticos}",flush=True)
        visited.append(tela)

    def navegar(tela, modo=None):
        if mobile:
            page.locator("#menu-abrir-mobile").click()
        selector = f'#nav button[data-tela="{tela}"]'
        if modo is not None:
            selector += f'[data-modo-gerador="{modo}"]'
        page.locator(selector).click()
        medir(tela)

    page.route("**/*", responder)
    page.goto(HOST)
    medir("inicio")
    expect(page.locator("#v-inicio").get_by_role("button", name=re.compile("Campanhas online"))).to_be_visible()
    expect(page.locator("#v-inicio").get_by_role("button", name=re.compile("Música da mesa"))).to_be_visible()
    for tela, modo in [("gerador", "false"), ("gerador", "true"), ("solo", None),
                       ("campanhas", None), ("historico", None), ("personagens", None),
                       ("assistente", None), ("dados", None), ("musica", None), ("improviso", None), ("amigos", None),
                       ("compartilhadas", None), ("mensagens", None), ("novidades", None),
                       ("tutorial", None), ("suporte", None), ("perfil", None), ("opcoes", None),
                       ("instalar", None)]:
        navegar(tela, modo)
        if tela == "solo":
            expect(page.locator("#solo-lista")).to_contain_text("Você ainda não tem campanhas")
            # Entrar no Solo para continuar não baixa as fichas usadas só na criação.
            assert requests["/api/personagens"] == 0
            page.locator("#solo-criar-btn").click()
            expect(page.locator("#solo-personagem option").last).to_have_text("A guardiã das Montanhas de Prata · Mago")
            page.locator("#solo-continuar-btn").click()
        if tela == "historico":
            page.locator("#biblioteca-tab-solo").click()
            medir(tela)
        if tela == "personagens":
            expect(page.locator("#personagens-lista")).to_contain_text("Montanhas de Prata")
            page.locator("#personagens-lista button").click()
            for id_aba in ["identidade", "atributos", "inventario", "habilidades", "historia"]:
                aba = page.locator("#aba-" + id_aba)
                if aba.is_visible():
                    aba.click()
                    medir(tela)
        if tela == "dados":
            expect(page.locator("#dados-configuracao")).not_to_have_attribute("open", "")
            page.locator("#dados button", has_text="d20").click()
            page.locator("#mesa-gesto-direto").click()
            expect(page.locator("#total")).to_have_text(re.compile(r"^([1-9]|1[0-9]|20)$"))
            page.locator("#dados-configuracao summary").click()
            page.locator("#dados-tipo").select_option("dano")
            page.locator("#dados-critico").check()
            expect(page.locator("#dados-modo-ativo")).to_have_text("Modo: Dano")
            page.locator("#dados button", has_text="d6").click()
            page.locator("#mesa-gesto-direto").click()
            expect(page.locator("#detalhe")).to_contain_text("2d6")
            page.locator("#abrir-guia-dados").click()
            medir(tela)
        if tela == "improviso":
            page.locator("#improviso-mundo").select_option("futuro")
            page.locator("#improviso-tipo").select_option("pista")
            page.locator("#improviso-form button").click()
            expect(page.locator("#improviso-carta-titulo")).to_have_text("Pista · Ficção científica")
            expect(page.locator("#improviso-carta-titulo")).to_be_focused()
            ideia = page.locator("#improviso-ideia").inner_text()
            virada = page.locator("#improviso-virada").inner_text()
            page.locator("#improviso-trocar").click()
            expect(page.locator("#improviso-ideia")).to_have_text(ideia)
            expect(page.locator("#improviso-virada")).not_to_have_text(virada)
            final = page.locator("#improviso-virada").inner_text()
            page.locator("#improviso-guardar").click()
            expect(page.locator("#improviso-arquivo")).to_contain_text(ideia)
            page.locator("#improviso-copiar").click()
            expect(page.locator("#improviso-status")).to_have_text("Carta copiada.")
            assert ideia in page.evaluate("navigator.clipboard.readText()")
            assert not page.locator("#improviso-carta").evaluate("(node) => node.getAnimations().length")
            medir(tela)
            # Voltar ao Kit preserva a carta, inclusive depois de recarregar.
            page.reload()
            medir(tela)
            expect(page.locator("#improviso-virada")).to_have_text(final)
            expect(page.locator("#improviso-arquivo")).to_contain_text(ideia)
            page.locator('#improviso-arquivo button[aria-label^="Remover carta"]').click()
            expect(page.locator("#improviso-arquivo")).to_contain_text("As cartas que você guardar")
            # O HTML tem a entrada do painel Mestre, sem sair da mesa ativa.
            expect(page.locator('#campanha-mestre-painel a[href="/?tela=improviso"]')).to_have_attribute("target", "_blank")
        if tela == "mensagens":
            page.locator("#mensagens-amigos").get_by_role("button", name="Lyra").click()
            chat = page.locator("#mensagens-historico")
            expect(chat).to_contain_text("Mensagem 13")
            expect(page.locator("#mensagens-ir-fim")).to_be_hidden()
            chat.evaluate("(node) => {node.scrollTop=0; window.mesaTestePrimeira = node.firstElementChild;}")
            data["/api/comunidade/mensagens"]["mensagens"].append(
                {"id": "14", "minha": False, "criado_em": NOW, "texto": "Chegou outra pista."})
            page.locator("#mensagens-atualizar").click()
            expect(chat).to_contain_text("Chegou outra pista.")
            expect(page.locator("#mensagens-ir-fim")).to_be_visible()
            assert chat.evaluate("(node) => node.firstElementChild === window.mesaTestePrimeira && node.scrollTop === 0")
            page.locator("#mensagens-ir-fim").click()
            expect(page.locator("#mensagens-ir-fim")).to_be_hidden()
            assert requests["/api/comunidade/mensagens/lidas"] == 2
        if tela == "novidades":
            recentes = page.locator("#lista-novidades details")
            expect(recentes).to_have_count(2)
            expect(recentes.first).to_have_attribute("open", "")
            expect(recentes.last).not_to_have_attribute("open", "")
            recentes.last.locator("summary").click()
            expect(recentes.last).to_have_attribute("open", "")
            assert requests["/api/publico/informacoes"] == 2
            falha_publicacoes = True
            page.locator("#novidades-atualizar").click()
            expect(page.locator("#novidades-status")).to_contain_text("Não foi possível")
            expect(recentes.last).to_have_attribute("open", "")
            falha_publicacoes = False
            page.locator("#novidades-atualizar").click()
            expect(page.locator("#novidades-status")).to_be_hidden()
            expect(recentes.last).to_have_attribute("open", "")
        if tela == "tutorial":
            expect(page.locator("#conteudos-publicos")).to_contain_text("Como começar")
            assert requests["/api/publico/informacoes"] == 4
        if tela == "suporte":
            expect(page.locator("#suporte-meus-chamados details[open]")).to_contain_text("Resposta de teste.")
        if tela == "perfil":
            expect(page.locator("#perfil-cota")).to_have_text("4 de 5 gerações disponíveis hoje.")
    if admin:
        navegar("admin")
    for tela in ("privacidade", "termos"):
        page.locator(f'.mesa-legal-links a[href="/?tela={tela}"]').click()
        medir(tela)
    data["/api/eu"] = {"logado": False}
    page.goto(HOST)
    medir("conta")
    link=page.locator("#ir-cadastro")
    assert "underline" in link.evaluate("(b)=>getComputedStyle(b).textDecorationLine")
    # Foco de teclado independente de hover nas duas aparências e no alto contraste.
    page.keyboard.press("Tab")
    link.focus()
    assert link.evaluate("(e)=>e.matches(':focus-visible') && getComputedStyle(e).outlineStyle==='solid'")
    page.evaluate("document.body.dataset.mesaTema='escuro'")
    assert page.evaluate(AUDIT_CONTROLES,"#f-login button.principal")[0]["contraste"]>=4.5
    page.evaluate("document.body.classList.add('mesa-alto-contraste')")
    acoes=page.evaluate(AUDIT_CONTROLES,"#f-login button.principal")
    assert acoes[0]["contraste"]>=7 and acoes[0]["bg"]=="rgb(21, 21, 21)",acoes
    assert not errors, errors
    print(f"{width}px: {len(set(visited))} telas; {len(visited)} estados")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as tool:
        browser = tool.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"), args=["--no-sandbox"])
        for width in (320, 390, 1280):
            verificar(browser, width, admin=True)
        browser.close()
