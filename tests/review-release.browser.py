import asyncio, base64, json, time
from pathlib import Path
from playwright.async_api import async_playwright
O='http://localhost:8080'; U='11111111-1111-4111-8111-111111111111'; R='22222222-2222-4222-8222-222222222222'; G='33333333-3333-4333-8333-333333333333'; C='44444444-4444-4444-8444-444444444444'
def part(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True)
  for width in (390,1024,1440):
   for theme in ('light','dark'):
    ctx=await b.new_context(viewport={'width':width,'height':1800}); page=await ctx.new_page(); pubs=[]; attempts=[]; fail_pending=True; reverse_mode=False; cleared=False; monthly=False; errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m: print('console',m.type,m.text) if m.type=='error' else None)
    async def intercept(route):
     nonlocal cleared,monthly,fail_pending
     req=route.request; url=req.url; fn=url.split('?')[0].rsplit('/',1)[-1]
     if '/rest/v1/rpc/' in url:
      vals={'security_active_sessions':[dict(current_session=True,started_at=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()))], 'my_context':dict(user_id=U,full_name='Synthetic Admin',role='admin',org_id=G,org_name='Synthetic TEST',is_internal=True,mfa_required=True,aal='aal2',is_test=True,plan='complete'),'security_session_valid':True,'security_step_up_ok':True,'feature_enabled':True,'plan_allows':True}
      if fn=='admin_exclusion_queue':vals[fn]=[] if cleared else [dict(id=C,org='Synthetic TEST',org_id=G,run_id=R,subject_type='provider',subject_name='Synthetic Provider',subject_npi=None,source='LEIE',result='possible_match',matched_record={},data_version='SYNTHETIC',checked_at='2026-11-12T00:00:00Z',review_decision='confirmed' if reverse_mode else None,review_note='Synthetic' if reverse_mode else None,reviewed_at='2026-11-12' if reverse_mode else None,reviewer='Synthetic' if reverse_mode else None)]
      if fn=='admin_monitoring_review_queue':vals[fn]=[] if monthly else [dict(run_id='55555555-5555-4555-8555-555555555555',org_id=G,org='Synthetic TEST',month='2026-10-01',reason='Synthetic review',held_at='2026-11-12T00:00:00Z',business_days=1)]
      if fn=='admin_review_exclusion':cleared=True;vals[fn]=dict(run_id=R,still_held=False,released_runs=[R,R])
      if fn=='admin_reverse_exclusion_confirmation':cleared=True;vals[fn]=dict(run_id=R,still_held=False,released_runs=[R,R])
      if fn=='admin_release_monitoring_review':monthly=True;vals[fn]=dict(run_id='55555555-5555-4555-8555-555555555555',still_held=False)
      if fn=='appeal_workbench': vals[fn]=[dict(denial_id=C,appeal_id=None,status='not_started',letter_category='medical_necessity',payer='Synthetic Payer',carc='50',rarc=[],category='medical_necessity',amount=100,expected=100,estimate=50,rate=.5,rate_basis=0,standard_estimate=50,default_rate=.5,appeal_deadline='2026-11-10',days_left=-2,claim_ref='TEST',cpt='11102',has_letter=False,letter_ai=False,sent_at=None,pending_at=None,closed_at=None,recovered_amount=None,attachments=[],updated_at=None)]
      await route.fulfill(status=200,json=vals.get(fn,[])); return
     if url==O+'/api/public/fn/audit-action':
      attempts.append(req.post_data_json)
      if fail_pending:fail_pending=False;await route.fulfill(status=500,json={'error':'Synthetic release failure'});return
      pubs.append(req.post_data_json);await route.fulfill(status=200,json={'ok':True});return
     if '/rest/v1/' in url:await route.fulfill(status=200,json=[dict(id=G,name='Synthetic TEST',is_test=True)] if fn=='organizations' else []);return
     if '/auth/v1/' in url:await route.fulfill(status=200,json=dict(id=U,factors=[dict(id=C,factor_type='totp',status='verified')]));return
     if url.startswith(O+'/api/'):await route.fulfill(status=200,json={'ok':True});return
     if url.startswith(O):await route.continue_();return
     await route.fulfill(status=200,body='')
    await page.route('**/*',intercept);await page.goto(O)
    key=await page.evaluate("async () => (await import('/src/lib/supabase.ts')).supabase.auth.storageKey")
    now=int(time.time());tok=part(dict(alg='HS256',typ='JWT'))+'.'+part(dict(sub=U,exp=now+3600,iat=now,aal='aal2',amr=[dict(method='totp',timestamp=now)]))+'.c3ludGhldGljLXNpZ25hdHVyZQ'
    s=dict(access_token=tok,refresh_token='synthetic',expires_at=now+3600,expires_in=3600,token_type='bearer',user=dict(id=U,aud='authenticated',role='authenticated',email='synthetic@example.invalid',factors=[dict(id=C,factor_type='totp',status='verified')],user_metadata={'appearance':{'theme':theme,'tours':False}}))
    await page.evaluate('([k,v,t])=>{localStorage.setItem(k,v);localStorage.setItem("ucb-theme",t)}',[key,json.dumps(s),theme]);await page.goto(O+'/admin/exclusions')
    await page.wait_for_timeout(3000);await page.screenshot(path='/tmp/browser/review-fixes/debug.png')
    await page.get_by_placeholder('How did you verify? (required, e.g. DOB and state compared)').fill('Synthetic verification')
    await page.get_by_role('button',name='Clear (different person)',exact=True).click()
    dialog=page.get_by_role('dialog');await dialog.get_by_text('Synthetic TEST · report '+R,exact=True).wait_for();assert not pubs
    await page.keyboard.press('Escape');assert not pubs;await page.get_by_role('button',name='Review report release',exact=True).click();await dialog.get_by_role('button',name='Keep unreleased',exact=True).click();assert not pubs
    await page.get_by_role('button',name='Review report release',exact=True).click();await page.screenshot(path=f'/tmp/browser/review-fixes/confirmation-{width}-{theme}.png')
    await dialog.get_by_role('button',name='Release to client',exact=True).click();await dialog.get_by_text('Synthetic release failure',exact=True).wait_for();assert not pubs and len(attempts)==1;await dialog.get_by_role('button',name='Release to client',exact=True).click();await dialog.wait_for(state='hidden');assert len(pubs)==1 and pubs[0]['run_id']==R
    await page.get_by_label('What you checked').fill('Synthetic monthly verification');await page.get_by_role('button',name='Publish report',exact=True).click();await dialog.wait_for();assert len(pubs)==1
    await dialog.get_by_role('button',name='Keep unreleased',exact=True).click();assert len(pubs)==1
    await page.get_by_role('button',name='Review report release',exact=True).click();await dialog.get_by_role('button',name='Release to client',exact=True).click();await dialog.wait_for(state='hidden');assert len(pubs)==2
    cleared=False;reverse_mode=True;await page.reload();await page.get_by_role('button',name='Reverse confirmed match',exact=True).click();await page.get_by_label('Why are you reversing this?').fill('Synthetic reverse');await page.get_by_role('button',name='Reverse and clear',exact=True).click();await page.get_by_role('dialog').get_by_role('combobox').click();await page.get_by_role('option',name='Authenticator code',exact=True).click();await page.get_by_role('dialog').get_by_role('textbox').fill('123456');await page.get_by_role('button',name='Verify and continue',exact=True).click();await dialog.get_by_role('button',name='Keep unreleased',exact=True).wait_for();assert len(pubs)==2;await dialog.get_by_role('button',name='Keep unreleased',exact=True).click();assert len(pubs)==2
    assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    await page.goto(O+'/admin/appeals');await page.get_by_role('combobox').first.click();await page.get_by_role('option').filter(has_text='Synthetic TEST').click();await page.get_by_text('Deadline passed. Add a good-cause explanation if the payer accepts late appeals.').filter(visible=True).first.wait_for();assert await page.get_by_role('button',name='Generate letter',exact=True).filter(visible=True).first.is_enabled();await page.screenshot(path=f'/tmp/browser/review-fixes/appeals-{width}-{theme}.png')
    # All account and data traffic remains intercepted.
    assert not errors,errors
    print(f'PASS {width}/{theme}: exclusion no-call/cancel/dedup-confirm; monthly cancel/confirm; reverse cancel; failed release retry; late warning; no errors/overflow')
    await ctx.close()
  await b.close()
asyncio.run(main())
