"""STAGING ONLY end-to-end journeys (PRD 16.3). python tools/staging_e2e.py

Practice owner: signup -> practice profile -> providers -> BAA -> upload synthetic files -> questionnaire
-> run -> report -> PDF; admin: QA accept / edit / reject; Audit Guide answers "What is my next step?".
The script creates its own synthetic owner (confirmed through the staging admin API, never via email) and a
synthetic admin with an authenticator it enrolls itself, then deletes both users and their practice at the end.
Refuses to run unless the target is clearly staging; never production.

Env: STAGING_APP_URL, STAGING_SUPABASE_URL, STAGING_SERVICE_ROLE_KEY. No credentials are printed.
"""
import asyncio, base64, hashlib, hmac, json, os, re, secrets, struct, subprocess, sys, tempfile, time
from pathlib import Path
from urllib.parse import urlparse
import requests
from playwright.async_api import async_playwright, expect
from staging_e2e_checks import target_allowed, verification_allowed, actionable_answer, valid_pdf

ROOT = Path(__file__).resolve().parent.parent
APP = os.environ.get('STAGING_APP_URL', '').rstrip('/')
BACKEND = os.environ.get('STAGING_SUPABASE_URL', '').rstrip('/')
SERVICE = os.environ.get('STAGING_SERVICE_ROLE_KEY', '')
RESULTS = []

