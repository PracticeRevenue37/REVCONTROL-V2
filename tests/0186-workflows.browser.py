import asyncio, base64, json, time
from pathlib import Path
from playwright.async_api import async_playwright
OUT=Path('/tmp/browser/0186'); ORIGIN='http://localhost:8080'
U='11111111-1111-4111-8111-111111111111'; O='33333333-3333-4333-8333-333333333333'; P='44444444-4444-4444-8444-444444444444'; A='55555555-5555-4555-8555-555555555555'; D='66666666-6666-4666-8666-666666666666'; R='77777777-7777-4777-8777-777777777777'
part=lambda x:base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width in (390,1024,1440):
   for theme in ('light','dark'):
    for role in ('admin','practice_owner'):
     context=await browser.new_context(viewport={'width':width,'height':1800}); page=await context.new_page(); errors=[]; writes=[]; verified=False; reviewed=False
     page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:print('CONSOLE',m.text,flush=True) if m.type=='error' else None)
     org=dict(id=O,name='Synthetic 0186 TEST',is_test=True,group_npi='1290554124',timezone='America/New_York',specialty='Family Medicine',tax_id_last4='4567',pm_system='eCW',avg_patients_per_month=450,avg_patients_per_year=5400)
     def denial():return dict(denial_id=D,appeal_id=A,status='draft',letter_category='coding',payer='Synthetic Payer',carc='11',rarc=[],category='coding_bundling',amount=100,expected=100,estimate=50,rate=.5,rate_basis=0,standard_estimate=50,default_rate=.5,appeal_deadline=None,days_left=None,claim_ref='••0186',cpt='99213',has_letter=True,letter_ai=False,sent_at=None,pending_at=None,closed_at=None,recovered_amount=None,attachments=[],updated_at=None,reviewed_by_certified=reviewed,verified_filing_deadline=None,verified_appeal_deadline=None,submission_proof_verified=None,signed_waiver_verified=None,payer_type='commercial',included_in_legacy_totals=True)
     async def intercept(route):
      nonlocal verified, reviewed
      req=route.request;url=req.url;fn=url.split('?')[0].rsplit('/',1)[-1]
      if '/rest/v1/rpc/' in url:
       b=req.post_data_json or {}
       values={'my_context':dict(user_id=U,full_name='Synthetic 0186',role=role,org_id=O,org_name=org['name'],is_internal=role=='admin',mfa_required=False,aal='aal2',is_test=True,plan='complete'),'security_active_sessions':[dict(current_session=True,started_at=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()))],'security_session_valid':True,'security_step_up_ok':True,'changes_0186_enabled':True,'adjustments_log_enabled':True,'feature_enabled':False,'plan_allows':True,'has_signed_baa':False,'appeal_workbench_0186':[denial()],'appeal_letters_0186':dict(total=1,rows=[dict(appeal_id=A,status='draft',letter_category='coding',payer='Synthetic Payer',claim_ref='••0186',has_letter=True,reviewed_by_certified=reviewed)]),'recovery_list':[],'recovery_limits_view':dict(min_line_usd=25,max_lines_month=None,fee_pct=None,worked_this_month=0,lines=[]),'recovery_summary':dict(lines=0,identified=0,recovered=0,in_progress_paid=0,open=0,written_off=0,not_pursued=0,recovered_lines=0,recovered_pct=0,avg_days=None,by_month=[],by_category=[]),'recovery_reconciliation':None,'adjustment_log_page_0186':dict(total=1,amount=20,unknown_date_rows=1,rows=[dict(remit_id=R,adjustment_index=1,source_fingerprint='a'*32,claim_ref='••0186',patient_ref='••0186',dos='2026-11-01',posting_date=None,period_date=None,period_basis='unknown',payer='Synthetic Payer',provider='Synthetic Provider',cpt='99213',group_code='CO',carc='45',adjustment_amount=20,posted_by='Unknown',reason='Unknown',filing_deadline=None,appeal_deadline=None,deadline_status='unknown',inside_window=False,co45_over_schedule=False,missing_reason_code=False,marked_for_reversal=False,corrective_action=None)])}
       if fn=='admin_set_payer_deadlines_0186':
        assert verified;assert b==dict(p_payer=P,p_filing_days=90,p_appeal_days=180);writes.append(fn)
       if fn=='appeal_review_0186':reviewed=True;writes.append(fn)
       if fn=='denial_set_evidence_0186':assert b['p_submission_proof'] is None;writes.append(fn)
       if fn=='update_practice_profile':assert b['p_avg_patients_per_month']==450 and b['p_avg_patients_per_year']==5400;writes.append(fn)
       if fn=='adjustment_mark_reversal_0186':assert b['p_index']==1 and b['p_fingerprint']=='a'*32;writes.append(fn)
       await route.fulfill(json=values.get(fn,[]));return
      if '/rest/v1/' in url:
       values={'organizations':org if 'limit=' in url or 'name,group_npi,timezone' in url else [org],'locations':[dict(id=P,name='Main',address1='1 Synthetic Way',city='Phoenix',state='AZ',zip='85001')],'payers':[dict(id=P,name='Synthetic Payer')],'providers':[dict(id=P,full_name='Synthetic Provider')],'engine_settings':[],'baa_agreements':[],'plan_features':[]}
       value=values.get(fn,[])
       if fn=='organizations' and 'application/vnd.pgrst.object' in req.headers.get('accept',''):value=org
       await route.fulfill(json=value);return
      if url.startswith(ORIGIN+'/api/public/auth-security'):verified=True;await route.fulfill(json={'ok':True});return
      if url.startswith(ORIGIN+'/api/public/fn/appeals'):
       b=req.post_data_json
       if b['action']=='get_letter':await route.fulfill(json=dict(appeal_id=A,letter_category='coding',letter_text='Synthetic placeholder letter. '*20,editable=True));return
       if b['action']=='save_edit':writes.append('save_edit');await route.fulfill(json={'ok':True});return
       await route.fulfill(json={'warnings':[]});return
      if url.startswith(ORIGIN+'/api/public/fn/phi-rekey'):await route.fulfill(json={'current_key_id':'synthetic-key','pending':{}});return
      if url.startswith(ORIGIN+'/api/public/client-error'):print('CLIENT ERROR',req.post_data_json,flush=True)
      if url.startswith(ORIGIN+'/api/public/'):await route.fulfill(json={} if 'turnstile' not in url else {'siteKey':None});return
      if '/auth/v1/' in url:await route.fulfill(json=dict(id=U,email='synthetic@example.invalid',factors=[dict(id=P,factor_type='totp',status='verified')]));return
      if url.startswith(ORIGIN):await route.continue_();return
      await route.fulfill(body='')
     await page.route('**/*',intercept);await page.goto(ORIGIN)
     key=await page.evaluate("async () => (await import('/src/lib/supabase.ts')).supabase.auth.storageKey")
     now=int(time.time());token=part(dict(alg='HS256',typ='JWT'))+'.'+part(dict(sub=U,session_id=A,exp=now+3600,iat=now,aal='aal2',amr=[dict(method='totp',timestamp=now)]))+'.synthetic-signature'
     session=dict(access_token=token,refresh_token='synthetic-refresh',expires_at=now+3600,expires_in=3600,token_type='bearer',user=dict(id=U,aud='authenticated',role='authenticated',email='synthetic@example.invalid',user_metadata={'appearance':{'theme':theme,'tours':False}},factors=[dict(id=P,factor_type='totp',status='verified')]))
     await page.evaluate('([k,v,t])=>{localStorage.setItem(k,v);localStorage.setItem("ucb-theme",t)}',[key,json.dumps(session),theme])
     if role=='admin':
      await page.goto(ORIGIN+'/admin/settings');await page.wait_for_timeout(1500);await page.screenshot(path=str(OUT/'debug-admin.png'));await page.get_by_role('button',name='Audit engine',exact=True).click();await page.get_by_role('button',name='Payer deadlines',exact=True).click()
      await page.get_by_role('combobox').nth(0).click();await page.get_by_role('option',name=org['name'],exact=True).click()
      await page.get_by_role('combobox').nth(1).click();await page.get_by_role('option',name='Synthetic Payer',exact=True).click()
      await page.get_by_role('spinbutton').nth(0).fill('90');await page.get_by_role('spinbutton').nth(1).fill('180');await page.get_by_role('button',name='Save payer deadlines').click()
      await page.get_by_role('dialog').get_by_role('textbox').fill('123456');await page.get_by_role('button',name='Verify and continue',exact=True).click();await page.get_by_text('Payer deadlines saved and recorded in the activity log.').wait_for()
      await page.screenshot(path=str(OUT/f'{width}-{theme}-deadlines.png'))
      await page.goto(ORIGIN+'/admin/appeals');await page.get_by_role('combobox').first.click();await page.get_by_role('option',name='Synthetic 0186 TEST',exact=False).click()
      await page.get_by_role('button',name='Verify evidence').first.click();await page.get_by_role('button',name='Save evidence',exact=True).click();await page.get_by_text('Verified evidence saved.',exact=True).wait_for()
      await page.get_by_role('button',name='Review letter').first.click();await page.get_by_text('Letter review recorded.',exact=True).wait_for();await (page.get_by_text('Reviewed by a Certified RCM Specialist and CPC-certified coder',exact=True).last if width<1280 else page.get_by_text('Reviewed by a Certified RCM Specialist and CPC-certified coder',exact=True).first).wait_for();await page.screenshot(path=str(OUT/f'{width}-{theme}-evidence.png'))
     else:
      await page.goto(ORIGIN+'/app/recovery?status=open');await page.wait_for_url('**/app/claims-recovery?status=open');await page.get_by_role('heading',name='Claims',exact=True).first.wait_for()
      await page.goto(ORIGIN+'/app/appeals');await page.get_by_role('button',name='Edit draft letter',exact=True).click();await page.get_by_role('button',name='Save draft',exact=True).click();await page.get_by_text('Draft letter saved.',exact=True).wait_for()
      await page.goto(ORIGIN+'/app/adjustments');await page.get_by_text('Unknown posting date — not proven within the last 12 months',exact=True).wait_for();await page.get_by_role('button',name='Mark for reversal',exact=True).click();await page.get_by_role('dialog').get_by_role('textbox').fill('Synthetic verified corrective action');await page.get_by_role('dialog').get_by_role('button',name='Save',exact=True).click();await page.get_by_text('Adjustment review saved. No financial posting was changed.',exact=True).wait_for();await page.screenshot(path=str(OUT/f'{width}-{theme}-adjustments.png'))
      await page.goto(ORIGIN+'/app/baa');await page.get_by_role('button',name='Save profile',exact=True).click();await page.get_by_text('Practice profile saved.',exact=True).wait_for();await page.get_by_label('Provider first name',exact=False).fill('Synthetic');await page.get_by_label('Provider last name',exact=False).fill('Provider');await page.get_by_role('button',name='Add staff signer',exact=True).click();await page.get_by_label('Staff 1 first name',exact=False).fill('Synthetic');await page.get_by_label('Staff 1 last name',exact=False).fill('Staff');await page.screenshot(path=str(OUT/f'{width}-{theme}-baa.png'))
     assert not errors, f'{width}/{theme}/{role}: runtime errors (count {len(errors)})'
     assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),f'overflow {width}/{theme}/{role}'
     print(f'PASS synthetic {width}/{theme}/{role}; {len(writes)} intercepted actions; no hosted writes',flush=True)
     await context.close()
  await browser.close()
asyncio.run(main())
