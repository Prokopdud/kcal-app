# Kontrola okraju karet, radku a textu ve vzhledu Sklo s Mission.
# Spusteni z korene repozitare: python3 -m http.server 8731
# python3 os2027/browser-check-look.py [chromium,webkit] [http://localhost:8731]

import sys,json,os
from playwright.sync_api import sync_playwright
CHECK = r'''
() => {
 const screen = document.getElementById('screen-os2027');
 const issues = [];
 const vw = document.documentElement.clientWidth;
 const frame = document.querySelector('.phone');
 const fr = frame ? frame.getBoundingClientRect() : {left:0,right:vw};
 const leftLimit = Math.max(0, fr.left), rightLimit = Math.min(vw, fr.right);
 const wrap = screen.querySelector('.os-wrap');
 const wr = wrap ? wrap.getBoundingClientRect() : {left:leftLimit,right:rightLimit};
 const visible = e => {
   if (!e.checkVisibility({checkOpacity:false,checkVisibilityCSS:true})) return false;
   const r=e.getBoundingClientRect(); return r.width>0 && r.height>0;
 };
 const name = e => e.tagName.toLowerCase() + (e.id?'#'+e.id:'') + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className || '').trim().replace(/\s+/g,'.') + ' "' + (e.textContent||'').trim().replace(/\s+/g,' ').slice(0,55)+'"';
 const selector = '.os-card,.os-check-row,.os-mini-widget,.os-goal-item,.os-topbar,[data-oe-block],.gm-panel,.gm-row,.gm-hero,.gm-area,.gm-area-hero,.gm-journey,.gm-journey-card,.gm-goal,.gm-tabs,.gm-tab,.gm-chips,.gm-seg,.gm-seg-btn,.gm-week-scroll,.gm-gap,.gm-back,.oe-addbar,.oe-more,.gm-panel-head,.gm-area-txt,.gm-spark,.gm-photos';
 const items = new Set(screen.querySelectorAll(selector));
 let checked=0;
 for (const e of items) {
   if (!visible(e)) continue;
   if (e.closest('.os-drawer,.oe-host,.oe-sheet')) continue;
   const sc=e.parentElement && e.parentElement.closest('.gm-week-scroll,.gm-chips');
   if(sc && screen.contains(sc)) continue;
   checked++;
   const r=e.getBoundingClientRect();
   if(r.right > rightLimit+1 || r.left < leftLimit-1 || r.right > wr.right+1 || r.left < wr.left-1) {
      issues.push({type:'edge',el:name(e),left:Math.round(r.left),right:Math.round(r.right),limit:[Math.round(wr.left),Math.round(wr.right)]});
      continue;
   }
   const card=e.parentElement.closest('.os-card,.gm-panel,.gm-hero,.gm-area,.gm-area-hero,.gm-journey,.gm-row,.gm-journey-card');
   if(card && screen.contains(card)) {
      const c=card.getBoundingClientRect();
      if(r.right>c.right+1 || r.left<c.left-1) issues.push({type:'outside-card',el:name(e),left:Math.round(r.left),right:Math.round(r.right),card:name(card),limit:[Math.round(c.left),Math.round(c.right)]});
   }
 }
 // Text must fit its own card or tab, including content clipped inside a card.
 const walker=document.createTreeWalker(screen,NodeFilter.SHOW_TEXT);
 let n;
 while((n=walker.nextNode())) {
   if(!n.textContent.trim()) continue;
   const e=n.parentElement;
   if(!e || !visible(e) || e.closest('.os-drawer,.oe-host,.oe-sheet,svg,.gm-week-scroll,script,style')) continue;
   const chipScroll=e.closest('.gm-chips');
   if(chipScroll) continue;
   const card=e.closest('.os-card,.gm-panel,.gm-hero,.gm-area,.gm-area-hero,.gm-journey,.gm-row,.gm-journey-card,.gm-tab,.os-topbar');
   if(!card) continue;
   const range=document.createRange(); range.selectNodeContents(n);
   const c=card.getBoundingClientRect();
   for(const r of range.getClientRects()) {
     if(!r.width || !r.height) continue;
     if(r.right>c.right+1.5 || r.left<c.left-1.5 || r.right>rightLimit+1 || r.left<leftLimit-1) {
       issues.push({type:'text',el:name(e),text:n.textContent.trim().slice(0,70),left:Math.round(r.left),right:Math.round(r.right),limit:[Math.round(c.left),Math.round(c.right)]});
       break;
     }
   }
 }
 return {checked,issues};
}
'''
BOTTOM=r"""() => {
 const sc=document.getElementById('screens');
 const screen=document.getElementById('screen-os2027');
 const wrap=screen.querySelector('.os-wrap');
 const obstacles=['.tabbar-pill','#tab-plus'].map(s=>document.querySelector(s)).filter(e=>e && e.getBoundingClientRect().height);
 const top=Math.min(...obstacles.map(e=>e.getBoundingClientRect().top));
 let last=null,lastEl=null;
 for(const e of wrap.querySelectorAll('.os-card,.gm-panel,.gm-row,.gm-hero,.gm-area,.gm-area-hero,.gm-journey,.gm-back,button,input,p')){
   if(!e.checkVisibility() || e.closest('.os-drawer,.oe-host,.oe-sheet,.gm-week-scroll'))continue;
   const r=e.getBoundingClientRect(); if(!r.width||!r.height)continue;
   if(last===null || r.bottom>last){last=r.bottom;lastEl=e;}
 }
 return {last:last===null?null:Math.round(last),bottomTop:Math.round(top),clear:last===null||last<=top+1,
 lastText:lastEl?(lastEl.textContent||'').trim().replace(/s+/g,' ').slice(0,60):'',scroll:sc.scrollTop,max:sc.scrollHeight-sc.clientHeight};
}"""
def scroll_end(pg):
 pg.evaluate("""() => {const s=document.getElementById('screens'); s.scrollTop=s.scrollHeight; window.scrollTo(0,document.documentElement.scrollHeight);}""")
 pg.wait_for_timeout(200)