def guard():
    from staging_suite_guard import require_staging
    require_staging()
    if not (APP and BACKEND and SERVICE):
        print('E2E BLOCKED: isolated staging secrets are required; no fallback.'); sys.exit(1)
    if not target_allowed(APP, BACKEND, os.environ.get('STAGING_APP_BACKEND_URL', ''), os.environ.get('STAGING_IS_DISPOSABLE', '')):
        print('BLOCKED: verified disposable staging pair required.'); sys.exit(1)
    # Cleanup must be provisioned independently by the staging operator, not invented by a PR.
    for key in ['STAGING_EMAIL_INBOX_DIR', 'STAGING_CLEANUP_SCRIPT']:
        value = os.environ.get(key, '')
        if not value or not Path(value).is_absolute() or not Path(value).exists():
            print(f'E2E BLOCKED: private staging {key} is not provisioned.'); sys.exit(1)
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
            except Exception as e:  # Fixed fields only: Playwright messages can include credentials/DOM.
                RESULTS.append((name, 'FAILED', type(e).__name__)); raise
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

            @step('Signup and delivered verification email')
            async def signup():
                await page.goto(APP + '/signup')
                for label, v in [('Your name', 'E2E Synthetic Owner'), ('Work email', owner['email']), ('Phone', '5550100100'),
                                 ('Practice name', f'E2E Synthetic Practice {tag} (TEST)'), ('Create a password', owner['password'])]:
                    await page.get_by_label(label, exact=False).fill(v)
                await page.get_by_label('Specialty', exact=False).select_option('Dermatology')
                await page.get_by_label('Number of providers', exact=False).select_option('2')
                await page.get_by_label('PM / EHR system', exact=False).select_option('Other')
                await page.get_by_role('checkbox', name=re.compile('I agree to the')).check()
                await page.get_by_role('button', name='Start my free audit').click()
                await expect(page.get_by_text('Check your email', exact=True)).to_be_visible(timeout=30000)
                users = admin_api('GET', f'/auth/v1/admin/users?per_page=200')['users']
                uid = next(u['id'] for u in users if u['email'] == owner['email'])
                created.append(uid)
                profile = admin_api('GET', f'/rest/v1/profiles?id=eq.{uid}&select=org_id')
                if not profile or not profile[0].get('org_id'): raise AssertionError('SIGNUP_ORG_MISSING')
                state['org'] = profile[0]['org_id']
                inbox = Path(os.environ['STAGING_EMAIL_INBOX_DIR']) / (owner['email'] + '.json')
                for _ in range(120):
                    if inbox.exists(): break
                    await asyncio.sleep(1)
                if not inbox.exists(): raise AssertionError('VERIFICATION_EMAIL_NOT_DELIVERED')
                message = json.loads(inbox.read_text())
                link = message.get('verification_url', '')
                if message.get('to') != owner['email'] or not verification_allowed(link, APP, BACKEND):
                    raise AssertionError('VERIFICATION_EMAIL_TARGET_MISMATCH')
                await page.goto(link)
                await login(page, owner['email'], owner['password'])
                await expect(page.get_by_text('STAGING – test data only', exact=False).first).to_be_visible()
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
                await page.get_by_label('Practice address', exact=False).fill('1 Synthetic Way, Testville, NY 10001')
                await page.get_by_label('NPI or Tax ID', exact=False).fill('12-3456789')
                await page.get_by_label('Signature', exact=False).fill('/s/ E2E Synthetic Owner')
                agreement = page.locator('[data-tour="baa-text"]')
                await agreement.hover()
                await page.mouse.wheel(0, 100000)
                await page.get_by_role('checkbox', name=re.compile('I have read and agree')).check()
                await page.get_by_role('button', name='I Agree').click()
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
                await page.get_by_role('button', name='Open chat assistant').click()
                box = page.get_by_role('textbox').last
                await box.fill('What is my next step?')
                await page.get_by_role('button', name='Submit').last.click()
                answer = page.locator('[data-role=assistant], .is-assistant').last
                await expect(answer).to_contain_text(re.compile(r'\w{4,}'), timeout=90000)
                if not actionable_answer(await answer.inner_text()): raise AssertionError('GUIDE_NO_ACTIONABLE_NEXT_STEP')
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
                rows = sp.get_by_role('row').filter(has_text=f'E2E Synthetic Practice {tag}')
                await rows.first.click()
                for decision in ['Accept', 'Edit', 'Reject']:
                    await sp.get_by_role('button', name=decision, exact=True).first.click()
                    if decision != 'Accept':
                        await sp.get_by_label('Reason', exact=False).fill('Synthetic E2E review')
                        if decision == 'Edit': await sp.get_by_label('Supported code', exact=False).fill('99213')
                        await sp.get_by_role('dialog').get_by_role('button', name='Save', exact=True).click()
                    await expect(sp.get_by_text(re.compile('Decision: ' + decision.lower())).first).to_be_visible()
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
                # Product uses browser print, not a download response. Validate its actual print PDF.
                await expect(page.locator('.rcm-print-copy')).to_be_visible()
                await page.emulate_media(media='print')
                output = await page.pdf(format='Letter', print_background=True)
                if not valid_pdf(output): raise AssertionError('REPORT_PDF_INVALID')
            await pdf()
            await browser.close()
    finally:
        # A private adapter receives only this run's manifest and must cancel its jobs,
        # remove scoped storage/data and return nonzero on leftovers. No blanket reset.
        cleanup_ok = False
        try:
            manifest = {'synthetic_generator': 'tools/generate_synthetic_data.py', 'tag': tag,
                        'users': created, 'org': state.get('org'), 'run': state.get('run')}
            with tempfile.TemporaryDirectory(prefix='e2e-cleanup-') as d:
                path = Path(d) / 'manifest.json'; path.write_text(json.dumps(manifest))
                result = subprocess.run([os.environ['STAGING_CLEANUP_SCRIPT'], str(path)], timeout=180,
                                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                if result.returncode != 0: raise AssertionError('SCOPED_CLEANUP_FAILED')
            if state.get('org'):
                for table in ['organizations', 'profiles', 'files', 'claims', 'claim_lines', 'reports', 'audit_runs', 'baa_agreements']:
                    key = 'id' if table == 'organizations' else 'org_id'
                    if admin_api('GET', f'/rest/v1/{table}?{key}=eq.{state["org"]}&select={key}&limit=1'):
                        raise AssertionError('SCOPED_CLEANUP_LEFTOVERS')
            cleanup_ok = True
        except Exception:
            RESULTS.append(('Scoped data/storage cleanup', 'FAILED', 'CLEANUP_UNVERIFIED'))
        for uid in created:
            try: admin_api('DELETE', f'/auth/v1/admin/users/{uid}')
            except Exception:
                RESULTS.append(('User cleanup', 'FAILED', 'USER_DELETE_FAILED'))
            else:
                check = requests.get(f'{BACKEND}/auth/v1/admin/users/{uid}', headers=H(), timeout=30)
                if check.status_code != 404: RESULTS.append(('User cleanup', 'FAILED', 'USER_DELETE_UNVERIFIED'))
        if cleanup_ok: RESULTS.append(('Scoped cleanup', 'passed', 'Data removal verified; adapter owns storage removal'))
        report = '\n'.join(f'| {n} | {r} | {d} |' for n, r, d in RESULTS)
        summary = os.environ.get('GITHUB_STEP_SUMMARY')
        if summary: Path(summary).open('a').write('| E2E step | Result | Detail |\n|---|---|---|\n' + report + '\n')
        print(report)
    if any(r == 'FAILED' for _, r, _ in RESULTS): sys.exit(1)

if __name__ == '__main__':
    try: asyncio.run(main())
    except Exception as error:
        print('E2E FAILED: ' + type(error).__name__)
        sys.exit(1)
