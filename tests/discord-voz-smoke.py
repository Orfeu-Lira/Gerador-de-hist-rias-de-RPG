"""Browser smoke for the standalone Discord voice controls, no Discord requests."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"),
                                           args=["--no-sandbox"])
    for width, mobile in [(320, True), (1280, False)]:
        page = browser.new_page(viewport={"width": width, "height": 800}, has_touch=mobile, is_mobile=mobile)
        page.route("**/*", lambda route: route.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_content('<meta name="viewport" content="width=device-width,initial-scale=1">'
                         '<span id="discord-voz-atalho" hidden></span><section id="discord-voz-config" hidden></section>')
        page.add_style_tag(path=PUBLIC / "discord-voz.css")
        page.add_script_tag(path=PUBLIC / "discord-voz.js")
        page.evaluate("""() => {
            window.gravados = [];
            window.carregar = (id, link, anfitriao, encerrada = false) => mesaDiscordVoz.mostrar({
                id, link, anfitriao, encerrada, salvar: async valor => {
                    gravados.push(valor);
                    if (!valor || valor==='https://discord.gg/mesa') return {link:valor};
                    throw new Error('Link inválido neste teste.');
                }
            });
            carregar('1',null,true);
        }""")
        link = page.get_by_role("link", name="Abrir voz no Discord, em outra aba ou no app")
        campo = page.get_by_label("Link do canal ou convite")
        salvar = page.get_by_role("button", name="Salvar link")
        expect(link).to_be_hidden()
        expect(campo).to_be_visible()
        campo.fill("https://outro.example/mesa")
        salvar.click()
        expect(page.get_by_role("status")).to_have_text("Link inválido neste teste.")
        expect(campo).to_have_value("https://outro.example/mesa")
        campo.fill("https://discord.gg/mesa")
        salvar.click()
        expect(page.get_by_role("status")).to_have_text("Link de voz salvo.")
        expect(link).to_have_attribute("href", "https://discord.gg/mesa")
        expect(link).to_have_attribute("rel", "noopener noreferrer")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.get_by_role("button", name="Remover link").click()
        expect(link).to_be_hidden()
        expect(page.get_by_role("status")).to_have_text("Link de voz removido.")
        page.evaluate("carregar('1','https://discord.gg/mesa',false)")
        expect(campo).to_be_hidden()
        expect(link).to_be_visible()
        page.evaluate("carregar('1','https://discord.gg/mesa',true,true)")
        expect(campo).to_be_hidden()
        expect(link).to_be_hidden()
        page.evaluate("carregar('2','javascript:alert(1)',false)")
        expect(link).to_be_hidden()
        page.evaluate("mesaDiscordVoz.limpar()")
        expect(page.locator("#discord-voz-atalho a")).not_to_have_attribute("href", "https://discord.gg/mesa")
        assert page.evaluate("gravados") == ["https://outro.example/mesa", "https://discord.gg/mesa", None]
        assert not errors, errors
        page.close()
    browser.close()
print("Voz Discord: configuração, abertura, remoção e visibilidade em celular e desktop OK.")
