# Screenshots to eyeball (no pass/fail): key-art view, firing, a barrel blast with bots launched, a Clip hologram inside a wall, a tumbling body. Files land in tests/out/
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, OUT, ARGS, PEER, verdict
import time, sys
from playwright.sync_api import sync_playwright
G="window.__sw.game"
tag = sys.argv[1] if len(sys.argv) > 1 else 'a'
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); errs=[]
    ctx = b.new_context(viewport={'width':844,'height':390}, has_touch=True, is_mobile=True)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e))); pg.on('console', lambda m: m.type in ('error',) and errs.append(m.text[:300]))
    pg.goto(BASE + 'index.html'); time.sleep(2)
    pg.evaluate("document.getElementById('mSolo').click()"); time.sleep(0.4)
    pg.evaluate("const m=document.getElementById('lsMap'); m.value='shrine'; m.dispatchEvent(new Event('change'))"); time.sleep(1)
    pg.evaluate("document.getElementById('lStart').click()"); time.sleep(2)
    pg.evaluate("import('./js/map.js').then(m=>{m.PREP_LINE[0]=99; m.PREP_LINE[1]=-99})"); time.sleep(0.2)
    def place(x,z,yaw,pitch,y=0):
        pg.evaluate(f"(()=>{{const g={G}; g.phT=999; g.fields=[]; g.totems=[]; const m=g.me; m.maxHp=1e6; m.hp=1e6; m.pos.x={x}; m.pos.z={z}; m.pos.y={y}; m.vel={{x:0,y:0,z:0}}; m.yaw={yaw}; m.pitch={pitch};}})()")
    def snap(name): pg.screenshot(path=f'{OUT}/v8{tag}_{name}.png')
    pg.evaluate(f"{G}.ph='prep'")
    place(-17.5, 6.5, 0.35, 0.12); time.sleep(2); snap('keyart')
    pg.evaluate("window.__fi=setInterval(()=>window.__sw.R.vmFire(false), 15)"); time.sleep(0.4); snap('fire'); pg.evaluate("clearInterval(window.__fi)")
    # explosion in the open with bots next to it
    place(20.6, -4.4, 0.737, -0.05)
    pg.evaluate(f"""(async()=>{{ const g={G}; g.ph='live'; g.phT=999; const pr = await import('./js/props.js');
       const b = g.props.find(b=>Math.abs(b.pos.x-15.0)<0.6 && Math.abs(b.pos.z+10.6)<0.6);
       const bots=[...g.players.values()].filter(p=>p.isBot && p.team===1).slice(0,2);
       bots.forEach((q,i)=>{{ q.pos.x=b.pos.x+(i?1.6:0.2); q.pos.z=b.pos.z+(i?0.4:1.6); q.pos.y=0; q.st=0; q.maxHp=1e6; q.hp=1e6; q.vel={{x:0,y:0,z:0}}; }});
       pr.damageProp(g, b, 100, 'h'); }})()""")
    t0=time.time()
    for name, at in [('boom_a',0.2),('boom_b',0.42),('boom_c',0.65),('boom_d',1.0),('boom_e',1.6)]:
        time.sleep(max(0, at-(time.time()-t0))); snap(name)
    # Clip hologram inside a lane wall (paused so nothing moves)
    pg.evaluate(f"""(()=>{{ const g={G}; g.paused=true; const q=[...g.players.values()].find(p=>p.isBot && p.team===1); q.st=0; q.flags=1; q.pos={{x:11,y:0,z:7}}; q.rpos={{x:11,y:0,z:7}}; q.ryaw=0; window.__q=q;
        const m=g.me; m.pos={{x:11.5,y:0,z:2.2}}; m.yaw=3.14159; m.pitch=0.02; }})()""")
    time.sleep(1.5); snap('clip')
    # a launched (tumbling) bot in the air
    pg.evaluate(f"""(()=>{{ const q=window.__q; q.flags=128; q.rpos={{x:11,y:1.6,z:4.2}}; }})()""")
    time.sleep(0.6); snap('tumble')
    print(errs[:10]); print('screenshots saved in', OUT, '| page errors:', errs[:5])
    b.close()
