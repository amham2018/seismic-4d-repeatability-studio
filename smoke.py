import sys,struct,json
from playwright.sync_api import sync_playwright
def seg():
 b=bytearray(3600)
 for pos,v in [(3216,2000),(3220,4),(3224,5),(3500,256)]:struct.pack_into('>H',b,pos,v)
 for x in [1,2]:
  h=bytearray(240)
  struct.pack_into('>ii',h,188,123,x)
  b+=h+struct.pack('>ffff',1,-2,3,-4)
 return bytes(b)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(5000)
 errors=[];t.on('pageerror',lambda e:errors.append(str(e)))
 t.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8091/')
 t.click(".release");t.click("text=Explore trace QC");assert t.is_visible("#quality");t.click("nav [data-view=sections]")
 print(errors,t.locator('#summary').inner_text())
 t.screenshot(path='/tmp/check.png')
 t.click('text=Auto-align');assert t.evaluate('s===-1 && total[0]<before[0]')
 t.click('#zoom');t.click('nav [data-view=quality]');t.click('#only');t.click('nav [data-view=report]')
 with t.expect_download() as d:t.click('text=Download JSON')
 assert json.load(open(d.value.path()))['shiftSamples']==-1
 for ext,buf in [('csv',b'1,2\n3,4\n5,6'),('sgy',seg())]:
  t.click('text=Import surveys')
  for id in ['base','mon']:t.set_input_files('#'+id,dict(name='sample.'+ext,mimeType='application/octet-stream',buffer=buf))
  t.click('#analyze');t.wait_for_selector('#modal',state='hidden');print(t.evaluate('[total,sourceInfo]'));assert t.evaluate('total[0]===0&&total[2]>.999')
 with t.expect_download() as d:t.click('text=Export CSV')
 assert 'IL 123/1' in open(d.value.path()).read()
 t.click('text=Reset demo');t.set_viewport_size(dict(width=390,height=840));assert t.evaluate('document.body.scrollWidth')==390
 assert not errors,errors
