/**
 * 《神乐钵 · 铸渊录》V1.0.0 楼内双模式状态栏模块 (inline-hud.mjs)
 * - 支持两种显示模式一键切换并自动记忆（localStorage: kb-v1:hud-mode）：
 *   1) inline（楼内冷瓷展开卡）：紧跟聊天正文，5 分页（概览 / 刃术 / 器物 / 心声 / 目标）手机窄楼层全显不裁切
 *   2) overlay（极简单行胶囊）：单行速览，一键拉起挂载在顶层视口的 panel.mjs「渊录·全卷」
 * - 零未消毒 innerHTML，严格遵循 9 键写实 MVU 字段，绝不显示任何 NPC 后台策划块
 */
import { createKbModal, resolveTopWindow, ensureStylesheetInDoc } from './lib/kb-modal.mjs';

const MODE_KEY = 'kb-v1:hud-mode';
const MODE_EVENT = 'kb-v1-hud-mode';
const VERSION = '1.0.0';

const SPIRIT_PCT = { '充盈': 100, '稳健': 78, '消耗': 54, '见底': 22, '枯竭': 6 };
const QUICK_ACTIONS = [
  ['查探四周', '我放缓脚步，收敛玄力波动，仔细观察街巷死角与残留的妖术痕迹。'],
  ['调息稳玄', '我寻一处僻静角落调整呼吸，平复玄力波动并检查随身伤口。'],
  ['核对刃器', '我确认腰间刀鞘与随身器物是否妥当，默盘接下来的出刀节奏。'],
  ['推演拔刀', '我在心中拆解出鞘、步法与玄力缠绕的瞬间节奏，寻找破局空当。'],
  ['喫茶店打探', '我不动声色地在东京街头或情报据点旁敲侧击，打听近期各方动静。'],
];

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
    return [voice.内容, voice.正文, voice.心声, voice.想法, voice.未言之语, voice.对玩家].filter(present).join(' · ').trim();
  }
  return String(voice);
}
function isDanger(v) { return /枯竭|见底|力竭|重伤|濒死|折断|受损|过载/.test(String(v || '')); }
function statusPillClass(val) {
  if (isDanger(val) || /敌对/.test(String(val || ''))) return 'kb-pill-tag is-danger';
  if (/已缔约|妖刀|IF豁免|信赖|生死与共/.test(String(val || ''))) return 'kb-pill-tag is-accent';
  if (/无|未|封印|寄存|已解除|放弃|失效/.test(String(val || ''))) return 'kb-pill-tag is-dormant';
  return 'kb-pill-tag';
}

