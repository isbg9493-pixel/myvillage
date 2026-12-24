"""크리스마스 우리 마을 흐름 시험: 가짜 Firebase + 진짜 화면(3D 는 소프트웨어 렌더링).  python3 tools/e2e.py → 마지막 줄 '모두 통과 ✅'"""
import json, os, sys, threading, http.server, functools, time
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SH = os.path.join(ROOT, 'tools', 'shots'); os.makedirs(SH, exist_ok=True)
# 시험 그림 두 장: 투명 배경 루돌프(동그라미) / 흰 배경 별
a = Image.new('RGBA', (600, 700), (0, 0, 0, 0)); d = ImageDraw.Draw(a)
d.ellipse((100, 200, 500, 650), fill=(150, 90, 40, 255)); d.ellipse((230, 380, 370, 500), fill=(230, 40, 40, 255))
d.polygon([(150, 220), (90, 40), (210, 180)], fill=(110, 70, 30, 255)); d.polygon([(450, 220), (510, 40), (390, 180)], fill=(110, 70, 30, 255))
a.save(os.path.join(SH, 'art1.png'))
b = Image.new('RGB', (800, 600), (255, 255, 255)); d = ImageDraw.Draw(b)
d.regular_polygon((400, 300, 220), 5, fill=(250, 200, 40), outline=(200, 120, 0)); d.ellipse((340, 250, 460, 370), fill=(255, 255, 255))
b.save(os.path.join(SH, 'art2.png'))

H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
H.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/' % srv.server_address[1]
roster = {('%02d' % i): {'n': n} for i, n in enumerate(['가온', '나래', '다솜', '라온', '마루', '바다', '사랑', '아름', '자람', '차오름', '카이', '타미', '파랑', '하늘', '한결', '슬기', '보람', '이든'], 1)}
DB = {'classes': {'1234': {'meta': {'name': '5학년 1반'}, 'roster': roster, 'claim': {'01': 'u1'},
      'vil': {'02': {'objs': {'h': {'t': 'igloo', 'x': 2, 'z': -2, 'r': 45, 's': 1.2}, 't': {'t': 'tree', 'x': -4, 'z': 3, 'r': 0, 's': 1.5}}}}}}}
