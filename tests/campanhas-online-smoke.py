"""Browser coverage with a simulated server. CHROMIUM=/path python tests/campanhas-online-smoke.py."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"
HOST = "https://mesa-online-ui.test"
AUDIT_CONTROLES = Path(__file__).with_name("controles-visuais.cjs").read_text()
BASE = "/api/comunidade/campanhas"
TYPES = {".svg": "image/svg+xml", ".html": "text/html", ".css": "text/css", ".js": "application/javascript"}
NOW = "2026-12-03T12:00:00Z"
HIST = "O salão da fortaleza está frio. A luz das brasas revela uma inscrição escondida. " * 18


def testar(browser, largura, altura, mobile):
    page = browser.new_page(viewport={"width": largura, "height": altura}, has_touch=mobile, is_mobile=mobile,
                            service_workers="block", reduced_motion="reduce")
    page.add_init_script("""window.scenePlays=0;
      Object.defineProperty(HTMLMediaElement.prototype,'paused',{get(){return !this._playing}});
      HTMLMediaElement.prototype.play=function(){if(this.src.includes("Snowdrop"))window.scenePlays++;this._playing=true;return Promise.resolve()};
      HTMLMediaElement.prototype.pause=function(){this._playing=false};
      HTMLMediaElement.prototype.load=function(){};
    """)
    page.set_default_timeout(8500)
    erros, mutacoes = [], []
    page.on("pageerror", lambda erro: erros.append(str(erro)))
    mesa = dict(id="11", titulo="A torre sem lua", descricao="Uma investigação em grupo.", estado="ativo",
                encerrada=False, modo_mestre="ia", mestre="orfeu", minha=True)
    humana = dict(mesa, id="12", titulo="Vigília dos Corvos", modo_mestre="humano", minha=False, estado="convidado")
    arquivo = dict(mesa, id="13", titulo="A ponte antiga", encerrada=True, modo_mestre="humano")
    outra = dict(mesa, id="14", titulo="Mesa nova", modo_mestre="humano")
    salas = {m["id"]: m for m in [mesa, humana, arquivo, outra]}
    todas = [mesa, humana, arquivo]
    membros = [dict(eu=True, mestre=True, apelido="orfeu", estado="ativo", personagem_id="7"),
               dict(eu=False, mestre=False, apelido="lyra", estado="ativo")]
    ficha = dict(eu=True, apelido="orfeu", nome="Sentinela", classe="Mago", nivel=2, xp=360,
                 pv=8, pvMax=10, mana=4, manaMax=6, inventario=[{"nome":"Tocha"}], feiticos=[], habilidades=[])
    estado = dict(fase="acoes", eu=False, lyra=False, iniciar=True, tente=False, rolou=False)

    def evento(i, texto, tipo="narracao"):
        return dict(id=str(i), texto=texto, tipo=tipo, criado_em=NOW, apelido="Mestre IA" if tipo=="narracao" else "orfeu",
                    narrador_ia=tipo=="narracao", efeito="nenhum", resultados=[])

    conversa = {m["id"]: [] for m in todas+[outra]}
    voz = {}
    sessoes = {"14": {k:dict(revisao=0,conteudo=None) for k in ("cena","resumo")}}
    painel_mestre = dict(revisao=0,notas="",encontro=dict(rodada=1,atual=None,combatentes=[]))
    historicos = {"11": [evento(i, str(i)+" "+HIST) for i in range(1, 9)], "12": [], "13": [evento(1, "Fim da aventura.")], "14": []}

    def rodada():
        teste = dict(nome="Investigar inscrição", config=dict(critico=False, quantidade=1, lados=20,
                      extraQuantidade=0, modificador=3, alvo=13, vantagem="normal"))
        jogadores = [dict(apelido="orfeu", eu=True, precisa=True, disponivel=True, feito=estado["eu"],
                          teste=teste if estado["fase"]=="testes" else None),
                     dict(apelido="lyra", eu=False, precisa=estado["fase"]=="acoes", disponivel=True, feito=estado["lyra"], teste=None)]
        total = sum(j["precisa"] for j in jogadores)
        prontos = sum(j["precisa"] and j["feito"] for j in jogadores)
        return dict(fase=estado["fase"], jogadores=jogadores, total=total, prontos=prontos, pronta=prontos==total,
                    souUltimo=estado["fase"]=="testes" and estado["rolou"], chave=historicos["11"][-1]["id"])

    def responder(route):
        u = urlsplit(route.request.url)
        if u.netloc != urlsplit(HOST).netloc:
            return route.abort()
        path, method = u.path, route.request.method
        if path == "/config.js":
            return route.fulfill(content_type="application/javascript", body="window.MESA_CONFIG={apiBaseUrl:location.origin};")
        if path.startswith("/api/"):
            resp = []
            if path == "/api/eu":
                resp = dict(logado=True, papel="usuario", perfilSessao="teste", nome="Orfeu")
            if path == "/api/personagens": resp = [{"id":"7","nome":"Sentinela"}]
            if path == "/api/aventuras": resp = [{"id":"8","genero":"Fantasia épica","tom":"Épico","conteudo":{"titulo":"História pronta"}}]
            if path == "/api/comunidade/amigos": resp = [{"apelido":"luz","estado":"aceita"}]
            if path == BASE:
                if method == "POST":
                    body = json.loads(route.request.post_data)
                    assert body["titulo"] == "Mesa nova" and body["modoMestre"] == "humano"
                    todas.append(outra)
                    resp = {"id":"14"}
                else: resp = todas
            if path.startswith(BASE+"/"):
                pedacos=path.removeprefix(BASE+"/").split("/")
                id=pedacos[0]; m=salas[id]
                if len(pedacos)==1:
                    depois=int(parse_qs(u.query).get("depois",[0])[0])
                    resp = dict(m, modoMestre=m["modo_mestre"], modoRecursos="mana" if id=="11" else "padrao",
                              membros=membros, grupo=[ficha] if id=="11" else [], iaOcupada=False, iaIniciada=estado["iniciar"],
                              rodada=rodada() if id=="11" else None, compartilhar=False,
                              eventos=[e for e in historicos[id] if int(e["id"])>depois], origem={}, discordVoz=voz.get(id), sessao=sessoes.get(id),
                              conversa=[c for c in conversa[id] if int(c["id"])>int(parse_qs(u.query).get("conversaDepois",[0])[0])])
                else:
                    op=pedacos[1]
                    if op=="pistas":
                        assert id=="14" and method=="GET"
                        return route.fulfill(json=dict(revisao=0,cartas=[],mestre=m["minha"],arquivada=False))
                    if op=="sessao":
                        assert id=="14" and m["minha"] and method=="PATCH"
                        body=json.loads(route.request.post_data); k=pedacos[2]; publi=sessoes[id]
                        if body["revisao"]!=publi[k]["revisao"]:
                            return route.fulfill(status=409,json={"erro":"A sessão mudou em outra aba."})
                        publi[k]=dict(revisao=body["revisao"]+1,conteudo=body["conteudo"])
                        return route.fulfill(json=publi)
                    if op=="painel-mestre":
                        assert id=="14", "Somente a campanha com mestre humano pode consultar o painel no teste"
                        if method=="PATCH":
                            body=json.loads(route.request.post_data)
                            if body["revisao"]!=painel_mestre["revisao"]:
                                return route.fulfill(status=409,json={"erro":"Painel alterado em outra aba."})
                            painel_mestre.update(body,revisao=body["revisao"]+1)
                        return route.fulfill(json=painel_mestre)
                    body=json.loads(route.request.post_data); mutacoes.append((id,op,body))
                    resp={"ok":True}
                    if op=="membros" and body["acao"]=="aceitar": m["estado"]="ativo"
                    if op=="discord-voz":
                        assert method=="PATCH" and id=="11" and body["link"]=="https://discord.gg/Link-de-teste"
                        voz[id]=body["link"];resp={"link":voz[id]}
                    if op=="conversa":
                        assert id=="11" and body["texto"]=="Volto em cinco minutos."
                        conversa[id].append(dict(id=str(len(conversa[id])+1), texto=body["texto"], criado_em=NOW, apelido="orfeu", minha=True))
                    if op=="eventos":
                        novo=len(historicos[id])+1
                        if id=="11" and not estado["tente"]:
                            estado["tente"]=True
                            return route.fulfill(status=503, json={"erro":"Não foi possível enviar neste teste."})
                        if id=="11":
                            assert isinstance(body["chave"],str)
                            estado["eu"]=True
                            if body["tipo"]=="dado": estado["rolou"]=True
                        historicos[id].append(evento(novo,"Resultado: 17" if body["tipo"]=="dado" else body["texto"],body["tipo"]))
                    if op=="narrar":
                        assert rodada()["pronta"], "Narrou sem todas as confirmações"
                        if estado["rolou"]:
                            historicos[id].append(evento(len(historicos[id])+1,"Resposta do Mestre após o teste."))
                            estado.update(eu=False,lyra=False,fase="acoes",rolou=False)
                        else:
                            estado.update(eu=False,lyra=False,fase="testes")
            return route.fulfill(json=resp)
        alvo=PUBLIC / (path.lstrip("/") or "index.html")
        if alvo.is_file(): return route.fulfill(path=alvo,content_type=TYPES.get(alvo.suffix))
        return route.fulfill(status=404)

    page.route("**/*", responder)
    page.goto(HOST, wait_until="domcontentloaded")
    page.locator("#mesa-cookies-entendi").click()
    if mobile: page.locator("#menu-abrir-mobile").click()
    page.locator("#nav button[data-tela=campanhas]").click()
    lobby=page.locator("#campanhas-lobby")
    expect(lobby.get_by_text("A torre sem lua")).to_be_visible()
    expect(lobby.locator("#campanhas-criar")).to_be_hidden()
    expect(lobby.get_by_text("Vigília dos Corvos")).to_be_hidden()
    page.locator("[data-campanha-filtro=arquivo]").click()
    expect(lobby.get_by_text("A ponte antiga")).to_be_visible()
    lobby.get_by_role("button",name="Rever história").click()
    expect(page.locator("#campanha-historico")).to_contain_text("Fim da aventura.")
    expect(page.locator("#campanha-evento")).to_be_hidden()
    expect(page.locator("#campanha-dados-livres")).to_be_hidden()
    page.locator("#campanha-chat-aba").click()
    expect(page.locator("#campanha-chat-form")).to_be_hidden()
    expect(page.locator("#campanha-chat-leitura")).to_be_visible()
    page.locator("#campanha-voltar").click()
    page.locator("[data-campanha-filtro=convites]").click()
    lobby.get_by_role("button",name="Aceitar convite").click()
    expect(page.locator("#campanha-sala-titulo")).to_have_text("Vigília dos Corvos")
    expect(page.locator("#campanha-narracao")).to_be_disabled()
    expect(page.locator("#campanha-mestre-aba")).to_be_hidden()
    page.locator("[data-campanha-aba=mesa]").click()
    expect(page.locator("#discord-voz-config")).to_be_hidden()
    page.locator("[data-campanha-aba=narrativa]").click()
    expect(page.locator("#campanha-rolar")).to_be_hidden()
    page.locator("#campanha-dados-livres summary").click()
    page.locator("#campanha-rolar").click()
    page.locator("#mesa-gesto-direto").click()
    expect(page.locator("#campanha-historico")).to_contain_text("Resultado: 17")
    page.locator("#campanha-voltar").click()
    page.locator("[data-campanha-filtro=ativas]").click()
    lobby.locator("article").filter(has_text="A torre sem lua").get_by_role("button",name="Abrir mesa").click()
    expect(page.locator("#campanha-historico .mesa-chat-bolha")).to_have_count(8)
    expect(page.locator("#campanha-hud")).to_contain_text("Sentinela")
    expect(page.locator("#campanha-mestre-aba")).to_be_hidden()
    expect(page.locator("#campanha-config")).to_be_hidden()
    expect(page.locator("#campanha-ia-status")).to_contain_text("Sua vez")
    expect(page.locator("#campanha-narrar-ia")).to_be_hidden()
    expect(page.locator("#campanha-dados-livres")).to_be_hidden()
    assert page.locator("#campanha-historico").bounding_box()["height"] >= 250
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    page.locator("#campanha-rodada-detalhes summary").click()
    expect(page.locator("#campanha-rodada-lista")).to_contain_text("lyra")
    expect(page.locator("#campanha-rodada-lista")).to_contain_text("Aguardando ação")
    page.locator("[data-campanha-aba=mesa]").click()
    expect(page.locator("#campanha-narrativa-painel")).to_be_hidden()
    expect(page.locator("#campanha-config")).to_be_visible()
    expect(page.locator("#discord-voz-config")).to_be_visible()
    page.locator("#discord-voz-endereco").fill("https://discord.gg/Link-de-teste")
    page.locator("#discord-voz-config button[type=submit]").click()
    expect(page.locator(".discord-voz-status")).to_have_text("Link de voz salvo.")
    page.locator("#campanha-amigo").select_option("luz")
    page.locator("#campanha-convidar button[type=submit]").click()
    expect(page.locator("#campanha-status")).to_contain_text("Operação concluída")
    page.locator("[data-campanha-aba=grupo]").click()
    expect(page.locator("#campanha-grupo")).to_contain_text("Inventário")
    page.locator("[data-campanha-aba=som]").click()
    expect(page.locator("#campanha-efeitos-controles")).to_be_visible()
    page.locator("[data-campanha-aba=narrativa]").click()
    historico=page.locator("#campanha-historico")
    historico.evaluate("(log) => log.scrollTop=0")
    expect(page.locator("#campanha-ir-fim")).to_be_visible()
    historicos["11"].append(evento(9,"Uma marca surge na parede."))
    expect(page.locator("#campanha-ir-fim")).to_contain_text("1 nova entrada", timeout=10000)
    assert historico.evaluate("(log) => log.scrollTop")==0
    page.locator("#campanha-ir-fim").click()
    expect(page.locator("#campanha-ir-fim")).to_be_hidden()

    campo=page.locator("#campanha-texto")
    campo.fill("Investigo a inscrição.")
    submit=page.locator("#campanha-evento button[type=submit]")
    submit.click()
    expect(page.locator("#campanha-evento-status")).to_contain_text("Não foi possível enviar")
    expect(campo).to_have_value("Investigo a inscrição.")
    submit.click()
    expect(page.locator("#campanha-ia-status")).to_contain_text("Aguardando: lyra.")
    expect(page.locator("#campanha-evento")).to_be_hidden()
    expect(page.locator("#campanha-rodada-titulo")).to_contain_text("1/2")
    assert not [x for x in mutacoes if x[1]=="narrar"]
    conversa["11"].append(dict(id="1",texto="Pausa rápida?",criado_em=NOW,apelido="lyra",minha=False))
    expect(page.locator("#campanha-chat-aba")).to_have_text("Chat da mesa · 1", timeout=10000)
    page.locator("#mesa-comunicacao-abrir").click()
    expect(page.locator("#mesa-comunicacao-dialog")).to_be_visible()
    expect(page.locator("#discord-voz-atalho a")).to_have_attribute("href","https://discord.gg/Link-de-teste")
    page.locator("#mesa-comunicacao-mesa").click()
    expect(page.locator("#campanha-chat-log")).to_contain_text("Pausa rápida?")
    expect(page.locator("#campanha-chat-aba")).to_have_text("Chat da mesa")
    page.locator("#campanha-chat-texto").fill("Volto em cinco minutos.")
    page.locator("#campanha-chat-form button").click()
    expect(page.locator("#campanha-chat-log")).to_contain_text("Volto em cinco minutos.")
    assert len([x for x in mutacoes if x[1]=="conversa"])==1
    expect(historico).not_to_contain_text("Volto em cinco minutos.")
    page.locator("[data-campanha-aba=narrativa]").click()
    expect(page.locator("#campanha-rodada-titulo")).to_contain_text("1/2")
    assert not [x for x in mutacoes if x[1]=="narrar"]
    envios=[x[2] for x in mutacoes if x[0]=="11" and x[1]=="eventos"]
    assert len(envios)==2 and envios[0]["chave"]==envios[1]["chave"]
    estado["lyra"]=True
    expect(page.locator("#campanha-narrar-ia")).to_be_enabled(timeout=10000)
    page.locator("#campanha-narrar-ia").click()
    expect(page.locator("#campanha-teste-calculo")).to_contain_text("1d20 + 3 · CD/CA 13")
    expect(page.locator("#campanha-ia-status")).to_contain_text("role o teste")
    page.locator("#sessao-foco").click()
    expect(page.locator("[data-sessao-atalho=dados]")).to_be_visible()
    page.locator("[data-sessao-atalho=dados]").click()
    expect(page.locator("#campanha-teste-rolar")).to_be_focused()
    page.locator("#campanha-teste-rolar").click()
    page.locator("#mesa-gesto-direto").click()
    expect(historico).to_contain_text("Resposta do Mestre após o teste.")
    expect(page.locator("#campanha-evento")).to_be_visible()
    expect(page.locator("#campanha-teste-ia")).to_be_hidden()
    assert len([x for x in mutacoes if x[1]=="narrar"])==2
    page.locator("#sessao-foco").click()
    page.locator("#campanha-voltar").click()
    lobby.locator("#campanha-criacao summary").click()
    page.locator("#campanha-origem").select_option("8")
    expect(page.locator("#campanha-nome")).to_have_value("História pronta")
    page.locator("#campanha-nome").fill("Mesa nova")
    page.locator("#campanha-mestre-modo").select_option("humano")
    page.locator("#campanhas-criar button[type=submit]").click()
    expect(page.locator("#campanha-sala-titulo")).to_have_text("Mesa nova")
    expect(page.locator("#campanha-historico-vazio")).to_be_visible()
    page.locator("#campanha-mestre-aba").click()
    expect(page.locator("#campanha-mestre-painel")).to_be_visible()
    expect(page.locator("#campanha-mestre-titulo")).to_be_focused()
    expect(page.locator("#campanha-mestre-status")).to_have_text("Painel pronto.")
    acoes=page.evaluate(AUDIT_CONTROLES,"#campanha-mestre-narrar, #pistas-mestre-atalho, .mestre-seletor button, #campanha-mestre-salvar")
    ativos=[c for c in acoes if not c["disabled"]]
    assert all(c["contraste"]>=4.5 and c["bordaContraste"]>=3 and c["altura"]>=44 for c in ativos),acoes
    principal=next(c for c in acoes if c["id"]=="campanha-mestre-narrar")
    secundario=next(c for c in acoes if c["id"]=="pistas-mestre-atalho")
    assert principal["bg"]=="rgb(234, 197, 134)" and principal["bg"]!=secundario["bg"],acoes
    assert next(c for c in acoes if c["marcado"])["bg"]!=secundario["bg"],acoes
    assert next(c for c in acoes if c["id"]=="campanha-mestre-salvar")["tipoBorda"]=="dashed",acoes
    expect(page.locator("#campanha-mestre-participantes #campanha-membros")).to_be_visible()
    expect(page.locator("[data-mestre-area=sessao]")).to_have_attribute("aria-pressed","true")
    expect(page.locator("#campanha-mestre-notas")).to_be_hidden()
    expect(page.locator("#campanha-mestre-proximo")).to_be_hidden()
    if largura==390 and os.getenv("MESTRE_LAYOUT_SCREENSHOTS"):
        page.screenshot(path=os.getenv("MESTRE_LAYOUT_SCREENSHOTS")+"-sessao.png",full_page=False)
    page.locator("[data-mestre-area=bastidores]").click()
    page.locator("#campanha-mestre-notas").fill("Pista privada atrás da porta.")
    expect(page.locator("#campanha-mestre-salvamento")).to_have_attribute("data-sujo","true")
    page.locator("[data-mestre-area=iniciativa]").click()
    expect(page.locator("#campanha-mestre-vazio")).to_be_visible()
    for nome, ini in [("Guardião", "9"), ("Batedora", "16")]:
        page.locator("#campanha-mestre-nome").fill(nome)
        page.locator("#campanha-mestre-valor").fill(ini)
        page.locator("#campanha-mestre-adicionar button").click()
    expect(page.locator("#campanha-mestre-lista li").first).to_contain_text("16 · Batedora")
    page.get_by_role("spinbutton", name="PV de Batedora").fill("21")
    page.get_by_role("spinbutton", name="PV de Batedora").press("Tab")
    page.get_by_role("textbox", name="Condições de Batedora").fill("Caída")
    for _ in range(3):
        page.locator("#campanha-mestre-proximo").click()
    expect(page.locator("#campanha-mestre-turno")).to_have_text("Rodada 2 · Vez de Batedora")
    expect(page.locator("#campanha-mestre-vazio")).to_be_hidden()
    expect(page.locator("#campanha-mestre-lista li[aria-current=step]")).to_contain_text("Batedora")
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    if largura in (390,1280) and os.getenv("MESTRE_LAYOUT_SCREENSHOTS"):
        page.locator("#mestre-area-iniciativa").scroll_into_view_if_needed()
        page.screenshot(path=os.getenv("MESTRE_LAYOUT_SCREENSHOTS")+"-iniciativa-"+str(largura)+".png")
    page.locator("#campanha-mestre-salvar").click()
    expect(page.locator("#campanha-mestre-status")).to_have_text("Painel salvo.")
    expect(page.locator("#campanha-mestre-salvamento")).to_have_attribute("data-sujo","false")
    assert painel_mestre["notas"]=="Pista privada atrás da porta."
    assert painel_mestre["encontro"]["combatentes"][1]["pv"] == 21
    page.locator("#campanha-mestre-recarregar").click()
    page.locator("[data-mestre-area=bastidores]").click()
    expect(page.locator("#campanha-mestre-notas")).to_be_visible()
    expect(page.locator("#campanha-mestre-notas")).to_have_value("Pista privada atrás da porta.")
    page.locator("[data-mestre-area=iniciativa]").click()
    expect(page.get_by_role("textbox", name="Condições de Batedora")).to_have_value("Caída")
    page.locator("[data-mestre-area=sessao]").click()
    expect(page.locator('#campanha-mestre-painel a[href="/?tela=improviso"]')).to_be_visible()
    page.locator("#pistas-mestre-atalho").click()
    expect(page.locator("#pistas-titulo")).to_be_visible()
    page.locator("#campanha-mestre-aba").click()
    page.locator("#campanha-mestre-narrar").click()
    expect(page.locator("#campanha-tipo")).to_have_value("narracao")
    expect(page.locator("#campanha-texto")).to_be_focused()
    expect(page.locator("#campanha-texto")).to_have_value("")
    # A fase de jogo e o rascunho não se perdem ao alternar a interface.
    page.locator("#campanha-texto").fill("Meu rascunho.")
    page.locator("#sessao-foco").click()
    expect(page.locator("#sessao-foco")).to_have_attribute("aria-pressed","true")
    page.locator("[data-sessao-atalho=dados]").click()
    expect(page.locator("#campanha-dados-livres")).to_have_js_property("open",True)
    page.locator("[data-sessao-atalho=grupo]").click()
    expect(page.locator("#campanha-grupo")).to_be_visible()
    page.locator("[data-campanha-aba=narrativa]").click()
    expect(page.locator("#campanha-texto")).to_have_value("Meu rascunho.")
    page.locator("[data-sessao-atalho=som]").click()
    expect(page.locator("#campanha-trilha")).to_be_visible()
    page.locator("[data-campanha-aba=narrativa]").click()
    page.locator("[data-sessao-atalho=mestre]").click()
    page.locator("[data-mestre-area=sessao]").click()
    page.locator("#sessao-editor summary").click()
    page.locator("#sessao-ed-titulo").fill("A Cripta do Rei")
    page.locator("#sessao-ed-texto").fill("O portão se abriu.")
    page.locator("#sessao-ed-arte").select_option("cripta")
    page.locator("#sessao-ed-trilha").select_option("misterio")
    page.get_by_role("button",name="Revelar ao grupo").click()
    expect(page.locator("#sessao-form-cena [role=status]")).to_contain_text("publicada")
    page.locator("#sessao-ed-decisoes").fill("Entrar pela escadaria")
    page.locator("#sessao-ed-pistas").fill("Brasão dourado")
    page.locator("#sessao-ed-pendencias").fill("Achar a chave")
    page.get_by_role("button",name="Publicar resumo").click()
    expect(page.locator("#sessao-form-resumo [role=status]")).to_contain_text("publicado")
    # Um poll de outra aba não pisa no rascunho local.
    page.locator("#sessao-ed-titulo").fill("Cena em preparo")
    sessoes["14"]["cena"]={"revisao":2,"conteudo":dict(sessoes["14"]["cena"]["conteudo"],titulo="A Cripta do Rei · noite")}
    expect(page.locator("#sessao-form-cena [data-sessao-recarregar]")).to_be_visible(timeout=9000)
    expect(page.locator("#sessao-ed-titulo")).to_have_value("Cena em preparo")
    page.locator("#sessao-form-cena [data-sessao-recarregar]").click()
    expect(page.locator("#sessao-ed-titulo")).to_have_value("A Cripta do Rei · noite")
    # Reabra como jogador: nada do mestre e nenhum áudio automático.
    outra["minha"]=False
    page.locator("#campanha-voltar").click()
    lobby.locator(".campanha-cartao").filter(has_text="Mesa nova").get_by_role("button",name="Abrir mesa").click()
    expect(page.locator("#campanha-mestre-aba")).to_be_hidden()
    expect(page.locator("#sessao-cena-titulo")).to_contain_text("A Cripta do Rei · noite")
    expect(page.locator("#sessao-resumo")).to_be_visible()
    expect(page.locator("#campanha-passar")).to_be_hidden()
    page.locator("#sessao-foco").click()
    expect(page.locator(".campanha-abas")).to_be_hidden()
    assert page.evaluate("window.scenePlays")==0
    page.locator("#sessao-cena summary").click()
    expect(page.locator("#sessao-cena img")).to_have_js_property("complete",True)
    assert page.locator("#sessao-cena img").evaluate("(img)=>img.naturalWidth")>0
    expect(page.locator("#sessao-cena-conteudo")).to_contain_text("O portão se abriu.")
    page.get_by_role("button",name="Ouvir Snowdrop").click()
    expect(page.locator("#musica-mini")).to_be_visible()
    expect(page.locator("#musica-mini-nome")).to_contain_text("Snowdrop")
    expect(page.locator("#campanha-narrativa-painel")).to_be_visible()
    page.locator("#musica-mini-fechar").click()
    page.locator("#sessao-resumo summary").click()
    expect(page.locator("#sessao-resumo-conteudo")).to_contain_text("Brasão dourado")
    expect(page.locator("#sessao-resumo-conteudo")).not_to_contain_text("Pista privada")
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    if largura==390 and os.getenv("MESA_SESSAO_SCREENSHOT"):
        page.screenshot(path=os.environ["MESA_SESSAO_SCREENSHOT"],full_page=True)
    assert not erros, erros
    page.close()


if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for largura, altura, mobile in [(320,650,True),(390,800,True),(1280,650,False)]:
            print(f"Campanhas online: {largura}×{altura}")
            testar(browser,largura,altura,mobile)
        browser.close()
    print("Lobby, arquivo, convite, fichas, som, posição no histórico, confirmação, narração e testes: OK")
