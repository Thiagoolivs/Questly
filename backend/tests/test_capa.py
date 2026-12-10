"""A prévia de link (og:image) precisa de endereço absoluto."""
from starlette.requests import Request

from app.main import _public_base_url, index_com_previa


def _req(headers=None, scheme="http", host="127.0.0.1:8000"):
    h = {"host": host, **(headers or {})}
    return Request({
        "type": "http", "method": "GET", "path": "/", "query_string": b"",
        "scheme": scheme, "server": (host.split(":")[0], 8000),
        "headers": [(k.lower().encode(), v.encode()) for k, v in h.items()],
    })


def test_troca_a_imagem_da_previa_pelo_endereco_absoluto():
    html = '<meta property="og:image" content="/og.png" /><meta property="og:image:width" content="1200" />'
    out = index_com_previa(html, "https://questly.up.railway.app")
    assert 'content="https://questly.up.railway.app/og.png"' in out
    assert 'content="1200"' in out


def test_atras_do_proxy_usa_https_e_o_host_publico(monkeypatch):
    monkeypatch.delenv("APP_BASE_URL", raising=False)
    r = _req({"x-forwarded-proto": "https", "host": "questly.up.railway.app"})
    assert _public_base_url(r) == "https://questly.up.railway.app"


def test_app_base_url_manda(monkeypatch):
    monkeypatch.setenv("APP_BASE_URL", "https://meu.questly.app/")
    assert _public_base_url(_req()) == "https://meu.questly.app"


def test_cabecalho_estranho_nao_vai_para_o_html(monkeypatch):
    monkeypatch.delenv("APP_BASE_URL", raising=False)
    r = _req({"x-forwarded-proto": "javascript", "x-forwarded-host": 'x"><script>alert(1)</script>'})
    base = _public_base_url(r)
    assert base == "http://127.0.0.1:8000"
    assert "<" not in base and '"' not in base
