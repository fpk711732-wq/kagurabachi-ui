/**
 * 《神乐钵 · 铸渊录》V1.0.0 外置单例全屏大面板「渊录·全卷」 (panel.mjs)
 * - 原生 <dialog>.showModal() Top Layer + visualViewport 像素自校准，脱离酒馆移动端 transform/fixed 裁切
 * - 全部 rAF / IntersectionObserver / 定时器挂载于 doc.defaultView，兼容隐藏 0×0 酒馆助手子框
 * - 严格无嵌套毛玻璃 + .kb-v1-root 隔离 + 零未消毒 innerHTML + 禁 scrollIntoView
 * - 完整绑定 9 键写实 MVU 契约（零修仙数值、零千矿/反派后台策划块）
 */
import { createKbModal, resolveTopWindow, ensureStylesheetInDoc } from './lib/kb-modal.mjs';

const VERSION = '1.0.0';
const MODE_KEY = 'kb-v1:hud-mode';
const MODE_EVENT = 'kb-v1-hud-mode';

const SPIRIT_TIERS = { '充盈': 5, '稳健': 4, '消耗': 3, '见底': 2, '枯竭': 1 };
const STAMINA_TIERS = { '精力充沛': 4, '正常': 3, '疲惫': 2, '力竭': 1 };
const WOUND_TIERS = { '完好': 5, '轻伤': 4, '挂彩': 3, '重伤': 2, '濒死': 1 };

const QUICK_ACTIONS = [
  ['查探四周', '我放缓脚步，收敛玄力波动，仔细观察街巷死角、建筑制高点与空气中残留的妖术痕迹。'],
  ['调息稳玄', '我寻一处僻静角落调整呼吸节奏，平复翻涌的玄力，同时检查随身伤口与刃口状态。'],
  ['核对刃器', '我低头确认腰间刀鞘、柄卷与随身器物是否妥当，默盘现有妖术与剑招的衔接时机。'],
  ['推演拔刀', '我在心中反复拆解出鞘、步法与玄力缠绕的瞬间节奏，寻找应对强敌的破局空当。'],
  ['喫茶店打探', '我不动声色地在东京街头或情报据点旁敲侧击，打听近期黑市、神奈备与各路妖术师的动静。'],
];

const KB_MEGA_COLS = [
  {
    title: '第一部核心档案（1–112 话）', big: true,
    items: [
      { id: 'chars', label: '人物志（横向画册）', sub: '35 位核验人物 · 滚轮展开' },
      { id: 'blades', label: '妖刀图鉴', sub: '6 条 · 含真打与未明余二' },
      { id: 'sorcery', label: '妖术与剑术志', sub: '18 条 · 固有妖术与拔刀流派' },
    ],
  },
  {
    title: '势力与世界设定', big: false,
    items: [
      { id: 'factions', label: '势力与组织档案', sub: '7 个主要势力' },
      { id: 'world', label: '地点、雫天石与规则', sub: '8 篇世界观总纲' },
    ],
  },
  {
    title: '篇章回溯（含高阶段剧透提示）', big: false,
    items: [
      { id: 'arcs', label: '第一部六阶段与关键事件', sub: '14 条 · 止于第 112 话' },
    ],
  },
];

function makeEl(doc) {
  return function el(tag, cls, text) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  };
}

function present(v) { return v !== undefined && v !== null && v !== ''; }
function fmt(v, fb = '—') {
  if (!present(v)) return fb;
  if (typeof v === 'object') { try { return JSON.stringify(v); } catch (_) { return String(v); } }
  return String(v);
}
function records(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
  return Object.keys(obj).filter((k) => k !== '$meta').map((key) => ({ key, value: obj[key] }));
}
function fmtYen(v) {
  if (v === undefined || v === null || v === '' || Number(v) < 0 || !Number.isFinite(Number(v))) return '待定';
  return Number(v).toLocaleString('zh-CN') + ' 日元';
}
function extractVoiceText(voice) {
  if (!voice) return '';
  if (typeof voice === 'string') return voice.trim();
  if (typeof voice === 'object') {
    const parts = [voice.内容, voice.正文, voice.心声, voice.想法, voice.未言之语, voice.对玩家, voice.当前情绪].filter(present);
    return parts.join(' · ').trim();
  }
  return String(voice);
}
function isDangerTier(val) {
  return /枯竭|见底|力竭|重伤|濒死|折断|受损|过载/.test(String(val || ''));
}
function isMutedStatus(val) {
  return /无|未|封印|寄存|已解除|放弃|失效/.test(String(val || ''));
}
function statusPillClass(val) {
  if (isDangerTier(val) || /敌对/.test(String(val || ''))) return 'kb-pill-tag is-danger';
  if (/已缔约|妖刀|IF豁免|生死与共|信赖/.test(String(val || ''))) return 'kb-pill-tag is-accent';
  if (isMutedStatus(val)) return 'kb-pill-tag is-dormant';
  return 'kb-pill-tag';
}

function getScopeId(topWin) {
  try {
    const ctx = topWin.SillyTavern && topWin.SillyTavern.getContext ? topWin.SillyTavern.getContext() : null;
    if (ctx) {
      const c = ctx.characterId ?? ctx.characterName ?? 'kb';
      const ch = ctx.chatId ?? (ctx.chat_metadata && ctx.chat_metadata.id) ?? 'chat';
      return String(c + '::' + ch).replace(/[^\w\u3400-\u9fff:.-]+/g, '_');
    }
  } catch (_) {}
  return 'local::preview';
}

function detectStPersonaAvatar(doc) {
  const sels = [
    '#user_avatar_block .avatar.selected img',
    '#user_avatar_block .avatar img',
    '#persona-management-block .avatar img',
    '.mes[is_user="true"] .avatar img',
  ];
  for (const sel of sels) {
    try {
      const img = doc.querySelector(sel);
      if (img && img.src) return img.src;
    } catch (_) {}
  }
  return '';
}

function appendToHostInput(doc, text, toastFn) {
  const ta = doc.getElementById('send_textarea');
  if (!ta) {
    toastFn('未检测到酒馆输入框，已记录行动：' + text.slice(0, 22) + '…');
    return false;
  }
  ta.value = (ta.value ? ta.value + '\n' : '') + text;
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  ta.focus();
  toastFn('已填入酒馆输入框');
  return true;
}

