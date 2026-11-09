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


async def tab_to(page, locator):
    for _ in range(30):
        if await locator.evaluate('(e) => e === document.activeElement'):
            return
        await page.keyboard.press('Tab')
    raise AssertionError('Keyboard focus did not reach the expected control')


async def check(browser, width, theme):
    context = await browser.new_context(
        viewport={'width': width, 'height': 1800},
        color_scheme='dark' if theme == 'dark' else 'light',
    )
    page = await context.new_page()
    errors, decisions, completed, unknown = [], [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    findings = [dict(id=f'55555555-5555-4555-8555-{i:012d}', category='em',
                     title=f'Synthetic finding {i}', detail='Synthetic evidence only',
                     direction='undercode', severity='low', dollar_impact=0,
                     status='open', evidence={}, decisions=[]) for i in range(1, 4)]

    async def intercept(route):
        request = route.request
        path = request.url.split('?')[0]
        fn = path.rsplit('/', 1)[-1]
        if path.startswith(ORIGIN + '/') and '/api/public/' not in path:
            await route.continue_()
            return
        if '/rest/v1/rpc/' in path:
            responses = {
                'security_active_sessions': [{'current_session': True, 'started_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}],
                'my_context': dict(user_id=USER, full_name='Synthetic Coder', role='coder', org_id=ORG,
                                   org_name='Synthetic QA TEST', is_internal=True, mfa_required=True,
                                   aal='aal2', is_test=True, plan='complete'),
                'security_session_valid': True,
                'qa_session_start': '44444444-4444-4444-8444-444444444444',
                'qa_session_tick': None,
                'qa_coder_queue': [],
                'qa_personal_metrics': dict(days=30, completed=len(completed), active_seconds=60,
                                            decisions=len(decisions), accepted=1),
                'qa_encounter': dict(encounter=dict(id=ENCOUNTER, run_id=ENCOUNTER, org='Synthetic QA TEST',
                                      provider='Synthetic Provider', specialty='Dermatology', dos='2026-11-01',
                                      pos='11', payer_type='commercial', note_status='received',
                                      review_status='pending', stratum='em'), billed_lines=[], ai=None, findings=findings),
            }
            if fn == 'qa_record_decision':
                args = request.post_data_json
                assert args['p_decision'] not in ('edit', 'reject') or (args.get('p_reason') or '').strip()
                finding = next(f for f in findings if f['id'] == args['p_finding'])
                finding['status'] = 'reviewed'
                finding['decisions'].append(dict(decision=args['p_decision'], reason=args.get('p_reason'),
                                                coder='Synthetic Coder', second=False, at='2026-11-09T12:55:00Z'))
                decisions.append(args)
                result = 'recorded'
            elif fn == 'qa_complete_encounter':
                assert all(f['status'] == 'reviewed' for f in findings)
                completed.append(True)
                result = 'complete'
            elif fn in responses:
                result = responses[fn]
            else:
                unknown.append(fn)
                await route.fulfill(status=500, json={'code': 'SYNTHETIC_UNHANDLED_RPC'})
                return
            await route.fulfill(status=200, json=result)
        elif path == ORIGIN + '/api/public/fn/chart-review':
            assert request.post_data_json == {'action': 'get_note', 'encounter_id': ENCOUNTER}
            await route.fulfill(status=200, json={'text': 'SYNTHETIC TEST DATA – NOT A REAL PATIENT', 'evidence': {}})
        elif '/auth/v1/' in path:
            await route.fulfill(status=200, json={'id': USER, 'factors': [{'id': ENCOUNTER, 'factor_type': 'totp', 'status': 'verified'}]})
        elif path.startswith(ORIGIN + '/api/public/'):
            unknown.append(fn)
            await route.fulfill(status=500, json={'code': 'SYNTHETIC_UNHANDLED_SERVICE'})
        else:
            # No external network traffic, including auth, fonts and asset hosts.
            await route.fulfill(status=200, body='')

    await page.route('**/*', intercept)
    await page.goto(ORIGIN, wait_until='domcontentloaded')
    storage_key = await page.evaluate("async () => (await import('/src/lib/supabase.ts')).supabase.auth.storageKey")
    now = int(time.time())
    token = token_part({'alg': 'HS256', 'typ': 'JWT'}) + '.' + token_part(
        dict(sub=USER, exp=now + 3600, iat=now, aal='aal2', amr=[dict(method='totp', timestamp=now)])) + '.synthetic-signature'
    session = dict(access_token=token, refresh_token='synthetic-refresh', expires_at=now + 3600,
                   expires_in=3600, token_type='bearer', user=dict(id=USER, aud='authenticated',
                   role='authenticated', email='synthetic@example.invalid',
                   factors=[dict(id=ENCOUNTER, factor_type='totp', status='verified')]))
    await page.evaluate('([key, session, user, theme]) => { localStorage.setItem(key, session); localStorage.setItem("ucb-appearance:" + user, JSON.stringify({theme, tours:false})); }',
                        [storage_key, json.dumps(session), USER, theme])
    await page.goto(ORIGIN + '/admin/qa/' + ENCOUNTER, wait_until='domcontentloaded')
    await page.get_by_role('button', name='Synthetic finding 1', exact=True).wait_for()
    await page.keyboard.press('a')
    await page.get_by_text('Decision: accept by Synthetic Coder', exact=True).wait_for()
    await page.keyboard.press('e')
    await page.get_by_role('dialog').wait_for()
    await tab_to(page, page.locator('textarea').last)
    await page.keyboard.type('Synthetic edit reason')
    await tab_to(page, page.get_by_role('button', name='Save', exact=True))
    await page.keyboard.press('Enter')
    await page.get_by_text('Decision: edit by Synthetic Coder - Synthetic edit reason', exact=True).wait_for()
    await page.keyboard.press('r')
    await page.get_by_role('dialog').wait_for()
    assert await page.get_by_role('button', name='Save', exact=True).is_disabled()
    await tab_to(page, page.locator('textarea'))
    await page.keyboard.press('Enter')
    assert await page.get_by_role('dialog').is_visible() and len(decisions) == 2
    await tab_to(page, page.locator('textarea'))
    await page.keyboard.type('Synthetic reject reason')
    await tab_to(page, page.get_by_role('button', name='Save', exact=True))
    await page.keyboard.press('Enter')
    await page.get_by_text('Decision: reject by Synthetic Coder - Synthetic reject reason', exact=True).wait_for()
    await page.screenshot(path=str(OUTPUT / f'decisions-{width}-{theme}.png'))
    await page.keyboard.press('n')
    await page.wait_for_url(ORIGIN + '/admin/qa')
    await page.get_by_text('Queue is empty.', exact=True).wait_for()
    assert [d['p_decision'] for d in decisions] == ['accept', 'edit', 'reject']
    assert completed == [True] and not errors and not unknown
    assert await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    await page.screenshot(path=str(OUTPUT / f'completed-{width}-{theme}.png'))
    print(f'PASS synthetic-only keyboard A/E/R reason/N: {width}px {theme}')
    await context.close()


async def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for width in (390, 1024, 1440):
            for theme in ('light', 'dark', 'system'):
                await check(browser, width, theme)
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())