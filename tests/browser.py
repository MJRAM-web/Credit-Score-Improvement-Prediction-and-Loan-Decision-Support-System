from playwright.sync_api import sync_playwright,expect
from pypdf import PdfReader
import json,os,secrets,urllib.request,sys,uuid
from pathlib import Path
live='live' in sys.argv
def emu(path,data=None):
    request=urllib.request.Request('http://127.0.0.1:9099/'+path,data=json.dumps(data).encode() if data else None,headers={'Content-Type':'application/json'})
    return json.load(urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request))
log=[]
mode='connected' if live else 'offline'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox','--disable-gpu'])
 for w in [1366,390]:
    pg=b.new_page(viewport={'width':w,'height':940})
    pg.set_default_timeout(5000)
    errors=[];pg.on('pageerror',lambda e:errors.append(str(e)[:160]))
    pg.goto('http://127.0.0.1:3018/' if live else Path('Module_18.html').resolve().as_uri())
    def shot(k):
        pg.evaluate('scrollTo(0,0)')
        pg.screenshot(path=f'tests/{mode}-{k}-{w}.png',full_page=True)
    def width():
        assert pg.evaluate('document.documentElement.scrollWidth')<=w,pg.url
    def goto(k):
        if w<880:pg.click('#menu')
        pg.click('nav a[href="#'+k+'"]')
        pg.wait_for_url('**#'+k)
    if live:
        pg.wait_for_selector('#guest');shot('signin')
        email=uuid.uuid4().hex+'@example.test'
        pg.fill('#email',email);pg.fill('#password',secrets.token_urlsafe(24));pg.click('#register')
        expect(pg.locator('#message')).to_contain_text('Verification link requested')
        code=next(z['oobCode'] for z in emu('emulator/v1/projects/demo-credit-lab/oobCodes')['oobCodes'] if z['email']==email)
        emu('identitytoolkit.googleapis.com/v1/accounts:update?key=demo',{'oobCode':code})
        pg.click('#refresh')
    assert not errors,errors
    pg.on('dialog',lambda d:d.accept())
    pg.wait_for_selector('#add')
    def pdf(alias,source,total,need,filename=None):
        pg.click('#exportPdf');width()
        pg.fill('#alias',alias)
        with pg.expect_download() as f:pg.click('#getPDF')
        file=f.value.path()
        pages=[x.extract_text() for x in PdfReader(file).pages]
        assert len(pages)==total and all(source in x for x in pages)
        assert alias in pages[0] and all(v in pages[0] for v in need),pages[0]
        assert '@example.test' not in ''.join(pages)
        if filename:Path(filename).write_bytes(file.read_bytes())
    if live:pg.click('#toggle')
    pdf('Student 01','FICTIONAL EXAMPLE',2,['15.00%','13.60%','-13.10 pp','2 of 6'],'Example_Report.pdf' if not live and w==1366 else None)
    expect(pg.locator('.progressPlot')).to_have_count(2)
    width();shot('progress')
    pg.select_option('#metric','use');pg.select_option('#modelFilter','core');pg.select_option('#period','3')
    expect(pg.locator('#savedList summary')).to_contain_text('3 saved')
    pdf('Filtered','FICTIONAL EXAMPLE',2,['Loan difficulty','Credit utilisation','Saved estimates: 3','8.00%'])
    pg.click('#toggle');expect(pg.locator('.progressPlot')).to_have_count(0)
    expect(pg.locator('#exportPdf')).to_have_count(0)
    pg.click('#add')
    now=pg.input_value('#month')
    y,m=map(int,now.split('-'))
    prev=f'{y-1}-12' if m==1 else f'{y}-{m-1:02}'
    for i,month in enumerate([prev,now,now]):
        if i:pg.click('#add')
        pg.fill('#month',month);pg.select_option('#bandLog',str(min(i,1)))
        pg.fill('#delayLog',str(3-i*3));pg.fill('#useLog','41.2');pg.click('#commit')
        if i<2:expect(pg.locator('.edit')).to_have_count(i+1)
        else:expect(pg.locator('#message')).to_contain_text('already exists');pg.click('#cancel')
    expect(pg.locator('.progressTiles')).to_contain_text('Up 1')
    pg.locator('.edit').first.click();pg.fill('#useLog','33.3');pg.click('#commit')
    expect(pg.locator('.progressTiles')).to_contain_text('33.3%')
    if live:pg.reload();expect(pg.locator('.progressTiles')).to_contain_text('33.3%')
    source='ACCOUNT RECORDS' if live else 'OFFLINE SESSION'
    pdf('Student 02',source,2,['33.3%','-7.90 pp','No saved estimates'])
    with pg.expect_download() as d:pg.click('#exportMonths')
    assert now+',Standard,0,33.3' in d.value.path().read_text()
    pg.locator('.delMonth').first.click();expect(pg.locator('.edit')).to_have_count(1)
    goto('home');pg.wait_for_selector('#explore');width();shot('home')
    pg.click('#explore');pg.wait_for_selector('#useBudget');width();shot('finance')
    assert '22,669.14' in pg.inner_text('#results')
    pg.select_option('#plan','prepaidA');assert pg.locator('#rows tbody tr').count()==54
    with pg.expect_download() as d:pg.click('#csv')
    assert len(d.value.path().read_text().splitlines())==55
    pg.click('#useBudget');pg.wait_for_selector('#results table')
    assert pg.input_value('#f_emiA')=='10624' and pg.input_value('#f_emiB')=='8301'
    width()
    goto('score');pg.wait_for_selector('#useScore');width()
    pg.click('#useScore');pg.wait_for_selector('#results table')
    assert pg.input_value('#f_prior')=='24';width()
    pg.fill('#f_goal','36');pg.click('#go');pg.wait_for_selector('#results [role=alert]')
    pg.click('#restore');pg.wait_for_selector('#results table')
    goto('card');pg.wait_for_selector('#save');width()
    assert '63.03%' in pg.inner_text('#results')
    pg.select_option('#variant','card_ratio');pg.wait_for_selector('#save');width()
    pg.fill('#f_paid0','');pg.select_option('#variant','card')
    assert pg.input_value('#f_paid0')=='' and pg.locator('#save').count()==0
    pg.fill('#f_paid0','0');pg.click('#go');pg.wait_for_selector('#save')
    goto('core');pg.wait_for_selector('#save');width();shot('review')
    assert '10.54%' in pg.inner_text('#results')
    for k in ['expanded','external','core']:
        pg.select_option('#variant',k);pg.wait_for_selector('#save');width()
    pg.fill('#f_years','');pg.select_option('#variant','external')
    for f in ['years','queries','priceMissing','s2','s3']:assert pg.input_value('#f_'+f)=='',f
    assert pg.locator('#save').count()==0
    pg.click('#go');assert pg.locator('#save').count()==0
    pg.fill('#f_years','0');pg.fill('#f_queries','0');pg.select_option('#f_priceMissing','0')
    pg.fill('#f_s2','0.63');pg.fill('#f_s3','0.72')
    pg.select_option('#variant','core');pg.select_option('#variant','external')
    assert pg.input_value('#f_s2')=='0.63' and pg.input_value('#f_years')=='0'
    assert pg.locator('#save').count()==0
    pg.click('#go');pg.wait_for_selector('#save')
    pg.select_option('#variant','core');pg.click('#restore');pg.wait_for_selector('#save')
    pg.fill('#f_years','60');pg.click('#go');pg.wait_for_selector('#results [role=alert]')
    pg.click('#restore');pg.wait_for_selector('#save');pg.click('#save');expect(pg.locator('#save')).to_contain_text('Saved')
    goto('progress');expect(pg.locator('#savedList summary')).to_contain_text('1 saved')
    goto('core');pg.wait_for_selector('#save');pg.fill('#f_years','2');pg.click('#go');pg.click('#save');expect(pg.locator('#save')).to_contain_text('Saved')
    goto('progress');expect(pg.locator('#savedList summary')).to_contain_text('2 saved')
    pdf('Student 03',source,2,['Saved estimates: 2','Loan difficulty','41.2%'])
    pg.click('#savedList summary');width()
    with pg.expect_download() as d:pg.click('#exportPred')
    assert d.value.path().read_text().count(',core,')==2
    pg.locator('.delPred').first.click();expect(pg.locator('#savedList summary')).to_contain_text('1 saved')
    goto('account');expect(pg.locator('#history')).to_contain_text('10.54%')
    if live:
        pg.fill('#name','Test student');pg.click('#update');expect(pg.locator('#hello')).to_contain_text('Test student')
        pg.reload();expect(pg.locator('#history')).to_contain_text('10.54%')

    pg.click('#history button');expect(pg.locator('#history')).not_to_contain_text('10.54%')
    goto('research');width()
    for i in range(1,9):
        pg.select_option('#report',str(i))
        pg.frame_locator('#paper').locator('body').get_by_text('MODULE 0'+str(i),exact=False).first.wait_for(timeout=4000)
    if live:pg.click('#logout');pg.wait_for_selector('#guest')
    assert not errors,errors
    log.append(dict(width=w,mode=mode,browser=b.version,draft_regression=True,prediction_variants=6,reports=8,transfers=2,csv_rows=54,pdf_downloads_verified=4,monthly_crud=True,duplicate_blocked=True,trend_exports=2,saved_and_removed=True,errors=errors))
    pg.close()
 b.close()
Path('tests/'+mode+'.json').write_text(json.dumps(log,indent=2))
print(log)
