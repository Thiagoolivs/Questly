import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../store.jsx'
import { api } from '../api.js'
import { Button, Card, Chip, Icon, IconButton, Input, ListRow, Select } from '../design-system/components/index.js'
import Switch from '../components/Switch.jsx'
import VoltarPara from '../components/VoltarPara.jsx'
import Sheet from '../components/Sheet.jsx'
import Confirmar from '../components/Confirmar.jsx'
import CatalogoDesafios from '../components/CatalogoDesafios.jsx'
import { useToast } from '../components/Toast.jsx'
import { shareInvite } from '../utils/invite.js'

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const TIMEZONES = [
  ['America/Sao_Paulo', 'Brasília (São Paulo)'],
  ['America/Bahia', 'Salvador (Bahia)'],
  ['America/Fortaleza', 'Fortaleza'],
  ['America/Recife', 'Recife'],
  ['America/Manaus', 'Manaus (AM)'],
  ['America/Cuiaba', 'Cuiabá (MT)'],
  ['America/Rio_Branco', 'Rio Branco (AC)'],
  ['America/Noronha', 'Fernando de Noronha'],
  ['America/New_York', 'Nova York (EUA Leste)'],
  ['America/Los_Angeles', 'Los Angeles (EUA Oeste)'],
  ['Europe/Lisbon', 'Lisboa'],
  ['Europe/London', 'Londres'],
  ['UTC', 'UTC'],
]

const TIPO = { individual: 'Individual', couple: 'Casal', group: 'Grupo' }
const DURACOES = [7, 14, 21, 30, 60, 90]

const primeiro = (nome) => (nome || '').split(' ')[0]

