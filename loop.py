import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(headless=True); pg=await (await b.new_context(viewport={"width":1280,"height":1800})).new_page()
    logs=[]; pg.on("console", lambda m: logs.append(m.text[:1500]) if m.type in("error","warning") else None)
    await pg.goto("http://localhost:8080/login"); await pg.wait_for_timeout(2000)
    await pg.fill('input[type=email]', "synthetic.owner@example.test"); await pg.fill('input[type=password]', "Synthetic-Test-9fK2!")
    await pg.keyboard.press("Enter"); await pg.wait_for_timeout(6000)
    for l in logs[:4]: print("---",l)
    await b.close()
asyncio.run(main())
