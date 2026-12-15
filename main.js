import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.js';
import meta from './meta.js';

createRoot(document.getElementById('root')).render(createElement(App));

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

/* 新版本检测：线上 version.json 与本地构建 hash 不一致时提示更新 */
let updateShown = false;

function showUpdate(v) {
  if (document.getElementById('xuangu-update')) return;
  const d = document.createElement('div');
  d.id = 'xuangu-update';
  d.style.cssText =
    'position:fixed;left:0;right:0;top:0;z-index:9999;padding:calc(8px + env(safe-area-inset-top)) 12px 8px;' +
    'background:#0e8388;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;' +
    'font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,.18)';
  const t = document.createElement('span');
  const ds = v && v.asOf ? v.asOf.slice(4, 6) + '-' + v.asOf.slice(6, 8) : '';
  t.textContent = '发现新数据' + (ds ? ' ' + ds : '') + '，点右侧更新';
  const b = document.createElement('button');
  b.textContent = '立即更新';
  b.style.cssText =
    'border:0;border-radius:8px;padding:7px 12px;background:#fff;color:#0e8388;font-size:13px;font-weight:600';
  b.onclick = async () => {
    b.textContent = '更新中…';
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if (window.caches) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {}
    location.reload();
  };
  d.appendChild(t);
  d.appendChild(b);
  document.body.appendChild(d);
}

async function checkUpdate() {
  if (updateShown) return;
  try {
    const res = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return;
    const v = await res.json();
    if (!v || !v.hash || v.hash === meta.hash) return;
    updateShown = true;
    showUpdate(v);
  } catch {}
}

checkUpdate();
window.addEventListener('load', () => setTimeout(checkUpdate, 1200));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkUpdate();
});
setInterval(checkUpdate, 5 * 60 * 1000);
