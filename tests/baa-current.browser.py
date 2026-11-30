import asyncio,base64,json,time
from pathlib import Path
from playwright.async_api import async_playwright
OUT=Path('/tmp/browser/baa-current')
USER='11111111-1111-4111-8111-111111111111'; ORG='33333333-3333-4333-8333-333333333333'; ID='22222222-2222-4222-8222-222222222222'; ORIGIN='http://localhost:8080'
old=dict(id='44444444-4444-4444-8444-444444444444',baa_version='2026-09',signer_name='Synthetic Owner',signer_title='Manager',signed_at='2026-10-23T15:01:56Z')
previous=dict(id='55555555-5555-4555-8555-555555555555',baa_version='2026-11-10',signer_name='Synthetic Owner',signer_title='Manager',signed_at='2026-11-12T12:01:19Z')
current=dict(id=ID,baa_version='2026-11-30',signer_name='Synthetic Owner',signer_title='Manager',signed_at='2026-11-30T12:01:19Z')
def part(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
async def check(browser,width,role,theme):
    context=await browser.new_context(viewport={'width':width,'height':1800},accept_downloads=True,color_scheme=theme)
    page=await context.new_page(); errors=[]; forbidden=[]; downloads=[]; state={'rows':[old,previous,current],'accepted':True,'reads':0}
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def intercept(route):
        req=route.request;url=req.url;fn=url.split('?')[0].rsplit('/',1)[-1]
        if '/rest/v1/rpc/' in url:
            values={'security_active_sessions':[dict(current_session=True,started_at=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()))], 'my_context':dict(user_id=USER,full_name='Synthetic Owner',role=role,org_id=ORG,org_name='Synthetic TEST',is_internal=role=='admin',mfa_required=False,aal='aal2',is_test=True,plan='complete'),'security_step_up_ok':True,'security_step_up_status':dict(valid=True,method='totp',methods=['totp'],expires_at='2099-01-01T00:00:00Z'),'has_signed_baa':state['accepted'],'uploads_open':False,'onboarding_status':dict(profile=True,locations=True,providers=True,baa=state['accepted']), 'admin_list_users':[], 'list_notices':[], 'my_notification_preferences':[], 'security_session_valid':True}
            if fn=='admin_org_detail':
                values[fn]=dict(org=dict(name='Synthetic TEST',is_test=True,lead_status='baa_signed',created_at='2026-10-23T00:00:00Z',crm_lead_id=None,specialty='Dermatology',provider_count=1,pm_system='Other',group_npi=None,timezone='America/New_York',contact_consent=False,contact_consent_at=None,utm=None,is_client=False,plan='free'),owner=None,baa=[dict(version=r['baa_version'],signer=r['signer_name'],title=r['signer_title'],signed_at=r['signed_at'],ip=None) for r in state['rows']],providers=[],files=[],runs=[],assignments=[],crm=[],deletion_requests=[],connection_requests=[],audit_log=[])
            await route.fulfill(status=200,json=values.get(fn,[]));return
        if '/rest/v1/' in url:
            if req.method!='GET':forbidden.append(fn)
            if fn=='baa_agreements':
                state['reads']+=1
                await route.fulfill(status=200,json=state['rows']);return
            await route.fulfill(status=200,json=dict(name='Synthetic TEST',group_npi=None) if fn=='organizations' else []);return
        if '/auth/v1/' in url:
            await route.fulfill(status=200,json=dict(id=USER,email='synthetic@example.invalid',factors=[dict(id=ID,factor_type='totp',status='verified')]));return
        if url==ORIGIN+'/api/public/auth-security':await route.fulfill(status=200,json={'ok':True});return
        if '/api/' in url:
            if fn=='baa-download':
                args=req.post_data_json;downloads.append(args)
                if args.get('action') in ['accept','store']:forbidden.append(args.get('action'))
                await route.fulfill(status=503,json={'error':'Download unavailable.'});return
            if req.method=='POST' and fn!='rpc-error':forbidden.append(fn)
            await route.fulfill(status=200,json={});return
        if url.startswith(ORIGIN):await route.continue_();return
        await route.fulfill(status=200,body='')
    await page.route('**/*',intercept)
    await page.goto(ORIGIN)
    key=await page.evaluate("async () => (await import('/src/lib/supabase.ts')).supabase.auth.storageKey")
    now=int(time.time());token=part(dict(alg='HS256',typ='JWT'))+'.'+part(dict(sub=USER,exp=now+3600,iat=now,aal='aal2',amr=[dict(method='totp',timestamp=now)]))+'.synthetic-signature'
    session=dict(access_token=token,refresh_token='synthetic-refresh',expires_at=now+3600,expires_in=3600,token_type='bearer',user=dict(id=USER,aud='authenticated',role='authenticated',email='synthetic@example.invalid',factors=[dict(id=ID,factor_type='totp',status='verified')],user_metadata={'appearance':{'theme':theme,'tours':False}}))
    await page.evaluate('([k,v,t,u])=>{localStorage.setItem(k,v);localStorage.setItem("ucb-theme",t);localStorage.setItem("ucb-appearance:"+u,JSON.stringify({theme:t,tours:false}))}',[key,json.dumps(session),theme,USER])
    paths=['/app/onboarding?step=baa','/app/baa','/app/settings'] if role!='admin' else ['/admin/orgs/'+ORG]
    for path in paths:
        await page.goto(ORIGIN+path)
        skip=page.get_by_role("button",name="Skip tour",exact=True)
        if await skip.count(): await skip.click()
        if path=='/app/settings':
            await page.get_by_role('button',name='Data & privacy',exact=True).click()
        await page.get_by_text('Signed version 2026-11-30',exact=False).first.wait_for()
        skip=page.get_by_role("button",name="Skip tour",exact=True)
        if await skip.count(): await skip.click()
        assert await page.get_by_text('Draft notice',exact=True).count()==0
        assert await page.get_by_text('Previous agreements',exact=True).count()==1
        assert await page.get_by_role('button',name='Download signed BAA (PDF)',exact=True).count()==1
        assert not await page.evaluate('document.documentElement.scrollWidth > innerWidth')
        await page.screenshot(path=str(OUT/f'{role}-{width}-{theme}-{path.split("?")[0].rsplit("/",1)[-1]}.png'))
        await page.get_by_text('Previous agreements',exact=True).click()
        assert await page.get_by_text('Historical acceptance only.',exact=False).count()>0
        await page.get_by_text('Previous agreements',exact=True).click()
    await page.get_by_role('button',name='Download signed BAA (PDF)',exact=True).click()
    await page.get_by_role("dialog").wait_for()
    await page.get_by_role("dialog").locator("input").fill("123456")
    await page.get_by_role("button",name="Verify and continue",exact=True).click()
    await page.wait_for_timeout(700)
    assert downloads and downloads[-1]['agreement_id']==ID,downloads
    assert not forbidden,forbidden
    if role!='admin':
        state.update(rows=[old,previous],accepted=False)
        await page.goto(ORIGIN+'/app/onboarding?step=baa')
        await page.get_by_role('button',name='I Agree',exact=True).wait_for()
        await page.get_by_text('Please sign BAA version 2026-11-30',exact=True).wait_for()
        await page.get_by_text('Your profile, locations and providers are unchanged.',exact=False).wait_for()
        assert await page.get_by_text('Signed version 2026-11-30',exact=False).count()==0
        assert await page.get_by_text('Draft notice',exact=True).count()==0
        await page.screenshot(path=str(OUT/f'owner-{width}-{theme}-resign-banner.png'))
        state.update(rows=[current,previous,old],accepted=True)
        reads=state['reads'];await page.evaluate("window.dispatchEvent(new Event('focus'))")
        await page.get_by_text('Signed version 2026-11-30',exact=False).wait_for()
        assert state['reads']>reads
        await page.screenshot(path=str(OUT/f'owner-{width}-{theme}-focus-refresh.png'))
    assert not errors,errors
    print(f'PASS {role} {width}px {theme}: current/history, date, explicit-ID blocked download, no overflow/errors/writes'+('; November 10 re-sign banner and focus refresh' if role!='admin' else ''))
    await context.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True)
        for width in [390,1024,1440]:
            for theme in ['light','dark']:
                for role in ['practice_owner']:await check(b,width,role,theme)
        await b.close()
asyncio.run(main())
