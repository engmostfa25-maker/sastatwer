const { spawn } = require('child_process');
const fs = require('fs');

async function run() {
  const chromeProc = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
    '--headless=new',
    '--user-data-dir=/tmp/cdp-debug-test',
    '--remote-debugging-port=9235',
    '--remote-debugging-address=127.0.0.1',
    '--window-size=1440,900',
    'https://sas-dusky.vercel.app/gym.html'
  ]);

  let target = null;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 600));
    try {
      const res = await fetch('http://127.0.0.1:9235/json/list');
      const tabs = await res.json();
      target = tabs.find(t => t.url.includes('gym.html'));
      if (target) break;
    } catch (e) {}
  }

  if (!target) {
    console.log('Failed to connect to Chrome tab');
    chromeProc.kill();
    process.exit(1);
  }

  console.log('Connected to target:', target.url);
  const ws = new WebSocket(target.webSocketDebuggerUrl);

  ws.onopen = () => {
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.enable' }));
    ws.send(JSON.stringify({ id: 2, method: 'Page.enable' }));
  };

  ws.onmessage = async (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id === 1) {
      // Wait for page to settle
      await new Promise(r => setTimeout(r, 2000));
      // Evaluate click
      ws.send(JSON.stringify({
        id: 10,
        method: 'Runtime.evaluate',
        params: {
          expression: `(() => {
            try {
              const all = Array.from(document.querySelectorAll('*')).filter(e => e.innerText && e.innerText.includes('أقسام النظام')); console.log('Matching elements:', all.map(e => e.tagName + '#' + e.id + '.' + e.className)); const btn = all[0] || document.getElementById('category-hamburger-btn');
              if (!btn) return { error: 'NO_BUTTON', docUrl: document.location.href, bodyLen: document.body ? document.body.innerHTML.length : 0, bodySnippet: document.body ? document.body.innerHTML.slice(0, 300) : null };
              console.log('btn onclick attribute:', btn.getAttribute('onclick')); console.log('typeof openCategoryDrawer:', typeof openCategoryDrawer); try { openCategoryDrawer(); } catch(e) { console.log('openCategoryDrawer ERROR:', e.message); }
              const drawer = document.getElementById('category-drawer');
              const backdrop = document.getElementById('category-drawer-backdrop');
              return {
                clicked: true,
                hasDrawer: !!drawer,
                drawerStyleRight: drawer ? drawer.style.right : null,
                drawerClasses: drawer ? drawer.className : null,
                drawerComputedRight: drawer ? window.getComputedStyle(drawer).right : null,
                drawerComputedDisplay: drawer ? window.getComputedStyle(drawer).display : null,
                drawerComputedVisibility: drawer ? window.getComputedStyle(drawer).visibility : null,
                drawerBoundingRect: drawer ? {
                  top: drawer.getBoundingClientRect().top,
                  right: drawer.getBoundingClientRect().right,
                  bottom: drawer.getBoundingClientRect().bottom,
                  left: drawer.getBoundingClientRect().left,
                  width: drawer.getBoundingClientRect().width,
                  height: drawer.getBoundingClientRect().height
                } : null,
                backdropDisplay: backdrop ? window.getComputedStyle(backdrop).display : null,
                backdropOpacity: backdrop ? window.getComputedStyle(backdrop).opacity : null
              };
            } catch (err) {
              return { error: err.message, stack: err.stack };
            }
          })()`,
          returnByValue: true
        }
      }));
    } else if (msg.id === 10) {
      console.log('EVALUATION OUTPUT:\n', JSON.stringify(msg.result?.result?.value, null, 2));
      // Capture screenshot after click
      ws.send(JSON.stringify({
        id: 20,
        method: 'Page.captureScreenshot',
        params: { format: 'png' }
      }));
    } else if (msg.id === 20) {
      fs.writeFileSync('/tmp/drawer_after_click.png', Buffer.from(msg.result.data, 'base64'));
      console.log('Saved screenshot to /tmp/drawer_after_click.png');
      ws.close();
      chromeProc.kill();
      process.exit(0);
    }
  };
}

run();
