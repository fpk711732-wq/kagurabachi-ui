/**
 * 《神乐钵 · 铸渊录》V1.0.0 卷首导航页模块 (nav.mjs)
 * - 极细无衬线排印 + 冷瓷浅场平滑推入 #07080a 黑曜石暗场长卷
 * - 紧凑吸顶栏自动反色 + Apple 三栏全宽菜单（零嵌套毛玻璃、零滚动条跳动）
 * - 第一部 6 阶段交互时间轴（止于第 112 话《未来》，不剧透第二部）
 * - 6 分片知识库实时计数卡片，点击弹出顶层 <dialog> 资料馆
 */
import { createKbModal, ensureStylesheetInDoc } from './lib/kb-modal.mjs';

const DEFAULT_COUNTS = { chars: 35, blades: 6, sorcery: 18, factions: 7, world: 8, arcs: 14 };

const SIX_STAGES = [
  {
    no: '阶段 1', code: '01_序章与VS双城篇', span: '第 1–18 话',
    scene: '东京暗巷 · 喫茶店「ハル」',
    note: '六平国重遇害三年后，黑市传出妖刀「刳云」与神秘再生少女的风声。东京霓虹之下，黑道、神奈备外围与复仇少年陆续交汇。',
  },
  {
    no: '阶段 2', code: '02_乐座市篇', span: '第 19–44 话',
    scene: '涟家本邸 · 乐座市会场',
    note: '黑市世家涟家筹备年度地下拍卖会，最凶残的封印妖刀「真打」现身压轴席。各方买家、神奈备王牌与异空间「藏」暗流涌动。',
  },
  {
    no: '阶段 3', code: '03_妖刀所有者暗杀篇', span: '第 45–60 话',
    scene: '神奈备本部 · 国狱温泉 · 仙沓寺',
    note: '命灭契约的残酷真相浮出水面，毗灼向幸存的战时妖刀契约者发动全面暗杀。温泉秘汤与古刹山林化作生死护卫战线。',
  },
  {
    no: '阶段 4', code: '04_京都篇', span: '第 61–86 话',
    scene: '古都京都 · 杀戮酒店',
    note: '围绕被封印的记忆与「飞宗」剑豪的决断，多方势力在古都与杀戮酒店展开惨烈混战，局势在刀光与执念中迎来重大转折。',
  },
  {
    no: '阶段 5', code: '05_神奈备本部袭撃篇', span: '第 87–112 话',
    scene: '东京神奈备本部 · 地下防线',
    note: '毗灼主力奇袭神奈备中枢，结界崩裂、各队精锐拼死迎战；沉寂十八年的齐廷战争余烬与「真打」阴影彻底倾覆东京夜空。',
  },
  {
    no: '阶段 6', code: '06_第一部尾声', span: '第 112 话后（止于第一部）',
    scene: '动荡新纪元 · 重铸前夜',
    note: '旧秩序瓦解、妖术界与表世界剧烈震荡的自由沙盒节点。严格停在第 112 话《未来》之后，不含任何第二部剧透。',
  },
];

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function defaultEnterCreator(toastFn) {
  try {
    const win = (window.parent && window.parent !== window) ? window.parent : window;
    const st = win.SillyTavern && win.SillyTavern.getContext ? win.SillyTavern.getContext() : null;
    if (st && st.swipe && typeof st.swipe.right === 'function') {
      st.swipe.right();
      return;
    }
    if (window.parent && window.parent !== window && location.origin && location.origin !== 'null') {
      window.parent.postMessage({ type: 'KB_V1_ENTER_CREATOR' }, location.origin);
    }
    const doc = win.document;
    const ta = doc && doc.getElementById('send_textarea');
    const btn = doc && doc.getElementById('send_but');
    if (ta) {
      if (String(ta.value || '').trim()) {
        toastFn('酒馆输入框已有草稿，未自动覆盖；请先处理或直接向右划开场白进入创角页。', true);
        ta.focus();
        return;
      }
      ta.value = '<start></start>';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
      if (btn) btn.click();
      else ta.focus();
      toastFn('已发送切页信号');
      return;
    }
  } catch (_) {}
  toastFn('当前为预览模式：在酒馆里向右划开场白，或点此直接切到创角向导。');
}

