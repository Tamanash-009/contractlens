import os, json, http.server, threading, tempfile
from functools import partial
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parent.parent
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root/'dist')))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
count=0
def check(yes,label):
 global count
 assert yes,label
 count+=1
 print('PASS',label,flush=True)
def export(page,id):
 with page.expect_download() as d:page.locator(id).click()
 return Path(d.value.path()).read_text()
screens=root/'docs/previews';screens.mkdir(exist_ok=True)
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
  c=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True,reduced_motion='reduce')
  page=c.new_page();requests=[];errors=[];page.on('request',lambda req:requests.append(req.url));page.on('pageerror',lambda err:errors.append(str(err)))
  page.goto(url);expect(page.locator('h1')).to_contain_text('Review the contract.')
  check(page.locator('#compareBtn').is_disabled(),'initial comparison disabled')
  page.screenshot(path=screens/'desktop-empty.png',full_page=True)
  page.locator('#menuBtn').click();page.locator('#aboutBtn').click();expect(page.locator('#about')).to_be_visible();check(True,'overview dialog opens');page.locator('#closeAbout2').click()
  page.locator('#demoBtn').click();expect(page.locator('#results')).to_be_visible()
  check(page.locator('#operations').inner_text()=='3 → 3','demo operation count 3 to 3')
  check(int(page.locator('#riskCount').inner_text())>=4,'demo detects real risk findings')
  check(page.get_by_text('Endpoint removed',exact=True).is_visible(),'demo endpoint removal')
  check(page.get_by_text('Inline schema type changed',exact=True).is_visible(),'demo schema change')
  rows=page.locator('.finding').count();check(rows>=7,'finding list rendered')
  page.screenshot(path=screens/'desktop-review.png',full_page=True)
  page.locator('#filter').select_option('risk');check(page.locator('.finding').count()==int(page.locator('#riskCount').inner_text()),'risk filter')
  page.locator('#filter').select_option('all');page.locator('#search').fill('Endpoint removed');check(page.locator('.finding').count()==1,'search filter')
  page.locator('#search').fill('');page.locator('#decision-1').select_option('accepted');page.locator('#filter').select_option('open');check(page.locator('.finding').count()==rows-1,'open decision filter')
  page.locator('#filter').select_option('all')
  data=json.loads(export(page,'#downloadJson'));check(data['changes'][0]['decision']=='accepted','actual JSON contains review decision')
  check('/sessions' not in json.dumps(data) and 'sessionId' not in json.dumps(data),'redacted JSON identifiers absent')
  md=export(page,'#downloadMd');check('# ContractLens redacted review' in md and '| 1 | risk | Endpoint removed | accepted |' in md,'actual Markdown export')
  with tempfile.TemporaryDirectory() as temp:
   folder=Path(temp)
   (folder/'bad.json').write_text('{')
   page.locator('#baseline').set_input_files(str(folder/'bad.json'));expect(page.locator('#error')).to_contain_text('Invalid JSON')
   check(page.locator('#compareBtn').is_disabled() and page.locator('#empty').is_visible(),'invalid import invalidates previous results')
   a={"openapi":"3.1.0","paths":{"/private/secret@example.com":{"get":{"responses":{"200":{}}}}}}
   bspec={"openapi":"3.1.0","paths":{"/<img src=https://example.invalid/track onerror=alert(1)>":{"get":{"responses":{"200":{"content":{"application/json":{"schema":{"$ref":"https://example.invalid/private"}}}}}}}}}
   (folder/'base.json').write_text(json.dumps(a));(folder/'next.json').write_text(json.dumps(bspec))
   page.locator('#baseline').set_input_files(str(folder/'base.json'))
   page.locator('#candidate').set_input_files(str(folder/'next.json'))
   expect(page.locator('#compareBtn')).to_be_enabled()
   page.locator('#compareBtn').click();expect(page.locator('#results')).to_be_visible()
   check(page.locator('#rows').inner_text().find('<img src=')>=0 and page.locator('#rows img').count()==0,'hostile path is literal text')
   check(page.get_by_text('References are present; no references were resolved',exact=True).is_visible(),'external ref flagged not resolved')
   private=export(page,'#downloadJson')+export(page,'#downloadMd')
   check('secret@example.com' not in private and 'example.invalid' not in private and '<img' not in private,'real exports omit hostile and private strings')
  page.locator('#menuBtn').click();page.locator('#clearBtn').click();check(page.locator('#results').is_hidden() and page.locator('#compareBtn').is_disabled(),'clear removes files and review')
  page.wait_for_function('navigator.serviceWorker.controller!==null',timeout=10000);c.set_offline(True);page.reload()
  page.locator('#demoBtn').click();expect(page.locator('#results')).to_be_visible();offline=json.loads(export(page,'#downloadJson'))
  check(offline['baselineOperations']==3 and len(offline['changes'])==rows,'offline reload, sample and export')
  check(all(i.startswith(url) or i.startswith('blob:') for i in requests),'same-origin requests only')
  check(not errors,'no page errors')
  c.set_offline(False)
  for w in (320,390,768):
   page.set_viewport_size({'width':w,'height':850});page.reload();check(page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'no horizontal overflow at {w}px')
   if w==390:
    page.screenshot(path=screens/'mobile-empty.png',full_page=True);page.locator('#demoBtn').click();expect(page.locator('#results')).to_be_visible();page.screenshot(path=screens/'mobile-review.png',full_page=True)
  b.close()
finally:server.shutdown()
print(f'{count} browser assertions passed')
