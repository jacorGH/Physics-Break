# Mission 1: shooting a barrel next to an enforcer kills it, credits you and launches it. Expect: PASS
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, OUT, ARGS, PEER, verdict
# Campaign: shooting a barrel next to an enforcer kills it, credits the player, and launches it
import time, json
from playwright.sync_api import sync_playwright
G="window.__sw.game"
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); errs=[]
    pg = b.new_page(viewport={'width':844,'height':390}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + 'index.html'); time.sleep(2)
    pg.evaluate("document.getElementById('mCampaign').click()"); time.sleep(0.3)
    pg.evaluate("document.querySelector('.mcard.play').click()"); time.sleep(0.3)
    pg.evaluate("document.getElementById('briefGo').click()"); time.sleep(1)
    # stand where the barrel is in view, then shoot it with the real weapon code
    r = pg.evaluate(f"""(async()=>{{ const g={G}, me=g.me; me.maxHp=me.hp=1e6;
        const b=g.props.find(b=>b.id===3), e=g.enemies.find(e=>e.type==='enforcer' && Math.hypot(e.pos.x-b.pos.x,e.pos.z-b.pos.z)<2.5);
        me.pos.x=b.pos.x+6; me.pos.z=b.pos.z; me.pos.y=0; me.vel={{x:0,y:0,z:0}};
        me.yaw=Math.atan2(-(b.pos.x-me.pos.x), -(b.pos.z-me.pos.z)); me.pitch=Math.atan2(0.5-1.6, 6);
        window.__e=e; window.__b=b;
        g.shoot(me, 'pistol', false, {{}}); g.shoot(me, 'pistol', false, {{}}); g.shoot(me, 'pistol', false, {{}});
        return {{ bhp: b.hp, bst: b.st, ehp: e.hp }}; }})()""")
    print('after 3 shots', r)
    peak = 0
    for i in range(12):
        time.sleep(0.1)
        y = pg.evaluate("window.__e.pos.y"); peak = max(peak, y)
    out = pg.evaluate(f"({{ bst: window.__b.st, est: window.__e.st, ehp: Math.round(window.__e.hp), kills: {G}.camp.kills, meHp: Math.round({G}.me.hp) }})")
    print('result', out, 'enforcer peak height', round(peak, 2))
    ok = out['bst'] == 2 and out['est'] == 2 and out['kills'] >= 1
    verdict(ok, 'barrel blast kills the enforcer beside it', errs); b.close()
