"""O rank do site verdadeiro entre dois computadores diferentes, primeiro pelo PeerJS e depois só pela reserva.
Uso: rank_a_serio.py NOME RIVAL. Os dois começam a procurar no mesmo minuto, para se encontrarem."""
import sys
import time

from playwright.sync_api import expect, sync_playwright

URL = "https://reaction-kingdom.netlify.app/ranked.html"
name, rival = sys.argv[1:]
fast = name < rival  # o mais rápido ganha
PLAYING = "document.querySelector('#jogo').dataset.estado === 'playing'"


def wait_for_turn():
    time.sleep(120 - time.time() % 120)


def match(page, url, label):
    for _ in range(3):
        page.goto(url)
        page.fill("#nome", name)
        wait_for_turn()
        start = time.time()
        page.click("#inicio button")
        page.wait_for_function(PLAYING, timeout=90000)
        against = page.inner_text("#contra")
        print(f"{label}: contra {against}, ao fim de {time.time() - start:.0f} s", flush=True)
        if against.startswith(rival + ","):
            break
    else:
        raise SystemExit(f"{label}: não se encontraram")
    for _ in range(10):
        if page.locator("#resultados").is_visible():
            break
        page.evaluate("jogador.ativo && jogador.responder(jogador.dados.resposta)")
        page.wait_for_timeout(560 if fast else 1500)
    expect(page.locator("#titulo-resultados")).to_have_text("Vitória!" if fast else "Defeat", timeout=15000)
    print(f"OK {label}: {page.inner_text('#titulo-resultados')} {page.inner_text('#nota')} {page.inner_text('#diferenca')}", flush=True)
    time.sleep(3)


with sync_playwright() as p:
    page = p.chromium.launch().new_context(locale="pt-PT" if fast else "en-US").new_page()
    match(page, URL, "normal")
    match(page, URL + "?reserva", "reserva")
