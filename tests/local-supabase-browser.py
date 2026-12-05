"""Opt-in browser checks, started by local-supabase.mjs with synthetic credentials on stdin."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
import sys
import threading
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def signin(page, email, password, origin):
    page.goto(origin)
    page.locator("input[name=email]").fill(email)
    page.locator("input[name=password]").fill(password)
    page.locator("form").evaluate("(form) => form.requestSubmit()")
    expect(page.locator("#homeName")).to_be_visible(timeout=12000)


def check(browser, device, accounts, sdk, origin, api):
    with browser.new_context(**device) as owner, browser.new_context(**device) as other, browser.new_context(**device) as member:
        def route_request(route):
            url = route.request.url
            if url.startswith((origin + "/", api + "/")) and urlsplit(url).hostname == "127.0.0.1":
                route.continue_()
            elif url == "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/dist/umd/supabase.js":
                route.fulfill(body=sdk, content_type="application/javascript")
            else:
                route.abort()

        for context in (owner, other, member):
            context.route("**/*", route_request)
            context.set_default_timeout(12000)

        owner_tab, other_tab, member_tab = (context.new_page() for context in (owner, other, member))
        signin(owner_tab, accounts["owner"], accounts["password"], origin)
        expect(owner_tab.locator("html")).to_have_attribute("lang", "el")
        owner_tab.locator("#nav button").last.click()
        owner_tab.locator("select[name=language]").select_option("en")
        expect(owner_tab.locator("#status")).to_have_text("Language saved to your account.")
        signin(other_tab, accounts["owner"], accounts["password"], origin)
        expect(other_tab.locator("html")).to_have_attribute("lang", "en")
        other_tab.locator("#nav button").last.click()
        other_tab.locator("select[name=language]").select_option("el")
        expect(other_tab.locator("#status")).to_have_text("Η γλώσσα αποθηκεύτηκε στον λογαριασμό σας.")
        signin(member_tab, accounts["member"], accounts["password"], origin)
        expect(member_tab.locator("html")).to_have_attribute("lang", "en")
        member_tab.locator("#nav button").nth(2).click()
        expect(member_tab.locator("#taskList")).to_contain_text("Updated " + accounts["suffix"])
        other_tab.locator("#nav button").nth(2).click()
        entry = "Browser fixture " + accounts["suffix"] + " " + str(device["viewport"]["width"])
        other_tab.locator("#newTask").fill(entry)
        other_tab.locator("#newTask").evaluate("(input) => input.closest('.form').querySelector('button').click()")
        expect(member_tab.locator("#taskList")).to_contain_text(entry, timeout=12000)


if __name__ == "__main__":
    accounts = json.load(sys.stdin)
    root = Path(__file__).resolve().parents[1]
    sdk = Path(os.environ["FCC_LOCAL_BROWSER_SDK"]).read_text()
    subprocess.run(["node", "scripts/build.mjs", "--local-test"], cwd=root, check=True)
    handler = partial(QuietHandler, directory=root / "dist-local")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        with sync_playwright() as playwright, playwright.webkit.launch() as browser:
            for name in ("iPhone 13", "iPad Mini"):
                check(browser, playwright.devices[name], accounts, sdk, origin, os.environ["SUPABASE_URL"])
                print(f"PASS local Supabase with WebKit {name} · account language and automatic household refresh", flush=True)
