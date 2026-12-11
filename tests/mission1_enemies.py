# Mission 1: every enemy can be shot down with the Backup pistol. Expect: PASS
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, OUT, ARGS, PEER, verdict
import time, json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); errs=[]
    ctx = b.new_context(viewport={'width':844,'height':390}, has_touch=True, is_mobile=True)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
    pg.goto(BASE + 'index.html'); time.sleep(2)
    pg.evaluate("document.getElementById('mCampaign').click()"); time.sleep(0.3)
    pg.evaluate("document.querySelector('.mcard.play').click()"); time.sleep(0.3)
    pg.evaluate("document.getElementById('briefGo').click()"); time.sleep(2)
    G="window.__sw.game"
    pg.screenshot(path=OUT + '/k_start2.png')
    # shoot each enemy from 4m with real raycasts
    res = pg.evaluate(f"""(async()=>{{const mm=await import("./js/map.js"); window.__mx0=mm.MAP.x0; window.__mz0=mm.MAP.z0; const g={G}, m=g.me; m.maxHp=1e6; m.hp=1e6; const out=[];
      for (const e of g.enemies) {{
        let shots=0;
        while (e.st===0 && shots<20) {{
          const ex=e.pos.x, ez=e.pos.z; m.pos.x=ex+(ex-window.__mx0>50?-4:4); m.pos.z=ez; m.pos.y=0; m.vel={{x:0,y:0,z:0}};
          const ty=e.pos.y+e.h*0.55, dx=ex-m.pos.x, dz=ez-m.pos.z, dy=ty-(m.pos.y+m.h*0.9);
          m.yaw=Math.atan2(-dx,-dz); m.pitch=Math.atan2(dy,Math.hypot(dx,dz));
          g.shoot(m,'pistol',true,{{}}); shots++;
          await new Promise(r=>setTimeout(r,40));
        }}
        out.push([e.type, shots, e.st, Math.round((e.pos.x-window.__mx0)/2*10)/10, Math.round((e.pos.z-window.__mz0)/2*10)/10]);
      }}
      return {{out, kills:g.camp.kills, pickups:g.camp.pickups.length}}; }})()""")
    print(json.dumps(res))
    time.sleep(1)
    pg.screenshot(path=OUT + '/k_dead.png')
    print(errs[:5]); verdict(res['kills'] == 9, 'all 9 Mission 1 enemies go down', errs)
    b.close()
