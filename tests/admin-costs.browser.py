"""Synthetic localhost dashboard checks; all service requests intercepted, no hosted writes."""
import asyncio, base64, json, time
from pathlib import Path
from playwright.async_api import async_playwright

ORIGIN = 'http://localhost:8080'
USER = '11111111-1111-4111-8111-111111111111'
ORG = '33333333-3333-4333-8333-333333333333'
OUTPUT = Path('/tmp/browser/admin-costs')

def part(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')

async def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for width in (390, 1024, 1440):
            for theme in ('light', 'dark'):
                context = await browser.new_context(viewport={'width': width, 'height': 1800})
                page = await context.new_page()
                empty = False
                errors = []
                page.on('pageerror', lambda e: errors.append(type(e).__name__))
                async def intercept(route):
                    req = route.request; url = req.url; fn = url.split('?')[0].rsplit('/', 1)[-1]
                    if url == ORIGIN + '/api/public/admin-control':
                        assert req.post_data_json == {'action': 'metrics'}, 'Unexpected mutation'
                        data = dict(generatedAt='2026-11-11T11:32:00Z', auditRate=None, aiRate=None, support=None, users=None, uploads=[], audits=[], services=[], reference=[], unavailable=[], ai=dict(configured=True,status='no_calls',lastSuccess=None,lastError=None,events=[]), jobs=dict(lastRun=None,lastOk=None,lastSuccess=None,nextRun='2026-11-11T12:17:00Z',schedule='Hourly',events=[]),chatPaused=False,actions={},security=None,health=None,
                            aiMetrics=dict(successRate=None,p95Ms=None if empty else 1900,latencySamples=0 if empty else 20),
                            auditCosts=dict(tier1PerAudit=None,tier2PerAudit=None if empty else 6,tier2AiPerAudit=None if empty else 4.5,tier2CoderPerAudit=None if empty else 1.5,measuredAudits=0 if empty else 1,eligibleAudits=0 if empty else 1))
                        await route.fulfill(status=200,json=data); return
                    if '/rest/v1/rpc/' in url:
                        values = dict(security_active_sessions=[dict(current_session=True,started_at=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()))],my_context=dict(user_id=USER,full_name='Synthetic Admin',role='admin',org_id=ORG,org_name='Synthetic TEST',is_internal=True,mfa_required=True,aal='aal2',is_test=True,plan='complete'),security_session_valid=True,admin_audit_queue=[])
                        await route.fulfill(status=200,json=values.get(fn,True)); return
                    if '/rest/v1/' in url:
                        await route.fulfill(status=200,json=[]); return
                    if '/auth/v1/' in url:
                        await route.fulfill(status=200,json=dict(id=USER,factors=[dict(id=USER,factor_type='totp',status='verified')])); return
                    if url.startswith(ORIGIN):
                        await route.continue_(); return
                    await route.fulfill(status=200,body='')
                await page.route('**/*',intercept)
                await page.goto(ORIGIN)
                key = await page.evaluate("async () => (await import('/src/lib/supabase.ts')).supabase.auth.storageKey")
                now = int(time.time())
                token = part(dict(alg='HS256',typ='JWT'))+'.'+part(dict(sub=USER,exp=now+3600,iat=now,aal='aal2',amr=[dict(method='totp',timestamp=now)]))+'.c3ludGhldGlj'
                session = dict(access_token=token,refresh_token='synthetic-refresh',expires_at=now+3600,expires_in=3600,token_type='bearer',user=dict(id=USER,aud='authenticated',role='authenticated',email='synthetic@example.invalid',factors=[dict(id=USER,factor_type='totp',status='verified')],user_metadata=dict(appearance=dict(theme=theme,tours=False))))
                await page.evaluate("([k,v,t]) => {localStorage.setItem(k,v);localStorage.setItem('ucb-theme',t)}",[key,json.dumps(session),theme])
                for is_empty in (False, True):
                    empty = is_empty
                    await page.goto(ORIGIN+'/admin/')
                    metrics = page.locator('dl[aria-label="Audit costs and AI response time"]')
                    await page.wait_for_timeout(1500)
                    print("state",page.url,await page.get_by_role("heading").all_text_contents(),flush=True)
                    await page.screenshot(path=str(OUTPUT/"debug.png"))
                    await metrics.wait_for()
                    await page.evaluate("t => document.documentElement.classList.toggle('dark',t==='dark')",theme)
                    text = await metrics.inner_text()
                    assert 'No data yet' in text
                    if empty:
                        assert text.count('No data yet') == 5
                    else:
                        for expected in ('$6.0000','$4.5000','$1.5000','1,900 ms'): assert expected in text, expected
                    await metrics.scroll_into_view_if_needed()
                    assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    await metrics.screenshot(path=str(OUTPUT/f'{width}-{theme}-{"empty" if empty else "measured"}.png'))
                    assert not errors, errors
                    print(f'PASS {width}/{theme}/{"empty" if empty else "measured"}: synthetic metrics, no overflow or runtime errors')
                await context.close()
        await browser.close()

asyncio.run(main())