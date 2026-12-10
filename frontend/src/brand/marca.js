/**
 * A marca do Questly: um Q que é também um anel de progresso.
 *
 * O anel quase fechado é o desafio em andamento (o mesmo arco de ponta
 * redonda dos dials do app); a perna do Q são pontos, um por dia de
 * constância, saindo do anel na diagonal — o pontilhado é o da Doto, a fonte
 * dos números. Azul Blue Glow (#4B45F4) e preto, como o resto do app.
 *
 * Uma só fonte de verdade para a geometria: o componente <Marca/> e o script
 * que gera os ícones e as capas (scripts/brand-assets.mjs) leem daqui.
 * Coordenadas numa caixa de 512×512.
 */

export const AZUL = '#4B45F4'

// Desenho completo (ícone, capa). `gap` é quanto o anel abre de cada lado da
// diagonal de 45°, em graus; cada ponto é [distância do centro, raio, opacidade].
export const DESENHO = {
  cx: 242, cy: 230, r: 122, w: 60, gap: 30,
  pontos: [[150, 26, 1], [214, 20, 0.85], [262, 14, 0.7]],
}

// Para tamanhos de favicon (16–32 px) três pontos viram ruído: fica o anel e
// dois pontos maiores, e o traço engrossa para não sumir.
export const DESENHO_PEQUENO = {
  cx: 236, cy: 224, r: 128, w: 76, gap: 32,
  pontos: [[166, 34, 1], [246, 26, 0.85]],
}

const rad = (g) => (g * Math.PI) / 180
const f = (n) => Math.round(n * 10) / 10

/** Geometria pronta para desenhar: o `d` do arco e os círculos da perna. */
export function geometria(d = DESENHO) {
  const P = (g, rr = d.r) => [d.cx + rr * Math.cos(rad(g)), d.cy + rr * Math.sin(rad(g))]
  const [x0, y0] = P(45 + d.gap)
  const [x1, y1] = P(45 - d.gap)
  return {
    arco: `M${f(x0)} ${f(y0)} A${d.r} ${d.r} 0 1 1 ${f(x1)} ${f(y1)}`,
    largura: d.w,
    pontos: d.pontos.map(([dist, r, opacidade]) => {
      const [cx, cy] = P(45, dist)
      return { cx: f(cx), cy: f(cy), r, opacidade }
    }),
  }
}

/** Caixa que o desenho ocupa (para centralizar e encolher com folga). */
export function caixa(d = DESENHO) {
  const g = geometria(d)
  const xs = [d.cx - d.r - d.w / 2, d.cx + d.r + d.w / 2, ...g.pontos.map((p) => p.cx + p.r)]
  const ys = [d.cy - d.r - d.w / 2, d.cy + d.r + d.w / 2, ...g.pontos.map((p) => p.cy + p.r)]
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/** Só a marca (sem fundo), como string SVG — o script de ícones usa isto. */
export function marcaSVG(d = DESENHO, { cor = '#fff', anel = cor } = {}) {
  const g = geometria(d)
  const pontos = g.pontos
    .map((p) => `<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" fill="${cor}"${p.opacidade < 1 ? ` opacity="${p.opacidade}"` : ''}/>`)
    .join('')
  return `<path d="${g.arco}" fill="none" stroke="${anel}" stroke-width="${g.largura}" stroke-linecap="round"/>${pontos}`
}
