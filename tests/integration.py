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
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox'])
    pg=b.new_page()
    pg.set_default_timeout(12000)
    pg.goto(base)
    user=session(pg)
    pg.click('#studioLink')
    pg.get_by_text('Run prediction →',exact=True).click()
    expect(pg.get_by_text('max SHAP residual',exact=False)).to_be_visible()
    pg.get_by_text('Close studio',exact=True).click()
    with pg.expect_response('**/v1/predict/core') as reply:
        pg.click('nav a[href="#core"]')
    assert reply.value.headers['x-inference-engine']=='FastAPI'
    pg.click('#save')
    expect(pg.locator('#save')).to_contain_text('Saved')
    pg.click('#logout')
    pg.goto(base+'#progress')
    session(pg,user)
    pg.click('nav a[href="#account"]')
    expect(pg.locator('#sync')).to_contain_text('retrieved from Firestore')
    expect(pg.locator('#history')).to_contain_text('10.54%')
    print('Studio, FastAPI and Firestore re-login passed')
