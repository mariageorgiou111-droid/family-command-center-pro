"""Offline WebKit checks. Run with the English release checkout as the sole argument."""
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import subprocess
import sys
import threading

from playwright.sync_api import expect, sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def copyfile(self, source, output):
        try:
            super().copyfile(source, output)
        except (BrokenPipeError, ConnectionResetError):
            pass


def serve_build(root):
    env = {
        **os.environ,
        "SUPABASE_URL": "https://lytlyemzothzsmcbkgwx.supabase.co",
        "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_offline_webkit_fixture",
    }
    subprocess.run(["node", "scripts/build.mjs"], cwd=root, env=env, check=True)
    handler = functools.partial(QuietHandler, directory=root / "dist")
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def check_release(browser, device, root, bilingual):
    with serve_build(root) as server:
        origin = f"http://127.0.0.1:{server.server_port}"
        sdk = (root / "tests/mock-sdk.js").read_text()
        sdk = sdk.replace("data,error:null", "data:state.records?.[table] ?? data,error:null")
        sdk = sdk.replace("token: body.token,", "token: body.token, language: body.language,")
        with browser.new_context(**device) as context:
            def route_request(route):
                url = route.request.url
                if url.startswith(f"{origin}/"):
                    route.continue_()
                elif url.startswith("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@"):
                    route.fulfill(body=sdk, content_type="application/javascript")
                else:
                    route.abort()

            context.route("**/*", route_request)
            context.set_default_timeout(10000)
            tab = context.new_page()
            errors = []
            tab.on("pageerror", lambda error: errors.append(str(error)))
            lang = "?lang=el" if bilingual else ""
            verify = "Επαλήθευση πρόσκλησης" if bilingual else "Verify invitation"
            tab.goto(f"{origin}/shared.html{lang}#activate=" + "e" * 64)
            tab.get_by_role("button", name=verify).click()
            expect(tab.get_by_role("button", name="Επιστροφή στη σύνδεση" if bilingual else "Back to sign in")).to_be_visible()
            expect(tab.locator("input[name=password]")).to_have_count(0)
            tab.goto(f"{origin}/shared.html{lang}#activate=" + "d" * 64)
            tab.get_by_role("button", name=verify).click()
            expect(tab.locator("input[name=password]")).to_have_attribute("minlength", "12")
            expect(tab.locator("#app")).to_contain_text("invitee@example.com")
            tab.locator("input[name=password]").fill("WebKit fixture 123!")
            tab.locator("input[name=confirm]").fill("WebKit fixture 123!")
            tab.locator("form button[type=submit]").click()
            expect(tab.locator("#homeName")).to_have_text("Our household")
            assert "activate=" not in tab.url
            tab.reload()
            expect(tab.locator("#homeName")).to_have_text("Our household")
            for number, name in enumerate(("dashboard", "calendar", "tasks", "home-care", "finance", "meals", "settings")):
                tab.locator("#nav button").nth(number).click()
                expect(tab.locator("#nav button").nth(number)).to_have_attribute("aria-current", "page")
                assert tab.url.endswith("#" + name)
                assert tab.evaluate("document.documentElement.scrollWidth <= innerWidth"), name
                if name == "tasks":
                    tab.evaluate("""() => mockState.records = {
                      household_tasks: [{id:'task-fixture', title:'Συγχρονισμός', due_date:'2026-12-05', priority:'Normal', is_done:false}]
                    }""")
                    expect(tab.locator("#taskList")).to_contain_text("Συγχρονισμός", timeout=9000)
                    tab.locator("#taskDue").fill("2026-12-05")
                    expect(tab.locator("#taskDue + small")).to_have_text("05/12/2026")
            if bilingual:
                tab.locator("select[name=language]").select_option("en")
            tab.get_by_role("button", name="Sign out", exact=True).click()
            expect(tab.locator("h1")).to_contain_text("Σύνδεση" if bilingual else "Sign in")
            tab.locator("input[name=email]").fill("invitee@example.com")
            tab.locator("input[name=password]").fill("WebKit fixture 123!")
            tab.locator("form button[type=submit]").click()
            expect(tab.locator("#app")).to_contain_text("invitee@example.com")
            tab.evaluate("""() => {
              const session = JSON.parse(localStorage.getItem('fcc-supabase-auth-v1'));
              mockState.member = { household_id:'home-a', user_id:session.user.id, role:'owner' };
              mockAuthEvent('SIGNED_IN',session);
            }""")
            expect(tab.locator("#nav button").last).to_be_visible()
            tab.locator("#nav button").last.click()
            tab.locator("input[name=invite-email]").fill("member@example.com")
            if bilingual:
                tab.locator("select[name=invite-language]").select_option("el")
            expect(tab.get_by_role("button", name="Send invitation email")).to_be_visible()
            tab.locator("input[name=invite-email]").evaluate("(input) => input.form.requestSubmit()")
            expect(tab.locator("#status")).to_have_text("Invitation email sent.")
            assert tab.evaluate("""() => mockState.calls.some(([name, body]) =>
              name === 'send-household-invite' && body.language === %s)""" % ('"el"' if bilingual else "undefined"))
            tab.goto(f"{origin}/local.html")
            if bilingual:
                tab.evaluate("""() => {
                  localStorage.setItem('fccOnboardingV681','1');
                  localStorage.setItem('fccFamilyName','My Fixture');
                }""")
                tab.reload()
                tab.locator("#nav button").last.click()
                tab.locator("#localLanguage").select_option("el")
                expect(tab.locator("html")).to_have_attribute("lang", "el")
                expect(tab.locator("#homeName")).to_have_text("My Fixture")
                tab.locator("#nav button").nth(2).click()
                tab.locator("#newTask").fill("Edit")
                tab.locator("#taskDue").fill("2026-12-05")
                tab.locator("#tasks button.action").first.click()
                expect(tab.locator("#taskList b")).to_have_text("Edit")
                expect(tab.locator("#taskList")).to_contain_text("05/12/2026")
                for number in range(7):
                    tab.locator("#nav button").nth(number).click()
                    assert tab.evaluate("document.documentElement.scrollWidth <= innerWidth")
                tab.reload()
                expect(tab.locator("html")).to_have_attribute("lang", "el")
            assert not errors, errors


if __name__ == "__main__":
    english = Path(sys.argv[1]).resolve()
    bilingual = Path(__file__).resolve().parents[1]
    with sync_playwright() as playwright, playwright.webkit.launch() as browser:
        for name in ("iPhone 13", "iPad Mini"):
            for root, translated in ((english, False), (bilingual, True)):
                check_release(browser, playwright.devices[name], root, translated)
                print(f"PASS WebKit {name} · {'English/Greek' if translated else 'cf19682'}", flush=True)
