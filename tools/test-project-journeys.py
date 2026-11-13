"""PRD section 5 A/B/C. Real staged UI; no live fallback or fabricated success."""
import asyncio
import base64
import csv
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import tempfile
import time
from urllib.parse import urlparse
import requests
from playwright.async_api import async_playwright, expect
from staging_suite_guard import targets, require_staging

ROOT = Path(__file__).resolve().parent.parent


def otp(secret):
    key = base64.b32decode(secret.upper() + '=' * (-len(secret) % 8))
    digest = hmac.new(key, struct.pack('>Q', int(time.time()) // 30), hashlib.sha1).digest()
    offset = digest[-1] & 15
    return str((struct.unpack('>I', digest[offset:offset+4])[0] & 0x7fffffff) % 1000000).zfill(6)


def validate_config(config):
    if config.get('synthetic_generator') != 'tools/generate_synthetic_data.py':
        raise ValueError('BLOCKED: generator-only fixtures required')
    for name in ('new_owner','coder','admin'):
        actor = config.get(name, {})
        if not actor.get('email') or not actor.get('password'):
            raise ValueError('BLOCKED: synthetic account missing')
        if name != 'new_owner' and not actor.get('totp_secret'):
            raise ValueError('BLOCKED: genuine enrolled staff authenticator required')
    for field in ('run_tag','storage_key','email_inbox_dir','cleanup_script','outbound_evidence_file','booking_url','qa_fixture_file'):
        if not config.get(field):
            raise ValueError('BLOCKED: isolation or QA fixture prerequisite missing')
    allowed = config.get('email_allowlist', [])
    if not allowed or any(config[n]['email'].lower() not in [e.lower() for e in allowed] for n in ('new_owner','coder','admin')):
        raise ValueError('BLOCKED: every test account must be allowlisted')
    for field in ('email_inbox_dir','cleanup_script','outbound_evidence_file','qa_fixture_file'):
        path = Path(config[field])
        if not path.is_absolute() or path.is_relative_to(ROOT):
            raise ValueError('BLOCKED: sensitive fixtures and cleanup must be outside checkout')


async def main():
    require_staging()
    app, backend = targets()
    fixture_path = os.environ.get('TEST_JOURNEY_FIXTURES')
    if not fixture_path:
        raise ValueError('BLOCKED: TEST_JOURNEY_FIXTURES required')
    config = json.loads(Path(fixture_path).read_text())
    validate_config(config)
    service = os.environ.get('TEST_SUPABASE_SERVICE_KEY')
    key = os.environ.get('TEST_PUBLISHABLE_KEY')
    if not service or not key:
        raise ValueError('BLOCKED: separate staging keys required')
    headers = {'apikey': service, 'Authorization': 'Bearer ' + service}
    # Read only from the independently guarded staging pair. Never change settings as a fallback.
    settings = requests.get(backend + '/rest/v1/engine_settings?select=key,value&key=in.(env.is_staging,uploads.accept_real)', headers=headers, timeout=30)
    values = {r['key']: r['value'] for r in settings.json()} if settings.ok else {}
    if values.get('env.is_staging') is not True or values.get('uploads.accept_real') is not False:
        raise ValueError('BLOCKED: verified staging marker and real uploads OFF required')
    cleanup = Path(config['cleanup_script'])
    if not cleanup.exists() or not os.access(cleanup, os.X_OK):
        raise ValueError('BLOCKED: independently provisioned scoped cleanup required')
    booking = urlparse(config['booking_url'])
    if booking.scheme != 'https' or booking.hostname != urlparse(app).hostname:
        raise ValueError('BLOCKED: booking must be a test-only same-origin destination')
    results = []
    state = {'synthetic_generator': config['synthetic_generator'], 'run_tag': config['run_tag'], 'run_ids': [],
             'created_owner_email': config['new_owner']['email']}
    started_at = time.time()

    async def network(route):
        host = urlparse(route.request.url).hostname or ''
        allowed = {urlparse(app).hostname, urlparse(backend).hostname, 'challenges.cloudflare.com'}
        if host not in allowed:
            await route.abort()
        else:
            await route.continue_()

    async def user_rpc(page, name, args=None):
        result = await page.evaluate("""async ({backend,key,storageKey,name,args})=>{
         const s=JSON.parse(localStorage.getItem(storageKey)||'null'); if(!s?.access_token)return {ok:false};
         const r=await fetch(backend+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:JSON.stringify(args||{})});
         return {ok:r.ok,status:r.status,data:await r.json()};
        }""", {'backend':backend,'key':key,'storageKey':config['storage_key'],'name':name,'args':args})
        if not result['ok']:
            raise AssertionError('USER_RPC_REFUSED')
        return result['data']

    async def action(page, suffix, callback):
        async with page.expect_response(lambda r: suffix in r.url and r.request.method == 'POST', timeout=60000) as response:
            await callback()
        result = await response.value
        if not result.ok:
            raise AssertionError('UI_OPERATION_REFUSED')
        data = await result.json()
        if isinstance(data, dict) and data.get('error'):
            raise AssertionError('UI_OPERATION_FAILED')
        return data

    async def login(page, actor):
        await page.goto(app + '/login')
        await page.get_by_label('Email', exact=True).fill(actor['email'])
        await page.get_by_label('Password', exact=True).fill(actor['password'])
        await page.get_by_role('button', name='Log in', exact=True).click()
        if actor.get('totp_secret'):
            await page.get_by_label('6-digit code', exact=False).fill(otp(actor['totp_secret']))
            await page.get_by_role('button', name=re.compile('Verify|Continue')).last.click()
        await page.wait_for_url(re.compile('/app|/admin'), timeout=60000)
        await expect(page.get_by_role('main')).to_be_visible()

    async def finding_decision(page, finding, decision, reason=None):
        # Use the nearest actual repeated finding, not an index guessed from AI order.
        title = page.get_by_role('button', name=finding['title'], exact=True)
        await title.click()
        card = title.locator('..').locator('..').locator('..')
        if decision == 'accept':
            await action(page, '/rpc/qa_record_decision', lambda: card.get_by_role('button', name='Accept', exact=True).click())
        else:
            await card.get_by_role('button', name=decision.title(), exact=True).click()
            dialog = page.get_by_role('dialog')
            await dialog.get_by_label('Reason', exact=False).fill(reason or 'Synthetic review reason')
            if decision == 'edit':
                await dialog.get_by_label('Supported code', exact=False).fill(finding['supported'])
            await action(page, '/rpc/qa_record_decision', lambda: dialog.get_by_role('button', name='Save', exact=True).click())
        readback = await user_rpc(page, 'qa_encounter', {'p_encounter': finding['encounter_id']})
        saved = next(f for f in readback['findings'] if f['id'] == finding['id'])
        if not any(q['decision'] == decision and (not reason or q['reason'] == reason) for q in saved['decisions']):
            raise AssertionError('QA_DECISION_NOT_PERSISTED')

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width':1280,'height':1800})
        await context.route('**/*', network)
        page = await context.new_page()
        try:
            # A: signup uses an actually delivered verification message, not auto-confirm.
            owner = config['new_owner']
            await page.goto(app + '/signup')
            for label, value in [('Your name',owner['name']),('Work email',owner['email']),('Phone',owner['phone']),('Practice name',owner['practice']),('Create a password',owner['password'])]:
                await page.get_by_label(label, exact=False).fill(value)
            for label, value in [('Specialty','Dermatology'),('Number of providers','2'),('PM / EHR system','Other')]:
                await page.get_by_label(label, exact=False).select_option(value)
            await page.get_by_role('checkbox', name=re.compile('I agree to the')).check()
            await page.get_by_role('button', name='Start my free audit').click()
            await expect(page.get_by_text('Check your email', exact=True)).to_be_visible(timeout=60000)
            inbox = Path(config['email_inbox_dir']) / (owner['email'] + '.json')
            deadline = time.monotonic() + 120
            while not inbox.exists() and time.monotonic() < deadline:
                await asyncio.sleep(1)
            message = json.loads(inbox.read_text())
            link = message['verification_url']
            if message['to'] != owner['email'] or urlparse(link).scheme != 'https' or urlparse(link).netloc not in (urlparse(app).netloc,urlparse(backend).netloc):
                raise AssertionError('VERIFICATION_TARGET_MISMATCH')
            await page.goto(link)
            await login(page, owner)
            ctx = await user_rpc(page, 'my_context')
            state.update({'org_id':ctx['org_id'],'owner_id':ctx['user_id']})
            await page.goto(app + '/app/onboarding?step=profile')
            await page.get_by_label('Group NPI', exact=False).fill('1245319599')
            await page.get_by_label('Tax ID (last 4 digits)', exact=False).fill('1234')
            await action(page,'/rpc/update_practice_profile',lambda:page.get_by_role('button',name='Save profile').click())
            await page.goto(app + '/app/onboarding?step=locations')
            await page.get_by_role('button',name='Add location',exact=True).click()
            for label,value in [('Location name','Synthetic Clinic'),('Street address','1 Synthetic Way'),('City','Testville'),('State','NY'),('ZIP','10001')]:
                await page.get_by_label(label,exact=False).fill(value)
            await action(page,'/rest/v1/locations',lambda:page.get_by_role('dialog').get_by_role('button',name='Save',exact=True).click())
            await page.goto(app + '/app/onboarding?step=providers')
            for provider in config['providers']:
                await page.get_by_role('button',name='Add provider',exact=True).click()
                await page.get_by_label('Full name',exact=False).fill(provider['name'])
                await page.get_by_label('Individual NPI',exact=False).fill(provider['npi'])
                await action(page,'/rest/v1/providers',lambda:page.get_by_role('dialog').get_by_role('button',name='Save',exact=True).click())
            await page.goto(app + '/app/baa')
            for label,value in [('Practice legal name',owner['practice']),('Your full name',owner['name']),('Title','Owner'),('Practice address','1 Synthetic Way, Testville, NY 10001'),('NPI or Tax ID','12-3456789'),('Signature','/s/ '+owner['name'])]:
                await page.get_by_label(label,exact=False).fill(value)
            await page.locator('[data-tour="baa-text"]').evaluate('e=>{e.scrollTop=e.scrollHeight;e.dispatchEvent(new Event("scroll"))}')
            await page.get_by_role('checkbox',name=re.compile('I have read and agree')).check()
            await action(page,'/fn/baa-download',lambda:page.get_by_role('button',name='I Agree',exact=True).click())
            if not await user_rpc(page,'has_signed_baa'):
                raise AssertionError('CURRENT_BAA_MISSING')
            with tempfile.TemporaryDirectory(prefix='staging-journey-') as directory:
                subprocess.run(['python3',str(ROOT/'tools/generate_synthetic_data.py'),directory],check=True,stdout=subprocess.DEVNULL)
                # Change only header labels in a copy to force real mapping; billing rows stay generated.
                charge_path = Path(directory)/'charge_detail.csv'
                with charge_path.open(newline='') as stream:
                    charge_rows = list(csv.reader(stream))
                original_headers = charge_rows[0]
                charge_rows[0] = [f'Synthetic column {i+1}' for i in range(len(original_headers))]
                with charge_path.open('w',newline='') as stream:
                    csv.writer(stream).writerows(charge_rows)
                await page.goto(app + '/app/upload')
                for filename in ('remittance_835.txt','charge_detail.csv','ar_aging.csv'):
                    await page.locator('input[type=file]').first.set_input_files(str(Path(directory)/filename))
                    await expect(page.get_by_text(filename,exact=False).first).to_be_visible(timeout=120000)
                # Require a deliberately unmapped synthetic charge fixture; do not silently skip mapping.
                mapping = page.get_by_role('link',name=re.compile('Map|Confirm columns')).first
                await expect(mapping).to_be_visible(timeout=120000)
                await mapping.click()
                await page.get_by_label('Report type',exact=True).select_option('charge_detail')
                fields = ['claim_number','line_no','patient_account','patient_name','dos','rendering_npi','provider_name','payer','pos','cpt','modifiers','units','icd10','charge','claim_created']
                for i,field in enumerate(fields):
                    control = page.get_by_label(f'Map column {i+1}: Synthetic column {i+1}',exact=True)
                    if await control.locator(f'option[value="{field}"]').count():
                        await control.select_option(field)
                await action(page,'/rpc/save_column_mapping',lambda:page.get_by_role('button',name='Save mapping and read the file',exact=True).click())
                await page.goto(app + '/app/onboarding?step=questionnaire')
                for name in await page.locator('input[type=radio]').evaluate_all('els=>Array.from(new Set(els.map(e=>e.name)))'):
                    await page.locator(f'input[type=radio][name="{name}"]').first.check()
                await action(page,'/rpc/submit_questionnaire',lambda:page.get_by_role('button',name='Save answers',exact=True).click())
                await page.goto(app + '/app/onboarding?step=run')
                run = await action(page,'/fn/start-audit',lambda:page.get_by_role('button',name='Run my audit',exact=True).click())
                tier1 = run['run_id']; state['run_ids'].append(tier1)
                await page.goto(app + f'/app/audits/{tier1}/report')
                await expect(page.get_by_role('button',name='Download PDF',exact=True)).to_be_visible(timeout=1800000)
                report = await user_rpc(page,'report_for_viewer',{'p_run':tier1})
                if not report.get('published_at'):
                    raise AssertionError('TIER1_NOT_PUBLISHED')
                await page.evaluate('window.__testPrinted=false;window.print=()=>window.__testPrinted=true')
                await page.get_by_role('button',name='Download PDF',exact=True).click()
                await page.get_by_label('Current password').fill(owner['password'])
                await page.get_by_role('button',name='Verify and continue').click()
                await page.wait_for_function('window.__testPrinted===true')
                await page.emulate_media(media='print')
                pdf = await page.pdf(format='Letter',print_background=True)
                if not pdf.startswith(b'%PDF-') or b'%%EOF' not in pdf[-1024:]:
                    raise AssertionError('PDF_INVALID')
                await page.emulate_media(media='screen')
                await page.get_by_role('button',name='Book a review call',exact=True).click()
                booking_frame = page.locator('iframe[title="Booking"]')
                await expect(booking_frame).to_be_visible()
                if urlparse(await booking_frame.get_attribute('src')).netloc != urlparse(config['booking_url']).netloc:
                    raise AssertionError('BOOKING_NOT_TEST_DESTINATION')
                await page.get_by_role('dialog').get_by_role('button',name='Close',exact=False).click()
                results.append({'journey':'A','status':'PASS'})
                # B: request through the report, sample size and actual AI completion.
                tier2 = await action(page,'/rpc/request_tier2',lambda:page.get_by_role('button',name=config['tier2_request_button'],exact=True).click())
                state['run_ids'].append(tier2)
                await page.goto(app + f'/app/audits/{tier2}/sample')
                sample = await action(page,'/fn/tier2',lambda:page.get_by_role('button',name='Refresh chart review progress',exact=True).click())
                if len(sample['encounters']) != 20:
                    raise AssertionError('SAMPLE_NOT_20')
                await page.locator('input[type=file][multiple]').set_input_files(str(Path(directory)/'chart_notes.zip'))
                # Explicitly mark one note unavailable to exercise this alternative.
                unavailable = page.get_by_role('button',name='Not available',exact=True).first
                await expect(unavailable).to_be_visible()
                await action(page,'/rpc/mark_note_unavailable',lambda:unavailable.click())
                await expect(page.get_by_role('button',name='Start chart review',exact=True)).to_be_enabled(timeout=120000)
                await action(page,'/fn/chart-review',lambda:page.get_by_role('button',name='Start chart review',exact=True).click())
                deadline = time.monotonic() + 3600
                while time.monotonic() < deadline:
                    sample = await action(page,'/fn/tier2',lambda:page.get_by_role('button',name='Refresh chart review progress',exact=True).click())
                    if all(e['review_status'] in ('ai_done','ai_failed','qa_done') for e in sample['encounters']):
                        break
                    await asyncio.sleep(15)
                else:
                    raise AssertionError('CHART_REVIEW_TIMEOUT')
                # An independently provisioned fixture adapter must bind C fixtures to this synthetic run.
                qa = json.loads(Path(config['qa_fixture_file']).read_text())
                if qa.get('run_id') != tier2 or qa.get('synthetic_generator') != config['synthetic_generator']:
                    raise AssertionError('BLOCKED_QA_FIXTURE_BINDING')
                coder_context = await browser.new_context(viewport={'width':1280,'height':1800})
                admin_context = await browser.new_context(viewport={'width':1280,'height':1800})
                await coder_context.route('**/*',network); await admin_context.route('**/*',network)
                cp = await coder_context.new_page(); ap = await admin_context.new_page()
                await login(cp,config['coder']); await login(ap,config['admin'])
                before = await user_rpc(ap,'qa_agreement_stats')
                await cp.goto(app + '/admin/qa')
                await expect(cp.get_by_role('heading',name='QA queue',exact=True)).to_be_visible()
                for decision in ('accept','edit','reject'):
                    finding = qa[decision]
                    await cp.goto(app + '/admin/qa/' + finding['encounter_id'])
                    await expect(cp.locator('[data-tour="qa-findings"]')).to_be_visible()
                    await expect(cp.locator('[data-tour="qa-note"] mark').first).to_be_visible()
                    await finding_decision(cp,finding,decision,None if decision=='accept' else 'Synthetic '+decision+' reason')
                second = qa['second_signoff']
                await cp.goto(app + '/admin/qa/' + second['encounter_id'])
                await finding_decision(cp,second,'accept')
                # Same coder retries identical valid action; check exact known business denial and no row added.
                first = await user_rpc(cp,'qa_encounter',{'p_encounter':second['encounter_id']})
                prior = next(f for f in first['findings'] if f['id']==second['id'])
                await cp.get_by_role('button',name=second['title'],exact=True).click()
                async with cp.expect_response(lambda r:'/rpc/qa_record_decision' in r.url) as refused:
                    await cp.get_by_role('button',name='Accept',exact=True).first.click()
                denied = await refused.value
                body = await denied.json()
                if denied.ok or body.get('message') != 'A second coder (or an admin) must sign off on this finding':
                    raise AssertionError('SELF_SIGNOFF_NOT_REFUSED')
                after = await user_rpc(cp,'qa_encounter',{'p_encounter':second['encounter_id']})
                if len(next(f for f in after['findings'] if f['id']==second['id'])['decisions']) != len(prior['decisions']):
                    raise AssertionError('SELF_SIGNOFF_CHANGED_HISTORY')
                await ap.goto(app + '/admin/qa/' + second['encounter_id'])
                await finding_decision(ap,second,'accept')
                signed = await user_rpc(ap,'qa_encounter',{'p_encounter':second['encounter_id']})
                signed_finding = next(f for f in signed['findings'] if f['id']==second['id'])
                if not any(q['second'] for q in signed_finding['decisions']) or signed_finding['evidence'].get('second_review_pending'):
                    raise AssertionError('ADMIN_SECOND_SIGNOFF_NOT_PERSISTED')
                stats = await user_rpc(ap,'qa_agreement_stats')
                # First-review accept/(all first reviews), rounded to one decimal; second signoff excluded.
                coder_name = config['coder']['name']
                previous = next((r for r in before['by_coder'] if r['coder']==coder_name),None)
                current = next(r for r in stats['by_coder'] if r['coder']==coder_name)
                if previous and previous['decisions']:
                    raise AssertionError('BLOCKED_CODER_MUST_START_WITH_NO_DECISIONS')
                if current['decisions'] != 4 or current['agreement_pct'] != 50.0:
                    raise AssertionError('AGREEMENT_RATE_WRONG')
                results.append({'journey':'C','status':'PASS'})
                # Finish every remaining visit through real QA controls. Last Next encounter triggers scoring.
                for encounter in sample['encounters']:
                    eid = encounter['encounter_id']
                    await ap.goto(app + '/admin/qa/' + eid)
                    detail = await user_rpc(ap,'qa_encounter',{'p_encounter':eid})
                    for finding in detail['findings']:
                        if finding['status']=='open':
                            await finding_decision(ap,{**finding,'encounter_id':eid},'accept')
                    await action(ap,'/rpc/qa_complete_encounter',lambda:ap.get_by_role('button',name='Next encounter',exact=True).click())
                await page.goto(app + f'/app/audits/{tier2}/report')
                await expect(page.get_by_role('button',name='Download PDF',exact=True)).to_be_visible(timeout=1800000)
                final = await user_rpc(ap,'report_for_viewer',{'p_run':tier2})
                if not final.get('published_at') or not final.get('payload') or not final['payload'].get('tier2'):
                    raise AssertionError('TIER2_NOT_PUBLISHED')
                for encounter in sample['encounters']:
                    detail = await user_rpc(ap,'qa_encounter',{'p_encounter':encounter['encounter_id']})
                    if detail['encounter']['review_status'] != 'qa_done':
                        raise AssertionError('QA_VISIT_NOT_COMPLETE')
                results.append({'journey':'B','status':'PASS','visits':20})
                await coder_context.close(); await admin_context.close()
            evidence = json.loads(Path(config['outbound_evidence_file']).read_text())
            if (evidence.get('run_tag') != config['run_tag'] or evidence.get('captured_since',0) > started_at
                    or evidence.get('captured_until',0) < time.time() - 5
                    or evidence.get('crm_attempts') != 0 or not evidence.get('recipients')
                    or any(e.lower() not in [a.lower() for a in config['email_allowlist']] for e in evidence['recipients'])):
                raise AssertionError('OUTBOUND_ISOLATION_NOT_PROVEN')
        except Exception:
            results.append({'journey':'acceptance','status':'BLOCKED_OR_FAIL'})
        finally:
            await browser.close()
            with tempfile.TemporaryDirectory(prefix='staging-cleanup-') as directory:
                manifest = Path(directory)/'cleanup.json'; manifest.write_text(json.dumps(state)); manifest.chmod(0o600)
                cleaned = subprocess.run([str(cleanup),str(manifest)],capture_output=True,timeout=300)
                if cleaned.returncode != 0:
                    results.append({'journey':'cleanup','status':'FAIL'})
            output = Path(os.environ.get('TEST_JOURNEY_RESULTS','staging-journey-results.json'))
            output.write_text(json.dumps({'results':results,'sensitive_output_retained':False},indent=2))
            output.chmod(0o600)
    if len([r for r in results if r['status']=='PASS']) != 3 or any(r['status']!='PASS' for r in results):
        raise RuntimeError('BLOCKED_OR_FAIL')


if __name__ == '__main__':
    try:
        asyncio.run(main())
    except Exception:
        print('BLOCKED_OR_FAIL: synthetic staging journeys did not complete; no credentials or patient output retained.')
        raise SystemExit(1)