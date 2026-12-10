import { useState, useEffect, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../store.jsx'
import { api } from '../api.js'
import { pendingInvite, clearInvite, shareInvite } from '../utils/invite.js'
import { Card, Button, Input, Icon, IconButton, SegmentedControl, ListRow } from '../design-system/components/index.js'
import VoltarPara from '../components/VoltarPara.jsx'

// O tipo decide o que o espaço é (GROUP_RULES no backend): dupla tem atividade
// em dupla e os dois administram; grupo tem placar entre todos; "só eu" não
// aceita convite.
const TIPOS = [
  { valor: 'couple', icone: 'heart-handshake', titulo: 'Dupla', texto: 'Duas pessoas, com atividade em dupla. As duas administram.', exemplo: 'Ex: Eu e a Ana', botao: 'Criar dupla' },
  { valor: 'group', icone: 'users', titulo: 'Grupo', texto: 'Até 50 pessoas, com placar entre todo mundo.', exemplo: 'Ex: Corrida de domingo', botao: 'Criar grupo' },
  { valor: 'individual', icone: 'user', titulo: 'Só eu', texto: 'Um espaço só seu, sem convite nem placar.', exemplo: 'Ex: Meu desafio', botao: 'Criar meu espaço' },
]

export default function Grupos() {
  const { user, groups, groupId, refreshGroups, selectGroup, logout } = useApp()
  const navigate = useNavigate()
  // Aberta por /grupos (vinda da troca de grupo) ela tem para onde voltar;
  // aberta pela aba Grupo sem grupo nenhum, ela É a aba.
  const avulsa = useLocation().pathname === '/grupos'

  const abrir = (id) => {
    selectGroup(id)
    if (avulsa) navigate('/grupo')
  }
  const invite = pendingInvite()
  // ?acao=criar|entrar: os atalhos da aba Grupo já abrem no formulário certo.
  const [params] = useSearchParams()
  const acao = params.get('acao')
  const [tab, setTab] = useState(invite || acao === 'entrar' ? 'join' : 'create') // create | join
  const formulario = useRef(null)
  const [name, setName] = useState('')
  const [groupType, setGroupType] = useState('group') // 'individual' | 'couple' | 'group'
  const [code, setCode] = useState(invite || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const [shared, setShared] = useState(null)
  const autoTried = useRef(false)

  async function run(fn) {
    if (busy) return
    setBusy(true)
    setErr(null)
    try {
      const g = await fn()
      await refreshGroups()
      clearInvite()
      abrir(g.id)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const create = () => run(() => api.createGroup({ name: name.trim(), group_type: groupType }))
  const join = (c) => run(() => api.joinGroup({ invite_code: (c || code).trim() }))

  useEffect(() => {
    if (invite && !autoTried.current) {
      autoTried.current = true
      join(invite)
    }
  }, [invite]) // eslint-disable-line react-hooks/exhaustive-deps

  // Vindo de um atalho, a tela desce até o formulário e já põe o cursor nele —
  // com vários grupos na lista, ele ficava lá embaixo.
  useEffect(() => {
    if (!acao || !formulario.current) return
    formulario.current.scrollIntoView({ block: 'start', behavior: 'instant' })
    formulario.current.querySelector('input')?.focus({ preventScroll: true })
  }, [acao])

  const tipo = TIPOS.find((t) => t.valor === groupType) || TIPOS[1]

  async function share(g) {
    const r = await shareInvite(g.invite_code, g.name)
    if (r === 'copied' || r === 'shared') {
      setShared(g.id)
      setTimeout(() => setShared(null), 1800)
    }
  }

  return (
    <div className="screen" style={{ paddingTop: 'var(--space-8)', paddingLeft: 'var(--gutter-screen)', paddingRight: 'var(--gutter-screen)', display: 'flex', flexDirection: 'column', minHeight: '100vh', justifyContent: 'center' }}>
      {avulsa && groupId ? (
        <div style={{ alignSelf: 'flex-start', marginBottom: 'var(--space-6)' }}>
          <VoltarPara para="/grupo" />
        </div>
      ) : null}

      <div style={{ textAlign: 'center', marginBottom: 'var(--space-8)' }}>
        <h1 style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-title-1)', fontWeight: 'var(--fw-bold)', color: 'var(--text-primary)' }}>
          Seus grupos
        </h1>
        <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body)', color: 'var(--text-secondary)', marginTop: 'var(--space-2)' }}>
          Olá, {user?.name?.split(' ')[0] || 'você'}! Crie um grupo ou uma dupla, ou entre com um convite.
        </p>
      </div>

      {invite && (
        <Card style={{ background: 'var(--surface-accent-soft)', borderColor: 'var(--blue-glow)', marginBottom: 'var(--space-6)' }}>
          <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body)', color: 'var(--blue-glow)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icon name="info" size={16} />
            <span>Você foi convidado com o código <b>{invite}</b>{busy ? ' — entrando…' : ''}</span>
          </div>
        </Card>
      )}

      {groups.length > 0 && (
        <div style={{ marginBottom: 'var(--space-8)' }}>
          <Card pad="0 var(--pad-card)">
            {groups.map((g, i) => (
              <ListRow
                key={g.id}
                title={g.name}
                subtitle={`${g.member_count} ${g.member_count === 1 ? 'participante' : 'participantes'} · ${(g.role_label ?? (g.role === 'owner' ? 'Dono' : 'Membro')).toLowerCase()}`}
                divider={i < groups.length - 1}
                chevron={false}
                leading={
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 'var(--radius-pill)',
                      background: 'var(--surface-input)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flex: 'none',
                    }}
                  >
                    <Icon name="users" size={16} color="var(--text-secondary)" />
                  </div>
                }
                trailing={
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                    {/* Convidar vira só o ícone: com dois botões de texto o
                        nome do grupo ficava espremido em três linhas. */}
                    {g.invite_code && g.rules?.invite && g.invites_open !== false ? (
                      <IconButton
                        icon={shared === g.id ? 'check' : 'share'}
                        label={shared === g.id ? 'Convite copiado' : `Convidar para ${g.name}`}
                        size={36}
                        onClick={() => share(g)}
                        disabled={shared === g.id}
                      />
                    ) : null}
                    {g.id === groupId && avulsa ? (
                      <Button variant="secondary" size="sm" onClick={() => navigate('/grupo')}>
                        Atual
                      </Button>
                    ) : (
                      // "Abrir", e não "Entrar": entrar é o que se faz com código.
                      <Button variant="accent" size="sm" onClick={() => abrir(g.id)}>
                        Abrir
                      </Button>
                    )}
                  </div>
                }
              />
            ))}
          </Card>
        </div>
      )}

      <div ref={formulario} style={{ scrollMarginTop: 'calc(env(safe-area-inset-top, 0px) + var(--space-6))' }}>
      <Card>
        <SegmentedControl
          options={[{ label: 'Criar novo', value: 'create' }, { label: 'Entrar com código', value: 'join' }]}
          value={tab}
          onChange={setTab}
          style={{ marginBottom: 'var(--space-6)' }}
        />

        {tab === 'create' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <div role="radiogroup" aria-label="Tipo" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {TIPOS.map((t) => (
                <OpcaoTipo key={t.valor} tipo={t} marcado={groupType === t.valor} onEscolher={() => setGroupType(t.valor)} />
              ))}
            </div>
            <Input
              label="Nome"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && name.trim() && create()}
              placeholder={tipo.exemplo}
              maxLength={60}
            />
            <Button variant="primary" fullWidth disabled={busy || !name.trim()} onClick={create}>
              {busy ? 'Criando…' : tipo.botao}
            </Button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <Input
              label="Código de convite"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && code.trim() && join()}
              placeholder="Ex: 25NGVV"
              maxLength={12}
              style={{ textTransform: 'uppercase', letterSpacing: '2px' }}
            />
            <p style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-tertiary)' }}>
              Quem administra o grupo acha o código na aba Grupo, no cartão de convite.
            </p>
            <Button variant="primary" fullWidth disabled={busy || !code.trim()} onClick={() => join()}>
              {busy ? 'Entrando…' : 'Entrar no grupo'}
            </Button>
          </div>
        )}

        {err && <div role="alert" style={{ color: 'var(--danger)', marginTop: 'var(--space-4)', textAlign: 'center', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-caption)' }}>{err}</div>}
      </Card>
      </div>

      <div style={{ textAlign: 'center', marginTop: 'var(--space-8)', paddingBottom: 'var(--space-8)' }}>
        <button 
          onClick={logout} 
          style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-caption)', textDecoration: 'underline', cursor: 'pointer' }}
        >
          Sair da conta
        </button>
      </div>
    </div>
  )
}

