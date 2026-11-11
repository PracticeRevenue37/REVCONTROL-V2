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
OUTPUT = Path("/tmp/browser/workspace-menu")


def part(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")


async def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for area in ("Staff", "Practice"):
            for width in (390, 1024, 1440):
                for theme in ("light", "dark"):
                    context = await browser.new_context(viewport={"width": width, "height": 900})
                    page = await context.new_page()
                    now = int(time.time())
                    async def intercept(route):
                        url = route.request.url
                        fn = url.split("?")[0].rsplit("/", 1)[-1]
                        if "/rest/v1/rpc/" in url: print("rpc",fn,flush=True)
                        if "/rest/v1/rpc/" in url:
                            values = {
                                "security_active_sessions": [{"current_session": True, "started_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}],
                                "my_context": dict(user_id=USER, full_name="Synthetic TEST", role="admin" if area == "Staff" else "practice_owner", org_id=ORG, org_name="Synthetic TEST", is_internal=area == "Staff", mfa_required=True, aal="aal2", is_test=True, plan="complete"),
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
                            await route.fulfill(status=200, json={"ok": True})
                        elif url.startswith(ORIGIN):
                            await route.continue_()
                        else:
                            await route.fulfill(status=200, body="")
                    await page.route("**/*", intercept)
                    await page.goto(ORIGIN)
                    key = await page.evaluate("async () => (await import('/src/lib/supabase.ts')).supabase.auth.storageKey")
                    token = part({"alg": "HS256", "typ": "JWT"}) + "." + part({"sub": USER, "iat": now, "exp": now + 3600, "aal": "aal2"}) + ".synthetic"
                    session = dict(access_token=token, refresh_token="synthetic", expires_at=now+3600, expires_in=3600, token_type="bearer", user=dict(id=USER, aud="authenticated", role="authenticated", email="synthetic@example.invalid", user_metadata={"appearance": {"theme": theme, "tours": False}}))
                    await page.evaluate("([k,v,t]) => {localStorage.setItem(k,v);localStorage.setItem('ucb-theme',t)}", [key, json.dumps(session), theme])
                    path = "/admin/product" if area == "Staff" else "/app/alerts"
                    await page.goto(ORIGIN + path)
                    menu = page.get_by_role("button", name="Open menu", exact=True)
                    await page.wait_for_timeout(3000)
                    await page.screenshot(path=str(OUTPUT / "diagnostic.png"))
                    print("page", page.url, "menu", await menu.count(), flush=True)
                    await menu.wait_for()
                    # Dismiss optional onboarding without touching hosted data.
                    skip = page.get_by_role("button", name="Skip tour", exact=True)
                    if await skip.is_visible():
                        await skip.click()
                    await page.evaluate("t => document.documentElement.classList.toggle('dark',t==='dark')", theme)
                    assert await page.locator(".workspace-sidebar").count() == 0
                    assert await menu.get_attribute("aria-expanded") == "false"
                    assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                    await menu.click()
                    navigation = page.get_by_role("navigation", name=area + " navigation", exact=True)
                    await navigation.wait_for()
                    assert await menu.get_attribute("aria-expanded") == "true"
                    for link in await navigation.get_by_role("link").all():
                        assert await link.get_attribute("title") == await link.get_attribute("aria-label")
                    assert await navigation.locator(".workspace-group-label").count() == 4
                    await page.get_by_role("dialog").screenshot(path=str(OUTPUT / f"{area}-{width}-{theme}.png"))
                    await page.get_by_role("button", name="Close menu", exact=True).click()
                    assert await navigation.count() == 0
                    await menu.click()
                    await navigation.get_by_role("link", name="Settings", exact=True).click()
                    await page.wait_for_url("**/settings")
                    assert await navigation.count() == 0
                    assert await menu.get_attribute("aria-expanded") == "false"
                    print(f"PASS {area} {width}px {theme}: open, close, page navigation, tooltips, groups, no overflow")
                    await context.close()
        await browser.close()


asyncio.run(main())