# Mission 1 end to end: Clip out, key, 3 secrets, red door, exit, medal. Expect: PASS
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, OUT, ARGS, PEER, verdict
import time, json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); errs=[]
    ctx = b.new_context(viewport={'width':844,'height':390}, has_touch=True, is_mobile=True)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    cdp = ctx.new_cdp_session(pg)
    T=lambda k,pts: cdp.send('Input.dispatchTouchEvent',{'type':k,'touchPoints':[{'x':x,'y':y,'id':i} for i,x,y in pts]})
    pg.goto(BASE + 'index.html'); time.sleep(2)
    pg.screenshot(path=OUT + '/k_title.png')
    pg.evaluate("document.getElementById('mCampaign').click()"); time.sleep(0.5)
    pg.screenshot(path=OUT + '/k_board.png')
    pg.evaluate("document.querySelector('.mcard.play').click()"); time.sleep(0.5)
    pg.screenshot(path=OUT + '/k_brief.png')
    pg.evaluate("document.getElementById('briefGo').click()"); time.sleep(3)
    pg.screenshot(path=OUT + '/k_start.png')
    G="window.__sw.game"
    def st(): return pg.evaluate(f"(()=>{{const g={G}, m=g.me, c=g.camp; return {{pos:[+m.pos.x.toFixed(1),+m.pos.y.toFixed(1),+m.pos.z.toFixed(1)], hp:Math.round(m.hp), st:m.st, obj:c.objective, sec:c.secrets.size, kills:c.kills, keys:[...c.keys], t:+c.time.toFixed(1), alerts:g.enemies.filter(e=>e.state==='alert').length}}}})()")
    print('start', st())
    def walk(sec, x=150, dy=-60):
        T('touchStart',[(0,x,250)]); time.sleep(0.05); T('touchMove',[(0,x,250+dy)]); time.sleep(sec); T('touchEnd',[])
    # walk into front wall without clip -> blocked
    walk(1.0); print('no clip', st())
    # clip via skill button
    pg.evaluate(f"{G}.tryCast({G}.me,'clip',true,{{}})"); walk(1.2); time.sleep(3.5); print('after clip', st())
    pg.screenshot(path=OUT + '/k_out.png')
    # teleport to corridor trigger T and toward guard room
    def tp(i,j,yaw):
        pg.evaluate(f"(()=>{{const g={G}, m=g.me, M=window.__sw.R; import('./js/map.js').then(mm=>{{const x=mm.MAP.x0+({i}+0.5)*2, z=mm.MAP.z0+({j}+0.5)*2; m.pos.x=x; m.pos.z=z; m.pos.y=0; m.vel={{x:0,y:0,z:0}}; m.yaw={yaw}; m.pitch=0;}})}})()")
        time.sleep(0.6)
    tp(7,4,-1.57); time.sleep(1); print('trigger T', st())
    tp(11,4,0); time.sleep(2.5); print('near guard', st())
    pg.screenshot(path=OUT + '/k_guard.png')
    # god mode for the rest of the walkthrough
    pg.evaluate(f"(()=>{{const m={G}.me; m.maxHp=99999; m.hp=99999;}})()")
    tp(15,8,0); time.sleep(1.5); print('checkpoint', st())
    tp(16,10,3.14); time.sleep(2); pg.screenshot(path=OUT + '/k_hall.png'); print('hall', st())
    tp(23,3,0); time.sleep(1.5); print('key', st())
    tp(1,1,0); time.sleep(0.5); print('secret1', st())
    tp(26,11,0); time.sleep(0.5); tp(27,3,0); time.sleep(0.5); print('secrets', st())
    tp(16,15,3.14); time.sleep(1.2); print('door', st(), pg.evaluate("import('./js/map.js').then(m=>m.MAP.doors.map(d=>d.open))"))
    pg.screenshot(path=OUT + '/k_door.png')
    tp(16,17,-1.57); time.sleep(1.5); pg.screenshot(path=OUT + '/k_server.png'); print('server', st())
    tp(27,16,0); time.sleep(4); res = pg.evaluate(f"{G}.camp && {G}.camp.result"); print('exit', res)
    pg.screenshot(path=OUT + '/k_tally.png')
    print(errs[:10]); verdict(bool(res) and res.get('secrets') == 3 and bool(res.get('medal')), 'Mission 1 can be finished with all secrets', errs)
    b.close()
