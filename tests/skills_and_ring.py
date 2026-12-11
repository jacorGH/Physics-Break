# Clip through a wall, Warp, Lowgrav, and the two-finger ring swipe (runs on Battery saver so injected touches keep their timing). Expect: PASS
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, OUT, ARGS, PEER, verdict
import sys, time, json
from playwright.sync_api import sync_playwright
W,H = 844,390
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width':W,'height':H}, device_scale_factor=1, has_touch=True, is_mobile=True)
    pg = ctx.new_page()
    errs=[]
    pg.on('console', lambda m: errs.append(m.type+': '+m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERR: '+str(e)))
    cdp = ctx.new_cdp_session(pg)
    def touch(kind, pts):
        cdp.send('Input.dispatchTouchEvent', {'type':kind, 'touchPoints':[{'x':x,'y':y,'id':i} for (i,x,y) in pts]})
    import os
    pg.add_init_script("localStorage.setItem('pb_settings', JSON.stringify({glow:false, q:0}))")
    pg.goto(BASE + 'index.html'); time.sleep(2)
    pg.evaluate("document.getElementById('mSolo').click()"); time.sleep(0.5)
    pg.evaluate("const f=document.getElementById('lsFill'); f.checked=false; f.dispatchEvent(new Event('change'))"); time.sleep(0.3)
    pg.evaluate("document.getElementById('lStart').click()"); time.sleep(7.5)
    G = "window.__sw.game"
    print('ph', pg.evaluate(G+".ph"), 'players', pg.evaluate(G+".players.size"))
    def place(x,z,yaw):
        pg.evaluate(f"(()=>{{const m={G}.me; m.pos.x={x}; m.pos.y=0; m.pos.z={z}; m.vel={{x:0,y:0,z:0}}; m.yaw={yaw}; m.pitch=0; m.ess=m.essMax; m.cds={{}};}})()")
    def pos(): return pg.evaluate(f"(()=>{{const m={G}.me; return [+m.pos.x.toFixed(2),+m.pos.y.toFixed(2),+m.pos.z.toFixed(2), +m.ess.toFixed(1), m.phaseT>0, m.levT>0]}})()")
    def walk(sec):
        touch('touchStart',[(0,150,250)]); time.sleep(0.05)
        touch('touchMove',[(0,150,190)])
        time.sleep(sec)
        touch('touchEnd',[])
    # 1. blocked without phase
    place(10,5.5,3.14159); time.sleep(0.2)
    walk(1.2); p_block = pos(); print('no phase ->', p_block)
    # 2. phase through
    place(10,5.5,3.14159); time.sleep(0.2)
    pg.evaluate(f"{G}.tryCast({G}.me,'clip',true,{{}})")
    pg.screenshot(path=OUT + '/s_phase.png')
    walk(1.2); p_phase = pos(); print('phase ->', p_phase)
    time.sleep(3.5); print('after phase', pos())
    # 3. blink (Runner preset has phase, blink, reflex)
    place(10,5.5,3.14159); time.sleep(0.2)
    pg.evaluate(f"{G}.tryCast({G}.me,'warp',true,{{}})"); time.sleep(0.2)
    print('blink ->', pos())
    # 4. switch to Mystic loadout (levitate) via ring-like call during live -> next round; instead force lo
    pg.evaluate(f"(()=>{{const g={G}; g.me.lo={{race:'stock',primary:'rifle',skills:['lowgrav','rollback','checkpoint','ragdoll']}}; g.applyLoadout(g.me);}})()")
    place(0,-10,0); time.sleep(0.2)
    pg.evaluate(f"{G}.tryCast({G}.me,'lowgrav',true,{{}})")
    jb = pg.evaluate("(()=>{const r=document.getElementById('bJump').getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2]})()")
    touch('touchStart',[(5,jb[0],jb[1])]); time.sleep(1.5); print('lev holding jump ->', pos())
    pg.screenshot(path=OUT + '/s_lev.png')
    touch('touchEnd',[]); time.sleep(1.5); print('lev release ->', pos())
    time.sleep(4); print('after lev ->', pos())
    # 5. two-finger ring gesture (swipe up -> radio)
    touch('touchStart',[(1,250,250)]); time.sleep(0.04)
    touch('touchStart',[(1,250,250),(2,560,170)])
    for k in range(1,6):
        touch('touchMove',[(1,250,250-k*18),(2,560,170-k*18)]); time.sleep(0.03)
    touch('touchEnd',[]); time.sleep(0.4)
    ring_open = pg.evaluate("!document.getElementById('ring').classList.contains('hidden')"); print('ring open:', ring_open, pg.evaluate("document.querySelector('.ringTab.on')?.textContent"))
    pg.screenshot(path=OUT + '/s_ring.png')
    # swipe left in ring to spin, then tap top item
    touch('touchStart',[(3,500,200)]); touch('touchMove',[(3,420,205)]); touch('touchEnd',[]); time.sleep(0.4)
    print('center:', pg.evaluate("document.querySelector('.rcTitle').textContent"))
    top = pg.evaluate("(()=>{const r=document.querySelector('.ringItem.top').getBoundingClientRect(); return [r.x+r.width/2,r.y+20]})()")
    touch('touchStart',[(4,top[0],top[1])]); touch('touchEnd',[]); time.sleep(0.4)
    print('ring closed:', pg.evaluate("document.getElementById('ring').classList.contains('hidden')"), 'radio log:', pg.evaluate("document.getElementById('radioLog').textContent"))
    # 6. moving left thumb then right thumb drag should NOT open ring
    touch('touchStart',[(6,150,250)]); time.sleep(0.05); touch('touchMove',[(6,150,200)]); time.sleep(0.3)
    touch('touchStart',[(6,150,200),(7,600,250)])
    for k in range(1,6): touch('touchMove',[(6,150,200),(7,600,250-k*18)]); time.sleep(0.03)
    touch('touchEnd',[]); time.sleep(0.3)
    wrong = pg.evaluate("!document.getElementById('ring').classList.contains('hidden')"); print('ring wrongly open:', wrong)
    print('\n'.join(errs[:20]))
    verdict(p_block[2] < 7 and p_phase[2] > 12 and ring_open and not wrong, 'wall blocks you, Clip passes through it, ring swipe opens and a wrong swipe does not', errs)
    b.close()
