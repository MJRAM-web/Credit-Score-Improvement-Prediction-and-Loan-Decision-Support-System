"""Start the studio on port 8000 before running this test."""
import os
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME_BIN'))
    for width in (390,1366):
        page=browser.new_page(viewport=dict(width=width,height=900))
        page.goto('http://127.0.0.1:8000/')
        for k in ('core','card','card_ratio','expanded','external','score'):
            page.locator('select').first.select_option(k)
            for v in ('original','candidate'):
                page.locator('select').last.select_option(v)
                with page.expect_response('**/api/predict/'+k) as resp:
                    page.get_by_role('button').click()
                assert resp.value.ok
                expect(page.locator('b')).to_contain_text('%')
                expect(page.get_by_text('max SHAP residual',exact=False)).to_be_visible()
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.close()
        print(width,'passed')