export function mountPanel(options = {}) {
  const topWin = options.targetWindow || resolveTopWindow();
  const doc = topWin.document;
  const el = makeEl(doc);

  if (topWin.__KB_V1_PANEL__ && typeof topWin.__KB_V1_PANEL__.destroy === 'function') {
    topWin.__KB_V1_PANEL__.destroy();
  }

  const baseUrl = (options.baseUrl || new URL('./', import.meta.url).href).replace(/\/?$/, '/');
  ensureStylesheetInDoc(baseUrl, doc);

  const root = el('div', 'kb-v1-root');
  root.id = 'kbV1PanelRoot';
  root.setAttribute('data-kb-reduced', 'false');
  doc.body.appendChild(root);

  const shell = el('dialog', 'kb-overlay-shell');
  shell.dataset.kbVer = VERSION;
  shell.setAttribute('aria-modal', 'true');
  shell.setAttribute('aria-label', '神乐钵铸渊录 · 渊录全卷');
  shell.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  root.appendChild(shell);

  let shellSyncTimer = 0;
  function syncShellRect() {
    if (!shell.classList.contains('is-open')) return;
    const vv = topWin.visualViewport;
    const vw = Math.max(240, Math.round((vv && vv.width) || topWin.innerWidth || doc.documentElement.clientWidth || 390));
    const vh = Math.max(240, Math.round((vv && vv.height) || topWin.innerHeight || doc.documentElement.clientHeight || 640));
    shell.style.setProperty('position', 'fixed', 'important');
    shell.style.setProperty('display', 'block', 'important');
    shell.style.setProperty('inset', 'auto', 'important');
    shell.style.setProperty('top', '0px', 'important');
    shell.style.setProperty('left', '0px', 'important');
    shell.style.setProperty('right', 'auto', 'important');
    shell.style.setProperty('bottom', 'auto', 'important');
    shell.style.setProperty('width', vw + 'px', 'important');
    shell.style.setProperty('height', vh + 'px', 'important');
    shell.style.setProperty('max-width', 'none', 'important');
    shell.style.setProperty('max-height', 'none', 'important');
    shell.style.setProperty('margin', '0', 'important');
    shell.style.setProperty('padding', '0', 'important');
    shell.style.setProperty('border', '0', 'important');
    shell.style.setProperty('border-radius', '0', 'important');
    shell.style.setProperty('transform', 'none', 'important');
    try {
      const r = shell.getBoundingClientRect();
      const targetTop = (vv && vv.offsetTop) ? vv.offsetTop : 0;
      const targetLeft = (vv && vv.offsetLeft) ? vv.offsetLeft : 0;
      if (Math.abs(r.top - targetTop) > 1.5) shell.style.setProperty('top', Math.round(targetTop - r.top) + 'px', 'important');
      if (Math.abs(r.left - targetLeft) > 1.5) shell.style.setProperty('left', Math.round(targetLeft - r.left) + 'px', 'important');
    } catch (_) {}
  }

  let shellVpBound = false;
  function bindShellSync() {
    if (shellVpBound) return;
    shellVpBound = true;
    topWin.addEventListener('resize', syncShellRect, { passive: true });
    topWin.addEventListener('scroll', syncShellRect, { passive: true });
    if (topWin.visualViewport) {
      topWin.visualViewport.addEventListener('resize', syncShellRect);
      topWin.visualViewport.addEventListener('scroll', syncShellRect);
    }
  }
  function unbindShellSync() {
    if (!shellVpBound) return;
    shellVpBound = false;
    topWin.removeEventListener('resize', syncShellRect);
    topWin.removeEventListener('scroll', syncShellRect);
    if (topWin.visualViewport) {
      topWin.visualViewport.removeEventListener('resize', syncShellRect);
      topWin.visualViewport.removeEventListener('scroll', syncShellRect);
    }
  }

  const vp = el('div', 'kb-panel-vp');
  shell.appendChild(vp);

  const toastEl = el('div', 'kb-toast');
  toastEl.setAttribute('role', 'status');
  toastEl.setAttribute('aria-live', 'polite');
  root.appendChild(toastEl);

  const avFileInput = el('input');
  avFileInput.type = 'file';
  avFileInput.accept = 'image/png,image/jpeg,image/webp';
  avFileInput.hidden = true;
  root.appendChild(avFileInput);

  const kb = createKbModal({ baseUrl, mountRoot: root, useTopWindow: false });

  const state = {
    data: null,
    messageId: null,
    isLatest: true,
    adapter: options.adapter || null,
    activeTab: 'overview',
    dockPinned: false,
    railOpen: false,
    railKey: 'spirit',
    tabTimers: [],
    toastTimer: 0,
    destroyed: false,
  };

  function toast(msg, bad = false) {
    topWin.clearTimeout(state.toastTimer);
    toastEl.textContent = String(msg);
    toastEl.classList.toggle('is-bad', bad);
    toastEl.classList.add('is-show');
    state.toastTimer = topWin.setTimeout(() => toastEl.classList.remove('is-show'), 2600);
  }

  function readCustomAvatar() {
    try { return topWin.localStorage.getItem('kb-v1:avatar:' + getScopeId(topWin)) || ''; } catch (_) { return ''; }
  }
  function saveCustomAvatar(dataUrl) {
    try {
      if (!dataUrl) topWin.localStorage.removeItem('kb-v1:avatar:' + getScopeId(topWin));
      else topWin.localStorage.setItem('kb-v1:avatar:' + getScopeId(topWin), dataUrl);
      return true;
    } catch (_) { return false; }
  }

  function resolveAvatars() {
    const custom = readCustomAvatar();
    if (custom) return { mask: custom, center: custom, isCustom: true, source: '自定义头像' };
    const persona = detectStPersonaAvatar(doc);
    if (persona) return { mask: persona, center: persona, isCustom: true, source: '酒馆人设头像' };
    return {
      mask: baseUrl + 'assets/kb_nav_light.jpg',
      center: baseUrl + 'assets/kb_center_default.png',
      isCustom: false,
      source: '默认黑刃徽记',
    };
  }

  function fetchLiveData(explicit) {
    if (explicit && explicit.data) {
      state.data = explicit.data;
      state.messageId = explicit.messageId ?? null;
      state.isLatest = explicit.isLatest !== false;
      if (explicit.adapter) state.adapter = explicit.adapter;
      return;
    }
    if (state.adapter && typeof state.adapter.getData === 'function') {
      const snap = state.adapter.getData();
      state.data = snap.data;
      state.messageId = snap.messageId ?? 1;
      state.isLatest = snap.isLatest !== false;
      return;
    }
    try {
      const mvu = topWin.Mvu || window.Mvu;
      if (mvu && typeof mvu.getMvuData === 'function') {
        const lid = typeof topWin.getLastMessageId === 'function'
          ? topWin.getLastMessageId()
          : (typeof window.getLastMessageId === 'function' ? window.getLastMessageId() : null);
        const targetId = state.messageId !== null ? state.messageId : lid;
        if (targetId !== null) {
          const pack = mvu.getMvuData({ type: 'message', message_id: targetId });
          if (pack && pack.stat_data) {
            state.data = pack.stat_data;
            state.isLatest = (lid === null || targetId === lid);
          }
        }
      }
    } catch (_) {}
  }

  /* ─── 顶部吸顶栏 + Apple 知识库三栏大菜单 ─── */
  const topAnchor = el('div', 'kb-top-anchor');
  const navBar = el('div', 'kb-nav-bar');
  const navLeft = el('div', 'kb-nav-left');
  navLeft.appendChild(el('span', 'kb-brand-mark', '渊'));
  const topTabs = el('div', 'kb-nav-tabs');
  topTabs.setAttribute('role', 'tablist');

  const TABS = [
    ['overview', '角色中枢'],
    ['arsenal', '刃术器藏'],
    ['rel', '因缘心声'],
    ['goals', '行迹目标'],
  ];
  TABS.forEach(([id, label]) => {
    const b = el('button', 'kb-nav-tab' + (id === 'overview' ? ' is-active' : ''), label);
    b.type = 'button';
    b.dataset.kbTab = id;
    b.addEventListener('click', () => switchTab(id, false));
    topTabs.appendChild(b);
  });
  navLeft.appendChild(topTabs);

  const navRight = el('div', 'kb-nav-right');
  const megaBtn = el('button', 'kb-arrow-btn');
  megaBtn.type = 'button';
  megaBtn.setAttribute('aria-expanded', 'false');
  megaBtn.appendChild(el('span', 'kb-accent-dot'));
  megaBtn.appendChild(el('span', '', '资料馆'));
  megaBtn.appendChild(el('span', 'kb-chev', '▾'));

  const avBtn = el('button', 'kb-btn', '换头像');
  avBtn.type = 'button'; avBtn.style.minHeight = '30px';
  avBtn.addEventListener('click', () => { avFileInput.value = ''; avFileInput.click(); });

  const avResetBtn = el('button', 'kb-btn', '还原默认');
  avResetBtn.type = 'button'; avResetBtn.style.minHeight = '30px';
  avResetBtn.hidden = !readCustomAvatar();
  avResetBtn.addEventListener('click', () => {
    saveCustomAvatar('');
    avResetBtn.hidden = true;
    renderAll();
    toast('已还原默认视觉');
  });

  const modeInlineBtn = el('button', 'kb-btn', '切楼内状态栏');
  modeInlineBtn.type = 'button'; modeInlineBtn.style.minHeight = '30px';
  modeInlineBtn.addEventListener('click', () => {
    try { topWin.localStorage.setItem(MODE_KEY, 'inline'); } catch (_) {}
    try { topWin.dispatchEvent(new topWin.CustomEvent(MODE_EVENT, { detail: 'inline' })); } catch (_) {}
    close();
    toast('已切换为跟在聊天正文下方的楼内状态栏');
  });

  const closeBtn = el('button', 'kb-btn is-black', '收起渊录');
  closeBtn.type = 'button'; closeBtn.style.minHeight = '30px';
  closeBtn.addEventListener('click', close);

  navRight.appendChild(megaBtn);
  navRight.appendChild(modeInlineBtn);
  navRight.appendChild(avBtn);
  navRight.appendChild(avResetBtn);
  navRight.appendChild(closeBtn);
  navBar.appendChild(navLeft);
  navBar.appendChild(navRight);
  topAnchor.appendChild(navBar);

  const megaMenu = el('div', 'kb-apple-mega');
  const megaGrid = el('div', 'kb-mega-grid');
  KB_MEGA_COLS.forEach((col) => {
    const w = el('div');
    w.appendChild(el('h4', 'kb-mega-title', col.title));
    const ul = el('ul', 'kb-mega-list');
    col.items.forEach((it) => {
      const li = el('li');
      const b = el('button', col.big ? 'kb-mega-big' : 'kb-mega-sub');
      b.type = 'button';
      b.appendChild(el('span', '', it.label));
      b.appendChild(el('small', '', it.sub));
      b.addEventListener('click', () => { setMega(false); kb.open(it.id, b); });
      li.appendChild(b);
      ul.appendChild(li);
    });
    w.appendChild(ul);
    megaGrid.appendChild(w);
  });
  megaMenu.appendChild(megaGrid);
  topAnchor.appendChild(megaMenu);
  vp.appendChild(topAnchor);

  const megaVeil = el('div', 'kb-mega-veil');
  vp.appendChild(megaVeil);
  function setMega(open) {
    megaBtn.setAttribute('aria-expanded', String(open));
    megaMenu.classList.toggle('is-open', open);
    megaVeil.classList.toggle('is-open', open);
  }
  megaBtn.addEventListener('click', () => setMega(megaBtn.getAttribute('aria-expanded') !== 'true'));
  megaVeil.addEventListener('click', () => setMega(false));

  /* ─── 四个分页容器 ─── */
  const viewsWrap = el('div');
  vp.appendChild(viewsWrap);
  const viewEls = {};
  TABS.forEach(([id]) => {
    const v = el('div', 'kb-pview');
    v.dataset.kbView = id;
    v.hidden = id !== 'overview';
    viewsWrap.appendChild(v);
    viewEls[id] = v;
  });

  /* ─── 底部扁圆形悬浮导航条（下滑自动浮现） ─── */
  const SHORT_LABELS = { overview: '中枢', arsenal: '刃术', rel: '心声', goals: '目标' };
  const floatDock = el('nav', 'kb-float-dock');
  floatDock.setAttribute('aria-label', '渊录底部悬浮导航栏');
  TABS.forEach(([id, label]) => {
    const b = el('button', 'kb-dock-btn' + (id === 'overview' ? ' is-active' : ''));
    b.type = 'button';
    b.dataset.kbTab = id;
    b.appendChild(el('span', 'kb-dock-dot'));
    b.appendChild(el('span', 'kb-lbl-full', label));
    b.appendChild(el('span', 'kb-lbl-short', SHORT_LABELS[id] || label));
    b.addEventListener('click', () => switchTab(id, true));
    floatDock.appendChild(b);
  });
  floatDock.appendChild(el('span', 'kb-dock-sep'));
  const dockKb = el('button', 'kb-dock-chip');
  dockKb.type = 'button';
  dockKb.setAttribute('aria-label', '打开资料馆');
  dockKb.appendChild(el('span', 'kb-lbl-full', '资料馆 ↗'));
  dockKb.appendChild(el('span', 'kb-lbl-short', '图鉴'));
  dockKb.addEventListener('click', () => kb.open('chars', dockKb));
  floatDock.appendChild(dockKb);

  const dockTop = el('button', 'kb-dock-chip');
  dockTop.type = 'button';
  dockTop.setAttribute('aria-label', '返回顶部');
  dockTop.appendChild(el('span', 'kb-lbl-full', '↑ 顶部'));
  dockTop.appendChild(el('span', 'kb-lbl-short', '↑'));
  dockTop.addEventListener('click', () => {
    state.dockPinned = false;
    if (state.activeTab !== 'overview') switchTab('overview', false);
    else { vp.scrollTo({ top: 0, behavior: 'smooth' }); syncDock(false); }
  });
  floatDock.appendChild(dockTop);

  const dockClose = el('button', 'kb-dock-chip', '✕');
  dockClose.type = 'button';
  dockClose.setAttribute('aria-label', '收起渊录');
  dockClose.addEventListener('click', close);
  floatDock.appendChild(dockClose);
  shell.appendChild(floatDock);

  /* ─── 滚动驱动：顶图遮罩压缩 + 顶栏退场 / 底部悬浮条弹起 ─── */
  let maskRefs = null;
  function syncDock(force) {
    const show = force || state.dockPinned || vp.scrollTop > 46;
    topAnchor.classList.toggle('is-retracted', show);
    shell.classList.toggle('is-dock-visible', show);
  }

  function onScroll() {
    const y = vp.scrollTop;
    if (state.activeTab === 'overview' && y < 14 && !state.dockPinned) syncDock(false);
    else if (y > 46) syncDock(true);
    revealVisible(viewEls[state.activeTab]);
    if (state.activeTab === 'overview' && maskRefs) {
      const H = (topWin.innerWidth || 1024) <= 640 ? 248 : 420;
      const p = Math.min(1, Math.max(0, y / (H - 24)));
      maskRefs.frame.style.height = Math.max(0, Math.round(H * (1 - p))) + 'px';
      maskRefs.frame.style.clipPath = 'inset(0 0 ' + (p * 100).toFixed(1) + '% 0)';
      maskRefs.frame.style.opacity = String(Math.max(0, 1 - p * 1.15).toFixed(2));
      if (root.getAttribute('data-kb-reduced') !== 'true') {
        maskRefs.img.style.transform = 'scale(' + (1 + p * 0.08).toFixed(3) + ') translate3d(0,' + (-p * 20).toFixed(1) + 'px,0)';
        maskRefs.info.style.opacity = String(Math.max(0, 1 - p * 2.1).toFixed(2));
      }
    }
  }
  vp.addEventListener('scroll', onScroll, { passive: true });

  /* ─── 三段物理切页 ─── */
  function clearTabTimers() { state.tabTimers.forEach((id) => topWin.clearTimeout(id)); state.tabTimers = []; }
  function highlightTabs(target) {
    root.querySelectorAll('[data-kb-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.kbTab === target));
  }
  function switchTab(target, fromDock) {
    if (target === state.activeTab) return;
    clearTabTimers();
    const outEl = viewEls[state.activeTab];
    const inEl = viewEls[target];
    if (!inEl) return;
    state.activeTab = target;
    highlightTabs(target);
    if (fromDock) { state.dockPinned = true; syncDock(true); }
    else if (target === 'overview') { state.dockPinned = false; }

    const maskOffset = (topWin.innerWidth || 1024) <= 640 ? 252 : 424;
    const reduced = root.getAttribute('data-kb-reduced') === 'true';
    if (reduced || !outEl) {
      Object.values(viewEls).forEach((v) => { v.classList.remove('is-squash-out', 'is-drop-in'); v.hidden = v !== inEl; });
      inEl.querySelectorAll('.kb-reveal').forEach((r) => r.classList.add('is-in'));
      vp.scrollTop = (target === 'overview' && fromDock) ? maskOffset : 0;
      onScroll();
      return;
    }
    Object.values(viewEls).forEach((v) => v.classList.remove('is-squash-out', 'is-drop-in'));
    outEl.classList.add('is-squash-out');
    state.tabTimers.push(topWin.setTimeout(() => { outEl.classList.remove('is-squash-out'); outEl.hidden = true; }, 350));
    state.tabTimers.push(topWin.setTimeout(() => {
      inEl.hidden = false;
      inEl.querySelectorAll('.kb-reveal').forEach((r) => r.classList.add('is-in'));
      vp.scrollTop = (target === 'overview' && fromDock) ? maskOffset : 0;
      onScroll();
      inEl.classList.add('is-drop-in');
      state.tabTimers.push(topWin.setTimeout(() => inEl.classList.remove('is-drop-in'), 620));
    }, 430));
  }

  /* ─── 写实档位分段指示条 ─── */
  function buildTierBars(level, maxLevel, danger) {
    const wrap = el('div', 'kb-tier-bars');
    for (let i = 1; i <= maxLevel; i++) {
      const seg = el('span', 'kb-tier-seg' + (i <= level ? (danger ? ' is-danger' : ' is-on') : ''));
      wrap.appendChild(seg);
    }
    return wrap;
  }

  /* ─── 四仪数据动态组装：玄 / 刃 / 术 / 物 ─── */
  function buildHotspotSpecs(sd) {
    const prof = sd.主角档案 || {};
    const body = sd.身体与玄力 || {};
    const blade = sd.妖刀契约 || {};
    const armory = sd.刃器与妖术 || {};
    const weapons = records(armory.持有刃器);
    const sorc = armory.固有妖术 || {};
    const moves = records(armory.剑术与招式);
    const items = records(sd.随身器物);

    return {
      spirit: {
        label: '玄',
        title: `玄力与体能 · ${fmt(body.玄力档位, '充盈')}`,
        cells: [
          { v: fmt(body.玄力档位, '充盈'), k: '玄力档位' },
          { v: fmt(body.体能档位, '正常'), k: '体能档位' },
          { v: fmt(body.伤势档位, '完好'), k: '伤势档位' },
          { v: fmt(body.玄力备注, '常规运转'), k: '玄力特征' },
        ],
      },
      blade: {
        label: '刃',
        title: blade.持有妖刀 ? `妖刀 · ${fmt(blade.妖刀铭文, '未铭名')}` : `常规佩刃（共 ${weapons.length} 件）`,
        cells: blade.持有妖刀 ? [
          { v: fmt(blade.契约状态, '无契约'), k: '命灭契约' },
          { v: fmt(blade.真域领悟, '未触及'), k: '真域领悟' },
          { v: fmt(blade.契约代价, '无'), k: '契约代价' },
          { v: weapons.length ? weapons[0].key : '无副刃', k: '常备刃器' },
        ] : (weapons.length ? weapons.slice(0, 4).map((w) => ({
          v: w.key,
          k: [w.value && w.value.类型, w.value && w.value.状态].filter(present).join(' · ') || '佩带',
        })) : [{ v: '尚未佩刃', k: '常规起手' }, { v: '无契约', k: '妖刀状态' }]),
      },
      sorcery: {
        label: '术',
        title: present(sorc.名称) ? `固有妖术 · ${sorc.名称}` : `剑术与招式（${moves.length} 式）`,
        cells: [
          { v: fmt(sorc.名称, '无固有妖术'), k: '固有妖术' },
          { v: fmt(sorc.状态, '无'), k: '术式状态' },
          { v: moves.length ? moves[0].key : '未登记', k: '常用招式' },
          { v: String(moves.length) + ' 式', k: '已掌握招式' },
        ],
      },
      items: {
        label: '物',
        title: `伤势、资金与随身器物（${items.length} 件）`,
        cells: [
          { v: fmtYen(prof.所持日元), k: '所持日元' },
          { v: fmt(body.伤势明细, '无'), k: '伤势明细' },
          { v: items.length ? `${items[0].key} ×${(items[0].value && items[0].value.数量) || 1}` : '暂无器物', k: '随身要物' },
          { v: String(items.length) + ' 类', k: '随身清点' },
        ],
      },
    };
  }

  /* ─── 渲染分页 1：角色中枢 ─── */
  function renderOverview(sd) {
    const v = viewEls.overview;
    v.replaceChildren();
    const wp = sd.世界进度 || {};
    const prof = sd.主角档案 || {};
    const bodySt = sd.身体与玄力 || {};
    const blade = sd.妖刀契约 || {};
    const armory = sd.刃器与妖术 || {};
    const weapons = records(armory.持有刃器);
    const sorc = armory.固有妖术 || {};
    const moves = records(armory.剑术与招式);
    const av = resolveAvatars();

    // 1. 全幅顶图遮罩
    const spacer = el('div', 'kb-mask-spacer kb-pitem'); spacer.style.setProperty('--pi', '0');
    const frame = el('div', 'kb-mask-frame');
    const mImg = el('img', 'kb-mask-img'); mImg.src = av.mask; mImg.alt = (prof.姓名 || '原创主角') + '封面';
    const grad = el('div', 'kb-mask-grad');
    const info = el('div', 'kb-mask-info');
    const infoL = el('div');
    infoL.appendChild(el('h2', 'kb-mask-name', prof.姓名 || '未建档主角'));
    const pills = el('div', 'kb-mask-pills');
    [
      prof.开局模式 || '常规起手',
      present(prof.化名) ? ('化名 · ' + prof.化名) : '',
      [prof.出身阵营, prof.身份定位].filter(present).join(' · '),
      [wp.当前篇章, wp.所在地点].filter(present).join(' · '),
    ].filter(present).forEach((t) => pills.appendChild(el('span', 'kb-mask-pill', t)));
    infoL.appendChild(pills);
    info.appendChild(infoL);
    info.appendChild(el('span', 'kb-mask-pill', '向下滑动，底部弹出悬浮导航 ⇣'));
    frame.appendChild(mImg); frame.appendChild(grad); frame.appendChild(info);
    spacer.appendChild(frame);
    v.appendChild(spacer);
    maskRefs = { frame, img: mImg, info };

    // 2. 三栏核心工作台
    const body = el('div', 'kb-panel-body');
    const dash = el('section', 'kb-studio-dash kb-reveal');

    // 左栏：核心档案 + 随身刃器速览表
    const colL = el('div', 'kb-dash-col kb-pitem'); colL.style.setProperty('--pi', '1');
    const tele = el('div', 'kb-tele');
    tele.appendChild(el('div', 'kb-sub', `阶段 ${wp.阶段编号 ?? 1} · ${fmt(wp.时间日期, '日期未定')} ${fmt(wp.时段, '')}`.trim()));
    const digits = el('div', 'kb-tele-digits');
    const spNum = el('span');
    spNum.appendChild(el('span', 'kb-tele-num' + (isDangerTier(bodySt.玄力档位) ? ' is-danger' : ' is-accent'), fmt(bodySt.玄力档位, '充盈')));
    spNum.appendChild(el('span', 'kb-tele-unit', '玄力'));
    digits.appendChild(spNum);
    const wdNum = el('span');
    wdNum.appendChild(el('span', 'kb-tele-num' + (isDangerTier(bodySt.伤势档位) ? ' is-danger' : ''), fmt(bodySt.伤势档位, '完好')));
    wdNum.appendChild(el('span', 'kb-tele-unit', '伤势'));
    digits.appendChild(wdNum);
    tele.appendChild(digits);

    const metaGrid = el('div', 'kb-tele-meta');
    [
      ['出身阵营', prof.出身阵营 || '未登记'],
      ['身份定位', prof.身份定位 || '未登记'],
      ['固有妖术', present(sorc.名称) ? `${sorc.名称}（${fmt(sorc.状态, '可用')}）` : '无'],
      ['妖刀契约', blade.持有妖刀 ? `${fmt(blade.妖刀铭文, '妖刀')} · ${fmt(blade.契约状态)}` : '未持有妖刀'],
      ['性别与年龄', prof.性别与年龄 || '—'],
      ['所持日元', fmtYen(prof.所持日元)],
    ].forEach(([k, val]) => {
      const kv = el('div', 'kb-tele-kv');
      kv.appendChild(el('span', '', k));
      kv.appendChild(el('b', '', fmt(val)));
      metaGrid.appendChild(kv);
    });
    tele.appendChild(metaGrid);
    colL.appendChild(tele);

    const tblCard = el('div', 'kb-glass-card');
    const tblTop = el('div'); tblTop.style.display = 'flex'; tblTop.style.justifyContent = 'space-between'; tblTop.style.alignItems = 'center';
    tblTop.appendChild(el('strong', '', '持有刃器与招式速览'));
    tblTop.appendChild(el('span', 'kb-sub', `${weapons.length} 刃 · ${moves.length} 招`));
    tblCard.appendChild(tblTop);
    const tbl = el('table', 'kb-mini-tbl');
    const thead = el('thead');
    const htr = el('tr');
    ['名称', '类别', '状态 / 掌握'].forEach((h) => htr.appendChild(el('th', '', h)));
    thead.appendChild(htr); tbl.appendChild(thead);
    const tbody = el('tbody');
    const rows = [
      ...weapons.slice(0, 4).map((w) => [w.key, (w.value && w.value.类型) || '兵器', (w.value && w.value.状态) || '佩带']),
      ...moves.slice(0, 3).map((m) => [m.key, (m.value && m.value.类别) || '招式', (m.value && m.value.掌握度) || '熟练']),
    ];
    if (rows.length) {
      rows.forEach(([nm, cat, st]) => {
        const tr = el('tr');
        tr.appendChild(el('td', '', nm));
        tr.appendChild(el('td', '', cat));
        tr.appendChild(el('td', isDangerTier(st) ? 'kb-val-danger' : (cat === '妖刀' ? 'kb-val-accent' : ''), st));
        tbody.appendChild(tr);
      });
    } else {
      const tr = el('tr'); const td = el('td', 'kb-sub', '暂未登记刃器或招式'); td.colSpan = 3; tr.appendChild(td); tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);
    tblCard.appendChild(tbl);
    colL.appendChild(tblCard);
    dash.appendChild(colL);

    // 中栏：原创主角默认黑刃徽记 / 同步头像 + 左侧渊天靛蓝细长条四仪（玄/刃/术/物）
    const colC = el('div', 'kb-center-stage kb-pitem'); colC.style.setProperty('--pi', '2');
    const fig = el('img', 'kb-center-figure' + (av.isCustom ? ' is-custom-avatar' : ''));
    fig.src = av.center;
    fig.alt = (prof.姓名 || '原创主角') + '中枢视觉';
    colC.appendChild(fig);

    const hotspots = buildHotspotSpecs(sd);
    const railDock = el('div', 'kb-rail-dock' + (state.railOpen ? ' is-open' : ''));
    const railBar = el('button', 'kb-rail-bar');
    railBar.type = 'button';
    railBar.setAttribute('aria-expanded', String(state.railOpen));
    railBar.setAttribute('aria-label', '展开或收起玄刃术物四仪');
    railBar.appendChild(el('span', 'kb-rail-dot'));
    railBar.appendChild(el('span', 'kb-rail-arrow', '▸'));
    railBar.appendChild(el('span', 'kb-rail-dot'));
    railDock.appendChild(railBar);
    railDock.appendChild(el('span', 'kb-rail-tip', '点靛蓝细条 · 展开玄刃术物 ▸'));

    const tray = el('div', 'kb-rail-tray');
    const tHead = el('div'); tHead.style.display = 'flex'; tHead.style.justifyContent = 'space-between'; tHead.style.alignItems = 'center'; tHead.style.gap = '6px';
    const tTitle = el('strong', '', ''); tTitle.style.fontSize = '12px';
    const tClose = el('button', 'kb-btn', '收起'); tClose.type = 'button'; tClose.style.minHeight = '24px'; tClose.style.padding = '1px 8px'; tClose.style.fontSize = '11px';
    tHead.appendChild(tTitle); tHead.appendChild(tClose);
    const tTabs = el('div', 'kb-rail-tabs');
    const tGrid = el('div', 'kb-pop-grid');

    function renderRailTab(key) {
      state.railKey = hotspots[key] ? key : 'spirit';
      const spec = hotspots[state.railKey];
      tTitle.textContent = spec.title;
      Array.from(tTabs.children).forEach((b) => b.classList.toggle('is-active', b.dataset.rk === state.railKey));
      tGrid.replaceChildren();
      spec.cells.forEach((c) => {
        const cell = el('div', 'kb-pop-cell');
        cell.appendChild(el('b', '', c.v));
        cell.appendChild(el('span', '', c.k));
        tGrid.appendChild(cell);
      });
    }
    Object.entries(hotspots).forEach(([k, sp]) => {
      const b = el('button', 'kb-rail-tab', sp.label);
      b.type = 'button'; b.dataset.rk = k;
      b.addEventListener('click', () => renderRailTab(k));
      tTabs.appendChild(b);
    });
    renderRailTab(state.railKey);
    tray.appendChild(tHead); tray.appendChild(tTabs); tray.appendChild(tGrid);
    railDock.appendChild(tray);

    function toggleRail(open) {
      state.railOpen = open;
      railDock.classList.toggle('is-open', open);
      railBar.setAttribute('aria-expanded', String(open));
    }
    railBar.addEventListener('click', () => toggleRail(!state.railOpen));
    tClose.addEventListener('click', () => toggleRail(false));
    colC.appendChild(railDock);
    dash.appendChild(colC);

    // 右栏：身体与玄力写实状态卡 + 妖刀契约/外貌状态卡
    const colR = el('div', 'kb-dash-col kb-pitem'); colR.style.setProperty('--pi', '3');
    const g1 = el('div', 'kb-glass-card');
    const g1Top = el('div'); g1Top.style.display = 'flex'; g1Top.style.justifyContent = 'space-between'; g1Top.style.alignItems = 'center';
    g1Top.appendChild(el('strong', '', '身体与玄力状态'));
    g1Top.appendChild(el('span', statusPillClass(bodySt.伤势档位 || '完好'), fmt(bodySt.伤势档位, '完好')));
    g1.appendChild(g1Top);

    const spLv = SPIRIT_TIERS[bodySt.玄力档位] || 5;
    const stLv = STAMINA_TIERS[bodySt.体能档位] || 3;
    const wdLv = WOUND_TIERS[bodySt.伤势档位] || 5;

    [
      ['玄力档位', fmt(bodySt.玄力档位, '充盈'), spLv, 5, isDangerTier(bodySt.玄力档位)],
      ['体能档位', fmt(bodySt.体能档位, '正常'), stLv, 4, isDangerTier(bodySt.体能档位)],
      ['伤势档位', fmt(bodySt.伤势档位, '完好'), wdLv, 5, isDangerTier(bodySt.伤势档位)],
    ].forEach(([lbl, val, lv, mx, dng]) => {
      const row = el('div'); row.style.display = 'grid'; row.style.gap = '4px';
      const headRow = el('div'); headRow.style.display = 'flex'; headRow.style.justifyContent = 'space-between'; headRow.style.fontSize = '12px';
      headRow.appendChild(el('span', 'kb-sub', lbl));
      headRow.appendChild(el('b', dng ? 'kb-val-danger' : '', val));
      row.appendChild(headRow);
      row.appendChild(buildTierBars(lv, mx, dng));
      g1.appendChild(row);
    });
    if (present(bodySt.玄力备注)) g1.appendChild(el('div', 'kb-sub', '玄力备注：' + bodySt.玄力备注));
    if (present(bodySt.伤势明细) && bodySt.伤势明细 !== '无') {
      g1.appendChild(el('div', 'kb-pill-tag' + (isDangerTier(bodySt.伤势档位) ? ' is-danger' : ''), '伤势：' + bodySt.伤势明细));
    }
    colR.appendChild(g1);

    const g2 = el('div', 'kb-glass-card');
    const g2Top = el('div'); g2Top.style.display = 'flex'; g2Top.style.justifyContent = 'space-between'; g2Top.style.alignItems = 'center';
    g2Top.appendChild(el('strong', '', blade.持有妖刀 ? '妖刀与命灭契约' : '角色外貌与局势'));
    g2Top.appendChild(el('span', 'kb-pill-tag ' + (state.isLatest ? 'is-accent' : 'is-dormant'), state.isLatest ? '实时楼层' : '历史快照'));
    g2.appendChild(g2Top);
    if (blade.持有妖刀) {
      g2.appendChild(el('div', '', `${fmt(blade.妖刀铭文, '未铭名妖刀')}（${fmt(blade.契约状态, '无契约')}）`));
      if (present(blade.刀身意象)) g2.appendChild(el('div', 'kb-sub', '意象：' + blade.刀身意象));
      if (present(blade.已知能力)) g2.appendChild(el('div', 'kb-sub', '能力：' + blade.已知能力));
      g2.appendChild(el('div', 'kb-sub', `真域：${fmt(blade.真域领悟, '未触及')} ｜ 代价：${fmt(blade.契约代价, '无')}`));
    } else {
      g2.appendChild(el('div', 'kb-sub', '外貌特征：' + fmt(prof.外貌特征, '待剧情补充')));
      g2.appendChild(el('div', 'kb-sub', `当前所在：${[wp.所在地点, wp.时段].filter(present).join(' · ') || '—'}`));
      if (present(prof.替代对象)) g2.appendChild(el('div', 'kb-pill-tag is-accent', 'IF 替代位置：' + prof.替代对象));
    }
    colR.appendChild(g2);
    dash.appendChild(colR);
    body.appendChild(dash);

    // 快捷行动栏
    const sec2 = el('section', 'kb-glass-card kb-reveal kb-pitem'); sec2.style.setProperty('--pi', '4');
    const s2Top = el('div'); s2Top.style.display = 'flex'; s2Top.style.justifyContent = 'space-between'; s2Top.style.flexWrap = 'wrap'; s2Top.style.gap = '8px';
    s2Top.appendChild(el('strong', '', '快捷行动（填入酒馆输入框，不覆盖已有草稿）'));
    s2Top.appendChild(el('span', 'kb-sub', '当前篇章：' + fmt(wp.当前篇章, '01_序章与VS双城篇')));
    sec2.appendChild(s2Top);
    const qStrip = el('div', 'kb-quick-strip');
    QUICK_ACTIONS.forEach(([label, text]) => {
      const qb = el('button', 'kb-btn', label); qb.type = 'button';
      qb.addEventListener('click', () => { appendToHostInput(doc, text, toast); close(); });
      qStrip.appendChild(qb);
    });
    sec2.appendChild(qStrip);
    body.appendChild(sec2);

    v.appendChild(body);
    bindReveals(v);
  }

  /* ─── 渲染分页 2：刃术器藏 ─── */
  function renderArsenal(sd) {
    const v = viewEls.arsenal; v.replaceChildren();
    const body = el('div', 'kb-panel-body');
    const prof = sd.主角档案 || {};
    const blade = sd.妖刀契约 || {};
    const armory = sd.刃器与妖术 || {};
    const weapons = records(armory.持有刃器);
    const sorc = armory.固有妖术 || {};
    const moves = records(armory.剑术与招式);
    const items = records(sd.随身器物);

    // 妖刀契约 + 固有妖术双联卡
    const topGrid = el('div', 'kb-grid-2 kb-pitem'); topGrid.style.setProperty('--pi', '0');

    const bCard = el('section', 'kb-glass-card');
    const bHead = el('div'); bHead.style.display = 'flex'; bHead.style.justifyContent = 'space-between'; bHead.style.alignItems = 'center'; bHead.style.gap = '8px';
    bHead.appendChild(el('strong', '', '妖刀与命灭契约'));
    bHead.appendChild(el('span', statusPillClass(blade.契约状态 || '无契约'), blade.持有妖刀 ? fmt(blade.契约状态, '无契约') : '未持有'));
    bCard.appendChild(bHead);
    if (blade.持有妖刀) {
      bCard.appendChild(el('div', '', `铭文：${fmt(blade.妖刀铭文, '未铭名')} ｜ 意象：${fmt(blade.刀身意象, '—')}`));
      bCard.appendChild(el('div', 'kb-sub', '已知能力：' + fmt(blade.已知能力, '待摸索')));
      bCard.appendChild(el('div', 'kb-sub', `真域领悟：${fmt(blade.真域领悟, '未触及')} ｜ 契约代价：${fmt(blade.契约代价, '无')}`));
    } else {
      bCard.appendChild(el('div', 'kb-sub', '常规起手未持妖刀；需在剧情中真实夺刀或满足解契条件方能缔结命灭契约。'));
    }

    const sCard = el('section', 'kb-glass-card');
    const sHead = el('div'); sHead.style.display = 'flex'; sHead.style.justifyContent = 'space-between'; sHead.style.alignItems = 'center'; sHead.style.gap = '8px';
    sHead.appendChild(el('strong', '', '固有妖术'));
    sHead.appendChild(el('span', statusPillClass(sorc.状态 || '无'), fmt(sorc.状态, '无')));
    sCard.appendChild(sHead);
    if (present(sorc.名称)) {
      sCard.appendChild(el('div', '', sorc.名称));
      if (present(sorc.概述)) sCard.appendChild(el('div', 'kb-sub', sorc.概述));
      if (present(sorc.限制与代价)) sCard.appendChild(el('div', 'kb-sub', '限制与代价：' + sorc.限制与代价));
    } else {
      sCard.appendChild(el('div', 'kb-sub', '当前未觉醒或无固有妖术，依靠纯剑术、体术与战术应变作战。'));
    }
    topGrid.appendChild(bCard); topGrid.appendChild(sCard);
    body.appendChild(topGrid);

    // 持有刃器
    const wSec = el('section', 'kb-glass-card kb-pitem'); wSec.style.setProperty('--pi', '1');
    wSec.appendChild(el('strong', '', `持有刃器（${weapons.length} 件）`));
    if (weapons.length) {
      const wg = el('div', 'kb-grid-2');
      weapons.forEach((w) => {
        const val = w.value && typeof w.value === 'object' ? w.value : {};
        const c = el('article', 'kb-ihud-card');
        const h = el('div'); h.style.display = 'flex'; h.style.justifyContent = 'space-between'; h.style.alignItems = 'center'; h.style.gap = '6px';
        h.appendChild(el('strong', '', w.key));
        h.appendChild(el('span', statusPillClass(val.状态 || '佩带'), fmt(val.状态, '佩带')));
        c.appendChild(h);
        c.appendChild(el('div', 'kb-sub', fmt(val.类型, '兵器')));
        if (present(val.说明)) c.appendChild(el('div', 'kb-sub', val.说明));
        wg.appendChild(c);
      });
      wSec.appendChild(wg);
    } else {
      wSec.appendChild(el('div', 'kb-sub', '当前未登记佩带兵器。'));
    }
    body.appendChild(wSec);

    // 剑术与招式（支持一键填入输入框出招）
    const mSec = el('section', 'kb-glass-card kb-pitem'); mSec.style.setProperty('--pi', '2');
    mSec.appendChild(el('strong', '', `剑术与招式（${moves.length} 式）`));
    if (moves.length) {
      const mg = el('div', 'kb-grid-2');
      moves.forEach((m) => {
        const val = m.value && typeof m.value === 'object' ? m.value : {};
        const c = el('article', 'kb-ihud-card');
        const h = el('div'); h.style.display = 'flex'; h.style.justifyContent = 'space-between'; h.style.alignItems = 'center'; h.style.gap = '6px';
        h.appendChild(el('strong', '', m.key));
        h.appendChild(el('span', 'kb-pill-tag', fmt(val.掌握度, '熟练')));
        c.appendChild(h);
        c.appendChild(el('div', 'kb-sub', [val.类别, val.消耗 ? ('消耗：' + val.消耗) : ''].filter(present).join(' · ')));
        if (present(val.要诀)) c.appendChild(el('div', '', val.要诀));
        const useB = el('button', 'kb-btn is-accent', '施展此招');
        useB.type = 'button'; useB.style.minHeight = '28px'; useB.style.justifySelf = 'start';
        useB.addEventListener('click', () => {
          appendToHostInput(doc, `我凝聚玄力，顺势使出「${m.key}」——${val.要诀 || '直取破绽'}。`, toast);
          close();
        });
        c.appendChild(useB);
        mg.appendChild(c);
      });
      mSec.appendChild(mg);
    } else {
      mSec.appendChild(el('div', 'kb-sub', '暂无已登记剑术流派或招式。'));
    }
    body.appendChild(mSec);

    // 随身器物与资金
    const iSec = el('section', 'kb-glass-card kb-pitem'); iSec.style.setProperty('--pi', '3');
    const iHead = el('div'); iHead.style.display = 'flex'; iHead.style.justifyContent = 'space-between'; iHead.style.alignItems = 'center';
    iHead.appendChild(el('strong', '', `随身器物（${items.length} 类）`));
    iHead.appendChild(el('span', 'kb-pill-tag', '资金：' + fmtYen(prof.所持日元)));
    iSec.appendChild(iHead);
    if (items.length) {
      const ig = el('div', 'kb-grid-2');
      items.forEach((it) => {
        const val = it.value && typeof it.value === 'object' ? it.value : {};
        const c = el('article', 'kb-ihud-card');
        const h = el('div'); h.style.display = 'flex'; h.style.justifyContent = 'space-between'; h.style.alignItems = 'center'; h.style.gap = '6px';
        h.appendChild(el('strong', '', `${it.key} ×${val.数量 ?? 1}`));
        h.appendChild(el('span', 'kb-pill-tag', fmt(val.类别, '杂物')));
        c.appendChild(h);
        if (present(val.说明)) c.appendChild(el('div', 'kb-sub', val.说明));
        ig.appendChild(c);
      });
      iSec.appendChild(ig);
    } else {
      iSec.appendChild(el('div', 'kb-sub', '随身暂无登记物品。'));
    }
    body.appendChild(iSec);

    v.appendChild(body);
  }

  /* ─── 渲染分页 3：因缘心声（C1 情报迷雾 + 双轨关系 + 必显心声，零幕后策划块） ─── */
  function renderRel(sd) {
    const v = viewEls.rel; v.replaceChildren();
    const body = el('div', 'kb-panel-body');
    const rels = records(sd.关键关系);

    if (rels.length) {
      rels.forEach((r, idx) => {
        const val = r.value && typeof r.value === 'object' ? r.value : {};
        const card = el('section', 'kb-glass-card kb-pitem'); card.style.setProperty('--pi', String(Math.min(6, idx)));
        const head = el('div'); head.style.display = 'flex'; head.style.justifyContent = 'space-between'; head.style.flexWrap = 'wrap'; head.style.gap = '8px';
        const hL = el('div');
        hL.appendChild(el('strong', '', r.key));
        const subMeta = [val.身份印象, val.所属势力, val.外貌特征].filter(present).join(' · ');
        if (subMeta) hL.appendChild(el('span', 'kb-sub', '　' + subMeta));

        const hR = el('div'); hR.style.display = 'flex'; hR.style.gap = '6px'; hR.style.alignItems = 'center'; hR.style.flexWrap = 'wrap';
        if (present(val.对玩家态度)) hR.appendChild(el('span', statusPillClass(val.对玩家态度), '态度 · ' + val.对玩家态度));
        hR.appendChild(el('span', 'kb-pill-tag', fmt(val.情报等级, '初遇传闻')));
        const kbBtn = el('button', 'kb-btn', '查人物志');
        kbBtn.type = 'button'; kbBtn.style.minHeight = '28px'; kbBtn.style.padding = '2px 10px';
        kbBtn.addEventListener('click', () => kb.open('chars', kbBtn, r.key));
        hR.appendChild(kbBtn);
        head.appendChild(hL); head.appendChild(hR);
        card.appendChild(head);

        const g2 = el('div', 'kb-grid-2');
        const left = el('div'); left.style.display = 'grid'; left.style.gap = '8px'; left.style.alignContent = 'start';
        const r1 = el('div'); r1.appendChild(el('strong', '', '对玩家关系：')); r1.appendChild(doc.createTextNode(fmt(val.对玩家关系, '初识观察中')));
        left.appendChild(r1);
        if (present(val.对他人关系)) {
          const r2 = el('div'); r2.appendChild(el('strong', '', '对他人关系：')); r2.appendChild(doc.createTextNode(fmt(val.对他人关系)));
          left.appendChild(r2);
        }
        const voiceTxt = extractVoiceText(val.心声);
        const vq = el('blockquote', 'kb-voice-box');
        vq.appendChild(el('strong', '', '此刻心声：'));
        vq.appendChild(doc.createTextNode(voiceTxt || '本回合未露心迹'));
        left.appendChild(vq);
        if (present(val.备注)) left.appendChild(el('div', 'kb-sub', '备注：' + val.备注));

        const fog = el('div', 'kb-fog-box');
        fog.appendChild(el('strong', '', '战力情报（C1 迷雾，未探明不泄底）'));
        const intel = val.战力情报 && typeof val.战力情报 === 'object' ? val.战力情报 : null;
        if (intel) {
          fog.appendChild(el('div', '', '玄力印象：' + fmt(intel.玄力印象, '未知（?）')));
          fog.appendChild(el('div', '', '已知武装与术式：' + fmt(intel.已知武装与术式, '未知（?）')));
          fog.appendChild(el('div', '', '未暴露底牌：' + fmt(intel.未暴露底牌, '未知（?）')));
        } else {
          fog.appendChild(el('div', '', '尚未交手或探清底细，全部保留「未知（?）」。'));
        }
        g2.appendChild(left); g2.appendChild(fog);
        card.appendChild(g2);
        body.appendChild(card);
      });
    } else {
      body.appendChild(el('div', 'kb-glass-card kb-sub', '暂未收录已接触的关键人物。只有实际碰面或已有明确旧识的角色才会写入此处。'));
    }
    v.appendChild(body);
  }

  /* ─── 渲染分页 4：行迹目标（仅主角自身目标与已发生的蝴蝶效应） ─── */
  function renderGoals(sd) {
    const v = viewEls.goals; v.replaceChildren();
    const body = el('div', 'kb-panel-body');
    const goals = sd.行迹目标 || {};
    const curG = records(goals.进行中);
    const doneG = records(goals.已销账);
    const wp = sd.世界进度 || {};
    const effects = records(wp.已触发蝴蝶效应);

    const tCard = el('section', 'kb-glass-card kb-pitem'); tCard.style.setProperty('--pi', '0');
    tCard.appendChild(el('strong', '', '当前行迹目标与已销账归档'));
    const g2 = el('div', 'kb-grid-2');

    const boxCur = el('div', 'kb-ihud-card');
    boxCur.appendChild(el('strong', '', `进行中（${curG.length}）`));
    if (curG.length) {
      curG.forEach((g) => {
        const val = g.value && typeof g.value === 'object' ? g.value : {};
        const line = [val.来源 ? ('来源：' + val.来源) : '', val.进度 ? ('进度：' + val.进度) : '', val.备注].filter(present).join(' ｜ ');
        boxCur.appendChild(el('div', 'kb-sub', `${g.key}${line ? ' — ' + line : ''}`));
      });
    } else {
      boxCur.appendChild(el('div', 'kb-sub', '当前暂无挂起目标。'));
    }

    const boxDone = el('div', 'kb-ihud-card');
    boxDone.appendChild(el('strong', '', `已销账（${doneG.length}）`));
    if (doneG.length) {
      doneG.forEach((g) => {
        const val = g.value && typeof g.value === 'object' ? g.value : {};
        boxDone.appendChild(el('div', 'kb-sub', `${g.key}（${fmt(val.结果, '已完成')}）${present(val.备注) ? ' — ' + val.备注 : ''}`));
      });
    } else {
      boxDone.appendChild(el('div', 'kb-sub', '暂无已销账目标。'));
    }
    g2.appendChild(boxCur); g2.appendChild(boxDone);
    tCard.appendChild(g2);
    body.appendChild(tCard);

    const bCard = el('section', 'kb-glass-card kb-pitem'); bCard.style.setProperty('--pi', '1');
    bCard.appendChild(el('strong', '', `已触发蝴蝶效应（仅记玩家亲手改写 · ${effects.length} 条）`));
    if (effects.length) {
      effects.forEach((ef) => bCard.appendChild(el('div', 'kb-voice-box', `${ef.key}：${fmt(ef.value)}`)));
    } else {
      bCard.appendChild(el('div', 'kb-sub', '尚未改写第一部既定关键节点。'));
    }
    body.appendChild(bCard);

    const ver = sd._变量版本 || '旧版或残缺快照';
    if (ver !== VERSION) {
      const mCard = el('section', 'kb-glass-card kb-pitem'); mCard.style.setProperty('--pi', '2');
      mCard.appendChild(el('strong', '', `存档版本提示（${ver} → ${VERSION}）`));
      mCard.appendChild(el('div', 'kb-sub', '面板已自动以安全兜底值兼容缺省字段，不会报错；在最新楼层继续对话时会自动按 V1.0.0 规范补齐。'));
      body.appendChild(mCard);
    }
    v.appendChild(body);
  }

  function revealVisible(container) {
    if (!container) return;
    const els = Array.from(container.querySelectorAll('.kb-reveal:not(.is-in)'));
    if (!els.length) return;
    const vh = topWin.innerHeight || 900;
    els.forEach((n) => {
      const r = n.getBoundingClientRect();
      if (r.top < vh + 220 || r.height === 0) n.classList.add('is-in');
    });
  }

  function bindReveals(container) {
    const els = Array.from(container.querySelectorAll('.kb-reveal'));
    const IO = topWin.IntersectionObserver;
    if (!IO || root.getAttribute('data-kb-reduced') === 'true') {
      els.forEach((n) => n.classList.add('is-in'));
      return;
    }
    const io = new IO((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          io.unobserve(en.target);
        }
      });
    }, { root: vp, threshold: 0.02, rootMargin: '120px 0px' });
    els.forEach((n) => io.observe(n));
    revealVisible(container);
  }

  function renderAll() {
    const sd = state.data || {};
    avResetBtn.hidden = !readCustomAvatar();
    renderOverview(sd);
    renderArsenal(sd);
    renderRel(sd);
    renderGoals(sd);
    onScroll();
  }

  avFileInput.addEventListener('change', () => {
    const f = avFileInput.files && avFileInput.files[0];
    if (!f) return;
    if (f.size > 4 * 1024 * 1024) { toast('图片超过 4MB，请压缩后重试', true); return; }
    const reader = new FileReader();
    reader.onload = () => {
      if (saveCustomAvatar(String(reader.result))) {
        renderAll();
        toast('头像已同步更新到顶部封面与中枢视觉');
      } else {
        toast('本地存储空间不足，暂未能保存头像', true);
      }
    };
    reader.readAsDataURL(f);
  });

  function onKeydown(e) {
    if (e.key === 'Escape') {
      setMega(false);
      kb.close();
      close();
    }
  }
  doc.addEventListener('keydown', onKeydown);

  function open(tab = 'overview', payload = null) {
    fetchLiveData(payload);
    if (tab === 'kb') {
      kb.open((payload && payload.cat) || 'chars', (payload && payload.triggerEl) || null, (payload && payload.charId) || null, payload && payload.onPickItem);
      return;
    }
    state.activeTab = TABS.some(([id]) => id === tab) ? tab : 'overview';
    state.dockPinned = state.activeTab !== 'overview';
    highlightTabs(state.activeTab);
    Object.entries(viewEls).forEach(([id, v]) => { v.hidden = id !== state.activeTab; v.classList.remove('is-squash-out', 'is-drop-in'); });
    vp.scrollTop = 0;
    renderAll();
    try {
      if (!shell.open && typeof shell.showModal === 'function') shell.showModal();
    } catch (_) {}
    if (toastEl.parentNode !== shell) shell.appendChild(toastEl);
    shell.classList.add('is-open');
    syncShellRect();
    bindShellSync();
    vp.scrollTop = 0;
    onScroll();
    syncDock(state.dockPinned);
    topWin.requestAnimationFrame(() => {
      syncShellRect();
      const curView = viewEls[state.activeTab];
      if (curView) curView.querySelectorAll('.kb-reveal').forEach((n) => n.classList.add('is-in'));
      onScroll();
    });
    if (shellSyncTimer) topWin.clearTimeout(shellSyncTimer);
    shellSyncTimer = topWin.setTimeout(syncShellRect, 140);
  }

  function close() {
    setMega(false);
    shell.classList.remove('is-open');
    shell.style.removeProperty('display');
    unbindShellSync();
    if (shellSyncTimer) { topWin.clearTimeout(shellSyncTimer); shellSyncTimer = 0; }
    try { if (shell.open && typeof shell.close === 'function') shell.close(); } catch (_) {}
    if (toastEl.parentNode !== root) root.appendChild(toastEl);
  }

  function destroy() {
    state.destroyed = true;
    unbindShellSync();
    if (shellSyncTimer) { topWin.clearTimeout(shellSyncTimer); shellSyncTimer = 0; }
    clearTabTimers();
    topWin.clearTimeout(state.toastTimer);
    doc.removeEventListener('keydown', onKeydown);
    try { if (shell.open && typeof shell.close === 'function') shell.close(); } catch (_) {}
    kb.destroy();
    root.remove();
    if (topWin.__KB_V1_PANEL__ === api) delete topWin.__KB_V1_PANEL__;
  }

  const api = { version: VERSION, open, close, openKb: kb.open, refresh(p) { fetchLiveData(p); renderAll(); }, destroy };
  topWin.__KB_V1_PANEL__ = api;
  return api;
}
