import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { Button, Card, Chip } from '../design-system/components/index.js'
import Switch from './Switch.jsx'

const ORIGEM = { app: 'do app', ia: 'da IA', grupo: 'de vocês' }
const VISIVEIS = 8

/**
 * Tudo o que pode cair no sorteio de cada área.
 *
 * Antes, controlar o desafio era ligar ou desligar uma área inteira: não dava
 * para tirar só aquele desafio que não serve para o grupo (o de jejum para
 * quem treina cedo, o de igreja num grupo que não é religioso). Aqui quem
 * administra desliga um por um; quem participa vê o mesmo catálogo, sem chave.
 *
 * `versao` muda quando a página salva as regras — os desafios escritos pelo
 * grupo só entram no catálogo depois de salvos.
 */
export default function CatalogoDesafios({ groupId, versao = 0 }) {
  const [dados, setDados] = useState(null)
  const [area, setArea] = useState(null)
  const [todos, setTodos] = useState(false)
  const [mexendo, setMexendo] = useState(null)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    if (!groupId) return
    api.challengeCatalog(groupId).then(setDados).catch((e) => setErro(e.message))
  }, [groupId, versao])

  if (!dados) {
    return erro ? (
      <Card>
        <p style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--danger)' }}>{erro}</p>
      </Card>
    ) : null
  }

  const atual = dados.areas.find((a) => a.area === area) ?? dados.areas.find((a) => a.active) ?? dados.areas[0]
  const lista = todos ? atual.challenges : atual.challenges.slice(0, VISIVEIS)
  const foraDoSorteio = atual.challenges.filter((c) => c.blocked).length

  const alternar = async (c) => {
    if (mexendo) return
    setMexendo(c.text)
    setErro(null)
    try {
      setDados(await api.blockChallenge(groupId, { text: c.text, blocked: !c.blocked }))
    } catch (e) {
      setErro(e.message)
    } finally {
      setMexendo(null)
    }
  }

  return (
    <Card>
      <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-title-3)', color: 'var(--text-primary)', marginBottom: 'var(--space-1)' }}>
        O que pode cair no sorteio
      </div>
      <p style={{ margin: '0 0 var(--space-5)', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-caption)', color: 'var(--text-secondary)' }}>
        {dados.can_manage
          ? 'Desligue o que não serve para o grupo — vale para os desafios do app, da IA e os de vocês.'
          : 'Os desafios possíveis em cada área. Quem administra escolhe o que fica.'}
        {dados.blocked_count > 0 ? ` ${dados.blocked_count} fora do sorteio no total.` : ''}
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: 'var(--space-5)' }}>
        {dados.areas.map((a) => (
          <Chip
            key={a.area}
            selected={a.area === atual.area}
            onClick={() => {
              setArea(a.area)
              setTodos(false)
            }}
          >
            {a.area}
            {a.active ? '' : ' · desligada'}
          </Chip>
        ))}
      </div>

      {!atual.active ? (
        <p style={{ margin: '0 0 var(--space-4)', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-tertiary)' }}>
          A área {atual.area} está desligada: nada daqui é sorteado enquanto ela estiver assim.
        </p>
      ) : null}

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {lista.map((c, i) => (
          <div
            key={c.text}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-4)',
              padding: 'var(--space-4) 0',
              borderTop: i ? '1px solid var(--line-hairline)' : 'none',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontFamily: 'var(--font-ui)',
                  fontSize: 'var(--fs-body-sm)',
                  color: c.blocked ? 'var(--text-tertiary)' : 'var(--text-primary)',
                  textDecoration: c.blocked ? 'line-through' : 'none',
                }}
              >
                {c.text}
              </div>
              <div style={{ marginTop: 2, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-micro)', color: 'var(--text-tertiary)' }}>
                {c.difficulty_label} · {c.points} pts · {ORIGEM[c.source] ?? c.source}
                {c.blocked ? ' · fora do sorteio' : ''}
              </div>
            </div>
            {dados.can_manage ? (
              <Switch
                checked={!c.blocked}
                disabled={mexendo === c.text}
                onChange={() => alternar(c)}
                label={c.blocked ? `Devolver ao sorteio: ${c.text}` : `Tirar do sorteio: ${c.text}`}
              />
            ) : null}
          </div>
        ))}
      </div>

      {atual.challenges.length > VISIVEIS ? (
        <Button variant="ghost" size="sm" onClick={() => setTodos(!todos)} style={{ marginTop: 'var(--space-4)' }}>
          {todos ? 'Mostrar menos' : `Mostrar todos (${atual.challenges.length})`}
        </Button>
      ) : null}

      {foraDoSorteio > 0 && !todos && atual.challenges.length > VISIVEIS ? (
        <p style={{ margin: 'var(--space-3) 0 0', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-micro)', color: 'var(--text-tertiary)' }}>
          {foraDoSorteio} desta área fora do sorteio.
        </p>
      ) : null}

      {erro ? (
        <p role="alert" style={{ margin: 'var(--space-4) 0 0', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--danger)' }}>
          {erro}
        </p>
      ) : null}
    </Card>
  )
}
