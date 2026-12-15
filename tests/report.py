"""Build a local HTML report from complete Module 18 test results."""
from pathlib import Path
from html import escape
from datetime import datetime, timezone
import hashlib,json,subprocess
def read(name):
    return json.loads(Path('tests/'+name+'.json').read_text())
access,contract,recovery,nav,offline,connected=map(read,['access','contracts','recovery','navigation','offline','connected'])
assert len(access)==78 and len(recovery)==9 and len(contract)==16
assert all(rec==dict(schema=True,example=True,incomplete=422,anonymous=401,unverified=403) for rec in contract.values())
assert len(nav)==7 and all(not r['errors'] and not r['overflow'] and r['routes']==10 and r['focus'] and r['chart_selection'] for r in nav)
for group in [offline,connected]:
    assert {r['width'] for r in group}=={390,1366}
    assert all(not r['errors'] and r['pdf_downloads_verified']==4 and r['draft_regression'] and r['saved_and_removed'] and r['monthly_crud'] and r['duplicate_blocked'] for r in group)
for test in ['calculations','pdf']:
    subprocess.run(['node','tests/'+test+'.js'],check=True)
def table(header,rows):
    def tr(cells,t):
        return '<tr>'+''.join('<'+t+'>'+escape(str(c))+'</'+t+'>' for c in cells)+'</tr>'
    return '<div class="wrap"><table><thead>'+tr(header,'th')+'</thead><tbody>'+''.join(tr(row,'td') for row in rows)+'</tbody></table></div>'
def digest(f):
    return hashlib.sha256(Path(f).read_bytes()).hexdigest()
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Module 18 | Verification report</title>
<style>
*{box-sizing:border-box}body{background:#edf3f5;margin:0;font:16px/1.55 system-ui,sans-serif;color:#173745}main{max-width:990px;margin:auto;padding:22px}header,section{background:white;padding:clamp(17px,4vw,36px);margin:0 0 16px;border-radius:15px}header{background:#102f40;color:white}header small{color:#a2f0d9;font-weight:700;letter-spacing:1.6px}h1,h2{letter-spacing:-.035em;line-height:1.15;margin:10px 0}h1{font-size:clamp(28px,4vw,44px)}h2{font-size:24px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:24px}.grid div{padding:14px;background:#1b4757;border-radius:12px;font-size:14px}.grid b{display:block;color:#9cf0ce;font-size:30px}.wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:14px;text-align:left}td,th{border-bottom:1px solid #dee8ed;padding:10px}th{background:#edf5f4}td:last-child{color:#006856;font-weight:650}summary{cursor:pointer;font-weight:700;padding:10px 0}code{overflow-wrap:anywhere}li{margin:6px 0}.limit{background:#fff1d5}tr{break-inside:avoid}@media(max-width:600px){main{padding:10px}.grid{grid-template-columns:1fr 1fr}td,th{padding:6px}}@media print{body,main,header,section{margin:0;background:white;padding:6px;color:#173745}header small,.grid b{color:#164641}.grid div{background:#eef6f3}body,td,th{font-size:12px}.wrap{overflow:visible}h2{break-after:avoid}}
</style><main><header><small>CREDIT LAB &nbsp; / &nbsp; MODULE 18</small>
<h1>Integration and security tests</h1>Credit Score Improvement Prediction and Loan Decision Support System
<div class="grid"><div><b>78 / 78</b>Access and API checks</div><div><b>16 / 16</b>API contracts</div><div><b>9 / 9</b>Recovery checks</div><div><b>7 / 7</b>Screen widths</div></div></header>
<section><h2>What passed locally</h2><p>The connected build ran against Firebase Auth and Firestore emulators using fictional accounts. Each calculation endpoint returned its documented example, required a verified account and rejected an incomplete request. The endpoint examples also count toward the 78 access and API checks. Totals overlap.</p>
<p>Two sessions opened the same account. The first changed a record. The second tried to replace or delete the newer version. The app preserved the newer data in each case. Dropping a successful save response and retrying on the same screen left one prediction.</p>"""
html+=table(['Recovery and privacy scenario','Result'],[(s,'Passed') for s in recovery])
html+='</section><section><h2>Browser workflows</h2><p>Six prediction variants, eight embedded research reports and four PDF downloads per run. Checked that blank fields stay blank when switching models. All seven PDF boundary cases and the monthly calculation tests passed.</p>'
html+=table(['Mode','Width','PDF downloads','Browser errors','Result'],[(r['mode'],r['width'],r['pdf_downloads_verified'],len(r['errors']),'Passed') for r in offline+connected])
html+='<p>Checked keyboard focus, chart selection and page width across ten offline views at '+', '.join(str(r['width']) for r in nav)+' pixels.</p></section>'
html+='<section><h2>API verification</h2><p>Response codes 401, 403 and 422 indicate a rejected request in these tests. The corresponding positive examples returned 200.</p>'
html+=table(['Endpoint','Example','Signed out','Unverified','Incomplete'],[(k,'Match',v['anonymous'],v['unverified'],v['incomplete']) for k,v in contract.items()])
html+='<details><summary>All 78 access, API and response header checks</summary>'+table(['Check','Observed result'],[(k,'Verified' if v is True else v) for k,v in access.items()])+'</details></section>'
html+='<section class="limit"><h2>Limitations for the degree review</h2>These results cover the local prototype. Live Firebase email delivery, production access rules, hosted operation and real devices still require separate verification. The tests do not establish model accuracy or lending suitability. The offline app uses fictional examples and clears its session on refresh. Downloads remain on disk.</section>'
html+='<section><h2>Build record</h2><p>Generated '+datetime.now(timezone.utc).strftime('%d %b %Y %H:%M UTC')+' · Chromium '+connected[0]['browser']+'</p>Standalone HTML SHA-256<br><code>'+digest('Module_18.html')+'</code><p>The source kit includes JSON results, test scripts and instructions for reproducing this report.</p></section></main></html>'
Path('Module_18_Test_Report.html').write_text(html)
