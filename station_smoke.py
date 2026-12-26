"""Linked views, slice amplitudes, region membership, project round trip."""
import sys,csv,json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1536,'height':960})
 errors=[]
 t.on('pageerror',lambda e:errors.append(e.stack) or print(e.stack))
 t.on('dialog',lambda d:d.accept())
 t.goto((sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8091/')+'?demo=gas-braid')
 t.wait_for_selector('#station canvas')
 t.screenshot(path='/tmp/Strata7.png')
 assert t.locator('#station canvas:visible').count()==4
 previous=t.evaluate('k')
 t.keyboard.press('ArrowRight')
 assert previous!=t.evaluate('k')
 t.keyboard.press('ArrowLeft')
 assert previous==t.evaluate('k')
 t.click('#wsGate')
 assert t.evaluate('station.save().length<m')
 t.select_option('#wsAxis',index=1)
 t.click('#wsNext')
 assert t.evaluate('axis===1 && indices.length===grid.il.length')
 t.select_option('#attribute','timeDiff')
 t.click('#station .wsPlot canvas >> nth=1',position={'x':240,'y':85})
 assert t.evaluate('labState.fixedTime && labState.values[k]===B[station.save().sample][k]-A[station.save().sample][k]')
 with t.expect_download() as f:t.click('text=Run JSON')
 assert json.load(open(f.value.path()))['sliceTimeMs']==t.evaluate('time(station.save().sample)')
 t.select_option('#attribute','residual')
 t.click('#wsReview')
 assert t.is_visible('#wsList button')
 with t.expect_download() as f:t.click('#wsCSV')
 rows=list(csv.DictReader(open(f.value.path())))
 assert rows and all(abs(float(r['Value']))>=float(r['Min_abs']) for r in rows)
 t.locator('#wsList button').first.click()
 assert float(rows[0]['Peak'])==t.evaluate('labState.values[k]')
 t.select_option('#wsLayout','qc')
 assert t.is_visible('#wavePair') and t.is_visible('#changeMap')
 for layout in ['one','pair','quad']:
  t.select_option('#wsLayout',layout)
  assert t.locator('#station canvas:visible').count()=={'one':1,'pair':2,'quad':4}[layout]
 select='#station .viewport select >> nth=0'
 for i in [5,4,3]:t.select_option(select,index=i)
 t.click('#wsPin')
 with t.expect_download() as f:t.click('#wsImage')
 assert open(f.value.path(),'rb').read(4)==b'\x89PNG'
 previous=t.evaluate('station.save()')
 t.click('#ribbon .ico-folder');t.click('#storeProject')
 t.click('#saved button:first-of-type')
 t.wait_for_selector('#library',state='hidden')
 assert t.evaluate('station.save()')==previous
 assert not errors,errors
 print('Station passed, anomaly bins',len(rows))