export function mountNav({ container, baseUrl = './', onEnterCreator = null, embedded = false } = {}) {
  if (!container) throw new Error('mountNav requires container');
  const base = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  ensureStylesheetInDoc(base, document);

  const root = el('div', 'kb-v1-root');
  const shell = el('div', embedded ? 'kb-nav-shell is-embedded' : 'kb-nav-shell');
  const vp = el('div', 'kb-nav-vp');
  const toastEl = el('div', 'kb-toast');
  let toastTimer = 0;
  function toast(msg, bad = false) {
    toastEl.textContent = String(msg);
    toastEl.className = 'kb-toast is-show' + (bad ? ' is-bad' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 2800);
  }

  const kb = createKbModal({ baseUrl: base, useTopWindow: true });
  let counts = { ...DEFAULT_COUNTS };
  let megaOpen = false;
  let activeStage = 0;
  let rafId = 0;

  function triggerEnter() {
    if (typeof onEnterCreator === 'function') onEnterCreator();
    else defaultEnterCreator(toast);
  }

  // ── 顶部紧凑栏 + Apple 三栏大菜单 ──
  const topAnchor = el('div', 'kb-top-anchor');
  const navBar = el('header', 'kb-nav-bar');

  const navLeft = el('div', 'kb-nav-left');
  navLeft.appendChild(el('span', 'kb-brand-mark', '渊'));
  const badge = el('span', 'kb-sub', '神乐钵 · 铸渊录（第一部完整版）');
  badge.style.fontWeight = '600';
  navLeft.appendChild(badge);

  const navRight = el('div', 'kb-nav-right');
  const kbBtn = el('button', 'kb-arrow-btn');
  kbBtn.type = 'button';
  kbBtn.setAttribute('aria-expanded', 'false');
  kbBtn.appendChild(el('span', 'kb-accent-dot'));
  kbBtn.appendChild(document.createTextNode('资料馆 '));
  kbBtn.appendChild(el('span', 'kb-chev', '▾'));
  const enterTopBtn = el('button', 'kb-btn is-accent', '开始创角');
  enterTopBtn.type = 'button';
  enterTopBtn.addEventListener('click', triggerEnter);
  navRight.appendChild(kbBtn);
  navRight.appendChild(enterTopBtn);

  navBar.appendChild(navLeft);
  navBar.appendChild(navRight);

  const mega = el('div', 'kb-apple-mega');
  const megaGrid = el('div', 'kb-mega-grid');
  const megaVeil = el('div', 'kb-mega-veil');

  function setMega(open) {
    megaOpen = open;
    mega.classList.toggle('is-open', open);
    megaVeil.classList.toggle('is-open', open);
    kbBtn.setAttribute('aria-expanded', String(open));
  }
  kbBtn.addEventListener('click', () => setMega(!megaOpen));
  megaVeil.addEventListener('click', () => setMega(false));

  function buildMegaMenu() {
    megaGrid.replaceChildren();
    const cols = [
      {
        title: '核心人物与妖刀档案', big: true,
        items: [
          { cat: 'chars', label: '人物志（横向画册）', sub: `${counts.chars} 位 · 滚轮/左滑展开` },
          { cat: 'blades', label: '妖刀图鉴', sub: `${counts.blades} 条 · 含真打与未明余二` },
          { cat: 'sorcery', label: '妖术与剑术', sub: `${counts.sorcery} 条 · 固有术式与流派` },
        ],
      },
      {
        title: '势力、地点与第一部篇章', big: false,
        items: [
          { cat: 'factions', label: '势力与组织', sub: `${counts.factions} 个核心势力` },
          { cat: 'world', label: '地点、雫天石与法则', sub: `${counts.world} 篇设定` },
          { cat: 'arcs', label: '第一部六阶段与大事记', sub: `${counts.arcs} 条（止于 112 话）` },
        ],
      },
      {
        title: '快速直达', big: false,
        items: [
          { action: 'enter', label: '进入原创主角创角向导', sub: '6 阶段开局 + 妖刀 IF 开关' },
          { action: 'scroll-guide', label: '下滑浏览玩法亮点', sub: '写实档位 · C1 情报迷雾' },
        ],
      },
    ];
    cols.forEach((col) => {
      const box = el('div');
      box.appendChild(el('p', 'kb-mega-title', col.title));
      const ul = el('ul', 'kb-mega-list');
      col.items.forEach((it) => {
        const li = el('li');
        const b = el('button', col.big ? 'kb-mega-big' : 'kb-mega-sub');
        b.type = 'button';
        b.appendChild(el('span', '', it.label));
        b.appendChild(el('small', '', it.sub));
        b.addEventListener('click', () => {
          setMega(false);
          if (it.cat) kb.open(it.cat, b);
          else if (it.action === 'enter') triggerEnter();
          else if (it.action === 'scroll-guide') vp.scrollTo({ top: Math.max(1280, vp.clientHeight * 1.5), behavior: 'smooth' });
        });
        li.appendChild(b);
        ul.appendChild(li);
      });
      box.appendChild(ul);
      megaGrid.appendChild(box);
    });
  }
  mega.appendChild(megaGrid);
  topAnchor.appendChild(navBar);
  topAnchor.appendChild(mega);
  vp.appendChild(topAnchor);

  // ── 卷首冷瓷 → 暗场平滑推进赛道 ──
  const scrollTrack = el('section', 'kb-scroll-track');
  const scrollSticky = el('div', 'kb-scroll-sticky');

  const lightImg = el('img', 'kb-hero-bg');
  lightImg.src = base + 'assets/kb_nav_light.jpg';
  lightImg.alt = '';
  lightImg.setAttribute('aria-hidden', 'true');

  const preHero = el('div', 'kb-hero-pre');
  const preInner = el('div', 'kb-hero-pre-inner');
  const kicker = el('div', 'kb-hero-kicker');
  kicker.appendChild(el('span', 'kb-accent-dot'));
  kicker.appendChild(document.createTextNode('神乐钵 · 第一部完整沙盒（第 1–112 话）'));
  preInner.appendChild(kicker);
  preInner.appendChild(el('h1', 'kb-hero-title', '铸渊录'));
  const hairline = el('div', 'kb-hero-hairline');
  hairline.appendChild(el('i'));
  hairline.appendChild(el('span', 'kb-accent-dot'));
  hairline.appendChild(el('i'));
  preInner.appendChild(hairline);
  preInner.appendChild(el('p', 'kb-hero-author', '原创主角视角 · 六阶段防剧透路由 · 全端极简渊录'));
  preHero.appendChild(preInner);

  const cue = el('div', 'kb-hero-cue');
  cue.appendChild(el('span', '', '向下滑动 · 进入暗场导览'));
  cue.appendChild(el('span', 'kb-hero-cue-line'));
  preHero.appendChild(cue);

  const blackVeil = el('div', 'kb-hero-veil');
  const darkImg = el('img', 'kb-hero-dark-bg');
  darkImg.src = base + 'assets/kb_nav_dark.jpg';
  darkImg.alt = '';
  darkImg.setAttribute('aria-hidden', 'true');

  const darkPreface = el('div', 'kb-hero-dark-preface');
  const dpBox = el('div');
  dpBox.appendChild(el('h3', '', '执刃入局，冷眼观渊'));
  dpBox.appendChild(el('p', '', '在霓虹雨夜与妖刀余烬交错的现代东京，以原创剑士或妖术师之身踏入第一部全篇'));
  darkPreface.appendChild(dpBox);

  scrollSticky.appendChild(lightImg);
  scrollSticky.appendChild(preHero);
  scrollSticky.appendChild(blackVeil);
  scrollSticky.appendChild(darkImg);
  scrollSticky.appendChild(darkPreface);
  scrollTrack.appendChild(scrollSticky);

  // ── 暗场正文导览 ──
  const darkBody = el('div', 'kb-dark-body');

  // 一 · 三大设计特点
  const sec1 = el('section', 'kb-dark-sec');
  const k1 = el('div', 'kb-dark-kicker');
  k1.appendChild(el('span', 'kb-accent-dot'));
  k1.appendChild(document.createTextNode('一 · 玩法与界面特点'));
  sec1.appendChild(k1);
  sec1.appendChild(el('h2', 'kb-dark-h', '不蹭原主角光环，也不在开局剧透终局'));
  sec1.appendChild(el('p', 'kb-dark-lead', '你将作为独立的原创角色步入《神乐钵》第一部世界：六平千矿与各方势力按各自立场行动，绝不混淆身份，也不塞满无意义的后台幕后剧透面板。聊天楼层清爽克制，点开即可唤出全屏「渊录·全卷」与远程资料馆。'));
  const g3 = el('div', 'kb-dark-grid-3');
  [
    ['六阶段防剧透自动路由', '从 VS 双城篇到第一部第 112 话尾声任选起点。系统首回合就按你选的篇章精准注入对应阶段设定，低阶段绝不泄露天机或高阶段反转。'],
    ['写实致命感与 C1 迷雾', '摒弃修仙境界与恋爱打分，玄力、体能与伤势采用写实定性档位。未交手人物的底牌与妖术一律保留「未知（?）」，碰面人物每轮都有真实心声。'],
    ['妖刀与命灭契约自由 IF 开关', '默认常规起手，保留妖刀一刀定局的稀缺压迫感；如果你想直接体验原创第八妖刀或替代原著持有者，也能在创角页一键开启并自定是否豁免命灭契约。'],
  ].forEach(([h, p]) => {
    const c = el('article', 'kb-dark-card');
    c.appendChild(el('h4', '', h));
    c.appendChild(el('p', '', p));
    g3.appendChild(c);
  });
  sec1.appendChild(g3);
  darkBody.appendChild(sec1);

  // 二 · 第一部六阶段时间轴
  const sec2 = el('section', 'kb-dark-sec');
  const k2 = el('div', 'kb-dark-kicker');
  k2.appendChild(el('span', 'kb-accent-dot'));
  k2.appendChild(document.createTextNode('二 · 第一部完整六阶段（第 1–112 话）'));
  sec2.appendChild(k2);
  sec2.appendChild(el('h2', 'kb-dark-h', '任选一篇切入，从雨夜暗巷走到旧体制崩塌'));
  const arcRail = el('div', 'kb-arc-rail');
  const arcDetail = el('p', 'kb-dark-lead');
  function renderArcRail() {
    arcRail.replaceChildren();
    SIX_STAGES.forEach((st, idx) => {
      const btn = el('button', idx === activeStage ? 'kb-arc-node is-focus' : 'kb-arc-node');
      btn.type = 'button';
      btn.appendChild(el('span', '', `${st.no} · ${st.span}`));
      btn.appendChild(el('strong', '', st.code.replace(/^0\d_/, '')));
      btn.appendChild(el('span', '', st.scene));
      btn.addEventListener('click', () => { activeStage = idx; renderArcRail(); });
      arcRail.appendChild(btn);
    });
    const cur = SIX_STAGES[activeStage];
    arcDetail.textContent = `${cur.code}（${cur.span} · ${cur.scene}）：${cur.note}`;
  }
  renderArcRail();
  sec2.appendChild(arcRail);
  sec2.appendChild(arcDetail);
  darkBody.appendChild(sec2);

  // 三 · 六分片远程资料馆入口
  const sec3 = el('section', 'kb-dark-sec');
  const k3 = el('div', 'kb-dark-kicker');
  k3.appendChild(el('span', 'kb-accent-dot'));
  k3.appendChild(document.createTextNode('三 · 远程资料馆（点击任一项弹开顶层检索窗）'));
  sec3.appendChild(k3);
  const metricRow = el('div', 'kb-dark-metrics');

  function renderMetrics() {
    metricRow.replaceChildren();
    [
      ['chars', counts.chars, '位核验人物', '翻阅人物志 →'],
      ['blades', counts.blades, '条妖刀档案', '查妖刀图鉴 →'],
      ['sorcery', counts.sorcery, '项妖术剑术', '查术式流派 →'],
      ['factions', counts.factions, '个势力组织', '查各方阵营 →'],
      ['world', counts.world, '篇世界地点', '查世界设定 →'],
      ['arcs', counts.arcs, '条第一部篇章', '查时间脉络 →'],
    ].forEach(([cat, num, lbl, hint]) => {
      const b = el('button', 'kb-dark-metric-btn');
      b.type = 'button';
      b.appendChild(el('span', 'kb-dark-metric-num', num));
      b.appendChild(el('span', 'kb-dark-metric-lbl', lbl));
      b.appendChild(el('span', 'kb-dark-metric-hint', hint));
      b.addEventListener('click', () => kb.open(cat, b));
      metricRow.appendChild(b);
    });
  }
  renderMetrics();
  sec3.appendChild(metricRow);
  darkBody.appendChild(sec3);

  // 四 · 入局 CTA
  const sec4 = el('section', 'kb-dark-sec');
  const outro = el('div', 'kb-dark-outro');
  const outCopy = el('div');
  outCopy.style.display = 'grid';
  outCopy.style.gap = '6px';
  outCopy.appendChild(el('h3', 'kb-dark-h', '准备好了，就去建一张你的角色卡'));
  outCopy.appendChild(el('p', 'kb-dark-lead', '下一步进入创角向导：挑选切入篇章、出身阵营、佩刃与妖术，决定常规起手还是开启妖刀 IF 路线。'));
  const outBtns = el('div');
  outBtns.style.display = 'flex';
  outBtns.style.gap = '10px';
  outBtns.style.flexWrap = 'wrap';
  const kbQuick = el('button', 'kb-btn is-dark-ghost', '先逛人物志');
  kbQuick.type = 'button';
  kbQuick.addEventListener('click', () => kb.open('chars', kbQuick));
  const enterMainBtn = el('button', 'kb-btn is-accent', '进入创角向导 ›');
  enterMainBtn.type = 'button';
  enterMainBtn.addEventListener('click', triggerEnter);
  outBtns.appendChild(kbQuick);
  outBtns.appendChild(enterMainBtn);
  outro.appendChild(outCopy);
  outro.appendChild(outBtns);
  sec4.appendChild(outro);
  darkBody.appendChild(sec4);

  vp.appendChild(scrollTrack);
  vp.appendChild(darkBody);
  vp.appendChild(megaVeil);
  shell.appendChild(vp);
  root.appendChild(shell);
  root.appendChild(toastEl);
  container.replaceChildren(root);

  function updateScroll() {
    rafId = 0;
    const y = vp.scrollTop;
    topAnchor.classList.toggle('is-compact', y > 36);
    const stickyH = scrollSticky.clientHeight || 680;
    const trackSpan = Math.max(460, scrollTrack.offsetHeight - stickyH);
    const p = Math.max(0, Math.min(1, y / trackSpan));
    const preOp = Math.max(0, 1 - p / 0.42);
    preHero.style.opacity = preOp.toFixed(3);
    preHero.style.transform = `translate3d(0, ${(-p * 34).toFixed(1)}px, 0) scale(${(1 + p * 0.09).toFixed(3)})`;
    lightImg.style.opacity = Math.max(0, 1 - Math.max(0, (p - 0.18) / 0.48)).toFixed(3);
    lightImg.style.transform = `scale(${(1 + p * 0.10).toFixed(3)})`;
    const veilOp = Math.max(0, Math.min(1, (p - 0.20) / 0.42));
    blackVeil.style.opacity = veilOp.toFixed(3);
    const darkImgOp = Math.max(0, Math.min(0.88, (p - 0.38) / 0.46));
    darkImg.style.opacity = darkImgOp.toFixed(3);
    darkImg.style.transform = `scale(${(1.07 - p * 0.07).toFixed(3)})`;
    const prefOp = Math.max(0, Math.min(1, (p - 0.50) / 0.34));
    darkPreface.style.opacity = prefOp.toFixed(3);
    darkPreface.style.transform = `translate3d(0, ${((1 - prefOp) * 24).toFixed(1)}px, 0)`;
    topAnchor.classList.toggle('is-dark-nav', p > 0.42);
  }

  function onScroll() {
    if (!rafId) rafId = requestAnimationFrame(updateScroll);
  }
  vp.addEventListener('scroll', onScroll, { passive: true });

  buildMegaMenu();
  updateScroll();

  (async () => {
    try {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(base + 'config.json', { signal: ctrl.signal, cache: 'force-cache' });
      clearTimeout(tm);
      if (res.ok) {
        const cfg = await res.json();
        if (cfg && cfg.counts) {
          counts = { ...DEFAULT_COUNTS, ...cfg.counts };
          buildMegaMenu();
          renderMetrics();
        }
      }
    } catch (_) {}
  })();

  function onKeydown(e) {
    if (e.key === 'Escape') { setMega(false); kb.close(); }
  }
  document.addEventListener('keydown', onKeydown);

  return {
    openKb: kb.open,
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
      clearTimeout(toastTimer);
      document.removeEventListener('keydown', onKeydown);
      kb.destroy();
      root.remove();
    },
  };
}
