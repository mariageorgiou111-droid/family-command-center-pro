"""Browser acceptance against the loopback Edge functions, Auth, and database."""
from functools import partial
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
import sys
import threading
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

import runpy

support = runpy.run_path(str(Path(__file__).with_name("local-supabase-browser.py")))


def activate(page, fixture, password, language):
    page.goto(fixture["link"])
    expect(page.locator("html")).to_have_attribute("lang", language)
    page.get_by_role("button", name="Verify invitation" if language == "en" else "Επαλήθευση πρόσκλησης").click()
    expect(page.locator("#app")).to_contain_text(fixture["email"])
    page.locator("input[name=password]").fill(password)
    page.locator("input[name=confirm]").fill(password)
    if language == "en":
        pattern = "**/functions/v1/activate-household-invite"
        page.route(pattern, lambda route: route.abort(), times=1)
        page.locator("form").evaluate("(form) => form.requestSubmit()")
        expect(page.locator("#status")).to_contain_text("Please try again.")
    page.locator("form").evaluate("(form) => { form.requestSubmit(); form.requestSubmit(); }")
    expect(page.locator("#homeName")).to_be_visible(timeout=15000)
    assert "activate=" not in page.url


def save(page, fields, trigger, result, text):
    for selector, value in fields.items():
        page.locator(selector).fill(value)
    page.locator(trigger).first.click()
    expect(page.locator(result)).to_contain_text(text, timeout=10000)


def read_settings(page, language):
    page.locator("#nav button").last.click()
    expect(page.locator("select[name=language]")).to_have_value(language)


def modules(page, language, fixture):
    pages = ("dashboard", "calendar", "tasks", "home-care", "finance", "meals", "settings")
    labels = {
        "en": ("Dashboard", "Calendar", "Tasks", "Home Care", "Finance", "Meals", "Settings"),
        "el": ("Αρχική", "Ημερολόγιο", "Εργασίες", "Φροντίδα σπιτιού", "Οικονομικά", "Γεύματα", "Ρυθμίσεις"),
    }
    for width, height in ((390,844),(820,1180),(1440,900)):
        page.set_viewport_size({"width":width,"height":height})
        for i, route in enumerate(pages):
            nav = page.locator("#nav button").nth(i)
            expect(nav).to_contain_text(labels[language][i])
            nav.click()
            expect(nav).to_have_attribute("aria-current","page")
            assert page.url.endswith("#"+route)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (language,route,width)

    page.locator("#nav button").nth(1).click()
    save(page,{"#eventTitle":fixture+" date"},"#eventTitle >> xpath=ancestor::*[contains(@class,'form')][1] >> button","#calendarRows",fixture+" date")
    page.locator("#nav button").nth(2).click()
    save(page,{"#newTask":fixture+" task"},"#newTask >> xpath=ancestor::*[contains(@class,'form')][1] >> button","#taskList",fixture+" task")
    page.locator("#nav button").nth(3).click()
    save(page,{"#cleanTitle":fixture+" cleaning"},"#cleanBtn","#cleanRows",fixture+" cleaning")
    save(page,{"#careTitle":fixture+" maintenance","#careCost":"0"},"#careAddBtn","#careRows",fixture+" maintenance")
    save(page,{"#invName":fixture+" inventory"},"#invBtn","#invRows",fixture+" inventory")
    page.locator("#historyParent").select_option(label=fixture+" maintenance")
    save(page,{"#historyProvider":fixture+" service","#historyCost":"0"},"#historyAdd","#historyRows",fixture+" service")
    page.locator("#nav button").nth(4).click()
    save(page,{"#txDesc":fixture+" transaction","#txAmount":"12"},"#txAddBtn","#txRows",fixture+" transaction")
    page.locator("#financeTabs button").nth(1).click()
    save(page,{"#billName":fixture+" bill","#billAmount":"23","#billDue":page.locator("#billMonth").input_value()+"-10"},"#billAddBtn","#billRows",fixture+" bill")
    page.locator("#financeTabs button").nth(2).click()
    save(page,{"#budgetAmount":"150"},"#budgetAmount >> xpath=ancestor::*[contains(@class,'form')][1] >> button","#budgetRows","150")
    page.locator("#financeTabs button").nth(3).click()
    save(page,{"#goalName":fixture+" goal","#goalTarget":"100","#goalSaved":"0"},"#goalAddBtn","#goalRows",fixture+" goal")
    page.locator("#financeTabs button").nth(4).click()
    expect(page.locator("#reportSummary")).to_be_visible()
    page.locator("#nav button").nth(5).click()
    page.locator("#mealType").select_option("Breakfast" if language=="en" else "Dinner")
    save(page,{"#mealName":fixture+" meal"},"#mealSaveBtn","#mealRows",fixture+" meal")
    save(page,{"#groceryItem":fixture+" grocery"},"#grocerySaveBtn","#groceryRows",fixture+" grocery")
    page.locator("#nav button").first.click()
    expect(page.locator("#dashboard")).to_be_visible()


