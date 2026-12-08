/**
 * 《神乐钵 · 铸渊录》V1.0.0 远程知识库顶层视窗模块 (lib/kb-modal.mjs)
 * - 跨 iframe 安全挂载到同源顶层 SillyTavern 视口（原生 <dialog>.showModal() + visualViewport 像素自校准）
 * - 全部动画/定时器挂载在 doc.defaultView，绝不依赖隐藏 0×0 脚本子框
 * - 单层毛玻璃规则：仅内层 .kb-modal-dialog 具单层毛玻璃，背板与内部卡片严禁叠层
 * - 6 分片懒加载（人物志 / 妖刀图鉴 / 妖术与剑术 / 势力组织 / 地点世界 / 第一部篇章）+ 8000ms AbortController 超时降级
 * - 零未消毒 innerHTML（100% createElement + textContent）
 */

const TIMEOUT_MS = 8000;
const VERSION = '1.0.0';
const CATS = [
  ['chars', '人物志', 'knowledge/chars.json'],
  ['blades', '妖刀图鉴', 'knowledge/blades.json'],
  ['sorcery', '妖术与剑术', 'knowledge/sorcery.json'],
  ['factions', '势力组织', 'knowledge/factions.json'],
  ['world', '地点世界', 'knowledge/world.json'],
  ['arcs', '第一部篇章', 'knowledge/arcs.json'],
];

export function resolveTopWindow() {
  let cur = window;
  try {
    while (cur.parent && cur.parent !== cur) {
      void cur.parent.document;
      cur = cur.parent;
    }
  } catch (_) {}
  return cur;
}

export function ensureStylesheetInDoc(baseUrl, doc) {
  const id = 'kb-v1-tokens-css';
  const existing = doc.getElementById(id);
  const href = baseUrl + 'styles/kb-tokens.css';
  if (existing) {
    if (existing.tagName === 'LINK' && existing.getAttribute('href') !== href) existing.setAttribute('href', href);
    return;
  }
  const link = doc.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = href;
  (doc.head || doc.documentElement).appendChild(link);
}

