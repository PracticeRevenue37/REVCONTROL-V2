"""Synthetic localhost retention acceptance; all account/data calls intercepted, no hosted writes."""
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
OUTPUT = Path('/tmp/browser/retention-task7')


def token_part(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')


async def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for width in (390,1024,1440):
            for theme in ('light','dark'):
                context = await browser.new_context(viewport={"width":width,"height":1800})
                page = await context.new_page()
                writes=[]
                challenges=[]
                verified=False
                policy=90
                engine_value=3
                async def intercept(route):
                    nonlocal verified, policy, engine_value
                    req=route.request; url=req.url; fn=url.split('?')[0].rsplit('/',1)[-1]
                    if '/rest/v1/rpc/' in url:
                        values={"security_active_sessions":[dict(current_session=True,started_at=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()))],"my_context":dict(user_id=USER,full_name="Synthetic Admin",role="admin",org_id=ORG,org_name="Synthetic TEST",is_internal=True,mfa_required=True,aal="aal2",is_test=True,plan="complete"),"security_session_valid":True,"security_step_up_ok":True}
                        if fn=='admin_set_setting':
                            assert verified, 'Save before verification'
                            args=req.post_data_json
                            assert args in (dict(p_key='retention.prospect_days',p_value=90),dict(p_key='cost.token_price_input_per_mtok',p_value=3)),args
                            writes.append(args)
                            if args['p_key']=='retention.prospect_days':policy=args['p_value']
                            else:engine_value=args['p_value']
                            verified=False
                            await route.fulfill(status=200,json=None);return
                        if fn=='admin_set_setting_reviewed':
                            raise AssertionError('Uninstalled reviewed RPC called')
                        await route.fulfill(status=200,json=values.get(fn,True));return
                    if url==ORIGIN+'/api/public/auth-security':
                        assert req.post_data_json==dict(action='step-up',code='123456')
                        challenges.append(True)
                        verified=True
                        await route.fulfill(status=200,json={'ok':True});return
                    if '/rest/v1/' in url:
                        settings=({'value':policy} if 'retention.prospect_days' in url else [dict(key='cost.token_price_input_per_mtok',value=engine_value,description='Synthetic input price',updated_at='2026-11-11T00:00:00Z')])
                        await route.fulfill(status=200,json=(settings if fn=='engine_settings' else []));return
                    if '/auth/v1/' in url:
                        await route.fulfill(status=200,json=dict(id=USER,factors=[dict(id=ENCOUNTER,factor_type='totp',status='verified')]));return
                    if url.startswith(ORIGIN):await route.continue_();return
                    await route.fulfill(status=200,body='')
                await page.route('**/*',intercept)
                await page.goto(ORIGIN)
                key=await page.evaluate("async () => (await import('/src/lib/supabase.ts')).supabase.auth.storageKey")
                now=int(time.time()); token=token_part(dict(alg='HS256',typ='JWT'))+'.'+token_part(dict(sub=USER,exp=now+3600,iat=now,aal='aal2',amr=[dict(method='totp',timestamp=now)]))+'.synthetic-signature'
                session=dict(access_token=token,refresh_token='synthetic-refresh',expires_at=now+3600,expires_in=3600,token_type='bearer',user=dict(id=USER,aud='authenticated',role='authenticated',email='synthetic@example.invalid',factors=[dict(id=ENCOUNTER,factor_type='totp',status='verified')]))
                session['user']['user_metadata']={'appearance':{'theme':theme,'tours':False}}
                await page.evaluate("([k,v,t]) => {localStorage.setItem(k,v);localStorage.setItem('ucb-theme',t)}",[key,json.dumps(session),theme])
                await page.goto(ORIGIN+'/admin/settings')
                await page.evaluate("t => document.documentElement.classList.toggle('dark',t==='dark')",theme)
                await page.get_by_role('button',name='Data retention',exact=True).click()
                assert await page.get_by_role('spinbutton').input_value()=='90'
                await page.get_by_role('button',name='Review change',exact=True).click()
                await page.get_by_role('dialog').get_by_role('textbox').fill('Synthetic policy confirmation')
                await page.get_by_role('button',name='Verify & save',exact=True).click()
                await page.get_by_role('dialog').get_by_role('textbox').fill('123456')
                await page.get_by_role('button',name='Verify and continue',exact=True).click()
                await page.get_by_text('Retention period saved.',exact=True).wait_for()
                assert len(challenges)==1 and len(writes)==1
                await page.reload()
                await page.get_by_role('button',name='Data retention',exact=True).click()
                assert await page.get_by_role('spinbutton').input_value()=='90'
                await page.get_by_role('button',name='Review change',exact=True).click()
                await page.get_by_role('dialog').get_by_role('textbox').fill('Synthetic cancelled change')
                await page.get_by_role('button',name='Verify & save',exact=True).click()
                await page.get_by_role('dialog').get_by_role('button',name='Cancel',exact=True).click()
                await page.get_by_role('button',name='Verify & save',exact=True).wait_for()
                assert len(challenges)==1 and len(writes)==1
                await page.get_by_role('dialog').get_by_role('button',name='Cancel',exact=True).click()
                await page.evaluate("t => document.documentElement.classList.toggle('dark',t==='dark')",theme)
                assert await page.locator('html').evaluate("(el,t) => el.classList.contains('dark') === (t==='dark')",theme)
                assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                await page.screenshot(path=f'/tmp/browser/retention-task7/after-{width}-{theme}.png')
                print(f'PASS {width}/{theme}: one verification, save90, readback90, cancellation prevents write; intercepted synthetic only')
                await page.get_by_role('button',name='Audit engine',exact=True).click()
                await page.get_by_label('Reason (no patient information or secrets)',exact=True).fill('Synthetic unchanged engine setting')
                row=page.get_by_role('row').filter(has_text='cost.token_price_input_per_mtok')
                await row.get_by_role('textbox').select_text(); await row.get_by_role('textbox').press_sequentially('3')
                await row.get_by_role('button',name='Save',exact=True).click()
                await page.get_by_role('dialog').get_by_role('textbox').fill('123456')
                await page.get_by_role('button',name='Verify and continue',exact=True).click()
                await page.get_by_text('cost.token_price_input_per_mtok saved.',exact=True).wait_for()
                assert len(challenges)==2 and len(writes)==2
                await page.reload()
                await page.get_by_role('button',name='Audit engine',exact=True).click()
                row=page.get_by_role('row').filter(has_text='cost.token_price_input_per_mtok')
                assert await row.get_by_role('textbox').input_value()=='3'
                await page.get_by_label('Reason (no patient information or secrets)',exact=True).fill('Synthetic cancelled engine setting')
                await row.get_by_role('textbox').select_text(); await row.get_by_role('textbox').press_sequentially('3')
                await row.get_by_role('button',name='Save',exact=True).click()
                await page.get_by_role('dialog').get_by_role('button',name='Cancel',exact=True).click()
                await page.get_by_text('Verification cancelled.',exact=True).wait_for()
                assert len(challenges)==2 and len(writes)==2
                await page.evaluate("t => document.documentElement.classList.toggle('dark',t==='dark')",theme)
                assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                await page.screenshot(path=f'/tmp/browser/retention-task7/engine-{width}-{theme}.png')
                print(f'PASS {width}/{theme}: engine unchanged3, one verification, readback3, cancellation prevents write; intercepted synthetic only')
                await context.close()
        await browser.close()

asyncio.run(main())