def recover(browser, fixture, password, origin, route_request):
    with browser.new_context() as first:
        first.route("**/*",route_request)
        page = first.new_page()
        page.goto(fixture["link"])
        page.get_by_role("button",name="Επαλήθευση πρόσκλησης").click()
        expect(page.locator("input[name=email]")).to_have_value(fixture["email"])
        assert "activate=" not in page.url
        assert not page.evaluate("(token) => JSON.stringify([localStorage,sessionStorage]).includes(token)",fixture["token"])
    with browser.new_context() as second:
        second.route("**/*",route_request)
        page = second.new_page()
        page.goto(fixture["link"])
        page.get_by_role("button",name="Επαλήθευση πρόσκλησης").click()
        expect(page.locator("input[name=email]")).to_have_value(fixture["email"])
        expect(page.locator("input[name=email]")).to_have_attribute("readonly","")
        expect(page.locator("input[name=confirm]")).to_have_count(0)
        page.locator("input[name=password]").fill(password)
        page.locator("form").evaluate("(form) => form.requestSubmit()")
        finish = page.get_by_role("button",name="Ολοκλήρωση ένταξης στο νοικοκυριό")
        expect(finish).to_be_visible(timeout=12000)
        expect(page.locator("input[name=household]")).to_have_count(0)
        accepted = []
        def drop_join_response(route):
            if route.request.method != "POST":
                route.continue_()
                return
            accepted.append(route.fetch().status)
            route.abort()

        page.route("**/rest/v1/rpc/accept_household_invitation",drop_join_response)
        finish.evaluate("(button) => { button.click(); button.click(); }")
        expect(page.locator("#homeName")).to_be_visible(timeout=12000)
        assert accepted == [200], accepted
        page.reload()
        expect(page.locator("#homeName")).to_be_visible(timeout=12000)
        expect(page.locator("html")).to_have_attribute("lang","el")
    with browser.new_context() as third:
        third.route("**/*",route_request)
        page = third.new_page()
        support["signin"](page,fixture["email"],password,origin)
        expect(page.locator("html")).to_have_attribute("lang","el")
    print("PASS browser closure, reopened recovery link, double click, committed join with lost response, refresh and fresh Greek sign-in",flush=True)


if __name__ == "__main__":
    fixtures = json.load(sys.stdin)
    root = Path(__file__).resolve().parents[1]
    sdk = Path(os.environ["FCC_LOCAL_BROWSER_SDK"]).read_text()
    subprocess.run(["node","scripts/build.mjs","--local-test"],cwd=root,check=True)
    parsed = urlsplit(os.environ["FCC_LOCAL_APP_ORIGIN"])
    assert parsed.hostname == "127.0.0.1" and parsed.port
    origin = parsed.geturl()
    api = os.environ["SUPABASE_URL"]
    handler = partial(support["QuietHandler"],directory=root/"dist-local")
    with ThreadingHTTPServer(("127.0.0.1",parsed.port),handler) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as playwright, playwright.webkit.launch() as browser:
            for language, device in (("en","iPhone 13"),("el","iPad Mini")):
                fixture = fixtures[language]

                def route_request(route):
                    url = route.request.url
                    if url.startswith((origin+"/",api+"/")) and urlsplit(url).hostname=="127.0.0.1":
                        route.continue_()
                    elif url=="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/dist/umd/supabase.js":
                        route.fulfill(body=sdk,content_type="application/javascript")
                    else:
                        route.abort()

                with browser.new_context(**playwright.devices[device]) as context:
                    context.route("**/*",route_request)
                    page = context.new_page()
                    activate(page,fixture,fixtures["password"],language)
                    modules(page,language,fixture["email"].split("@")[0])
                    read_settings(page,language)
                    picker = page.locator("select[name=language]")
                    picker.select_option("el" if language=="en" else "en")
                    expect(picker).to_be_enabled()
                    picker.select_option(language)
                    expect(page.locator("#status")).to_have_text("Language saved to your account." if language=="en" else "Η γλώσσα αποθηκεύτηκε στον λογαριασμό σας.")
                with browser.new_context() as context:
                    context.route("**/*",route_request)
                    page = context.new_page()
                    support["signin"](page,fixture["email"],fixtures["password"],origin)
                    expect(page.locator("html")).to_have_attribute("lang",language)
                print(f"PASS WebKit {device} · {language} email activation, new password, seven sections, and new-session locale",flush=True)

            recover(browser,fixtures["interrupted"],fixtures["password"],origin,route_request)
