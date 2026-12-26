"""End-to-end full survey test with an independent SEG-Y encoder."""
from playwright.sync_api import sync_playwright
import json,math,struct,csv,sys,tempfile,pathlib
def fixture(path,monitor):
    header=bytearray(3600)
    for pos,val in [(3216,2000),(3220,256),(3224,5),(3500,256),(3502,1)]:
        struct.pack_into(">H",header,pos,val)
    traces=[]
    for delay in [0,2]:
        traces.append(struct.pack(">256f",*[math.exp(-((j-125-delay)/6)**2)-.5*math.exp(-((j-146-delay)/5)**2) for j in range(256)]))
    with path.open("wb") as f:
        f.write(header)
        for y in range(120):
            for x in range(200):
                h=bytearray(240)
                struct.pack_into(">h",h,28,2 if y==0 else 1)
                struct.pack_into(">h",h,108,1300)
                struct.pack_into(">iiii",h,180,500000+x,6700000+y,1100+y,2100+x)
                f.write(h)
                f.write(traces[int(monitor and ((x-96)/52)**2+((y-63)/28)**2<1)])
with sync_playwright() as p,tempfile.TemporaryDirectory() as tmp:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    t=b.new_page(viewport={'width':1550,'height':980})
    t.set_default_timeout(30000)
    errors=[]
    t.on('pageerror',lambda e:print(e) or errors.append(str(e)))
    t.on('dialog',lambda d:d.accept())
    t.goto((sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8091/')+'?demo=gas-braid')
    def ready():
        t.wait_for_function("!document.getElementById('scanGo').disabled")
        print(t.inner_text('#scanStatus'))
        assert t.is_visible('#scanBody')
        t.wait_for_function("document.getElementById('scanFenceName').textContent.includes('bins')")
    t.click('#surveyLaunch')
    ready()
    assert t.evaluate("document.getElementById('scanVintage').selectedIndex===3")
    section=t.locator('#scanSection').bounding_box()
    for pane in [0,1,2]:
        t.mouse.click(section['x']+55+(pane+.37)*(section['width']-78)/3,section['y']+70)
        assert '4135' in t.inner_text('#scanBin')
    t.screenshot(path='/tmp/survey-demo.png')
    t.click('#scanFiles')
    for id in ['base','mon']:
        path=pathlib.Path(tmp)/(id+'.sgy')
        fixture(path,id=='mon')
        t.set_input_files('#'+id,str(path))
    t.fill('#block-start','17')
    t.fill('#block-end','240')
    t.click('#scanImport')
    ready()
    assert t.is_disabled('#scanOpen')
    t.select_option('#scanAttribute','delay')
    t.click('#scanPeak')
    with t.expect_download() as d:t.click('#scanCSV')
    rows=list(csv.DictReader(open(d.value.path())))
    assert len(rows)==24000 and rows[0]['Delay_QC']=='dead or dummy'
    assert abs(float(rows[63*200+96]['Delay_ms'])-4)<.05
    box=t.locator('#scanMap').bounding_box()
    def pt(x,y):
        return box['x']+55+(box['width']-78)*(x+.5)/200,box['y']+12+(box['height']-52)*(y+.5)/120
    t.mouse.move(*pt(80,55));t.mouse.down();t.mouse.move(*pt(110,70),steps=6);t.mouse.up()
    print(t.inner_text('#scanSelection'))
    t.wait_for_timeout(700)
    t.screenshot(path='/tmp/survey-field.png')
    with t.expect_download() as d:t.click('#scanJSON')
    report=json.load(open(d.value.path()))
    assert report['area']['traces']==496 and abs(report['area']['mean']-4)<.05
    assert report['delayQC']['dead or dummy']==200 and report['registration']['comparedCDPs']==24000
    t.click('#scanOpen')
    t.wait_for_selector('#scanDesk',state='hidden')
    print(t.evaluate('[n,m,t0,surveyAudit?.sourceTraces?.slice(0,3),labState.attr,labState.values[k]]'))
    assert t.evaluate("n===496 && m===224 && t0===1332 && surveyAudit.sourceTraces[31]===11281 && Math.abs(labState.values[k]-4)<.05")
    t.click('#deliveryButton')
    with t.expect_download() as d:t.click('#delivery button:text-is("All intervals CSV")')
    table=list(csv.DictReader(open(d.value.path())))
    assert table[31]['Baseline_source_trace']=='11281' and table[31]['Monitor_source_trace']=='11281'
    assert not errors,errors
    print('Survey navigation and original trace mapping passed')