/** Uma opção de tipo (dupla, grupo, só eu): botão de rádio do tamanho do dedo. */
function OpcaoTipo({ tipo, marcado, onEscolher }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={marcado}
      onClick={onEscolher}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-5)',
        width: '100%',
        padding: 'var(--space-5)',
        borderRadius: 'var(--radius-md)',
        border: `1px solid ${marcado ? 'var(--blue-glow)' : 'var(--line-hairline)'}`,
        background: marcado ? 'var(--surface-accent-soft)' : 'var(--surface-input)',
        color: 'var(--text-primary)',
        textAlign: 'left',
        cursor: 'pointer',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <span
        style={{
          width: 36,
          height: 36,
          flex: 'none',
          borderRadius: 'var(--radius-pill)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: marcado ? 'var(--blue-glow)' : 'var(--surface-pill)',
        }}
      >
        <Icon name={tipo.icone} size={18} color="var(--text-primary)" />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body)', fontWeight: 'var(--fw-semibold)' }}>
          {tipo.titulo}
        </span>
        <span style={{ display: 'block', marginTop: 2, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-secondary)' }}>
          {tipo.texto}
        </span>
      </span>
      <Icon name={marcado ? 'check-circle' : 'circle'} size={20} color={marcado ? 'var(--blue-glow)' : 'var(--text-tertiary)'} />
    </button>
  )
}
