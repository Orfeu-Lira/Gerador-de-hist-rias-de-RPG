"""Browser plus actual board state transition code, with simulated sessions and DB."""
import json
import os
from pathlib import Path
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
PUBLIC=ROOT/"public"
HOST="https://mesa-pistas-ui.test"
BASE="/api/comunidade/campanhas"
ROUTE=BASE+"/11"
TYPES={".svg":"image/svg+xml",".html":"text/html",".js":"application/javascript",".css":"text/css"}
NODE="""
const m=require('./campanha-pistas');
const {q,cmd,host,archive,apelido,u}=JSON.parse(process.argv[1]);
let state=q;
if(cmd){
 const valida=m.validar(cmd);
 if(!valida){console.log(JSON.stringify({status:400,dados:{erro:'Inválido'}}));process.exit(0);}
 const r=m.operar(q,valida,host,u,apelido);
 if(!r.quadro){console.log(JSON.stringify(r));process.exit(0);}
 state=r.quadro;
}
console.log(JSON.stringify({dados:m.estado(state,host,archive,u),quadro:state}));
"""


def testar(browser,w,h,mobile):
    q=dict(revisao=0,publica=0,cartas=[])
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
            elif path==ROUTE+"/pistas":
                cmd=json.loads(rota.request.post_data) if rota.request.method=="POST" else None
                result=subprocess.run(["node","-e",NODE,json.dumps(dict(q=q,cmd=cmd,host=mestre,u=1 if mestre else 2,
                   apelido=nome,archive=arquivada))],cwd=ROOT,check=True,capture_output=True,text=True)
                r=json.loads(result.stdout);q=r.get("quadro",q);dados=r["dados"]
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
        p.locator("#campanha-pistas-aba").click()
        expect(p.locator("#pistas-filtros")).to_be_visible()
        return p

    mestre=abrir(True);player=abrir(False)
    expect(player.locator("#pistas-nova")).to_be_hidden()
    expect(player.locator("[data-pistas-filtro=rascunho]")).to_be_hidden()
    expect(mestre.locator("#pistas-vazio")).to_contain_text("Nenhuma pista")
    def criar(titulo,tipo,descricao):
        mestre.locator("#pistas-nova").click()
        mestre.locator("#pistas-carta-titulo").fill(titulo)
        mestre.locator("#pistas-carta-tipo").select_option(tipo)
        mestre.locator("#pistas-carta-texto").fill(descricao)
        mestre.get_by_role("button",name="Salvar pista").click()
        expect(mestre.locator("#pistas-editor")).to_be_hidden()
        expect(mestre.locator("#pistas-status")).to_contain_text("Rascunho salvo")
    criar("Brasão da cripta","objeto","Um corvo de três olhos.")
    criar("Capitã do porto","npc","Ela usa um anel com o mesmo símbolo.")
    criar("Traidor secreto","npc","Não compartilhar este segredo.")
    expect(mestre.get_by_role("heading",name="Traidor secreto")).to_be_visible()
    player.locator("#pistas-atualizar").click()
    expect(player.locator("#pistas-vazio")).to_be_visible()
    for titulo in ("Capitã do porto","Brasão da cripta"):
        mestre.locator("[data-pistas-filtro=rascunho]").click()
        mestre.get_by_role("article",name=titulo).get_by_role("button",name="Revelar ao grupo").click()
        expect(mestre.get_by_role("heading",name=titulo)).to_be_visible()
    player.locator("#pistas-atualizar").click()
    brasao=player.get_by_role("article",name="Brasão da cripta")
    expect(brasao).to_be_visible()
    brasao.get_by_role("button",name="Adicionar teoria").click()
    player.locator("#pistas-teoria-texto").fill("O brasão é da família da capitã.")
    a=player.locator("#pistas-teoria-alvo")
    expect(a).not_to_contain_text("Traidor secreto")
    a.select_option(label="Capitã do porto")
    player.get_by_role("button",name="Publicar teoria").click()
    expect(brasao).to_contain_text("O brasão é da família da capitã.")
    expect(brasao.get_by_text("lyra (você)",exact=True)).to_be_visible()
    brasao.get_by_role("button",name="Ver vínculo: Capitã do porto").click()
    expect(player.get_by_role("heading",name="Capitã do porto")).to_be_focused()
    mestre.locator("#pistas-atualizar").click()
    mcard=mestre.get_by_role("article",name="Brasão da cripta")
    expect(mcard.get_by_text("Teorias do grupo (1)")).to_be_visible()
    mcard.get_by_text("Teorias do grupo (1)").click()
    expect(mcard.get_by_role("button",name="Apagar teoria")).to_have_count(0)
    mcard.get_by_role("button",name="Marcar resolvida").click()
    expect(mestre.locator("[data-pistas-filtro=resolvida]")).to_have_attribute("aria-pressed","true")
    player.locator("#pistas-atualizar").click()
    player.locator("[data-pistas-filtro=resolvida]").click()
    expect(brasao).to_be_visible()
    mcard.get_by_role("button",name="Reabrir pista").click()
    expect(mestre.locator("[data-pistas-filtro=aberta]")).to_have_attribute("aria-pressed","true")
    assert all("Traidor secreto" not in json.dumps(x) and "Não compartilhar" not in json.dumps(x) for x in respostas_jogador)
    assert respostas_jogador[0]==respostas_jogador[1], "Revisão privada deve permanecer invisível"
    player.locator("[data-campanha-aba=narrativa]").click()
    player.locator("#sessao-foco").click()
    player.locator("[data-sessao-atalho=pistas]").click()
    expect(player.locator("#pistas-titulo")).to_be_visible()
    assert player.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert mestre.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    if w==390 and os.getenv("PISTAS_SCREENSHOT"):
        mestre.screenshot(path=os.environ["PISTAS_SCREENSHOT"],full_page=True)
    arquivada=True
    player.locator("#pistas-atualizar").click()
    expect(player.locator("#pistas-arquivo")).to_be_visible()
    expect(player.get_by_role("button",name="Adicionar teoria")).to_have_count(0)
    assert not erros,erros
    mestre.close();player.close()


if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for w,h,mobile in [(320,650,True),(390,800,True),(1280,760,False)]:
            testar(browser,w,h,mobile)
            print(f"Quadro de Pistas: {w}px, publicação e teoria verificadas em dois papéis.",flush=True)
        browser.close()
