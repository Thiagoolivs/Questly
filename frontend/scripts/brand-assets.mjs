/**
 * Gera os ícones e as capas do Questly a partir da marca em src/brand/.
 *
 *   npm run brand
 *
 * Saída em public/ (vai para o repositório; o build só copia):
 *   icon.svg, icon-192.png, icon-512.png       ícone "any" (cantos arredondados)
 *   icon-maskable-192.png, icon-maskable-512.png  Android recorta no formato do aparelho
 *   apple-touch-icon.png                       180×180, sem transparência (o iOS arredonda)
 *   favicon.svg, favicon-32.png                versão simplificada para a aba
 *   capa/iphone-*.jpg                          abertura do app instalado no iPhone
 *   og.png                                     prévia do link (WhatsApp, Telegram…)
 *
 * Mudou a marca (src/brand/marca.js) ou a capa (src/brand/capa.js)? Rode de
 * novo e confira as imagens antes de subir.
 */
import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'
import { DESENHO, DESENHO_PEQUENO, caixa, marcaSVG } from '../src/brand/marca.js'
import { CAPA_CSS, LEMA, TELAS_IPHONE, arquivoTela, capaHTML, marcaBrilhoSVG } from '../src/brand/capa.js'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC = join(RAIZ, 'public')
const TMP = join(RAIZ, 'node_modules', '.brand-tmp')
const INTER = pathToFileURL(join(RAIZ, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')).href

// --- ícone -----------------------------------------------------------------

/**
 * Ícone 512×512: fundo Blue Glow (mais escuro no alto, com o cone de luz
 * subindo de baixo) e a marca branca.
 *  - escala: quanto a marca ocupa (a maskable precisa caber no círculo central de 80%)
 *  - raio: canto arredondado; 0 = quadrado cheio (maskable e iOS recortam sozinhos)
 */
function iconeSVG({ desenho = DESENHO, escala = 1, raio = 0 } = {}) {
  const b = caixa(desenho)
  // Centro "óptico": entre o centro da caixa e o centro do anel — a perna de
  // pontos é leve, centralizar só pela caixa empurraria o anel para o canto.
  const ox = (b.x + b.w / 2 + desenho.cx) / 2
  const oy = (b.y + b.h / 2 + desenho.cy) / 2
  const clip = raio ? ' clip-path="url(#c)"' : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A25B4"/><stop offset=".55" stop-color="#4B45F4"/><stop offset="1" stop-color="#5B55F6"/></linearGradient>
    <radialGradient id="l" cx=".5" cy="1.12" r=".75"><stop offset="0" stop-color="#CFCCFB" stop-opacity=".95"/><stop offset=".35" stop-color="#8C87F8" stop-opacity=".55"/><stop offset=".75" stop-color="#4B45F4" stop-opacity="0"/></radialGradient>${raio ? `
    <clipPath id="c"><rect width="512" height="512" rx="${raio}"/></clipPath>` : ''}
  </defs>
  <g${clip}><rect width="512" height="512" fill="url(#g)"/><rect width="512" height="512" fill="url(#l)"/></g>
  <g transform="translate(256 256) scale(${escala}) translate(${-ox.toFixed(1)} ${-oy.toFixed(1)})">${marcaSVG(desenho)}</g>
</svg>
`
}

// --- render ----------------------------------------------------------------

const CHROMIUM = '/opt/pw-browsers/chromium'
const browser = await chromium.launch(existsSync(CHROMIUM) ? { executablePath: CHROMIUM } : {})
mkdirSync(TMP, { recursive: true })
mkdirSync(join(PUBLIC, 'capa'), { recursive: true })

const fonte = `@font-face{font-family:"Inter Variable";font-weight:100 900;src:url(${INTER}) format("woff2-variations")}`

/** Fotografa um HTML em `w`×`h` px CSS, na densidade `dpr`. */
async function foto(html, { w, h, dpr = 1, saida, tipo = 'png', transparente = false }) {
  const arquivo = join(TMP, 'pagina.html')
  writeFileSync(arquivo, `<!doctype html><html><head><meta charset="utf-8"><style>${fonte}html,body{margin:0;background:${transparente ? 'transparent' : '#000'}}</style></head><body>${html}</body></html>`)
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  await page.goto(pathToFileURL(arquivo).href)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: saida, type: tipo, omitBackground: transparente,
    ...(tipo === 'jpeg' ? { quality: 90 } : {}),
  })
  await page.close()
}

const img = (svg, px) => `<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${px}" height="${px}" style="display:block">`

// Ícones
const RAIO = 115 // ~22,5%, o canto dos ícones de app
const qualquer = iconeSVG({ raio: RAIO })
writeFileSync(join(PUBLIC, 'icon.svg'), qualquer)
writeFileSync(join(PUBLIC, 'favicon.svg'), iconeSVG({ desenho: DESENHO_PEQUENO, raio: RAIO }))
for (const px of [192, 512]) {
  await foto(img(qualquer, px), { w: px, h: px, saida: join(PUBLIC, `icon-${px}.png`), transparente: true })
  // Zona segura da maskable: círculo de 80% do lado. A marca cabe nele com folga.
  await foto(img(iconeSVG({ escala: 0.74 }), px), { w: px, h: px, saida: join(PUBLIC, `icon-maskable-${px}.png`) })
}
await foto(img(iconeSVG(), 180), { w: 180, h: 180, saida: join(PUBLIC, 'apple-touch-icon.png') })
await foto(img(iconeSVG({ desenho: DESENHO_PEQUENO, raio: RAIO }), 32), { w: 32, h: 32, saida: join(PUBLIC, 'favicon-32.png'), transparente: true })

// Capas do iPhone: o mesmo markup da abertura do app, sem a animação.
const parada = '.capa-luz{animation:none!important;opacity:1}'
for (const t of TELAS_IPHONE) {
  const [w, h, dpr] = t
  await foto(`<style>${CAPA_CSS}${parada}</style>${capaHTML()}`, {
    w, h, dpr, tipo: 'jpeg', saida: join(PUBLIC, arquivoTela(t).slice(1)),
  })
}

// Prévia de link (1200×630). Tudo centralizado: o WhatsApp às vezes corta em
// quadrado, e o miolo continua de pé.
await foto(`<style>${CAPA_CSS}${parada}
  .capa-luz{background:radial-gradient(62% 80% at 50% 112%,rgba(164,159,248,.95) 0%,rgba(75,69,244,.6) 28%,rgba(75,69,244,.16) 56%,rgba(75,69,244,0) 80%)}
  .capa-centro{transform:translateY(-6px)}
  .capa-marca{width:212px}.capa-nome{margin-top:18px;font-size:68px}.capa-lema{margin-top:16px;font-size:17px}
</style>
<div class="capa"><div class="capa-luz"></div><div class="capa-centro">${marcaBrilhoSVG({ id: 'og' })}<div class="capa-nome">Questly</div><div class="capa-lema">${LEMA}</div></div></div>`,
{ w: 1200, h: 630, saida: join(PUBLIC, 'og.png') })

await browser.close()
rmSync(TMP, { recursive: true, force: true })
console.log('ícones, capas e prévia gerados em public/')
