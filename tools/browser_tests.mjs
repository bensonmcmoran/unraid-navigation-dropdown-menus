// Runs the real nav-dropdowns.js and CSS in a browser against an imitation Unraid page.
// JND_BROWSER=firefox or webkit selects another browser than Chromium. JND_PARALLEL sets how many tests run at once (4).
// usage: node browser_tests.mjs <nav-dropdowns.js> <nav-dropdowns.css>
// Needs the packages playwright and jquery, found through NODE_PATH or a global installation.
// Without them it prints SKIP, or fails if JND_REQUIRE_BROWSER=1. Not a test on a real Unraid.
import fs from 'node:fs'; import http from 'node:http'; import {createRequire} from 'node:module';
import {execSync} from 'node:child_process'; import path from 'node:path';
const [JS, CSS] = process.argv.slice(2);
const require = createRequire(import.meta.url);
const roots = [...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)];
try { roots.push(execSync('npm root -g', {encoding: 'utf8'}).trim()); } catch {}
const find = name => require.resolve(name, {paths: [...roots.map(r => path.dirname(r)), ...roots, process.cwd()]});
const BROWSER = process.env.JND_BROWSER || 'chromium';
if (!['chromium', 'firefox', 'webkit'].includes(BROWSER)) { console.log('BROWSER_TESTS=FAIL unknown browser ' + BROWSER); process.exit(1); }
let engine, devices, jquery;
try { ({[BROWSER]: engine, devices} = require(find('playwright'))); jquery = fs.readFileSync(find('jquery/dist/jquery.min.js')); }
catch (e) {
    if (process.env.JND_REQUIRE_BROWSER === '1') { console.log('BROWSER_TESTS=FAIL packages missing: ' + e.message.split('\n')[0]); process.exit(1); }
    console.log('SKIP  browser tests: the packages playwright and jquery are not installed'); process.exit(0);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (what, fn, ms = 5000) => { const end = Date.now() + ms; for (;;) { if (await fn()) return; if (Date.now() > end) throw new Error('not reached: ' + what); await sleep(40); } };
const need = (ok, what) => { if (!ok) throw new Error(what); };
const EVENTS = '/plugins/dynamix.docker.manager/include/Events.php';

async function serve(o) {
    Object.assign(o, {n: 3, tabs: ['Main', 'Shares', 'Docker', 'VMs'], quick: true, sort: 'unraid', states: {}, vm: 'started', hits: {}, posts: [], ...o});
    const docker = () => Array.from({length: o.n}, (_, i) => { const s = o.states['c' + i] || 'stopped'; return {type: 'item', label: 'ct' + i, href: o.nolinks ? null : '/Docker/ct' + i, state: s, exitedAgo: s === 'stopped' && Date.now() - o.exits?.['c' + i] < 120000 ? Math.min(60, Math.floor((Date.now() - o.exits['c' + i]) / 1000)) : null, statusKind: 'docker', statusId: 'c' + i, icon: null, control: o.quick ? {kind: 'docker', id: 'c' + i, action: s === 'started' ? 'stop' : 'start'} : null, log: o.logs ? {kind: 'docker', name: 'ct' + i, more: '.log'} : null, webui: o.webui || null}; });
    const vms = () => [{type: 'item', label: 'win', href: '/VMs/win', state: o.vm, statusKind: 'vm', statusId: 'u1', icon: null, control: {kind: 'vm', id: 'u1', action: o.vm === 'started' ? 'domain-stop' : 'domain-start'}, log: null, vncConsole: null}];
    o.docker = docker;
    const server = http.createServer((q, r) => {
        const u = new URL(q.url, 'http://x');
        const json = x => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(x)); };
        if (u.pathname === '/jq.js') return r.end(jquery);
        if (u.pathname === '/nd.js') return r.end(fs.readFileSync(JS));
        if (u.pathname === '/nd.css') { r.setHeader('content-type', 'text/css'); return r.end(fs.readFileSync(CSS)); }
        if (u.pathname.endsWith('/provider.php')) {
            const k = u.searchParams.get('provider'); o.hits[k] = (o.hits[k] || 0) + 1;
            if (o.providerDown) { r.statusCode = 500; return r.end(); }
            const answer = () => json({ok: true, items: k === 'docker' ? (o.frozen || docker()) : k === 'vms' ? vms() : (o.remotes || [])});
            return o.hold ? o.hold.push(answer) : answer();
        }
        if (q.method === 'POST') { let b = ''; q.on('data', d => b += d); q.on('end', () => { const p = new URLSearchParams(b); o.posts.push(p); o.action(p, json, r); }); return; }
        const boot = {schema: 3, version: 't', unraidVersion: '7.4.1', providers: {Main: o.main || [], Shares: [{type: 'item', label: 's', href: '/Shares/s'}]}, dropdowns: {}, preferences: {hoverOpenMs: 100, sortMode: o.sort},
            features: {ud: Boolean(o.remotes), statusIndicators: {docker: true, vms: true}, quickActions: {docker: o.quick, vms: true}, confirmStop: {}, dockerWebUIButtons: true, dockerLogButtons: Boolean(o.logs)}};
        r.setHeader('content-type', 'text/html');
        r.end(`<!doctype html><html><head><meta name=viewport content="width=device-width, initial-scale=1.0"><style>:root{--background-color:#fff;--text-color:#000;--header-background-color:#eee}html{font-size:62.5%}body{margin:0}#menu{padding-top:80px}.nav-tile{display:flex}.nav-item{padding:10px 20px;font-size:14px}</style><link rel=stylesheet href=/nd.css><script src=/jq.js></script><script>var csrf_token='t';window.swals=[];window.openTerminal=()=>{};window.swal=x=>swals.push(x.text);window.asking=0;const forList=s=>s.url.includes('/provider.php');jQuery(document).on('ajaxSend',(e,x,s)=>{asking+=forList(s)}).on('ajaxComplete',(e,x,s)=>{asking-=forList(s)});window.JND_BOOTSTRAP=${JSON.stringify(boot)}</script><script defer src=/nd.js></script></head><body><div id=menu><div class=nav-tile>${o.tabs.map(t => `<div class=nav-item><a href="/${t}">${t}</a></div>`).join('')}</div></div></body></html>`);
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    o.url = 'http://127.0.0.1:' + server.address().port;
    return server;
}
const nav = t => `.nav-item:has(> a[href="/${t}"])`;
const spinners = p => p.locator('#jnd-overlay.jnd-visible .fa-spin.fa-refresh').count();
const visible = p => p.locator('#jnd-overlay.jnd-visible').count().then(Boolean);
// Read in one step: a slow browser must not look like a missing button.
const title = (p, i = 0) => p.evaluate(i => document.querySelectorAll('#jnd-overlay .jnd-status-row')[i]?.querySelector('.jnd-status-control')?.getAttribute('title') ?? null, i);
const swals = p => p.evaluate(() => window.swals);
const awayFrom = p => p.mouse.move(900, 550);
const open = async (p, t) => { await p.hover(nav(t)); await until(t + ' menu opens', () => p.locator('#jnd-overlay.jnd-visible :is(.jnd-row, .jnd-status-row, .jnd-static-row)').count()); };
const openFake = async (p, t) => { await p.hover(nav(t)); await p.clock.runFor(150); await until(t + ' menu opens', () => p.locator('#jnd-overlay.jnd-visible .jnd-status-row').count()); };
/* Let the page's own clock run in small steps. Before the next step, the page gets the answers it asked for:
 * otherwise minutes would pass on the page before a slow browser has read one answer. Unanswered on purpose: 300 ms. */
const advance = async (p, ms, step = 1000) => { for (let t = 0; t < ms; t += step) { await p.clock.runFor(Math.min(step, ms - t)); await sleep(8); for (let i = 0; i < 30 && await p.evaluate(() => window.asking > 0); i++) await sleep(10); } };

const VMAJAX = '/plugins/dynamix.vm.manager/include/VMajax.php';
/* Like Unraid 7.4.1 (docker.js, vmmanager.js, DashStats.page): post the action, wait 500 ms, then reload the list.
 * o.reload gets the answer function of each reload. Unraid's own spinner is window.stock.
 * While o.looked is false, the reload is not answered: the test looks at the menu first, however slow the browser is. */
const whenLooked = (o, ms, fn) => setTimeout(() => o.looked === false ? whenLooked(o, 20, fn) : fn(), ms);
const dashboard = async (p, o, act) => {
    const seen = o.reload || ((_, done) => whenLooked(o, 700, done));
    o.action = (q, json, r) => q.has('docker') ? seen(q, () => r.end('list'), r) : q.has('ntp') ? r.end('ntp') : act(q, json, r);
    await until('warm-up', () => o.hits.vms); await sleep(150);
    await p.evaluate(() => {
        window.stock = 0; window.reloads = 0;
        window.loadlist = () => { window.reloads++; jQuery.post('/webGui/include/DashboardApps.php', {docker: '1', vms: '1', vmusage: 'N'}, () => { window.stock = 0; }); };
        window.stockAction = (url, params) => { window.stock = 1; jQuery.post(url, params, d => { if (d.error || (d.success !== true && url.includes('docker'))) swal({text: d.error || d.success}); else setTimeout(window.loadlist, 500); }, 'json'); };
    });
};
const stockAction = (p, url, params) => p.evaluate(([u, d]) => window.stockAction(u, d), [url, params]);
const stock = p => p.evaluate(() => window.stock);

const tests = {
    'finding 1: crossing a tab quickly does not open its menu': async ({page: p}) => {
        const box = await p.locator(nav('Shares')).boundingBox();
        for (const stay of [0, 40]) {
            await p.mouse.move(box.x + 20, box.y + 10); await sleep(stay); await awayFrom(p);
            await sleep(900); need(!await visible(p), `open after a stay of ${stay} ms`);
        }
        await open(p, 'Shares');
        const menu = await p.locator('#jnd-overlay').boundingBox();
        await p.mouse.move(menu.x + 30, menu.y + 15); await sleep(700); need(await visible(p), 'menu must stay while the pointer is in it');
        await p.hover(nav('Docker')); await until('switch to Docker', () => p.locator('#jnd-overlay.jnd-target-docker.jnd-visible').count());
        await awayFrom(p); await until('menu closes', async () => !await visible(p));
    },
    'finding 2: a VM that needs 33 seconds to stop gives no error': async ({page: p, o}) => {
        let answer; o.action = (_, json) => { answer = () => { o.vm = 'stopped'; json({success: true}); }; };
        await openFake(p, 'VMs'); await p.click('.jnd-status-control'); await until('request', () => answer);
        await advance(p, 33000); need(!(await swals(p)).length, 'error shown: ' + await swals(p)); need(await spinners(p) === 1, 'spinner missing while stopping');
        answer(); await sleep(100); await advance(p, 3000, 300);
        need(!(await swals(p)).length, 'late error'); need(await title(p) === 'Start VM: win', 'state after stop: ' + await title(p));
    },
    'finding 2: an action without any answer ends without an error': async ({page: p, o}) => {
        o.action = () => {};
        await openFake(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => o.posts.length);
        await advance(p, 125000, 5000); need(!(await swals(p)).length, 'error shown: ' + await swals(p));
        await advance(p, 65000, 2000); need(await spinners(p) === 0, 'spinner still turning');
    },
    'a refused action still shows its error': async ({page: p, o}) => {
        o.action = (_, json) => json({success: 'No such container'});
        await open(p, 'Docker'); await p.locator('.jnd-status-control').first().click();
        await until('error', async () => (await swals(p))[0] === 'No such container');
        await until('button is back', async () => await title(p) === 'Start container: ct0'); need(await spinners(p) === 0, 'spinner left');
    },
    'finding 3: leaving the page during a start': async ({page: p, o}) => {
        let finish; o.action = (_, json) => { finish = () => { o.states.c0 = 'started'; json({success: true}); }; };
        await open(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => finish);
        await p.goto(o.url + '/Tools'); await until('new page has data', () => o.hits.docker > 1); await sleep(300);
        await open(p, 'Docker'); need(await spinners(p) === 1, 'running start must stay visible after the page change');
        await awayFrom(p); await sleep(500); finish(); await sleep(100);
        await open(p, 'Docker'); await until('started is shown', async () => await title(p) === 'Stop container: ct0', 2500);
        await p.goto(o.url + '/Tools'); await open(p, 'Docker'); await sleep(300); need(await spinners(p) === 0, 'finished action came back');
    },
    'finding 3: start from the Dashboard': async ({page: p, o}) => {
        o.action = (_, json) => { o.states.c0 = 'started'; json({success: true}); };
        await until('warm-up', () => o.hits.vms); await sleep(150);
        await p.evaluate(u => jQuery.post(u, {action: 'start', container: 'c0'}, null, 'json'), EVENTS); await sleep(200);
        await open(p, 'Docker'); await until('started is shown', async () => await title(p) === 'Stop container: ct0', 1500);
        o.states.c0 = 'paused'; o.action = (_, json) => json({success: true});
        await awayFrom(p); await sleep(500); await p.evaluate(u => jQuery.post(u, {action: 'pause', container: 'c0'}, null, 'json'), EVENTS); await sleep(200);
        await open(p, 'Docker'); need(await p.locator('.jnd-state-icon.paused').count() === 1, 'pause is not shown');
    },
    'finding 3: spinner while a Dashboard action runs, then the new state': async ({page: p, o}) => {
        await until('warm-up', () => o.hits.vms); await sleep(150);
        for (const [action, to, after] of [['start', 'started', 'Stop container: ct0'], ['stop', 'stopped', 'Start container: ct0']]) {
            let finish; o.action = (_, json) => { finish = () => { o.states.c0 = to; json({success: true}); }; };
            await p.evaluate(([u, action]) => { jQuery.post(u, {action, container: 'c0'}, null, 'json'); }, [EVENTS, action]);
            await until('request', () => finish); await open(p, 'Docker'); await sleep(1200);
            need(await spinners(p) === 1 && await title(p) === null, action + ': the old state is shown while the action runs');
            finish(); await until(action + ' is shown', async () => await title(p) === after, 1500); need(await spinners(p) === 0, 'spinner left');
            await awayFrom(p); await until('menu closes', async () => !await visible(p));
        }
    },
    'Dashboard: a short container action is shown as long as on the Dashboard': async ({page: p, o}) => {
        await dashboard(p, o, (q, json) => setTimeout(() => { o.states.c0 = q.get('action') === 'start' ? 'started' : 'stopped'; json({success: true}); }, 60));
        for (const [action, after] of [['start', 'Stop container: ct0'], ['stop', 'Start container: ct0']]) {
            o.looked = false; await stockAction(p, EVENTS, {action, container: 'c0'}); await sleep(250); await open(p, 'Docker');
            need(await stock(p) === 1 && await spinners(p) === 1, action + ': no spinner although the Dashboard shows one'); o.looked = true;
            await until('Dashboard is done', async () => await stock(p) === 0); await until(action + ' is shown', async () => await title(p) === after, 600); need(await spinners(p) === 0, 'spinner left');
            await awayFrom(p); await until('menu closes', async () => !await visible(p));
        }
    },
    'Dashboard: short VM actions are shown as long as on the Dashboard': async ({page: p, o}) => {
        o.vm = 'stopped'; await dashboard(p, o, (q, json) => setTimeout(() => { o.vm = q.get('action').startsWith('domain-start') ? 'started' : 'stopped'; json({success: true, vmrcurl: ''}); }, 60));
        for (const action of ['domain-start', 'domain-stop', 'domain-start-console', 'domain-destroy', 'domain-start-consoleRV']) {
            o.looked = false; await stockAction(p, VMAJAX, {action, uuid: 'u1'}); await sleep(250); await open(p, 'VMs');
            need(await stock(p) === 1 && await spinners(p) === 1, action + ': no spinner although the Dashboard shows one'); o.looked = true;
            await until('Dashboard is done', async () => await stock(p) === 0); await until(action + ' is shown', async () => await title(p) === (action.startsWith('domain-start') ? 'Stop' : 'Start') + ' VM: win', 600); need(await spinners(p) === 0, 'spinner left');
            await awayFrom(p); await until('menu closes', async () => !await visible(p));
        }
    },
    'Dashboard: a failed action leaves no spinner': async ({page: p, o}) => {
        await dashboard(p, o, (q, json) => json(q.has('uuid') ? {error: 'no libvirt'} : {success: 'No such container'}));
        await stockAction(p, EVENTS, {action: 'start', container: 'c0'}); await stockAction(p, VMAJAX, {action: 'domain-stop', uuid: 'u1'}); await until('errors', async () => (await swals(p)).length === 2);
        await open(p, 'Docker'); need(await spinners(p) === 0 && await title(p) === 'Start container: ct0', 'Docker'); await p.hover(nav('VMs')); await until('VM as before', async () => await title(p) === 'Stop VM: win'); need(await spinners(p) === 0, 'VM spinner');
    },
    'Dashboard: the spinner ends some seconds after a reload that never arrives': async ({page: p, o}) => {
        o.reload = () => {}; await dashboard(p, o, (q, json) => { o.states.c0 = 'started'; json({success: true}); });
        await stockAction(p, EVENTS, {action: 'start', container: 'c0'}); await until('request', () => o.posts.length); await sleep(100); await openFake(p, 'Docker');
        await advance(p, 5000, 250); need(await spinners(p) === 1, 'ended too early'); await advance(p, 7000, 250); need(await spinners(p) === 0 && await title(p) === 'Stop container: ct0', 'spinner still turning');
    },
    'Dashboard: a failed reload ends the spinner': async ({page: p, o}) => {
        o.looked = false; o.reload = (_, done, r) => whenLooked(o, 300, () => { r.statusCode = 500; r.end(); }); await dashboard(p, o, (q, json) => { o.states.c0 = 'started'; json({success: true}); });
        await stockAction(p, EVENTS, {action: 'start', container: 'c0'}); await sleep(150); await open(p, 'Docker'); need(await spinners(p) === 1, 'no spinner'); o.looked = true; await until('started is shown', async () => await title(p) === 'Stop container: ct0', 1800);
    },
    'Dashboard: only a reload after the action ends the spinner': async ({page: p, o}) => {
        const answers = []; o.reload = (_, done) => answers.push(done); let finish; await dashboard(p, o, (_, json) => { finish = () => { o.states.c0 = 'started'; json({success: true}); }; });
        await p.evaluate(() => window.loadlist()); await until('older reload', () => answers.length === 1);
        await stockAction(p, EVENTS, {action: 'start', container: 'c0'}); await until('request', () => finish); finish(); await sleep(150); await open(p, 'Docker');
        answers[0](); await p.evaluate(() => { jQuery.post('/webGui/include/DashboardApps.php', {ntp: 'ntp'}); }); await sleep(200); need(await spinners(p) === 1, 'ended by an older reload or by the time server request');
        await until('own reload', () => answers.length === 2); await sleep(150); need(await spinners(p) === 1, 'ended before the reload'); answers[1](); await until('started is shown', async () => await title(p) === 'Stop container: ct0', 600);
    },
    'Dashboard: a container that stops again right after its start': async ({page: p, o}) => {
        await dashboard(p, o, (_, json) => { o.states.c0 = 'started'; json({success: true}); setTimeout(() => { o.states.c0 = 'stopped'; }, 500); });
        for (const opened of ['before', 'after']) {
            o.looked = opened === 'after'; await stockAction(p, EVENTS, {action: 'start', container: 'c0'}); await sleep(200);
            if (opened === 'before') { await open(p, 'Docker'); need(await spinners(p) === 1, 'no spinner'); o.looked = true; }
            await until('Dashboard is done', async () => await stock(p) === 0); if (opened === 'after') await open(p, 'Docker');
            await until('stopped is shown', async () => await title(p) === 'Start container: ct0', 800); need(await spinners(p) === 0, 'spinner left');
            await awayFrom(p); await until('menu closes', async () => !await visible(p));
        }
    },
    'Dashboard: a slow stop without an answer from Docker': async ({page: p, o}) => {
        o.states.c0 = 'started'; await dashboard(p, o, (_, json) => json({success: null}));
        await stockAction(p, EVENTS, {action: 'stop', container: 'c0'}); await sleep(200); await open(p, 'Docker');
        await p.evaluate(() => setTimeout(window.loadlist, 500)); // Unraid shows an error window; its OK button reloads the list.
        await until('Dashboard is done', async () => await stock(p) === 0); await sleep(300); need(await spinners(p) === 1, 'spinner ended although Docker still stops');
        o.states.c0 = 'stopped'; await until('stopped is shown', async () => await title(p) === 'Start container: ct0', 1800);
    },
    'Dashboard: a VM that is still shutting down after the reload': async ({page: p, o}) => {
        await dashboard(p, o, (_, json) => json({success: true})); await stockAction(p, VMAJAX, {action: 'domain-stop', uuid: 'u1'}); await sleep(200); await open(p, 'VMs');
        await until('Dashboard is done', async () => await stock(p) === 0); await sleep(300); need(await spinners(p) === 1, 'spinner ended although the VM still runs');
        o.vm = 'stopped'; await until('stopped is shown', async () => await title(p) === 'Start VM: win', 1800);
    },
    'Dashboard: leaving after the action shows the new state at once': async ({page: p, o}) => {
        o.reload = () => {}; await dashboard(p, o, (_, json) => { o.states.c0 = 'started'; json({success: true}); });
        await stockAction(p, EVENTS, {action: 'start', container: 'c0'}); await sleep(200); await p.goto(o.url + '/Tools'); await open(p, 'Docker'); await until('started is shown', async () => await title(p) === 'Stop container: ct0', 1200); need(await spinners(p) === 0, 'spinner left');
    },
    'Dashboard: restart and pause show the right state': async ({page: p, o}) => {
        o.states.c0 = 'started'; o.states.c1 = 'started'; await dashboard(p, o, (q, json) => { if (q.get('action') === 'pause') o.states.c1 = 'paused'; json({success: true}); });
        await stockAction(p, EVENTS, {action: 'restart', container: 'c0'}); await stockAction(p, EVENTS, {action: 'pause', container: 'c1'}); await stockAction(p, VMAJAX, {action: 'domain-restart', uuid: 'u1'}); await sleep(200);
        for (let i = 0; i < 2; i++) { await open(p, 'Docker'); await until('states', async () => await title(p) === 'Stop container: ct0' && await p.locator('.jnd-state-icon.paused').count() === 1); need(await spinners(p) === 0, 'spinner'); await sleep(900); }
        await p.hover(nav('VMs')); await until('VM', async () => await title(p) === 'Stop VM: win'); need(await spinners(p) === 0, 'VM spinner');
    },
    'Dashboard: a second action during the wait replaces the first': async ({page: p, o}) => {
        await dashboard(p, o, (q, json) => { o.states.c0 = q.get('action') === 'start' ? 'started' : 'stopped'; json({success: true}); });
        await stockAction(p, EVENTS, {action: 'start', container: 'c0'}); await sleep(250); await stockAction(p, EVENTS, {action: 'stop', container: 'c0'}); await sleep(100); await open(p, 'Docker');
        await until('stopped is shown', async () => await title(p) === 'Start container: ct0', 3000); await sleep(1500); need(await title(p) === 'Start container: ct0' && await spinners(p) === 0, 'state changed again');
    },
    'finding 5: the spinner ends when the state is never reached': async ({page: p, o}) => {
        o.action = (_, json) => json({success: true});
        await openFake(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => o.posts.length); await sleep(100);
        await advance(p, 50000); need(await spinners(p) === 1, 'spinner ended too early');
        await advance(p, 14000); need(await spinners(p) === 0, 'spinner still turning'); need(await title(p) === 'Start container: ct0', 'button missing');
    },
    /* What the server lists is decided in PHP (tools/boot_fixtures.py). Here: a menu with everything and one with only the boot entry. */
    'Main menu: mounted pool, array disk and boot are listed and lead to their folders': async ({page: p, o}) => {
        await open(p, 'Main'); const links = await p.locator('#jnd-overlay a.jnd-row, #jnd-overlay .jnd-row a').evaluateAll(a => a.map(x => x.getAttribute('href')));
        need(links.join() === ['fast', 'disk1'].map(x => '/Main/Browse?dir=/mnt/' + x).concat('/Main/Browse?dir=/boot').join(), 'links: ' + links);
        await p.locator('#jnd-overlay a[href="/Main/Browse?dir=/mnt/disk1"]').click(); await p.waitForURL(o.url + '/Main/Browse?dir=/mnt/disk1', {timeout: 5000});
    },
    'Main menu: with the array stopped only the boot entry is left, and it works': async ({page: p, o}) => {
        await open(p, 'Main'); const text = (await p.locator('#jnd-overlay').innerText()).split('\n').map(x => x.trim()).filter(Boolean);
        need(text.join() === 'Boot Pool,Internal Boot', 'menu: ' + text); await p.locator('#jnd-overlay a[href="/Main/Browse?dir=/boot"]').click(); await p.waitForURL(o.url + '/Main/Browse?dir=/boot', {timeout: 5000});
    },
    'finding 5: the spinner ends when the connection is lost': async ({page: p, o}) => {
        o.action = (_, json) => json({success: true});
        await openFake(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => o.posts.length); await sleep(100);
        await advance(p, 5000); o.providerDown = true; await advance(p, 60000); need(await spinners(p) === 0, 'spinner still turning');
    },
    'finding 5: the spinner ends when the start request and the connection fail': async ({page: p, o}) => {
        o.action = (_, json, r) => { o.providerDown = true; r.destroy(); };
        await openFake(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('error', async () => (await swals(p)).length); await sleep(100);
        await advance(p, 4000, 300); need(await spinners(p) === 0, 'spinner still turning');
    },
    'finding 5: no answer, then no connection is lost for good': async ({page: p, o}) => {
        o.action = () => {};
        await openFake(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => o.posts.length); await advance(p, 115000, 5000);
        o.providerDown = true; await advance(p, 10000); o.providerDown = false; o.states.c0 = 'started'; await advance(p, 5000);
        need(await title(p) === 'Stop container: ct0', 'state after the server is back: ' + await title(p));
    },
    'finding 3: page restored with the Back button': async ({page: p, o}) => {
        let finish; o.action = (_, json) => { finish = () => { o.states.c0 = 'started'; json({success: true}); }; };
        await p.evaluate(() => { const ajax = jQuery.ajax; jQuery.ajax = s => { const x = ajax(s); if (s.data?.action === 'start') window.last = x; return x; }; });
        await open(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => finish);
        await p.evaluate(() => { dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true})); }); o.states.c0 = 'started';
        await p.evaluate(() => { window.last.abort(); dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true})); });
        await until('started is shown', async () => await title(p) === 'Stop container: ct0', 3000); need(!(await swals(p)).length, 'error shown');
    },
    'finding 3: the action ends some seconds after the Back button': async ({page: p, o}) => {
        o.action = () => {};
        await p.evaluate(() => { const ajax = jQuery.ajax; jQuery.ajax = s => { const x = ajax(s); if (s.data?.action === 'start') window.last = x; return x; }; });
        await openFake(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => o.posts.length);
        await p.evaluate(() => { dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true})); window.last.abort(); dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true})); });
        await advance(p, 3000, 300); need(await spinners(p) === 1, 'spinner missing'); o.states.c0 = 'started'; await advance(p, 4000, 300);
        need(await title(p) === 'Stop container: ct0', 'state: ' + await title(p)); need(!(await swals(p)).length, 'error shown');
    },
    'a container that stops again right after its start, from the menu and with a second tab': async ({page: p, o, context}) => {
        const other = await context.newPage(); await other.goto(o.url + '/Tools'); await until('second tab', () => other.locator('[data-jnd-attached]').count());
        o.action = (_, json) => setTimeout(() => { o.states.c0 = 'started'; json({success: true}); o.states.c0 = 'stopped'; o.exits = {c0: Date.now()}; }, 700);
        for (const native of [false, true]) {
            await p.bringToFront(); await open(p, 'Docker'); await open(other, 'Docker'); const n = o.posts.length;
            if (native) await p.evaluate(u => { jQuery.post(u, {action: 'start', container: 'c0'}, null, 'json'); }, EVENTS); else await p.locator('.jnd-status-control').first().click();
            await until('request', () => o.posts.length > n); await until('spinner in both tabs', async () => await spinners(p) === 1 && await spinners(other) === 1, 600);
            for (const tab of [p, other]) { await until('stopped is shown', async () => await title(tab) === 'Start container: ct0', 2500); need(await spinners(tab) === 0, 'spinner left'); }
            need(!(await swals(p)).length, 'error shown'); for (const tab of [p, other]) { await awayFrom(tab); await until('menu closes', async () => !await visible(tab)); }
        }
    },
    'a container that stops some seconds after its start is shown as stopped': async ({page: p, o, context}) => {
        const other = await context.newPage(); await other.goto(o.url + '/Tools'); await until('second tab', () => other.locator('[data-jnd-attached]').count());
        o.action = (_, json) => { o.states.c0 = 'started'; json({success: true}); setTimeout(() => { o.states.c0 = 'stopped'; }, 2500); };
        await p.bringToFront(); await open(p, 'Docker'); await open(other, 'Docker'); await p.locator('.jnd-status-control').first().click();
        for (const tab of [p, other]) await until('started is shown', async () => await title(tab) === 'Stop container: ct0', 2000);
        for (const tab of [p, other]) await until('stopped is shown', async () => await title(tab) === 'Start container: ct0', 6500);
    },
    'an answer from before the end of a slow start does not end the spinner': async ({page: p, o}) => {
        let finish; o.exits = {c0: Date.now() - 1000}; // stopped a moment before it is started again
        o.action = (q, json) => { if (q.get('container') === 'c1') return json({success: true}); finish = () => { o.states.c0 = 'started'; json({success: true}); }; };
        await open(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => finish);
        await p.evaluate(u => { jQuery.post(u, {action: 'restart', container: 'c1'}, null, 'json'); }, EVENTS); // keeps the menu asking
        o.hold = []; await until('old request', () => o.hold.length, 3000); const old = o.hold, before = o.docker(); o.hold = null;
        finish(); await sleep(150); o.frozen = before; old.forEach(answer => answer()); o.frozen = null; await sleep(100);
        need(await title(p) !== 'Start container: ct0', 'old state shown'); await until('started is shown', async () => await title(p) === 'Stop container: ct0', 2500);
    },
    'a container that stopped before the start still shows the spinner': async ({page: p, o}) => {
        o.exits = {c0: Date.now() - 20000}; o.action = (_, json) => json({success: true});
        await open(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => o.posts.length); await sleep(2500);
        need(await spinners(p) === 1, 'spinner ended by an earlier stop');
        const row = await p.locator('.jnd-status-row').nth(2).elementHandle(); await sleep(2200); need(await row.evaluate(e => e.isConnected), 'unchanged menu was rebuilt');
        o.states.c0 = 'started'; await until('started is shown', async () => await title(p) === 'Stop container: ct0', 2500);
    },
    'a container that stops some seconds after its start, without an answer to this page': async ({page: p, o}) => {
        const crash = () => { o.states.c0 = 'started'; setTimeout(() => { o.states.c0 = 'stopped'; }, 2500); };
        const cases = [
            async () => { await p.locator('.jnd-status-control').first().click(); await until('request', () => o.posts.length); await p.goto(o.url + '/Tools'); await until('attached', () => p.locator('[data-jnd-attached]').count()); await open(p, 'Docker'); },
            async () => { await p.locator('.jnd-status-control').first().click(); },
        ];
        for (const [i, act] of cases.entries()) {
            o.posts.length = 0; o.action = (_, json) => { setTimeout(crash, 900); if (i) json({success: null}); };
            await open(p, 'Docker'); await act(); await until('started is shown', async () => await title(p) === 'Stop container: ct0', 3500);
            await until('stopped is shown', async () => await title(p) === 'Start container: ct0', 6500); await awayFrom(p); await until('menu closes', async () => !await visible(p));
        }
    },
    'a second tab that slept during the start shows the stop': async ({page: p, o, context}) => {
        const other = await context.newPage(); await other.goto(o.url + '/Tools'); await until('second tab', () => other.locator('[data-jnd-attached]').count());
        o.action = (_, json) => { o.exits = {c0: Date.now()}; json({success: true}); };
        await p.bringToFront(); await open(p, 'Docker'); const asleep = other.evaluate(() => { const end = Date.now() + 5000; while (Date.now() < end); });
        await sleep(100); await p.locator('.jnd-status-control').first().click(); await asleep; await other.bringToFront(); await open(other, 'Docker');
        await until('stopped is shown', async () => await title(other) === 'Start container: ct0', 2500); need(await spinners(other) === 0, 'spinner left');
    },
    'a second tab that slept for most of a minute does not wait another minute': async ({page: p, o}) => {
        o.action = (_, json) => json({success: true}); await p.goto(o.url + '/Tools'); await until('attached', () => p.locator('[data-jnd-attached]').count()); await until('warm-up', () => o.hits.vms); await sleep(150);
        // The messages of the first tab, as they arrive 50 seconds late. Docker now says "About a minute ago".
        await p.evaluate(() => { const post = BroadcastChannel.prototype.postMessage; let made; BroadcastChannel.prototype.postMessage = function (m) { made = [this.name, m]; return post.call(this, m); }; jQuery.post('/plugins/dynamix.docker.manager/include/Events.php', {action: 'pause', container: 'x'}, null, 'json'); window.madeBy = made; });
        await p.evaluate(() => { const [name, m] = window.madeBy, c = new BroadcastChannel(name), send = (phase, ms, confirmed) => c.postMessage({...m, source: 'first', phase, control: {kind: 'docker', id: 'c0', action: 'start'}, expectedState: 'started', confirmed, time: Date.now() - ms}); send('begin', 57500); send('refresh', 57000, true); });
        await sleep(100); await open(p, 'Docker'); need(await spinners(p) === 1, 'message not taken'); await until('stopped is shown', async () => await title(p) === 'Start container: ct0', 5000);
    },
    'the menu is opened on another page only after a minute': async ({page: p, o}) => {
        o.action = (_, json) => { o.exits = {c0: Date.now()}; json({success: true}); }; await until('warm-up', () => o.hits.vms); await sleep(150);
        await p.evaluate(u => { jQuery.post(u, {action: 'start', container: 'c0'}, null, 'json'); }, EVENTS); await until('request', () => o.posts.length); await sleep(150);
        o.exits.c0 -= 64000; // as if 64 seconds had passed
        need(await p.evaluate(() => { let n = 0; for (const k of Object.keys(sessionStorage)) if (k.startsWith('jnd-transitions:') && !k.endsWith(':unsettled')) { const all = JSON.parse(sessionStorage[k]); for (const t of all) { t.startedAt -= 64000; t.expiresAt -= 64000; n++; } sessionStorage[k] = JSON.stringify(all); } return n; }) === 1, 'action not stored');
        await p.goto(o.url + '/Tools'); await until('attached', () => p.locator('[data-jnd-attached]').count()); await open(p, 'Docker');
        await until('stopped is shown', async () => await title(p) === 'Start container: ct0', 1500); need(await spinners(p) === 0, 'spinner left');
    },
    'leaving the page after the answer, and the container has stopped again': async ({page: p, o}) => {
        o.action = (_, json) => { o.exits = {c0: Date.now()}; json({success: true}); }; await open(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => o.posts.length); await sleep(120);
        await p.goto(o.url + '/Tools'); await until('attached', () => p.locator('[data-jnd-attached]').count()); await open(p, 'Docker');
        await until('stopped is shown', async () => await title(p) === 'Start container: ct0', 1500);
    },
    'finding 2: the web server or Docker gives up waiting before the container stops': async ({page: p, o}) => {
        for (const reply of [(_, json, r) => { r.statusCode = 504; r.end(); }, (_, json) => json({success: null})]) {
            for (const native of [false, true]) {
                o.states.c0 = 'started'; o.action = reply; const n = o.posts.length;
                await awayFrom(p); await advance(p, 20000, 1000); await openFake(p, 'Docker'); await until('running', async () => { await p.clock.runFor(100); return await title(p) === 'Stop container: ct0'; });
                if (native) await p.evaluate(u => { jQuery.post(u, {action: 'stop', container: 'c0'}, null, 'json'); }, EVENTS); else await p.locator('.jnd-status-control').first().click();
                await until('request', () => o.posts.length > n); await sleep(100); await advance(p, 5000, 300);
                need(await spinners(p) === 1, 'spinner missing'); need(!(await swals(p)).length, 'error shown: ' + await swals(p));
                o.states.c0 = 'stopped'; await advance(p, 4000, 300); need(await title(p) === 'Start container: ct0', 'state: ' + await title(p));
            }
        }
    },
    'finding 6: held or repeated Enter acts on one container only': async ({page: p, o}) => {
        let finish; o.action = (_, json) => { finish = () => { o.states.c0 = 'started'; json({success: true}); }; };
        await p.focus('a[href="/Docker"]'); await p.keyboard.press('ArrowDown'); await until('focus in menu', () => p.evaluate(() => document.activeElement.matches('.jnd-status-control')));
        await p.keyboard.down('Enter'); for (let i = 0; i < 4; i++) { await p.keyboard.down('Enter'); await sleep(60); }
        await until('request', () => finish); need(o.posts.length === 1, o.posts.length + ' requests while Enter is held');
        await p.keyboard.up('Enter'); await p.keyboard.press('Enter'); await sleep(200); need(o.posts.length === 1, 'second Enter acted on another container');
        await p.keyboard.down('Enter'); finish(); await until('started', async () => await title(p) === 'Stop container: ct0');
        need(await p.evaluate(() => document.activeElement.title) === 'Stop container: ct0', 'focus is not back on the same container');
        for (let i = 0; i < 4; i++) { await p.keyboard.down('Enter'); await sleep(60); } await p.keyboard.up('Enter'); need(o.posts.length === 1, 'held Enter stopped it again');
    },
    'finding 6: held Space does not press the button that follows': async ({page: p, o}) => {
        let finish; o.action = (_, json) => { finish = () => { o.states.c0 = 'started'; json({success: true}); }; };
        await p.focus('a[href="/Docker"]'); await p.keyboard.press('ArrowDown'); await until('focus in menu', () => p.evaluate(() => document.activeElement.matches('.jnd-status-control')));
        await p.keyboard.press('Space'); await until('request', () => finish); await sleep(100);
        await p.keyboard.down('Space'); await p.keyboard.down('Space'); finish(); await until('started', async () => await title(p) === 'Stop container: ct0');
        for (let i = 0; i < 4; i++) { await p.keyboard.down('Space'); await sleep(60); } await p.keyboard.up('Space'); await sleep(150); need(o.posts.length === 1, 'held Space stopped it again');
        o.action = (_, json) => { o.states.c0 = 'stopped'; json({success: true}); }; await p.keyboard.press('Space'); await until('a new press works', () => o.posts.length === 2);
    },
    'finding 3: a pause in a new tab ends the spinner in the first': async ({page: p, o, context}) => {
        o.action = (_, json) => json({success: true}); await until('warm-up', () => o.hits.vms); await sleep(200);
        const post = async (tab, action) => { const n = o.posts.length; await tab.evaluate(([u, action]) => { jQuery.post(u, {action, container: 'c0'}, null, 'json'); }, [EVENTS, action]); await until('request', () => o.posts.length > n); await sleep(150); };
        await post(p, 'start'); const other = await context.newPage(); await other.goto(o.url + '/Tools'); await until('second tab', () => other.locator('[data-jnd-attached]').count());
        o.states.c0 = 'paused'; await post(other, 'pause'); await p.bringToFront(); await open(p, 'Docker'); await until('pause is shown', () => p.locator('.jnd-state-icon.paused').count(), 2500); need(await spinners(p) === 0, 'spinner');
    },
    'finding 6: an entry that disappears never moves the focus to a button': async ({page: p, o}) => {
        await p.focus('a[href="/Docker"]'); await p.keyboard.press('ArrowDown'); await until('focus in menu', () => p.evaluate(() => document.activeElement.matches('.jnd-status-control')));
        o.frozen = o.docker().slice(1); await p.evaluate(() => { const now = Date.now; Date.now = () => now() + 60000; dispatchEvent(new Event('focus')); });
        await until('shorter list', async () => await p.locator('#jnd-overlay .jnd-status-row').count() === 2); await sleep(100);
        need(await p.evaluate(() => document.activeElement.getAttribute('href')) === '/Docker', 'focus is on ' + await p.evaluate(() => document.activeElement.outerHTML));
    },
    'finding 6: an empty menu closes with Escape and Tab': async ({page: p}) => {
        for (const key of ['Escape', 'Tab']) {
            await p.focus('a[href="/Docker"]'); await p.keyboard.press('ArrowDown'); await until('menu', () => visible(p)); await sleep(200); await p.keyboard.press(key); await sleep(400);
            need(!await visible(p), 'still open after ' + key);
        }
    },
    'finding 3: leaving the page during a pause or Stop all': async ({page: p, o}) => {
        const ALL = EVENTS.replace('Events', 'ContainerManager');
        for (const [u, d, ms, result] of [[EVENTS, {action: 'pause', container: 'c0'}, 300, 'paused'], [ALL, {action: 'stop'}, 1800, 'stopped']]) {
            o.states.c0 = 'started'; o.action = (_, json) => { setTimeout(() => { o.states.c0 = result; json({success: true}); }, ms); };
            await p.evaluate(() => sessionStorage.clear()); await p.goto(o.url + '/Dashboard'); await until('attached', () => p.locator('[data-jnd-attached]').count());
            await open(p, 'Docker'); await until('running', async () => await title(p) === 'Stop container: ct0'); await awayFrom(p); await sleep(500);
            const n = o.posts.length; await p.evaluate(([u, d]) => { jQuery.post(u, d, null, 'json'); }, [u, d]); await until('request', () => o.posts.length > n);
            await p.goto(o.url + '/Tools'); await until('attached', () => p.locator('[data-jnd-attached]').count()); await open(p, 'Docker');
            await until(result + ' is shown', () => p.locator('#jnd-overlay .jnd-status-row').first().locator('.jnd-state-icon.' + result).count(), 4500);
        }
    },
    'finding 3: a single action does not hide a running Stop all': async ({page: p, o}) => {
        const ALL = EVENTS.replace('Events', 'ContainerManager'); o.states.c0 = o.states.c1 = o.states.c2 = 'started';
        o.action = (d, json) => {
            const id = d.get('container'); if (id) { o.states[id] = d.get('action') === 'pause' ? 'paused' : 'stopped'; return json({success: true}); }
            setTimeout(() => { o.states.c0 = 'stopped'; json({success: true}); }, 2500);
        };
        await p.evaluate(([ALL, EVENTS]) => { jQuery.post(ALL, {action: 'stop'}, null, 'json'); jQuery.post(EVENTS, {action: 'stop', container: 'c1'}, null, 'json'); jQuery.post(EVENTS, {action: 'pause', container: 'c2'}, null, 'json'); }, [ALL, EVENTS]);
        await until('requests', () => o.posts.length === 3); await sleep(300); await p.goto(o.url + '/Tools'); await until('attached', () => p.locator('[data-jnd-attached]').count());
        await open(p, 'Docker'); need(await title(p) === 'Stop container: ct0', 'too early'); await until('stopped is shown', async () => await title(p) === 'Start container: ct0', 4500);
    },
    'finding 3: a pause on the next page does not hide a running Stop all': async ({page: p, o}) => {
        const ALL = EVENTS.replace('Events', 'ContainerManager'); o.states.c0 = 'started'; let finish;
        o.action = (d, json) => { if (d.get('container')) return json({success: true}); finish = () => { o.states.c0 = 'stopped'; json({success: true}); }; };
        await p.evaluate(u => { jQuery.post(u, {action: 'stop'}, null, 'json'); }, ALL); await until('request', () => finish); await p.goto(o.url + '/Tools'); await until('attached', () => p.locator('[data-jnd-attached]').count());
        await p.evaluate(u => { jQuery.post(u, {action: 'pause', container: 'c1'}, null, 'json'); }, EVENTS); await until('pause', () => o.posts.length === 2); await sleep(200);
        await open(p, 'Docker'); await until('still running', async () => await title(p) === 'Stop container: ct0'); await sleep(500); finish(); await until('stopped is shown', async () => await title(p) === 'Start container: ct0', 4500);
    },
    'asking after a pause ends when its time is over': async ({page: p, o}) => {
        o.action = (_, json) => json({success: true}); await openFake(p, 'Docker');
        await p.evaluate(u => { jQuery.post(u, {action: 'pause', container: 'c0'}, null, 'json'); }, EVENTS); await until('request', () => o.posts.length); await sleep(100); await p.clock.runFor(300);
        const h = o.hits.docker; await advance(p, 65000, 1000); const n = o.hits.docker - h; need(n > 5 && n < 25, n + ' requests in the first minute');
        const e = o.hits.docker; await advance(p, 30000, 1000); need(o.hits.docker === e, 'still asking');
    },
    'finding 3: a pause or forced stop replaces an earlier start': async ({page: p, o, context}) => {
        const VM = EVENTS.replace('docker', 'vm').replace('Events', 'VMajax'); o.vm = 'stopped';
        const other = await context.newPage(); await other.goto(o.url + '/Tools'); await until('second tab', () => other.locator('[data-jnd-attached]').count());
        o.action = (_, json) => json({success: true}); await until('warm-up', () => o.hits.vms); await sleep(200);
        const post = async (u, d) => { const n = o.posts.length; await p.evaluate(([u, d]) => { jQuery.post(u, d, null, 'json'); }, [u, d]); await until('request', () => o.posts.length > n); await sleep(150); };
        await post(EVENTS, {action: 'start', container: 'c0'}); await post(VM, {action: 'domain-start', uuid: 'u1'});
        o.states.c0 = 'paused'; await post(EVENTS, {action: 'pause', container: 'c0'}); await post(VM, {action: 'domain-destroy', uuid: 'u1'});
        for (const tab of [p, other]) {
            await tab.bringToFront(); await open(tab, 'Docker'); await until('pause is shown', () => tab.locator('.jnd-state-icon.paused').count(), 2500); need(await spinners(tab) === 0, 'Docker spinner');
            await awayFrom(tab); await sleep(600); await open(tab, 'VMs'); await until('stopped is shown', async () => await title(tab) === 'Start VM: win', 2500);
        }
    },
    'finding 6: focus stays on the WebUI button': async ({page: p, o}) => {
        await p.focus('a[href="/Docker"]'); await p.keyboard.press('ArrowDown'); await until('buttons', () => p.locator('.jnd-webui-control').count());
        need(await p.locator('.jnd-log-control').count() > 0, 'no log button');
        const at = () => p.evaluate(() => document.activeElement.className);
        for (let i = 0; i < 20 && !/webui/.test(await at()); i++) await p.keyboard.press('ArrowDown'); need(/webui/.test(await at()), 'button not reached');
        o.states.c2 = 'paused'; const h = o.hits.docker; await p.evaluate(() => { const now = Date.now; Date.now = () => now() + 60000; dispatchEvent(new Event('focus')); });
        await until('refresh', () => o.hits.docker > h); await until('redraw', () => p.locator('.jnd-state-icon.paused').count()); need(/webui/.test(await at()), 'focus is on ' + await at());
    },
    'finding 3: leaving was stopped, the page stays': async ({page: p, o}) => {
        await p.evaluate(() => { const ajax = jQuery.ajax; jQuery.ajax = s => { const x = ajax(s); if (s.data?.action) window.last = x; return x; }; });
        for (const native of [false, true]) {
            o.states.c0 = 'stopped'; o.action = () => {}; const n = o.posts.length;
            await awayFrom(p); await advance(p, 20000, 1000); await openFake(p, 'Docker'); await until('stopped', async () => { await p.clock.runFor(100); return await title(p) === 'Start container: ct0'; });
            if (native) await p.evaluate(u => { jQuery.ajax({url: u, type: 'POST', data: {action: 'start', container: 'c0'}}); }, EVENTS); else await p.locator('.jnd-status-control').first().click();
            await until('request', () => o.posts.length > n);
            await p.evaluate(() => { dispatchEvent(new Event('beforeunload')); window.last.abort(); }); await advance(p, 2000, 300); need(await spinners(p) === 1, 'spinner missing');
            o.states.c0 = 'started'; await advance(p, 4000, 300); need(await title(p) === 'Stop container: ct0', 'state: ' + await title(p)); need(!(await swals(p)).length, 'error shown');
        }
    },
    'an older answer is not shown after a pause': async ({page: p, o}) => {
        o.states.c0 = 'started'; o.action = (_, json) => json({success: true}); await until('warm-up', () => o.hits.vms); await sleep(150);
        o.hold = []; await p.evaluate(() => { const now = Date.now; Date.now = () => now() + 60000; dispatchEvent(new Event('focus')); }); await until('request', () => o.hold.length);
        const old = o.docker().map(x => ({...x}));
        await p.evaluate(u => { jQuery.post(u, {action: 'pause', container: 'c0'}, null, 'json'); }, EVENTS); await until('pause', () => o.posts.length); await sleep(100); o.states.c0 = 'paused';
        await p.hover(nav('Docker')); await sleep(300); o.frozen = old; o.hold.forEach(answer => answer()); o.hold = null; o.frozen = null;
        await until('pause is shown', () => p.locator('.jnd-state-icon.paused').count(), 3000);
    },
    'finding 7: Ctrl+click is not lost': async ({page: p, o}) => {
        await open(p, 'Docker'); o.action = (_, json) => json({success: true}); await p.locator('.jnd-status-control').first().click(); await until('request', () => o.posts.length); await sleep(700);
        await p.evaluate(() => { window.ctrl = 0; document.addEventListener('click', e => { if (e.ctrlKey) window.ctrl++; e.preventDefault(); }, true); });
        const box = await p.locator('a[href="/Docker/ct2"]').boundingBox(); await p.mouse.move(box.x + 10, box.y + 5); await p.keyboard.down('Control');
        await p.mouse.down(); o.states.c1 = 'started'; const h = o.hits.docker; await until('two refreshes', () => o.hits.docker > h + 1); await sleep(100); await p.mouse.up(); await p.keyboard.up('Control');
        need(await p.evaluate(() => window.ctrl) === 1, 'Ctrl+click lost');
    },
    'finding 6: focus stays on the right one of two equal names': async ({page: p, o}) => {
        const share = '/Main/Browse?dir=/mnt/remotes/Media'; const at = () => p.evaluate(() => document.activeElement.getAttribute('href'));
        await open(p, 'Main'); await until('remote share', () => p.locator(`#jnd-overlay a[href="${share}"]`).count()); await awayFrom(p); await until('closed', async () => !await visible(p));
        await p.evaluate(() => { const now = Date.now; Date.now = () => now() + 60000; });
        o.remotes = [{type: 'item', label: 'Added', href: '/Main/Browse?dir=/mnt/remotes/Added'}, ...o.remotes]; o.hold = [];
        await p.focus('a[href="/Main"]'); await p.keyboard.press('ArrowDown'); await until('old list', () => p.locator(`#jnd-overlay a[href="${share}"]`).count());
        for (let i = 0; i < 9 && await at() !== share; i++) await p.keyboard.press('ArrowDown'); need(await at() === share, 'share not reached');
        await until('request', () => o.hold.length); o.hold.forEach(answer => answer()); o.hold = null;
        await until('changed list', () => p.locator('#jnd-overlay a[href$="/Added"]').count()); await sleep(100); need(await at() === share, 'focus is on ' + await at());
    },
    'finding 7: middle click and Ctrl+click': async ({page: p, o}) => {
        await open(p, 'Docker'); o.action = (_, json) => json({success: true}); await p.locator('.jnd-status-control').first().click(); await until('request', () => o.posts.length); await sleep(700);
        await p.evaluate(() => { window.aux = 0; document.addEventListener('auxclick', e => { window.aux++; e.preventDefault(); }, true); });
        const box = await p.locator('a[href="/Docker/ct2"]').boundingBox(); await p.mouse.move(box.x + 10, box.y + 5);
        await p.mouse.down({button: 'middle'}); o.states.c1 = 'started'; const h = o.hits.docker; await until('two refreshes', () => o.hits.docker > h + 1); await sleep(100); await p.mouse.up({button: 'middle'});
        need(await p.evaluate(() => window.aux) === 1, 'middle click lost');
        await p.evaluate(() => { const a = document.querySelector('a[href="/Docker/ct2"]'); a.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, button: 0, ctrlKey: true})); a.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true})); });
        o.states.c0 = 'started'; await until('display goes on', async () => await title(p) === 'Stop container: ct0', 2500);
    },
    'finding 5: one failed action does not stop watching another': async ({page: p, o}) => {
        let failB; o.action = (q, json) => q.get('container') === 'c0' ? json({success: true}) : (failB = () => json({success: 'broken'}));
        await open(p, 'Docker'); const buttons = p.locator('.jnd-status-row'); await buttons.nth(1).locator('.jnd-status-control').click(); await buttons.nth(0).locator('.jnd-status-control').click();
        await until('both requests', () => failB && o.posts.length === 2); await sleep(700); failB(); await until('error', async () => (await swals(p)).length); await sleep(300);
        o.states.c0 = 'started'; await until('first container is shown as started', async () => await title(p) === 'Stop container: ct0', 3000);
    },
    'finding 6: keyboard keeps working when an old list is refreshed': async ({page: p, o}) => {
        await until('warm-up', () => o.hits.vms); await sleep(100); await p.clock.runFor(16000); await sleep(50);
        o.states.c0 = 'started'; o.hold = [];
        await p.focus('a[href="/Docker"]'); await p.keyboard.press('ArrowDown');
        await until('focus in menu', async () => { await p.clock.runFor(20); return p.evaluate(() => !!document.activeElement.closest('#jnd-overlay')); });
        await until('refresh', () => o.hold.length); o.hold.forEach(answer => answer()); o.hold = null;
        await until('refreshed menu', async () => { await p.clock.runFor(20); return await title(p) === 'Stop container: ct0'; });
        need(await title(p) === 'Stop container: ct0', 'new state not shown');
        const label = () => p.evaluate(() => document.activeElement.title || document.activeElement.textContent);
        need(await label() === 'Stop container: ct0' || await label() === 'ct0', 'focus lost, now on: ' + (await label()).slice(0, 40));
        await p.keyboard.press('ArrowDown'); need(['ct0', 'Start container: ct1'].includes(await label()), 'arrow key does not move: ' + await label());
        await p.keyboard.press('Escape'); need(!await visible(p), 'Escape does not close');
    },
    'finding 6: Tab leaves and closes the menu': async ({page: p}) => {
        const at = () => p.evaluate(() => document.activeElement.getAttribute('href'));
        await p.focus('a[href="/Docker"]'); await p.keyboard.press('ArrowDown'); await until('focus in menu', () => p.evaluate(() => !!document.activeElement.closest('#jnd-overlay')));
        for (let i = 0; i < 5; i++) await p.keyboard.press('Tab'); need(await visible(p), 'closed too early');
        await p.keyboard.press('Tab'); need(!await visible(p), 'still open after Tab'); need(await at() === '/VMs', 'Tab went to ' + await at());
        await p.focus('a[href="/Docker"]'); await p.keyboard.press('ArrowDown'); await until('focus in menu', () => p.evaluate(() => !!document.activeElement.closest('#jnd-overlay')));
        await p.keyboard.press('Shift+Tab'); need(!await visible(p), 'still open after Shift+Tab'); need(await at() === '/Docker', 'Shift+Tab went to ' + await at());
    },
    'finding 7: a refresh between press and release keeps the click': async ({page: p, o}) => {
        o.action = (_, json) => json({success: true});
        await open(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => o.posts.length); await sleep(700);
        await p.evaluate(() => { window.clicks = 0; document.addEventListener('click', e => { if (e.target.closest('a[href="/Docker/ct2"]')) { window.clicks++; e.preventDefault(); } }, true); });
        const box = await p.locator('a[href="/Docker/ct2"]').boundingBox(); await p.mouse.move(box.x + 10, box.y + 5);
        for (let i = 1; i <= 2; i++) {
            await p.mouse.down(); o.states.c1 = i % 2 ? 'started' : 'stopped'; const h = o.hits.docker; await until('two refreshes', () => o.hits.docker > h + 1); await sleep(100); await p.mouse.up();
            need(await p.evaluate(() => window.clicks) === i, 'click lost');
            await until('held back refresh appears', async () => (await title(p, 1)) === (i % 2 ? 'Stop' : 'Start') + ' container: ct1', 1500);
        }
        const row = await p.locator('.jnd-status-row').nth(2).elementHandle(); await sleep(1200); need(await row.evaluate(e => e.isConnected), 'unchanged menu was rebuilt');
    },
    'finding 9: another tab ends its spinner after the first tab left': async ({page: p, o, context}) => {
        let finish; o.action = (_, json) => { finish = () => { o.states.c0 = 'started'; json({success: true}); }; };
        const other = await context.newPage(); await other.goto(o.url + '/Shares'); await until('attached', () => other.locator('[data-jnd-attached]').count());
        await open(p, 'Docker'); await p.locator('.jnd-status-control').first().click(); await until('request', () => finish); await p.goto('about:blank');
        await open(other, 'Docker'); await sleep(300); need(await spinners(other) === 1, 'other tab must show the running start');
        finish(); await until('other tab shows started', async () => await title(other) === 'Stop container: ct0', 3000);
    },
    'finding 10: a WebUI template does not prevent reuse': async ({page: p, o}) => {
        await until('warm-up', () => o.hits.vms); await sleep(150); const before = o.hits.docker;
        await p.goto(o.url + '/Tools'); await open(p, 'Docker'); await sleep(300);
        need(o.hits.docker === before, 'list was requested again'); need(await p.locator('.jnd-webui-control').count() === 0, 'button for an unusable address');
    },
    'finding 14: hidden tabs cause no requests': async ({page: p, o}) => {
        await sleep(400); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await sleep(200);
        need(!o.hits.docker && !o.hits.vms, JSON.stringify(o.hits)); await open(p, 'Shares');
    },
    'changed quick-action setting shows at once': async ({page: p, o}) => {
        await until('warm-up', () => o.hits.vms); await sleep(150); o.quick = true;
        await p.goto(o.url + '/Tools'); await open(p, 'Docker'); await until('button', () => title(p), 1500);
    },
    'scroll position survives refreshes': async ({page: p, o}) => {
        o.action = (_, json) => json({success: true});
        await open(p, 'Docker'); const box = await p.locator('.jnd-scroll').boundingBox(); await p.mouse.move(box.x + 100, box.y + 200);
        await p.evaluate(() => { window.wheels = 0; document.addEventListener('wheel', () => { window.wheels++; }, {passive: true, capture: true}); }); await p.mouse.wheel(0, 700); await sleep(300);
        const top = () => p.evaluate(() => document.querySelector('.jnd-scroll').scrollTop); let start = await top();
        for (let i = 0; i < 20; i++) { await sleep(150); const now = await top(); if (now > 300 && now === start) break; start = now; } // WebKit scrolls more slowly
        need(start > 300, `did not scroll: ${start}, wheel ${await p.evaluate(() => window.wheels)}`);
        await p.evaluate(() => [...document.querySelectorAll('.jnd-status-control')].find(e => e.getBoundingClientRect().top > 250).click()); await sleep(1500); need(Math.abs(await top() - start) < 3, `moved from ${start} to ${await top()}`);
    },
};
/* Touch on phone and tablet sizes. A tap on a navigation item follows Unraid's own link here. Safari on iPhone and iPad is
 * known to send only the hover part of a first tap when that opens something; these engines do not imitate that, so the tests
 * open the menu with that hover part. How a real iPhone or iPad behaves can only be seen there. */