def main():
 engines=sys.argv[1].split(',') if len(sys.argv)>1 else ['chromium','webkit']
 failures=[]
 base=(sys.argv[2] if len(sys.argv)>2 else 'http://localhost:8731').rstrip('/')
 with sync_playwright() as p:
  for engine in engines:
   b=p.chromium.launch(**({'executable_path':'/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})) if engine=='chromium' else p.webkit.launch()
   for name,w,h in [('iphone',390,844),('ipad',820,1180),('ipadland',1180,820)]:
    ctx=b.new_context(viewport={"width":w,"height":h},has_touch=True,service_workers='block',reduced_motion='reduce')
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto(base+'/index.html?nahled=1')
    pg.wait_for_selector('#screen-os2027.active');pg.wait_for_timeout(500)
    def check(label):
      pg.evaluate("document.getElementById('screens').scrollTop=0")
      pg.wait_for_timeout(450)
      r=pg.evaluate(CHECK)
      scroll_end(pg)
      bt=pg.evaluate(BOTTOM)
      row={"engine":engine,"vp":name,"view":label,"checked":r['checked'],"issues":r['issues'],"bottom":bt}
      if r['issues'] or not bt['clear']: failures.append(row)
      print(json.dumps(row,ensure_ascii=False),flush=True)
    for tab in ['prehled','dnes','tyden','rok','oblasti']:
      pg.locator(f'.gm-tabs [data-gm-tab="{tab}"]').click()
      check(tab)
      if tab=='prehled':
        chip=pg.locator('.gm-chips .gm-chip').first
        if chip.inner_text().strip()!='Vše':failures.append('filter label')
        pg.locator('.gm-chips [data-gm-area-jump]').first.click()
        if pg.locator('[data-gm-area-back]').count()!=1:failures.append('area filter')
        pg.locator('.gm-tabs [data-gm-tab="prehled"]').click()
        pg.locator('.gm-chips .gm-chip').first.click()
        if pg.evaluate("document.querySelector('#screen-os2027').dataset.gmTab")!='prehled':failures.append('all filter')
      if tab=='tyden':
        info=pg.evaluate("""() => {const s=document.querySelector('.gm-week-scroll');s.scrollLeft=s.scrollWidth;return {client:s.clientWidth,scroll:s.scrollWidth,left:s.scrollLeft,today:document.querySelector('[data-gm-plan=today]').innerText,up:(document.querySelector('.gm-upcoming')||{}).innerText}}""")
        print(engine,name,'week',json.dumps(info,ensure_ascii=False),flush=True)
        if w==390 and not (info['scroll']>info['client'] and info['left']>0):failures.append('week scroll')
        if 'Po 4. 1.' in info['today'] and pg.evaluate("new Date().toISOString().slice(0,10)")!='2027-01-04':failures.append('date leak')
        pg.evaluate("document.querySelector('.gm-week-scroll').scrollLeft=0")
        pg.click('[data-gm-day="1"]');check('tyden-den')
      if tab=='rok':
        for rv in ['ukoly','karty','cesta']:
          pg.click(f'[data-gm-rok="{rv}"]')
          if rv!='cesta':check('rok-'+rv)
      if tab=='oblasti':
        pg.locator('[data-gm-area]').first.click();check('oblast-detail')
        pg.click('[data-gm-area-back]')
    if errs:failures.append({"errors":errs,"engine":engine,"vp":name})
    ctx.close()
   b.close()
 print('FAILURES',len(failures))
 for f in failures:print(json.dumps(f,ensure_ascii=False))
 sys.exit(1 if failures else 0)
if __name__=='__main__':main()
