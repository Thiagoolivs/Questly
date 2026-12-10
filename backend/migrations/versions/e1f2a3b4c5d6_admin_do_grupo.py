"""Administração do grupo: convites fechados e desafios fora do sorteio

Revision ID: e1f2a3b4c5d6
Revises: d0e1f2a3b4c5
Create Date: 2026-12-10
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'e1f2a3b4c5d6'
down_revision: Union[str, Sequence[str], None] = 'd0e1f2a3b4c5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Nulo nos grupos que já existem conta como aberto — nada muda para eles.
    op.add_column('groups', sa.Column('invites_open', sa.Boolean(), nullable=True))
    op.add_column('settings', sa.Column('blocked_challenges', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('settings', 'blocked_challenges')
    op.drop_column('groups', 'invites_open')
