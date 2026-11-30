"""Synthetic localhost navigation checks; no hosted data or writes."""
import asyncio
import base64
import json
import re
import time
from pathlib import Path
from playwright.async_api import async_playwright

ORIGIN = "http://localhost:8080"
USER = "11111111-1111-4111-8111-111111111111"
ORG = "33333333-3333-4333-8333-333333333333"
OUTPUT = Path("/tmp/browser/sidebar/screenshots")


def part(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")


async def check_sidebar(page, sidebar, role, width, theme):
    pill = "rgb(42, 42, 42)" if theme == "dark" else "rgb(255, 255, 255)"
    box = await sidebar.bounding_box()
    assert box and box["x"] == 16 and box["y"] == 0
    assert box["height"] == await page.evaluate("innerHeight")
    for selector in (".workspace-main-panel", ".workspace-shortcuts-panel"):
        panel = sidebar.locator(selector)
        if await panel.is_visible():
            assert await panel.evaluate("e => getComputedStyle(e).padding") == "8px"
    assert await sidebar.locator(".workspace-shortcuts-label").evaluate("e => e.parentElement.classList.contains('workspace-shortcuts-panel')") if await sidebar.locator(".workspace-shortcuts-label").count() else True
    inactive = sidebar.locator('.workspace-main-panel a[data-active="false"]').first
    await inactive.hover()
    await page.wait_for_timeout(350)
    assert await page.get_by_role("tooltip").count() == 0
    assert await inactive.locator(".workspace-nav-label").evaluate("e => getComputedStyle(e).color") == "rgb(241, 90, 36)"
    assert await inactive.evaluate("e => getComputedStyle(e).backgroundColor") == pill
    assert await inactive.evaluate("e => getComputedStyle(e).textDecorationLine") == "none"
    if role == "admin" and width == 1440 and theme in ("light", "dark"):
        await sidebar.screenshot(path=str(OUTPUT / f"{theme}-hover.png"))
    toggle = sidebar.get_by_role("button", name="Collapse sidebar", exact=True)
    await toggle.click()
    assert await sidebar.get_by_role("button", name="Expand sidebar", exact=True).evaluate("e => getComputedStyle(e).outlineStyle") == "none"
    await page.wait_for_timeout(250)
    icon_colour = await inactive.locator(".workspace-nav-icon").evaluate("e => getComputedStyle(e).color")
    await inactive.hover()
    await page.get_by_role("tooltip").wait_for()
    assert await inactive.locator(".workspace-nav-icon").evaluate("e => getComputedStyle(e).backgroundColor") == pill
    assert await inactive.locator(".workspace-nav-icon").evaluate("e => getComputedStyle(e).color") == icon_colour
    tooltip = page.locator(".workspace-sidebar-tooltip[data-state='delayed-open'], .workspace-sidebar-tooltip[data-state='instant-open']").first
    values = await tooltip.evaluate("e => { const s=getComputedStyle(e); return [s.backgroundColor,s.color,s.borderRadius,s.borderWidth,s.fontSize] }")
    assert values == (["rgb(255, 255, 255)", "rgb(17, 17, 17)"] if theme == "dark" else ["rgb(17, 17, 17)", "rgb(255, 255, 255)"]) + ["6px", "0px", "12px"], values
    if role == "admin" and width == 1440 and theme in ("light", "dark"):
        await page.screenshot(path=str(OUTPUT / f"{theme}-tooltip.png"))
    await page.mouse.move(600, 10)
    await page.keyboard.press("Tab")
    focused = page.locator(":focus-visible")
    assert await focused.count() == 1
    assert await focused.evaluate("e => getComputedStyle(e).outlineColor") == "rgb(241, 90, 36)"
    assert await focused.evaluate("e => getComputedStyle(e).outlineWidth") == "2px"
    await sidebar.get_by_role("button", name="Expand sidebar", exact=True).click()
    await page.wait_for_timeout(250)
    # Synthetic page/list height exercises both scroll boundaries without hosted records.
    await page.locator(".workspace-main").evaluate("e => e.style.minHeight = '4000px'")
    await page.mouse.move(width - 80, 500)
    await page.mouse.wheel(0, 900)
    await page.wait_for_timeout(250)
    assert await page.evaluate("scrollY") > 0
    assert await sidebar.bounding_box() == box
    for selector in (".workspace-sidebar-logo", ".workspace-sidebar-toggle", ".workspace-sidebar-signout"):
        rect = await sidebar.locator(selector).bounding_box()
        assert rect and rect["y"] >= 0 and rect["y"] + rect["height"] <= box["height"]
    if role == "admin" and width == 1440 and theme in ("light", "dark"):
        await page.screenshot(path=str(OUTPUT / f"{theme}-scrolled.png"))
    panel = sidebar.locator(".workspace-main-panel")
    assert await panel.evaluate("e => getComputedStyle(e).scrollbarWidth") == "none"
    await panel.evaluate("e => {const n=e.querySelector('nav');const copy=n.cloneNode(true); for(let i=0;i<8;i++) n.append(copy.cloneNode(true));e.scrollTop=e.scrollHeight;}")
    last = await panel.locator("a").last.bounding_box()
    panel_box = await panel.bounding_box()
    signout = await sidebar.locator(".workspace-sidebar-signout").bounding_box()
    assert last and panel_box and signout and last["y"] >= panel_box["y"] and last["y"] + last["height"] <= panel_box["y"] + panel_box["height"] and last["y"] + last["height"] < signout["y"], (last, panel_box, signout)
    await page.reload()
    await page.locator('.workspace-shell[data-sidebar-expanded="true"]').wait_for()


async def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for role in ("admin", "sales", "coder", "practice_owner", "practice_member"):
            area = "Practice" if role.startswith("practice_") else "Staff"
            for width, height in ((390, 1800), (1024, 1800), (1440, 1800), (2060, 1138), (1318, 728), (824, 455)):
                for theme in ("light", "dark", "system"):
                    context = await browser.new_context(viewport={"width": width, "height": height})
                    page = await context.new_page()
                    errors = []
                    page.on("pageerror", lambda error: errors.append(str(error)))
                    now = int(time.time())
                    async def intercept(route):
                        url = route.request.url
                        fn = url.split("?")[0].rsplit("/", 1)[-1]
                        if "/rest/v1/rpc/" in url:
                            values = {
                                "security_active_sessions": [{"current_session": True, "started_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}],
                                "my_context": dict(user_id=USER, full_name="Synthetic TEST", role=role, org_id=ORG, org_name="Synthetic TEST", is_internal=area == "Staff", mfa_required=True, aal="aal2", is_test=True, plan="complete"),
                                "security_session_valid": True,
                                "security_step_up_ok": True,
                                "feature_enabled": True,
                            }
                            await route.fulfill(status=200, json=values.get(fn, []))
                        elif "/auth/v1/" in url:
                            await route.fulfill(status=200, json={"id": USER, "factors": []})
                        elif "/rest/v1/" in url:
                            await route.fulfill(status=200, json=[])
                        elif url.startswith(ORIGIN + "/api/"):
                            await route.fulfill(status=200, json={"current_key_id": "synthetic-key", "pending": {"claims": 0, "chart_notes": 0, "staff_roster": 0}} if fn == "phi-rekey" else [] if fn == "organizations" else {"ok": True})
                        elif url.startswith(ORIGIN):
                            await route.continue_()
                        elif "revlens-logo" in url or "revcontrol" in url or "storage.googleapis.com" in url:
                            await route.continue_()
                        else:
                            await route.fulfill(status=200, body="")
                    await page.route("**/*", intercept)
                    await page.goto(ORIGIN)
                    key = await page.evaluate("async () => (await import('/src/lib/supabase.ts')).supabase.auth.storageKey")
                    token = part({"alg": "HS256", "typ": "JWT"}) + "." + part({"sub": USER, "iat": now, "exp": now + 3600, "aal": "aal2", "amr": [{"method": "totp", "timestamp": now}]}) + ".c3ludGhldGljLXNpZ25hdHVyZQ"
                    session = dict(access_token=token, refresh_token="synthetic", expires_at=now+3600, expires_in=3600, token_type="bearer", user=dict(id=USER, aud="authenticated", role="authenticated", email="synthetic@example.invalid", user_metadata={"appearance": {"theme": theme, "tours": False}}))
                    await page.evaluate("([k,v,t]) => {localStorage.setItem(k,v);localStorage.setItem('ucb-theme',t)}", [key, json.dumps(session), theme])
                    path = "/admin/qa" if role == "coder" else "/admin/orgs" if area == "Staff" else "/app/alerts"
                    await page.goto(ORIGIN + path)
                    skip = page.get_by_role("button", name="Skip tour", exact=True)
                    if await skip.is_visible():
                        await skip.click()
                    await page.locator(".workspace-shell").wait_for()
                    await page.wait_for_timeout(500)
                    assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                    if width >= 768:
                        sidebar = page.locator(".workspace-sidebar")
                        await sidebar.get_by_role("button", name="Expand sidebar", exact=True).click()
                        await page.wait_for_timeout(250)
                        assert await page.locator(".workspace-shell").get_attribute("data-sidebar-expanded") == "true"
                        await check_sidebar(page, sidebar, role, width, theme)
                        await sidebar.get_by_role("navigation", name=area + " navigation", exact=True).get_by_role("link").first.focus()
                        await sidebar.screenshot(path=str(OUTPUT / f"{role}-{width}-{theme}-expanded.png"))
                        inactive = sidebar.get_by_role("navigation", name=area + " navigation", exact=True).locator('a[data-active="false"]').first
                        await inactive.hover()
                        await page.wait_for_timeout(250)
                        await sidebar.screenshot(path=str(OUTPUT / f"{role}-{width}-{theme}-hover.png"))
                        await page.mouse.move(500, 10)
                        await sidebar.get_by_role("button", name="Collapse sidebar", exact=True).click()
                        await page.wait_for_timeout(250)
                        await sidebar.screenshot(path=str(OUTPUT / f"{role}-{width}-{theme}-collapsed.png"))
                        await sidebar.get_by_role("button", name="Expand sidebar", exact=True).click()
                        await page.reload()
                        await page.locator('.workspace-shell[data-sidebar-expanded="true"]').wait_for()
                        navigation = sidebar.get_by_role("navigation", name=area + " navigation", exact=True)
                        assert await sidebar.get_by_role("group", name="Color theme").count() == 0
                    else:
                        menu = page.get_by_role("button", name="Open menu", exact=True)
                        await menu.click()
                        dialog = page.get_by_role("dialog", name="Navigation")
                        await dialog.wait_for()
                        await dialog.screenshot(path=str(OUTPUT / f"{role}-{width}-{theme}-drawer.png"))
                        await page.keyboard.press("Escape")
                        await dialog.wait_for(state="hidden")
                        await menu.click()
                        await page.mouse.click(350, 500)
                        await dialog.wait_for(state="hidden")
                        await menu.click()
                        navigation = dialog.get_by_role("navigation", name=area + " navigation", exact=True)
                    for link in await navigation.get_by_role("link").all():
                        assert await link.get_attribute("title") is None
                    target = "Settings" if role in ("admin", "practice_owner", "practice_member") else "QA queue" if role == "coder" else "Organizations"
                    await navigation.get_by_role("link", name=target, exact=True).click()
                    await page.wait_for_timeout(300)
                    assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                    if width < 768:
                        assert await page.get_by_role("dialog", name="Navigation").count() == 0

                    await page.get_by_role("button", name=re.compile(r"^Open account menu")).click()
                    await page.get_by_role("group", name="Color theme").wait_for()
                    assert await page.get_by_role("menuitem", name="Sign out", exact=True).count() == 1
                    await page.get_by_role("menuitem", name="Sign out", exact=True).click()
                    await page.wait_for_url("**/login*")
                    print(f"PASS {role} {width}px {theme}: layout, preference, links, phone dismissal, account theme, sign-out")
                    assert not errors, errors
                    await context.close()
        await browser.close()


asyncio.run(main())