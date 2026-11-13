"""Synthetic localhost action-link regression; intercepts all hosted data and never writes live records."""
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
OUTPUT = Path("/tmp/browser/black-actions")


def part(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")


async def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for role in ("practice_owner",):
            area = "Practice" if role == "practice_owner" else "Staff"
            for width in (390, 1024, 1440):
                for theme in ("light", "dark"):
                    context = await browser.new_context(viewport={"width": width, "height": 1800})
                    page = await context.new_page()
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
                            await route.fulfill(status=200, json={"current_key_id": "synthetic-key", "pending": {"claims": 0, "chart_notes": 0, "staff_roster": 0}} if fn == "phi-rekey" else {"ok": True})
                        elif url.startswith(ORIGIN):
                            await route.continue_()
                        else:
                            await route.fulfill(status=200, body="")
                    await page.route("**/*", intercept)
                    await page.goto(ORIGIN)
                    key = await page.evaluate("async () => (await import('/src/lib/supabase.ts')).supabase.auth.storageKey")
                    token = part({"alg": "HS256", "typ": "JWT"}) + "." + part({"sub": USER, "iat": now, "exp": now + 3600, "aal": "aal2", "amr": [{"method": "totp", "timestamp": now}]}) + ".c3ludGhldGljLXNpZ25hdHVyZQ"
                    session = dict(access_token=token, refresh_token="synthetic", expires_at=now+3600, expires_in=3600, token_type="bearer", user=dict(id=USER, aud="authenticated", role="authenticated", email="synthetic@example.invalid", user_metadata={"appearance": {"theme": theme, "tours": False}}))
                    await page.evaluate("([k,v,t]) => {localStorage.setItem(k,v);localStorage.setItem('ucb-theme',t)}", [key, json.dumps(session), theme])
                    path = "/admin/account" if area == "Staff" else "/app"
                    await page.goto(ORIGIN + path, wait_until="domcontentloaded")
                    menu = page.get_by_role("button", name="Open menu", exact=True)
                    await menu.wait_for()
                    # Dismiss optional onboarding without touching hosted data.
                    skip = page.get_by_role("button", name="Skip tour", exact=True)
                    if await skip.is_visible():
                        await skip.click()
                    await page.evaluate("t => document.documentElement.classList.toggle('dark',t==='dark')", theme)
                    action = page.get_by_role("link", name="Turn on two-step sign-in", exact=True)
                    await action.wait_for()
                    print(role, width, theme, await action.evaluate("e => ({color:getComputedStyle(e).color, bg:getComputedStyle(e).backgroundColor, width:e.getBoundingClientRect().width,label:e.innerText,overflow:document.documentElement.scrollWidth>innerWidth})"))
                    await action.locator("xpath=..").screenshot(path=str(OUTPUT / f"after-{width}-{theme}.png"))
                    await action.focus()
                    assert await action.evaluate("e => getComputedStyle(e).outlineStyle !== 'none'")
                    await action.hover()
                    await page.wait_for_timeout(900)
                    await page.mouse.move(0, 0)
                    await page.wait_for_timeout(900)
                    for link in await page.locator('a.ui-primary').all():
                        assert await link.evaluate("e => getComputedStyle(e).color !== getComputedStyle(e).backgroundColor")
                    await action.press("Enter")
                    await page.wait_for_url("**/app/settings")
                    await page.wait_for_timeout(200)
                    print("PASS focus, hover, all primary links, and keyboard settings navigation")
                    await context.close()
        await browser.close()


asyncio.run(main())