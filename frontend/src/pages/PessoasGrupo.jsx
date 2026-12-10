import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../store.jsx'
import { api } from '../api.js'
import { Avatar, Badge, Button, Card, Icon, ListRow } from '../design-system/components/index.js'
import Sheet from '../components/Sheet.jsx'
import Confirmar from '../components/Confirmar.jsx'
import VoltarPara from '../components/VoltarPara.jsx'
import { useToast } from '../components/Toast.jsx'

const TOM_DO_PAPEL = { owner: 'accent', admin: 'outline', member: 'neutral' }

const desde = (iso) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : ''

const primeiro = (nome) => (nome || '').split(' ')[0]

/**
 * Quem está no grupo e quem administra.
 *
 * Antes o papel existia só no banco ("dono" ou "membro") e não mudava nada
 * além de quem gerava desafio por IA. Aqui ele fica à vista, e quem pode
 * mexer nele mexe: o dono dá e tira a administração e passa o grupo adiante;
 * quem administra tira do grupo quem só participa.
 */
export default function PessoasGrupo() {
  const { groupId, refreshAll } = useApp()
  const navigate = useNavigate()
  const aviso = useToast()
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(null)
  const [aberta, setAberta] = useState(null) // pessoa com a folha de ações aberta
  const [confirmando, setConfirmando] = useState(null) // { tipo, pessoa }
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(async () => {
    if (!groupId) return
    try {
      setDados(await api.members(groupId))
    } catch (e) {
      setErro(e.message)
    }
  }, [groupId])

  useEffect(() => {
    carregar()
  }, [carregar])

  useEffect(() => {
    if (!groupId) navigate('/grupo', { replace: true })
  }, [groupId, navigate])

  const aplicar = async (fazer, texto, icone = 'check') => {
    if (ocupado) return
    setOcupado(true)
    setErro(null)
    try {
      setDados(await fazer())
      setAberta(null)
      await refreshAll() // o meu papel pode ter mudado (transferência)
      aviso({ text: texto, icon: icone, tone: 'success' })
    } catch (e) {
      setErro(e.message)
    } finally {
      setOcupado(false)
    }
  }

  const tornarAdmin = (p) =>
    aplicar(() => api.setMemberRole(groupId, p.membership_id, 'admin'),
      `${primeiro(p.name)} agora administra o desafio`, 'shield')
  const tirarAdmin = (p) =>
    aplicar(() => api.setMemberRole(groupId, p.membership_id, 'member'),
      `${primeiro(p.name)} não administra mais`)

  if (!dados && !erro) {
    return <div className="screen center muted" style={{ padding: 'var(--space-6)', color: 'var(--text-tertiary)' }}>Carregando…</div>
  }

  const pessoas = dados?.members ?? []
  const grupo = dados?.group
  const casal = grupo?.group_type === 'couple'
  const temAcao = (p) => p.can_promote || p.can_demote || p.can_transfer || p.can_remove

  return (
    <div
      className="screen"
      style={{
        paddingTop: 'var(--space-6)',
        paddingLeft: 'var(--gutter-screen)',
        paddingRight: 'var(--gutter-screen)',
        paddingBottom: 'var(--space-11)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-7)',
      }}
    >
      <header style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-5)' }}>
        <VoltarPara para="/grupo" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-title-2)', fontWeight: 'var(--fw-bold)', color: 'var(--text-primary)' }}>
            Pessoas
          </h1>
          <p style={{ margin: '2px 0 0', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-tertiary)' }}>
            {pessoas.length} {pessoas.length === 1 ? 'participante' : 'participantes'}
            {grupo ? ` · você é ${grupo.role_label.toLowerCase()}` : ''}
          </p>
        </div>
      </header>

      {erro ? (
        <p role="alert" style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--danger)' }}>
          {erro}
        </p>
      ) : null}

      <Card pad="0 var(--pad-card)">
        {pessoas.map((p, i) => (
          <ListRow
            key={p.membership_id}
            divider={i < pessoas.length - 1}
            leading={<Avatar src={p.photo} name={p.name} size={36} />}
            title={
              <span style={{ fontWeight: p.is_me ? 'var(--fw-semibold)' : 'var(--fw-regular)' }}>
                {p.name}
                {p.is_me ? ' · você' : ''}
              </span>
            }
            subtitle={p.joined_at ? `No grupo desde ${desde(p.joined_at)}` : null}
            trailing={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                <Badge tone={TOM_DO_PAPEL[p.role]}>{p.role_label}</Badge>
                {temAcao(p) ? <Icon name="more-horizontal" size={18} color="var(--text-tertiary)" /> : null}
              </span>
            }
            chevron={false}
            onClick={temAcao(p) ? () => setAberta(p) : undefined}
          />
        ))}
      </Card>

      <Card>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <Papel icone="crown" nome="Dono">
            Exclui o grupo, decide quem administra e pode passar o grupo para outra pessoa.
          </Papel>
          <Papel icone="shield" nome="Admin">
            {casal
              ? 'Num casal os dois administram: mudam as regras do desafio e moderam o feed e a conversa.'
              : 'Muda as regras e a janela do desafio, tira desafios do sorteio, remove quem só participa e modera o feed e a conversa.'}
          </Papel>
          <Papel icone="user" nome="Membro">
            Participa do desafio, do placar, do feed e da conversa. Pode sair quando quiser.
          </Papel>
        </div>
      </Card>

      {aberta && (
        <Sheet title={aberta.name} onClose={() => !ocupado && setAberta(null)}>
          <Card pad="0 var(--pad-card)">
            {aberta.can_promote && (
              <ListRow
                icon="shield"
                title="Tornar admin"
                subtitle="Passa a mudar as regras do desafio e a moderar"
                onClick={() => tornarAdmin(aberta)}
                chevron={false}
              />
            )}
            {aberta.can_demote && (
              <ListRow
                icon="user"
                title="Tirar a administração"
                subtitle="Continua no grupo, só participando"
                onClick={() => tirarAdmin(aberta)}
                chevron={false}
              />
            )}
            {aberta.can_transfer && (
              <ListRow
                icon="crown"
                title="Passar o grupo para esta pessoa"
                subtitle="Você continua como admin"
                onClick={() => setConfirmando({ tipo: 'transferir', pessoa: aberta })}
                chevron={false}
              />
            )}
            {aberta.can_remove && (
              <ListRow
                icon="user-minus"
                title="Remover do grupo"
                danger
                onClick={() => setConfirmando({ tipo: 'remover', pessoa: aberta })}
                chevron={false}
                divider={false}
              />
            )}
          </Card>
          <Button variant="ghost" fullWidth onClick={() => setAberta(null)} disabled={ocupado}>
            Fechar
          </Button>
        </Sheet>
      )}

      {confirmando?.tipo === 'remover' && (
        <Confirmar
          titulo={`Remover ${primeiro(confirmando.pessoa.name)} do grupo?`}
          descricao={`Sai junto o que essa pessoa fez aqui: os dias do desafio, os pontos do placar, as mensagens e as publicações. Os treinos registrados, os hábitos e o XP continuam na conta dela. Para voltar, ela precisa de um convite.`}
          rotuloConfirmar="Remover"
          rotuloOcupado="Removendo…"
          onConfirmar={async () => {
            const p = confirmando.pessoa
            setDados(await api.removeMember(groupId, p.membership_id))
            setAberta(null)
            await refreshAll()
            aviso({ text: `${primeiro(p.name)} saiu do grupo`, icon: 'user-minus' })
          }}
          onFechar={() => setConfirmando(null)}
        />
      )}

      {confirmando?.tipo === 'transferir' && (
        <Confirmar
          titulo={`Passar o grupo para ${primeiro(confirmando.pessoa.name)}?`}
          descricao={`${primeiro(confirmando.pessoa.name)} vira dono: poderá excluir o grupo e decidir quem administra. Você continua como admin — e só volta a ser dono se receber o grupo de volta.`}
          rotuloConfirmar="Passar o grupo"
          rotuloOcupado="Passando…"
          onConfirmar={async () => {
            const p = confirmando.pessoa
            setDados(await api.transferGroup(groupId, p.membership_id))
            setAberta(null)
            await refreshAll()
            aviso({ text: `${primeiro(p.name)} agora é dono do grupo`, icon: 'crown', tone: 'success' })
          }}
          onFechar={() => setConfirmando(null)}
        />
      )}
    </div>
  )
}

function Papel({ icone, nome, children }) {
  return (
    <div style={{ display: 'flex', gap: 'var(--space-4)' }}>
      <Icon name={icone} size={16} color="var(--text-tertiary)" style={{ marginTop: 2 }} />
      <p style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-secondary)' }}>
        <strong style={{ color: 'var(--text-primary)', fontWeight: 'var(--fw-semibold)' }}>{nome}.</strong> {children}
      </p>
    </div>
  )
}