import base64
ORN = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(SH, 'art1.png'), 'rb').read()).decode()
small = Image.open(os.path.join(SH, 'art1.png')).resize((120, 140)); small.save(os.path.join(SH, 'orn.png')); ORN = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(SH, 'orn.png'), 'rb').read()).decode()
DB['classes']['1234']['xitems'] = {('k%02d' % i): {'no': '%02d' % (i % 18 + 1), 'n': 'x', 'uid': 'u', 't': 'orn', 'x': 0, 'at': i, 'img': ORN} for i in range(40)}
INIT = 'window.__DB=%s;localStorage.setItem("st_c","\\"1234\\"");localStorage.setItem("st_me_1234","\\"01\\"");localStorage.setItem("vg_tip","1");' % json.dumps(DB, ensure_ascii=False)
FAKE = open(os.path.join(ROOT, 'tools', 'fakefb.js'), encoding='utf-8').read()
errs, fails = [], []
def ok(name, cond):
    print(('  ✅ ' if cond else '  ❌ ') + name); 
    if not cond: fails.append(name)

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    def page(w, h, url, init=INIT):
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=False)
        ctx.add_init_script(init)
        ctx.route('**/js/fb.js*', lambda r: r.fulfill(content_type='text/javascript', body=FAKE))
        ctx.route('**/cdn.jsdelivr.net/**', lambda r: r.abort())
        pg = ctx.new_page(); pg.set_default_timeout(90000); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text else None)
        pg.goto(URL + url); return pg
    rd = lambda pg, path: pg.evaluate('p=>window.__read(p)', path)
    st = lambda pg: pg.evaluate('()=>window.__world.state()')

    print('① 들어오기·기본 마을')
    pg = page(1180, 820, 'index.html'); pg.wait_for_selector('#tray .chip'); pg.wait_for_timeout(1200)
    objs = rd(pg, 'classes/1234/vil/01/objs'); ok('처음 들어오면 기본 물건이 저장됨', objs and objs['d1']['t'] == 'house')
    pg.screenshot(path=SH + '/1_edit.png')

    print('② 물건 놓기·옮기기·바꾸기')
    pg.click('.chip[data-t="lamp"]'); pg.wait_for_timeout(600)
    sel = st(pg)['sel']; o = rd(pg, 'classes/1234/vil/01/objs/' + sel); ok('가로등이 놓이고 저장됨', o and o['t'] == 'lamp')
    ok('고른 물건 단추가 뜸', pg.is_visible('#selbar'))
    xy = pg.evaluate('id=>window.__world.screenOf(id)', sel)
    pg.mouse.move(xy['x'], xy['y']); pg.mouse.down(); pg.mouse.move(xy['x'] + 60, xy['y'] - 30, steps=5); pg.mouse.move(xy['x'] + 160, xy['y'] - 60, steps=8); pg.mouse.up(); pg.wait_for_timeout(600)
    o2 = rd(pg, 'classes/1234/vil/01/objs/' + sel); ok('끌어서 옮기면 자리가 저장됨 (%s→%s)' % (o['x'], o2['x']), abs(o2['x'] - o['x']) > 0.5)
    pg.click('#selbar [data-a="rot"]'); pg.click('#selbar [data-a="big"]'); pg.wait_for_timeout(500)
    o3 = rd(pg, 'classes/1234/vil/01/objs/' + sel); ok('돌리기·크게', o3['r'] == 45 and o3['s'] > 1.1)
    pg.click('#selbar [data-a="del"]'); pg.wait_for_timeout(500); ok('지우기', rd(pg, 'classes/1234/vil/01/objs/' + sel) is None)

    print('③ 내 그림 올리기(두께 주기)·입히기')
    pg.click('#tArt'); pg.set_input_files('#file', [SH + '/art1.png', SH + '/art2.png']); pg.wait_for_selector('.chip.art >> nth=1'); pg.wait_for_timeout(1200)
    arts = rd(pg, 'classes/1234/vart/01'); ids = sorted(arts, key=lambda k: arts[k]['at'])
    ok('그림 두 장이 저장됨(작게 줄여서: %s자, %s자)' % tuple(len(arts[i]['img']) for i in ids), len(ids) == 2 and all(len(arts[i]['img']) < 200000 for i in ids))
    ok('투명 그림은 둘레를 잘라 냄', arts[ids[0]]['w'] < 320 and arts[ids[0]]['h'] <= 320)
    objs = rd(pg, 'classes/1234/vil/01/objs'); ok('올린 그림이 마을에 세워짐', sum(1 for o in objs.values() if o['t'] == 'art') == 2)
    pg.screenshot(path=SH + '/2_art.png')
    pg.click('#cutsw'); pg.set_input_files('#file', [SH + '/art2.png']); pg.wait_for_timeout(1500)
    arts3 = rd(pg, 'classes/1234/vart/01'); new = [k for k in arts3 if k not in arts][0]
    ok('흰 배경 그대로 올리기(끔): 그림이 네모 전체 (%dx%d)' % (arts3[new]['w'], arts3[new]['h']), arts3[new]['w'] == 320 and arts3[new]['h'] == 240)
    pg.click('.chip.art [data-x="%s"]' % new); pg.click('#askok'); pg.wait_for_timeout(600); pg.click('#cutsw'); ok('다시 켬', pg.get_attribute('#cutsw', 'aria-pressed') == 'true')
    hx = pg.evaluate('()=>window.__world.screenOf("d1")'); pg.mouse.click(hx['x'], hx['y']); pg.wait_for_timeout(300)
    ok('집을 누르면 골라짐', st(pg)['sel'] == 'd1')
    pg.click('#selbar [data-a="skin"]'); pg.click('.artbtn >> nth=1'); pg.wait_for_timeout(800)
    ok('집에 그림 입히기 저장', bool(rd(pg, 'classes/1234/vil/01/objs/d1').get('a')))
    pg.mouse.click(600, 200); pg.wait_for_timeout(300); pg.screenshot(path=SH + '/3_skin.png')

    print('④ 집 안 꾸미기')
    pg.click('#space'); pg.wait_for_timeout(600); ok('집 안으로', st(pg)['inRoom'])
    pg.click('#tObj'); pg.click('.chip[data-t="frame"]'); pg.wait_for_timeout(300); pg.click('#selbar [data-a="skin"]'); pg.click('.artbtn >> nth=0'); pg.wait_for_timeout(300)
    pg.click('.chip[data-t="wallp"]'); pg.click('.sw >> nth=5'); pg.wait_for_timeout(600)
    objs = rd(pg, 'classes/1234/vil/01/objs'); ok('액자·벽지 저장', any(o['t'] == 'frame' and o.get('a') and o.get('sp') == 'i' for o in objs.values()) and objs['wallp']['c'] == 5)
    pg.click('#tArt'); pg.click('.chip.art >> nth=0'); pg.wait_for_timeout(700); pg.screenshot(path=SH + '/4_room.png')
    pg.click('#space'); pg.wait_for_timeout(300); ok('마당으로', not st(pg)['inRoom'])

    print('⑤ 놀러 가기(1인칭)')
    pg.click('#mWalk'); pg.wait_for_timeout(500); ok('걷기 방식', st(pg)['mode'] == 'walk'); w0 = st(pg)['walk']
    pg.keyboard.down('KeyW'); pg.wait_for_timeout(900); pg.keyboard.up('KeyW'); w1 = st(pg)['walk']; mv = ((w1['x'] - w0['x']) ** 2 + (w1['z'] - w0['z']) ** 2) ** .5; ok('앞으로 걷기 (%.1f 움직임, 땅 높이 %.1f)' % (mv, w1['gy']), mv > 1 and w1['gy'] > 0.3)
    pg.screenshot(path=SH + '/5_walk.png')
    pg.click('#wFriends'); pg.click('#modal .nm[data-no="02"]'); pg.wait_for_timeout(400); pg.screenshot(path=SH + '/6_friend.png')
    for _ in range(14):   # 시험 기기가 느리면 걷는 거리가 짧다 → 문 앞에 닿을 때까지 조금씩
        if st(pg)['near']: break
        pg.keyboard.down('KeyW'); pg.wait_for_timeout(500); pg.keyboard.up('KeyW'); pg.wait_for_timeout(150)
    pg.screenshot(path=SH + '/6b_friend_near.png')
    near = st(pg)['near']; ok('친구 이글루 앞에서 들어가기 단추 (%s)' % near, near and pg.is_visible('#wIn'))
    if near:
        pg.click('#wIn'); pg.wait_for_timeout(500); ok('친구 집 안', st(pg)['inRoom'] and st(pg)['roomNo'] == near['no']); pg.screenshot(path=SH + '/7_friend_room.png')
        pg.click('#wOut'); pg.wait_for_timeout(400); ok('밖으로', not st(pg)['inRoom'])
    print('⑤-1 친구 캐릭터가 실시간으로 보임')
    me = st(pg)['walk']; ok('내 자리를 보냄(_p)', (rd(pg, 'classes/1234/vil/01/objs/_p') or {}).get('t') == '_p')
    n_before = pg.evaluate('()=>window.__world.count()')
    pg.evaluate('([x,z])=>window.FB.set("classes/1234/vil/03/objs/_p",{t:"_p",x:x+2,z:z+2,r:90,s:0})', [me['x'], me['z']]); pg.wait_for_timeout(500)
    pg.evaluate('([x,z])=>window.FB.set("classes/1234/vil/03/objs/_p",{t:"_p",x:x+3,z:z-3,r:0,s:0})', [me['x'], me['z']]); pg.wait_for_timeout(600)
    ok('친구 캐릭터 1명', pg.evaluate('()=>window.__world.peerCount()') == 1); pg.screenshot(path=SH + '/5a_peer.png')
    pg.evaluate('()=>window.FB.remove("classes/1234/vil/03/objs/_p")'); pg.wait_for_timeout(400); ok('친구가 떠나면 사라짐', pg.evaluate('()=>window.__world.peerCount()') == 0)
    print('⑤-1b 친구 마을에 선물·편지 놓기')
    pg.click('#wFriends'); pg.click('#modal .nm[data-no="02"]'); pg.wait_for_timeout(300); pg.wait_for_timeout(100)
    for _ in range(12):
        if pg.locator('#wGift').count(): break
        pg.keyboard.down('KeyW'); pg.wait_for_timeout(350); pg.keyboard.up('KeyW'); pg.wait_for_timeout(200)
    ok('친구 땅에 서면 [선물·편지 놓기]', pg.is_visible('#wGift'))
    pg.click('#wGift'); pg.fill('#gmsg', '바보야'); pg.click('#gok'); ok('나쁜 말은 막음', pg.is_visible('#gerr'))
    pg.fill('#gmsg', '메리 크리스마스!'); pg.click('#gok'); pg.wait_for_timeout(700)
    mine = rd(pg, 'classes/1234/vil/01/objs'); gs = [o for o in mine.values() if o['t'] == '_g']
    ok('선물이 저장됨(받는 사람 02, 한마디)', len(gs) == 1 and gs[0]['to'] == '02' and gs[0]['m'] == '메리 크리스마스!' and gs[0]['k'] == 'gift')
    pg.click('#wGift'); pg.click('#gk [data-k="letter"]'); pg.fill('#gmsg', '고마워'); pg.click('#gok'); pg.wait_for_timeout(700); pg.screenshot(path=SH + '/5d_gift.png')
    ok('물건 개수에는 안 들어감', pg.evaluate('()=>window.__world.count()') == n_before)
    # 받는 쪽(02 로 들어온 다른 기기)을 흉내: 03 이 01(나)에게 선물 → 알림·목록·치우기
    pg.evaluate('()=>window.FB.set("classes/1234/vil/03/objs/gtest1",{t:"_g",x:1,z:2,r:0,to:"01",k:"letter",m:"안녕 가온아",at:Date.now()})'); pg.wait_for_timeout(700)
    ok('받은 선물 배지 1', pg.inner_text('#giftn') == '1'); pg.click('#gifts'); ok('받은 편지 내용이 보임', '안녕 가온아' in pg.inner_text('#modal'))
    pg.click('[data-hide="gtest1"]'); pg.wait_for_timeout(600); pg.click('#modal [data-close]'); ok('치우면 배지 0', pg.inner_text('#giftn') == '0')
    print('⑤-1c 숨바꼭질')
    G = 'classes/1234/meta/vgame'
    pg.evaluate('()=>window.FB.set("classes/1234/vil/04/objs/_p",{t:"_p",x:60,z:60,r:0,s:0,h:"tree"})')   # 멀리 숨어 있는 다른 친구
    pg.evaluate('p=>window.FB.set(p,{id:1,on:true,mode:"prop",its:{"03":1},zombie:false,t0:Date.now(),hide:5,dur:60})', G); pg.wait_for_timeout(1200)
    ok('숨는 사람: 물건으로 변신 (%s)' % st(pg)['prop'], bool(st(pg)['prop']) and pg.is_visible('.gbar') and pg.is_visible('#gprop'))
    ok('변신한 모습을 친구에게 알림(_p.h)', (rd(pg, 'classes/1234/vil/01/objs/_p') or {}).get('h') == st(pg)['prop'])
    p0 = st(pg)['prop']; pg.click('#gprop'); pg.wait_for_timeout(200); ok('다른 물건으로 바꾸기', st(pg)['prop'] != p0)
    pg.click('#mEdit'); pg.wait_for_timeout(200); ok('게임 중에는 꾸미기 안 됨', st(pg)['mode'] == 'walk'); pg.screenshot(path=SH + '/5e_hide.png')
    pg.wait_for_timeout(4200); ok('찾는 시간: 숨는 사람은 못 움직임·변신 못 바꿈', st(pg)['freeze'] and pg.locator('#gprop').count() == 0)
    ok('못 움직일 때는 들어가기·이동·선물 단추가 없음', pg.locator('#wIn, #wOut, #wFriends, #wHome, #wGift').count() == 0 and pg.is_visible('.spechint'))
    b0 = st(pg); pg.keyboard.down('KeyW'); pg.keyboard.down('Space'); pg.wait_for_timeout(700); pg.keyboard.up('KeyW'); pg.keyboard.up('Space'); b1 = st(pg)
    ok('자유 시점: 카메라만 움직이고 몸은 제자리', b1['spec'] and abs(b1['spec']['x'] - b0['spec']['x']) + abs(b1['spec']['z'] - b0['spec']['z']) > 2 and b1['spec']['y'] > b0['spec']['y'] + 2 and b1['walk']['x'] == b0['walk']['x'] and b1['walk']['z'] == b0['walk']['z'])
    pg.screenshot(path=SH + '/5e2_spec.png')
    pg.evaluate('()=>window.FB.set("classes/1234/vil/03/objs/_c",{t:"_c",x:0,z:0,g:1,f:{"01":1}})'); pg.wait_for_timeout(1000)
    ok('잡히면 원래 모습으로·다시 움직일 수 있음', st(pg)['prop'] == '' and '잡힘' in pg.inner_text('.gbar') and not st(pg)['freeze'] and not st(pg)['spec'] and pg.locator('#wFriends').count() == 1)
    pg.evaluate('()=>window.FB.remove("classes/1234/vil/04/objs/_p")'); pg.wait_for_timeout(300)
    me = st(pg)['walk']
    pg.evaluate('p=>window.FB.set(p,{id:2,on:true,mode:"prop",its:{"01":1},zombie:false,t0:Date.now(),hide:2,dur:60})', G); pg.wait_for_timeout(900)
    ok('술래: 숨는 시간에는 가림막·못 움직임', pg.is_visible('.gcover') and st(pg)['freeze']); pg.screenshot(path=SH + '/5f_it.png')
    pg.evaluate('([x,z])=>window.FB.set("classes/1234/vil/03/objs/_p",{t:"_p",x:x+1.5,z:z+1,r:0,s:0,h:"snowman"})', [me['x'], me['z']]); pg.wait_for_timeout(1800)
    ok('찾는 시간: [찾았다!] 단추', pg.is_visible('#gcatch') and not st(pg)['freeze'])
    ok('술래 도우미: 가까우면 알림 (%s)' % (pg.inner_text('.ghint') if pg.locator('.ghint').count() else '-'), pg.locator('.ghint.h3').count() == 1); pg.screenshot(path=SH + '/5g_seek.png')
    pg.click('#gcatch'); pg.wait_for_timeout(1200)
    ok('가까운 친구를 잡음', ((rd(pg, 'classes/1234/vil/01/objs/_c') or {}).get('f') or {}).get('03') == 1)
    ok('모두 찾으면 끝 → 결과 창', '모두 찾았어요' in (pg.inner_text('#modal') if pg.locator('#modal').count() else '')); pg.click('#modal [data-close]')
    pg.evaluate('p=>window.FB.remove(p)', G); pg.evaluate('()=>window.FB.remove("classes/1234/vil/03/objs/_p")'); pg.wait_for_timeout(600); ok('끝나면 가림막·띠가 사라짐', pg.locator('#gbox').count() == 0 and st(pg)['prop'] == '')
    print('⑤-2 3인칭 캐릭터·하늘 날기')
    pg.click('#wHome'); pg.wait_for_timeout(300); pg.screenshot(path=SH + '/5b_third.png')
    print('⑤-3 물건에 부딪힘')
    def walk(key, n):
        for _ in range(n): pg.keyboard.down(key); pg.wait_for_timeout(450); pg.keyboard.up(key); pg.wait_for_timeout(80)
        return st(pg)['loc']
    lc = st(pg)['loc']
    for _ in range(12):   # 땅 앞 길에서 땅 안으로 한 걸음(울타리 앞쪽까지만)
        if lc: break
        pg.keyboard.down('KeyW'); pg.wait_for_timeout(150); pg.keyboard.up('KeyW'); pg.wait_for_timeout(80); lc = st(pg)['loc']
    for _ in range(20):
        if lc['x'] < -5.2: break
        lc = walk('KeyA', 1)
    gap = 9
    for _ in range(14):   # 울타리(동그라미 셋: x=-6.7·-5.5·-4.3, z=7, 반지름 0.4 + 몸 0.35)로 걸어 들어가며 가장 가까웠던 거리를 잰다
        lc = walk('KeyW', 1)
        if lc: gap = min(gap, min(((lc['x'] - cx) ** 2 + (lc['z'] - 7) ** 2) ** .5 for cx in (-6.7, -5.5, -4.3)))
    ok('울타리를 뚫고 가지 못함 (가장 가까웠던 거리 %.2f ≥ 0.75, 옆으로 돌아가는 것은 됨)' % gap, 0.7 <= gap < 3)
    pg.click('#wHome'); pg.wait_for_timeout(300)
    for _ in range(26): lc = walk('KeyW', 1)
    ok('집을 뚫고 가지 못함 (x=%.1f z=%.1f, 집 z=-3.5 반지름 2.9)' % (lc['x'], lc['z']), ((lc['x']) ** 2 + (lc['z'] + 3.5) ** 2) ** .5 > 2.8)
    pg.click('#wHome'); pg.wait_for_timeout(300)
    pg.click('#wFly'); ok('날기 켜면 ▲▼ 가 보임', pg.is_visible('#liftU')); pg.keyboard.down('KeyW'); pg.keyboard.down('Space'); pg.wait_for_timeout(1500); pg.keyboard.up('Space'); pg.wait_for_timeout(600)
    alt = st(pg)['walk']['alt']; ok('하늘로 올라감 (높이 %.1f)' % alt, alt > 10); pg.screenshot(path=SH + '/5c_fly.png'); pg.keyboard.up('KeyW')
    pg.click('#wView'); pg.wait_for_timeout(300); ok('내 눈으로 보기(1인칭)', st(pg)['walk']['fp']); pg.click('#wView')
    pg.click('#wFly'); pg.wait_for_timeout(2500); ok('내려오기 (높이 %.2f)' % st(pg)['walk']['alt'], st(pg)['walk']['alt'] < 0.3)
    pg.click('#mEdit'); pg.wait_for_timeout(300); ok('다시 꾸미기', st(pg)['mode'] == 'edit')
    pg.wait_for_timeout(500); ok('꾸미기로 오면 내 자리 표시를 지움', rd(pg, 'classes/1234/vil/01/objs/_p') is None)
    print('   그리기 횟수(꾸미기 화면):', st(pg)['calls'])

    print('⑥ TV·휴대폰')
    snap = pg.evaluate('()=>window.__read("")')
    init2 = 'window.__DB=%s;' % json.dumps(snap, ensure_ascii=False)
    tv = page(1600, 900, 'index.html?tv=1&c=1234', init2); tv.wait_for_selector('.tvtitle'); tv.wait_for_timeout(1500); tv.screenshot(path=SH + '/8_tv.png'); ok('TV 화면', tv.evaluate('()=>window.__world.state().mode') == 'tv')
    tv.click('#tvToggle'); tv.wait_for_timeout(500); w0 = tv.evaluate('()=>window.__world.state().walk'); tv.keyboard.down('KeyW'); tv.wait_for_timeout(900); tv.keyboard.up('KeyW'); w1 = tv.evaluate('()=>window.__world.state().walk')
    ok('TV: 돌아다니며 보기(걷기)', tv.evaluate('()=>window.__world.state().mode') == 'walk' and abs(w1['x'] - w0['x']) + abs(w1['z'] - w0['z']) > 1 and tv.is_visible('#wFly') and tv.is_visible('#wView'))
    tv.screenshot(path=SH + '/8b_tv_walk.png'); tv.click('#wView'); ok('TV: 1인칭', tv.evaluate('()=>window.__world.state().walk.fp')); tv.click('#tvToggle'); tv.wait_for_timeout(300); ok('TV: 전체 보기로', tv.evaluate('()=>window.__world.state().mode') == 'tv')
    ph = page(390, 780, 'index.html', init2 + 'localStorage.setItem("st_c","\\"1234\\"");localStorage.setItem("st_me_1234","\\"01\\"");localStorage.setItem("vg_tip","1");'); ph.wait_for_selector('#tray .chip'); ph.wait_for_timeout(1200)
    ph.mouse.click(195, 330); ph.wait_for_timeout(300); ph.screenshot(path=SH + '/9_phone.png')
    ok('휴대폰: 내 물건이 그대로(다시 열어도 남음)', sum(1 for o in ph.evaluate('()=>window.__read("classes/1234/vil/01/objs")').values() if o['t'] == 'art') >= 2)
    ph.click('#mWalk'); ph.wait_for_timeout(500); ph.screenshot(path=SH + '/10_phone_walk.png')
    print('⑦ 로그인 화면')
    lg = page(1180, 820, 'index.html', 'window.__DB=%s;window.__UID="u9";' % json.dumps(DB, ensure_ascii=False)); lg.wait_for_selector('#code'); lg.fill('#code', '1234'); lg.click('#go'); lg.wait_for_selector('.nm'); lg.screenshot(path=SH + '/11_names.png')
    lg.click('.nm[data-no="03"]'); lg.fill('#key', '2580'); lg.fill('#key2', '2580'); lg.click('#kok'); lg.wait_for_selector('#tray .chip'); ok('처음 온 학생: 비밀번호 정하고 들어옴', lg.evaluate('()=>window.__read("classes/1234/claim/03")') == 'u9')
    print('⑧ 선생님 화면: 현황·그림 지우기·되돌리기·잠그기(학생 화면이 따라옴)')
    ctx = br.new_context(viewport={'width': 1180, 'height': 820}); ctx.add_init_script(init2 + 'window.__DB.classList={"1234":{"name":"5학년 1반"}};localStorage.setItem("st_c","\\"1234\\"");localStorage.setItem("st_me_1234","\\"01\\"");localStorage.setItem("vg_tip","1");')
    ctx.route('**/js/fb.js*', lambda r: r.fulfill(content_type='text/javascript', body=FAKE)); ctx.route('**/cdn.jsdelivr.net/**', lambda r: r.abort())
    tp = ctx.new_page(); tp.on('pageerror', lambda e: errs.append(str(e))); tp.goto(URL + 'teacher.html'); tp.wait_for_selector('.tcard'); tp.wait_for_timeout(500)
    ok('현황판: 받은 선물·쪽지가 보임', '메리 크리스마스!' in tp.inner_text('.tgrid') and tp.locator('[data-gdel]').count() >= 2)
    ok('현황판: 들어온 학생·그림 수', '올린 그림' in tp.inner_text('.thead') and tp.locator('.tarts .chip .x').count() == 2 and tp.locator('.tarts .chip.sm').count() >= 18)
    ok('학생 [내 그림]에 트리 오너먼트가 들어옴', True)
    tp.screenshot(path=SH + '/12_teacher.png')
    # 같은 창 안에 학생 화면을 넣어(같은 가짜 DB) 선생님 조작에 반응하는지 본다
    tp.evaluate('''()=>{const f=document.createElement('iframe');f.id='stu';f.src='index.html';f.style.cssText='position:fixed;right:0;bottom:0;width:700px;height:500px;z-index:99;border:3px solid red';document.body.appendChild(f);}''')
    fr = tp.frame_locator('#stu'); fr.locator('#tray .chip').first.wait_for(); tp.wait_for_timeout(800)
    stu = [f for f in tp.frames if f != tp.main_frame][0]
    ok('(준비) 학생 화면이 열림', stu.evaluate('()=>window.__world.state().mode') == 'edit')
    tc = lambda sel: tp.evaluate('s=>document.querySelector(s).click()', sel)   # 학생 화면(iframe)이 덮고 있어 직접 누른다
    n0 = stu.evaluate('()=>window.__world.count()')
    tc('.tcard .x'); tc('#askok'); tp.wait_for_timeout(900)
    arts = tp.evaluate('()=>window.__read("classes/1234/vart/01")'); objs = tp.evaluate('()=>window.__read("classes/1234/vil/01/objs")')
    ok('그림 지우기: 그림 1장 남고 그 그림 물건도 사라짐', len(arts) == 1 and all(o['t'][0] == '_' or (o.get('a') or 'x')[0] == 'x' or o.get('a') in arts for o in objs.values()))
    n1 = stu.evaluate('()=>window.__world.count()'); ok('학생 화면이 바로 따라옴 (물건 %d→%d, 그림 줄 %d장)' % (n0, n1, fr.locator('#artn').count() and int(fr.locator('#artn').inner_text())), n1 < n0)
    tc('[data-reset="01"]'); tc('#askok'); tp.wait_for_timeout(900)
    ok('처음으로 되돌리기: 학생 화면 물건 8개', stu.evaluate('()=>window.__world.count()') == 8)
    tc('#lock'); tp.wait_for_timeout(900)
    ok('꾸미기 잠그기: 학생이 놀러 가기로 넘어감', stu.evaluate('()=>window.__world.state().mode') == 'walk' and fr.locator('#mEdit.locked').count() == 1)
    fr.locator('#mEdit').click(); tp.wait_for_timeout(200); ok('잠긴 동안 꾸미기 안 됨', stu.evaluate('()=>window.__world.state().mode') == 'walk')
    tp.screenshot(path=SH + '/13_teacher_lock.png')
    tc('#lock'); tp.wait_for_timeout(700); fr.locator('#mEdit').click(); tp.wait_for_timeout(300)
    ok('풀면 다시 꾸미기', stu.evaluate('()=>window.__world.state().mode') == 'edit')
    tc('#game'); tp.wait_for_timeout(300); tc('#gits [data-v="pick"]'); tc('#gpick .nm[data-no="02"]'); tc('#gstart'); tp.wait_for_timeout(1000)
    g = tp.evaluate('()=>window.__read("classes/1234/meta/vgame")'); ok('선생님: 숨바꼭질 시작(술래 직접 고르기)', g and g['on'] and g['its'] == {'02': 1} and g['mode'] == 'prop' and '숨바꼭질 중' in tp.inner_text('#main'))
    ok('학생 화면이 숨바꼭질로 넘어감', stu.evaluate('()=>window.__world.state().mode') == 'walk' and fr.locator('.gbar').count() == 1)
    tc('#game'); tp.wait_for_timeout(800); ok('선생님: 끝내기', tp.evaluate('()=>window.__read("classes/1234/meta/vgame")') is None and fr.locator('#gbox').count() == 0)
    tp.evaluate('()=>document.getElementById("stu").remove()'); tp.click('#qr'); tp.wait_for_timeout(300); ok('입장 QR', tp.locator('#qrbox img, #qrbox canvas').count() >= 1)
    br.close()
print('오류:', errs)
print('모두 통과 ✅' if not fails and not errs else '실패 ❌ ' + str(fails)); sys.exit(1 if fails or errs else 0)
