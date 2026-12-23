const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const css = readFileSync(new URL('../public/mesa-experiencia.css', 'file://' + __filename), 'utf8');
const html = readFileSync(new URL('../public/index.html', 'file://' + __filename), 'utf8');
const revision = css.split('/* Revisão mobile:')[1];
function luminance(hex) {
  return hex.match(/.{2}/g).map(n => parseInt(n, 16) / 255).map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4).reduce((acc, n, i) => acc + n * [.2126,.7152,.0722][i], 0);
}
function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + .05) / (low + .05);
}
const color = key => revision.match(new RegExp('--mesa-' + key + ':#([a-f0-9]{6})'))[1];
test('paleta verde e ouro mantém contraste de leitura de pelo menos 4,5:1', () => {
  for (const text of ['texto', 'texto-suave', 'ouro-suave', 'ouro-vivo']) {
    for (const background of ['floresta-950', 'floresta-900', 'floresta-850', 'floresta-800']) {
      assert.ok(contrast(color(text), color(background)) >= 4.5, text + '/' + background);
    }
  }
  assert.ok(contrast(color('ouro-suave'), '292719') >= 4.5);
  assert.ok(contrast('fff0cf', color('floresta-700')) >= 4.5);
  assert.ok(contrast(color('papel'), color('tinta-escura')) >= 4.5);
});
test('layout mobile tem coluna única, espaçamento, botões sem contorno e foco independente', () => {
  assert.match(revision, /@media\(max-width:505px\)[\s\S]*grid-template-columns:minmax\(0,1fr\);gap:15px/);
  assert.match(revision, /#nav \.mesa-nav-itens\{gap:8px\}/);
  assert.match(revision, /--controle-fundo:transparent;--controle-tinta:currentColor/);
  assert.match(revision, /border-color:transparent!important;box-shadow:none!important/);
  assert.match(revision, /:focus-visible[\s\S]*outline:3px solid/);
  assert.match(html, /mesa-experiencia\.css\?v=2/);
});
