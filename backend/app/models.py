"""Models ORM do Questly.

Modelo multi-tenant (Fase 1): usuários autenticados que pertencem a um ou mais
grupos (um casal é só um grupo de 2). Todo o progresso é por *membership*
(a identidade de um usuário dentro de um grupo).
"""
from datetime import date, datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class User(Base):
    """Conta com login próprio. Um usuário pode estar em vários grupos."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    # Vínculo com conta Google (sub do token). Nulo para contas só e-mail/senha.
    google_sub: Mapped[Optional[str]] = mapped_column(String(64), unique=True, nullable=True)
    name: Mapped[str] = mapped_column(String(60))
    # Avatar por emoji saiu da interface: o Avatar do design system desenha a
    # foto ou as iniciais do nome. A coluna fica para não quebrar dados antigos.
    avatar: Mapped[str] = mapped_column(String(8), default="")
    photo: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # data URL base64 (opcional)
    objetivo: Mapped[str] = mapped_column(String(200), default="")
    peso: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    # Perfil para estimar metas de nutrição (tudo opcional).
    altura_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    sexo: Mapped[Optional[str]] = mapped_column(String(1), nullable=True)  # 'M' | 'F'
    idade: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    nivel_atividade: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    objetivo_tipo: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)  # perder|manter|ganhar
    # Ajustes manuais das metas (sobrescrevem a estimativa quando definidos).
    meta_kcal: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    meta_proteina_g: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    meta_carbo_g: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    meta_gordura_g: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    meta_agua_l: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    memberships: Mapped[list["Membership"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class Group(Base):
    """Grupo (casal ou grupo de accountability). Entra-se via código de convite."""

    __tablename__ = "groups"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    invite_code: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    group_type: Mapped[str] = mapped_column(String(16), default="group")  # 'individual' | 'couple' | 'group'
    # Quem administra pode fechar a porta: o código vazou, o grupo já está
    # completo, ou o desafio começou e não faz sentido entrar no meio. Nulo
    # nos grupos antigos conta como aberto.
    invites_open: Mapped[Optional[bool]] = mapped_column(Boolean, default=True, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    memberships: Mapped[list["Membership"]] = relationship(
        back_populates="group", cascade="all, delete-orphan"
    )
    settings: Mapped["Settings"] = relationship(
        back_populates="group", uselist=False, cascade="all, delete-orphan"
    )


class Membership(Base):
    """Vínculo usuário↔grupo. É aqui que mora o progresso de cada um no grupo."""

    __tablename__ = "memberships"
    __table_args__ = (UniqueConstraint("user_id", "group_id", name="uq_user_group"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id"), index=True)
    # owner = dono (um por grupo: exclui o grupo e decide quem administra);
    # admin = administra o desafio (regras, pessoas, moderação); member.
    role: Mapped[str] = mapped_column(String(16), default="member")  # owner|admin|member
    # Postar o fecho do dia no feed sozinho. Desligado por padrão: publicar no
    # espaço dos outros sem pedir é o caminho mais curto para o feed virar ruído
    # que ninguém lê. É por membership porque quem está em três grupos
    # dificilmente quer o mesmo aviso nos três.
    auto_share: Mapped[bool] = mapped_column(Boolean, default=False)
    joined_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    user: Mapped["User"] = relationship(back_populates="memberships")
    group: Mapped["Group"] = relationship(back_populates="memberships")
    days: Mapped[list["DayEntry"]] = relationship(
        back_populates="membership", cascade="all, delete-orphan"
    )


class DayEntry(Base):
    """Registro de um dia para um membership (hábitos + desafios + humor + provas)."""

    __tablename__ = "day_entries"
    __table_args__ = (UniqueConstraint("membership_id", "date", name="uq_membership_date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    membership_id: Mapped[int] = mapped_column(ForeignKey("memberships.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    habits_done: Mapped[list] = mapped_column(JSON, default=list)
    # Foto-prova opcional por hábito: {key: data_url}. Hábito com foto vale +2.
    habit_proofs: Mapped[dict] = mapped_column(JSON, default=dict)
    # Comprovações dos desafios por área: {categoria: data_url}. A presença da
    # foto = desafio concluído (só pontua com prova).
    challenge_proofs: Mapped[dict] = mapped_column(JSON, default=dict)
    # Trocas (reroll) por área: {categoria: offset}.
    challenge_rerolls: Mapped[dict] = mapped_column(JSON, default=dict)
    # Desafios feitos em dupla: {categoria: true} — rende bônus "juntos".
    challenge_together: Mapped[dict] = mapped_column(JSON, default=dict)
    # Humor do dia: lista de emoções nomeadas + nota livre opcional.
    moods: Mapped[list] = mapped_column(JSON, default=list)
    mood_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    # Consumo de água do dia, em mililitros (registrado de 500 em 500).
    water_ml: Mapped[int] = mapped_column(Integer, default=0)

    membership: Mapped["Membership"] = relationship(back_populates="days")


class Settings(Base):
    """Configurações do desafio — uma por grupo."""

    __tablename__ = "settings"

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id"), unique=True, index=True)
    timezone: Mapped[str] = mapped_column(String(40), default="America/Sao_Paulo")
    # O desafio do grupo tem janela com hora, não só contagem de dias: "começa
    # segunda 6h e termina no dia 30 às 23h59" é o que as pessoas combinam.
    # start_date/duration_days seguem derivados da janela, porque o cálculo de
    # dia (scoring.day_number) e os grupos já existentes dependem deles.
    challenge_start: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    challenge_end: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    start_date: Mapped[date] = mapped_column(Date, default=date.today)
    duration_days: Mapped[int] = mapped_column(Integer, default=30)
    water_goal_l: Mapped[float] = mapped_column(Float, default=2.5)
    steps_goal: Mapped[int] = mapped_column(Integer, default=8000)
    protein_goal_g: Mapped[int] = mapped_column(Integer, default=120)
    calories_goal: Mapped[int] = mapped_column(Integer, default=2000)
    sleep_goal_h: Mapped[float] = mapped_column(Float, default=7.5)
    rest_days: Mapped[list] = mapped_column(JSON, default=list)
    spiritual_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    surprise_frequency: Mapped[float] = mapped_column(Float, default=0.34)
    fixed_habits: Mapped[list] = mapped_column(JSON, default=list)
    # Desafios gerados por IA (lote), mesclados aos fixos: {categoria: {dificuldade: [textos]}}
    challenge_pool: Mapped[dict] = mapped_column(JSON, default=dict)
    challenge_pool_updated: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    # Desafios escritos pelo próprio grupo: {categoria: {dificuldade: [textos]}}
    custom_challenges: Mapped[dict] = mapped_column(JSON, default=dict)
    # Áreas desligadas pelo grupo (lista de nomes de categoria).
    disabled_areas: Mapped[list] = mapped_column(JSON, default=list)
    # Desafios tirados do sorteio por quem administra (textos exatos). Vale
    # para os fixos do app, os da IA e os escritos pelo grupo: "esse não serve
    # para a gente" não deveria exigir desligar a área inteira.
    blocked_challenges: Mapped[list] = mapped_column(JSON, default=list)

    group: Mapped["Group"] = relationship(back_populates="settings")


class Message(Base):
    """Mensagem do chat de um grupo (texto + anexo opcional)."""

    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id"), index=True)
    membership_id: Mapped[int] = mapped_column(ForeignKey("memberships.id"))
    text: Mapped[str] = mapped_column(Text, default="")
    image: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # data URL base64
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)


class Activity(Base):
    """Evento do feed do grupo (conclusão de desafio, atividade em dupla…).

    Separado do chat: o chat fica livre para conversa, e os avisos automáticos
    vão para este feed.
    """

    __tablename__ = "activities"

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id"), index=True)
    membership_id: Mapped[int] = mapped_column(ForeignKey("memberships.id"))
    kind: Mapped[str] = mapped_column(String(20))  # challenge | joint | habit | task
    # emoji ficou como legado dos itens antigos; o feed novo desenha `icon`
    # (nome lucide), porque emoji virou exclusividade das reações e do chat.
    emoji: Mapped[str] = mapped_column(String(8), default="")
    icon: Mapped[Optional[str]] = mapped_column(String(24), nullable=True)
    text: Mapped[str] = mapped_column(Text, default="")
    image: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # foto opcional
    ref: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)  # p/ upsert/dedupe
    day: Mapped[Optional[date]] = mapped_column(Date, nullable=True, index=True)
    # Post escrito pelo próprio app (retrospectiva da semana do grupo). Continua
    # preso a um membership porque a coluna é obrigatória, mas o feed mostra o
    # autor como o app — senão pareceria que alguém do grupo escreveu aquilo.
    system: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)


class Goal(Base):
    """Meta de período (ex: 'sem refrigerante por 30 dias'). Fica fixada no topo
    até terminar. Cada membro faz check-in diário."""

    __tablename__ = "goals"

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    emoji: Mapped[str] = mapped_column(String(8), default="")  # legado: use `icon`
    icon: Mapped[Optional[str]] = mapped_column(String(24), nullable=True)  # nome de ícone SVG (opcional)
    start_date: Mapped[date] = mapped_column(Date, default=date.today)
    duration_days: Mapped[int] = mapped_column(Integer, default=30)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("memberships.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class GoalCheckin(Base):
    """Check-in diário de um membro numa meta."""

    __tablename__ = "goal_checkins"
    __table_args__ = (UniqueConstraint("goal_id", "membership_id", "date", name="uq_goal_member_date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    goal_id: Mapped[int] = mapped_column(ForeignKey("goals.id"), index=True)
    membership_id: Mapped[int] = mapped_column(ForeignKey("memberships.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)


class ScheduledTask(Base):
    """Tarefa agendada para uma data específica ou recorrente (dias da semana)."""

    __tablename__ = "scheduled_tasks"

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    emoji: Mapped[str] = mapped_column(String(8), default="")  # legado: use `icon`
    icon: Mapped[Optional[str]] = mapped_column(String(24), nullable=True)
    kind: Mapped[str] = mapped_column(String(10), default="once")  # once | weekly
    date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)  # para 'once'
    time: Mapped[Optional[str]] = mapped_column(String(5), nullable=True)  # "HH:MM" opcional
    weekdays: Mapped[list] = mapped_column(JSON, default=list)  # para 'weekly' (0=Dom..6=Sáb)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("memberships.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class TaskCompletion(Base):
    """Conclusão de uma tarefa agendada por um membro num dia."""

    __tablename__ = "task_completions"
    __table_args__ = (UniqueConstraint("task_id", "membership_id", "date", name="uq_task_member_date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("scheduled_tasks.id"), index=True)
    membership_id: Mapped[int] = mapped_column(ForeignKey("memberships.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    image: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # foto-prova opcional


class PushSubscription(Base):
    """Inscrição de Web Push de um usuário (um por dispositivo/navegador)."""

    __tablename__ = "push_subscriptions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    endpoint: Mapped[str] = mapped_column(Text, unique=True)
    p256dh: Mapped[str] = mapped_column(String(255))
    auth: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class JointActivity(Base):
    """Atividade feita em dupla/grupo — pontua para TODOS os membros do dia."""

    __tablename__ = "joint_activities"

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    label: Mapped[str] = mapped_column(String(120))
    emoji: Mapped[str] = mapped_column(String(8), default="")  # legado: use `icon`
    icon: Mapped[Optional[str]] = mapped_column(String(24), nullable=True)
    points: Mapped[int] = mapped_column(Integer, default=20)
    image: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # comprovação opcional
    created_by: Mapped[int] = mapped_column(ForeignKey("memberships.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)


class Meal(Base):
    """Refeição registrada por foto — a IA estima calorias e macros (ajustável)."""

    __tablename__ = "meals"

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id"), index=True)
    membership_id: Mapped[int] = mapped_column(ForeignKey("memberships.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    label: Mapped[str] = mapped_column(String(120), default="Refeição")
    calories: Mapped[int] = mapped_column(Integer, default=0)
    protein_g: Mapped[int] = mapped_column(Integer, default=0)
    carbs_g: Mapped[int] = mapped_column(Integer, default=0)
    fat_g: Mapped[int] = mapped_column(Integer, default=0)
    image: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # foto (data URL)
    ai_confidence: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)  # baixa|media|alta
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)


class ActivityReaction(Base):
    """Reação (estilo LinkedIn) de um membro a um item do feed. Uma por membro/item."""

    __tablename__ = "activity_reactions"
    __table_args__ = (UniqueConstraint("activity_id", "membership_id", name="uq_activity_member"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    activity_id: Mapped[int] = mapped_column(ForeignKey("activities.id"), index=True)
    membership_id: Mapped[int] = mapped_column(ForeignKey("memberships.id"), index=True)
    reaction: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Nudge(Base):
    """Empurrão de uma pessoa para outra do grupo (força ou aplauso).

    Guardado só para limitar: um por alvo por dia, por quem manda. Sem isso,
    "mandar força" vira ferramenta de encher o outro de notificação.
    """

    __tablename__ = "nudges"
    __table_args__ = (
        UniqueConstraint("from_membership_id", "to_membership_id", "date", name="uq_nudge_dia"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id"), index=True)
    from_membership_id: Mapped[int] = mapped_column(ForeignKey("memberships.id"), index=True)
    to_membership_id: Mapped[int] = mapped_column(ForeignKey("memberships.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    kind: Mapped[str] = mapped_column(String(12))  # forca | aplauso
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class GroupTarget(Base):
    """Meta que o grupo soma junto ('100 km até o fim do mês').

    É o contrapeso do ranking: com placar, quem está em último tem cada vez
    menos motivo para continuar. Aqui o que a pessoa faz conta para todo mundo,
    então o último ainda é útil ao time — e o primeiro tem motivo para puxá-lo.
    """

    __tablename__ = "group_targets"

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    icon: Mapped[Optional[str]] = mapped_column(String(24), nullable=True)
    # km | treinos | dias | pontos — o que se soma dos membros no período.
    metric: Mapped[str] = mapped_column(String(12))
    target: Mapped[float] = mapped_column(Float)
    start_date: Mapped[date] = mapped_column(Date, default=date.today)
    end_date: Mapped[date] = mapped_column(Date)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("memberships.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PasswordReset(Base):
    """Token de redefinição de senha (guardamos só o hash do token)."""

    __tablename__ = "password_resets"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class CalendarActivity(Base):
    """Atividade agendada pelo usuário na sua agenda pessoal."""
    __tablename__ = "calendar_activities"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    group_id: Mapped[Optional[int]] = mapped_column(ForeignKey("groups.id"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(120))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    start_datetime: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    end_datetime: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    duration_min: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    recurrence_rule: Mapped[dict] = mapped_column(JSON, default=dict)
    reminder_minutes: Mapped[list] = mapped_column(JSON, default=list)
    visibility: Mapped[str] = mapped_column(String(10), default="private")  # private | group
    status: Mapped[str] = mapped_column(String(10), default="pending")  # pending | done | skipped
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Routine(Base):
    """Rotina = conjunto nomeado de passos/hábitos."""
    __tablename__ = "routines"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    category: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    frequency: Mapped[dict] = mapped_column(JSON, default=dict)
    time_slot: Mapped[Optional[str]] = mapped_column(String(20), nullable=True) # morning, afternoon, evening, etc
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class RoutineStep(Base):
    """Passo individual dentro de uma rotina."""
    __tablename__ = "routine_steps"

    id: Mapped[int] = mapped_column(primary_key=True)
    routine_id: Mapped[int] = mapped_column(ForeignKey("routines.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    order: Mapped[int] = mapped_column(Integer, default=0)
    duration_min: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    is_required: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Habit(Base):
    """Hábito recorrente do usuário (diferente de rotina)."""
    __tablename__ = "habits"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    category: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    icon: Mapped[Optional[str]] = mapped_column(String(24), nullable=True)
    frequency: Mapped[str] = mapped_column(String(20), default="daily") # daily | weekdays | custom
    custom_days: Mapped[list] = mapped_column(JSON, default=list)
    time: Mapped[Optional[str]] = mapped_column(String(5), nullable=True)
    goal_qty: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    goal_unit: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    reminder_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class HabitLog(Base):
    """Registro de conclusão de um hábito num dia."""
    __tablename__ = "habit_logs"
    __table_args__ = (UniqueConstraint("habit_id", "date", name="uq_habit_date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    habit_id: Mapped[int] = mapped_column(ForeignKey("habits.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    completed: Mapped[bool] = mapped_column(Boolean, default=False)
    value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class RoutineLog(Base):
    """Registro de execução de uma rotina num dia."""
    __tablename__ = "routine_logs"
    __table_args__ = (UniqueConstraint("routine_id", "date", name="uq_routine_date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    routine_id: Mapped[int] = mapped_column(ForeignKey("routines.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    steps_done: Mapped[list] = mapped_column(JSON, default=list) # IDs dos passos concluídos
    completed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class ActivityLinkedRoutine(Base):
    """Vincula uma rotina a uma atividade (antes/depois)."""
    __tablename__ = "activity_linked_routines"

    id: Mapped[int] = mapped_column(primary_key=True)
    activity_id: Mapped[int] = mapped_column(ForeignKey("calendar_activities.id"), index=True)
    routine_id: Mapped[int] = mapped_column(ForeignKey("routines.id"), index=True)
    timing: Mapped[str] = mapped_column(String(10), default="before") # before | after
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class ActivityRecord(Base):
    """Registro de atividade realizada com parâmetros estruturados."""
    __tablename__ = "activity_records"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    group_id: Mapped[Optional[int]] = mapped_column(ForeignKey("groups.id"), nullable=True, index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    modality: Mapped[str] = mapped_column(String(40))
    category: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    params: Mapped[dict] = mapped_column(JSON, default=dict)
    effort_score: Mapped[float] = mapped_column(Float, default=0.0)
    xp_earned: Mapped[int] = mapped_column(Integer, default=0)
    score_earned: Mapped[int] = mapped_column(Integer, default=0)
    proof_image: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class UserProgress(Base):
    """Progresso pessoal acumulado (XP + métricas)."""
    __tablename__ = "user_progress"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True, index=True)
    total_xp: Mapped[int] = mapped_column(Integer, default=0)
    level: Mapped[int] = mapped_column(Integer, default=1)
    effort_total: Mapped[float] = mapped_column(Float, default=0.0)
    consistency_total: Mapped[float] = mapped_column(Float, default=0.0)
    challenges_total: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class CompetitiveScore(Base):
    """Score competitivo dentro de um grupo (ranking)."""
    __tablename__ = "competitive_scores"
    __table_args__ = (UniqueConstraint("membership_id", "period_start", "period_end", name="uq_member_period"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    membership_id: Mapped[int] = mapped_column(ForeignKey("memberships.id"), index=True)
    period_start: Mapped[date] = mapped_column(Date, index=True)
    period_end: Mapped[date] = mapped_column(Date, index=True)
    effort_score: Mapped[float] = mapped_column(Float, default=0.0)
    consistency_score: Mapped[float] = mapped_column(Float, default=0.0)
    # Constância: pontos pequenos por hábito cumprido, rotina fechada e marco de
    # sequência. Derivado dos logs, nunca incrementado — desmarcar tira o ponto.
    habit_score: Mapped[float] = mapped_column(Float, default=0.0)
    challenge_score: Mapped[float] = mapped_column(Float, default=0.0)
    total_score: Mapped[float] = mapped_column(Float, default=0.0)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class RestDay(Base):
    """Descanso planejado pelo usuário. Não conta como falha nem quebra consistência."""

    __tablename__ = "rest_days"
    __table_args__ = (UniqueConstraint("user_id", "date", name="uq_user_rest_date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    reason: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    # 'planned' = marcado antes, à vontade. 'rescue' = usado depois, para salvar
    # um dia que já passou; esse é limitado por mês, e por isso precisa ser
    # distinguível de uma folga comum na hora de contar quantos restam.
    kind: Mapped[str] = mapped_column(String(10), default="planned")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class TrainingPlan(Base):
    """Plano de treino estruturado (gerado por IA ou escrito pela pessoa).

    O plano é o que a IA entrega em vez de um texto de chat: semanas, sessões
    e itens marcáveis. Quem executa vê checklist e progresso, não um conselho.
    """

    __tablename__ = "training_plans"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    modality: Mapped[str] = mapped_column(String(40))
    goal: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    level: Mapped[str] = mapped_column(String(20), default="iniciante")
    days_per_week: Mapped[int] = mapped_column(Integer, default=3)
    weeks: Mapped[int] = mapped_column(Integer, default=4)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(10), default="ai")  # ai | user
    status: Mapped[str] = mapped_column(String(12), default="active")  # active | done | archived
    start_date: Mapped[date] = mapped_column(Date, default=date.today)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class TrainingSession(Base):
    """Uma sessão do plano: os itens ficam em JSON porque são a folha da árvore.

    Virar tabela só somaria joins — nada consulta exercício isolado, eles são
    sempre lidos e marcados junto com a sessão.
    """

    __tablename__ = "training_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    plan_id: Mapped[int] = mapped_column(ForeignKey("training_plans.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    week: Mapped[int] = mapped_column(Integer, default=1)
    order: Mapped[int] = mapped_column(Integer, default=0)
    title: Mapped[str] = mapped_column(String(120))
    focus: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    duration_min: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    # [{"name": ..., "detail": ..., "done": false}]
    items: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(12), default="pending")  # pending | done | skipped
    scheduled_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True, index=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class ActivityComment(Base):
    """Comentário de um membro num item do feed.

    Reação diz que viu; comentário diz o quê. As duas coisas convivem — a
    reação continua sendo o gesto rápido, com emoji.
    """

    __tablename__ = "activity_comments"

    id: Mapped[int] = mapped_column(primary_key=True)
    activity_id: Mapped[int] = mapped_column(ForeignKey("activities.id"), index=True)
    membership_id: Mapped[int] = mapped_column(ForeignKey("memberships.id"), index=True)
    text: Mapped[str] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)


class DailyInsight(Base):
    """Leitura do dia feita pela IA sobre o que a pessoa realmente fez.

    Guardada por dia porque é cara e não muda a cada refresh: o Meu Dia é a
    tela mais aberta do app, e gerar a cada visita seria desperdício.
    """

    __tablename__ = "daily_insights"
    __table_args__ = (UniqueConstraint("user_id", "date", name="uq_user_insight_date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    text: Mapped[str] = mapped_column(String(300))
    # O que a IA viu ao escrever — útil para depurar sugestão estranha.
    context: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
