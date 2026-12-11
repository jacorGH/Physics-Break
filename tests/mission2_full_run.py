# Mission 2 end to end: Lowgrav over the barricade (real touch input), the SMG pickup, drone patrols,
# every enemy can be shot, 3 secrets (one on the roof), the rooftop exit and a medal. Expect: PASS
import sys, os, time, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, OUT, ARGS, verdict
from playwright.sync_api import sync_playwright
G = "window.__sw.game"
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); errs = []
    ctx = b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=1, has_touch=True, is_mobile=True)
    pg = ctx.new_page()
    pg.add_init_script("localStorage.setItem('pb_settings', JSON.stringify({glow:false, q:0}))")  # light frames keep touch timing honest
    pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:300]))
    cdp = ctx.new_cdp_session(pg)
    T = lambda kind, pts: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for (i, x, y) in pts]})
    pg.goto(BASE + 'index.html'); time.sleep(2)
    pg.evaluate("document.getElementById('mCampaign').click()"); time.sleep(0.3)
    pg.evaluate("document.querySelector('.mcard.play[data-m=m2]').click()"); time.sleep(0.3)
    pg.evaluate("document.getElementById('briefGo').click()"); time.sleep(3)
    st = lambda: pg.evaluate(f"(()=>{{const g={G}, m=g.me, c=g.camp; return {{pos:[+m.pos.x.toFixed(1),+m.pos.y.toFixed(1),+m.pos.z.toFixed(1)], obj:c.objective, sec:c.secrets.size, kills:c.kills, primary:m.lo.primary, slot:m.slot}}}})()")
    def tp(i, j, yaw, y=0):
        pg.evaluate(f"(()=>{{const m={G}.me; import('./js/map.js').then(mm=>{{m.pos.x=mm.MAP.x0+({i}+0.5)*2; m.pos.z=mm.MAP.z0+({j}+0.5)*2; m.pos.y={y}; m.vel={{x:0,y:0,z:0}}; m.yaw={yaw}; m.pitch=0;}})}})()"); time.sleep(0.7)
    pg.evaluate(f"(()=>{{const m={G}.me; m.maxHp=m.hp=99999;}})()")
    print('start', st()); ok = True
    # 1. barricade: walking north is blocked; Lowgrav + held jump floats over it
    tp(12, 19, 0); time.sleep(0.3)
    T('touchStart', [(0, 150, 250)]); time.sleep(0.05); T('touchMove', [(0, 150, 190)]); time.sleep(1.5); T('touchEnd', [])
    blocked = st(); print('walk into barricade', blocked)
    jb = pg.evaluate("(()=>{const r=document.getElementById('bJump').getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2]})()")
    pg.evaluate(f"{G}.tryCast({G}.me,'lowgrav',true,{{}})")
    T('touchStart', [(5, jb[0], jb[1])]); time.sleep(1.6)
    T('touchStart', [(5, jb[0], jb[1]), (0, 150, 250)]); time.sleep(0.05); T('touchMove', [(5, jb[0], jb[1]), (0, 150, 190)]); time.sleep(1.8)
    T('touchEnd', []); time.sleep(3)
    over = st(); print('after Lowgrav', over)
    zb = pg.evaluate("import('./js/map.js').then(m=>m.MAP.z0+17*2)")
    ok &= blocked['pos'][2] > zb + 2 and over['pos'][2] < zb
    pg.screenshot(path=OUT + '/m2_over_barricade.png')
    # 2. market trigger, then the Chatterbox
    tp(12, 12, 0); time.sleep(0.8); tp(14, 8, 0); time.sleep(1.0)
    got = st(); print('weapon', got); ok &= got['primary'] == 'smg' and got['slot'] == 'p'
    # 3. drones patrol while idle
    d0 = pg.evaluate(f"{G}.enemies.filter(e=>e.type==='drone').map(e=>[e.pos.x,e.pos.z])")
    tp(3, 21, 0); time.sleep(3)
    d1 = pg.evaluate(f"{G}.enemies.filter(e=>e.type==='drone').map(e=>[e.pos.x,e.pos.z])")
    moved = sum(1 for a, c in zip(d0, d1) if abs(a[0]-c[0]) + abs(a[1]-c[1]) > 1.5); print('drones that moved', moved, 'of', len(d0)); ok &= moved >= 3
    # 4. every enemy can be shot down with the SMG from a free spot nearby
    res = pg.evaluate(f"""(async()=>{{ const g={G}, m=g.me; const ph=await import('./js/physics.js'); const out=[];
      for (const e of g.enemies) {{ let shots=0;
        for (const [dx,dz] of [[3,0],[-3,0],[0,3],[0,-3],[2,2],[-2,-2],[2,-2],[-2,2]]) {{
          const x=e.pos.x+dx, z=e.pos.z+dz; if (ph.overlapsAny(x,0,z,m.r,m.h)) continue;
          if (!ph.hasLOS({{x,y:1.6,z}}, {{x:e.pos.x,y:e.pos.y+e.h*0.55,z:e.pos.z}})) continue;
          m.pos.x=x; m.pos.z=z; m.pos.y=0; break; }}
        while (e.st===0 && shots<80) {{ const ty=e.pos.y+e.h*0.55, dx=e.pos.x-m.pos.x, dz=e.pos.z-m.pos.z, dy=ty-(m.pos.y+m.h*0.9);
          m.yaw=Math.atan2(-dx,-dz); m.pitch=Math.atan2(dy,Math.hypot(dx,dz)); g.shoot(m,'smg',true,{{}}); shots++; await new Promise(r=>setTimeout(r,25)); }}
        out.push([e.type, shots, e.st]); }}
      return {{out, kills:g.camp.kills, total:g.enemies.length}}; }})()""")
    print('enemies', json.dumps(res)); ok &= res['kills'] == res['total']
    # 5. secrets (one up on the roof), checkpoint, then the rooftop exit
    tp(18, 11, 0); tp(23, 6, 0); tp(2, 2, 0); tp(1, 14, 0); tp(29, 1, 0, 4.85); time.sleep(0.5)
    print('secrets', st())
    tp(26, 1, 0, 4.85); time.sleep(4)
    r = pg.evaluate(f"{G}.camp && {G}.camp.result"); print('exit', r)
    pg.screenshot(path=OUT + '/m2_tally.png')
    ok &= bool(r) and r.get('secrets') == 3 and bool(r.get('medal'))
    verdict(ok, 'Mission 2: Lowgrav over the barricade, SMG, drone patrols, all enemies, 3 secrets, rooftop exit', errs)
    b.close()
