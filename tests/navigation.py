from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import json,os
with sync_playwright() as engine:
 b=engine.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox','--disable-gpu'])
 report=[]
 for w in [320,390,768,880,881,1024,1366]:
    pg=b.new_page(viewport={'width':w,'height':940})
    pg.set_default_timeout(4000)
    errors=[]
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.goto(Path('Module_18.html').resolve().as_uri())
    pg.wait_for_selector('#monthReader')
    def focus(s):expect(pg.locator(s)).to_be_focused()
    def width():
        if pg.evaluate('document.documentElement.scrollWidth')>w:
            print(w,pg.url,pg.evaluate('[...document.querySelectorAll("*")].filter(el=>el.getBoundingClientRect().right>innerWidth+1&&!el.closest(".scroll")).slice(0,5).map(el=>el.outerHTML.slice(0,75))'),flush=True)
            raise AssertionError('page overflow')
    width()
    if w==1366:pg.screenshot(path='Dashboard_18.png')
    if w==390:pg.screenshot(path='tests/phone.png')
    pg.keyboard.press('Tab');focus('#skip');pg.keyboard.press('Enter');focus('#main')
    if w<=880:
        pg.click('#menu');focus('nav a[aria-current]')
        pg.locator('#closeNav').focus();pg.keyboard.press('Shift+Tab');focus('nav a:last-child')
        pg.keyboard.press('Tab');focus('#closeNav')
        pg.keyboard.press('Escape');focus('#menu')
        pg.click('#menu');pg.mouse.click(w-3,400);focus('#menu')
    pg.click('#monthReader button:first-child')
    expect(pg.locator('#monthReader output')).to_contain_text('34.3%')
    pg.keyboard.press('Home');expect(pg.locator('#monthReader output')).to_contain_text('43.2%')
    pg.keyboard.press('End');expect(pg.locator('#monthReader output')).to_contain_text('30.1%')
    pg.click('.monthly circle:first-of-type');expect(pg.locator('#monthReader output')).to_contain_text('43.2%')
    pg.click('#estimateReader button:first-child');expect(pg.locator('#estimateReader output')).to_contain_text('Save 5')
    pg.select_option('#period','3');focus('#period')
    pg.select_option('#metric','use');focus('#metric')
    pg.select_option('#modelFilter','external');focus('#modelFilter')
    width()
    pg.click('#exportPdf');focus('#alias');pg.click('#dismiss');focus('#exportPdf')
    pg.click('#add');focus('#month');width();pg.click('#cancel');focus('#add')
    for key in ['home','score','scenarios','core','card','finance','budget','research','account']:
        if w<=880:pg.click('#menu')
        pg.click('nav a[href="#'+key+'"]')
        pg.wait_for_selector('nav a[aria-current][href="#'+key+'"]',state='attached')
        if key in ['score','scenarios','core','card','finance','budget']:pg.wait_for_selector('#go:enabled')
        if key=='home':pg.wait_for_selector('#explore')
        width()
    assert not errors,errors
    report.append(dict(width=w,routes=10,focus=True,chart_selection=True,overflow=False,errors=errors))
    print('Passed',w,flush=True);pg.close()
 b.close()
 Path('tests/navigation.json').write_text(json.dumps(report,indent=2))
