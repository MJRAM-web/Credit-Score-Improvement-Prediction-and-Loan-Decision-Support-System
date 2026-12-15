"""Run only against this project's local Auth and Firestore emulators."""
import json, os, secrets, uuid, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base='http://127.0.0.1:3018/'
local=urllib.request.build_opener(urllib.request.ProxyHandler({}))
assert json.load(local.open(base+'config'))['local'] is True
completed=[]
def passed(label):
    print(label,flush=True)
    completed.append(label)
def emu(path,body=None):
    req=urllib.request.Request('http://127.0.0.1:9099/'+path,data=json.dumps(body).encode() if body else None,headers={'Content-Type':'application/json'})
    return json.load(local.open(req))
def session(pg,user=None):
    if user is None:
        email=uuid.uuid4().hex+'@example.test'
        password=secrets.token_urlsafe(24)
    else:email,password=user
    pg.fill('#email',email);pg.fill('#password',password)
    if user:pg.click('#login')
    else:
        pg.click('#register')
        expect(pg.locator('#message')).to_contain_text('Verification link requested')
        token=next(x['oobCode'] for x in emu('emulator/v1/projects/demo-credit-lab/oobCodes')['oobCodes'] if x['email']==email)
        emu('identitytoolkit.googleapis.com/v1/accounts:update?key=demo',{'oobCode':token})
        pg.click('#refresh')
    pg.wait_for_selector('#add')
    return email,password
def write(pg,amount,new=False):
    pg.click('#add' if new else '.edit')
    pg.select_option('#bandLog','1');pg.fill('#delayLog','2');pg.fill('#useLog',amount);pg.click('#commit')
def shown(pg,value):expect(pg.locator('.progressTiles')).to_contain_text(value+'%')
def conflict(pg,value):
    expect(pg.locator('#writeWarning')).to_contain_text('changed in another tab')
    pg.click('#reloadHistory');shown(pg,value)
def nav(pg,key):pg.click('nav a[href="#'+key+'"]')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox','--disable-gpu'])
    errors=[]
    a,b2=b.new_page(),b.new_page()
    for pg in [a,b2]:
        pg.set_default_timeout(10000)
        pg.on('pageerror',lambda err:errors.append(str(err)))
        pg.on('dialog',lambda d:d.accept())
        pg.goto(base)
    first=session(a);session(b2,first)
    write(a,'31',True);shown(a,'31')
    write(b2,'45',True);conflict(b2,'31');passed('Stale create preserved the first entry')
    write(a,'32');shown(a,'32')
    write(b2,'48');conflict(b2,'32');passed('Stale edit preserved the newer value')
    write(a,'33');shown(a,'33')
    b2.click('.delMonth');conflict(b2,'33');passed('Stale deletion preserved the newer entry')
    nav(a,'core');a.wait_for_selector('#save')
    commit='**/documents:commit*'
    lost=[]
    def lose_ack(route):
        if route.request.method=='OPTIONS':return route.continue_()
        response=route.fetch()
        lost.append(response.status)
        route.abort('failed')
    a.route(commit,lose_ack)
    a.click('#save')
    expect(a.locator('#message')).to_contain_text('Save unconfirmed',timeout=30000)
    assert lost and lost[0]==200,lost
    a.unroute(commit);a.click('#save')
    expect(a.locator('#save')).to_contain_text('Saved')
    nav(a,'progress');expect(a.locator('#savedList summary')).to_contain_text('1 saved')
    passed('Lost acknowledgement and retry produced one saved result')
    query='**/documents/**:runQuery*'
    def block(route):
        if route.request.method=='OPTIONS':return route.continue_()
        route.abort('failed')
    a.route(query,block)
    a.reload();a.wait_for_selector('#retry')
    assert a.locator('#exportPdf,#exportPred,#exportMonths,#add,.edit,.delMonth,.delPred').count()==0
    a.unroute(query);a.click('#retry');shown(a,'33');a.wait_for_selector('#exportPdf')
    passed('History outage blocked edits and exports until reload')
    nav(a,'account');a.wait_for_selector('#history button')
    nav(a,'progress');shown(a,'33')
    a.route(query,block);nav(a,'account');a.wait_for_selector('#retryHistory')
    assert '10.54%' not in a.inner_text('#history')
    a.unroute(query);a.click('#retryHistory');expect(a.locator('#history')).to_contain_text('10.54%')
    passed('Account history cleared old values and recovered')
    nav(a,'progress');shown(a,'33')
    a.click('#logout');a.wait_for_selector('#guest')
    assert all(a.input_value(x)=='' for x in ['#email','#password','#name'])
    assert not a.inner_text('#canvas') and not a.inner_text('#history')
    passed('Sign-out cleared the displayed account and input values')
    session(a)
    assert not a.locator('.progressTiles,#exportPdf,#savedList').count()
    nav(a,'account');expect(a.locator('#history')).to_contain_text('No saved predictions')
    passed('Second account on the same page started with empty records')
    shown(b2,'33');passed('Original session retained its own record')
    assert not errors,errors
    b.close()
Path('tests/recovery.json').write_text(json.dumps(completed,indent=2))
