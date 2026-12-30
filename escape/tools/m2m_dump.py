import asyncio, json
from playwright.async_api import async_playwright
CLIPS=['walk','run-stealth','run-female','run-anime','crouch-walk','crawl','idle-subtle']
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True,executable_path='/usr/local/bin/chromium',args=['--no-sandbox'])
        pg=await (await b.new_context()).new_page()
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append('C:'+m.text) if m.type=='error' else None)
        await pg.goto('http://127.0.0.1:8137/m2mdec/index.html')
        await pg.wait_for_function("!!window.__ready",timeout=60000)
        out={}
        for c in CLIPS:
            r=await pg.evaluate("u=>window.dumpClip(u)","http://127.0.0.1:8137/m2mapp/static/assets/human/animations/%s.glb"%c)
            out[c]=r
            print(c, r['name'], round(r['dur'],3),'s', len(r['tracks']),'tracks')
        json.dump(out,open('/home/user/shots/m2m_raw.json','w'))
        print('errs',errs[:3]); await b.close()
asyncio.run(main())