function amanhaCedo() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T00:00`
}

export default function Config() {
  const { groupId, group, refresh, refreshAll, forgetGroup } = useApp()
  const navigate = useNavigate()
  const aviso = useToast()
  const [s, setS] = useState(null)
  const [saved, setSaved] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [err, setErr] = useState(null)
  const [erroSalvar, setErroSalvar] = useState(null)
  const [genBusy, setGenBusy] = useState(false)
  const [genMsg, setGenMsg] = useState(null)
  const [pessoas, setPessoas] = useState(null)
  const [versaoCatalogo, setVersaoCatalogo] = useState(0)
  // Uma folha por vez: renomear | novo-codigo | encerrar | novo-desafio | sair | excluir
  const [folha, setFolha] = useState(null)

  const admin = !!group?.is_admin
  const dono = !!group?.is_owner

  useEffect(() => {
    if (!groupId) return
    setS(null)
    api.settings(groupId)
      .then(setS)
      .catch((e) => setErr(e.message))
    api.members(groupId).then(setPessoas).catch(() => setPessoas(null))
  }, [groupId])

  useEffect(() => {
    if (!groupId) navigate('/grupo', { replace: true })
  }, [groupId, navigate])

  if (err) return <div className="screen center error" style={{ padding: 'var(--space-6)', color: 'var(--danger)' }}>{err}</div>
  if (!s || !group) return <div className="screen center muted" style={{ padding: 'var(--space-6)', color: 'var(--text-tertiary)' }}>Carregando…</div>

  const set = (patch) => setS({ ...s, ...patch })

  const toggleRest = (i) => {
    const days = new Set(s.rest_days || [])
    days.has(i) ? days.delete(i) : days.add(i)
    set({ rest_days: [...days].sort() })
  }

  // A janela do desafio vem da resposta do servidor; o resto da página pode ter
  // edição ainda não salva, que não deve ser atropelada.
  const aplicarJanela = (d) =>
    setS((prev) => ({
      ...prev,
      challenge_start: d.challenge_start,
      challenge_end: d.challenge_end,
      challenge_status: d.challenge_status,
      start_date: d.start_date,
      duration_days: d.duration_days,
    }))

  async function save() {
    if (salvando) return
    setSalvando(true)
    setErroSalvar(null)
    try {
      await api.updateSettings(groupId, {
        timezone: s.timezone || 'America/Sao_Paulo',
        challenge_start: s.challenge_start,
        challenge_end: s.challenge_end,
        water_goal_l: Number(s.water_goal_l),
        steps_goal: Number(s.steps_goal),
        protein_goal_g: Number(s.protein_goal_g),
        calories_goal: Number(s.calories_goal),
        sleep_goal_h: Number(s.sleep_goal_h),
        rest_days: s.rest_days || [],
        spiritual_enabled: s.spiritual_enabled,
        disabled_areas: s.disabled_areas || [],
        custom_challenges: s.custom_challenges || {},
      })
      await refresh()
      setVersaoCatalogo((v) => v + 1)
      setSaved(true)
      setTimeout(() => setSaved(false), 1800)
    } catch (e) {
      setErroSalvar(e.message)
    } finally {
      setSalvando(false)
    }
  }

  async function generateAI() {
    if (genBusy) return
    setGenBusy(true)
    setGenMsg(null)
    try {
      const d = await api.generateChallenges(groupId)
      setS((prev) => ({ ...prev, ...d }))
      setGenMsg({ ok: true, text: `Prontos! ${d.count} desafios novos gerados.` })
      setVersaoCatalogo((v) => v + 1)
      await refresh()
    } catch (e) {
      setGenMsg({ ok: false, text: e.message })
    } finally {
      setGenBusy(false)
    }
  }

  const alternarConvites = async () => {
    try {
      await api.updateGroup(groupId, { invites_open: !group.invites_open })
      await refreshAll()
      aviso({
        text: group.invites_open ? 'Entrada por convite fechada' : 'Entrada por convite aberta',
        icon: group.invites_open ? 'lock' : 'lock-open',
      })
    } catch (e) {
      setErroSalvar(e.message)
    }
  }

  // Sair e excluir levam para o próximo espaço da pessoa (ou para criar um).
  const depoisDeSair = async (texto) => {
    const nome = group.name
    await forgetGroup(groupId)
    navigate('/grupo', { replace: true })
    aviso({ text: texto.replace('{nome}', nome), icon: 'log-out' })
  }

  const aiUpdated = s.ai_pool_updated
    ? new Date(s.ai_pool_updated).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
    : null

  const quemAdministra = (pessoas?.members ?? []).filter((p) => p.role !== 'member' && !p.is_me)
  const sozinho = (group.member_count ?? pessoas?.members?.length ?? 1) <= 1
  const herdeiro = pessoas?.heir

  return (
    <div className="screen" style={{ paddingTop: 'var(--space-6)', paddingLeft: 'var(--gutter-screen)', paddingRight: 'var(--gutter-screen)', paddingBottom: 'var(--space-11)' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-5)', marginBottom: 'var(--space-8)' }}>
        <VoltarPara para="/grupo" />
        <div style={{ flex: 1, minWidth: 0 }}>
        <h1 style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-title-2)', fontWeight: 'var(--fw-bold)', color: 'var(--text-primary)' }}>
          Configurações do grupo
        </h1>
        <p style={{ margin: '2px 0 0', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-tertiary)' }}>
          {admin ? 'Valem para todo mundo aqui' : 'Só quem administra muda estas regras'}
        </p>
      </div>
      </header>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-8)' }}>
        <SobreOGrupo
          group={group}
          admin={admin}
          pessoas={pessoas}
          onRenomear={() => setFolha('renomear')}
          onNovoCodigo={() => setFolha('novo-codigo')}
          onAlternarConvites={alternarConvites}
        />

        {!admin ? (
          <Card>
            <div style={{ display: 'flex', gap: 'var(--space-4)' }}>
              <Icon name="lock" size={16} color="var(--text-tertiary)" style={{ marginTop: 2 }} />
              <p style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-secondary)' }}>
                Você vê as regras como estão; quem muda é quem administra
                {quemAdministra.length
                  ? `: ${quemAdministra.map((p) => primeiro(p.name)).join(', ')}.`
                  : '.'}
              </p>
            </div>
          </Card>
        ) : null}

        {/* `disabled` no fieldset trava todos os campos de uma vez para quem
            não administra — a tela continua mostrando as regras, só não mexe. */}
        <fieldset
          disabled={!admin}
          style={{ border: 0, margin: 0, padding: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--space-8)' }}
        >
        <Card>
          <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-title-3)', color: 'var(--text-primary)', marginBottom: 'var(--space-2)' }}>
            Quando o desafio acontece
          </div>
          <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-secondary)', marginBottom: 'var(--space-5)' }}>
            Fora dessa janela ninguém consegue registrar — nem antes de começar,
            nem depois de terminar.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <Input
              label="Começa em"
              type="datetime-local"
              value={(s.challenge_start || '').slice(0, 16)}
              onChange={(e) => set({ challenge_start: e.target.value })}
            />
            <Input
              label="Termina em"
              type="datetime-local"
              value={(s.challenge_end || '').slice(0, 16)}
              onChange={(e) => set({ challenge_end: e.target.value })}
            />
          </div>
          {s.challenge_status && (
            <div style={{ marginTop: 'var(--space-5)' }}>
              <Chip>
                {s.challenge_status === 'active' ? 'Em andamento'
                  : s.challenge_status === 'scheduled' ? 'Ainda não começou' : 'Encerrado'}
              </Chip>
            </div>
          )}
          {admin ? (
            <div style={{ display: 'flex', gap: 'var(--space-4)', marginTop: 'var(--space-6)' }}>
              {s.challenge_status === 'active' ? (
                <Button variant="secondary" fullWidth iconLeft="flag" onClick={() => setFolha('encerrar')}>
                  Encerrar
                </Button>
              ) : null}
              <Button variant="secondary" fullWidth iconLeft="play" onClick={() => setFolha('novo-desafio')}>
                Novo desafio
              </Button>
            </div>
          ) : null}
        </Card>

        <Card>
          <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-title-3)', color: 'var(--text-primary)', marginBottom: 'var(--space-1)' }}>
            Desafios por IA
          </div>
          <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-caption)', color: 'var(--text-secondary)', marginBottom: 'var(--space-4)' }}>
            Gera um lote novo de desafios variados. O app sorteia desse lote a cada dia — todo mundo vê o mesmo desafio.
          </p>

          {s.ai_enabled ? (
            <>
              <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-caption)', color: 'var(--text-secondary)', marginBottom: admin ? 'var(--space-4)' : 0, background: 'var(--surface-input)', padding: 'var(--space-3)', borderRadius: 'var(--radius-md)' }}>
                {s.ai_pool_count > 0
                  ? <><strong style={{ color: 'var(--text-primary)' }}>{s.ai_pool_count} desafios</strong> de IA no lote{aiUpdated ? ` · atualizado em ${aiUpdated}` : ''}.</>
                  : 'Nenhum lote gerado ainda — só os desafios fixos por enquanto.'}
              </div>
              {admin ? (
                <Button variant="secondary" fullWidth disabled={genBusy} onClick={generateAI}>
                  <Icon name="refresh-cw" size={16} /> {genBusy ? 'Gerando…' : 'Gerar novos desafios'}
                </Button>
              ) : null}
              {genMsg && (
                <div style={{ marginTop: 'var(--space-3)', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-caption)', color: genMsg.ok ? 'var(--text-secondary)' : 'var(--danger)' }}>
                  {genMsg.text}
                </div>
              )}
            </>
          ) : (
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-caption)', color: 'var(--text-secondary)', background: 'var(--surface-input)', padding: 'var(--space-3)', borderRadius: 'var(--radius-md)' }}>
              Indisponível neste servidor. Para ativar, configure a API KEY no backend.
            </div>
          )}
        </Card>

        <Card>
          <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-title-3)', color: 'var(--text-primary)', marginBottom: 'var(--space-4)' }}>
            Metas diárias do grupo
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 'var(--space-5)' }}>
            <Input label="Água (L)" type="number" step="0.1" value={s.water_goal_l} onChange={(e) => set({ water_goal_l: e.target.value })} />
            <Input label="Passos" type="number" value={s.steps_goal} onChange={(e) => set({ steps_goal: e.target.value })} />
            <Input label="Proteína (g)" type="number" value={s.protein_goal_g} onChange={(e) => set({ protein_goal_g: e.target.value })} />
            <Input label="Calorias" type="number" value={s.calories_goal} onChange={(e) => set({ calories_goal: e.target.value })} />
            <Input label="Sono (h)" type="number" step="0.5" value={s.sleep_goal_h} onChange={(e) => set({ sleep_goal_h: e.target.value })} />
          </div>
        </Card>

        <ChallengesCard s={s} set={set} />

        <Card>
          <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-title-3)', color: 'var(--text-primary)', marginBottom: 'var(--space-1)' }}>
            Fuso horário
          </div>
          <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-caption)', color: 'var(--text-secondary)', marginBottom: 'var(--space-4)' }}>
            Define quando o dia vira à meia-noite (o placar zera no seu horário local).
          </p>
          <Select
            value={s.timezone || 'America/Sao_Paulo'}
            onChange={(e) => set({ timezone: e.target.value })}
            options={(TIMEZONES.some(([tz]) => tz === s.timezone) ? TIMEZONES : [[s.timezone, s.timezone], ...TIMEZONES]).map(
              ([tz, label]) => ({ value: tz, label }),
            )}
          />
        </Card>

        <Card>
          <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-title-3)', color: 'var(--text-primary)', marginBottom: 'var(--space-3)' }}>
            Dias de descanso
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            {WEEKDAYS.map((w, i) => (
              <Chip
                key={w}
                selected={(s.rest_days || []).includes(i)}
                onClick={() => toggleRest(i)}
                style={{ flex: 1, minWidth: 0, padding: 0 }}
              >
                {w}
              </Chip>
            ))}
          </div>
        </Card>
        </fieldset>

        <CatalogoDesafios groupId={groupId} versao={versaoCatalogo} />

        {/* Hábitos saíram daqui: eram configuráveis e nenhuma tela do app
            sabia marcá-los, então duplicavam o conceito com os hábitos
            pessoais do Meu Plano — que são os que valem pontos. */}
        <Card>
          <div style={{ display: 'flex', gap: 'var(--space-4)' }}>
            <Icon name="info" size={16} color="var(--text-tertiary)" />
            <p style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-secondary)' }}>
              Hábitos agora são seus, não do grupo: cada pessoa monta os dela em
              Meu Plano · Hábitos. O que se combina aqui é o desafio por área.
            </p>
          </div>
        </Card>

        {/* Sair e excluir ficam por último e longe do botão de salvar: são as
            duas ações desta tela que não têm volta. */}
        <Card pad="0 var(--pad-card)">
          <ListRow
            icon="log-out"
            title="Sair do grupo"
            subtitle={
              sozinho
                ? 'Você é a única pessoa aqui — sair exclui o grupo'
                : dono && herdeiro
                  ? `O grupo passa para ${primeiro(herdeiro.name)}`
                  : 'Seus hábitos, treinos e XP continuam com você'
            }
            danger
            chevron={false}
            divider={dono}
            onClick={() => setFolha('sair')}
          />
          {dono ? (
            <ListRow
              icon="trash"
              title="Excluir grupo"
              subtitle="Apaga o grupo para todo mundo"
              danger
              chevron={false}
              divider={false}
              onClick={() => setFolha('excluir')}
            />
          ) : null}
        </Card>

        {/* `sticky`, não `fixed`: o botão acompanha a rolagem mas continua no
            fluxo, então a página reserva o espaço dele. Fixo e semitransparente
            ele pairava no meio do conteúdo e escondia os campos de trás. */}
        {admin ? (
          <div
            style={{
              position: 'sticky',
              bottom: 0,
              zIndex: 1,
              marginLeft: 'calc(-1 * var(--gutter-screen))',
              marginRight: 'calc(-1 * var(--gutter-screen))',
              padding: 'var(--space-5) var(--gutter-screen)',
              paddingBottom: 'calc(var(--space-5) + env(safe-area-inset-bottom, 0px))',
              background: 'var(--surface-page)',
              borderTop: '1px solid var(--line-hairline)',
            }}
          >
            {erroSalvar ? (
              <p role="alert" style={{ margin: '0 0 var(--space-4)', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--danger)' }}>
                {erroSalvar}
              </p>
            ) : null}
            <Button variant="accent" size="lg" fullWidth onClick={save} disabled={salvando}>
              {saved ? 'Configurações salvas' : salvando ? 'Salvando…' : 'Salvar configurações'}
            </Button>
          </div>
        ) : null}
      </div>

      {folha === 'renomear' && (
        <Renomear
          nomeAtual={group.name}
          onFechar={() => setFolha(null)}
          onSalvar={async (nome) => {
            await api.updateGroup(groupId, { name: nome })
            await refreshAll()
            setFolha(null)
            aviso({ text: 'Nome do grupo atualizado', icon: 'pencil', tone: 'success' })
          }}
        />
      )}

      {folha === 'novo-codigo' && (
        <Confirmar
          titulo="Trocar o código de convite?"
          descricao="O código atual para de funcionar na hora — use quando ele foi parar com quem não devia. Quem já está no grupo continua."
          rotuloConfirmar="Trocar código"
          rotuloOcupado="Trocando…"
          onConfirmar={async () => {
            await api.newInviteCode(groupId)
            await refreshAll()
            aviso({ text: 'Código de convite trocado', icon: 'refresh-cw', tone: 'success' })
          }}
          onFechar={() => setFolha(null)}
        />
      )}

      {folha === 'encerrar' && (
        <Confirmar
          titulo="Encerrar o desafio agora?"
          descricao="A partir de agora ninguém registra mais desafio. O placar do desafio fica como está, e dá para começar outro quando quiser."
          rotuloConfirmar="Encerrar"
          rotuloOcupado="Encerrando…"
          onConfirmar={async () => {
            aplicarJanela(await api.endChallenge(groupId))
            await refresh()
            aviso({ text: 'Desafio encerrado', icon: 'flag' })
          }}
          onFechar={() => setFolha(null)}
        />
      )}

      {folha === 'novo-desafio' && (
        <NovoDesafio
          ativo={s.challenge_status === 'active'}
          onFechar={() => setFolha(null)}
          onComecar={async (corpo) => {
            aplicarJanela(await api.restartChallenge(groupId, corpo))
            await refresh()
            setFolha(null)
            aviso({ text: `Desafio de ${corpo.days} dias marcado`, icon: 'play', tone: 'success' })
          }}
        />
      )}

      {folha === 'sair' && (
        <Confirmar
          titulo={sozinho ? 'Sair e excluir o grupo?' : `Sair de ${group.name}?`}
          descricao={
            sozinho
              ? 'Você é a única pessoa aqui, então o grupo vai embora junto, com tudo o que havia nele. Seus hábitos, rotinas, agenda, treinos registrados e XP continuam na sua conta.'
              : `Saem com você os seus dias do desafio, seus pontos no placar daqui, suas mensagens, publicações e as refeições registradas neste grupo. Seus hábitos, rotinas, agenda, treinos registrados e XP continuam na sua conta.${
                  dono && herdeiro ? ` O grupo passa para ${herdeiro.name}.` : ''
                } Para voltar, só com um convite.`
          }
          rotuloConfirmar="Sair do grupo"
          rotuloOcupado="Saindo…"
          onConfirmar={async () => {
            await api.leaveGroup(groupId)
            await depoisDeSair(sozinho ? 'Grupo {nome} excluído' : 'Você saiu de {nome}')
          }}
          onFechar={() => setFolha(null)}
        />
      )}

      {folha === 'excluir' && (
        <ExcluirGrupo
          nome={group.name}
          pessoas={group.member_count ?? 1}
          onFechar={() => setFolha(null)}
          onExcluir={async () => {
            await api.deleteGroup(groupId)
            await depoisDeSair('Grupo {nome} excluído')
          }}
        />
      )}
    </div>
  )
}

/** Nome, tipo, convite e a porta de entrada do grupo. */
function SobreOGrupo({ group, admin, pessoas, onRenomear, onNovoCodigo, onAlternarConvites }) {
  const total = group.member_count ?? pessoas?.members?.length ?? 1
  const convida = group.rules?.invite && group.invite_code
  const micro = {
    fontFamily: 'var(--font-ui)',
    fontSize: 'var(--fs-micro)',
    letterSpacing: 'var(--ls-caps)',
    textTransform: 'uppercase',
    color: 'var(--text-tertiary)',
  }
  return (
    <Card pad="0 var(--pad-card)">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-5)', padding: 'var(--pad-card) 0' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={micro}>Grupo</div>
          <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-title-3)', fontWeight: 'var(--fw-semibold)', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {group.name}
          </div>
          <div style={{ marginTop: 2, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-tertiary)' }}>
            {TIPO[group.group_type] ?? 'Grupo'} · {total} {total === 1 ? 'participante' : 'participantes'} · você é {(group.role_label || 'membro').toLowerCase()}
          </div>
        </div>
        {admin ? <IconButton icon="pencil" label="Renomear grupo" size={36} onClick={onRenomear} /> : null}
      </div>

      {convida ? (
        <div style={{ borderTop: '1px solid var(--line-hairline)', padding: 'var(--space-6) 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={micro}>Código de convite</div>
              <div style={{ fontFamily: 'var(--font-ui)', fontVariantNumeric: 'tabular-nums', fontSize: 'var(--fs-title-3)', fontWeight: 'var(--fw-semibold)', letterSpacing: '.08em', color: group.invites_open ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                {group.invite_code}
              </div>
            </div>
            {group.invites_open ? (
              <IconButton icon="share" label="Compartilhar convite" size={36} onClick={() => shareInvite(group.invite_code, group.name)} />
            ) : null}
            {admin ? <IconButton icon="refresh-cw" label="Gerar código novo" size={36} onClick={onNovoCodigo} /> : null}
          </div>
          {admin ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-4)', marginTop: 'var(--space-5)' }}>
              <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-secondary)' }}>
                {group.invites_open
                  ? 'Aceitando gente nova pelo convite'
                  : 'Entrada fechada — o código não funciona'}
              </span>
              <Switch checked={!!group.invites_open} onChange={onAlternarConvites} label="Aceitar gente nova pelo convite" />
            </div>
          ) : !group.invites_open ? (
            <p style={{ margin: 'var(--space-3) 0 0', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-tertiary)' }}>
              Quem administra fechou a entrada de gente nova.
            </p>
          ) : null}
        </div>
      ) : null}

      <Link to="/grupo/pessoas" style={{ textDecoration: 'none', color: 'inherit', display: 'block', borderTop: '1px solid var(--line-hairline)' }}>
        <ListRow
          icon="users"
          title="Pessoas e papéis"
          subtitle={admin ? 'Quem administra, quem participa, remover alguém' : 'Quem está aqui e quem administra'}
          onClick={() => {}}
          divider={false}
        />
      </Link>
    </Card>
  )
}

function Renomear({ nomeAtual, onFechar, onSalvar }) {
  const [nome, setNome] = useState(nomeAtual)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const valido = nome.trim() && nome.trim() !== nomeAtual

  const salvar = async () => {
    if (!valido || ocupado) return
    setOcupado(true)
    setErro('')
    try {
      await onSalvar(nome.trim())
    } catch (e) {
      setErro(e.message)
      setOcupado(false)
    }
  }

  return (
    <Sheet
      title="Renomear grupo"
      onClose={ocupado ? () => {} : onFechar}
      footer={
        <>
          <Button variant="ghost" fullWidth onClick={onFechar} disabled={ocupado}>Cancelar</Button>
          <Button variant="accent" fullWidth onClick={salvar} disabled={!valido || ocupado}>
            {ocupado ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <Input label="Nome do grupo" value={nome} maxLength={80} autoFocus onChange={(e) => setNome(e.target.value)} />
      {erro ? <p role="alert" style={{ margin: 0, color: 'var(--danger)', fontSize: 'var(--fs-body-sm)' }}>{erro}</p> : null}
    </Sheet>
  )
}

/** Começar outro ciclo do desafio sem precisar mexer nas duas datas à mão. */
function NovoDesafio({ ativo, onFechar, onComecar }) {
  const [dias, setDias] = useState(30)
  const [quando, setQuando] = useState('agora') // agora | amanha
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  const comecar = async () => {
    if (ocupado) return
    setOcupado(true)
    setErro('')
    try {
      await onComecar({ days: dias, ...(quando === 'amanha' ? { start: amanhaCedo() } : {}) })
    } catch (e) {
      setErro(e.message)
      setOcupado(false)
    }
  }

  const rotulo = { fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-label)', fontWeight: 'var(--fw-medium)', color: 'var(--text-primary)', marginBottom: 'var(--space-3)' }

  return (
    <Sheet
      title="Novo desafio"
      onClose={ocupado ? () => {} : onFechar}
      footer={
        <>
          <Button variant="ghost" fullWidth onClick={onFechar} disabled={ocupado}>Cancelar</Button>
          <Button variant="accent" fullWidth onClick={comecar} disabled={ocupado}>
            {ocupado ? 'Marcando…' : 'Começar desafio'}
          </Button>
        </>
      }
    >
      <p style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-secondary)' }}>
        {ativo
          ? 'O desafio de agora fecha e um novo começa no lugar. O que foi feito antes não conta no novo.'
          : 'Uma janela nova para o grupo voltar a registrar desafio.'}{' '}
        Todo mundo do grupo recebe o aviso.
      </p>
      <div>
        <div style={rotulo}>Duração</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          {DURACOES.map((d) => (
            <Chip key={d} selected={dias === d} onClick={() => setDias(d)}>{d} dias</Chip>
          ))}
        </div>
      </div>
      <div>
        <div style={rotulo}>Começa</div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Chip selected={quando === 'agora'} onClick={() => setQuando('agora')}>Agora</Chip>
          <Chip selected={quando === 'amanha'} onClick={() => setQuando('amanha')}>Amanhã, 0h</Chip>
        </div>
      </div>
      {erro ? <p role="alert" style={{ margin: 0, color: 'var(--danger)', fontSize: 'var(--fs-body-sm)' }}>{erro}</p> : null}
    </Sheet>
  )
}

/**
 * Excluir é o único botão do app que apaga o trabalho de outras pessoas, então
 * pede o nome do grupo digitado — um toque por engano não pode custar o mês
 * de todo mundo.
 */
function ExcluirGrupo({ nome, pessoas, onFechar, onExcluir }) {
  const [digitado, setDigitado] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const confere = digitado.trim().toLowerCase() === nome.trim().toLowerCase()

  const excluir = async () => {
    if (!confere || ocupado) return
    setOcupado(true)
    setErro('')
    try {
      await onExcluir()
    } catch (e) {
      setErro(e.message)
      setOcupado(false)
    }
  }

  return (
    <Sheet
      title={`Excluir ${nome}?`}
      onClose={ocupado ? () => {} : onFechar}
      footer={
        <>
          <Button variant="ghost" fullWidth onClick={onFechar} disabled={ocupado}>Cancelar</Button>
          <Button variant="accent" fullWidth onClick={excluir} disabled={!confere || ocupado} style={{ background: 'var(--danger)' }}>
            {ocupado ? 'Excluindo…' : 'Excluir grupo'}
          </Button>
        </>
      }
    >
      <p style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-secondary)' }}>
        O grupo some para {pessoas > 1 ? `as ${pessoas} pessoas` : 'você'}: placar, desafio, feed, mural,
        conversa, metas e tarefas vão embora e não voltam. Hábitos, rotinas, agenda,
        treinos registrados e XP de cada um continuam na conta de cada um.
      </p>
      <Input
        label={`Digite "${nome}" para confirmar`}
        value={digitado}
        autoComplete="off"
        onChange={(e) => setDigitado(e.target.value)}
      />
      {erro ? <p role="alert" style={{ margin: 0, color: 'var(--danger)', fontSize: 'var(--fs-body-sm)' }}>{erro}</p> : null}
    </Sheet>
  )
}

function ChallengesCard({ s, set }) {
  const areas = s.areas || ['Física', 'Mental', 'Social', 'Relação', 'Espiritual']
  const diffs = [
    { key: 'facil', label: 'Fácil', points: 10 },
    { key: 'medio', label: 'Médio', points: 25 },
    { key: 'dificil', label: 'Difícil', points: 45 },
  ]
  const off = s.disabled_areas || []
  const custom = s.custom_challenges || {}
  const [area, setArea] = useState(areas[0])
  const [diff, setDiff] = useState('facil')
  const [text, setText] = useState('')

  const listOf = (a, d) => (custom[a] && custom[a][d]) || []

  const toggleArea = (a) => {
    const next = off.includes(a) ? off.filter((x) => x !== a) : [...off, a]
    if (next.length >= areas.length) return alert('Deixe pelo menos uma área ativa.')
    set({ disabled_areas: next, spiritual_enabled: !next.includes('Espiritual') })
  }

  const patchArea = (a, patch) =>
    set({ custom_challenges: { ...custom, [a]: { ...(custom[a] || {}), ...patch } } })

  function addChallenge() {
    const t = text.trim()
    if (!t) return
    const cur = listOf(area, diff)
    if (cur.includes(t)) return setText('')
    patchArea(area, { [diff]: [...cur, t] })
    setText('')
  }

  const removeChallenge = (a, d, t) => patchArea(a, { [d]: listOf(a, d).filter((x) => x !== t) })

  const mine = Object.entries(custom).flatMap(([a, block]) =>
    diffs.flatMap((dd) => ((block && block[dd.key]) || []).map((t) => ({ area: a, diff: dd.key, label: dd.label, text: t }))),
  )

  return (
    <Card>
      <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-title-3)', color: 'var(--text-primary)', marginBottom: 'var(--space-1)' }}>
        Desafios Pessoais
      </div>
      <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-caption)', color: 'var(--text-secondary)', marginBottom: 'var(--space-4)' }}>
        Áreas ativas — o dia sorteia um desafio de cada área.
      </p>
      
      {/* Uma fileira de áreas só: antes havia duas quase idênticas — uma para
          ligar/desligar a área, outra para escolher onde escrever — e não dava
          para saber o que cada clique fazia. Agora a área selecionada é a mesma
          coisa nos dois casos. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: 'var(--space-5)' }}>
        {areas.map((a) => (
          <Chip key={a} selected={area === a} onClick={() => setArea(a)}>
            {a}
          </Chip>
        ))}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-4)',
          padding: 'var(--space-4) 0',
          borderTop: '1px solid var(--line-hairline)',
          borderBottom: '1px solid var(--line-hairline)',
          marginBottom: 'var(--space-5)',
        }}
      >
        <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-secondary)' }}>
          Sortear desafios de <strong style={{ color: 'var(--text-primary)' }}>{area}</strong>
        </span>
        <Switch checked={!off.includes(area)} onChange={() => toggleArea(area)} label={`Ativar área ${area}`} />
      </div>

      {off.includes(area) ? (
        <p style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-tertiary)' }}>
          Área desligada — nada de {area.toLowerCase()} aparece no dia.
        </p>
      ) : (
        <>
          <p style={{ margin: '0 0 var(--space-4)', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body-sm)', color: 'var(--text-secondary)' }}>
            Escreva desafios de vocês — eles entram no sorteio junto com os do app.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
            {diffs.map((d) => (
              <Chip key={d.key} selected={diff === d.key} onClick={() => setDiff(d.key)}>
                {d.label} · {d.points} pts
              </Chip>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', marginBottom: 'var(--space-6)' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Input
                placeholder={`Desafio de ${area.toLowerCase()}…`}
                value={text}
                maxLength={160}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addChallenge()}
              />
            </div>
            <IconButton icon="plus" tone="accent" label="Adicionar desafio" disabled={!text.trim()} onClick={addChallenge} />
          </div>
        </>
      )}

      {mine.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginBottom: 'var(--space-6)' }}>
          {mine.map((c) => (
            <div key={c.area + c.diff + c.text} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-3)', background: 'var(--surface-input)', padding: 'var(--space-3)', borderRadius: 'var(--radius-md)' }}>
              <div>
                <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-caption)', color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: 2 }}>
                  {c.area} · {c.label}
                </div>
                <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-body)', color: 'var(--text-primary)' }}>
                  {c.text}
                </div>
              </div>
              <button 
                onClick={() => removeChallenge(c.area, c.diff, c.text)}
                style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: 'var(--space-1)' }}
              >
                <Icon name="x" size={16} />
              </button>
            </div>
          ))}
        </div>
      )}

      {areas.filter((a) => !off.includes(a)).map((a) => {
        const has = diffs.some((d) => listOf(a, d.key).length)
        if (!has) return null
        return (
          <div key={a} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-3) 0', borderTop: '1px solid var(--line-hairline)' }}>
            <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-caption)', color: 'var(--text-secondary)' }}>
              Em <strong>{a}</strong>, usar só desafios criados
            </span>
            <Switch
              checked={!!(custom[a] && custom[a].only)}
              onChange={() => patchArea(a, { only: !(custom[a] && custom[a].only) })}
              label={`Em ${a}, usar só desafios criados`}
            />
          </div>
        )
      })}
    </Card>
  )
}
