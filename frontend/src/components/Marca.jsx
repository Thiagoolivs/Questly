import { capaHTML, marcaBrilhoSVG } from '../brand/capa.js'

// A capa e a marca saem do mesmo markup que o index.html e as imagens de
// abertura do iPhone usam (src/brand/), daí o innerHTML: é texto nosso, fixo.

/** A capa de abertura, enquanto o app confere a sessão. */
export function Capa() {
  return <div aria-busy="true" dangerouslySetInnerHTML={{ __html: capaHTML() }} />
}

/** A marca com brilho (para fundo preto), na largura pedida. */
export function MarcaBrilho({ size = 72, titulo = 'Questly' }) {
  return (
    <span
      className="marca-brilho"
      style={{ width: size }}
      dangerouslySetInnerHTML={{ __html: marcaBrilhoSVG({ id: 'qm', classe: '', titulo }) }}
    />
  )
}
