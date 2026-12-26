"""Independent paired SEG-Y fixtures and browser export verification."""
import csv,json,math,struct,sys,zipfile
from playwright.sync_api import sync_playwright

def fixture(monitor,conflict=False):
    data=bytearray(3600)
    for pos,v in [(3216,2000),(3220,192),(3224,5),(3500,256),(3502,1)]:
        struct.pack_into('>H',data,pos,v)
    for i in (reversed(range(20)) if monitor else range(20)):
        h=bytearray(240)
        struct.pack_into('>h',h,28,2 if monitor and i==3 else 1)
        struct.pack_into('>h',h,108,1200)
        struct.pack_into('>hh',h,114,192,2000)
        struct.pack_into('>iiii',h,180,340000+i+(5 if conflict and i==2 else 0),650000,501+i//5,101+i%5)
        values=[math.sin(.21*j)+i*.02+(.25 if monitor else 0) for j in range(192)]
        data+=h+struct.pack('>192f',*values)
    return bytes(data)

with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    t=b.new_page(viewport={'width':1550,'height':980})
    t.set_default_timeout(20000)
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.goto((sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8091/')+'?demo=gas-braid')
    t.select_option('#attribute','sliceDiff')
    t.select_option('#sliceDepth','65')
    assert t.evaluate("labState.values[k]===B[labState.sliceAt(k)][k]-A[labState.sliceAt(k)][k]")
    t.screenshot(path='/tmp/strata-6.png')
    t.click('#deliveryButton')
    t.screenshot(path='/tmp/strata-6-review.png')
    t.keyboard.press('Escape')
    t.click('#ribbon .ico-import')
    for key in ['base','mon']:
        t.set_input_files('#'+key,dict(name=key+'.sgy',mimeType='application/octet-stream',buffer=fixture(key=='mon',key=='mon')))
    t.fill('#block-start','6');t.fill('#block-end','183')
    t.click('#analyze');t.wait_for_selector('#error:has-text("headers differ")')
    t.check('#reorder');t.click('#analyze')
    t.wait_for_selector('#error:has-text("CDP coordinates differ")')
    t.set_input_files('#mon',dict(name='monitor.sgy',mimeType='application/octet-stream',buffer=fixture(True)))
    t.click('#analyze');t.wait_for_selector('#modal',state='hidden')
    assert t.evaluate('surveyAudit.excluded[3] && winResult.results[0].ranges[3]===null && n===20 && m===178 && t0===1210')
    t.click('#deliveryButton')
    assert t.locator('#performance tr').count()==3
    def fetch(selector):
        with t.expect_download() as d:t.click(selector)
        return d.value.path()
    buf=fetch('#exportSeismic').read_bytes()
    assert struct.unpack_from('>H',buf,3220)[0]==178
    assert struct.unpack_from('>h',buf,3708)[0]==1210
    for i in range(20):
        off=3600+i*(240+178*4)
        assert struct.unpack_from('>iiii',buf,off+180)==(340000+i,650000,501+i//5,101+i%5)
        assert struct.unpack_from('>h',buf,off+28)[0]==(2 if i==3 else 1)
        assert all(abs(v-(0 if i==3 else .25))<1e-6 for v in struct.unpack_from('>178f',buf,off+240))
    rows=list(csv.reader(open(fetch('#delivery button:text-is("All intervals CSV")'))))
    assert len(rows)==41 and all(len(r)==len(rows[0]) for r in rows)
    assert rows[1][5]=='20' and 'dead' in rows[4][10]
    run=json.load(open(fetch('#delivery button:text-is("Run JSON")')))
    assert run['inputAudit']['order'][0]==20 and run['seismicOutput']['samples']==178
    with zipfile.ZipFile(fetch('#bundle')) as z:
        assert z.testzip() is None and len(z.namelist())==5
        record=json.loads(z.read('run.json'))
        assert z.read(record['seismicOutput']['file'])==buf
        assert z.read('active-attributes.csv').startswith(b"Window,Trace")
    t.select_option('#productFormat','csv')
    t.select_option('#productKind','monitor')
    with zipfile.ZipFile(fetch('#bundle')) as z:
        assert z.testzip() is None
        matrix=list(csv.reader(z.read('monitor-before-FIR.csv').decode().splitlines()))
        assert len(matrix)==178 and len(matrix[0])==20 and float(matrix[0][3])==0
    assert not errors,errors
    print("Paired import, bin ordering, coordinate rejection, masking and independent SEG-Y/CSV/JSON checks passed")
