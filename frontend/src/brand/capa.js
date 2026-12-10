/**
 * A capa do Questly: a tela que aparece enquanto o app abre.
 *
 * O mesmo HTML/CSS aparece em três lugares, para a abertura não "piscar":
 *  1. no index.html, antes de o JavaScript carregar (injetado pelo
 *     vite.config.js — ver `capaNoIndex`);
 *  2. no React, enquanto a sessão é conferida (componente <Capa/>);
 *  3. nas imagens de abertura do iPhone (apple-touch-startup-image), que o
 *     scripts/brand-assets.mjs fotografa a partir deste mesmo markup.
 *
 * Fundo preto, o cone de luz azul subindo da borda de baixo (o motivo do
 * design system) e a marca com brilho.
 */
import { AZUL, DESENHO, geometria } from './marca.js'

export const LEMA = 'Constância que vira evolução'

/** A marca com brilho, para fundo preto: anel claro e halo Blue Glow atrás. */
export function marcaBrilhoSVG({ id = 'qb', classe = 'capa-marca', titulo = '' } = {}) {
  const cls = classe ? ` class="${classe}"` : ''
  const g = geometria(DESENHO)
  const pontos = (cor) =>
    g.pontos.map((p) => `<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" fill="${cor}"${p.opacidade < 1 ? ` opacity="${p.opacidade}"` : ''}/>`).join('')
  // viewBox com folga para o halo não ser cortado.
  return `<svg${cls} viewBox="40 28 452 452" xmlns="http://www.w3.org/2000/svg"${titulo ? ` role="img" aria-label="${titulo}"` : ' aria-hidden="true"'}>`
    + `<defs><linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#E3E1FE"/><stop offset="1" stop-color="#A49FF8"/></linearGradient>`
    + `<filter id="${id}h" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="16"/></filter></defs>`
    + `<g filter="url(#${id}h)" opacity=".9"><path d="${g.arco}" fill="none" stroke="${AZUL}" stroke-width="${g.largura + 8}" stroke-linecap="round"/>${pontos(AZUL)}</g>`
    + `<path d="${g.arco}" fill="none" stroke="url(#${id}a)" stroke-width="${g.largura}" stroke-linecap="round"/>${pontos('#fff')}`
    + '</svg>'
}

/** Markup da capa (sem o <style>). */
export function capaHTML() {
  return '<div class="capa" role="img" aria-label="Questly">'
    + '<div class="capa-luz"></div>'
    + `<div class="capa-centro">${marcaBrilhoSVG()}<div class="capa-nome">Questly</div><div class="capa-lema">${LEMA}</div></div>`
    + '</div>'
}

// Só cores e medidas literais: este CSS roda antes de qualquer token carregar.
// Inter quando já estiver carregada; antes disso, a fonte do sistema (no
// iPhone, a SF, que é quase igual).
export const CAPA_CSS = `
.capa{position:fixed;inset:0;z-index:0;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#000;color:#fff}
.capa-luz{position:absolute;inset:0;background:radial-gradient(100% 62% at 50% 106%,rgba(164,159,248,.95) 0%,rgba(75,69,244,.62) 26%,rgba(75,69,244,.18) 54%,rgba(75,69,244,0) 78%);animation:capa-respira 2.4s ease-in-out infinite alternate}
.capa-centro{position:relative;display:flex;flex-direction:column;align-items:center;transform:translateY(-3vh)}
.capa-marca{display:block;width:min(40vw,200px);height:auto}
.capa-nome{margin-top:min(4vw,22px);font:600 min(9vw,40px)/1 "Inter Variable","Inter",-apple-system,"SF Pro Display","Helvetica Neue",Arial,sans-serif;letter-spacing:-.025em}
.capa-lema{margin-top:12px;font:500 min(2.9vw,12px)/1.2 "Inter Variable","Inter",-apple-system,"Helvetica Neue",Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#9A9A9E}
@keyframes capa-respira{from{opacity:.78}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.capa-luz{animation:none}}
`.trim()

/** O que o vite.config.js põe no index.html: estilo no <head>, capa no #root. */
export function capaNoIndex(html) {
  return html
    .replace('<!--capa:estilo-->', `<style id="capa-css">${CAPA_CSS}</style>`)
    .replace('<!--capa:markup-->', capaHTML())
    .replace('<!--capa:iphone-->', linksTelasIphone())
}

/**
 * iPhones (retrato) que ganham imagem de abertura própria. O iOS só usa a
 * imagem cujo media query bate exatamente com o aparelho; sem ela, abre uma
 * tela branca. [largura, altura em pt, densidade, aparelhos].
 */
export const TELAS_IPHONE = [
  [440, 956, 3, '16 Pro Max, 17 Pro Max'],
  [430, 932, 3, '14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus'],
  [420, 912, 3, 'Air'],
  [428, 926, 3, '12 Pro Max, 13 Pro Max, 14 Plus'],
  [414, 896, 3, 'XS Max, 11 Pro Max'],
  [414, 896, 2, 'XR, 11'],
  [402, 874, 3, '16 Pro, 17, 17 Pro'],
  [393, 852, 3, '14 Pro, 15, 15 Pro, 16'],
  [390, 844, 3, '12, 13, 13 Pro, 14, 16e'],
  [375, 812, 3, 'X, XS, 11 Pro, 12 mini, 13 mini'],
  [414, 736, 3, '6s Plus, 7 Plus, 8 Plus'],
  [375, 667, 2, '6s, 7, 8, SE (2ª e 3ª)'],
]

export const arquivoTela = ([w, h, dpr]) => `/capa/iphone-${w * dpr}x${h * dpr}.jpg`

export function linksTelasIphone() {
  return TELAS_IPHONE.map((t) => {
    const [w, h, dpr] = t
    const media = `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)`
    return `<link rel="apple-touch-startup-image" media="${media}" href="${arquivoTela(t)}" />`
  }).join('\n    ')
}
