/* Open Source PDF — GitHub cloud: save results, open files and sync settings using each person's OWN private repository.
   No server stores anything. Two ways to connect (same design as NotePad Studio):
   1. Personal access token (works everywhere, no setup):   fine-grained token with "Contents: Read and write" on one private repo.
   2. "Sign in with GitHub" (optional): needs a GitHub App + the small netlify/functions/gh-auth.mjs helper. Fill GH_APP / AUTH_URL below. */
'use strict';

const GH_APP = { slug: 'open-source-pdf-cloud', clientId: 'Iv23liFirotf22U8tL8J' };   // github.com/apps/open-source-pdf-cloud
const AUTH_URL = 'https://open-source-pdf-cloud.netlify.app/.netlify/functions/gh-auth';   // netlify/functions/gh-auth.mjs
const SIGNIN_HOSTS = ['pdf.techarcanist.com'];      // hostnames allowed to start sign-in
const CLOUD_DIR = 'open-source-pdf';

const kv = {
  get: (k, s) => { try { return (s ? sessionStorage : localStorage).getItem(k) || ''; } catch { return ''; } },
  set: (k, v, s) => { try { const st = s ? sessionStorage : localStorage; v ? st.setItem(k, v) : st.removeItem(k); } catch { /* storage blocked */ } },
};
const GH = { token: kv.get('osp-gh-token') || kv.get('osp-gh-token', true), mode: 'pat', refresh: '', exp: 0, rexp: 0, refreshing: null, repo: kv.get('osp-gh-repo'), branch: kv.get('osp-gh-branch') || '', list: null };
(() => { try { const a = JSON.parse(kv.get('osp-gh-auth') || 'null'); if (a && a.token) Object.assign(GH, { mode: 'app', token: a.token, refresh: a.refresh || '', exp: a.exp || 0, rexp: a.rexp || 0 }); } catch { /* ignore */ } })();
const signinReady = () => !!(GH_APP.slug && GH_APP.clientId && AUTH_URL) && location.protocol === 'https:' && (!SIGNIN_HOSTS.length || SIGNIN_HOSTS.includes(location.hostname));
const cloudOn = () => !!(GH.token && GH.repo);

/* ---------- auth ---------- */
function setAuth(j) {
  Object.assign(GH, { mode: 'app', token: j.access_token, refresh: j.refresh_token || '', exp: j.expires_in ? Date.now() + j.expires_in * 1000 : 0, rexp: j.refresh_token_expires_in ? Date.now() + j.refresh_token_expires_in * 1000 : 0 });
  kv.set('osp-gh-auth', JSON.stringify({ token: GH.token, refresh: GH.refresh, exp: GH.exp, rexp: GH.rexp }));
}
function signedOut(msg) { GH.token = ''; GH.mode = 'pat'; kv.set('osp-gh-auth', ''); cloudStatus(); toast(msg); }
async function ensureToken() {   // sign-in tokens expire after a few hours; renew quietly with the refresh token
  if (GH.mode !== 'app' || !GH.exp || GH.exp - Date.now() > 120000) return;
  if (!GH.refresh || (GH.rexp && GH.rexp < Date.now())) { signedOut('Your GitHub sign-in expired. Sign in again to keep using the cloud.'); throw Object.assign(new Error('Signed out'), { status: 401 }); }
  GH.refreshing ??= (async () => {
    const r = await fetch(AUTH_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: GH.refresh }) }), j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) { signedOut('Your GitHub sign-in expired. Sign in again.'); throw Object.assign(new Error('Signed out'), { status: 401 }); }
    setAuth(j);
  })().finally(() => { GH.refreshing = null; });
  await GH.refreshing;
}
const b64u = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function startSignIn(install) {
  if (!signinReady()) return openCloud();
  const s = b64u(crypto.getRandomValues(new Uint8Array(18))); kv.set('osp-gh-state', s);
  location.href = install ? `https://github.com/apps/${GH_APP.slug}/installations/new?state=${s}`
    : `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(GH_APP.clientId)}&state=${s}&redirect_uri=${encodeURIComponent(location.origin + location.pathname.replace(/index\.html$/, ''))}`;   // must equal the GitHub App's callback URL
}
async function signInCallback() {   // GitHub sends people back with ?code=…&state=…
  const q = new URLSearchParams(location.search), code = q.get('code'), state = q.get('state');
  if (!code) return; history.replaceState(null, '', location.pathname + location.hash);
  const want = kv.get('osp-gh-state'); kv.set('osp-gh-state', '');
  if (!state || state !== want) return toast('Sign-in was stopped for your safety because it did not start on this page. Please try again.');
  try {
    toast('Signing in…'); const r = await fetch(AUTH_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) }), j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error(j.error || 'GitHub did not complete the sign-in.');
    setAuth(j); GH.repo = ''; kv.set('osp-gh-repo', '');
    const inst = await gh('/user/installations'), repos = [];
    for (const i of (inst.installations || []).filter(i => i.app_slug === GH_APP.slug)) { const rr = await gh(`/user/installations/${i.id}/repositories?per_page=100`); repos.push(...(rr.repositories || [])); }
    if (!repos.length) return openCloud('You’re signed in. Almost done: create a private repository (step 1) and give Open Source PDF access to it (step 2).');
    const pick = repos.find(r => r.name === 'pdf-files') || (repos.length === 1 ? repos[0] : null);
    if (pick) return useRepo(pick);
    openCloud('', repos);
  } catch (e) { toast('Sign-in failed: ' + e.message); }
}