export function mountInlineHud({
  container,
  baseUrl = './',
  data = null,
  messageId = null,
  isLatest = true,
  defaultMode = null,
  onOpenOverlay = null,
} = {}) {
  if (!container) throw new Error('mountInlineHud requires container');
  const base = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  const topWin = resolveTopWindow();
  ensureStylesheetInDoc(base, document);
  ensureStylesheetInDoc(base, topWin.document);

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function readSavedMode() {
    if (defaultMode === 'inline' || defaultMode === 'overlay') return defaultMode;
    try {
      const m = topWin.localStorage.getItem(MODE_KEY);
      if (m === 'inline' || m === 'overlay') return m;
    } catch (_) {}
    return 'inline';
  }
  function saveMode(m) {
    try { topWin.localStorage.setItem(MODE_KEY, m); } catch (_) {}
    try { topWin.dispatchEvent(new topWin.CustomEvent(MODE_EVENT, { detail: m })); } catch (_) {}
  }

  let curData = data || {};
  let curMode = readSavedMode();
  let activeTab = 'overview';
  let toastTimer = 0;

  const root = el('div', 'kb-v1-root');
  const toastEl = el('div', 'kb-toast');
  function toast(msg, bad = false) {
    toastEl.textContent = String(msg);
    toastEl.className = 'kb-toast is-show' + (bad ? ' is-bad' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 2600);
  }

  function sendToHostInput(text) {
    const ta = topWin.document.getElementById('send_textarea');
    if (!ta) { toast('未检测到酒馆输入框，已记录行动'); return; }
    ta.value = (ta.value ? ta.value + '\n' : '') + text;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.focus();
    toast('已填入酒馆输入框');
  }

  async function ensureTopPanel() {
    if (topWin.__KB_V1_PANEL__ && typeof topWin.__KB_V1_PANEL__.open === 'function') {
      return topWin.__KB_V1_PANEL__;
    }
    if (typeof topWin.__KB_V1_LOAD_PANEL__ === 'function') {
      const p = await topWin.__KB_V1_LOAD_PANEL__();
      if (p) return p;
    }
    const mod = await Promise.race([
      import(base + 'panel.mjs'),
      new Promise((_, rej) => setTimeout(() => rej(new Error('panel_timeout')), 8000)),
    ]);
    if (!mod || typeof mod.mountPanel !== 'function') throw new Error('invalid_panel_module');
    return mod.mountPanel({ baseUrl: base, targetWindow: topWin });
  }

  async function openOverlay(tab = 'overview', triggerEl = null, charId = null) {
    if (typeof onOpenOverlay === 'function') {
      onOpenOverlay(tab, { messageId, data: curData, isLatest, triggerEl, charId });
      return;
    }
    try {
      const p = await ensureTopPanel();
      p.open(tab, { messageId, data: curData, isLatest, triggerEl, charId });
    } catch (_) {
      if (tab === 'kb') {
        const fallbackKb = createKbModal({ baseUrl: base, useTopWindow: true });
        fallbackKb.open('chars', triggerEl, charId);
      } else {
        curMode = 'inline';
        saveMode('inline');
        render();
        toast('全屏渊录面板加载超时，已自动退回楼内状态栏。', true);
      }
    }
  }

  // 模式 A：极简 F1 单行轻壳
  function renderCompactShell() {
    const sd = curData || {};
    const wp = sd.世界进度 || {};
    const prof = sd.主角档案 || {};
    const bodySt = sd.身体与玄力 || {};
    const spTier = fmt(bodySt.玄力档位, '充盈');
    const pct = SPIRIT_PCT[spTier] ?? 78;

    const bar = el('div', 'kb-compact-bar');
    const left = el('div');
    left.style.display = 'flex'; left.style.alignItems = 'center'; left.style.gap = '9px'; left.style.minWidth = '0'; left.style.flexWrap = 'wrap';
    left.appendChild(el('span', 'kb-accent-dot'));
    const who = el('strong', '', `${prof.姓名 || '未建档'} · ${prof.出身阵营 || prof.开局模式 || '常规起手'}`);
    who.style.fontSize = '13px';
    left.appendChild(who);
    left.appendChild(el('span', 'kb-sub', `玄力 ${spTier} · ${fmt(bodySt.伤势档位, '完好')}`));

    const meter = el('span');
    meter.title = '玄力档位：' + spTier;
    meter.style.display = 'inline-block'; meter.style.width = '54px'; meter.style.height = '6px';
    meter.style.borderRadius = '99px'; meter.style.background = '#dce2e7'; meter.style.overflow = 'hidden';
    const fill = el('i');
    fill.style.display = 'block'; fill.style.height = '100%'; fill.style.width = pct + '%';
    fill.style.background = isDanger(spTier) ? '#b91c1c' : '#1d4ed8';
    meter.appendChild(fill);
    left.appendChild(meter);
    left.appendChild(el('span', 'kb-sub', [wp.所在地点, wp.时段].filter(present).join('·') || fmt(wp.当前篇章, '—')));

    const right = el('div');
    right.style.display = 'flex'; right.style.alignItems = 'center'; right.style.gap = '6px'; right.style.flexWrap = 'wrap';
    const bKb = el('button', 'kb-btn', '资料馆'); bKb.type = 'button'; bKb.style.minHeight = '30px';
    bKb.addEventListener('click', (e) => openOverlay('kb', e.currentTarget));
    const bSw = el('button', 'kb-btn', '展开楼内栏'); bSw.type = 'button'; bSw.style.minHeight = '30px';
    bSw.addEventListener('click', () => { curMode = 'inline'; saveMode('inline'); render(); });
    const bBig = el('button', 'kb-btn is-accent', '渊录全卷 ⤢'); bBig.type = 'button'; bBig.style.minHeight = '30px';
    bBig.addEventListener('click', (e) => openOverlay('overview', e.currentTarget));
    right.appendChild(bKb); right.appendChild(bSw); right.appendChild(bBig);

    bar.appendChild(left);
    bar.appendChild(right);
    return bar;
  }

  // 模式 B：楼内展开冷瓷状态栏（5 分栏）
  function renderInlineCard() {
    const sd = curData || {};
    const wp = sd.世界进度 || {};
    const prof = sd.主角档案 || {};
    const bodySt = sd.身体与玄力 || {};
    const blade = sd.妖刀契约 || {};
    const armory = sd.刃器与妖术 || {};
    const weapons = records(armory.持有刃器);
    const sorc = armory.固有妖术 || {};
    const moves = records(armory.剑术与招式);
    const items = records(sd.随身器物);
    const rels = records(sd.关键关系);
    const goals = sd.行迹目标 || {};
    const curG = records(goals.进行中);
    const doneG = records(goals.已销账);
    const effects = records(wp.已触发蝴蝶效应);

    const spTier = fmt(bodySt.玄力档位, '充盈');
    const pct = SPIRIT_PCT[spTier] ?? 78;

    const card = el('section', 'kb-ihud');

    // 顶栏
    const head = el('header', 'kb-ihud-head');
    const idBox = el('div', 'kb-ihud-id');
    idBox.appendChild(el('span', 'kb-accent-dot'));
    idBox.appendChild(el('span', 'kb-ihud-name', prof.姓名 || '未建档主角'));
    if (present(prof.化名)) idBox.appendChild(el('span', 'kb-pill-tag', '化名 · ' + prof.化名));
    idBox.appendChild(el('span', 'kb-pill-tag is-accent', prof.开局模式 || '常规起手'));
    if (present(wp.当前篇章)) idBox.appendChild(el('span', 'kb-sub', wp.当前篇章));

    const acts = el('div', 'kb-ihud-acts');
    const kbB = el('button', 'kb-btn', '资料馆'); kbB.type = 'button'; kbB.style.minHeight = '28px'; kbB.style.padding = '2px 10px';
    kbB.addEventListener('click', (e) => openOverlay('kb', e.currentTarget));
    const swB = el('button', 'kb-btn', '切极简轻壳'); swB.type = 'button'; swB.style.minHeight = '28px'; swB.style.padding = '2px 10px';
    swB.addEventListener('click', () => { curMode = 'overlay'; saveMode('overlay'); render(); });
    const bigB = el('button', 'kb-btn is-accent', '渊录全卷 ⤢'); bigB.type = 'button'; bigB.style.minHeight = '28px'; bigB.style.padding = '2px 11px';
    bigB.addEventListener('click', (e) => openOverlay('overview', e.currentTarget));
    acts.appendChild(kbB); acts.appendChild(swB); acts.appendChild(bigB);
    head.appendChild(idBox); head.appendChild(acts);
    card.appendChild(head);

    // 四格写实遥测条
    const strip = el('div', 'kb-ihud-bar-strip');
    const s1 = el('div', 'kb-ihud-stat');
    s1.appendChild(el('span', '', '玄力与体能'));
    s1.appendChild(el('b', isDanger(spTier) ? 'is-danger' : 'is-accent', `${spTier} · ${fmt(bodySt.体能档位, '正常')}`));
    const m = el('div', 'kb-ihud-meter');
    const mi = el('i', isDanger(spTier) ? 'is-danger' : '');
    mi.style.width = pct + '%'; m.appendChild(mi); s1.appendChild(m);

    const s2 = el('div', 'kb-ihud-stat');
    s2.appendChild(el('span', '', '伤势状态'));
    const wdTxt = fmt(bodySt.伤势档位, '完好');
    s2.appendChild(el('b', isDanger(wdTxt) ? 'is-danger' : '', present(bodySt.伤势明细) && bodySt.伤势明细 !== '无' ? `${wdTxt} · ${bodySt.伤势明细}` : wdTxt));

    const s3 = el('div', 'kb-ihud-stat');
    s3.appendChild(el('span', '', blade.持有妖刀 ? '妖刀契约' : '固有妖术'));
    s3.appendChild(el('b', blade.持有妖刀 ? 'is-accent' : '', blade.持有妖刀
      ? `${fmt(blade.妖刀铭文, '妖刀')}（${fmt(blade.契约状态)}）`
      : (present(sorc.名称) ? `${sorc.名称}（${fmt(sorc.状态, '可用')}）` : '无固有妖术')));

    const s4 = el('div', 'kb-ihud-stat');
    s4.appendChild(el('span', '', '地点 · 资金'));
    s4.appendChild(el('b', '', `${fmt(wp.所在地点, '—')} · ${fmtYen(prof.所持日元)}`));

    strip.appendChild(s1); strip.appendChild(s2); strip.appendChild(s3); strip.appendChild(s4);
    card.appendChild(strip);

    // 5 分页（手机极窄楼层自动切换 2 字短标签，一屏全显）
    const tabs = [
      ['overview', '角色概览', '概览'],
      ['arsenal', `刃器妖术 (${weapons.length + moves.length})`, '刃术'],
      ['items', `随身器物 (${items.length})`, '器物'],
      ['rel', `因缘心声 (${rels.length})`, '心声'],
      ['goals', `行迹目标 (${curG.length})`, '目标'],
    ];
    const tabBar = el('nav', 'kb-ihud-tabs');
    tabs.forEach(([tid, tlbl, tshort]) => {
      const b = el('button', 'kb-ihud-tab' + (tid === activeTab ? ' is-active' : ''));
      b.type = 'button';
      b.appendChild(el('span', 'kb-lbl-full', tlbl));
      b.appendChild(el('span', 'kb-lbl-short', tshort));
      b.addEventListener('click', () => { activeTab = tid; render(); });
      tabBar.appendChild(b);
    });
    card.appendChild(tabBar);

    const body = el('div', 'kb-ihud-body');

    if (activeTab === 'overview') {
      const g2 = el('div', 'kb-ihud-grid-2');
      const c1 = el('div', 'kb-ihud-card');
      c1.appendChild(el('strong', '', '身份与当前场景'));
      c1.appendChild(el('div', 'kb-sub', `阵营与定位：${[prof.出身阵营, prof.身份定位].filter(present).join(' · ') || '—'}`));
      c1.appendChild(el('div', 'kb-sub', `外貌：${fmt(prof.外貌特征, '待补充')}`));
      c1.appendChild(el('div', 'kb-sub', `时间与落点：${[wp.时间日期, wp.时段, wp.所在地点].filter(present).join(' · ') || '—'}`));

      const c2 = el('div', 'kb-ihud-card');
      c2.appendChild(el('strong', '', '玄力与契约摘要'));
      c2.appendChild(el('div', 'kb-sub', `玄力备注：${fmt(bodySt.玄力备注, '运转平稳')}`));
      c2.appendChild(el('div', 'kb-sub', blade.持有妖刀
        ? `妖刀：${fmt(blade.妖刀铭文)} · 真域 ${fmt(blade.真域领悟, '未触及')} · 代价 ${fmt(blade.契约代价, '无')}`
        : `妖刀契约：无（常规起手） ｜ 固有妖术：${present(sorc.名称) ? sorc.名称 + '（' + fmt(sorc.状态) + '）' : '无'}`));
      c2.appendChild(el('div', 'kb-sub', `随身资金：${fmtYen(prof.所持日元)} ｜ 持有刃器 ${weapons.length} 件`));
      g2.appendChild(c1); g2.appendChild(c2);
      body.appendChild(g2);
    } else if (activeTab === 'arsenal') {
      if (blade.持有妖刀 || present(sorc.名称)) {
        const topC = el('div', 'kb-ihud-card');
        if (blade.持有妖刀) {
          topC.appendChild(el('strong', '', `妖刀 · ${fmt(blade.妖刀铭文, '未铭名')}（${fmt(blade.契约状态)}）`));
          topC.appendChild(el('div', 'kb-sub', `意象：${fmt(blade.刀身意象)} ｜ 能力：${fmt(blade.已知能力)} ｜ 真域：${fmt(blade.真域领悟, '未触及')}`));
        }
        if (present(sorc.名称)) {
          topC.appendChild(el('strong', '', `固有妖术 · ${sorc.名称}（${fmt(sorc.状态, '可用')}）`));
          if (present(sorc.概述)) topC.appendChild(el('div', 'kb-sub', sorc.概述));
          if (present(sorc.限制与代价)) topC.appendChild(el('div', 'kb-sub', '限制与代价：' + sorc.限制与代价));
        }
        body.appendChild(topC);
      }
      const g2 = el('div', 'kb-ihud-grid-2');
      weapons.forEach((w) => {
        const val = w.value && typeof w.value === 'object' ? w.value : {};
        const c = el('div', 'kb-ihud-card');
        const h = el('div'); h.style.display = 'flex'; h.style.justifyContent = 'space-between'; h.style.alignItems = 'center'; h.style.gap = '6px';
        h.appendChild(el('strong', '', w.key));
        h.appendChild(el('span', statusPillClass(val.状态 || '佩带'), fmt(val.状态, '佩带')));
        c.appendChild(h);
        c.appendChild(el('div', 'kb-sub', [val.类型, val.说明].filter(present).join(' · ')));
        g2.appendChild(c);
      });
      moves.forEach((mv) => {
        const val = mv.value && typeof mv.value === 'object' ? mv.value : {};
        const c = el('div', 'kb-ihud-card');
        const h = el('div'); h.style.display = 'flex'; h.style.justifyContent = 'space-between'; h.style.alignItems = 'center'; h.style.gap = '6px';
        h.appendChild(el('strong', '', mv.key));
        h.appendChild(el('span', 'kb-pill-tag', fmt(val.掌握度, '熟练')));
        c.appendChild(h);
        c.appendChild(el('div', 'kb-sub', [val.类别, val.消耗 ? ('消耗：' + val.消耗) : ''].filter(present).join(' · ')));
        if (present(val.要诀)) c.appendChild(el('div', 'kb-sub', val.要诀));
        const useB = el('button', 'kb-btn is-accent', '施展此招');
        useB.type = 'button'; useB.style.minHeight = '26px'; useB.style.justifySelf = 'start';
        useB.addEventListener('click', () => sendToHostInput(`我凝聚玄力，顺势使出「${mv.key}」——${val.要诀 || '直取破绽'}。`));
        c.appendChild(useB);
        g2.appendChild(c);
      });
      if (!weapons.length && !moves.length) g2.appendChild(el('div', 'kb-sub', '当前暂无登记刃器或招式。'));
      body.appendChild(g2);
    } else if (activeTab === 'items') {
      const g2 = el('div', 'kb-ihud-grid-2');
      if (items.length) {
        items.forEach((it) => {
          const val = it.value && typeof it.value === 'object' ? it.value : {};
          const c = el('div', 'kb-ihud-card');
          const h = el('div'); h.style.display = 'flex'; h.style.justifyContent = 'space-between'; h.style.alignItems = 'center'; h.style.gap = '6px';
          h.appendChild(el('strong', '', `${it.key} ×${val.数量 ?? 1}`));
          h.appendChild(el('span', 'kb-pill-tag', fmt(val.类别, '杂物')));
          c.appendChild(h);
          if (present(val.说明)) c.appendChild(el('div', 'kb-sub', val.说明));
          g2.appendChild(c);
        });
      } else {
        g2.appendChild(el('div', 'kb-sub', '当前随身暂无登记器物。'));
      }
      body.appendChild(g2);
    } else if (activeTab === 'rel') {
      if (rels.length) {
        rels.forEach((r) => {
          const val = r.value && typeof r.value === 'object' ? r.value : {};
          const c = el('div', 'kb-ihud-card');
          const top = el('div'); top.style.display = 'flex'; top.style.justifyContent = 'space-between'; top.style.alignItems = 'center'; top.style.flexWrap = 'wrap'; top.style.gap = '6px';
          top.appendChild(el('strong', '', `${r.key}${present(val.身份印象) ? ' · ' + val.身份印象 : ''}`));
          const right = el('div'); right.style.display = 'flex'; right.style.gap = '6px'; right.style.alignItems = 'center';
          if (present(val.对玩家态度)) right.appendChild(el('span', statusPillClass(val.对玩家态度), val.对玩家态度));
          const kbChar = el('button', 'kb-btn', '查人物志'); kbChar.type = 'button'; kbChar.style.minHeight = '24px'; kbChar.style.padding = '1px 9px'; kbChar.style.fontSize = '11px';
          kbChar.addEventListener('click', (e) => openOverlay('kb', e.currentTarget, r.key));
          right.appendChild(kbChar);
          top.appendChild(right);
          c.appendChild(top);
          c.appendChild(el('div', 'kb-sub', `对玩家：${fmt(val.对玩家关系, '初识')}${present(val.对他人关系) ? ' ｜ 对他人：' + val.对他人关系 : ''}`));
          const voice = extractVoiceText(val.心声);
          if (voice) c.appendChild(el('div', 'kb-voice-box', '心声：' + voice));
          const intel = val.战力情报 && typeof val.战力情报 === 'object' ? val.战力情报 : null;
          if (intel) {
            c.appendChild(el('div', 'kb-fog-box', `战力情报：玄力 ${fmt(intel.玄力印象, '未知（?）')} ｜ 已知武装术式：${fmt(intel.已知武装与术式, '未知（?）')} ｜ 未暴露底牌：${fmt(intel.未暴露底牌, '未知（?）')}`));
          }
          body.appendChild(c);
        });
      } else {
        body.appendChild(el('div', 'kb-sub', '暂无已接触的关键人物。'));
      }
    } else if (activeTab === 'goals') {
      const g2 = el('div', 'kb-ihud-grid-2');
      const c1 = el('div', 'kb-ihud-card');
      c1.appendChild(el('strong', '', `进行中目标 (${curG.length})`));
      if (curG.length) {
        curG.forEach((g) => {
          const val = g.value && typeof g.value === 'object' ? g.value : {};
          c1.appendChild(el('div', 'kb-sub', `${g.key}：${[val.进度, val.备注].filter(present).join(' · ') || '推进中'}`));
        });
      } else {
        c1.appendChild(el('div', 'kb-sub', '暂无挂起目标'));
      }
      const c2 = el('div', 'kb-ihud-card');
      c2.appendChild(el('strong', '', `已触发蝴蝶效应 (${effects.length}) & 已销账 (${doneG.length})`));
      if (effects.length) {
        effects.forEach((ef) => c2.appendChild(el('div', 'kb-sub', `${ef.key}：${fmt(ef.value)}`)));
      } else if (doneG.length) {
        doneG.forEach((g) => c2.appendChild(el('div', 'kb-sub', `${g.key}（${fmt(g.value && g.value.结果, '已完成')}）`)));
      } else {
        c2.appendChild(el('div', 'kb-sub', '暂无已改写节点或归档目标'));
      }
      g2.appendChild(c1); g2.appendChild(c2);
      body.appendChild(g2);
    }

    card.appendChild(body);

    const foot = el('footer', 'kb-ihud-foot');
    const qRow = el('div', 'kb-quick-strip');
    QUICK_ACTIONS.forEach(([lbl, txt]) => {
      const b = el('button', 'kb-btn', lbl);
      b.type = 'button'; b.style.minHeight = '28px'; b.style.padding = '2px 10px';
      b.addEventListener('click', () => sendToHostInput(txt));
      qRow.appendChild(b);
    });
    foot.appendChild(qRow);
    foot.appendChild(el('span', 'kb-sub', isLatest ? `V${VERSION} 实时楼层` : '历史快照'));
    card.appendChild(foot);
    return card;
  }

  function render() {
    root.replaceChildren(curMode === 'overlay' ? renderCompactShell() : renderInlineCard(), toastEl);
  }

  function onExternalModeChange(ev) {
    const next = ev && ev.detail;
    if ((next === 'inline' || next === 'overlay') && next !== curMode) {
      curMode = next;
      render();
    }
  }
  topWin.addEventListener(MODE_EVENT, onExternalModeChange);

  container.replaceChildren(root);
  render();

  return {
    update(nextData, meta = {}) {
      curData = nextData || {};
      if (meta.messageId !== undefined) messageId = meta.messageId;
      if (meta.isLatest !== undefined) isLatest = meta.isLatest;
      render();
    },
    setMode(m) {
      if (m === 'inline' || m === 'overlay') { curMode = m; saveMode(m); render(); }
    },
    destroy() {
      clearTimeout(toastTimer);
      topWin.removeEventListener(MODE_EVENT, onExternalModeChange);
      root.remove();
    },
  };
}
