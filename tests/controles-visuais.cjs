// Loaded by the Playwright smoke tests in the browser as a function, not by the app.
(selector) => {
 const cores = valor => valor.match(/[\d.]+/g)?.map(Number) || [];
 const lum = rgb => rgb.slice(0,3).map(v => (v/=255) <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4)
  .reduce((acc,v,i)=>acc+v*[.2126,.7152,.0722][i],0);
 const taxa = (a,b) => {
  const l=[lum(a),lum(b)].sort((x,y)=>y-x);
  return (l[0]+.05)/(l[1]+.05);
 };
 const fundoDe = n => {
  for(let e=n;e;e=e.parentElement){
   const cor=cores(getComputedStyle(e).backgroundColor);
   if(cor.length===3||cor[3]===1)return cor;
  }
  return [255,255,255];
 };
 const visivel = e => !!e.getClientRects().length && getComputedStyle(e).visibility==='visible';
 return [...document.querySelectorAll(selector)].filter(visivel).map(e=>{
  const s=getComputedStyle(e),fundo=fundoDe(e),contorno=cores(s.borderTopColor);
  const tema=getComputedStyle(document.body);
  const texto=cores(s.color);
  return {
   id:e.id || e.textContent.trim().replace(/\s+/g,' ').slice(0,48) || e.getAttribute('aria-label'),
   bg:s.backgroundColor, tinta:s.color, contraste:taxa(texto,fundo),
   borda:s.borderTopColor, larguraBorda:parseFloat(s.borderTopWidth),
   fundoPai:fundoDe(e.parentElement), bordaContraste:taxa(contorno,fundoDe(e.parentElement)),
   disabled:e.matches(':disabled,[aria-disabled="true"]'), tipoBorda:s.borderTopStyle,
   marcado:e.matches('[aria-pressed="true"],[aria-selected="true"]'),
   destaque:s.boxShadow, altura:e.getBoundingClientRect().height,
   tema:tema.backgroundColor, foco:s.outlineStyle, sublinhado:s.textDecorationLine,
   classe:e.className
  };
 });
}
