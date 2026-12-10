"""Quem administra o grupo, e como se sai dele.

Três papéis: o dono (exclui o grupo e decide quem administra), quem
administra o desafio (regras, pessoas, moderação) e quem participa. Sair
e excluir precisam levar tudo o que dependia daquilo — no Postgres uma
linha órfã não é sujeira, é um DELETE recusado —, sem tirar de ninguém o
que é pessoal: registros de atividade e XP.
"""
import os
import tempfile

os.environ["QUESTLY_DB"] = os.path.join(tempfile.mkdtemp(), "test_admin.db")
os.environ.pop("DATABASE_URL", None)

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app import models as m  # noqa: E402
from app.database import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import init_db  # noqa: E402

init_db()
c = TestClient(app)
_n = iter(range(10_000))


def _auth(nome="Pessoa"):
    r = c.post("/api/auth/register", json={
        "email": f"adm{next(_n)}@questly.app", "password": "secret123", "name": nome, "avatar": "",
    })
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def _grupo(H, tipo="group", nome="Turma"):
    r = c.post("/api/groups", json={"name": nome, "group_type": tipo}, headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def _entrar(H, g):
    r = c.post("/api/groups/join", json={"invite_code": g["invite_code"]}, headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def _pessoas(H, gid):
    r = c.get(f"/api/groups/{gid}/members", headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def _mid(H, gid, nome):
    return next(p["membership_id"] for p in _pessoas(H, gid)["members"] if p["name"] == nome)


def _turma():
    """Dono + duas pessoas que só participam."""
    dono, ana, bia = _auth("Dono"), _auth("Ana"), _auth("Bia")
    g = _grupo(dono)
    _entrar(ana, g)
    _entrar(bia, g)
    return g, dono, ana, bia


def _correr(H, gid, km=5):
    r = c.post(f"/api/groups/{gid}/activity-record", headers=H, json={
        "modality": "corrida", "category": "fitness",
        "params": {"distance": km, "duration": 30, "intensity": "moderado"},
    })
    assert r.status_code == 200, r.text
    return r.json()


def _violacoes():
    """Linhas que apontam para algo que não existe (o que o Postgres recusaria)."""
    with engine.connect() as conn:
        return {tuple(r) for r in conn.execute(text("PRAGMA foreign_key_check")).fetchall()}


def _ids_dos_grupos(H):
    return [g["id"] for g in c.get("/api/groups", headers=H).json()["groups"]]


class TestPapeis:
    def test_quem_cria_e_dono_e_quem_entra_participa(self):
        dono, ana = _auth("Dono"), _auth("Ana")
        g = _grupo(dono)
        assert g["role"] == "owner" and g["is_owner"] and g["is_admin"]
        r = _entrar(ana, g)
        assert r["role"] == "member" and not r["is_admin"]

    def test_num_casal_os_dois_administram(self):
        um, outro = _auth("Um"), _auth("Outro")
        g = _grupo(um, "couple", "Nós")
        r = _entrar(outro, g)
        assert r["role"] == "admin" and r["is_admin"] and not r["is_owner"]
        assert c.put(f"/api/groups/{g['id']}/settings", headers=outro,
                     json={"water_goal_l": 3}).status_code == 200
        # Promover não faz sentido num casal.
        assert c.put(f"/api/groups/{g['id']}/members/{_mid(um, g['id'], 'Outro')}/role",
                     headers=um, json={"role": "admin"}).status_code == 400

    def test_so_quem_administra_muda_as_regras(self):
        g, dono, ana, _ = _turma()
        url = f"/api/groups/{g['id']}/settings"
        r = c.put(url, headers=ana, json={"water_goal_l": 4})
        assert r.status_code == 403
        assert "administra" in r.json()["detail"]
        assert c.put(url, headers=dono, json={"water_goal_l": 4}).status_code == 200
        # Ler continua aberto a todo mundo.
        assert c.get(url, headers=ana).json()["water_goal_l"] == 4

    def test_dono_da_e_tira_a_administracao(self):
        g, dono, ana, bia = _turma()
        gid = g["id"]
        ana_mid = _mid(dono, gid, "Ana")

        assert c.put(f"/api/groups/{gid}/members/{ana_mid}/role", headers=bia,
                     json={"role": "admin"}).status_code == 403
        r = c.put(f"/api/groups/{gid}/members/{ana_mid}/role", headers=dono, json={"role": "admin"})
        assert r.status_code == 200
        assert next(p for p in r.json()["members"] if p["name"] == "Ana")["role"] == "admin"

        assert c.put(f"/api/groups/{gid}/settings", headers=ana,
                     json={"steps_goal": 9000}).status_code == 200
        # Admin não distribui administração: isso é do dono.
        assert c.put(f"/api/groups/{gid}/members/{_mid(dono, gid, 'Bia')}/role", headers=ana,
                     json={"role": "admin"}).status_code == 403

        c.put(f"/api/groups/{gid}/members/{ana_mid}/role", headers=dono, json={"role": "member"})
        assert c.put(f"/api/groups/{gid}/settings", headers=ana,
                     json={"steps_goal": 1}).status_code == 403

    def test_lista_diz_o_que_cada_um_pode_fazer(self):
        g, dono, ana, _ = _turma()
        do_dono = {p["name"]: p for p in _pessoas(dono, g["id"])["members"]}
        assert do_dono["Dono"]["is_me"] and not do_dono["Dono"]["can_remove"]
        assert do_dono["Ana"]["can_remove"] and do_dono["Ana"]["can_promote"]
        da_ana = {p["name"]: p for p in _pessoas(ana, g["id"])["members"]}
        assert not any(p["can_remove"] or p["can_promote"] for p in da_ana.values())
        # Dono vem primeiro.
        assert _pessoas(ana, g["id"])["members"][0]["role"] == "owner"

    def test_remover_respeita_a_hierarquia(self):
        g, dono, ana, bia = _turma()
        gid = g["id"]
        c.put(f"/api/groups/{gid}/members/{_mid(dono, gid, 'Ana')}/role", headers=dono,
              json={"role": "admin"})
        dono_mid = _mid(dono, gid, "Dono")

        assert c.delete(f"/api/groups/{gid}/members/{dono_mid}", headers=ana).status_code == 403
        bia_mid = _mid(dono, gid, "Bia")
        assert c.delete(f"/api/groups/{gid}/members/{_mid(dono, gid, 'Ana')}",
                        headers=bia).status_code == 403
        r = c.delete(f"/api/groups/{gid}/members/{bia_mid}", headers=ana)
        assert r.status_code == 200
        assert "Bia" not in [p["name"] for p in r.json()["members"]]
        assert gid not in _ids_dos_grupos(bia)
        assert c.get(f"/api/groups/{gid}/state", headers=bia).status_code == 403

    def test_admin_nao_remove_outro_admin_mas_o_dono_sim(self):
        g, dono, ana, bia = _turma()
        gid = g["id"]
        for nome in ("Ana", "Bia"):
            c.put(f"/api/groups/{gid}/members/{_mid(dono, gid, nome)}/role", headers=dono,
                  json={"role": "admin"})
        bia_mid = _mid(dono, gid, "Bia")
        r = c.delete(f"/api/groups/{gid}/members/{bia_mid}", headers=ana)
        assert r.status_code == 403 and "dono" in r.json()["detail"]
        assert c.delete(f"/api/groups/{gid}/members/{bia_mid}", headers=dono).status_code == 200

    def test_transferir_o_grupo(self):
        g, dono, ana, _ = _turma()
        gid = g["id"]
        r = c.post(f"/api/groups/{gid}/transfer", headers=dono,
                   json={"membership_id": _mid(dono, gid, "Ana")})
        assert r.status_code == 200
        papeis = {p["name"]: p["role"] for p in r.json()["members"]}
        assert papeis == {"Ana": "owner", "Dono": "admin", "Bia": "member"}
        # O antigo dono continua administrando, mas não exclui mais o grupo.
        assert c.delete(f"/api/groups/{gid}", headers=dono).status_code == 403
        assert c.post(f"/api/groups/{gid}/transfer", headers=dono,
                      json={"membership_id": _mid(dono, gid, "Dono")}).status_code == 403


class TestModeracao:
    def test_admin_apaga_publicacao_alheia_e_membro_nao(self):
        g, dono, ana, bia = _turma()
        gid = g["id"]
        _correr(ana, gid)
        item = c.get(f"/api/groups/{gid}/activities", headers=ana).json()["activities"][0]
        assert c.delete(f"/api/groups/{gid}/activities/{item['id']}", headers=bia).status_code == 403
        assert c.delete(f"/api/groups/{gid}/activities/{item['id']}", headers=dono).status_code == 200

    def test_admin_apaga_mensagem_alheia_e_membro_nao(self):
        g, dono, ana, bia = _turma()
        gid = g["id"]
        msg = c.post(f"/api/groups/{gid}/messages", headers=ana, json={"text": "spam"}).json()
        assert c.delete(f"/api/groups/{gid}/messages/{msg['id']}", headers=bia).status_code == 403
        assert c.delete(f"/api/groups/{gid}/messages/{msg['id']}", headers=dono).status_code == 200

    def test_tarefa_e_de_quem_criou_ou_de_quem_administra(self):
        g, dono, ana, bia = _turma()
        gid = g["id"]
        hoje = c.get(f"/api/groups/{gid}/challenges/today", headers=dono).json()["date"]
        t = c.post(f"/api/groups/{gid}/tasks", headers=ana,
                   json={"title": "Levar a bola", "kind": "once", "date": hoje}).json()
        assert t["can_delete"] is True
        vista_da_bia = c.get(f"/api/groups/{gid}/tasks?day={hoje}", headers=bia).json()["tasks"]
        assert next(x for x in vista_da_bia if x["id"] == t["id"])["can_delete"] is False
        assert c.delete(f"/api/groups/{gid}/tasks/{t['id']}", headers=bia).status_code == 403
        assert c.delete(f"/api/groups/{gid}/tasks/{t['id']}", headers=dono).status_code == 200

    def test_meta_do_grupo_so_quem_criou_ou_administra_encerra(self):
        g, dono, ana, bia = _turma()
        gid = g["id"]
        alvo = c.post(f"/api/groups/{gid}/targets", headers=ana,
                      json={"title": "100 km", "metric": "km", "target": 100}).json()
        assert alvo["can_end"] is True
        da_bia = c.get(f"/api/groups/{gid}/targets", headers=bia).json()["targets"]
        assert next(x for x in da_bia if x["id"] == alvo["id"])["can_end"] is False
        assert c.delete(f"/api/groups/{gid}/targets/{alvo['id']}", headers=bia).status_code == 403
        assert c.delete(f"/api/groups/{gid}/targets/{alvo['id']}", headers=ana).status_code == 200


class TestSairEExcluir:
    def test_membro_sai_e_leva_o_que_era_dele(self):
        g, dono, ana, bia = _turma()
        gid = g["id"]
        antes = _violacoes()
        corrida = _correr(ana, gid)
        msg = c.post(f"/api/groups/{gid}/messages", headers=ana, json={"text": "oi"}).json()
        item_do_dono = (_correr(dono, gid), c.get(f"/api/groups/{gid}/activities",
                                                   headers=dono).json()["activities"][0])[1]
        assert c.post(f"/api/groups/{gid}/activities/{item_do_dono['id']}/react", headers=ana,
                      json={"reaction": "forca"}).status_code == 200
        assert c.post(f"/api/groups/{gid}/activities/{item_do_dono['id']}/comments", headers=ana,
                      json={"text": "boa!"}).status_code == 200
        alvo = c.post(f"/api/groups/{gid}/targets", headers=ana,
                      json={"title": "50 km", "metric": "km", "target": 50}).json()
        c.post(f"/api/groups/{gid}/nudge", headers=ana,
               json={"membership_id": _mid(dono, gid, "Bia"), "kind": "forca"})

        r = c.post(f"/api/groups/{gid}/leave", headers=ana, json={})
        assert r.status_code == 200, r.text
        assert r.json()["group_deleted"] is False

        assert gid not in _ids_dos_grupos(ana)
        assert c.get(f"/api/groups/{gid}/state", headers=ana).status_code == 403
        msgs = c.get(f"/api/groups/{gid}/messages", headers=dono).json()["messages"]
        assert msg["id"] not in [x["id"] for x in msgs]
        feed = c.get(f"/api/groups/{gid}/activities", headers=dono).json()["activities"]
        assert all(a["author"] != "Ana" for a in feed)
        assert all(cm["author"] != "Ana" for a in feed for cm in a["comments"])
        # A meta que ela criou é do grupo: continua, agora com o dono.
        metas = c.get(f"/api/groups/{gid}/targets", headers=dono).json()["targets"]
        assert alvo["id"] in [x["id"] for x in metas]
        # O registro é dela: fica, sem grupo, e o XP não muda.
        with SessionLocal() as db:
            reg = db.get(m.ActivityRecord, corrida["id"])
            assert reg is not None and reg.group_id is None
        assert _violacoes() <= antes, "sair deixou linha apontando para o nada"

    def test_dono_que_sai_passa_o_grupo_para_quem_administra(self):
        g, dono, ana, bia = _turma()
        gid = g["id"]
        c.put(f"/api/groups/{gid}/members/{_mid(dono, gid, 'Bia')}/role", headers=dono,
              json={"role": "admin"})
        assert _pessoas(dono, gid)["heir"]["name"] == "Bia"
        r = c.post(f"/api/groups/{gid}/leave", headers=dono, json={})
        assert r.status_code == 200
        assert r.json()["new_owner"]["name"] == "Bia"
        papeis = {p["name"]: p["role"] for p in _pessoas(ana, gid)["members"]}
        assert papeis == {"Bia": "owner", "Ana": "member"}

    def test_dono_sem_admin_passa_para_quem_esta_ha_mais_tempo(self):
        g, dono, ana, bia = _turma()
        r = c.post(f"/api/groups/{g['id']}/leave", headers=dono)  # corpo opcional
        assert r.status_code == 200, r.text
        assert r.json()["new_owner"]["name"] == "Ana"

    def test_dono_escolhe_quem_herda(self):
        g, dono, ana, bia = _turma()
        gid = g["id"]
        r = c.post(f"/api/groups/{gid}/leave", headers=dono,
                   json={"new_owner_id": _mid(dono, gid, "Bia")})
        assert r.json()["new_owner"]["name"] == "Bia"

    def test_ultimo_a_sair_leva_o_grupo(self):
        sozinho = _auth("Só")
        g = _grupo(sozinho, "individual", "Meu")
        antes = _violacoes()
        _correr(sozinho, g["id"])
        r = c.post(f"/api/groups/{g['id']}/leave", headers=sozinho, json={})
        assert r.json()["group_deleted"] is True
        assert c.post("/api/groups/join", json={"invite_code": g["invite_code"]},
                      headers=_auth()).status_code == 404
        assert _violacoes() <= antes

    def test_excluir_grupo_e_do_dono_e_some_para_todos(self):
        g, dono, ana, bia = _turma()
        gid = g["id"]
        c.put(f"/api/groups/{gid}/members/{_mid(dono, gid, 'Ana')}/role", headers=dono,
              json={"role": "admin"})
        antes = _violacoes()

        corrida = _correr(ana, gid)
        c.post(f"/api/groups/{gid}/messages", headers=bia, json={"text": "oi"})
        hoje = c.get(f"/api/groups/{gid}/challenges/today", headers=dono).json()["date"]
        t = c.post(f"/api/groups/{gid}/tasks", headers=dono,
                   json={"title": "Treino", "kind": "once", "date": hoje}).json()
        c.post(f"/api/groups/{gid}/tasks/{t['id']}/complete", headers=bia, json={"date": hoje})
        g_meta = c.post(f"/api/groups/{gid}/goals", headers=dono,
                        json={"title": "Sem açúcar", "duration_days": 7}).json()
        c.post(f"/api/groups/{gid}/goals/{g_meta['id']}/checkin", headers=ana, json={"date": hoje})
        c.post(f"/api/groups/{gid}/targets", headers=bia,
               json={"title": "10 treinos", "metric": "treinos", "target": 10})
        c.post(f"/api/groups/{gid}/day/mood", headers=ana, json={"date": hoje, "moods": ["feliz"]})

        assert c.delete(f"/api/groups/{gid}", headers=ana).status_code == 403
        assert c.delete(f"/api/groups/{gid}", headers=bia).status_code == 403
        assert c.delete(f"/api/groups/{gid}", headers=dono).status_code == 200

        for H in (dono, ana, bia):
            assert gid not in _ids_dos_grupos(H)
            assert c.get(f"/api/groups/{gid}/state", headers=H).status_code == 403
        assert _violacoes() <= antes, "excluir deixou linha apontando para o nada"

        with SessionLocal() as db:
            reg = db.get(m.ActivityRecord, corrida["id"])
            assert reg is not None and reg.group_id is None
            assert db.query(m.Settings).filter(m.Settings.group_id == gid).count() == 0

        # O registro continua dela — e apagável a partir de outro espaço.
        outro = _grupo(ana, "individual", "Meu canto")
        r = c.delete(f"/api/groups/{outro['id']}/activity-record/{corrida['id']}", headers=ana)
        assert r.status_code == 200, r.text


class TestPortaDeEntrada:
    def test_fechar_convites(self):
        g, dono, ana, _ = _turma()
        gid = g["id"]
        assert c.put(f"/api/groups/{gid}", headers=ana, json={"invites_open": False}).status_code == 403
        r = c.put(f"/api/groups/{gid}", headers=dono, json={"invites_open": False})
        assert r.status_code == 200 and r.json()["invites_open"] is False
        novo = _auth("Novo")
        assert c.post("/api/groups/join", json={"invite_code": g["invite_code"]},
                      headers=novo).status_code == 403
        c.put(f"/api/groups/{gid}", headers=dono, json={"invites_open": True})
        assert c.post("/api/groups/join", json={"invite_code": g["invite_code"]},
                      headers=novo).status_code == 200

    def test_codigo_novo_invalida_o_antigo(self):
        g, dono, ana, _ = _turma()
        assert c.post(f"/api/groups/{g['id']}/invite-code", headers=ana).status_code == 403
        r = c.post(f"/api/groups/{g['id']}/invite-code", headers=dono)
        assert r.status_code == 200
        novo = r.json()["invite_code"]
        assert novo != g["invite_code"]
        assert c.post("/api/groups/join", json={"invite_code": g["invite_code"]},
                      headers=_auth()).status_code == 404
        assert c.post("/api/groups/join", json={"invite_code": novo},
                      headers=_auth()).status_code == 200

    def test_renomear(self):
        g, dono, ana, _ = _turma()
        assert c.put(f"/api/groups/{g['id']}", headers=ana, json={"name": "X"}).status_code == 403
        r = c.put(f"/api/groups/{g['id']}", headers=dono, json={"name": "  Pelotão   da manhã "})
        assert r.json()["name"] == "Pelotão da manhã"


class TestControleDoDesafio:
    def test_encerrar_agora_e_comecar_outro(self):
        g, dono, ana, _ = _turma()
        gid = g["id"]
        assert c.post(f"/api/groups/{gid}/challenge/end", headers=ana).status_code == 403
        r = c.post(f"/api/groups/{gid}/challenge/end", headers=dono)
        assert r.status_code == 200, r.text
        assert r.json()["challenge_status"] == "ended"
        assert c.post(f"/api/groups/{gid}/challenge/end", headers=dono).status_code == 400
        # Fora da janela ninguém registra desafio.
        hoje = c.get(f"/api/groups/{gid}/challenges/today", headers=ana).json()
        cat = hoje["challenges"][0]["category"]
        assert c.post(f"/api/groups/{gid}/day/challenge", headers=ana, json={
            "date": hoje["date"], "category": cat, "image": "data:image/png;base64,AAAA",
        }).status_code == 400

        assert c.post(f"/api/groups/{gid}/challenge/restart", headers=ana,
                      json={"days": 7}).status_code == 403
        r = c.post(f"/api/groups/{gid}/challenge/restart", headers=dono, json={"days": 14})
        assert r.status_code == 200, r.text
        assert r.json()["challenge_status"] == "active"
        assert r.json()["duration_days"] == 14

    def test_novo_desafio_no_passado_e_recusado(self):
        g, dono, *_ = _turma()
        r = c.post(f"/api/groups/{g['id']}/challenge/restart", headers=dono,
                   json={"days": 3, "start": "2020-01-01T08:00"})
        assert r.status_code == 400

    def test_tirar_desafio_do_sorteio(self):
        g, dono, ana, _ = _turma()
        gid = g["id"]
        hoje = c.get(f"/api/groups/{gid}/challenges/today", headers=dono).json()
        sorteado = hoje["challenges"][0]

        catalogo = c.get(f"/api/groups/{gid}/challenges/catalog", headers=ana).json()
        assert catalogo["can_manage"] is False
        area = next(a for a in catalogo["areas"] if a["area"] == sorteado["category"])
        assert sorteado["text"] in [x["text"] for x in area["challenges"]]

        assert c.post(f"/api/groups/{gid}/challenges/block", headers=ana,
                      json={"text": sorteado["text"]}).status_code == 403
        r = c.post(f"/api/groups/{gid}/challenges/block", headers=dono, json={"text": sorteado["text"]})
        assert r.status_code == 200
        area = next(a for a in r.json()["areas"] if a["area"] == sorteado["category"])
        assert next(x for x in area["challenges"] if x["text"] == sorteado["text"])["blocked"] is True

        depois = c.get(f"/api/groups/{gid}/challenges/today", headers=dono).json()["challenges"]
        mesma_area = next(x for x in depois if x["category"] == sorteado["category"])
        assert mesma_area["text"] != sorteado["text"]

        c.post(f"/api/groups/{gid}/challenges/block", headers=dono,
               json={"text": sorteado["text"], "blocked": False})
        de_volta = c.get(f"/api/groups/{gid}/challenges/today", headers=dono).json()["challenges"]
        assert next(x for x in de_volta if x["category"] == sorteado["category"])["text"] == sorteado["text"]

    def test_bloquear_a_area_inteira_nao_deixa_o_dia_sem_desafio(self):
        g, dono, *_ = _turma()
        gid = g["id"]
        area = c.get(f"/api/groups/{gid}/challenges/catalog", headers=dono).json()["areas"][0]
        r = c.put(f"/api/groups/{gid}/settings", headers=dono,
                  json={"blocked_challenges": [x["text"] for x in area["challenges"]]})
        assert r.status_code == 200
        dia = c.get(f"/api/groups/{gid}/challenges/today", headers=dono)
        assert dia.status_code == 200
        assert any(x["category"] == area["area"] for x in dia.json()["challenges"])
