"""O tradutor do próprio browser, num Chrome normal em italiano. Uso: tradutor.py CAMINHO_DO_CHROME"""
import subprocess
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright

chrome = subprocess.Popen([sys.argv[1], "--remote-debugging-port=9444", "--user-data-dir=" + tempfile.mkdtemp(), "--lang=it", "--accept-lang=it",
                           "--no-first-run", "--no-default-browser-check", "about:blank"])
time.sleep(5)
with sync_playwright() as p:
    browser = p.chromium.connect_over_cdp("http://127.0.0.1:9444")
    page = browser.contexts[0].new_page()
    print("Chrome", browser.version, flush=True)
    done = True
    for url, place in (("https://reaction-kingdom.netlify.app/", ".hero-text p"), ("https://goncalo-floro.github.io/easy_templates/", "nav a")):
        page.goto(url)
        print(page.evaluate("navigator.languages"), page.evaluate("'Translator' in self"),
              page.evaluate("'Translator' in self ? Translator.availability({ sourceLanguage: 'en', targetLanguage: 'it' }) : 'sem API'"), flush=True)
        before = page.inner_text(place)
        page.mouse.click(5, 300)  # a primeira descarga da língua precisa de um clique
        for _ in range(90):
            if page.inner_text(place) != before:
                break
            time.sleep(1)
        print(repr(before), "->", repr(page.inner_text(place)), page.evaluate("document.documentElement.lang"), flush=True)
        done &= page.inner_text(place) != before
    chrome.kill()
sys.exit(0 if done else 1)
