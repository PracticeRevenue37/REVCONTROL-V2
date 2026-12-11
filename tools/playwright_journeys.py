"""Synthetic-only Playwright journeys. Run through run_playwright_suite.ts.
No screenshots/traces on login or raw exception/DOM logging: credentials stay private.
"""
import asyncio, base64, hashlib, hmac, json, os, re, struct, subprocess, tempfile, time
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
REPORT = ROOT / 'TESTING_REPORT.md'
RESULTS = []
ARTIFACTS = Path('/tmp/browser/test-project-e2e')
AXE = ROOT / 'node_modules/axe-core/axe.min.js'

def preflight():
    from staging_suite_guard import require_staging
    require_staging()
    if os.environ.get('TEST_TARGET_GUARD_PASSED') != '1':
        raise RuntimeError('Use the guarded runner')
    app = os.environ['TEST_APP_URL'].rstrip('/')
    backend = os.environ['TEST_SUPABASE_URL'].rstrip('/')
    from urllib.parse import urlparse
    host = urlparse(backend).hostname
    if not host or not host.endswith('.supabase.co') or any(x in host for x in ('mcqibmwriatitztyacyd', 'nqybanhbkwngworihnfb')):
        raise RuntimeError('Unsafe target')
    if os.environ.get('TEST_PROJECT_IS_DISPOSABLE') != '1' or os.environ.get('TEST_APP_BACKEND_URL','').rstrip('/') != backend:
        raise RuntimeError('Unsafe app/backend pairing')
    if urlparse(app).hostname == 'rcm-audit.lovable.app' or '51e0241f-fb2f-410b-8ec9-c7580831a3bf' in app or app == 'http://localhost:8080':
        raise RuntimeError('Application deployments forbidden')
    config = json.loads(Path(os.environ['TEST_E2E_FIXTURES']).read_text())
    if config.get('synthetic_generator') != 'tools/generate_synthetic_data.py':
        raise RuntimeError('Generator-only fixture declaration required')
    return app, backend, config

APP, BACKEND, CONFIG = preflight()

