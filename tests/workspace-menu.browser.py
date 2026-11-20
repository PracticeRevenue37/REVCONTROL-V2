"""Synthetic localhost navigation checks; no hosted data or writes."""
import asyncio
import base64
import json
import time
from pathlib import Path
from playwright.async_api import async_playwright

ORIGIN = "http://localhost:8080"
USER = "11111111-1111-4111-8111-111111111111"
ORG = "33333333-3333-4333-8333-333333333333"
OUTPUT = Path("/tmp/browser/sidebar/screenshots")


def part(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")


async def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for role in ("admin", "sales", "coder", "practice_owner", "practice_member"):
            area = "Practice" if role.startswith("practice_") else "Staff"
            for width in (390, 1024, 1440):
                for theme in ("light", "dark", "system"):
                    context = await browser.new_context(viewport={"width": width, "height": 1800})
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
                        assert await link.get_attribute("title") == await link.get_attribute("aria-label")
                    target = "Settings" if role in ("admin", "practice_owner", "practice_member") else "QA queue" if role == "coder" else "Organizations"
                    await navigation.get_by_role("link", name=target, exact=True).click()
                    await page.wait_for_timeout(300)
                    assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                    if width < 768:
                        assert await page.get_by_role("dialog", name="Navigation").count() == 0

                    await page.get_by_role("button", name="Open account menu", exact=True).click()
                    await page.get_by_role("group", name="Color theme").wait_for()
                    assert await page.get_by_role("menuitem", name="Sign out", exact=True).count() == 1
                    await page.get_by_role("menuitem", name="Sign out", exact=True).click()
                    await page.wait_for_url("**/login*")
                    print(f"PASS {role} {width}px {theme}: layout, preference, links, phone dismissal, account theme, sign-out")
                    assert not errors, errors
                    await context.close()
        await browser.close()


asyncio.run(main())