async function fetchJsonWithTimeout(url, timeoutMs = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'force-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export function createKbModal({ baseUrl, mountRoot = null, useTopWindow = true, onPickItem = null } = {}) {
  const base = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  const resolvedTop = resolveTopWindow();
  const doc = (mountRoot && mountRoot.ownerDocument) || (useTopWindow ? resolvedTop.document : document);
  const topWin = doc.defaultView || resolvedTop;
  ensureStylesheetInDoc(base, doc);

  let ownedHost = null;
  let hostRoot = mountRoot;
  if (!hostRoot) {
    ownedHost = doc.createElement('div');
    ownedHost.className = 'kb-v1-root';
    ownedHost.dataset.kbModalPortal = '1';
    doc.body.appendChild(ownedHost);
    hostRoot = ownedHost;
  }

  function el(tag, cls, text) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  const cache = new Map();
  let curCat = 'chars';
  let curCharId = 'char-chihiro-rokuhira';
  let charP = 0;
  let charTarget = 0;
  let rafId = 0;
  let charRefs = null;
  let listLimit = 48;
  let activePickCb = onPickItem;

  const bg = el('dialog', 'kb-modal-bg');
  bg.dataset.kbVer = VERSION;
  bg.setAttribute('aria-modal', 'true');
  bg.setAttribute('aria-label', '神乐钵铸渊录远程知识库');

  const dialog = el('div', 'kb-modal-dialog');
  const head = el('div', 'kb-modal-head');
  const hLeft = el('div');
  hLeft.style.display = 'flex';
  hLeft.style.alignItems = 'center';
  hLeft.style.gap = '10px';
  hLeft.style.minWidth = '0';
  hLeft.style.overflow = 'hidden';
  hLeft.appendChild(el('span', 'kb-accent-dot'));
  hLeft.appendChild(el('strong', 'kb-modal-title', '渊录资料馆 · 第一部完整设定（1–112 话）'));
  hLeft.appendChild(el('span', 'kb-sub', 'v' + VERSION + ' 六分片静态库'));
  const closeBtn = el('button', 'kb-btn', '关闭');
  closeBtn.type = 'button';
  closeBtn.style.minHeight = '30px';
  closeBtn.style.flex = '0 0 auto';
  head.appendChild(hLeft);
  head.appendChild(closeBtn);

  const tools = el('div', 'kb-modal-tools');
  const tabBar = el('div', 'kb-seg');
  const filterInput = el('input', 'kb-input');
  filterInput.type = 'text';
  filterInput.placeholder = '输入人名、妖刀、妖术或篇章关键词筛选…';
  filterInput.style.flex = '1';
  filterInput.style.minWidth = '160px';
  tools.appendChild(tabBar);
  tools.appendChild(filterInput);

  const body = el('div', 'kb-modal-body');
  dialog.appendChild(head);
  dialog.appendChild(tools);
  dialog.appendChild(body);
  bg.appendChild(dialog);
  hostRoot.appendChild(bg);

  let syncTimer = 0;
  function syncViewportRect() {
    if (!bg.classList.contains('is-open')) return;
    const vv = topWin.visualViewport;
    const vw = Math.max(240, Math.round((vv && vv.width) || topWin.innerWidth || doc.documentElement.clientWidth || 390));
    const vh = Math.max(240, Math.round((vv && vv.height) || topWin.innerHeight || doc.documentElement.clientHeight || 640));
    const isMobile = vw <= 640;
    const padY = isMobile ? 10 : 24;
    const padX = isMobile ? 8 : 24;

    bg.style.setProperty('position', 'fixed', 'important');
    bg.style.setProperty('display', 'flex', 'important');
    bg.style.setProperty('flex-direction', 'column', 'important');
    bg.style.setProperty('align-items', 'center', 'important');
    bg.style.setProperty('justify-content', 'center', 'important');
    bg.style.setProperty('inset', 'auto', 'important');
    bg.style.setProperty('top', '0px', 'important');
    bg.style.setProperty('left', '0px', 'important');
    bg.style.setProperty('right', 'auto', 'important');
    bg.style.setProperty('bottom', 'auto', 'important');
    bg.style.setProperty('width', vw + 'px', 'important');
    bg.style.setProperty('height', vh + 'px', 'important');
    bg.style.setProperty('max-width', 'none', 'important');
    bg.style.setProperty('max-height', 'none', 'important');
    bg.style.setProperty('min-width', '0', 'important');
    bg.style.setProperty('min-height', '0', 'important');
    bg.style.setProperty('margin', '0', 'important');
    bg.style.setProperty('border', '0', 'important');
    bg.style.setProperty('border-radius', '0', 'important');
    bg.style.setProperty('padding', `${padY}px ${padX}px`, 'important');
    bg.style.setProperty('box-sizing', 'border-box', 'important');
    bg.style.setProperty('overflow-y', 'auto', 'important');
    bg.style.setProperty('overflow-x', 'hidden', 'important');
    bg.style.setProperty('transform', 'none', 'important');

    try {
      const r = bg.getBoundingClientRect();
      const targetTop = (vv && vv.offsetTop) ? vv.offsetTop : 0;
      const targetLeft = (vv && vv.offsetLeft) ? vv.offsetLeft : 0;
      if (Math.abs(r.top - targetTop) > 1.5) {
        bg.style.setProperty('top', Math.round(targetTop - r.top) + 'px', 'important');
      }
      if (Math.abs(r.left - targetLeft) > 1.5) {
        bg.style.setProperty('left', Math.round(targetLeft - r.left) + 'px', 'important');
      }
    } catch (_) {}

    const innerW = isMobile ? Math.max(224, vw - padX * 2) : Math.min(1000, Math.max(280, vw - padX * 2));
    const innerMaxH = Math.max(220, vh - padY * 2);
    dialog.style.setProperty('width', innerW + 'px', 'important');
    dialog.style.setProperty('max-width', '100%', 'important');
    dialog.style.setProperty('max-height', innerMaxH + 'px', 'important');
    dialog.style.setProperty('margin', 'auto', 'important');
    dialog.style.setProperty('flex', '0 1 auto', 'important');
  }

  let vpBound = false;
  function bindViewportSync() {
    if (vpBound) return;
    vpBound = true;
    topWin.addEventListener('resize', syncViewportRect, { passive: true });
    topWin.addEventListener('scroll', syncViewportRect, { passive: true });
    if (topWin.visualViewport) {
      topWin.visualViewport.addEventListener('resize', syncViewportRect);
      topWin.visualViewport.addEventListener('scroll', syncViewportRect);
    }
  }
  function unbindViewportSync() {
    if (!vpBound) return;
    vpBound = false;
    topWin.removeEventListener('resize', syncViewportRect);
    topWin.removeEventListener('scroll', syncViewportRect);
    if (topWin.visualViewport) {
      topWin.visualViewport.removeEventListener('resize', syncViewportRect);
      topWin.visualViewport.removeEventListener('scroll', syncViewportRect);
    }
  }

  function close() {
    bg.classList.remove('is-open');
    bg.style.removeProperty('display');
    unbindViewportSync();
    if (syncTimer) { topWin.clearTimeout(syncTimer); syncTimer = 0; }
    if (rafId) { topWin.cancelAnimationFrame(rafId); rafId = 0; }
    try { if (bg.open && typeof bg.close === 'function') bg.close(); } catch (_) {}
  }
  closeBtn.addEventListener('click', close);
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  bg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });

  function onDocKey(e) {
    if (e.key === 'Escape' && bg.classList.contains('is-open')) close();
  }
  doc.addEventListener('keydown', onDocKey);

  function applyCharP(p) {
    if (!charRefs) return;
    const isNarrow = (topWin.innerWidth || 1024) <= 640;
    const shrinkP = Math.min(1, p / 0.36);
    const eased = 1 - Math.pow(1 - shrinkP, 3);
    const targetPct = isNarrow ? 100 : 65;
    const wPct = Math.max(0, 100 - eased * targetPct);
    charRefs.photoPane.style.width = wPct.toFixed(2) + '%';
    charRefs.photoPane.style.borderRightWidth = wPct < 1 ? '0px' : '1px';
    charRefs.wheelBtn.style.opacity = String(Math.max(0, 1 - shrinkP * 2.2).toFixed(2));
    charRefs.wheelBtn.style.pointerEvents = shrinkP > 0.45 ? 'none' : 'auto';
    const railP = Math.max(0, Math.min(1, (p - 0.38) / 0.62));
    const vpW = charRefs.storyVp.clientWidth || (isNarrow ? 320 : 560);
    const railW = charRefs.storyRail.scrollWidth || 980;
    const shift = Math.max(0, railW - vpW + 16);
    charRefs.storyRail.style.transform = 'translate3d(' + (-railP * shift).toFixed(1) + 'px,0,0)';
    charRefs.storyRail.style.opacity = String(Math.min(1, Math.max(0, (p - 0.14) * 3.4)).toFixed(2));
    charRefs.scrubFill.style.width = (p * 100).toFixed(1) + '%';
    charRefs.pctLbl.textContent = p < 0.04
      ? (isNarrow ? '全幅画册页（左滑或点按钮展开）' : '全幅画册页（滚动滚轮收拢）')
      : (p < 0.36 ? '画册向左收拢 ' + Math.round(p * 100) + '%' : '横向叙事推进 ' + Math.round(p * 100) + '%');
  }

  function tickLerp() {
    const diff = charTarget - charP;
    const reduced = hostRoot.getAttribute('data-kb-reduced') === 'true';
    if (Math.abs(diff) < 0.002 || reduced) {
      charP = charTarget;
      applyCharP(charP);
      rafId = 0;
      return;
    }
    charP += diff * 0.24;
    applyCharP(charP);
    rafId = topWin.requestAnimationFrame(tickLerp);
  }

  function setCharTarget(v) {
    charTarget = Math.max(0, Math.min(1, v));
    if (!rafId) rafId = topWin.requestAnimationFrame(tickLerp);
  }

  function renderChars(list) {
    const q = filterInput.value.trim().toLowerCase();
    const filtered = list.filter((c) => {
      if (!q) return true;
      return (c.name || '').toLowerCase().includes(q)
        || (c.id || '').toLowerCase().includes(q)
        || (c.alias || '').toLowerCase().includes(q)
        || (c.rank || '').toLowerCase().includes(q)
        || (c.keys || []).some((k) => String(k).toLowerCase().includes(q));
    });
    if (!filtered.length) {
      body.appendChild(el('div', 'kb-sub', '暂无匹配人物档案，可换个名字或关键词重试'));
      return;
    }
    const active = filtered.find((c) => c.id === curCharId || c.name === curCharId)
      || filtered.find((c) => (c.keys || []).includes(curCharId) || (c.name || '').includes(curCharId))
      || filtered[0];
    curCharId = active.id;

    const strip = el('div', 'kb-char-strip');
    const picks = el('div', 'kb-char-picks');
    filtered.slice(0, 24).forEach((c) => {
      const b = el('button', 'kb-btn' + (c.id === active.id ? ' is-black' : ''), c.name);
      b.type = 'button';
      b.style.minHeight = '28px';
      b.style.padding = '2px 11px';
      b.addEventListener('click', () => { curCharId = c.id; charP = 0; charTarget = 0; renderCurrent(list); });
      picks.appendChild(b);
    });
    strip.appendChild(picks);
    strip.appendChild(el('span', 'kb-sub', `共收录 ${filtered.length} 位 · 滚轮或左滑展开人物设定`));
    body.appendChild(strip);

    const stage = el('div', 'kb-char-stage');
    const photoPane = el('div', 'kb-char-photo');
    const hasImg = Boolean(active.img);

    function switchToBlank() {
      photoPane.classList.add('is-blank');
      if (!photoPane.querySelector('.kb-char-blank-tag')) {
        const bt = el('div', 'kb-char-blank-tag');
        bt.appendChild(el('span', 'kb-accent-dot'));
        bt.appendChild(el('span', '', '肖像留白 · 后续可增量补图'));
        photoPane.appendChild(bt);
      }
    }

    if (hasImg) {
      const img = el('img');
      img.src = active.img.startsWith('http') || active.img.startsWith('data:') ? active.img : (base + active.img);
      img.alt = active.name + '肖像';
      img.addEventListener('error', () => {
        img.remove();
        const g = photoPane.querySelector('.kb-char-grad');
        if (g) g.remove();
        switchToBlank();
      }, { once: true });
      photoPane.appendChild(img);
      photoPane.appendChild(el('div', 'kb-char-grad'));
    } else {
      switchToBlank();
    }

    const cap = el('div', 'kb-char-cap');
    cap.appendChild(el('h3', '', active.name));
    cap.appendChild(el('div', 'kb-char-meta', [active.alias, active.rank].filter(Boolean).join(' · ')));
    photoPane.appendChild(cap);

    const wheelBtn = el('button', 'kb-char-wheel-btn');
    wheelBtn.type = 'button';
    wheelBtn.appendChild(el('span', 'kb-accent-dot'));
    wheelBtn.appendChild(el('span', '', hasImg ? '滚轮收拢照片 · 点此展开 ⇢' : '滚轮收拢画册 · 展开介绍 ⇢'));
    wheelBtn.addEventListener('click', () => setCharTarget(0.38));
    photoPane.appendChild(wheelBtn);

    const storyVp = el('div', 'kb-char-story-vp');
    const storyRail = el('div', 'kb-char-rail');
    (active.chapters || []).forEach((ch) => {
      const card = el('article', 'kb-chap-card');
      const no = el('div', 'kb-chap-no');
      no.appendChild(el('span', 'kb-accent-dot'));
      no.appendChild(el('span', '', ch.no || ''));
      card.appendChild(no);
      card.appendChild(el('h4', '', ch.title || ''));
      card.appendChild(el('p', '', ch.body || ''));
      card.appendChild(el('div', 'kb-chap-foot', ch.foot || ''));
      storyRail.appendChild(card);
    });
    storyVp.appendChild(storyRail);
    stage.appendChild(photoPane);
    stage.appendChild(storyVp);
    body.appendChild(stage);

    const scrub = el('div', 'kb-scrubber');
    const pctLbl = el('span', 'kb-sub');
    pctLbl.style.minWidth = '165px';
    const track = el('div', 'kb-scrub-track');
    const fill = el('div', 'kb-scrub-fill');
    track.appendChild(fill);
    track.addEventListener('click', (ev) => {
      const r = track.getBoundingClientRect();
      setCharTarget((ev.clientX - r.left) / Math.max(1, r.width));
    });
    const bWrap = el('div');
    bWrap.style.display = 'flex';
    bWrap.style.gap = '6px';
    const bReset = el('button', 'kb-btn', '复原全幅');
    bReset.type = 'button'; bReset.style.minHeight = '28px';
    bReset.addEventListener('click', () => setCharTarget(0));
    const bStep = el('button', 'kb-btn is-accent', '推进一步 ⇢');
    bStep.type = 'button'; bStep.style.minHeight = '28px';
    bStep.addEventListener('click', () => {
      if (charTarget >= 0.92) setCharTarget(0);
      else if (charTarget < 0.08) setCharTarget(0.38);
      else setCharTarget(Math.min(1, charTarget + 0.31));
    });
    bWrap.appendChild(bReset);
    bWrap.appendChild(bStep);
    scrub.appendChild(pctLbl);
    scrub.appendChild(track);
    scrub.appendChild(bWrap);
    body.appendChild(scrub);

    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      setCharTarget(charTarget + d * 0.00115);
    }, { passive: false });

    let touchStartX = 0;
    let touchStartY = 0;
    let touchBaseP = 0;
    let touchAxis = null;
    stage.addEventListener('touchstart', (e) => {
      if (!e.touches || !e.touches.length) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchBaseP = charTarget;
      touchAxis = null;
    }, { passive: true });
    stage.addEventListener('touchmove', (e) => {
      if (!e.touches || !e.touches.length) return;
      const dx = touchStartX - e.touches[0].clientX;
      const dy = touchStartY - e.touches[0].clientY;
      if (!touchAxis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        touchAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
      if (touchAxis === 'x') {
        e.preventDefault();
        const span = Math.max(220, stage.clientWidth || 340);
        setCharTarget(touchBaseP + dx / (span * 1.35));
      }
    }, { passive: false });

    charRefs = { photoPane, storyVp, storyRail, wheelBtn, scrubFill: fill, pctLbl };
    applyCharP(charP);
  }

  function renderCards(list) {
    const q = filterInput.value.trim().toLowerCase();
    const filtered = list.filter((it) => {
      if (!q) return true;
      return (it.t || '').toLowerCase().includes(q)
        || (it.b || '').toLowerCase().includes(q)
        || (it.tag || '').toLowerCase().includes(q)
        || (it.k || []).some((k) => String(k).toLowerCase().includes(q));
    });
    body.appendChild(el('div', 'kb-sub', `当前分类共收录 ${list.length} 条，命中 ${filtered.length} 条（严守第一部 1–112 话，含高阶段剧透提示）`));
    if (!filtered.length) {
      body.appendChild(el('div', 'kb-sub', '暂无匹配词条，可换个关键词重试'));
      return;
    }
    const grid = el('div', 'kb-grid-2');
    filtered.slice(0, listLimit).forEach((it) => {
      const card = el('article', 'kb-glass-card');
      card.style.padding = '15px 18px';
      const top = el('div');
      top.style.display = 'flex'; top.style.justifyContent = 'space-between'; top.style.alignItems = 'center'; top.style.gap = '8px'; top.style.flexWrap = 'wrap';
      top.appendChild(el('strong', '', it.t));
      const rightBox = el('div');
      rightBox.style.display = 'flex'; rightBox.style.alignItems = 'center'; rightBox.style.gap = '6px';
      rightBox.appendChild(el('span', 'kb-pill-tag' + (curCat === 'blades' ? ' is-accent' : ''), it.tag || ''));
      if (typeof activePickCb === 'function' && ['sorcery', 'factions'].includes(curCat)) {
        const pickBtn = el('button', 'kb-btn is-black', curCat === 'factions' ? '＋ 设为出身' : '＋ 填入参考');
        pickBtn.type = 'button';
        pickBtn.style.minHeight = '26px';
        pickBtn.style.padding = '2px 9px';
        pickBtn.style.fontSize = '11px';
        pickBtn.addEventListener('click', () => {
          activePickCb(curCat, it);
          pickBtn.textContent = '✓ 已填入';
        });
        rightBox.appendChild(pickBtn);
      }
      top.appendChild(rightBox);
      const p = el('div', '', it.b);
      p.style.fontSize = '12.8px'; p.style.color = 'var(--kb-ink-2)'; p.style.lineHeight = '1.72'; p.style.whiteSpace = 'pre-line';
      card.appendChild(top);
      card.appendChild(p);
      grid.appendChild(card);
    });
    body.appendChild(grid);
    if (filtered.length > listLimit) {
      const more = el('button', 'kb-btn', `展开更多（剩余 ${filtered.length - listLimit} 条）`);
      more.type = 'button';
      more.style.justifySelf = 'center';
      more.addEventListener('click', () => { listLimit += 48; renderCurrent(list); });
      body.appendChild(more);
    }
  }

  function renderCurrent(list) {
    body.replaceChildren();
    body.scrollTop = 0;
    charRefs = null;
    if (curCat === 'chars') renderChars(list);
    else renderCards(list);
    syncViewportRect();
  }

  async function loadCategory(catId) {
    const spec = CATS.find((c) => c[0] === catId) || CATS[0];
    curCat = spec[0];
    listLimit = 48;
    Array.from(tabBar.children).forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.cat === curCat));
    });
    if (cache.has(curCat)) {
      renderCurrent(cache.get(curCat));
      return;
    }
    body.replaceChildren(el('div', 'kb-sub', `正在从远程分片加载「${spec[1]}」…`));
    try {
      const raw = await fetchJsonWithTimeout(base + spec[2]);
      const items = Array.isArray(raw) ? raw : (raw.items || []);
      cache.set(curCat, items);
      if (curCat === spec[0]) renderCurrent(items);
    } catch (_) {
      body.replaceChildren();
      const box = el('div', 'kb-glass-card');
      box.appendChild(el('strong', '', '远程资料分片加载失败或超时（8000ms）'));
      box.appendChild(el('div', 'kb-sub', '请检查网络连通性，或点击下方重试；正常聊天与游玩不受影响。'));
      const retry = el('button', 'kb-btn is-accent', '重新加载本分类');
      retry.type = 'button';
      retry.style.justifySelf = 'start';
      retry.addEventListener('click', () => loadCategory(curCat));
      box.appendChild(retry);
      body.appendChild(box);
    }
  }

  CATS.forEach(([id, label]) => {
    const b = el('button', '', label);
    b.type = 'button';
    b.dataset.cat = id;
    b.setAttribute('aria-pressed', String(id === curCat));
    b.addEventListener('click', () => { filterInput.value = ''; loadCategory(id); });
    tabBar.appendChild(b);
  });

  filterInput.addEventListener('input', () => {
    if (cache.has(curCat)) renderCurrent(cache.get(curCat));
  });

  function open(catId = 'chars', triggerEl = null, focusChar = null, pickCb = undefined) {
    if (pickCb !== undefined) activePickCb = pickCb;
    if (focusChar) { curCharId = focusChar; charP = 0; charTarget = 0; }
    let ox = 50, oy = 50;
    if (triggerEl && typeof triggerEl.getBoundingClientRect === 'function') {
      try {
        const r = triggerEl.getBoundingClientRect();
        if (triggerEl.ownerDocument === doc) {
          ox = Math.max(8, Math.min(92, ((r.left + r.width / 2) / Math.max(1, topWin.innerWidth)) * 100));
          oy = Math.max(8, Math.min(92, ((r.top + r.height / 2) / Math.max(1, topWin.innerHeight)) * 100));
        }
      } catch (_) {}
    }
    dialog.style.setProperty('--kb-ox', ox.toFixed(1) + '%');
    dialog.style.setProperty('--kb-oy', oy.toFixed(1) + '%');
    try {
      if (!bg.open && typeof bg.showModal === 'function') bg.showModal();
    } catch (_) {}
    bg.classList.remove('is-open');
    bg.classList.add('is-open');
    bg.scrollTop = 0;
    syncViewportRect();
    void dialog.offsetWidth;
    bindViewportSync();
    topWin.requestAnimationFrame(syncViewportRect);
    if (syncTimer) topWin.clearTimeout(syncTimer);
    syncTimer = topWin.setTimeout(syncViewportRect, 140);
    loadCategory(catId);
  }

  return {
    open,
    close,
    destroy() {
      close();
      doc.removeEventListener('keydown', onDocKey);
      bg.remove();
      if (ownedHost) ownedHost.remove();
    },
  };
}
