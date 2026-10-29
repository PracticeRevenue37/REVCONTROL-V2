"""Synthetic public-page checks; no account sign-in or database writes."""
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright

OUT = Path('/tmp/browser/public-accuracy')
OUT.mkdir(parents=True, exist_ok=True)
WIDGET = """
window.widgets=[];
window.turnstile={
 render(el, options) { window.widgets.push(options); el.textContent='Synthetic security challenge'; return String(window.widgets.length); },
 remove() {}, reset() { throw Error('Must remount instead'); }
};
"""

async def main():
 async with async_playwright() as p:
  browser = await p.chromium.launch(headless=True)
  context = await browser.new_context(viewport={'width':1280,'height':1800})
  page = await context.new_page()
  errors = []
  page.on('pageerror', lambda err: errors.append(str(err)))
  await page.route('**/api/public/turnstile-config', lambda r: r.fulfill(json={'siteKey':'synthetic'}))
  await page.route('**/api/public/sso-available', lambda r: r.fulfill(json={'sso':False}))
  await page.route('**/challenges.cloudflare.com/turnstile/v0/api.js*', lambda r: r.fulfill(content_type='application/javascript', body=WIDGET))
  await page.route('**/api/public/auth-security', lambda r: r.fulfill(status=502, content_type='text/plain', body='synthetic disconnected response'))
  await page.goto('http://localhost:8080/login', wait_until='domcontentloaded')
  await page.wait_for_function('() => window.widgets?.length === 1')
  login = page.get_by_role('button',name='Log in',exact=True)
  assert await login.is_disabled(), 'Challenge must block login'
  await page.get_by_label('Email',exact=True).fill('synthetic@example.invalid')
  await page.get_by_label('Password',exact=True).fill('SyntheticPassword123!')
  await page.evaluate("window.widgets[0].callback('synthetic-token')")
  assert await login.is_enabled(), 'Completed challenge must enable login'
  await login.click()
  print('submitted',await page.locator('form').evaluate('(f) => f.checkValidity()'),await page.evaluate('window.widgets.length'),await page.get_by_role('alert').count()); await page.screenshot(path=str(OUT/'submit-debug.png'))
  await page.wait_for_function('() => window.widgets.length === 2')
  assert await login.is_disabled(), 'Non-JSON failure must discard spent token'
  await page.evaluate("window.widgets[0].callback('stale-token')")
  assert await login.is_disabled(), 'Old challenge callback must not restore token'
  await page.evaluate("window.widgets[1]['error-callback']('300030')")
  await page.wait_for_function('() => window.widgets.length === 3')
  await page.evaluate("window.widgets[2]['error-callback']('300030')")
  alert = page.get_by_role('alert').filter(has=page.get_by_role('button',name='Try again'))
  await alert.wait_for()
  for dark in [False,True]:
   await page.evaluate('(dark) => document.documentElement.classList.toggle("dark",dark)',dark)
   for width in [390,1024,1440]:
    await page.set_viewport_size({'width':width,'height':1800})
    await alert.screenshot(path=str(OUT/f'warning-{width}-{dark}.png'))
    colors = await alert.locator('p').evaluate('el => ({fg:getComputedStyle(el).color,bg:getComputedStyle(el.parentElement).backgroundColor})')
    print('warning colors',width,dark,colors)
    assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Login must not overflow'
  await page.get_by_role('button',name='Try again').click()
  await page.wait_for_function('() => window.widgets.length === 4')
  await page.evaluate("window.widgets[3].callback('new-synthetic-token')")
  assert await login.is_enabled(), 'Manual retry must recover login'
  await page.screenshot(path=str(OUT/'login-recovered.png'))
  print('PASS: verification gate, consumed token reset, stale callbacks, bounded retry, manual recovery')
  await page.unroute('**/api/public/auth-security')
  await page.route('**/api/health',lambda r:r.fulfill(status=503,json={'error':'Status unavailable'}))
  for path in ['/status','/security','/']:
   await page.goto('http://localhost:8080'+path,wait_until='domcontentloaded')
   await page.wait_for_timeout(1000)
   for width in [390,1024,1440]:
    await page.set_viewport_size({'width':width,'height':1800})
    if path=='/':
     await page.locator('.uh-stats').scroll_into_view_if_needed()
     await page.wait_for_timeout(1200)
     await page.locator('.uh-stats').screenshot(path=str(OUT/f'stats-{width}.png'))
    else:
     await page.screenshot(path=str(OUT/f'{path[1:]}-{width}.png'))
    print('page',path,width,'overflow',await page.evaluate('document.documentElement.scrollWidth > innerWidth'))
  print('page errors',json.dumps(errors))
  assert not errors, 'Unexpected page errors'
  await browser.close()

asyncio.run(main())