def totp(secret):
    key = base64.b32decode(secret.upper() + '=' * ((8-len(secret)%8)%8))
    digest = hmac.new(key,struct.pack('>Q',int(time.time())//30),hashlib.sha1).digest()
    off=digest[-1]&15
    return str((struct.unpack('>I',digest[off:off+4])[0]&0x7fffffff)%1000000).zfill(6)

async def rpc_result(page, name, action):
    async with page.expect_response(lambda r: '/rest/v1/rpc/' + name in r.url, timeout=30000) as response:
        await action()
    r=await response.value
    if not r.ok: raise AssertionError('Server operation denied or failed')
    return await r.json()

async def login(page, account):
    await page.goto(APP+'/login')
    await page.get_by_label('Email', exact=True).fill(account['email'])
    await page.get_by_label('Password', exact=True).fill(account['password'])
    await page.get_by_role('button',name='Log in',exact=True).click()
    if account.get('totp_secret'):
        await page.get_by_label('6-digit code',exact=False).fill(totp(account['totp_secret']))
        await page.get_by_role('button',name=re.compile('Verify|Continue')).last.click()
    await page.wait_for_url(re.compile(r'/app|/admin'),timeout=30000)
    await expect(page.get_by_role('main')).to_be_visible()

async def check_layout(page):
    if await page.evaluate('document.documentElement.scrollWidth > window.innerWidth + 1'):
        raise AssertionError('Horizontal overflow')

async def axe(page,label,width):
    # Axe engine executes in the real rendered document, including contrast checks.
    await page.add_script_tag(path=str(AXE))
    data=await page.evaluate("async () => { const r = await axe.run(document, {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}); return r.violations.map(v=>({id:v.id,impact:v.impact,count:v.nodes.length})); }")
    critical=sum(v['count'] for v in data if v['impact']=='critical')
    warning=sum(v['count'] for v in data if v['impact'] in ['serious','moderate'])
    info=sum(v['count'] for v in data if v['impact']=='minor')
    detail=f'Critical {critical}; warnings {warning}; info {info}. ' + ', '.join(v['id'] for v in data)
    RESULTS.append((f'axe: {label}',width,'FAIL' if data else 'PASS',detail))

async def owner(page,fixture,width):
    account=fixture['new_owner']
    await page.goto(APP+'/signup')
    for label,key in [('Your name','name'),('Work email','email'),('Phone','phone'),('Practice name','practice'),('Create a password','password')]:
        await page.get_by_label(label,exact=False).fill(account[key])
    for label,value in [('Specialty','Dermatology'),('Number of providers',account['provider_count']),('PM / EHR system',account['pm_system'])]:
        await page.get_by_label(label,exact=False).select_option(value)
    await page.get_by_role('checkbox',name=re.compile('I agree to the')).check()
    await page.get_by_role('button',name='Start my free audit').click()
    await expect(page.get_by_text('Check your email',exact=True)).to_be_visible()
    # Consume the verification email captured by the isolated mail sink. Never auto-confirm.
    inbox=Path(os.environ['TEST_EMAIL_INBOX_DIR']) / account['inbox_file']
    for _ in range(60):
        if inbox.exists(): break
        await asyncio.sleep(1)
    email=json.loads(inbox.read_text())
    link=email['verification_url']
    from urllib.parse import urlparse
    if urlparse(link).netloc not in [urlparse(APP).netloc,urlparse(BACKEND).netloc]: raise AssertionError('Unsafe verification link')
    await page.goto(link)
    await page.wait_for_url(re.compile('/app/onboarding'),timeout=30000)
    await page.get_by_label('Group NPI',exact=False).fill('3333333333')
    await page.get_by_label('Tax ID (last 4 digits)',exact=False).fill('1234')
    await rpc_result(page,'update_practice_profile',lambda: page.get_by_role('button',name='Save profile').click())
    # Locations are optional; providers match only generator records.
    await page.goto(APP+'/app/onboarding?step=providers')
    for name,npi in [('Dr Alice Smith','1111111111'),('Dr Bob Lee','2222222222')]:
        await page.get_by_role('button',name='Add provider',exact=True).click()
        await page.get_by_label('Full name',exact=False).fill(name)
        await page.get_by_label('Individual NPI',exact=False).fill(npi)
        await rpc_or_table(page,'providers',lambda: page.get_by_role('button',name='Save',exact=True).click())
        await expect(page.get_by_role('dialog')).to_have_count(0)
    await page.goto(APP+'/app/baa')
    await expect(page.get_by_role('button',name='I Agree')).to_be_disabled()
    await page.locator('[data-tour="baa-text"]').evaluate('e=>{e.scrollTop=e.scrollHeight;e.dispatchEvent(new Event("scroll",{bubbles:true}))}')
    await page.get_by_label('Your full name',exact=False).fill(account['name'])
    await page.get_by_label('Title',exact=False).fill('Owner')
    await page.get_by_label('Practice address',exact=False).fill('1 Synthetic Way, Testville, NY 10001')
    await page.get_by_label('NPI or Tax ID',exact=False).fill('12-3456789')
    await page.get_by_label('Signature',exact=False).fill('/s/ '+account['name'])
    await page.get_by_role('checkbox',name=re.compile('I have read and agree')).check()
    await page.get_by_role('button',name='I Agree').click()
    await expect(page.get_by_text('Signed',exact=True).first).to_be_visible(timeout=30000)
    await page.goto(APP+'/app/upload')
    await expect(page.locator('input[type=file]')).to_be_enabled()
    with tempfile.TemporaryDirectory(prefix='synthetic-e2e-') as directory:
        subprocess.run(['python3',str(ROOT/'tools/generate_synthetic_data.py'),directory],check=True,stdout=subprocess.DEVNULL)
        for file in ['claims_837p.txt','remittance_835.txt','ar_aging.csv']:
            await page.locator('input[type=file]').set_input_files(str(Path(directory)/file))
            await expect(page.get_by_text(file,exact=False).first).to_be_visible(timeout=60000)
    await axe(page,'owner uploads',width)
    await page.goto(APP+'/app/onboarding?step=run')
    await expect(page.get_by_role('button',name='Run my audit',exact=True)).to_be_enabled()
    async with page.expect_response(lambda r:'/api/public/fn/start-audit' in r.url) as response:
        await page.get_by_role('button',name='Run my audit',exact=True).click()
    r=await response.value
    if not r.ok: raise AssertionError('Audit start failed')
    run=(await r.json())['run_id']
    await page.goto(APP+f'/app/audits/{run}/report')
    await expect(page.get_by_role('button',name='Download PDF',exact=True)).to_be_visible(timeout=180000)
    # Existing product opens print, not a file-download response. Exercise that path,
    # then save the rendered print layout as PDF. Do not pretend it is a download event.
    await page.evaluate('window.__printOpened=false;window.print=()=>{window.__printOpened=true}')
    await page.get_by_role('button',name='Download PDF',exact=True).click()
    await expect(page.get_by_role('dialog',name='Verify your identity')).to_be_visible()
    await page.get_by_label('Current password').fill(account['password'])
    await page.get_by_role('button',name='Verify and continue').click()
    await page.wait_for_function('window.__printOpened===true')
    copy=page.locator('.rcm-print-copy')
    text=await copy.inner_text()
    if re.search(r'Patient, Test \d{4}|ACCT\d{6}',text): raise AssertionError('Unmasked generator identifiers in print copy')
    await page.emulate_media(media='print')
    pdf=await page.pdf(format='Letter',print_background=True)
    if not pdf.startswith(b'%PDF'): raise AssertionError('PDF generation failed')
    (ARTIFACTS/f'masked-{width}.pdf').write_bytes(pdf)
    await page.emulate_media(media='screen')
    await page.goto(APP+'/app/support')
    await page.get_by_label('Subject',exact=False).fill(fixture['support_subject'])
    await page.get_by_label('Your question',exact=False).fill('Synthetic workflow question; no patient details.')
    await rpc_or_table(page,'support_tickets',lambda:page.get_by_role('button',name='Send question').click())
    await expect(page.get_by_text('Waiting for support',exact=True).first).to_be_visible()
    await check_layout(page)

async def rpc_or_table(page,table,action):
    async with page.expect_response(lambda r:'/rest/v1/'+table in r.url and r.request.method=='POST') as response: await action()
    if not (await response.value).ok: raise AssertionError('Write failed')

async def member(page,fixture,width):
    await login(page,fixture['member'])
    await page.goto(APP+'/app/upload')
    await expect(page.get_by_text(fixture['member_upload_name'],exact=False).first).to_be_visible()
    await expect(page.get_by_role('button',name='Remove file',exact=True)).to_have_count(0)
    # A real member token is obtained through this same-origin session, never service role.
    status=await page.evaluate('''async ({url,key,id,storageKey})=>{const s=JSON.parse(localStorage.getItem(storageKey));const r=await fetch(url+'/rest/v1/rpc/delete_file',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:JSON.stringify({p_file_id:id})});return r.status}''',{'url':BACKEND,'key':os.environ['TEST_PUBLISHABLE_KEY'],'id':fixture['member_upload_id'],'storageKey':CONFIG['storage_key']})
    if status not in [401,403]: raise AssertionError('Member deletion not denied')
    await axe(page,'member uploads',width)
    await check_layout(page)

async def coder(page,fixture,width):
    await login(page,fixture['coder'])
    await page.goto(APP+'/admin/qa')
    await expect(page.get_by_role('heading',name='QA queue',exact=True)).to_be_visible()
    await page.get_by_role('row').filter(has_text=fixture['qa_provider']).first.click()
    await expect(page).to_have_url(APP+'/admin/qa/'+fixture['encounter_id'])
    for decision in ['Accept (a)','Edit (e)','Reject (r)']:
        if decision=='Accept (a)':
            await rpc_result(page,'qa_decide',lambda:page.get_by_role('button',name=decision,exact=True).first.click())
        else:
            await page.get_by_role('button',name=decision,exact=True).first.click()
            await page.get_by_label('Reason',exact=False).fill('Synthetic coder review')
            if decision=='Edit (e)': await page.get_by_label('Supported code',exact=False).fill('99213')
            await rpc_result(page,'qa_decide',lambda:page.get_by_role('dialog').get_by_role('button',name='Save',exact=True).click())
        await expect(page.get_by_text(re.compile('Decision: '+decision.split()[0].lower())).first).to_be_visible()
    # A seeded incomplete encounter must prevent run release; read back no publication.
    await release_denied(page,fixture['locked_run_id'])
    await axe(page,'coder QA review',width)
    await check_layout(page)

async def release_denied(page,run):
    status=await page.evaluate('''async ({run,storageKey,url,key})=>{const s=JSON.parse(localStorage.getItem(storageKey));const headers={apikey:key,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'};const q=url+'/rest/v1/reports?select=id&run_id=eq.'+run+'&published_at=not.is.null';const before=await fetch(q,{headers});if(!before.ok)return {status:0,blocked:false};const prior=await before.json();if(prior.length)return {status:0,blocked:false};const r=await fetch('/api/public/fn/audit-action',{method:'POST',headers,body:JSON.stringify({action:'tier2_publish',run_id:run})});const body=await r.json();const after=await fetch(q,{headers});const rows=after.ok?await after.json():null;return {status:r.status,blocked:(!!body.error||!!body.hold_reason)&&rows!==null&&rows.length===0}}''',{'run':run,'storageKey':CONFIG['storage_key'],'url':BACKEND,'key':os.environ['TEST_PUBLISHABLE_KEY']})
    if not status['blocked']: raise AssertionError('Release lock did not deny publication with readback')

async def admin(page,fixture,width):
    await login(page,fixture['admin'])
    await page.goto(APP+'/admin/support')
    await page.get_by_text(fixture['support_subject'],exact=True).click()
    await page.get_by_label('Reply to the practice').fill('Synthetic support reply received.')
    await rpc_or_table(page,'support_messages',lambda:page.get_by_role('button',name='Send',exact=True).click())
    await page.goto(APP+'/admin/security')
    await expect(page.get_by_role('heading',name=re.compile('Security',re.I)).first).to_be_visible()
    await axe(page,'admin security',width)
    await page.goto(APP+'/admin/exclusions')
    await expect(page.get_by_text(fixture['exclusion_subject'],exact=False).first).to_be_visible()
    await release_denied(page,fixture['exclusion_run_id'])
    await page.get_by_placeholder('How did you verify?',exact=False).first.fill('Synthetic source comparison confirms match')
    await rpc_result(page,'admin_review_exclusion',lambda:page.get_by_role('button',name='Confirm match',exact=True).first.click())
    await release_denied(page,fixture['exclusion_run_id'])
    await check_layout(page)

async def support_readback(page,fixture,width):
    await login(page,fixture['new_owner'])
    await page.goto(APP+'/app/support')
    await expect(page.get_by_text('Support replied',exact=True).first).to_be_visible()
    await page.get_by_text(fixture['support_subject'],exact=True).click()
    await expect(page.get_by_text('Synthetic support reply received.',exact=True)).to_be_visible()
    await axe(page,'practice support reply',width)

async def sales(page,fixture,width):
    await login(page,fixture['sales'])
    await page.goto(APP+'/admin/orgs')
    await expect(page.get_by_text(fixture['sales_org_name'],exact=False).first).to_be_visible()
    for route in ['/admin/orgs/'+fixture['sales_org_id'],'/admin/qa','/app/upload','/app/audits/'+fixture['sales_run_id']+'/report']:
        await page.goto(APP+route)
        await page.wait_for_timeout(500)
        body=await page.locator('body').inner_text()
        if any(value in body for value in fixture['synthetic_phi_values']): raise AssertionError('Synthetic PHI visible to sales')
    await page.goto(APP+'/admin/orgs')
    await axe(page,'sales organizations',width)
    await check_layout(page)

async def main_pages(page,fixture,width):
    for role,paths in [
        ('member',['/app','/app/onboarding','/app/baa','/app/upload','/app/audits/'+fixture['sales_run_id']+'/report','/app/support','/app/settings']),
        ('coder',['/admin/qa']),
        ('admin',['/admin','/admin/orgs','/admin/support','/admin/security','/admin/exclusions','/admin/audit-log','/admin/users','/admin/engine-settings'])
    ]:
        context=await page.context.browser.new_context(viewport=page.viewport_size)
        await context.route('**/*',backend_safety)
        other=await context.new_page()
        try:
            await login(other,fixture[role])
            for path in paths:
                try:
                    await other.goto(APP+path)
                    await expect(other.get_by_role('heading').first).to_be_visible()
                    if '/login' in other.url or '/mfa' in other.url: raise AssertionError('Auth gate, not requested page')
                    await axe(other,role+': '+path,width)
                except Exception: RESULTS.append(('axe: '+role+': '+path,width,'FAIL','Requested authenticated page or axe unavailable.'))
        finally: await context.close()

async def backend_safety(route):
    from urllib.parse import urlparse
    host=urlparse(route.request.url).hostname or ''
    allowed=[urlparse(APP).hostname,urlparse(BACKEND).hostname]
    if host not in allowed and (host.endswith('.supabase.co') or any(s in host for s in ['resend','postmark','anthropic','openai'])):
        await route.abort()
    else: await route.continue_()

async def main():
    ARTIFACTS.mkdir(parents=True,exist_ok=True)
    async with async_playwright() as p:
        browser=await p.chromium.launch(headless=True)
        for width in [1280,390]:
            fixture=CONFIG[str(width)]
            context=await browser.new_context(viewport={'width':width,'height':1800 if width==1280 else 844})
            # Fail closed if the app tries to use any other hosted backend or email/AI provider.
            await context.route('**/*',backend_safety)
            page=await context.new_page()
            for name,path in [('home','/'),('signup','/signup'),('login','/login'),('security','/security'),('sample report','/sample-report/hearing')]:
                try:
                    await page.goto(APP+path)
                    await expect(page.get_by_role('heading').first).to_be_visible()
                    await axe(page,name,width)
                except Exception: RESULTS.append((f'axe: {name}',width,'FAIL','Page or axe execution failed; no sensitive output retained.'))
            for label,flow in [('Owner complete journey',owner),('Member deletion denied',member),('Coder QA and release lock',coder),('Admin support/security/exclusions',admin),('Practice support reply readback',support_readback),('Sales no PHI',sales),('Authenticated main-page accessibility coverage',main_pages)]:
                flow_context=await browser.new_context(viewport={'width':width,'height':1800 if width==1280 else 844})
                await flow_context.route('**/*',backend_safety)
                flow_page=await flow_context.new_page()
                try:
                    await flow(flow_page,fixture,width)
                    RESULTS.append((label,width,'PASS','Real UI actions with server response assertions.'))
                except Exception: RESULTS.append((label,width,'FAIL','Journey assertion failed; inspect locally. No credentials, DOM or provider errors retained.'))
                finally: await flow_context.close()
            await context.close()
        await browser.close()
    with REPORT.open('a') as report:
        report.write('\n## Playwright journeys and Accessibility Review (axe)\n\n| Test | Width | Result | Evidence |\n|---|---|---|---|\n')
        for label,width,status,detail in RESULTS: report.write(f'| {label} | {width}px | {status} | {detail} |\n')
        report.write('\nAxe cannot certify all accessibility; manual keyboard/screen-reader review remains necessary. Masked PDF uses the existing print path, not a download event.\n')
    print(f'Playwright results: {sum(x[2]=="PASS" for x in RESULTS)} PASS; {sum(x[2]=="FAIL" for x in RESULTS)} FAIL. Report updated.')
    if any(x[2]!='PASS' for x in RESULTS): raise SystemExit(1)

if __name__=='__main__': asyncio.run(main())