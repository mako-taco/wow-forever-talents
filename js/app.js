(function () {
  'use strict';

  const DATA = window.TALENT_DATA;
  const MAX_POINTS = DATA.maxPoints;
  const FIRST_LEVEL = DATA.firstLevel;
  const STORE_KEY = 'forever-talents.builds.v1';
  const LAST_KEY = 'forever-talents.last.v1';
  const CDN_ICON = 'https://wow.zamimg.com/images/wow/icons/medium/';

  const $ = (sel) => document.querySelector(sel);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  // Index talents per class for quick lookups.
  for (const cls of Object.values(DATA.classes)) {
    cls.trees.forEach((tree, ti) => {
      tree.rows = 0;
      tree.byId = {};
      tree.talents.forEach((t, i) => {
        t.index = i;
        t.tree = ti;
        tree.byId[t.id] = t;
        tree.rows = Math.max(tree.rows, t.row + 1);
      });
    });
  }

  // ---------- state ----------
  const state = {
    cls: 'shaman',
    ranks: [[], [], []], // ranks[treeIdx][talentIdx]
    currentId: null,     // id of the saved build currently loaded
  };

  const cls = () => DATA.classes[state.cls];
  const treeTotal = (ti, ranks = state.ranks) => ranks[ti].reduce((a, b) => a + b, 0);
  const total = (ranks = state.ranks) => ranks.reduce((a, r) => a + r.reduce((x, y) => x + y, 0), 0);

  function emptyRanks(c = cls()) { return c.trees.map((t) => t.talents.map(() => 0)); }

  function pointsBelow(ti, row, ranks) {
    const tree = cls().trees[ti];
    let n = 0;
    for (const t of tree.talents) if (t.row < row) n += ranks[ti][t.index];
    return n;
  }

  // Full validation of a candidate rank set: tiers, prerequisites, total cap.
  function isValid(ranks) {
    if (total(ranks) > MAX_POINTS) return false;
    const c = cls();
    for (let ti = 0; ti < c.trees.length; ti++) {
      const tree = c.trees[ti];
      for (const t of tree.talents) {
        const r = ranks[ti][t.index];
        if (r === 0) continue;
        if (r > t.max) return false;
        if (pointsBelow(ti, t.row, ranks) < t.row * 5) return false;
        if (t.req) {
          const p = tree.byId[t.req.id];
          if (p && ranks[ti][p.index] < t.req.qty) return false;
        }
      }
    }
    return true;
  }

  function withChange(ti, i, delta) {
    const next = state.ranks.map((r) => r.slice());
    next[ti][i] += delta;
    return next;
  }
  function canAdd(t) {
    const r = state.ranks[t.tree][t.index];
    return r < t.max && total() < MAX_POINTS && isValid(withChange(t.tree, t.index, 1));
  }
  function canRemove(t) {
    const r = state.ranks[t.tree][t.index];
    return r > 0 && isValid(withChange(t.tree, t.index, -1));
  }

  // ---------- encoding ----------
  function encode(ranks = state.ranks) {
    return ranks.map((r) => r.join('').replace(/0+$/, '')).join('-').replace(/-+$/, '');
  }
  function decode(code, c = cls()) {
    const parts = (code || '').split('-');
    return c.trees.map((tree, ti) => tree.talents.map((t, i) => {
      const ch = (parts[ti] || '')[i];
      const n = ch ? parseInt(ch, 10) || 0 : 0;
      return Math.min(n, t.max);
    }));
  }
  const splitText = (ranks = state.ranks) => ranks.map((r) => r.reduce((a, b) => a + b, 0)).join(' / ');

  // ---------- rendering ----------
  let metrics = readMetrics();
  function readMetrics() {
    const cs = getComputedStyle(document.documentElement);
    const cell = parseFloat(cs.getPropertyValue('--cell')) || 44;
    const gap = parseFloat(cs.getPropertyValue('--gap')) || 16;
    return { cell, gap, pitch: cell + gap };
  }
  window.addEventListener('resize', () => {
    const m = readMetrics();
    if (m.cell !== metrics.cell || m.gap !== metrics.gap) { metrics = m; renderTrees(); }
  });

  const talentEls = []; // talentEls[ti][i] = { node, rank }
  const arrowEls = [];  // { parts: [el], talent }

  function iconImg(name) {
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.src = 'img/icons/' + name + '.jpg';
    img.onerror = () => { img.onerror = null; img.src = CDN_ICON + name + '.jpg'; };
    return img;
  }

  function renderClassPicker() {
    const nav = $('#classPicker');
    nav.textContent = '';
    for (const [key, c] of Object.entries(DATA.classes)) {
      const b = el('button');
      b.type = 'button';
      b.title = c.name;
      b.dataset.cls = key;
      b.style.setProperty('--class', c.color);
      b.appendChild(iconImg('class_' + key));
      b.addEventListener('click', () => switchClass(key));
      nav.appendChild(b);
    }
  }

  function renderTrees() {
    const wrap = $('#trees');
    wrap.textContent = '';
    talentEls.length = 0;
    arrowEls.length = 0;
    const { cell, pitch } = metrics;
    const half = cell / 2;
    const T = 4; // arrow thickness

    cls().trees.forEach((tree, ti) => {
      const box = el('div', 'tree');
      const bg = el('div', 'tree-bg');
      bg.style.backgroundImage = `url(img/bg/${tree.id}.jpg)`;
      box.appendChild(bg);

      const head = el('div', 'tree-head');
      const title = el('div');
      title.appendChild(el('span', 'name', tree.name));
      const pts = el('span', 'pts');
      title.appendChild(pts);
      head.appendChild(title);
      const reset = el('button', 'danger', 'Reset');
      reset.type = 'button';
      reset.addEventListener('click', () => { state.ranks[ti] = state.ranks[ti].map(() => 0); changed(); });
      head.appendChild(reset);
      box.appendChild(head);

      const grid = el('div', 'grid');
      grid.style.width = (4 * pitch - metrics.gap) + 'px';
      grid.style.height = (tree.rows * pitch - metrics.gap) + 'px';

      const els = [];
      for (const t of tree.talents) {
        const node = el('div', 'talent');
        node.style.left = t.col * pitch + 'px';
        node.style.top = t.row * pitch + 'px';
        node.appendChild(iconImg(t.icon));
        const rank = el('span', 'rank');
        node.appendChild(rank);
        bindTalent(node, t);
        grid.appendChild(node);
        els.push({ node, rank });

        if (t.req) {
          const p = tree.byId[t.req.id];
          if (p) arrowEls.push({ talent: t, parts: drawArrow(grid, p, t) });
        }
      }
      talentEls.push(els);
      box.appendChild(grid);
      box._pts = pts;
      wrap.appendChild(box);
    });

    function seg(grid, x, y, w, h) {
      const s = el('div', 'arrow');
      Object.assign(s.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      grid.appendChild(s);
      return s;
    }
    function headAt(grid, x, y, dir) {
      const s = el('div', 'arrow-head ' + dir);
      s.style.left = x + 'px';
      s.style.top = y + 'px';
      grid.appendChild(s);
      return s;
    }
    function drawArrow(grid, a, b) {
      const ax = a.col * pitch, ay = a.row * pitch, bx = b.col * pitch, by = b.row * pitch;
      const parts = [];
      if (a.col === b.col) {
        parts.push(seg(grid, ax + half - T / 2, ay + cell, T, by - ay - cell - 6));
        parts.push(headAt(grid, bx + half, by - 1, 'down'));
      } else if (a.row === b.row) {
        if (b.col > a.col) {
          parts.push(seg(grid, ax + cell, ay + half - T / 2, bx - ax - cell - 6, T));
          parts.push(headAt(grid, bx - 1, by + half, 'right'));
        } else {
          parts.push(seg(grid, bx + cell + 6, ay + half - T / 2, ax - bx - cell - 6, T));
          parts.push(headAt(grid, bx + cell + 1, by + half, 'left'));
        }
      } else {
        const y = ay + half - T / 2;
        if (b.col > a.col) parts.push(seg(grid, ax + cell, y, bx + half - ax - cell + T / 2, T));
        else parts.push(seg(grid, bx + half - T / 2, y, ax - bx - half + T / 2, T));
        parts.push(seg(grid, bx + half - T / 2, y, T, by - y - 6));
        parts.push(headAt(grid, bx + half, by - 1, 'down'));
      }
      return parts;
    }

    update();
  }

  // Only touch the DOM when a value actually changes, to avoid needless style/paint work.
  const setText = (node, v) => { v = String(v); if (node.textContent !== v) node.textContent = v; };
  const setClass = (node, v) => { if (node.className !== v) node.className = v; };
  let paintedClass = null;

  function update() {
    const c = cls();
    if (paintedClass !== state.cls) {
      // Changing a root CSS variable restyles the whole page, so only do it on class switch.
      paintedClass = state.cls;
      document.documentElement.style.setProperty('--class', c.color);
      setText($('#className'), c.name);
      document.querySelectorAll('#classPicker button').forEach((b) => b.classList.toggle('active', b.dataset.cls === state.cls));
    }
    setText($('#split'), splitText());
    const spent = total();
    setText($('#pointsLeft'), MAX_POINTS - spent);
    setText($('#reqLevel'), spent ? FIRST_LEVEL - 1 + spent : '–');

    const boxes = $('#trees').children;
    const addable = c.trees.map((tree) => tree.talents.map(canAdd));
    c.trees.forEach((tree, ti) => {
      setText(boxes[ti]._pts, treeTotal(ti));
      for (const t of tree.talents) {
        const { node, rank } = talentEls[ti][t.index];
        const r = state.ranks[ti][t.index];
        setClass(node, 'talent ' + (r >= t.max ? 'maxed' : r > 0 ? 'partial' : addable[ti][t.index] ? 'available' : 'locked'));
        setText(rank, r + '/' + t.max);
      }
    });
    for (const a of arrowEls) {
      const t = a.talent;
      const on = state.ranks[t.tree][t.index] > 0 || addable[t.tree][t.index];
      if (a.on !== on) { a.on = on; a.parts.forEach((p) => p.classList.toggle('on', on)); }
    }
    const title = `${c.name} ${splitText().replace(/ /g, '')} – Forever Talents`;
    if (document.title !== title) document.title = title;
    renderCurrentBuild();
    if (hoverTalent) showTooltip(hoverTalent);
  }

  // URL and localStorage writes are batched: rapid clicking only writes once it settles.
  let saveTimer = null;
  function changed() {
    update();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 250);
  }
  function flushSave() { clearTimeout(saveTimer); saveTimer = null; persistLast(); writeHash(); }
  window.addEventListener('pagehide', () => { if (saveTimer) flushSave(); });

  // ---------- interaction ----------
  let hoverTalent = null;
  let lastPointer = 'mouse';
  let suppressClick = false;

  function addPoint(t) {
    if (!canAdd(t)) return;
    state.ranks[t.tree][t.index]++;
    changed();
  }
  function removePoint(t) {
    if (!canRemove(t)) return;
    state.ranks[t.tree][t.index]--;
    changed();
  }

  function bindTalent(node, t) {
    let pressTimer = null;
    node.addEventListener('pointerdown', (e) => {
      lastPointer = e.pointerType;
      if (e.pointerType === 'touch') {
        pressTimer = setTimeout(() => { pressTimer = null; suppressClick = true; removePoint(t); showTooltip(t, node); }, 450);
      }
    });
    const cancel = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
    node.addEventListener('pointerup', cancel);
    node.addEventListener('pointerleave', cancel);
    node.addEventListener('pointercancel', cancel);

    node.addEventListener('click', (e) => {
      if (suppressClick) { suppressClick = false; return; }
      if (e.shiftKey) removePoint(t); else addPoint(t);
      if (lastPointer === 'touch') showTooltip(t, node);
    });
    node.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (lastPointer === 'touch') return; // handled by long-press timer
      removePoint(t);
    });
    node.addEventListener('mouseenter', () => { hoverTalent = t; showTooltip(t, node); });
    node.addEventListener('mousemove', (e) => positionTooltip(e.clientX, e.clientY));
    node.addEventListener('mouseleave', () => { hoverTalent = null; hideTooltip(); });
  }

  // ---------- tooltip ----------
  const tip = $('#tooltip');
  function showTooltip(t, anchor) {
    const tree = cls().trees[t.tree];
    const r = state.ranks[t.tree][t.index];
    tip.textContent = '';
    tip.appendChild(el('div', 'tt-name', t.name));
    tip.appendChild(el('div', 'tt-rank', `Rank ${r}/${t.max}`));

    if (r < t.max) {
      const below = pointsBelow(t.tree, t.row, state.ranks);
      if (below < t.row * 5) tip.appendChild(el('div', 'tt-req', `Requires ${t.row * 5} points in ${tree.name} talents`));
      if (t.req) {
        const p = tree.byId[t.req.id];
        if (p && state.ranks[t.tree][p.index] < t.req.qty) {
          tip.appendChild(el('div', 'tt-req', `Requires ${t.req.qty} point${t.req.qty > 1 ? 's' : ''} in ${p.name}`));
        }
      }
    }

    const cur = t.desc[Math.max(r, 1) - 1] || '';
    tip.appendChild(el('div', 'tt-desc', cur));
    if (r > 0 && r < t.max) {
      tip.appendChild(el('div', 'tt-next', 'Next rank:'));
      tip.appendChild(el('div', 'tt-desc', t.desc[r] || ''));
    }
    const touch = lastPointer === 'touch';
    if (canAdd(t)) tip.appendChild(el('div', 'tt-action tt-add', touch ? 'Tap to learn' : 'Click to learn'));
    if (canRemove(t)) tip.appendChild(el('div', 'tt-action tt-remove', touch ? 'Long-press to unlearn' : 'Right-click to unlearn'));

    tip.hidden = false;
    tipSize = { w: tip.offsetWidth, h: tip.offsetHeight }; // measure once per content change
    if (anchor) {
      const rect = anchor.getBoundingClientRect();
      positionTooltip(rect.right, rect.top);
    } else if (tipPos) positionTooltip(tipPos.x, tipPos.y);
  }
  // Mouse moves are coalesced to one transform write per animation frame.
  let tipSize = { w: 0, h: 0 }, tipPos = null, tipFrame = 0;
  function positionTooltip(x, y) {
    tipPos = { x, y };
    if (tipFrame) return;
    tipFrame = requestAnimationFrame(() => {
      tipFrame = 0;
      const pad = 14, { w, h } = tipSize, { x, y } = tipPos;
      let left = x + pad, top = y + pad;
      if (left + w > window.innerWidth - 4) left = Math.max(4, x - w - pad);
      if (top + h > window.innerHeight - 4) top = Math.max(4, window.innerHeight - h - 4);
      tip.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
    });
  }
  function hideTooltip() { tip.hidden = true; }
  document.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !e.target.closest('.talent')) hideTooltip(); });
  window.addEventListener('scroll', () => { if (!hoverTalent) hideTooltip(); }, { passive: true });

  // ---------- class switching / hash ----------
  function switchClass(key, code) {
    if (!DATA.classes[key]) return;
    const sameClass = key === state.cls;
    state.cls = key;
    state.ranks = decode(code || '');
    if (!isValid(state.ranks)) state.ranks = emptyRanks();
    if (code == null) { state.currentId = null; $('#buildName').value = ''; }
    hideTooltip();
    if (sameClass && talentEls.length) update(); else renderTrees();
    renderBuildList();
    persistLast();
    writeHash();
  }

  function writeHash() {
    const code = encode();
    const h = '#' + state.cls + (code ? '/' + code : '');
    if (location.hash !== h) history.replaceState(null, '', h);
  }
  function readHash() {
    const m = /^#([a-z]+)(?:\/([0-9-]*))?/.exec(location.hash);
    return m && DATA.classes[m[1]] ? { cls: m[1], code: m[2] || '' } : null;
  }
  window.addEventListener('hashchange', () => {
    const h = readHash();
    if (h && (h.cls !== state.cls || h.code !== encode())) { state.currentId = null; switchClass(h.cls, h.code); }
  });

  function persistLast() {
    try { localStorage.setItem(LAST_KEY, JSON.stringify({ cls: state.cls, code: encode(), currentId: state.currentId })); } catch (_) {}
  }

  // ---------- saved builds ----------
  function loadBuilds() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      return Array.isArray(v) ? v.filter(validBuild) : [];
    } catch (_) { return []; }
  }
  function saveBuilds(list) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); return true; }
    catch (e) { toast('Could not save: browser storage is unavailable or full.'); return false; }
  }
  function validBuild(b) {
    return b && typeof b.id === 'string' && typeof b.name === 'string' && DATA.classes[b.cls] && typeof b.code === 'string';
  }
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  let builds = loadBuilds();
  window.addEventListener('storage', (e) => { if (e.key === STORE_KEY) { builds = loadBuilds(); renderBuildList(); renderCurrentBuild(); } });

  const current = () => builds.find((b) => b.id === state.currentId) || null;

  $('#saveForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#buildName').value.trim();
    if (!name) return;
    const b = { id: newId(), name, cls: state.cls, code: encode(), dataVersion: DATA.version, updated: Date.now() };
    builds.unshift(b);
    if (saveBuilds(builds)) {
      state.currentId = b.id;
      persistLast();
      renderBuildList();
      renderCurrentBuild();
      toast(`Saved "${name}"`);
    }
  });

  $('#updateBtn').addEventListener('click', () => {
    const b = current();
    if (!b) return;
    const name = $('#buildName').value.trim() || b.name;
    Object.assign(b, { name, cls: state.cls, code: encode(), dataVersion: DATA.version, updated: Date.now() });
    builds = [b, ...builds.filter((x) => x !== b)];
    if (saveBuilds(builds)) { renderBuildList(); renderCurrentBuild(); toast(`Updated "${name}"`); }
  });

  function loadBuild(b) {
    state.currentId = b.id;
    $('#buildName').value = b.name;
    switchClass(b.cls, b.code);
    renderCurrentBuild();
  }

  function renderCurrentBuild() {
    const box = $('#currentBuild');
    const b = current();
    $('#updateBtn').hidden = !b;
    $('#saveBtn').textContent = b ? 'Save as new' : 'Save';
    if (!b) { box.hidden = true; return; }
    const dirty = b.cls !== state.cls || b.code !== encode();
    box.hidden = false;
    box.textContent = 'Editing ';
    box.appendChild(el('b', null, b.name));
    if (dirty) box.appendChild(el('span', 'dirty', ' · unsaved changes'));
    document.querySelectorAll('#buildList li').forEach((li) => li.classList.toggle('active', li.dataset.id === b.id));
  }

  function renderBuildList() {
    const ul = $('#buildList');
    ul.textContent = '';
    const only = $('#filterClass').checked;
    const list = builds.filter((b) => !only || b.cls === state.cls);
    $('#emptyMsg').hidden = list.length > 0;
    $('#emptyMsg').textContent = builds.length ? 'No saved builds for this class.' : 'No saved builds yet.';

    for (const b of list) {
      const li = el('li');
      li.dataset.id = b.id;
      if (b.id === state.currentId) li.classList.add('active');
      const c = DATA.classes[b.cls];
      li.appendChild(iconImg('class_' + b.cls));
      const info = el('div', 'info');
      info.appendChild(el('div', 'bname', b.name));
      const meta = el('div', 'bmeta', `${c.name} · ${splitText(decode(b.code, c)).replace(/ /g, '')}`);
      if (b.dataVersion && b.dataVersion !== DATA.version) {
        const w = el('span', 'warn', ' · older data');
        w.title = 'Saved with an older version of the talent data; talents may have moved.';
        meta.appendChild(w);
      }
      info.appendChild(meta);
      li.appendChild(info);

      const acts = el('div', 'acts');
      const link = el('button', null, '🔗');
      link.type = 'button';
      link.title = 'Copy link';
      link.addEventListener('click', (e) => { e.stopPropagation(); copyText(linkFor(b.cls, b.code), 'Link copied'); });
      const ren = el('button', null, '✎');
      ren.type = 'button';
      ren.title = 'Rename';
      ren.addEventListener('click', (e) => {
        e.stopPropagation();
        const name = (prompt('Rename build', b.name) || '').trim();
        if (!name) return;
        b.name = name;
        b.updated = Date.now();
        if (saveBuilds(builds)) {
          if (b.id === state.currentId) $('#buildName').value = name;
          renderBuildList(); renderCurrentBuild();
        }
      });
      const del = el('button', 'del', '✕');
      del.type = 'button';
      del.title = 'Delete';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!confirm(`Delete "${b.name}"?`)) return;
        builds = builds.filter((x) => x !== b);
        if (saveBuilds(builds)) {
          if (state.currentId === b.id) { state.currentId = null; persistLast(); }
          renderBuildList(); renderCurrentBuild();
        }
      });
      acts.append(link, ren, del);
      li.appendChild(acts);
      li.addEventListener('click', () => loadBuild(b));
      ul.appendChild(li);
    }
  }
  $('#filterClass').addEventListener('change', renderBuildList);

  // ---------- export / import ----------
  $('#exportBtn').addEventListener('click', () => {
    if (!builds.length) { toast('Nothing to export yet.'); return; }
    const blob = new Blob([JSON.stringify({ app: 'forever-talents', version: 1, builds }, null, 2)], { type: 'application/json' });
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = `forever-talents-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('#importBtn').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      const incoming = (Array.isArray(json) ? json : json.builds || []).filter(validBuild);
      let added = 0;
      for (const b of incoming) {
        const same = builds.find((x) => x.id === b.id);
        if (same && same.code === b.code && same.cls === b.cls && same.name === b.name) continue;
        builds.push({ ...b, id: same ? newId() : b.id });
        added++;
      }
      builds.sort((a, b) => (b.updated || 0) - (a.updated || 0));
      if (saveBuilds(builds)) { renderBuildList(); toast(`Imported ${added} build${added === 1 ? '' : 's'}`); }
    } catch (_) {
      toast('That file is not a valid builds export.');
    }
  });

  // ---------- misc ----------
  function linkFor(c, code) {
    return location.href.split('#')[0] + '#' + c + (code ? '/' + code : '');
  }
  function copyText(text, msg) {
    const done = () => toast(msg);
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    const ta = el('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (_) { prompt('Copy this link:', text); }
    ta.remove();
  }
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }

  $('#copyLink').addEventListener('click', () => copyText(linkFor(state.cls, encode()), 'Link copied'));
  $('#resetAll').addEventListener('click', () => { state.ranks = emptyRanks(); changed(); });
  $('#dataVersion').textContent = DATA.version;

  // ---------- boot ----------
  renderClassPicker();
  const fromHash = readHash();
  let last = null;
  try { last = JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch (_) {}
  if (fromHash) {
    switchClass(fromHash.cls, fromHash.code);
    if (last && last.currentId && last.cls === fromHash.cls) state.currentId = last.currentId;
  } else if (last && DATA.classes[last.cls]) {
    switchClass(last.cls, last.code || '');
    state.currentId = last.currentId || null;
  } else {
    switchClass('shaman', '');
  }
  const cb = current();
  if (cb) $('#buildName').value = cb.name;
  renderBuildList();
  renderCurrentBuild();
})();
