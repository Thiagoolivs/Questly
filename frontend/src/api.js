// Cliente HTTP do Questly. Em produção o backend serve o próprio frontend, então
// a API fica na mesma origem (BASE vazio → caminhos relativos /api/...). Em dev,
// o padrão aponta para o backend local. VITE_API_URL sobrescreve quando definido.
const BASE = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8000' : '')

const TOKEN_KEY = 'questly.token'
let TOKEN = localStorage.getItem(TOKEN_KEY) || null
let onAuthFail = null

export function setToken(t) {
  TOKEN = t || null
  if (t) localStorage.setItem(TOKEN_KEY, t)
  else localStorage.removeItem(TOKEN_KEY)
}
export const getToken = () => TOKEN
export function setOnAuthFail(fn) {
  onAuthFail = fn
}

async function req(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (auth && TOKEN) headers.Authorization = `Bearer ${TOKEN}`
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    if (res.status === 401 && auth && onAuthFail) onAuthFail()
    const err = new Error(prettyError(res.status, detail))
    err.status = res.status
    throw err
  }
  return res.json()
}

// Extrai a mensagem "detail" do FastAPI, quando houver.
function prettyError(status, raw) {
  try {
    const j = JSON.parse(raw)
    if (typeof j.detail === 'string') return j.detail
  } catch {
    /* ignore */
  }
  return `HTTP ${status}${raw ? ' — ' + raw : ''}`
}

const qs = (day) => (day ? `?day=${encodeURIComponent(day)}` : '')