for (const [kind, device] of [['phone', 'iPhone 15'], ['tablet', 'iPad (gen 7)']]) {
    const touch = (name, fn) => { tests[`touch, ${kind}: ${name}`] = Object.assign(fn, {device}); };
    const tap = async (p, selector, i = 0) => { const box = await p.locator(selector).nth(i).boundingBox(); await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); };
    const hoverPart = (p, t) => p.evaluate(t => { const nav = document.querySelector(`a[href="/${t}"]`).parentElement; for (const type of ['mouseover', 'mouseenter', 'mousemove']) nav.dispatchEvent(new MouseEvent(type, {bubbles: type !== 'mouseenter'})); }, t);
    const show = async (p, t) => { await hoverPart(p, t); await until(t + ' menu opens', () => p.locator('#jnd-overlay.jnd-visible :is(.jnd-row, .jnd-status-row, .jnd-static-row)').count()); };
    touch('a tap on a navigation item opens that page', async ({page: p, o}) => { await tap(p, 'a[href="/Shares"]'); await p.waitForURL(o.url + '/Shares', {timeout: 5000}); await until('attached', () => p.locator('[data-jnd-attached]').count()); need(!await visible(p), 'menu left open'); });
    touch('the menu fits the screen, stays open and closes with a tap elsewhere', async ({page: p}) => {
        for (const t of ['Shares', 'VMs', 'Docker']) {
            await show(p, t); await sleep(600); need(await visible(p), t + ' menu closed by itself');
            const box = await p.locator('#jnd-overlay').boundingBox(), size = p.viewportSize(); need(box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height, t + ' menu outside the screen: ' + JSON.stringify(box));
            await p.touchscreen.tap(size.width / 2, size.height - 20); await until(t + ' menu closes', async () => !await visible(p));
        }
    });
    touch('a tap follows a link in the menu', async ({page: p, o}) => { await show(p, 'Docker'); await tap(p, '#jnd-overlay a[href="/Docker/ct1"]'); await p.waitForURL(o.url + '/Docker/ct1', {timeout: 5000}); });
    touch('a tap starts and stops a container', async ({page: p, o}) => {
        o.action = (q, json) => setTimeout(() => { o.states[q.get('container')] = q.get('action') === 'start' ? 'started' : 'stopped'; json({success: true}); }, 500);
        await show(p, 'Docker');
        for (const [i, before, after] of [[1, 'Start', 'Stop'], [2, 'Stop', 'Start']]) {
            await tap(p, '#jnd-overlay .jnd-status-control'); await until('spinner', async () => await spinners(p) === 1); need(await visible(p), 'menu closed');
            await until(after + ' is shown', async () => await title(p) === after + ' container: ct0'); need(o.posts.length === i, `${before}: ${o.posts.length} requests`);
        }
    });
    touch('the menu stays open when the browser reports after a tap that a mouse has left it', async ({page: p, o}) => {
        o.action = () => {}; await show(p, 'Docker'); await tap(p, '#jnd-overlay .jnd-status-control'); await until('spinner', async () => await spinners(p) === 1);
        await p.evaluate(() => document.getElementById('jnd-overlay').dispatchEvent(new MouseEvent('mouseleave'))); await sleep(600); need(await visible(p), 'menu closed');
        await p.evaluate(() => { document.body.dispatchEvent(new PointerEvent('pointermove', {bubbles: true, pointerType: 'mouse'})); document.getElementById('jnd-overlay').dispatchEvent(new MouseEvent('mouseleave')); });
        await until('a real mouse still closes it', async () => !await visible(p), 1500);
    });
    touch('a submenu opens with a tap and all its links can be reached', async ({page: p, o}) => {
        await show(p, 'Main'); await tap(p, '#jnd-overlay .jnd-submenu-trigger'); await until('submenu', () => p.locator('#jnd-overlay a[href="/Settings/e0"]').isVisible()); await sleep(600);
        const last = p.locator('#jnd-overlay a[href="/Settings/e24"]'); await last.evaluate(e => e.scrollIntoView({block: 'nearest'})); await sleep(200);
        const at = await last.boundingBox(), size = p.viewportSize(); need(at && at.x >= 0 && at.y >= 0 && at.y + at.height <= size.height, 'last link outside the screen: ' + JSON.stringify(at));
        await tap(p, '#jnd-overlay a[href="/Settings/e24"]'); await p.waitForURL(o.url + '/Settings/e24', {timeout: 5000});
    });
    touch('a long list scrolls inside the menu', async ({page: p}) => {
        await show(p, 'Docker'); const box = await p.locator('#jnd-overlay').boundingBox(), size = p.viewportSize(); need(box.y >= 0 && box.y + box.height <= size.height, 'menu outside the screen: ' + JSON.stringify(box));
        const last = p.locator('#jnd-overlay a[href="/Docker/ct59"]'); await last.evaluate(e => e.scrollIntoView()); await sleep(200); const at = await last.boundingBox(); need(at.y >= box.y && at.y + at.height <= box.y + box.height + 1, 'last entry not reachable'); need(await visible(p), 'menu closed');
    });
}
const submenu = [{type: 'item', label: 'Top', href: '/Settings/top'}, {type: 'submenu', label: 'More', children: Array.from({length: 25}, (_, i) => ({type: 'item', label: 'Entry ' + i, href: '/Settings/e' + i}))}];
const options = {
    'touch, phone: a submenu opens with a tap and all its links can be reached': {main: submenu}, 'touch, tablet: a submenu opens with a tap and all its links can be reached': {main: submenu},
    'touch, phone: a long list scrolls inside the menu': {n: 60}, 'touch, tablet: a long list scrolls inside the menu': {n: 60},
    'finding 10: a WebUI template does not prevent reuse': {webui: 'http://[IP]:[PORT:8080]/'}, 'finding 14: hidden tabs cause no requests': {tabs: ['Main', 'Shares']},
    'Main menu: mounted pool, array disk and boot are listed and lead to their folders': {main: [{type: 'heading', label: 'Pool Devices'}, {type: 'item', label: 'Fast', href: '/Main/Browse?dir=/mnt/fast'}, {type: 'separator'}, {type: 'heading', label: 'Array Devices'}, {type: 'item', label: 'disk1', href: '/Main/Browse?dir=/mnt/disk1'}, {type: 'separator'}, {type: 'heading', label: 'Boot Pool'}, {type: 'item', label: 'Internal Boot', href: '/Main/Browse?dir=/boot'}]},
    'Main menu: with the array stopped only the boot entry is left, and it works': {main: [{type: 'heading', label: 'Boot Pool'}, {type: 'item', label: 'Internal Boot', href: '/Main/Browse?dir=/boot'}]},
    'finding 6: focus stays on the right one of two equal names': {main: [{type: 'item', label: 'Media', href: '/Main/Browse?dir=/mnt/media'}], remotes: [{type: 'item', label: 'Media', href: '/Main/Browse?dir=/mnt/remotes/Media'}]},
    'changed quick-action setting shows at once': {quick: false}, 'finding 6: an empty menu closes with Escape and Tab': {n: 0},
    'finding 6: held or repeated Enter acts on one container only': {nolinks: true}, 'finding 6: held Space does not press the button that follows': {nolinks: true}, 'finding 6: an entry that disappears never moves the focus to a button': {nolinks: true}, 'finding 6: focus stays on the WebUI button': {logs: true, webui: 'http://192.0.2.1:8080/', states: {c1: 'started'}}, 'scroll position survives refreshes': {n: 60},
};
const fake = /33 seconds|without any answer|never reached|connection is lost|connection fail|some seconds after|gives up waiting|leaving was stopped|its time is over|old list/;
const browser = await engine.launch(process.env.JND_BROWSER_CHANNEL ? {channel: process.env.JND_BROWSER_CHANNEL} : {});
console.log(`Browser: ${BROWSER} ${browser.version()}`);
const failures = [];
const queue = Object.entries(tests);
await Promise.all(Array.from({length: Number(process.env.JND_PARALLEL) || 4}, async () => {
    for (let job; (job = queue.shift());) {
        const [name, fn] = job; const o = {...options[name]}; const server = await serve(o); const {defaultBrowserType, isMobile, ...device} = devices[fn.device] || {viewport: {width: 1000, height: 600}};
        const context = await browser.newContext({...device, ...(isMobile && BROWSER !== 'firefox' ? {isMobile} : {})}); // Firefox has no mobile mode, only touch
        const page = await context.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
        try {
            if (fake.test(name)) await page.clock.install();
            await page.goto(o.url + '/Dashboard'); await until('attached', () => page.locator('[data-jnd-attached]').count()); if (fake.test(name)) await page.clock.runFor(50);
            await fn({page, o, context}); need(!errors.length, 'script error: ' + errors[0]); console.log('PASS', name);
        } catch (e) { failures.push(name); console.log('FAIL', name, '->', e.message.split('\n')[0]); }
        await context.close(); server.closeAllConnections(); server.close();
    }
}));
await browser.close();
console.log(failures.length ? `BROWSER_TESTS=FAIL ${failures.length} of ${Object.keys(tests).length}` : `BROWSER_TESTS=PASS ${Object.keys(tests).length}`);
process.exit(failures.length ? 1 : 0);
