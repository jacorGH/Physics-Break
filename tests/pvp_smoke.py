# Root Run on the plaza with bots: lobby, prep, live round. Run: python3 pvp_smoke.py 844 390. Expect: PASS
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, OUT, ARGS, PEER, verdict
import sys, time, json
from playwright.sync_api import sync_playwright
W,H = int(sys.argv[1]), int(sys.argv[2])
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width':W,'height':H}, device_scale_factor=1, has_touch=True, is_mobile=True)
    pg = ctx.new_page()
    errs=[]
    pg.on('console', lambda m: errs.append(m.type+': '+m.text) if m.type in ('error','warning') else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERR: '+str(e)))
    pg.goto(BASE + 'index.html')
    time.sleep(2.5)
    pg.screenshot(path=OUT + '/s_title.png')
    pg.evaluate("document.getElementById('mSolo').click()")
    time.sleep(1.5)
    pg.screenshot(path=OUT + '/s_lobby.png')
    pg.evaluate("document.getElementById('lStart').click()")
    time.sleep(3)
    pg.screenshot(path=OUT + '/s_prep.png')
    time.sleep(6)
    pg.screenshot(path=OUT + '/s_live.png')
    info = pg.evaluate("""(()=>{const g=window.__sw.game; const me=g.me; return {ph:g.ph, t:g.phT, me:[me.pos.x,me.pos.y,me.pos.z,me.st,me.hp], bots:[...g.players.values()].map(p=>[p.name,p.team,+p.pos.x.toFixed(1),+p.pos.z.toFixed(1),p.st,Math.round(p.hp)])}})()""")
    print(json.dumps(info))
    time.sleep(10)
    info = pg.evaluate("""(()=>{const g=window.__sw.game; return {ph:g.ph, t:g.phT, sc:g.score, art:g.art, bots:[...g.players.values()].map(p=>[p.name,p.team,+p.pos.x.toFixed(1),+p.pos.z.toFixed(1),p.st,Math.round(p.hp),p.stats.k])}})()""")
    print(json.dumps(info))
    pg.screenshot(path=OUT + '/s_live2.png')
    print('\n'.join(errs[:30]))
    verdict(info['ph'] in ('prep', 'live', 'end', 'over'), 'plaza match runs with bots', [e for e in errs if 'error' in e.lower()])
    b.close()