export const api = {
  BASE,
  // --- auth ---
  register: (b) => req('/api/auth/register', { method: 'POST', body: b, auth: false }),
  login: (b) => req('/api/auth/login', { method: 'POST', body: b, auth: false }),
  authConfig: () => req('/api/auth/config', { auth: false }),
  googleAuth: (b) => req('/api/auth/google', { method: 'POST', body: b, auth: false }),
  forgotPassword: (b) => req('/api/auth/forgot-password', { method: 'POST', body: b, auth: false }),
  resetPassword: (b) => req('/api/auth/reset-password', { method: 'POST', body: b, auth: false }),
  me: () => req('/api/auth/me'),
  updateMe: (b) => req('/api/users/me', { method: 'PUT', body: b }),
  // --- grupos ---
  groups: () => req('/api/groups'),
  createGroup: (b) => req('/api/groups', { method: 'POST', body: b }),
  joinGroup: (b) => req('/api/groups/join', { method: 'POST', body: b }),
  // --- administração do grupo ---
  members: (g) => req(`/api/groups/${g}/members`),
  updateGroup: (g, b) => req(`/api/groups/${g}`, { method: 'PUT', body: b }),
  newInviteCode: (g) => req(`/api/groups/${g}/invite-code`, { method: 'POST' }),
  setMemberRole: (g, mid, role) => req(`/api/groups/${g}/members/${mid}/role`, { method: 'PUT', body: { role } }),
  transferGroup: (g, mid) => req(`/api/groups/${g}/transfer`, { method: 'POST', body: { membership_id: mid } }),
  removeMember: (g, mid) => req(`/api/groups/${g}/members/${mid}`, { method: 'DELETE' }),
  leaveGroup: (g, b = {}) => req(`/api/groups/${g}/leave`, { method: 'POST', body: b }),
  deleteGroup: (g) => req(`/api/groups/${g}`, { method: 'DELETE' }),
  endChallenge: (g) => req(`/api/groups/${g}/challenge/end`, { method: 'POST' }),
  restartChallenge: (g, b) => req(`/api/groups/${g}/challenge/restart`, { method: 'POST', body: b }),
  challengeCatalog: (g) => req(`/api/groups/${g}/challenges/catalog`),
  blockChallenge: (g, b) => req(`/api/groups/${g}/challenges/block`, { method: 'POST', body: b }),
  // --- por grupo ---
  state: (g) => req(`/api/groups/${g}/state`),
  settings: (g) => req(`/api/groups/${g}/settings`),
  updateSettings: (g, b) => req(`/api/groups/${g}/settings`, { method: 'PUT', body: b }),
  member: (g, mid) => req(`/api/groups/${g}/members/${mid}`),
  setMood: (g, b) => req(`/api/groups/${g}/day/mood`, { method: 'POST', body: b }),
  setChallenge: (g, b) => req(`/api/groups/${g}/day/challenge`, { method: 'POST', body: b }),
  reroll: (g, b) => req(`/api/groups/${g}/day/reroll`, { method: 'POST', body: b }),
  jointList: (g, day) => req(`/api/groups/${g}/joint${qs(day)}`),
  jointAdd: (g, b) => req(`/api/groups/${g}/joint`, { method: 'POST', body: b }),
  jointRemove: (g, aid) => req(`/api/groups/${g}/joint/${aid}`, { method: 'DELETE' }),
  // --- push ---
  pushKey: () => req('/api/push/key', { auth: false }),
  pushSubscribe: (b) => req('/api/push/subscribe', { method: 'POST', body: b }),
  pushUnsubscribe: (b) => req('/api/push/unsubscribe', { method: 'POST', body: b }),
  history: (g, mid) => req(`/api/groups/${g}/history/${mid}`),
  achievements: (g, mid) => req(`/api/groups/${g}/achievements/${mid}`),
  ranking: (g) => req(`/api/groups/${g}/ranking`),
  challengesToday: (g, day) => req(`/api/groups/${g}/challenges/today${qs(day)}`),
  generateChallenges: (g) => req(`/api/groups/${g}/challenges/generate`, { method: 'POST' }),
  messages: (g, afterId = 0) => req(`/api/groups/${g}/messages${afterId ? `?after_id=${afterId}` : ''}`),
  sendMessage: (g, b) => req(`/api/groups/${g}/messages`, { method: 'POST', body: b }),
  activities: (g) => req(`/api/groups/${g}/activities`),
  // Divulgar conquista no grupo: o cliente diz o quê, o servidor confere e
  // escreve a frase.
  shareOptions: (g) => req(`/api/groups/${g}/share/options`),
  share: (g, b) => req(`/api/groups/${g}/share`, { method: 'POST', body: b }),
  setAutoShare: (g, b) => req(`/api/groups/${g}/auto-share`, { method: 'PUT', body: b }),
  createActivityRecord: (g, b) => req(`/api/groups/${g}/activity-record`, { method: 'POST', body: b }),
  deleteActivityRecord: (g, id) => req(`/api/groups/${g}/activity-record/${id}`, { method: 'DELETE' }),
  deleteActivity: (g, aid) => req(`/api/groups/${g}/activities/${aid}`, { method: 'DELETE' }),
  deleteMessage: (g, id) => req(`/api/groups/${g}/messages/${id}`, { method: 'DELETE' }),
  reactActivity: (g, aid, b) => req(`/api/groups/${g}/activities/${aid}/react`, { method: 'POST', body: b }),
  comments: (g, aid) => req(`/api/groups/${g}/activities/${aid}/comments`),
  addComment: (g, aid, b) => req(`/api/groups/${g}/activities/${aid}/comments`, { method: 'POST', body: b }),
  deleteComment: (g, aid, cid) => req(`/api/groups/${g}/activities/${aid}/comments/${cid}`, { method: 'DELETE' }),
  // --- motivação dentro do grupo ---
  nudge: (g, b) => req(`/api/groups/${g}/nudge`, { method: 'POST', body: b }),
  targets: (g) => req(`/api/groups/${g}/targets`),
  createTarget: (g, b) => req(`/api/groups/${g}/targets`, { method: 'POST', body: b }),
  endTarget: (g, id) => req(`/api/groups/${g}/targets/${id}`, { method: 'DELETE' }),
  duel: (g) => req(`/api/groups/${g}/duel`),
  radar: (g) => req(`/api/groups/${g}/radar`),
  gallery: (g) => req(`/api/groups/${g}/gallery`),
  goals: (g) => req(`/api/groups/${g}/goals`),
  createGoal: (g, b) => req(`/api/groups/${g}/goals`, { method: 'POST', body: b }),
  goalCheckin: (g, id, b) => req(`/api/groups/${g}/goals/${id}/checkin`, { method: 'POST', body: b }),
  endGoal: (g, id) => req(`/api/groups/${g}/goals/${id}`, { method: 'DELETE' }),
  tasks: (g, opts = '') => req(`/api/groups/${g}/tasks${opts}`),
  createTask: (g, b) => req(`/api/groups/${g}/tasks`, { method: 'POST', body: b }),
  completeTask: (g, id, b) => req(`/api/groups/${g}/tasks/${id}/complete`, { method: 'POST', body: b }),
  deleteTask: (g, id) => req(`/api/groups/${g}/tasks/${id}`, { method: 'DELETE' }),
  meals: (g, day) => req(`/api/groups/${g}/meals${qs(day)}`),
  addMeal: (g, b) => req(`/api/groups/${g}/meals`, { method: 'POST', body: b }),
  addMealText: (g, b) => req(`/api/groups/${g}/meals/text`, { method: 'POST', body: b }),
  // Valores já sabidos, sem IA — é também o caminho de volta de uma exclusão.
  addMealManual: (g, b) => req(`/api/groups/${g}/meals/manual`, { method: 'POST', body: b }),
  addMealFoods: (g, b) => req(`/api/groups/${g}/meals/foods`, { method: 'POST', body: b }),
  searchFoods: (q) => req(`/api/foods?q=${encodeURIComponent(q)}`),
  updateMeal: (g, id, b) => req(`/api/groups/${g}/meals/${id}`, { method: 'PATCH', body: b }),
  deleteMeal: (g, id) => req(`/api/groups/${g}/meals/${id}`, { method: 'DELETE' }),
  addWater: (g, b) => req(`/api/groups/${g}/water`, { method: 'POST', body: b }),
  // --- calendar, routines, habits (Fase 2) ---
  calendar: () => req('/api/calendar'),
  createCalendarActivity: (b) => req('/api/calendar', { method: 'POST', body: b }),
  updateCalendarActivity: (id, b) => req(`/api/calendar/${id}`, { method: 'PUT', body: b }),
  deleteCalendarActivity: (id) => req(`/api/calendar/${id}`, { method: 'DELETE' }),
  routines: () => req('/api/routines'),
  createRoutine: (b) => req('/api/routines', { method: 'POST', body: b }),
  updateRoutine: (id, b) => req(`/api/routines/${id}`, { method: 'PUT', body: b }),
  deleteRoutine: (id) => req(`/api/routines/${id}`, { method: 'DELETE' }),
  habits: () => req('/api/habits'),
  createHabitsBulk: (b) => req('/api/habits/bulk', { method: 'POST', body: b }),
  // Catálogo pronto (hábitos, rotinas, compromissos, metas): a alternativa a
  // encarar a tela em branco com o teclado do celular.
  presets: () => req('/api/presets'),
  createHabit: (b) => req('/api/habits', { method: 'POST', body: b }),
  updateHabit: (id, b) => req(`/api/habits/${id}`, { method: 'PUT', body: b }),
  deleteHabit: (id) => req(`/api/habits/${id}`, { method: 'DELETE' }),
  // --- Meu Dia: agenda + rotinas + hábitos do dia numa chamada (Fase 4) ---
  today: (day, groupId) => {
    // A alimentação do dia é do espaço atual; o resto do Meu Dia não depende dele.
    const p = new URLSearchParams()
    if (day) p.set('day', day)
    if (groupId) p.set('group', groupId)
    const q = p.toString()
    return req(`/api/today${q ? `?${q}` : ''}`)
  },
  insight: (day) => req(`/api/today/insight${qs(day)}`),
  modalities: () => req('/api/modalities'),
  // --- treino com IA (Fase 5) ---
  trainingPlans: () => req('/api/training/plans'),
  trainingPlan: (id) => req(`/api/training/plans/${id}`),
  createTrainingPlan: (b) => req('/api/training/plans', { method: 'POST', body: b }),
  adaptTrainingPlan: (id, b) => req(`/api/training/plans/${id}/adapt`, { method: 'POST', body: b }),
  deleteTrainingPlan: (id) => req(`/api/training/plans/${id}`, { method: 'DELETE' }),
  toggleTrainingItem: (sid, b) => req(`/api/training/sessions/${sid}/item`, { method: 'POST', body: b }),
  updateTrainingSession: (sid, b) => req(`/api/training/sessions/${sid}`, { method: 'PUT', body: b }),
  createRoutineWithAI: (b) => req('/api/routines/ai', { method: 'POST', body: b }),
  logHabit: (id, b = {}) => req(`/api/habits/${id}/log`, { method: 'POST', body: b }),
  logRoutineStep: (id, b) => req(`/api/routines/${id}/log`, { method: 'POST', body: b }),
  // Retrospectiva da semana (sem `week`, a última fechada).
  weekRecap: (week) => req(`/api/week/recap${week ? `?week=${encodeURIComponent(week)}` : ''}`),
  restDays: () => req('/api/rest-days'),
  // Resgate: salvar um dia já passado para a sequência não morrer num tropeço.
  rescues: () => req('/api/rest-days/rescues'),
  rescueDay: (b) => req('/api/rest-days/rescue', { method: 'POST', body: b }),
  addRestDay: (b) => req('/api/rest-days', { method: 'POST', body: b }),
  removeRestDay: (day) => req(`/api/rest-days/${day}`, { method: 'DELETE' }),
}
