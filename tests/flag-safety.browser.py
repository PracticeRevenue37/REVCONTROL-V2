"""Synthetic UI only: localhost, intercepted data, no backend persistence or permission claim."""
import asyncio
import base64
import json
import time
from pathlib import Path

from playwright.async_api import async_playwright

USER = '11111111-1111-4111-8111-111111111111'
ENCOUNTER = '22222222-2222-4222-8222-222222222222'
ORG = '33333333-3333-4333-8333-333333333333'
ORIGIN = 'http://localhost:8080'
OUTPUT = Path('/tmp/browser/qa-keyboard')


def token_part(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={"width":1280,"height":1800})
        page = await context.new_page()
        writes=[]
        flags=[dict(flag="ai_connection_test",enabled=True,rollout_percent=100,organization_allow_list=[]),dict(flag="billing",enabled=False,rollout_percent=100,organization_allow_list=[]),dict(flag="quick_wins",enabled=False,rollout_percent=100,organization_allow_list=[])]
        async def intercept(route):
            req=route.request; url=req.url; fn=url.split('?')[0].rsplit('/',1)[-1]
            if '/rest/v1/rpc/' in url:
                values={"security_active_sessions":[dict(current_session=True,started_at=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()))],"my_context":dict(user_id=USER,full_name="Synthetic Admin",role="admin",org_id=ORG,org_name="Synthetic TEST",is_internal=True,mfa_required=True,aal="aal2",is_test=True,plan="complete"),"security_session_valid":True,"security_step_up_ok":True}
                if fn=='admin_save_feature_flag':
                    args=req.post_data_json; writes.append(args)
                    row=next(r for r in flags if r['flag']==args['p_flag'])
                    row.update(enabled=args['p_enabled'],rollout_percent=args['p_rollout'],organization_allow_list=args['p_allow'])
                    await route.fulfill(status=200,json=None); return
                await route.fulfill(status=200,json=values.get(fn,True));return
            if url==ORIGIN+'/api/public/auth-security':await route.fulfill(status=200,json={'ok':True});return
            if '/rest/v1/' in url:
                await route.fulfill(status=200,json=flags if fn=='feature_flags' else []);return
            if '/auth/v1/' in url:
                await route.fulfill(status=200,json=dict(id=USER,factors=[dict(id=ENCOUNTER,factor_type='totp',status='verified')]));return
            if url.startswith(ORIGIN):await route.continue_();return
            await route.fulfill(status=200,body='')
        await page.route('**/*',intercept)
        await page.goto(ORIGIN)
        key=await page.evaluate("async () => (await import('/src/lib/supabase.ts')).supabase.auth.storageKey")
        now=int(time.time()); token=token_part(dict(alg='HS256',typ='JWT'))+'.'+token_part(dict(sub=USER,exp=now+3600,iat=now,aal='aal2',amr=[dict(method='totp',timestamp=now)]))+'.synthetic-signature'
        session=dict(access_token=token,refresh_token='synthetic-refresh',expires_at=now+3600,expires_in=3600,token_type='bearer',user=dict(id=USER,aud='authenticated',role='authenticated',email='synthetic@example.invalid',factors=[dict(id=ENCOUNTER,factor_type='totp',status='verified')]))
        await page.evaluate('([k,v]) => localStorage.setItem(k,v)',[key,json.dumps(session)])
        await page.goto(ORIGIN+'/admin/product')
        await page.get_by_role('heading',name='Product operations').wait_for()
        def row(name):return page.locator('div').filter(has=page.get_by_role('heading',name=name,exact=True)).filter(has=page.get_by_role('button',name='Verify & save',exact=True)).last
        billing=row('billing');quick=row('quick wins');ai=row('ai connection test');status=row('status page')
        assert not await status.get_by_role('checkbox').is_checked()
        assert await status.get_by_role('spinbutton').input_value()=='0'
        await billing.get_by_role('spinbutton').fill('0')
        await ai.get_by_role('spinbutton').fill('99')
        await ai.get_by_role('button',name='Verify & save',exact=True).click()
        await page.get_by_role('dialog').wait_for()
        await page.get_by_role('dialog').locator('input').fill('123456')
        await page.get_by_role('button',name='Verify and continue',exact=True).click()
        await page.wait_for_timeout(1000)
        assert writes==[dict(p_flag='ai_connection_test',p_enabled=True,p_rollout=99,p_allow=[])],writes
        assert await billing.get_by_role('spinbutton').input_value()=='0'
        assert not await quick.get_by_role('checkbox').is_checked()
        assert flags[1]['rollout_percent']==100 and flags[2]['rollout_percent']==100
        await page.screenshot(path='/tmp/browser/flag-safety/one-row-save.png')
        print('PASS: one-row save; unrelated draft retained; missing status defaults OFF/0; no hosted writes')
        await browser.close()

asyncio.run(main())
