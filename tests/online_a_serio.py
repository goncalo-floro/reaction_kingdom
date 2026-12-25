"""Uma sala no site verdadeiro entre dois computadores diferentes. Uso: online_a_serio.py anfitriao|convidado SEMENTE"""
import hashlib
import sys
import time

from playwright.sync_api import expect, sync_playwright

URL = "https://reaction-kingdom.netlify.app/online.html"
role, seed = sys.argv[1:]
LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
numbers = list(hashlib.sha256(seed.encode()).digest()[:5])
code = "".join(LETTERS[n % len(LETTERS)] for n in numbers)  # combinado entre os dois, sem precisarem de falar
PLAYING = "document.querySelector('#jogo').dataset.estado === 'playing'"

with sync_playwright() as p:
    page = p.chromium.launch().new_context(locale="pt-PT" if role == "anfitriao" else "en-US").new_page()
    if role == "anfitriao":
        page.add_init_script(f"const real = crypto.getRandomValues.bind(crypto); crypto.getRandomValues = a => {{ if (a instanceof Uint32Array && a.length === 5) {{ a.set({numbers}); return a; }} return real(a); }};")
        page.goto(URL)
        page.fill("#nome", "Lisboa")
        page.click("#criar")
        expect(page.locator("#codigo")).to_have_text(code, timeout=30000)
        print("sala criada", flush=True)
        expect(page.locator("#quantos")).to_have_text("2 de 8 jogadores", timeout=300000)
        page.click("#comecar")
    else:
        page.goto(f"{URL}?sala={code}")
        page.fill("#nome", "Porto")
        for _ in range(12):  # até o anfitrião ter a sala aberta
            page.click("#entrar button")
            try:
                expect(page.locator("#sala")).to_be_visible(timeout=22000)
                break
            except AssertionError:
                print(page.inner_text("#aviso"), flush=True)
                time.sleep(3)
    page.wait_for_function(PLAYING, timeout=60000)
    for _ in range(10):
        page.evaluate("jogador.responder(jogador.dados.resposta)")
        page.wait_for_timeout(560 if role == "anfitriao" else 900)
    expect(page.locator("#por-acabar")).to_have_text("Todos terminaram." if role == "anfitriao" else "Everyone has finished.", timeout=30000)
    print("OK", page.inner_text("#titulo-resultados"), "|", page.inner_text("#quadro-final").replace("\n", " "), flush=True)
    time.sleep(3)