/* ---------- GitHub REST helpers ---------- */
async function gh(path, opts = {}) {
  await ensureToken();
  const r = await fetch('https://api.github.com' + path, { method: opts.method || 'GET', cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + GH.token, 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (r.status === 401 && GH.mode === 'app') { signedOut('Your GitHub sign-in has ended. Sign in again.'); }
  if (!r.ok) throw Object.assign(new Error(j.message || 'GitHub error ' + r.status), { status: r.status });
  return j;
}
const u8b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64u8 = b => { const s = atob(b.replace(/\s/g, '')), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const enc = s => new TextEncoder().encode(s);
async function ghHead(retry = true) {
  try { const ref = await gh(`/repos/${GH.repo}/git/ref/heads/${encodeURIComponent(GH.branch)}`), c = await gh(`/repos/${GH.repo}/git/commits/${ref.object.sha}`); return { commit: ref.object.sha, tree: c.tree.sha }; }
  catch (e) {   // brand-new empty repository: create a first file so there is a branch to commit to
    if (retry && (e.status === 409 || e.status === 404)) {
      try { await gh(`/repos/${GH.repo}/contents/${CLOUD_DIR}/README.md`, { method: 'PUT', body: { message: 'Set up Open Source PDF storage', content: btoa('# Open Source PDF\n\nFiles and settings saved from Open Source PDF. This folder is managed by the app.\n'), branch: GH.branch } }); }
      catch (e2) { if (e2.status !== 422) throw e2; }   // 422 = another tab already created it
      for (let i = 0; i < 8; i++) {   // GitHub can take a few seconds to report the first commit of a new repository
        await new Promise(r => setTimeout(r, 1000 + i * 500));
        try { return await ghHead(false); } catch (e3) { if (e3.status !== 409 && e3.status !== 404) throw e3; }
      }
    }
    throw e;
  }
}
async function ghCommit(changes, message) {   // one commit for many files (Git Data API handles files up to 100 MB)
  for (let attempt = 0; attempt < 2; attempt++) {
    const hd = await ghHead(), tree = [];
    for (const c of changes) {
      if (c.data == null) { tree.push({ path: c.path, mode: '100644', type: 'blob', sha: null }); continue; }
      const b = await gh(`/repos/${GH.repo}/git/blobs`, { method: 'POST', body: { content: u8b64(c.data), encoding: 'base64' } }); tree.push({ path: c.path, mode: '100644', type: 'blob', sha: b.sha });
    }
    const t = await gh(`/repos/${GH.repo}/git/trees`, { method: 'POST', body: { base_tree: hd.tree, tree } }), cm = await gh(`/repos/${GH.repo}/git/commits`, { method: 'POST', body: { message, tree: t.sha, parents: [hd.commit] } });
    try { await gh(`/repos/${GH.repo}/git/refs/heads/${encodeURIComponent(GH.branch)}`, { method: 'PATCH', body: { sha: cm.sha } }); GH.list = null; return; }
    catch (e) { if (attempt || (e.status !== 422 && e.status !== 409)) throw e; }   // someone else committed meanwhile: rebuild on the new head once
  }
}
async function ghList(force) {
  if (GH.list && !force) return GH.list;
  const hd = await ghHead(), t = await gh(`/repos/${GH.repo}/git/trees/${hd.tree}?recursive=1`);
  GH.list = (t.tree || []).filter(e => e.type === 'blob' && e.path.startsWith(CLOUD_DIR + '/')).map(e => ({ path: e.path, name: e.path.split('/').pop(), size: e.size, sha: e.sha, folder: e.path.split('/').slice(2, -1).join('/') }));
  return GH.list;
}
const cloudFiles = async force => (await ghList(force)).filter(f => f.path.startsWith(CLOUD_DIR + '/files/')).sort((a, b) => b.path.localeCompare(a.path));
const ghBlob = async sha => b64u8((await gh(`/repos/${GH.repo}/git/blobs/${sha}`)).content);
const MIME_BY_EXT = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', html: 'text/html', srt: 'text/plain', vtt: 'text/vtt', zip: 'application/zip', epub: 'application/epub+zip', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', p12: 'application/x-pkcs12' };
const mimeOf = n => MIME_BY_EXT[(n.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
async function cloudFileAsFile(f) { return new File([await ghBlob(f.sha)], f.name, { type: mimeOf(f.name) }); }
async function cloudSave(items) {   // items: [{ name, blob }]
  const day = new Date().toISOString().slice(0, 10), have = new Set((await ghList()).map(f => f.path)), changes = [];
  for (const it of items) {
    if (it.blob.size > 95 * 1048576) throw new Error(`“${it.name}” is larger than GitHub’s 100 MB file limit.`);
    const safe = it.name.replace(/[\\/:*?"<>|#%]+/g, '_').slice(0, 120) || 'file'; let p = `${CLOUD_DIR}/files/${day}/${safe}`, n = 2;
    while (have.has(p)) p = `${CLOUD_DIR}/files/${day}/${safe.replace(/(\.[^.]+)?$/, ` (${n++})$1`)}`; have.add(p);
    changes.push({ path: p, data: new Uint8Array(await it.blob.arrayBuffer()) });
  }
  await ghCommit(changes, items.length === 1 ? `Save ${items[0].name}` : `Save ${items.length} files`);
}

/* ---------- settings sync (favourites, recent tools, saved options, theme, language) ---------- */
const SYNCABLE = k => /^osp-/.test(k) && !/^osp-(gh-|settings-updated|cloud-)/.test(k);
let applyingRemote = false, pushTimer = 0;
const syncWanted = () => cloudOn() && kv.get('osp-cloud-settings') !== 'off';
function collectSettings() { const d = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (SYNCABLE(k)) d[k] = localStorage.getItem(k); } return { app: 'open-source-pdf', updated: +(kv.get('osp-settings-updated') || 0), data: d }; }
async function pushSettings() { if (!syncWanted()) return; await ghCommit([{ path: `${CLOUD_DIR}/settings.json`, data: enc(JSON.stringify(collectSettings(), null, 1)) }], 'Sync settings'); }
async function pullSettings() {
  if (!syncWanted()) return; const f = (await ghList(true)).find(x => x.path === `${CLOUD_DIR}/settings.json`), local = collectSettings();
  if (!f) return pushSettings();
  const remote = JSON.parse(new TextDecoder().decode(await ghBlob(f.sha)));
  const favs = [...new Set([...JSON.parse(local.data['osp-fav'] || '[]'), ...JSON.parse(remote.data?.['osp-fav'] || '[]')])];
  applyingRemote = true;
  try {
    if ((remote.updated || 0) > local.updated) { Object.entries(remote.data || {}).forEach(([k, v]) => { if (SYNCABLE(k)) localStorage.setItem(k, v); }); kv.set('osp-settings-updated', String(remote.updated)); }
    localStorage.setItem('osp-fav', JSON.stringify(favs));
  } finally { applyingRemote = false; }
  if (typeof renderGrid === 'function') { renderGrid(); }
  const lang = localStorage.getItem('osp-lang'); if (lang && typeof LANG !== 'undefined' && lang !== LANG) { LANG = lang; $('#lang').value = lang; applyI18n(); renderTabs(); renderGrid(); renderExtras(); }
  const th = localStorage.getItem('osp-theme'); if (th && th !== document.documentElement.dataset.theme) { document.documentElement.dataset.theme = th; $('#theme').innerHTML = svgIcon(th === 'dark' ? 'sun' : 'moon', 18); }
  if (local.updated > (remote.updated || 0) || favs.length !== JSON.parse(remote.data?.['osp-fav'] || '[]').length) await pushSettings();
}
(() => {   // notice local setting changes and push them a few seconds later
  const set = Storage.prototype.setItem, rem = Storage.prototype.removeItem;
  const touched = (st, k) => { if (st === localStorage && SYNCABLE(k) && k !== 'osp-recent' && !applyingRemote) { set.call(localStorage, 'osp-settings-updated', String(Date.now())); if (syncWanted()) { clearTimeout(pushTimer); pushTimer = setTimeout(() => pushSettings().then(() => cloudStatus('ok')).catch(e => cloudStatus('err', e.message)), 20000); } } };   // batched: at most one commit per 20 s of changes
  Storage.prototype.setItem = function (k, v) { set.call(this, k, v); touched(this, k); };
  Storage.prototype.removeItem = function (k) { rem.call(this, k); touched(this, k); };
})();

/* ---------- connect / disconnect ---------- */
async function useRepo(r, quiet) {
  if (!r.private && !confirm(`${r.full_name} is PUBLIC — anyone could see your files. Use it anyway?`)) return false;
  if (r.permissions && !r.permissions.push) throw new Error('This access can read but not write. Give it “Contents: Read and write”.');
  GH.repo = r.full_name; GH.branch = r.default_branch || 'main'; GH.list = null; kv.set('osp-gh-repo', GH.repo); kv.set('osp-gh-branch', GH.branch);
  cloudStatus(); if (!quiet) toast(`Connected. Files can now be saved privately to ${GH.repo}.`);
  pullSettings().then(() => cloudStatus('ok')).catch(e => cloudStatus('err', e.message)); paintCloud(); return true;
}
async function connectToken(token, repo, remember) {
  repo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').replace(/\/+$/, '');
  if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Enter your token and the repository as owner/name, for example your-name/pdf-files.');
  GH.token = token; GH.mode = 'pat'; kv.set('osp-gh-auth', '');
  try {
    const r = await gh('/repos/' + repo);
    if (!(await useRepo(r))) { GH.token = ''; return; }
    kv.set('osp-gh-token', remember ? token : ''); kv.set('osp-gh-token', remember ? '' : token, true);
  } catch (e) { GH.token = ''; GH.repo = ''; throw new Error(e.status === 404 ? 'Repository not found, or the token has no access to it.' : e.status === 401 ? 'GitHub did not accept that token.' : e.message); }
}
function disconnect() {
  if (!confirm('Disconnect GitHub on this device? Files already saved stay in your repository.')) return;
  Object.assign(GH, { token: '', mode: 'pat', repo: '', branch: '', list: null }); ['osp-gh-token', 'osp-gh-auth', 'osp-gh-repo', 'osp-gh-branch'].forEach(k => kv.set(k, '')); kv.set('osp-gh-token', '', true);
  cloudStatus(); paintCloud(); toast('Disconnected from GitHub.');
}

/* ---------- UI ---------- */
const cloudBtn = h('button', { id: 'cloud-btn', class: 'cloud-btn', type: 'button', title: 'Save files and settings to your own GitHub', onclick: () => openCloud() });
$('#lang').before(cloudBtn);
function cloudStatus(state, msg) {
  const on = cloudOn(); cloudBtn.classList.toggle('on', on); cloudBtn.classList.toggle('err', state === 'err');
  cloudBtn.innerHTML = svgIcon('cloud', 17) + `<span>${on ? (state === 'busy' ? 'Saving…' : state === 'err' ? 'Sync problem' : 'Cloud') : signinReady() ? 'Sign in' : 'Cloud'}</span>`;
  cloudBtn.title = msg || (on ? 'Connected to GitHub: ' + GH.repo : 'Save files and settings to your own GitHub');
}
const modal = h('div', { id: 'cloud', class: 'pal', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'GitHub cloud', onclick: e => { if (e.target.id === 'cloud') closeCloud(); } }, h('div', { class: 'pal-box cloud-box' }));
document.body.append(modal);
const closeCloud = () => { modal.hidden = true; };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeCloud(); });
function openCloud(gate, repos) { modal.hidden = false; paintCloud(gate, repos); }
const fmtB = n => n == null ? '' : fmtSize(n);
async function paintCloud(gate = '', repos = null) {
  const box = modal.firstChild, msg = h('div', { class: 'sub', role: 'status' }), head = h('div', { class: 'cloud-head' }, h('div', { class: 'ico', html: svgIcon('cloud', 20) }), h('div', {}, h('h3', {}, cloudOn() ? 'Your GitHub cloud' : 'Save to your own GitHub'), h('p', { class: 'sub' }, cloudOn() ? 'Connected to ' : 'Free and private. Files go into a private repository you own — this site has no server and never sees them.', cloudOn() ? h('a', { href: 'https://github.com/' + GH.repo, target: '_blank', rel: 'noopener' }, GH.repo) : null)), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', html: svgIcon('x', 18), onclick: closeCloud }));
  const body = h('div', { class: 'cloud-body' }); box.replaceChildren(head, gate ? h('div', { class: 'alert info', style: 'margin:0 0 12px' }, gate) : '', body);
  if (repos) { const sel = h('select', {}, ...repos.map(r => h('option', { value: r.full_name }, r.full_name + (r.private ? '' : ' (public!)')))); body.append(h('p', {}, 'Which repository should hold your files?'), sel, bar(h('button', { class: 'btn primary', type: 'button', onclick: () => useRepo(repos.find(r => r.full_name === sel.value)).catch(e => toast(e.message)) }, 'Use this repository'))); return; }
  if (!cloudOn()) {
    if (signinReady()) {   // first time: create a private repo (pre-filled), then install the app on just that repo. Returning: plain sign-in.
      const NEW_REPO = 'https://github.com/new?name=pdf-files&visibility=private&description=' + encodeURIComponent('Files and settings saved from Open Source PDF (pdf.techarcanist.com)');
      body.append(h('p', { class: 'sub', style: 'margin:0 0 8px' }, 'First time? Two quick steps:'),
        bar(h('a', { class: 'btn', href: NEW_REPO, target: '_blank', rel: 'noopener', html: '<span>1 · Create a private repository</span>' }), h('button', { class: GH.token ? 'btn primary' : 'btn', type: 'button', onclick: () => startSignIn(true) }, '2 · Give access to it')),
        h('p', { class: 'help', style: 'margin:4px 0 14px' }, 'Step 1 opens GitHub with “pdf-files”, set to Private, already filled in — just click “Create repository”. In step 2 choose “Only select repositories” and pick it.'));
      if (!GH.token) body.append(h('p', { class: 'sub', style: 'margin:0 0 8px' }, 'Already set up?'), bar(h('button', { class: 'btn primary', type: 'button', onclick: () => startSignIn(false), html: svgIcon('github', 18) + '<span>Sign in with GitHub</span>' })));
    }
    const tok = h('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off' }), repo = h('input', { type: 'text', placeholder: 'your-name/pdf-files', value: GH.repo || '' }), rem = h('input', { type: 'checkbox', checked: true });
    body.append(h('details', { open: !signinReady() }, h('summary', { style: 'font-weight:600;margin:8px 0' }, 'Connect with a personal access token'),
      h('ol', { class: 'cloud-steps' },
        h('li', {}, 'Create a ', h('b', {}, 'private'), ' repository, e.g. ', h('code', {}, 'pdf-files'), ' — ', h('a', { href: 'https://github.com/new', target: '_blank', rel: 'noopener' }, 'github.com/new')),
        h('li', {}, 'Create a fine-grained token — ', h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, 'new token'), ': Repository access → “Only select repositories” → that repo; Permissions → ', h('b', {}, 'Contents: Read and write'), '. For share links also set Account permissions → ', h('b', {}, 'Gists: Read and write'), '.'),
        h('li', {}, 'Paste it below. It is kept only in this browser and sent only to api.github.com.')),
      h('div', { class: 'row2' }, ctl('Token', tok), ctl('Repository (owner/name)', repo)), h('label', { class: 'check', style: 'margin:10px 0' }, rem, 'Remember on this device'),
      bar(h('button', { class: 'btn primary', type: 'button', onclick: async e => { e.target.disabled = true; msg.textContent = 'Checking…'; try { await connectToken(tok.value.trim(), repo.value, rem.checked); tok.value = ''; } catch (er) { msg.textContent = er.message; } finally { e.target.disabled = false; } } }, 'Connect'), msg)));
    return;
  }
  const sync = h('input', { type: 'checkbox', checked: kv.get('osp-cloud-settings') !== 'off', onchange: e => { kv.set('osp-cloud-settings', e.target.checked ? '' : 'off'); if (e.target.checked) pullSettings().catch(er => toast(er.message)); } });
  const list = h('div', { class: 'cloud-list' }, h('p', { class: 'sub' }, 'Loading your files…'));
  body.append(h('label', { class: 'check' }, sync, 'Sync favourites, recent tools, saved options, theme and language across devices'),
    bar(h('button', { class: 'btn', type: 'button', onclick: () => { cloudStatus('busy'); pullSettings().then(() => { cloudStatus('ok'); toast('Settings synced'); }).catch(er => { cloudStatus('err', er.message); toast(er.message); }); } }, 'Sync now'), h('button', { class: 'btn', type: 'button', onclick: () => drawList(true) }, 'Refresh files'), h('button', { class: 'btn ghost', type: 'button', onclick: disconnect }, 'Disconnect')),
    h('h4', { style: 'margin:16px 0 8px' }, 'Your files'), list, msg);
  async function drawList(force) {
    list.replaceChildren(h('p', { class: 'sub' }, 'Loading…'));
    try {
      const files = await cloudFiles(force); if (!files.length) { list.replaceChildren(h('p', { class: 'sub' }, 'Nothing saved yet. Use “Save to GitHub” on any result.')); return; }
      list.replaceChildren(...files.map(f => {
        const tools = TOOLS.filter(t => !t.standalone && matchesAccept({ name: f.name, type: mimeOf(f.name) }, t.accept)), pick = h('select', { style: 'width:auto;max-width:190px', 'aria-label': 'Open in tool', onchange: async e => { const id = e.target.value; if (!id) return; e.target.disabled = true; try { chain = [await cloudFileAsFile(f)]; closeCloud(); location.hash = '#/' + id; } catch (er) { toast(er.message); } finally { e.target.disabled = false; e.target.value = ''; } } }, h('option', { value: '' }, 'Open in…'), ...tools.map(t => h('option', { value: t.id }, t.name)));
        return h('div', { class: 'cloud-row' }, h('div', { class: 'meta' }, h('div', { class: 'name', title: f.path }, f.name), h('div', { class: 'sub' }, `${f.folder} · ${fmtB(f.size)}`)), h('div', { class: 'res-act' },
          tools.length ? pick : '', h('button', { class: 'mini', type: 'button', title: 'Download', html: svgIcon('download', 16), onclick: async () => { try { const file = await cloudFileAsFile(f); saveAs(file, f.name); } catch (er) { toast(er.message); } } }),
          h('button', { class: 'mini', type: 'button', title: 'Delete from GitHub', html: svgIcon('trash', 16), onclick: async () => { if (!confirm(`Delete “${f.name}” from ${GH.repo}? (It stays in the repository's history.)`)) return; try { await ghCommit([{ path: f.path, data: null }], `Delete ${f.name}`); drawList(true); } catch (er) { toast(er.message); } } })));
      }));
    } catch (e) { list.replaceChildren(h('p', { class: 'warn' }, 'Could not load files: ' + e.message)); }
  }
  drawList();
}

/* "Save to GitHub" on every result, and "Open from GitHub" under the drop zone */
function cloudSaveBtn(items, label = 'Save to GitHub') {
  const b = h('button', { class: 'btn', type: 'button', title: 'Save a copy to your private GitHub repository', html: svgIcon('cloud', 16) + `<span>${label}</span>`, onclick: async () => {
    if (!cloudOn()) return openCloud('Connect your GitHub to save results to your own private repository.');
    b.disabled = true; b.lastChild.textContent = 'Saving…'; cloudStatus('busy');
    try { await cloudSave(items); b.lastChild.textContent = 'Saved to GitHub'; cloudStatus('ok'); toast(`Saved to ${GH.repo}`); }
    catch (e) { b.disabled = false; b.lastChild.textContent = label; cloudStatus('err', e.message); toast('Could not save: ' + e.message); }
  } });
  return b;
}
const openCloudFileBtn = h('button', { class: 'btn ghost cloud-open', type: 'button', html: svgIcon('cloud', 16) + '<span>Open from GitHub</span>', onclick: e => { e.stopPropagation(); pickCloudFile(); } });
$('#drop').after(openCloudFileBtn);
async function pickCloudFile() {
  if (!cloudOn()) return openCloud('Connect your GitHub to open files you saved there.');
  modal.hidden = false; const box = modal.firstChild, list = h('div', { class: 'cloud-list' }, h('p', { class: 'sub' }, 'Loading…'));
  box.replaceChildren(h('div', { class: 'cloud-head' }, h('div', { class: 'ico', html: svgIcon('cloud', 20) }), h('div', {}, h('h3', {}, 'Open from GitHub'), h('p', { class: 'sub' }, GH.repo)), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', html: svgIcon('x', 18), onclick: closeCloud })), h('div', { class: 'cloud-body' }, list));
  try {
    const files = (await cloudFiles(true)).filter(f => matchesAccept({ name: f.name, type: mimeOf(f.name) }, tool?.accept));
    if (!files.length) { list.replaceChildren(h('p', { class: 'sub' }, 'No saved files that this tool can open.')); return; }
    list.replaceChildren(...files.map(f => h('button', { class: 'cloud-row pick', type: 'button', onclick: async () => { try { list.style.opacity = .5; const file = await cloudFileAsFile(f); closeCloud(); addFiles([file]); } catch (er) { toast(er.message); } finally { list.style.opacity = 1; } } },
      h('div', { class: 'meta' }, h('div', { class: 'name' }, f.name), h('div', { class: 'sub' }, `${f.folder} · ${fmtB(f.size)}`)), h('span', { html: svgIcon('arrow', 16) }))));
  } catch (e) { list.replaceChildren(h('p', { class: 'warn' }, e.message)); }
}
function syncCloudOpenBtn() { const show = !!tool && !tool.standalone && !$('#view-tool').hidden && !!tool.accept; openCloudFileBtn.hidden = !show; }
window.addEventListener('hashchange', () => setTimeout(syncCloudOpenBtn, 0));
syncCloudOpenBtn(); cloudStatus();
if (new URLSearchParams(location.search).get('code')) signInCallback();
else if (cloudOn()) pullSettings().then(() => cloudStatus('ok')).catch(e => cloudStatus('err', e.message));

/* ===================================================================== */
/* Share links: a SECRET Gist in the sharer's own GitHub account holds   */
/* the file; the link pdf.techarcanist.com/#share=<id> opens it here.    */
/* ===================================================================== */
const SHARE_MAX = 7 * 1048576;   // gists are text: base64 adds a third, so keep files to ~7 MB
const shareUrl = id => location.origin + location.pathname.replace(/index\.html$/, '') + '#share=' + id;
function cloudShareBtn(r) {
  const b = h('button', { class: 'btn', type: 'button', title: 'Create a private link anyone can open', html: svgIcon('link', 16) + '<span>Share link</span>', onclick: async () => {
    if (!cloudOn()) return openCloud('Connect your GitHub to create share links. The file is stored as a secret Gist in your own account.');
    if (r.blob.size > SHARE_MAX) return toast(`Share links work for files up to ${fmtSize(SHARE_MAX)}. Save it to GitHub instead.`);
    b.disabled = true; b.lastChild.textContent = 'Creating link…';
    try {
      const data = { app: 'open-source-pdf', v: 1, name: r.name, type: r.blob.type || mimeOf(r.name), size: r.blob.size, created: new Date().toISOString(), b64: u8b64(new Uint8Array(await r.blob.arrayBuffer())) };
      const g = await gh('/gists', { method: 'POST', body: { description: `Shared from Open Source PDF: ${r.name}`, public: false, files: { 'shared-file.osp.json': { content: JSON.stringify(data) } } } });
      showShareLink(shareUrl(g.id), g.html_url, r.name);
    } catch (e) {
      toast(e.status === 403 || e.status === 404 ? (GH.mode === 'app' ? 'GitHub needs your OK for share links: sign in again and approve the new “Gists” permission.' : 'Your token needs the Gists permission (Account permissions → Gists: Read and write).') : 'Could not create the link: ' + e.message);
      if ((e.status === 403 || e.status === 404) && GH.mode === 'app') openCloud('Share links need one extra permission. Click “Sign in with GitHub” and approve “Gists”.');
    } finally { b.disabled = false; b.lastChild.textContent = 'Share link'; }
  } });
  return b;
}
async function showShareLink(url, gistUrl, name) {
  modal.hidden = false; const box = modal.firstChild, inp = h('input', { type: 'text', value: url, readonly: true, onclick: e => e.target.select() }), qr = h('canvas', { width: 180, height: 180, style: 'border-radius:8px;background:#fff;display:block;margin:4px auto 0' });
  box.replaceChildren(h('div', { class: 'cloud-head' }, h('div', { class: 'ico', html: svgIcon('link', 20) }), h('div', {}, h('h3', {}, 'Share link ready'), h('p', { class: 'sub' }, name)), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', html: svgIcon('x', 18), onclick: closeCloud })),
    h('div', { class: 'cloud-body' }, h('div', { style: 'display:flex;gap:8px' }, inp, h('button', { class: 'btn primary', type: 'button', onclick: () => navigator.clipboard.writeText(url).then(() => toast('Link copied'), () => { inp.select(); toast('Press Ctrl+C to copy'); }) }, 'Copy')),
      navigator.share ? bar(h('button', { class: 'btn', type: 'button', onclick: () => navigator.share({ title: name, url }).catch(() => {}) }, 'Share…')) : '', qr,
      h('p', { class: 'help', style: 'margin-top:12px' }, 'Anyone with this link can open and download the file — it is not listed anywhere. It is stored as a secret Gist in your GitHub account; ', h('a', { href: gistUrl, target: '_blank', rel: 'noopener' }, 'delete that Gist'), ' to stop sharing.')));
  try { await lib('qr'); qrPaint(qrBuild(url, 'M'), { fg: '#000', bg: '#fff', margin: 2, style: 'square' }, qr.getContext('2d'), 180); } catch { qr.remove(); }
}
async function openShare(id) {
  if (!/^[0-9a-f]{20,40}$/i.test(id)) return;
  modal.hidden = false; const box = modal.firstChild, body = h('div', { class: 'cloud-body' }, h('p', { class: 'sub' }, 'Opening shared file…'));
  box.replaceChildren(h('div', { class: 'cloud-head' }, h('div', { class: 'ico', html: svgIcon('link', 20) }), h('div', {}, h('h3', {}, 'Shared with you'), h('p', { class: 'sub' }, 'Opened from a share link — the file stays on your device.')), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', html: svgIcon('x', 18), onclick: () => { closeCloud(); history.replaceState(null, '', location.pathname + '#/'); } })), body);
  try {
    const r = await fetch('https://api.github.com/gists/' + id, { headers: { Accept: 'application/vnd.github+json' } }); if (!r.ok) throw new Error(r.status === 404 ? 'This link was deleted or never existed.' : r.status === 403 ? 'GitHub is limiting requests from your network right now. Try again in a few minutes.' : 'GitHub error ' + r.status);
    const g = await r.json(), f = Object.values(g.files || {}).find(x => /\.osp\.json$/.test(x.filename)); if (!f) throw new Error('This link is not an Open Source PDF share.');
    const d = JSON.parse(f.truncated ? await (await fetch(f.raw_url)).text() : f.content); if (d.app !== 'open-source-pdf' || !d.b64) throw new Error('This shared file is damaged.');
    const safeName = String(d.name || 'shared-file').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120), type = mimeOf(safeName), file = new File([b64u8(d.b64)], safeName, { type });
    const tools = TOOLS.filter(t => !t.standalone && matchesAccept(file, t.accept)), prevBox = h('div');
    const pick = h('select', { style: 'width:auto;max-width:220px', 'aria-label': 'Open in tool', onchange: e => { if (!e.target.value) return; chain = [file]; closeCloud(); location.hash = '#/' + e.target.value; } }, h('option', { value: '' }, 'Open in a tool…'), ...tools.map(t => h('option', { value: t.id }, t.name)));
    const canPrev = type === 'application/pdf' || type.startsWith('image/');
    body.replaceChildren(h('div', { class: 'cloud-row' }, h('div', { class: 'meta' }, h('div', { class: 'name' }, safeName), h('div', { class: 'sub' }, `${fmtSize(file.size)}${g.owner?.login ? ' · shared by ' + g.owner.login : ''} · ${new Date(g.created_at).toLocaleDateString()}`))),
      bar(h('button', { class: 'btn primary', type: 'button', html: svgIcon('download', 16) + '<span>Download</span>', onclick: () => saveAs(file, safeName) }),
        canPrev ? h('button', { class: 'btn', type: 'button', html: svgIcon('eye', 16) + '<span>Preview</span>', onclick: () => { if (prevBox.firstChild) return prevBox.replaceChildren(); const u = URL.createObjectURL(file); prevBox.append(type === 'application/pdf' ? h('iframe', { class: 'preview', src: u, title: 'Preview' }) : h('img', { class: 'imgprev', src: u, alt: safeName })); } }) : '',
        tools.length ? pick : '', cloudOn() ? cloudSaveBtn([{ name: safeName, blob: file }], 'Save to my GitHub') : ''), prevBox,
      h('p', { class: 'help', style: 'margin-top:10px' }, 'Only open files from people you trust.'));
  } catch (e) { body.replaceChildren(h('p', { class: 'warn' }, 'This share link could not be opened. ' + e.message)); }
}
{ const m = location.hash.match(/^#share=([0-9a-f]+)/i); if (m) openShare(m[1]); }
