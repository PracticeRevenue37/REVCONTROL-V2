"""STAGING ONLY end-to-end journeys (PRD 16.3). python tools/staging_e2e.py

Practice owner: signup -> practice profile -> providers -> BAA -> upload synthetic files -> questionnaire
-> run -> report -> PDF; admin: QA accept / edit / reject; Audit Guide answers "What is my next step?".
The script creates its own synthetic owner (confirmed through the staging admin API, never via email) and a
synthetic admin with an authenticator it enrolls itself, then deletes both users and their practice at the end.
Refuses to run unless the target is clearly staging; never production.

Env: STAGING_APP_URL, STAGING_SUPABASE_URL, STAGING_SERVICE_ROLE_KEY. No credentials are printed.
"""
import asyncio, base64, hashlib, hmac, os, re, secrets, struct, subprocess, sys, tempfile, time
from pathlib import Path
from urllib.parse import urlparse
import requests
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
APP = os.environ.get('STAGING_APP_URL', '').rstrip('/')
BACKEND = os.environ.get('STAGING_SUPABASE_URL', '').rstrip('/')
SERVICE = os.environ.get('STAGING_SERVICE_ROLE_KEY', '')
RESULTS = []

def guard():
    if not (APP and BACKEND and SERVICE):
        print('E2E SKIPPED: staging secrets are not set.'); sys.exit(0)
    if urlparse(APP).hostname in ('rcm-audit.lovable.app', 'localhost', '127.0.0.1') or 'mcqibmwriatitztyacyd' in BACKEND \
       or '51e0241f-fb2f-410b-8ec9-c7580831a3bf' in APP:
        print('BLOCKED: production or the editor preview is never an E2E target.'); sys.exit(1)
    r = requests.get(f'{BACKEND}/rest/v1/engine_settings?key=eq.env.is_staging&select=value', headers=H(), timeout=30)
    if not r.ok or not r.json() or r.json()[0].get('value') is not True:
        print("BLOCKED: target backend is not marked staging (engine_settings 'env.is_staging' = true)."); sys.exit(1)

H = lambda: {'apikey': SERVICE, 'Authorization': f'Bearer {SERVICE}', 'Content-Type': 'application/json'}
def admin_api(method, path, **kw):
    r = requests.request(method, f'{BACKEND}{path}', headers=H(), timeout=60, **kw)
    if not r.ok: raise AssertionError(f'staging admin API {path.split("?")[0]} -> {r.status_code}')
    return r.json() if r.text else None

