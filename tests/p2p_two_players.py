# Two browsers over a local PeerJS server: guest hits register, barrels sync, Clip flag syncs, host leaving is noticed. Needs peer-server.js running. Expect: PASS
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, OUT, ARGS, PEER, verdict
import time, json
from playwright.sync_api import sync_playwright
INIT = PEER
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    errs={'H':[], 'C':[]}; pages={}
    for k in ('H','C'):
        ctx = b.new_context(viewport={'width':844,'height':390}, has_touch=True, is_mobile=True)
        ctx.add_init_script(INIT)
        pg = ctx.new_page()
        pg.on('console', lambda m, k=k: errs[k].append(m.type+': '+m.text) if m.type=='error' else None)
        pg.on('pageerror', lambda e, k=k: errs[k].append('PAGEERR: '+str(e)))
        pages[k]=(ctx,pg)
    H=pages['H'][1]; C=pages['C'][1]
    H.goto(BASE + 'index.html'); time.sleep(1.5)
    H.evaluate("document.getElementById('mHost').click()"); time.sleep(2.5)
    code = H.evaluate("document.getElementById('lobbyCode').textContent")
    C.goto(f'{BASE}index.html?j={code}'); time.sleep(1.5)
    C.evaluate("document.getElementById('jGo').click()"); time.sleep(3)
    # bots easy, start
    H.evaluate("const d=document.getElementById('lsDiff'); d.value='easy'; d.dispatchEvent(new Event('change'))")
    H.evaluate("document.getElementById('lStart').click()")
    for i in range(40):
        time.sleep(0.5)
        if C.evaluate("window.__sw.game.ph")=='live': break
    print('C phase', C.evaluate("window.__sw.game.ph"))
    tgt = C.evaluate("""(()=>{const g=window.__sw.game, m=g.me;
      const e=[...g.players.values()].find(p=>p.team!==m.team && p.st===0); return e.id})()""")
    hp0 = H.evaluate(f"(()=>{{const e=window.__sw.game.players.get('{tgt}'); return [e.name, Math.round(e.hp), e.st]}})()")
    # deterministic: client calls shoot directly while placed next to target with exact aim
    res = C.evaluate(f"""(async()=>{{const g=window.__sw.game, m=g.me; let shots=0;
      for (let i=0;i<14;i++) {{
        const e=g.players.get('{tgt}'); if(!e||e.st!==0) break;
        m.pos.x=e.rpos.x+3; m.pos.y=e.rpos.y; m.pos.z=e.rpos.z;
        const dx=e.rpos.x-m.pos.x, dz=e.rpos.z-m.pos.z, dy=e.rpos.y+e.h*0.6-(m.pos.y+m.h*0.9);
        m.yaw=Math.atan2(-dx,-dz); m.pitch=Math.atan2(dy,Math.hypot(dx,dz));
        g.shoot(m, g.weaponOf(m), false, {{}}); shots++;
        await new Promise(r=>setTimeout(r,60));
      }} return shots; }})()""")
    time.sleep(0.8)
    hp1 = H.evaluate(f"(()=>{{const e=window.__sw.game.players.get('{tgt}'); return [e.name, Math.round(e.hp), e.st]}})()")
    print('client shots', res, 'target on host', hp0, '->', hp1)
    print('client hitmarker class:', C.evaluate("document.getElementById('hitm').className"), '| C feed:', C.evaluate("document.getElementById('feed').textContent"))
    # client shoots a barrel: the claim reaches the host, it explodes, both see it gone, nearby people get launched
    bar = C.evaluate("""(()=>{const g=window.__sw.game; return g.props.length ? g.props.map(b=>[b.id,b.st]).slice(0,3) : null})()""")
    print('client sees barrels', bar, 'host has', H.evaluate("window.__sw.game.props.length"))
    C.evaluate("""(async()=>{const g=window.__sw.game, m=g.me; const b=g.props.find(b=>b.st===0);
      window.__bid=b.id; m.st=0;
      for (let i=0;i<4;i++) { m.pos.x=b.rpos.x+8.5; m.pos.y=b.rpos.y; m.pos.z=b.rpos.z;
        const dx=b.rpos.x-m.pos.x, dz=b.rpos.z-m.pos.z, dy=b.rpos.y+0.5-(m.pos.y+m.h*0.9);
        m.yaw=Math.atan2(-dx,-dz); m.pitch=Math.atan2(dy,Math.hypot(dx,dz));
        g.shoot(m, 'pistol', false, {}); await new Promise(r=>setTimeout(r,80)); } })()""")
    time.sleep(2.0)
    bid = C.evaluate("window.__bid")
    bst = (H.evaluate(f"window.__sw.game.props.find(b=>b.id==={bid}).st"), C.evaluate(f"window.__sw.game.props.find(b=>b.id==={bid}).st")); print('barrel', bid, 'host/client st', bst)
    # client phase visible to host
    print('client before clip', C.evaluate("(()=>{const g=window.__sw.game; const m=g.me; return {st:m.st, hp:Math.round(m.hp), ph:g.ph, why:g.canCast(m,'clip')}})()"))
    C.evaluate("(()=>{const g=window.__sw.game; g.me.lo.skills=['clip','warp','overclock']; g.me.ess=6; g.me.cds={}; g.me.st=0; g.tryCast(g.me,'clip',true,{})})()")
    time.sleep(1.0)
    phased = H.evaluate("[...window.__sw.game.players.values()].find(p=>p.peer).flags & 1"); print('host sees client phased flag:', phased)
    C.screenshot(path=OUT + '/m_client.png'); H.screenshot(path=OUT + '/m_host.png')
    # client radio -> host receives
    C.evaluate("window.__sw.game.send({t:'radio', m:'go'})"); time.sleep(0.6)
    print('host radio log:', H.evaluate("document.getElementById('radioLog').textContent"))
    # host leaves via menu -> client notified
    H.evaluate("document.getElementById('pLeave').click()"); time.sleep(2)
    fatal = C.evaluate("!document.getElementById('sFatal').classList.contains('hidden')"); print('client fatal:', fatal, C.evaluate("document.getElementById('fatalTxt').textContent"))
    for k in errs: print(k, errs[k][:10])
    verdict(hp1[1] < hp0[1] and bst == (2, 2) and phased == 1 and fatal, 'guest hits count, barrel explodes for both, Clip syncs, host leaving is noticed', errs['H'] + errs['C'])
    b.close()
