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
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(15000)
 errors=[];t.on('pageerror',lambda e:errors.append(str(e)))
 t.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8091/')
 print(errors);assert t.is_visible("#changeMap") and t.evaluate("grid.volume")
 t.screenshot(path="/tmp/map.png")
 assert t.evaluate("document.documentElement.dataset.theme==='marine'")
 original=t.evaluate("total")
 for name in ['graphite','teal','silver','workstation','dark','marine']:
  t.click('#theme')
  t.click(f'#choices button[value="{name}"]')
  assert t.evaluate("document.documentElement.dataset.theme") == name
  assert t.evaluate("localStorage.getItem('strata.theme')") == name
  assert t.evaluate("total") == original
  assert not t.is_visible('#themes')
 t.click('#theme');t.keyboard.press('Escape');assert not t.is_visible('#themes')
 for attr in ['db','gain']:
  t.select_option('#attribute',attr)
  assert t.evaluate("labState.sorted.length===n")
 with t.expect_download() as d:t.click('text=Run JSON')
 assert json.load(open(d.value.path()))['version']==t.evaluate('releaseVersion')
 with t.expect_download() as d:t.click('#ribbon .ico-export')
 assert 'LS_gain_M_to_B' in open(d.value.path()).readline()
 t.click('nav [data-view=signatures]')
 assert t.is_visible('#sigWave')
 t.select_option('#sigScope','one')
 t.screenshot(path='/tmp/wavelets.png')
 t.click('nav [data-view=windows]')

 print(t.inner_text('#winMessage'),errors)
 assert t.is_visible('#preMap')
 t.screenshot(path='/tmp/window.png',full_page=True)
 t.select_option('#target','1');t.click('#preMap')
 assert t.evaluate('winResult.results.length===2')
 with t.expect_download() as d:t.click('text=All maps CSV')
 import csv
 rows=list(csv.reader(open(d.value.path())))
 assert len(rows)==7681 and float(rows[1][12])==t.evaluate('winResult.results[0].rows[0][0][0]')
 t.click('#editWindows')
 t.select_option('#winList .row:first-child select',index=1)
 t.fill('#winList .from >> nth=0','10');t.fill('#winList .to >> nth=0','100')
 t.set_input_files('#pickFile',dict(name='bed.csv',mimeType='text/csv',buffer=b'trace,time_ms\n1,1250\n2,1260'))
 t.wait_for_selector('#clearBed')
 t.click('text=Apply windows')
 t.click('#editOperator')
 t.select_option('#train','0')
 t.click('text=Recalculate')
 assert t.is_visible('#previewAmp')
 t.screenshot(path='/tmp/popup.png')
 t.click('text=Apply operator')
 assert t.evaluate("auditRows()[0].comparisonTraces===2")
 assert t.evaluate("auditRows()[1].role.label==='Disjoint support'")
 assert t.is_visible('#postMap')
 with t.expect_download() as d:t.click('text=Operator CSV')
 assert len(open(d.value.path()).readlines())==10
 with t.expect_download() as d:t.click('text=Spectra CSV')
 assert len(open(d.value.path()).readlines())==514
 t.click('#editOperator');t.select_option('#train','off');t.click('text=Recalculate');t.keyboard.press('Escape')
 assert t.is_visible('#phasePlot') and t.evaluate("winResult.config.train==='0'")

 assert t.evaluate('winResult.results[0].ranges[0][0]===30&&winResult.results[0].ranges[1][0]===35&&winResult.results[0].rows[2]===null')

 t.click("#preMap",position={"x":120,"y":150});assert t.evaluate("k<1920")
 t.click("text=Projects");t.click("#storeProject");t.wait_for_selector("#saved button:first-of-type");t.on("dialog",lambda d:d.accept());t.click("#saved button:first-of-type");assert t.evaluate("grid.volume")
 assert t.evaluate("winResult.config.train==='0' && winResult.results[0].operator.coefficients.length===9")
 t.click("nav [data-view=frequency]");assert t.evaluate("spectra.length===3")
 assert t.evaluate("(()=>{let a=spectrum(Array.from({length:256},(_,i)=>Math.sin(2*Math.PI*16*i/256)));return a.indexOf(Math.max(...a))===16&&Math.abs(a[16]-1)<.001})()")
 t.click(".release");t.click("text=Explore trace QC");assert t.is_visible("#quality");t.click("nav [data-view=sections]")
 print(errors,t.locator('#summary').inner_text())
 t.screenshot(path='/tmp/check.png')
 t.click('text=Auto-align');assert t.evaluate('s===-1 && total[0]<before[0]')
 assert t.evaluate('gateEnd===m-1 && h===m-2')
 t.fill('#shift','0');t.locator('#shift').blur()
 assert t.evaluate('h===m-1')
 t.click('text=Auto-align')
 t.click('#zoom');t.click('nav [data-view=quality]');t.click('#only');t.click('nav [data-view=report]')
 with t.expect_download() as d:t.click('text=Download JSON')
 report=json.load(open(d.value.path()))
 assert report['shiftSamples']==-1 and report['version']==t.evaluate('releaseVersion')
 assert report['gateSamples']==359 and report['alignment']['shift']==-1
 t.screenshot(path='/tmp/report.png')
 for ext,buf in [('csv',b'1,2\n3,4\n5,6'),('sgy',seg())]:
  t.click('#ribbon .ico-import')
  for id in ['base','mon']:t.set_input_files('#'+id,dict(name='sample.'+ext,mimeType='application/octet-stream',buffer=buf))
  t.click('#analyze');t.wait_for_selector('#modal',state='hidden');print(t.evaluate('[total,sourceInfo]'));assert t.evaluate('total[0]===0&&total[2]>.999')
 t.click("nav [data-view=quality]")
 with t.expect_download() as d:t.click('#ribbon .ico-export')
 assert 'IL 123/1' in open(d.value.path()).read()
 t.click('#ribbon .ico-demo');t.set_viewport_size(dict(width=390,height=840));assert t.evaluate('document.body.scrollWidth')==390
 assert not errors,errors
 t.wait_for_selector('#explorer',state='hidden')
 t.screenshot(path='/tmp/mobile.png')
 gridfile=bytearray(seg())
 for il in [124,125]:
  for xl in [1,2]:
   h=bytearray(240)
   struct.pack_into('>ii',h,188,il,xl)
   gridfile+=h+struct.pack('>ffff',1,-2,3,-4)
 t.click('#ribbon .ico-import')
 for id in ['base','mon']:t.set_input_files('#'+id,dict(name='grid.sgy',mimeType='application/octet-stream',buffer=bytes(gridfile)))
 t.click('#analyze');t.wait_for_selector('#modal',state='hidden')
 assert t.evaluate('grid.volume&&grid.il.length===3&&grid.xl.length===2')
 t.click('nav [data-view=sections]');t.select_option('#direction',index=1)
 assert t.evaluate('indices.length===3&&indices[2]===5')
 assert not errors,errors

 # The user can switch datasets, edit either generator and round-trip its recipe.
 t.set_viewport_size(dict(width=1440,height=960))
 t.click('#ribbon .ico-reservoir')
 assert t.evaluate('activeModel.kind==="gas" && labState.i===1 && labState.attr==="residual"')
 t.click('#gasTour button:last-of-type')
 assert abs(t.evaluate('labState.values[k]')-10.67)<.3
 t.click('#ribbon .ico-model')
 t.select_option('#geology','graben')
 section=t.evaluate("document.querySelector('#geoPreview').toDataURL()")
 t.fill('#model-geoSeed','787')
 assert section!=t.evaluate("document.querySelector('#geoPreview').toDataURL()")
 t.fill('#model-drop','10')
 with t.expect_download() as d:t.click('#saveModel')
 params=open(d.value.path(),'rb').read()
 assert json.loads(params)['drop']==10
 t.fill('#model-drop','50');t.click('#generate')
 assert t.is_visible('#modelError')
 t.set_input_files('#modelFile',dict(name='params.json',mimeType='application/json',buffer=params))
 t.wait_for_function("document.querySelector('#model-drop').value==='10'")
 t.click('#generate')
 assert t.evaluate('activeModel.drop===10 && activeModel.geology==="graben" && activeModel.geoSeed===787')
 t.click('#ribbon .ico-model')
 t.select_option('#scenario','north');t.fill('#model-loss','75')
 t.click('#generate')
 assert t.evaluate('activeModel.loss===75 && n===3840')
 assert not t.is_visible('#gasTour')
 t.click('#ribbon .ico-demos')
 assert t.locator('#demoRows button').count()==134
 t.select_option('#demoGroup','Compaction')
 t.fill('#demoSearch','ring')
 t.click('button[value=compact-ring]')
 t.click('#editDemo')
 assert t.input_value('#geology')=='dome'
 t.click('#generate')
 t.click('#gasTour button:last-of-type')
 assert t.evaluate('activeModel.thinning===8 && labState.values[k]<-3')
 assert not errors,errors
