"""Browser with actual map state transition code and simulated sessions/DB."""
import json
import os
from pathlib import Path
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
PUBLIC=ROOT/"public"
HOST="https://mesa-zonas-ui.test"
BASE="/api/comunidade/campanhas"
ROUTE=BASE+"/11"
TYPES={".svg":"image/svg+xml",".html":"text/html",".js":"application/javascript",".css":"text/css"}
NODE="""
const m=require('./campanha-zonas');
const {q,cmd,host,archive,u}=JSON.parse(process.argv[1]);
const jogadores=[{usuario_id:'10101',apelido:'orfeu',nome:null},{usuario_id:'20202',apelido:'lyra',nome:'Sentinela'}];
let state=q;
if(cmd){
 const v=m.validar(cmd);
 if(!v){console.log(JSON.stringify({status:400,dados:{erro:'Inválido'}}));process.exit(0);}
 const r=m.operar(q,v,jogadores,host,u);
 if(!r.mapa){console.log(JSON.stringify(r));process.exit(0);}
 state=r.mapa;
}
console.log(JSON.stringify({dados:m.estado(state,jogadores,host,archive,u),mapa:state}));
"""


def testar(browser,w,h,mobile):
    q=dict(zonas=[],pecas=[],posicoes={})
    arquivada=False
    erros=[]
    respostas_jogador=[]
    sala=dict(id="11",titulo="Vigília dos Corvos",descricao="Teste de pistas",estado="ativo",
              modo_mestre="humano",mestre="orfeu",encerrada=False)
    membros=[dict(eu=False,mestre=True,apelido="orfeu",estado="ativo"),
             dict(eu=False,mestre=False,apelido="lyra",estado="ativo")]

    def responder(rota,mestre):
        nonlocal q
        u=urlsplit(rota.request.url)
        if u.netloc!=urlsplit(HOST).netloc: return rota.abort()
        path=u.path
        if path=="/config.js": return rota.fulfill(content_type="application/javascript",body="window.MESA_CONFIG={apiBaseUrl:location.origin};")
        if path.startswith("/api/"):
            nome="orfeu" if mestre else "lyra"
            dados=[]
            if path=="/api/eu": dados=dict(logado=True,papel="usuario",perfilSessao=nome,nome=nome)
            elif path==BASE: dados=[dict(sala,minha=mestre)]
            elif path==ROUTE:
                dados=dict(sala,minha=mestre,encerrada=arquivada,modoMestre="humano",modoRecursos="padrao",membros=membros,grupo=[],
                           eventos=[],origem={},conversa=[],iaOcupada=False,iaIniciada=False)
            elif path==ROUTE+"/mapa":
                cmd=json.loads(rota.request.post_data) if rota.request.method=="POST" else None
                result=subprocess.run(["node","-e",NODE,json.dumps(dict(q=q,cmd=cmd,host=mestre,u="10101" if mestre else "20202",
                   apelido=nome,archive=arquivada))],cwd=ROOT,check=True,capture_output=True,text=True)
                r=json.loads(result.stdout);q=r.get("mapa",q);dados=r["dados"]
                if not mestre: respostas_jogador.append(dados)
                return rota.fulfill(status=r.get("status",200),json=dados)
            return rota.fulfill(json=dados)
        f=PUBLIC/(path.lstrip("/") or "index.html")
        return rota.fulfill(path=f,content_type=TYPES.get(f.suffix)) if f.is_file() else rota.fulfill(status=404)

    def abrir(mestre):
        p=browser.new_page(viewport={"width":w,"height":h},is_mobile=mobile,has_touch=mobile,
                           reduced_motion="reduce" if mobile else "no-preference",service_workers="block")
        p.on("pageerror",lambda erro:erros.append(str(erro)))
        p.route("**/*",lambda r:responder(r,mestre))
        p.goto(HOST+"/?tela=campanhas",wait_until="domcontentloaded")
        p.locator("#mesa-cookies-entendi").click()
        p.get_by_role("button",name="Abrir mesa",exact=True).click()
        p.locator("#campanha-zonas-aba").click()
        expect(p.locator("#zonas-modo")).to_be_visible()
        return p

    mestre=abrir(True);player=abrir(False)
    expect(player.locator("#zonas-preparar")).to_be_hidden()
    expect(player.locator("#zonas-vazio")).to_contain_text("ainda não criou")
    mestre.locator("#zonas-preparar summary").click()
    for lugar in ("Portão","Salão","Sacada"):
        mestre.locator("#zonas-nome").fill(lugar)
        mestre.get_by_role("button",name="Criar zona",exact=True).click()
        expect(mestre.get_by_role("article",name=lugar,exact=True)).to_be_visible()
    mestre.locator("#zonas-peca-nome").fill("Guardiã")
    mestre.get_by_role("button",name="Criar peça",exact=True).click()
    reserva=mestre.get_by_role("article",name="Fora do mapa",exact=True)
    expect(reserva.get_by_role("button",name="Guardiã NPC")).to_be_visible()
    reserva.get_by_role("button",name="Guardiã NPC").click()
    mestre.get_by_role("button",name="Mover para Portão",exact=True).click()
    porta=mestre.get_by_role("article",name="Portão",exact=True)
    expect(porta).to_contain_text("Guardiã")
    expect(porta.get_by_role("button",name="Remover zona")).to_have_count(0)
    porta.get_by_role("button",name="Renomear").click()
    mestre.locator("#zonas-novo-nome").fill("Portão Norte")
    mestre.get_by_role("button",name="Salvar nome").click()
    expect(mestre.get_by_role("heading",name="Portão Norte")).to_be_visible()
    player.locator("#zonas-atualizar").click()
    pporta=player.get_by_role("article",name="Portão Norte",exact=True)
    expect(pporta).to_contain_text("Guardiã")
    expect(pporta.get_by_role("button",name="Guardiã NPC")).to_have_count(0)
    player.get_by_role("button",name="Sentinela Personagem · Você").click()
    player.locator("#zonas-destino").select_option(label="Sacada")
    player.get_by_role("button",name="Mover peça",exact=True).click()
    psacada=player.get_by_role("article",name="Sacada",exact=True)
    expect(psacada).to_contain_text("Sentinela")
    mestre.locator("#zonas-atualizar").click()
    expect(mestre.get_by_role("article",name="Sacada",exact=True)).to_contain_text("Sentinela")
    expect(mestre.get_by_role("button",name="Sentinela Personagem",exact=True)).to_be_visible()
    player.locator("[data-campanha-aba=narrativa]").click()
    player.locator("#sessao-foco").click()
    player.locator("[data-sessao-atalho=zonas]").click()
    expect(player.locator("#zonas-titulo")).to_be_visible()
    expect(psacada).to_contain_text("Sentinela")
    assert player.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert mestre.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert all("10101" not in json.dumps(x) and "20202" not in json.dumps(x) for x in respostas_jogador)
    if w==390 and os.getenv("ZONAS_SCREENSHOT"):
        player.locator("#zonas-titulo").scroll_into_view_if_needed()
        player.screenshot(path=os.environ["ZONAS_SCREENSHOT"],full_page=True)
    arquivada=True
    player.locator("#zonas-atualizar").click()
    expect(player.locator("#zonas-modo")).to_contain_text("só para leitura")
    expect(psacada.get_by_role("button")).to_have_count(0)
    assert not erros,erros
    mestre.close();player.close()


if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for w,h,mobile in [(320,650,True),(390,800,True),(1280,760,False)]:
            testar(browser,w,h,mobile)
            print(f"Mapa por Zonas: {w}px, mestre e jogador verificados.",flush=True)
        browser.close()
