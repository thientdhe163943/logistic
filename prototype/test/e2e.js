const puppeteer = require('/opt/npm-tools/node_modules/puppeteer');
const fs = require('fs'), path = require('path');
const seed = {}; for (const f of fs.readdirSync('../seed/docs')) seed['master/' + f.replace('.json', '')] = JSON.parse(fs.readFileSync('../seed/docs/' + f));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1300, height: 900 });
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await page.setRequestInterception(true);
  page.on('request', r => { if (r.url().startsWith('file:')) r.continue(); else r.respond({ status: 404, body: '' }); });
  await page.evaluateOnNewDocument(() => { document.addEventListener('change', e => console.error('CHG ' + (e.target.dataset.file||e.target.id) + ' files=' + (e.target.files||[]).length), true); window.addEventListener('unhandledrejection', e => console.error('REJ ' + (e.reason && (e.reason.message||JSON.stringify(e.reason))))); });
  await page.evaluateOnNewDocument((seed) => {
    const store = new Map(Object.entries(seed)); const subs = [];
    const snap = (id, d) => ({ id, exists: !!d, data: () => d && JSON.parse(JSON.stringify(d)), metadata: { fromCache: false, hasPendingWrites: false } });
    const docRef = (col, id) => ({ id, path: col + '/' + id,
      get: async () => snap(id, store.get(col + '/' + id)),
      set: async d => { if (JSON.stringify(d).length > 262144) throw { code: 'invalid_argument', message: 'too big ' + col + '/' + id }; store.set(col + '/' + id, JSON.parse(JSON.stringify(d))); },
      delete: async () => { store.delete(col + '/' + id); },
      onSnapshot: (n) => { setTimeout(() => n(snap(id, store.get(col + '/' + id))), 10); return () => {}; } });
    const q = (col, filters) => ({ where: (f, op, v) => q(col, filters.concat([[f, v]])), limit: () => q(col, filters),
      get: async () => { const docs = [...store.entries()].filter(([k, v]) => k.startsWith(col + '/') && filters.every(([f, val]) => v[f] === val)).map(([k, v]) => snap(k.split('/')[1], v)); return { docs, size: docs.length, empty: !docs.length }; } });
    window.__store = store;
    window.claude = { use: async n => n === 'db' ? { collection: c => Object.assign(q(c, []), { doc: id => docRef(c, id) }), doc: p => docRef(p.split('/')[0], p.split('/')[1]) } : n === 'downloads' ? { save: async () => ({ status: 'saved' }) } : null };
  }, seed);
  await page.goto('file://' + path.resolve('../zaiko-haisha-sys.html'));
  await new Promise(r => setTimeout(r, 1500));
  const shot = async n => page.screenshot({ path: `/tmp/claude-0/shot-${n}.png`, fullPage: false });
  await shot('1-import');
  // 取込：ファイル選択
  for (const o of ['サンヨー', '大塚']) { const b64 = fs.readFileSync(`取込_${o}.csv`).toString('base64'); await page.evaluate(async (o, b64) => { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); await importFile(o, new File([bin], `取込_${o}.csv`)); }, o, b64); }
  await shot('2-imported'); console.log('TOAST', await page.$eval('#toast', e => e.textContent), errs);
  console.log(await page.$eval('#view', e => e.innerText.slice(0, 700)));
  await page.click('[data-tab="dispatch"]'); await new Promise(r => setTimeout(r, 400));
  await page.click('[data-act="auto"]'); await new Promise(r => setTimeout(r, 2500));
  await shot('3-dispatch');
  console.log('---DISPATCH---\n' + await page.$eval('#view', e => e.innerText.slice(0, 1500)));
  await page.click('[data-tab="load"]'); await new Promise(r => setTimeout(r, 400)); await shot('4-load');
  console.log('---LOAD---\n' + await page.$eval('#view', e => e.innerText.slice(0, 600)));
  // 確定
  await page.click('[data-tab="dispatch"]'); await new Promise(r => setTimeout(r, 300));
  await page.click('[data-act="confirm"]'); await new Promise(r => setTimeout(r, 300)); await page.click('#askOk'); await new Promise(r => setTimeout(r, 800));
  await page.click('[data-tab="actual"]'); await new Promise(r => setTimeout(r, 800)); await shot('5-actual');
  console.log('---ACTUAL---\n' + await page.$eval('#view', e => e.innerText.slice(0, 500)));
  await page.click('[data-tab="inv"]'); await new Promise(r => setTimeout(r, 600));
  await page.type('#inv-in-1', '500'); await page.keyboard.press('Tab'); await new Promise(r => setTimeout(r, 300));
  console.log('focus after tab:', await page.evaluate(() => document.activeElement.id));
  await shot('6-inv');
  await page.click('[data-tab="bill"]'); await new Promise(r => setTimeout(r, 600)); await shot('7-bill');
  console.log('---BILL---\n' + await page.$eval('#view', e => e.innerText.slice(0, 900)));
  await page.click('[data-tab="master"]'); await new Promise(r => setTimeout(r, 600)); await shot('8-master');
  for (const t of ['products', 'vehicles', 'vendors', 'trunks', 'owners', 'prices', 'dispatch', 'excel']) { await page.click(`[data-mtab="${t}"]`); await new Promise(r => setTimeout(r, 300)); }
  await page.click('[data-mtab="stores"]'); await new Promise(r => setTimeout(r, 300));
  await page.type('#mq', '射水'); await new Promise(r => setTimeout(r, 600)); await shot('9-stores');
  console.log('store rows shown:', await page.$$eval('.tbl.edit tbody tr', r => r.length));
  // 手動配車の変更
  await page.click('[data-tab="dispatch"]'); await new Promise(r => setTimeout(r, 300));
  await page.setViewport({ width: 400, height: 860 }); await new Promise(r => setTimeout(r, 300)); await shot('10-mobile');
  const sw = await page.evaluate(() => document.documentElement.scrollWidth); console.log('mobile scrollWidth', sw);
  console.log('docs:', await page.evaluate(() => [...window.__store.keys()].filter(k => !k.startsWith('master')).join(', ')));
  console.log(errs.join('\n') || 'NO ERRORS');
  await browser.close();
})();