def totp(secret):
    key = base64.b32decode(secret.upper() + '=' * (-len(secret) % 8))
    d = hmac.new(key, struct.pack('>Q', int(time.time()) // 30), hashlib.sha1).digest()
    o = d[-1] & 15
    return str((struct.unpack('>I', d[o:o + 4])[0] & 0x7fffffff) % 1000000).zfill(6)

def step(name):
    def wrap(fn):
        async def run(*a):
            try:
                await fn(*a); RESULTS.append((name, 'passed', ''))
            except Exception as e:  # message only: never page DOM or credentials
                RESULTS.append((name, 'FAILED', type(e).__name__ + ': ' + str(e).splitlines()[0][:160])); raise
        return run
    return wrap

async def login(page, email, password, secret=None):
    await page.goto(APP + '/login')
    await page.get_by_label('Email', exact=True).fill(email)
    await page.get_by_label('Password', exact=True).fill(password)
    await page.get_by_role('button', name='Log in', exact=True).click()
    if secret:
        await page.get_by_label('6-digit code', exact=False).fill(totp(secret))
        await page.get_by_role('button', name=re.compile('Verify|Continue')).last.click()
    await expect(page.get_by_role('main')).to_be_visible(timeout=30000)

async def main():
    guard()
    tag = secrets.token_hex(4)
    owner = {'email': f'e2e-owner-{tag}@example.test', 'password': 'E2e!' + secrets.token_urlsafe(18)}
    staff = {'email': f'e2e-admin-{tag}@example.test', 'password': 'E2e!' + secrets.token_urlsafe(18)}
    created = []
    state = {}
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await (await browser.new_context(viewport={'width': 1280, 'height': 1800})).new_page()

            @step('Signup (staging-confirmed)')
            async def signup():
                await page.goto(APP + '/signup')
                for label, v in [('Your name', 'E2E Synthetic Owner'), ('Work email', owner['email']), ('Phone', '5550100100'),
                                 ('Practice name', f'E2E Synthetic Practice {tag} (TEST)'), ('Create a password', owner['password'])]:
                    await page.get_by_label(label, exact=False).fill(v)
                await page.get_by_label('Specialty', exact=False).select_option('Dermatology')
                await page.get_by_role('checkbox', name=re.compile('I agree to the')).check()
                await page.get_by_role('button', name='Start my free audit').click()
                await expect(page.get_by_text('Check your email', exact=True)).to_be_visible(timeout=30000)
                users = admin_api('GET', f'/auth/v1/admin/users?per_page=200')['users']
                uid = next(u['id'] for u in users if u['email'] == owner['email'])
                created.append(uid)
                admin_api('PUT', f'/auth/v1/admin/users/{uid}', json={'email_confirm': True})
                await login(page, owner['email'], owner['password'])
            await signup()

            @step('Practice profile, providers and BAA')
            async def onboarding():
                await page.goto(APP + '/app/onboarding?step=profile')
                await page.get_by_label('Group NPI', exact=False).fill('1245319599')
                await page.get_by_label('Tax ID (last 4 digits)', exact=False).fill('1234')
                await page.get_by_role('button', name='Save profile').click()
                await page.goto(APP + '/app/onboarding?step=providers')
                await page.get_by_role('button', name='Add provider', exact=True).click()
                await page.get_by_label('Full name', exact=False).fill('Dr Alice Smith')
                await page.get_by_label('Individual NPI', exact=False).fill('1003000126')
                await page.get_by_role('button', name='Save', exact=True).click()
                await expect(page.get_by_role('dialog')).to_have_count(0)
                await page.goto(APP + '/app/baa')
                await page.get_by_label('Your full name', exact=False).fill('E2E Synthetic Owner')
                await page.get_by_label('Title', exact=False).fill('Owner')
                await page.get_by_role('checkbox', name=re.compile('I have authority')).check()
                await page.get_by_role('button', name='Sign agreement').click()
                await page.wait_for_url(re.compile('/app/'), timeout=30000)
            await onboarding()

            @step('Upload synthetic files')
            async def upload():
                await page.goto(APP + '/app/upload')
                with tempfile.TemporaryDirectory(prefix='e2e-synthetic-') as d:
                    subprocess.run(['python3', str(ROOT / 'tools/generate_synthetic_data.py'), d], check=True, stdout=subprocess.DEVNULL)
                    for f in ['claims_837p.txt', 'remittance_835.txt', 'ar_aging.csv', 'fee_schedule_bluecross.csv']:
                        await page.locator('input[type=file]').first.set_input_files(str(Path(d) / f))
                        await expect(page.get_by_text(f, exact=False).first).to_be_visible(timeout=120000)
            await upload()

            @step('Questionnaire')
            async def questionnaire():
                await page.goto(APP + '/app/onboarding?step=questionnaire')
                radios = page.locator('input[type=radio]')
                await expect(radios.first).to_be_visible(timeout=30000)
                names = set(await radios.evaluate_all('els => els.map(e => e.name)'))
                for n in names: await page.locator(f'input[type=radio][name="{n}"]').first.check()
                await page.get_by_role('button', name='Save answers').click()
            await questionnaire()

            @step('Run audit, report and PDF')
            async def run_report():
                await page.goto(APP + '/app/onboarding?step=run')
                async with page.expect_response(lambda r: '/api/public/fn/start-audit' in r.url) as resp:
                    await page.get_by_role('button', name='Run my audit', exact=True).click()
                r = await resp.value
                if not r.ok: raise AssertionError(f'start-audit HTTP {r.status}')
                state['run'] = (await r.json())['run_id']
                await page.goto(APP + f'/app/audits/{state["run"]}')
                await expect(page.get_by_text(re.compile('Data quality', re.I)).first).to_be_visible(timeout=60000)
            await run_report()

            @step('Audit Guide answers "What is my next step?"')
            async def guide():
                await page.get_by_role('button', name='Audit Guide (help)').click()
                box = page.get_by_role('textbox').last
                await box.fill('What is my next step?')
                await page.get_by_role('button', name='Submit').last.click()
                await expect(page.locator('[data-role=assistant], .is-assistant').last).to_contain_text(re.compile(r'\w{4,}'), timeout=90000)
            await guide()

            # Staff: synthetic admin with an authenticator enrolled through the staging admin API.
            @step('Admin QA accept / edit / reject')
            async def qa():
                u = admin_api('POST', '/auth/v1/admin/users', json={'email': staff['email'], 'password': staff['password'], 'email_confirm': True,
                                                                    'user_metadata': {'full_name': 'E2E Synthetic Admin'}})
                created.append(u['id'])
                admin_api('POST', '/rest/v1/rpc/staging_make_test_staff', json={'p_user': u['id'], 'p_role': 'admin'})
                ctx = await browser.new_context(viewport={'width': 1280, 'height': 1800}); sp = await ctx.new_page()
                await sp.goto(APP + '/login')
                await sp.get_by_label('Email', exact=True).fill(staff['email'])
                await sp.get_by_label('Password', exact=True).fill(staff['password'])
                await sp.get_by_role('button', name='Log in', exact=True).click()
                secret_text = await sp.get_by_text(re.compile(r'^[A-Z2-7]{16,}$')).first.inner_text(timeout=30000)
                await sp.get_by_label('6-digit code', exact=False).fill(totp(secret_text.strip()))
                await sp.get_by_role('button', name=re.compile('Verify|Continue|Turn on')).last.click()
                await sp.goto(APP + '/admin/qa')
                await expect(sp.get_by_role('heading', name='QA queue', exact=True)).to_be_visible(timeout=30000)
                rows = sp.get_by_role('row').filter(has_text=re.compile('E2E Synthetic Practice'))
                for decision in ['Accept (a)', 'Edit (e)', 'Reject (r)']:
                    await rows.first.click()
                    await sp.get_by_role('button', name=decision, exact=True).first.click()
                    if decision != 'Accept (a)':
                        await sp.get_by_label('Reason', exact=False).fill('Synthetic E2E review')
                        if decision == 'Edit (e)': await sp.get_by_label('Supported code', exact=False).fill('99213')
                        await sp.get_by_role('dialog').get_by_role('button', name='Save', exact=True).click()
                await ctx.close()
            await qa()

            @step('Report PDF download')
            async def pdf():
                await page.goto(APP + f'/app/audits/{state["run"]}/report')
                await expect(page.get_by_role('button', name='Download PDF', exact=True)).to_be_visible(timeout=600000)
                await page.evaluate('window.__printOpened=false;window.print=()=>{window.__printOpened=true}')
                await page.get_by_role('button', name='Download PDF', exact=True).click()
                await page.get_by_label('Current password').fill(owner['password'])
                await page.get_by_role('button', name='Verify and continue').click()
                await page.wait_for_function('window.__printOpened===true', timeout=30000)
            await pdf()
            await browser.close()
    finally:
        for uid in created:
            try: admin_api('DELETE', f'/auth/v1/admin/users/{uid}')
            except Exception:
                # Signed BAA rows keep the profile; soft-delete removes the sign-in and anonymizes the account instead.
                try: admin_api('DELETE', f'/auth/v1/admin/users/{uid}', json={'should_soft_delete': True})
                except Exception: RESULTS.append(('Cleanup', 'FAILED', 'could not delete a synthetic test user; delete it on staging'))
        report = '\n'.join(f'| {n} | {r} | {d} |' for n, r, d in RESULTS)
        summary = os.environ.get('GITHUB_STEP_SUMMARY')
        if summary: Path(summary).open('a').write('| E2E step | Result | Detail |\n|---|---|---|\n' + report + '\n')
        print(report)
    if any(r == 'FAILED' for _, r, _ in RESULTS): sys.exit(1)

asyncio.run(main())
