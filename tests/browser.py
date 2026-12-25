"""Usa o jogo como uma pessoa, em cada browser. Uso: python tests/browser.py [chromium firefox webkit]
Com PEER=porta (um servidor PeerJS local, em 127.0.0.1) joga também online, entre dois browsers."""
import http.server
import os
import sys
import threading

from playwright.sync_api import expect, sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "public")
PEER = os.environ.get("PEER")
# Para dois browsers do mesmo computador se ligarem sem servidores de fora. No Safari de teste não há como o fazer.
OPTIONS = {
    "chromium": {"args": ["--disable-features=WebRtcHideLocalIpsWithMdns"]},
    "firefox": {"firefox_user_prefs": {"media.peerconnection.ice.obfuscate_host_addresses": False, "media.peerconnection.ice.loopback": True}},
}
PAGES = ["index", "instructions", "play", "online", "ranked", "singleplayer", "splitscreen-setup", "splitscreen"]
SIZES = [(320, 640), (390, 844), (844, 390), (1366, 768)]
LANGS = {"pt-PT": "Jogar", "en-US": "Play", "es-ES": "Jugar", "fr-FR": "Jouer", "de-DE": "Spielen"}
UNTRANSLATED = """() => {
  const same = new Set(Object.values(TEXTS).flat()), out = [], walker = document.createTreeWalker(document.body, 4);
  for (let n; (n = walker.nextNode());) { const k = n.data.trim().replace(/\\s+/g, ' '); if (Object.hasOwn(TEXTS, k) && I18N.tr(k) !== k && !same.has(k)) out.push(k); }
  return out;
}"""
PLAYING = "document.querySelector('#jogo').dataset.estado === 'playing'"
RIGHT = "jogador.responder(jogador.dados.resposta)"


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, *args):
        pass


def play(page, rounds=10):
    for _ in range(rounds):
        page.evaluate(RIGHT)
        page.wait_for_timeout(560)


def new_page(browser, errors, locale="pt-PT", **options):
    page = browser.new_context(locale=locale, **options).new_page()
    page.on("pageerror", lambda error: errors.append(f"{locale}: {error}"))
    if PEER:
        page.add_init_script(f"window.PEER_OPCOES = {{ host: '127.0.0.1', port: {PEER}, path: '/', secure: false, config: {{ iceServers: [] }} }};")
    return page


def check_pages(browser, url, errors):
    for locale, word in LANGS.items():
        page = new_page(browser, errors, locale)
        for width, height in SIZES:
            page.set_viewport_size({"width": width, "height": height})
            for name in PAGES:
                page.goto(f"{url}{name}.html")
                expect(page.locator("body")).to_be_visible()
                assert page.evaluate(UNTRANSLATED) == [], (locale, name, page.evaluate(UNTRANSLATED))
                extra = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                assert extra <= 0, f"{name} sai {extra}px do ecrã em {locale}, {width}x{height}"
        page.goto(url + "index.html")
        expect(page.locator("nav a").last).to_have_text(word)
        page.context.close()


def check_games(browser, url, errors):
    page = new_page(browser, errors)
    page.goto(url + "index.html")
    page.locator("select[data-lang]").select_option("en")
    expect(page.locator("nav a").last).to_have_text("Play")
    page.goto(url + "singleplayer.html")
    page.wait_for_function(PLAYING)
    page.evaluate("jogador.responder(ORDEM.find(p => p !== jogador.dados.resposta))")
    expect(page.locator("[data-personagens]")).to_be_visible()
    page.wait_for_timeout(3300)
    play(page)
    expect(page.locator("#titulo-resultados")).to_have_text("New record!")
    expect(page.locator("#precisao")).to_have_text("91%")
    page.goto(url + "ranked.html")
    page.evaluate("contraBot(BOTS[0])")
    page.wait_for_function(PLAYING, timeout=10000)
    play(page)
    expect(page.locator("#titulo-resultados")).to_have_text("Victory!")
    expect(page.locator("#nota")).to_have_text("You finished before Easy bot.")
    page.context.close()


def check_online(browser, url, errors):
    host, guest = new_page(browser, errors), new_page(browser, errors, "de-DE")
    host.goto(url + "online.html")
    host.fill("#nome", "Gonçalo")
    host.click("#criar")
    expect(host.locator("#codigo")).to_be_visible(timeout=15000)
    guest.goto(host.input_value("#link"))
    guest.fill("#nome", "Menu")  # um nome igual a um texto do jogo não se traduz
    guest.click("#entrar button")
    expect(guest.locator("#quantos")).to_have_text("2 von 8 Personen", timeout=20000)
    expect(host.locator("#presentes")).to_contain_text("Menu")
    host.click("#comecar")
    for page in (host, guest):
        page.wait_for_function(PLAYING, timeout=10000)
    play(host)
    expect(host.locator("#titulo-resultados")).to_have_text("Vitória!")
    play(guest)
    expect(guest.locator("#titulo-resultados")).to_have_text("Du bist auf Platz 2")
    host.goto(url + "play.html")
    expect(guest.locator("#estado-sala")).to_contain_text("Der Raum wurde geschlossen", timeout=15000)

    ann, zoe = new_page(browser, errors, "en-US"), new_page(browser, errors, "fr-FR")
    for page, name in ((ann, "Ann"), (zoe, "Zoé")):
        page.goto(url + "ranked.html")
        page.fill("#nome", name)
        page.click("#inicio button")
    for page in (ann, zoe):
        page.wait_for_function(PLAYING, timeout=40000)
    play(zoe)
    expect(zoe.locator("#nota")).to_have_text("Tu as fini avant Ann.")
    expect(ann.locator("#nota")).to_have_text("Zoé finished first.")


def run(playwright, name):
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/"
    browser = getattr(playwright, name).launch(**OPTIONS.get(name, {}))
    errors = []
    try:
        check_pages(browser, url, errors)
        check_games(browser, url, errors)
        assert not errors, errors
        print(f"OK {name} {browser.version} em {sys.platform}", flush=True)
        if PEER and name in OPTIONS:
            check_online(browser, url, errors)
            assert not errors, errors
            print(f"OK online em {name}", flush=True)
    finally:
        browser.close()
        server.shutdown()


if __name__ == "__main__":
    with sync_playwright() as p:
        for browser_name in sys.argv[1:] or ["chromium", "firefox", "webkit"]:
            run(p, browser_name)
