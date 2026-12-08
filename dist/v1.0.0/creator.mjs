/**
 * 《神乐钵 · 铸渊录》V1.0.0 原创主角创角向导 (creator.mjs)
 * - 100% 原创主角沙盒，严格区分六平千矿（独立 NPC）
 * - 第一部 6 阶段精准切入（<填卡> 直接输出 阶段编号 / 当前篇章，供 EJS 首回合预读防剧透）
 * - 支持阵营预设一键填充 + 妖刀与命灭契约自由 IF 开关（常规起手 / IF·原创第八妖刀 / IF·替代原著持有者）
 * - 零未消毒 innerHTML，安全写入 #send_textarea（绝不覆盖玩家已有草稿）
 */
import { createKbModal, resolveTopWindow, ensureStylesheetInDoc } from './lib/kb-modal.mjs';

const STAGES = [
  { num: 1, code: '01_序章与VS双城篇', span: '第 1–18 话', date: '九月下旬 · 雨夜', location: '东京都市暗巷 / 喫茶店「ハル」外街', note: '黑市传出妖刀「刳云」与再生少女的风声。' },
  { num: 2, code: '02_乐座市篇', span: '第 19–44 话', date: '十一月初 · 拍卖前夕', location: '东京地下会场外围 / 涟家势力圈', note: '涟家地下拍卖会「乐座市」开幕在即，「真打」传闻震动黑市。' },
  { num: 3, code: '03_妖刀所有者暗杀篇', span: '第 45–60 话', date: '十一月中旬 · 深秋', location: '东京神奈备外围 / 富山国狱温泉道中', note: '毗灼向幸存战时妖刀契约者全面发难，护卫战线拉响警报。' },
  { num: 4, code: '04_京都篇', span: '第 61–86 话', date: '十一月下旬 · 古都寒夜', location: '京都河原町 / 京都杀戮酒店周边', note: '围绕记忆封印与座村清市的决断，古都暗流涌动。' },
  { num: 5, code: '05_神奈备本部袭撃篇', span: '第 87–112 话', date: '十二月初 · 本部戒严夜', location: '东京神奈备本部地上/地下防线', note: '毗灼主力奇袭神奈备本部，结界告危，决战爆发。' },
  { num: 6, code: '06_第一部尾声', span: '第 112 话后（止于第一部）', date: '新纪元第四日 · 阴云', location: '动荡中的东京街区', note: '旧体制崩塌，剑圣宣战，各方秩序重排（不含第二部剧透）。' },
];

const FACTION_PRESETS = [
  {
    id: 'kamunabi', label: '神奈备队士',
    faction: '神奈备', identity: '外围机动妖术师 / 见习剑士',
    sorceryName: '铁砂缠流', sorceryDesc: '以玄力牵引微粒铁砂附着刀背或掌缘，辅助防御与短距牵制。', sorceryLimit: '强风或大雨环境下散逸加快，连续催动易耗玄力。',
    weapons: [{ name: '神奈备制式打刀', type: '真刀', note: '配发玄力传导钢刃，适合常规实战' }],
    moves: [{ name: '居合·断流', cat: '剑术流派', mastery: '熟练' }],
    yen: '180000',
  },
  {
    id: 'hishaku', label: '毗灼外围雇员',
    faction: '毗灼外围雇佣', identity: '拿钱办事的地下清道夫',
    sorceryName: '影针缚', sorceryDesc: '将玄力凝为细针钉入目标脚下影子，制造短暂失衡或减速。', sorceryLimit: '无光暗室失效，面对妖刀级爆发难以完全锁死。',
    weapons: [{ name: '黑漆胁差', type: '短刀', note: '藏于大衣内衬，近身突袭用' }],
    moves: [{ name: '暗巷突刺', cat: '体术暗器', mastery: '熟练' }],
    yen: '350000',
  },
  {
    id: 'sazanami', label: '涟家旁支',
    faction: '涟家旁支', identity: '边缘护卫 / 见习鉴宝人',
    sorceryName: '弱化威葬', sorceryDesc: '短距离放出定向玄力冲击波，用于破防或逼退贴身敌人。', sorceryLimit: '威力远逊本家「涛」主力，连续释放会震伤手腕。',
    weapons: [{ name: '家传直刃短刀', type: '短刀', note: '刻有涟家次脉纹样' }],
    moves: [{ name: '威葬借劲步', cat: '妖术应用', mastery: '初窥' }],
    yen: '240000',
  },
  {
    id: 'smith', label: '民间刀匠与剑士',
    faction: '民间刀匠 / 剑道馆出身', identity: '游历试刀人',
    sorceryName: '', sorceryDesc: '', sorceryLimit: '',
    weapons: [{ name: '自锻无铭打刀', type: '真刀', note: '重心偏前，耐高强度玄力缠绕' }],
    moves: [{ name: '白契流基础拔刀', cat: '剑术流派', mastery: '熟练' }],
    yen: '120000',
  },
  {
    id: 'broker', label: '东京情报散人',
    faction: '无所属（东京地下情报圈）', identity: '自由委托人与消息贩子',
    sorceryName: '残响听声', sorceryDesc: '触碰物件或墙面即可捕捉半小时内残留的脚步与玄力波动方向。', sorceryLimit: '无直接杀伤力，高强度玄力残留会引起头晕。',
    weapons: [{ name: '折叠防身短刃', type: '常规兵器', note: '方便通过常规检查' }],
    moves: [{ name: '脱身烟步', cat: '体术暗器', mastery: '熟练' }],
    yen: '260000',
  },
  {
    id: 'custom', label: '完全自由空白',
    faction: '', identity: '',
    sorceryName: '', sorceryDesc: '', sorceryLimit: '',
    weapons: [], moves: [], yen: '-1',
  },
];

const START_MODES = [
  ['常规起手', '无开局妖刀，以普通佩刃、剑术与固有妖术起步，原汁原味体验妖刀的压迫感。'],
  ['IF·原创第八妖刀', '自设一把原创妖刀（铭文、意象与最多三项能力），默认遵守命灭契约封印固有妖术。'],
  ['IF·替代原著持有者', '以原创角色身份替代某位战时妖刀持有者位置，不变成原角色本人，自由演化蝴蝶效应。'],
];

const REPLACE_TARGETS = [
  { label: '替代 巳坂伊武基 / 双城严一 —— 妖刀·刳云（雷暴水流）', target: '刳云原持有者（巳坂伊武基 / 双城严一位置）', blade: '刳云', motif: '黑龙、雷云、暴雨与冰霜', powers: '鸣（雷击）、降（水流浓雾）、结（冰霜冻结）' },
  { label: '替代 漆羽洋儿 —— 妖刀·酌摇（幻惑操控）', target: '漆羽洋儿（酌摇契约位置）', blade: '酌摇', motif: '双无脸花魁 / 艺妓', powers: '宴（感官幻觉）、遊（隔空操控物体）、第三能力待探索' },
  { label: '替代 座村清市 —— 妖刀·飞宗（瞬移感知再生）', target: '座村清市（飞宗契约位置）', blade: '飞宗', motif: '黑羽乌鸦与燃火朱雀', powers: '鸦（黑羽瞬移）、枭（广域感知）、朱雀（慈悲之炎再生）' },
  { label: '替代 瓜田すば琉 —— 未明战时妖刀（玩家自设铭文能力）', target: '瓜田すば琉（未明战时妖刀之一）', blade: '', motif: '', powers: '' },
  { label: '替代 女性原所有者 —— 未明战时妖刀（玩家自设铭文能力）', target: '女性原所有者（未明战时妖刀之二）', blade: '', motif: '', powers: '' },
];

const WEAPON_TYPES = ['真刀', '短刀', '常规兵器', '未安定雫天石器', '妖刀'];
const MOVE_CATS = ['剑术流派', '妖术应用', '体术暗器', '妖刀奥义'];

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}
function svgEl(tag, attrs = {}) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}
function cleanLine(v) { return String(v ?? '').replace(/\r?\n+/g, ' ').trim(); }

function defaultSubmitFillCard(text, toastFn) {
  const topWin = resolveTopWindow();
  try {
    if (window.parent && window.parent !== window && location.origin && location.origin !== 'null') {
      window.parent.postMessage({ type: 'KB_V1_FILLCARD_SUBMIT', text }, location.origin);
    }
    const doc = topWin.document;
    const ta = doc && doc.getElementById('send_textarea');
    const btn = doc && doc.getElementById('send_but');
    if (ta) {
      if (String(ta.value || '').trim()) {
        toastFn('酒馆输入框已有内容，未自动覆盖；请先处理或直接复制下方 <填卡> 报文。', true);
        return false;
      }
      ta.value = text;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
      if (btn) btn.click();
      else ta.focus();
      toastFn('已发送 <填卡> 原创角色档案，即将按所选阶段开局！');
      return true;
    }
  } catch (_) {}
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text);
      toastFn('已复制 <填卡> 报文到剪贴板（独立预览模式）');
      return true;
    }
  } catch (_) {}
  toastFn('已生成 <填卡> 报文，可在下方预览框手动复制。');
  return false;
}

export function mountCreator({ container, baseUrl = './', onSubmitFillCard = null, onBackToNav = null, embedded = false, skipIntro = false } = {}) {
  if (!container) throw new Error('mountCreator requires container');
  const base = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  ensureStylesheetInDoc(base, document);

  const root = el('div', 'kb-v1-root');
  const stageEl = el('div', embedded ? 'kb-cr-stage is-embedded' : 'kb-cr-stage');
  const toastEl = el('div', 'kb-toast');
  let toastTimer = 0;
  function toast(msg, bad = false) {
    toastEl.textContent = String(msg);
    toastEl.className = 'kb-toast is-show' + (bad ? ' is-bad' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 3200);
  }

  let introTimers = [];
  let previewOpen = false;
  let megaOpen = false;

  const form = {
    stageNum: 1,
    startMode: '常规起手',
    name: '黑川彻',
    alias: '',
    genderAge: '男 · 22 岁',
    faction: '神奈备',
    identity: '外围机动妖术师 / 见习剑士',
    appearance: '短黑发，深灰风衣，左腕缠防磨护带，眼神冷静克制',
    location: STAGES[0].location,
    yen: '180000',
    sorceryName: '铁砂缠流',
    sorceryDesc: '以玄力牵引微粒铁砂附着刀背或掌缘，辅助防御与短距牵制。',
    sorceryLimit: '强风或大雨环境下散逸加快，连续催动易耗玄力。',
    // IF 妖刀项
    replaceIdx: 0,
    bladeName: '霜渡',
    bladeMotif: '银色寒鲤与细雪波纹',
    bladePowers: '1. 寒溯（斩出凝霜刀气） 2. 镜映（借冰雾折射错位身形） 3. 封潮（短暂迟滞范围内玄力流动）',
    bladeContractExempt: false,
    weapons: [{ name: '神奈备制式打刀', type: '真刀', note: '配发玄力传导钢刃' }],
    moves: [{ name: '居合·断流', cat: '剑术流派', mastery: '熟练' }],
    goal: '核查东京黑市关于妖刀与可疑妖术师的最新线索',
    landing: '',
  };

  function handleKbPick(cat, item) {
    const title = cleanLine(item.t);
    if (!title) return;
    if (cat === 'factions') {
      form.faction = title;
      syncAllUI();
      toast(`已将出身阵营设为：${title}`);
      return;
    }
    if (cat === 'sorcery') {
      if (form.startMode !== '常规起手' && !form.bladeContractExempt) {
        form.moves.push({ name: title, cat: '剑术流派', mastery: '熟练' });
        renderLists(); refreshPreview();
        toast(`已将「${title}」加入剑术与招式`);
      } else {
        form.sorceryName = title;
        form.sorceryDesc = cleanLine(item.b).slice(0, 88);
        syncAllUI();
        toast(`已参考填入妖术：${title}`);
      }
    }
  }

  const kb = createKbModal({ baseUrl: base, useTopWindow: true, onPickItem: handleKbPick });

  function getStageObj() {
    return STAGES.find((s) => s.num === Number(form.stageNum)) || STAGES[0];
  }

  function applyPreset(presetId) {
    const p = FACTION_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    form.faction = p.faction;
    form.identity = p.identity;
    form.sorceryName = p.sorceryName;
    form.sorceryDesc = p.sorceryDesc;
    form.sorceryLimit = p.sorceryLimit;
    form.weapons = p.weapons.map((w) => ({ ...w }));
    form.moves = p.moves.map((m) => ({ ...m }));
    form.yen = p.yen;
    syncAllUI();
    toast(`已套用「${p.label}」开局预设，可继续自由微调`);
  }

  function buildFillCardText() {
    const st = getStageObj();
    const lines = [];
    const add = (k, v) => { const t = cleanLine(v); if (t) lines.push('  ' + k + '：' + t); };
    const isIfBlade = form.startMode !== '常规起手';
    const rep = REPLACE_TARGETS[form.replaceIdx] || REPLACE_TARGETS[0];

    lines.push('<填卡>');
    lines.push('【原创主角入局档案｜' + (cleanLine(form.name) || '无名剑士') + '】');
    lines.push('世界进度：');
    add('阶段编号', String(st.num));
    add('当前篇章', st.code);
    add('时间日期', st.date);
    add('所在地点', form.location || st.location);
    lines.push('主角档案：');
    add('姓名', form.name);
    add('化名', form.alias);
    add('性别与年龄', form.genderAge);
    add('出身阵营', form.faction || '无所属散人');
    add('身份定位', form.identity || '自由行动者');
    add('外貌特征', form.appearance);
    add('开局模式', form.startMode);
    if (form.startMode === 'IF·替代原著持有者') add('替代对象', rep.target);
    add('所持日元', cleanLine(form.yen) || '-1');

    lines.push('妖刀契约：');
    if (!isIfBlade) {
      add('持有妖刀', '否（常规起手，严守妖刀稀缺规则）');
      add('契约状态', '无契约');
    } else {
      const bName = form.startMode === 'IF·替代原著持有者' ? (cleanLine(form.bladeName) || rep.blade || '玩家自设战时妖刀') : (cleanLine(form.bladeName) || '原创第八妖刀');
      const bMotif = form.startMode === 'IF·替代原著持有者' ? (cleanLine(form.bladeMotif) || rep.motif) : cleanLine(form.bladeMotif);
      const bPow = form.startMode === 'IF·替代原著持有者' ? (cleanLine(form.bladePowers) || rep.powers) : cleanLine(form.bladePowers);
      add('持有妖刀', '是');
      add('契约状态', '已缔约');
      add('妖刀铭文', bName);
      add('刀身意象', bMotif);
      add('已知能力', bPow);
      add('真域领悟', '未触及');
      add('契约代价', form.bladeContractExempt ? 'IF 豁免：缔约后保留原有固有妖术' : '遵守命灭契约：已丧失原有固有妖术');
    }

    lines.push('固有妖术：');
    if (cleanLine(form.sorceryName)) {
      const sorcStatus = isIfBlade ? (form.bladeContractExempt ? 'IF豁免可用' : '因命灭契约封印') : '可用';
      add('名称', form.sorceryName);
      add('状态', sorcStatus);
      add('概述', form.sorceryDesc);
      add('限制与代价', form.sorceryLimit);
    } else {
      add('状态', '无（纯剑术/体术起手）');
    }

    if (form.weapons.length) {
      lines.push('持有刃器：');
      form.weapons.forEach((w) => {
        lines.push('  — ' + [w.name, w.type || '真刀', '佩带', w.note].map(cleanLine).filter(Boolean).join('｜'));
      });
    }
    if (form.moves.length) {
      lines.push('剑术与招式：');
      form.moves.forEach((m) => {
        lines.push('  — ' + [m.name, m.cat || '剑术流派', m.mastery || '熟练'].map(cleanLine).filter(Boolean).join('｜'));
      });
    }
    lines.push('行迹目标：');
    add('初始目标', form.goal);
    add('开局补充', form.landing);
    lines.push('</填卡>');
    return lines.join('\n');
  }

  // ── 第 1 幕：三段平滑动效落款 ──
  const sigStage = el('div', 'kb-sig-stage');
  const sigInner = el('div', 'kb-sig-inner');
  const sigSvg = svgEl('svg', { class: 'kb-sig-svg', viewBox: '0 0 320 124', 'aria-hidden': 'true' });
  const sigStroke = svgEl('path', {
    class: 'kb-sig-stroke',
    d: 'M34,76 C56,34 86,32 104,64 C122,94 150,90 172,50 C190,20 214,32 226,64 C238,90 264,80 284,48',
  });
  const sigDot = svgEl('circle', { class: 'kb-sig-accent', cx: '294', cy: '44', r: '5.5' });
  sigSvg.appendChild(sigStroke);
  sigSvg.appendChild(sigDot);
  const sigLbl = el('div', 'kb-sig-label', '铸渊初开 · 执刃入局');
  sigInner.appendChild(sigSvg);
  sigInner.appendChild(sigLbl);
  sigStage.appendChild(sigInner);

  const skipBtn = el('button', 'kb-btn kb-cr-skip', '跳过动画');
  skipBtn.type = 'button';

  // ── 第 2 幕：冷瓷幕布与创角表单 ──
  const curtain = el('div', 'kb-cr-curtain');
  curtain.style.backgroundImage = `url('${base}assets/kb_creator_bg.jpg')`;

  const topAnchor = el('div', 'kb-top-anchor');
  const navBar = el('header', 'kb-nav-bar');
  const navLeft = el('div', 'kb-nav-left');
  navLeft.appendChild(el('span', 'kb-brand-mark', '渊'));
  const navTitle = el('span', 'kb-sub', '神乐钵 · 原创主角创角向导');
  navTitle.style.fontWeight = '600';
  navLeft.appendChild(navTitle);

  const navRight = el('div', 'kb-nav-right');
  const kbBtn = el('button', 'kb-arrow-btn');
  kbBtn.type = 'button';
  kbBtn.setAttribute('aria-expanded', 'false');
  kbBtn.appendChild(el('span', 'kb-accent-dot'));
  kbBtn.appendChild(document.createTextNode('查资料馆 '));
  kbBtn.appendChild(el('span', 'kb-chev', '▾'));
  const replayBtn = el('button', 'kb-btn', '重播入场');
  replayBtn.type = 'button';
  navRight.appendChild(kbBtn);
  navRight.appendChild(replayBtn);
  if (typeof onBackToNav === 'function') {
    const backBtn = el('button', 'kb-btn', '返回卷首');
    backBtn.type = 'button';
    backBtn.addEventListener('click', onBackToNav);
    navRight.appendChild(backBtn);
  }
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

  [
    { title: '创角速查（点击可直接参考填入）', big: true, items: [['factions', '势力组织', '7 个核心势力 · 一键设出身'], ['sorcery', '妖术与剑术', '18 项设定 · 参考术式与流派'], ['blades', '妖刀图鉴', '6 条 · 核对原著妖刀']] },
    { title: '人物与篇章防剧透核对', big: false, items: [['chars', '人物志', '35 位第一部核心人物'], ['world', '地点与法则', '雫天石 / 命灭契约 / 真域'], ['arcs', '第一部六阶段', '确认切入时间点']] },
  ].forEach((col) => {
    const box = el('div');
    box.appendChild(el('p', 'kb-mega-title', col.title));
    const ul = el('ul', 'kb-mega-list');
    col.items.forEach(([cat, label, sub]) => {
      const li = el('li');
      const b = el('button', col.big ? 'kb-mega-big' : 'kb-mega-sub');
      b.type = 'button';
      b.appendChild(el('span', '', label));
      b.appendChild(el('small', '', sub));
      b.addEventListener('click', () => { setMega(false); kb.open(cat, b); });
      li.appendChild(b);
      ul.appendChild(li);
    });
    box.appendChild(ul);
    megaGrid.appendChild(box);
  });
  mega.appendChild(megaGrid);
  topAnchor.appendChild(navBar);
  topAnchor.appendChild(mega);
  curtain.appendChild(topAnchor);
  curtain.appendChild(megaVeil);

  // ── 双栏主体 ──
  const scrollWrap = el('div', 'kb-cr-scroll');
  const grid = el('div', 'kb-cr-grid');

  // 左栏：预设、阶段、基础档案、妖刀 IF 开关
  const leftCol = el('div'); leftCol.style.display = 'grid'; leftCol.style.gap = '14px';

  const heroBox = el('div', 'kb-seq-el'); heroBox.dataset.seq = '1';
  const heroTitle = el('h1', '', '创建你的原创角色');
  heroTitle.style.margin = '0 0 6px'; heroTitle.style.fontSize = '25px'; heroTitle.style.fontWeight = '700';
  const heroDesc = el('p', 'kb-sub', '你是独立踏入《神乐钵》第一部的原创角色，六平千矿将作为独立 NPC 行动。先挑一个阵营预设快速起步，也可以逐项改写。');
  heroDesc.style.margin = '0'; heroDesc.style.fontSize = '12.5px';
  heroBox.appendChild(heroTitle);
  heroBox.appendChild(heroDesc);

  const presetStrip = el('div', 'kb-cr-chip-list');
  presetStrip.style.marginTop = '10px';
  FACTION_PRESETS.forEach((p) => {
    const b = el('button', 'kb-btn', p.label);
    b.type = 'button'; b.style.minHeight = '28px'; b.style.padding = '2px 11px';
    b.addEventListener('click', () => applyPreset(p.id));
    presetStrip.appendChild(b);
  });
  heroBox.appendChild(presetStrip);
  leftCol.appendChild(heroBox);

  const formCard = el('section', 'kb-glass-card kb-seq-el'); formCard.dataset.seq = '2';
  const fGrid = el('div', 'kb-cr-form-grid');
  const inputs = {};

  function populateSelect(sel, options) {
    sel.replaceChildren();
    options.forEach((opt) => {
      const o = document.createElement('option');
      o.value = typeof opt === 'string' ? opt : String(opt.value);
      o.textContent = typeof opt === 'string' ? opt : opt.label;
      sel.appendChild(o);
    });
  }

  function addField(parentGrid, key, label, { type = 'text', options = null, full = false, required = false, placeholder = '' } = {}) {
    const wrap = el('label', full ? 'kb-cr-field is-full' : 'kb-cr-field');
    const lbl = el('span', 'kb-cr-label');
    lbl.appendChild(document.createTextNode(label));
    if (required) lbl.appendChild(el('em', '', '*'));
    wrap.appendChild(lbl);
    let ctrl;
    if (type === 'select') {
      ctrl = el('select', 'kb-cr-select');
      populateSelect(ctrl, options);
      ctrl.addEventListener('change', () => {
        if (key === 'stageNum') {
          form.stageNum = Number(ctrl.value);
          form.location = getStageObj().location;
          syncAllUI();
        } else if (key === 'replaceIdx') {
          form.replaceIdx = Number(ctrl.value);
          const rep = REPLACE_TARGETS[form.replaceIdx];
          if (rep) {
            form.bladeName = rep.blade;
            form.bladeMotif = rep.motif;
            form.bladePowers = rep.powers;
          }
          syncAllUI();
        } else {
          form[key] = ctrl.value;
          refreshPreview();
        }
      });
    } else if (type === 'textarea') {
      ctrl = el('textarea', 'kb-cr-textarea');
      ctrl.placeholder = placeholder;
      ctrl.addEventListener('input', () => { form[key] = ctrl.value; refreshPreview(); });
    } else {
      ctrl = el('input', 'kb-cr-input-rect');
      ctrl.type = 'text';
      ctrl.placeholder = placeholder;
      ctrl.addEventListener('input', () => { form[key] = ctrl.value; refreshPreview(); });
    }
    inputs[key] = ctrl;
    wrap.appendChild(ctrl);
    parentGrid.appendChild(wrap);
    return wrap;
  }

  addField(fGrid, 'stageNum', '第一部切入阶段（自动防剧透分流）', {
    type: 'select', full: true, required: true,
    options: STAGES.map((s) => ({ value: s.num, label: `阶段 ${s.num} · ${s.code.replace(/^0\d_/, '')}（${s.span}）` })),
  });
  addField(fGrid, 'name', '主角姓名（严禁取名六平千矿）', { required: true, placeholder: '例如：黑川彻 / 雾岛朔' });
  addField(fGrid, 'alias', '化名 / 外号（选填）', { placeholder: '潜伏或地下圈代号' });
  addField(fGrid, 'genderAge', '性别与年龄', { placeholder: '例如：男 · 22 岁' });
  addField(fGrid, 'yen', '初始资金（日元，填 -1 表示待定）', { placeholder: '如：180000' });
  addField(fGrid, 'faction', '出身阵营', { placeholder: '神奈备 / 毗灼外围 / 涟家旁支 / 散人…' });
  addField(fGrid, 'identity', '当前身份定位', { placeholder: '如：外围机动队士 / 试刀人' });
  addField(fGrid, 'location', '开局落脚地点', { full: true, placeholder: '会自动跟随所选篇章给出推荐落点' });
  addField(fGrid, 'appearance', '外貌特征', { full: true, placeholder: '发型、衣着、伤疤、配饰等能被旁人观察到的外观' });
  formCard.appendChild(fGrid);

  // ── 妖刀与命灭契约自由 IF 开关区 ──
  const ifBox = el('div', 'kb-cr-subsec');
  const ifTitle = el('strong', '', '妖刀与命灭契约开关（创角自由选择）');
  ifTitle.style.fontSize = '13px';
  ifBox.appendChild(ifTitle);

  const modeCards = el('div', 'kb-cr-mode-cards');
  const modeBtns = new Map();
  START_MODES.forEach(([mId, mDesc]) => {
    const b = el('button', 'kb-cr-mode-btn' + (mId === form.startMode ? ' is-active' : ''));
    b.type = 'button';
    b.appendChild(el('strong', '', mId));
    b.appendChild(el('span', '', mDesc));
    b.addEventListener('click', () => {
      form.startMode = mId;
      if (mId === 'IF·替代原著持有者') {
        const rep = REPLACE_TARGETS[form.replaceIdx] || REPLACE_TARGETS[0];
        form.bladeName = rep.blade;
        form.bladeMotif = rep.motif;
        form.bladePowers = rep.powers;
      } else if (mId === 'IF·原创第八妖刀' && !form.bladeName) {
        form.bladeName = '霜渡';
        form.bladeMotif = '银色寒鲤与细雪波纹';
      }
      syncAllUI();
    });
    modeBtns.set(mId, b);
    modeCards.appendChild(b);
  });
  ifBox.appendChild(modeCards);

  const ifDetailWrap = el('div');
  ifDetailWrap.style.display = 'grid'; ifDetailWrap.style.gap = '10px';
  const replaceFieldWrap = el('div');
  addField(replaceFieldWrap, 'replaceIdx', '选择替代的原著妖刀持有位置', {
    type: 'select', full: true,
    options: REPLACE_TARGETS.map((r, i) => ({ value: i, label: r.label })),
  });
  ifDetailWrap.appendChild(replaceFieldWrap);

  const bladeGrid = el('div', 'kb-cr-form-grid');
  addField(bladeGrid, 'bladeName', '妖刀铭文', { placeholder: '例如：霜渡 / 刳云' });
  addField(bladeGrid, 'bladeMotif', '刀身玄力意象', { placeholder: '如：黑龙雷云 / 寒鲤细雪' });
  addField(bladeGrid, 'bladePowers', '妖刀能力（至多三项）', { type: 'textarea', full: true, placeholder: '简述核心三项能力与局限' });
  ifDetailWrap.appendChild(bladeGrid);

  const exemptRow = el('label', 'kb-check-row');
  const exemptChk = document.createElement('input');
  exemptChk.type = 'checkbox';
  exemptChk.addEventListener('change', () => {
    form.bladeContractExempt = exemptChk.checked;
    refreshPreview();
  });
  exemptRow.appendChild(exemptChk);
  exemptRow.appendChild(el('span', '', '开启 IF 豁免：与妖刀缔约后仍保留原有固有妖术（默认关闭，严格遵守原著「命灭契约」封印固有妖术）'));
  ifDetailWrap.appendChild(exemptRow);

  ifBox.appendChild(ifDetailWrap);
  formCard.appendChild(ifBox);
  leftCol.appendChild(formCard);

  // 右栏：固有妖术、佩刃与招式、初始目标、报文预览与落笔发送
  const rightCol = el('div'); rightCol.style.display = 'grid'; rightCol.style.gap = '14px';

  // 右卡 1：固有妖术
  const sorcCard = el('section', 'kb-glass-card kb-seq-el'); sorcCard.dataset.seq = '3';
  const sorcHead = el('div'); sorcHead.style.display = 'flex'; sorcHead.style.justifyContent = 'space-between'; sorcHead.style.alignItems = 'center'; sorcHead.style.gap = '8px';
  sorcHead.appendChild(el('strong', '', '固有妖术（每人至多一项，可留空走纯剑士）'));
  const sorcKbBtn = el('button', 'kb-btn', '查妖术参考');
  sorcKbBtn.type = 'button'; sorcKbBtn.style.minHeight = '28px'; sorcKbBtn.style.padding = '2px 10px';
  sorcKbBtn.addEventListener('click', () => kb.open('sorcery', sorcKbBtn));
  sorcHead.appendChild(sorcKbBtn);
  sorcCard.appendChild(sorcHead);

  const sorcNote = el('div', 'kb-pill-tag is-dormant', '');
  sorcCard.appendChild(sorcNote);

  const sorcGrid = el('div', 'kb-cr-form-grid');
  addField(sorcGrid, 'sorceryName', '妖术名称', { full: true, placeholder: '留空即为无固有妖术' });
  addField(sorcGrid, 'sorceryDesc', '效果概述', { full: true, placeholder: '写实克制，不要写成全能超能力' });
  addField(sorcGrid, 'sorceryLimit', '限制与代价', { full: true, placeholder: '如距离、媒介、持续耗玄力等约束' });
  sorcCard.appendChild(sorcGrid);
  rightCol.appendChild(sorcCard);

  // 右卡 2：持有刃器 + 剑术招式
  const gearCard = el('section', 'kb-glass-card kb-seq-el'); gearCard.dataset.seq = '4';
  gearCard.appendChild(el('strong', '', '初始刃器与剑术招式'));

  gearCard.appendChild(el('span', 'kb-cr-label', '持有刃器'));
  const wpTags = el('div', 'kb-cr-chip-list');
  gearCard.appendChild(wpTags);
  const wpRow = el('div', 'kb-cr-add-row');
  const wpNameIn = el('input', 'kb-cr-input-rect'); wpNameIn.placeholder = '输入刃器名（如：打刀、短刀）';
  const wpTypeSel = el('select', 'kb-cr-select'); populateSelect(wpTypeSel, WEAPON_TYPES);
  const wpAddBtn = el('button', 'kb-btn is-black', '＋ 加入'); wpAddBtn.type = 'button';
  function addWeapon() {
    const nm = cleanLine(wpNameIn.value);
    if (!nm) { toast('请先输入刃器名称', true); return; }
    form.weapons.push({ name: nm, type: wpTypeSel.value, note: '' });
    wpNameIn.value = '';
    renderLists(); refreshPreview();
  }
  wpAddBtn.addEventListener('click', addWeapon);
  wpNameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addWeapon(); } });
  wpRow.appendChild(wpNameIn); wpRow.appendChild(wpTypeSel); wpRow.appendChild(wpAddBtn);
  gearCard.appendChild(wpRow);

  gearCard.appendChild(el('span', 'kb-cr-label', '剑术流派与招式'));
  const mvTags = el('div', 'kb-cr-chip-list');
  gearCard.appendChild(mvTags);
  const mvRow = el('div', 'kb-cr-add-row');
  const mvNameIn = el('input', 'kb-cr-input-rect'); mvNameIn.placeholder = '输入招式或流派（如：白契流拔刀）';
  const mvCatSel = el('select', 'kb-cr-select'); populateSelect(mvCatSel, MOVE_CATS);
  const mvAddBtn = el('button', 'kb-btn is-black', '＋ 加入'); mvAddBtn.type = 'button';
  function addMove() {
    const nm = cleanLine(mvNameIn.value);
    if (!nm) { toast('请先输入招式名称', true); return; }
    form.moves.push({ name: nm, cat: mvCatSel.value, mastery: '熟练' });
    mvNameIn.value = '';
    renderLists(); refreshPreview();
  }
  mvAddBtn.addEventListener('click', addMove);
  mvNameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addMove(); } });
  mvRow.appendChild(mvNameIn); mvRow.appendChild(mvCatSel); mvRow.appendChild(mvAddBtn);
  gearCard.appendChild(mvRow);

  const goalGrid = el('div', 'kb-cr-form-grid');
  addField(goalGrid, 'goal', '初始行迹目标', { full: true, placeholder: '例如：调查黑市妖刀线索 / 寻找失踪的师兄' });
  addField(goalGrid, 'landing', '开局补充说明（选填）', { type: 'textarea', full: true, placeholder: '性格、忌讳、人际旧识或你希望开场呈现的画面…' });
  gearCard.appendChild(goalGrid);
  rightCol.appendChild(gearCard);

  // 右卡 3：预览与提交
  const submitCard = el('section', 'kb-glass-card kb-seq-el'); submitCard.dataset.seq = '5';
  const stageHint = el('div', 'kb-sub', '');
  submitCard.appendChild(stageHint);

  const actRow = el('div'); actRow.style.display = 'flex'; actRow.style.gap = '8px'; actRow.style.flexWrap = 'wrap';
  const togglePrevBtn = el('button', 'kb-btn', '查看 <填卡> 报文');
  togglePrevBtn.type = 'button';
  const copyBtn = el('button', 'kb-btn', '复制报文');
  copyBtn.type = 'button';
  const submitBtn = el('button', 'kb-btn is-accent', '确认档案 · 执刃开局 ›');
  submitBtn.type = 'button';
  actRow.appendChild(togglePrevBtn);
  actRow.appendChild(copyBtn);
  actRow.appendChild(submitBtn);
  submitCard.appendChild(actRow);

  const previewBox = el('textarea', 'kb-cr-preview');
  previewBox.readOnly = true;
  previewBox.hidden = true;
  submitCard.appendChild(previewBox);
  rightCol.appendChild(submitCard);

  togglePrevBtn.addEventListener('click', () => {
    previewOpen = !previewOpen;
    previewBox.hidden = !previewOpen;
    togglePrevBtn.textContent = previewOpen ? '收起报文预览' : '查看 <填卡> 报文';
    if (previewOpen) refreshPreview();
  });
  copyBtn.addEventListener('click', () => {
    const txt = buildFillCardText();
    previewBox.value = txt;
    previewBox.hidden = false;
    previewOpen = true;
    togglePrevBtn.textContent = '收起报文预览';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => toast('已复制 <填卡> 报文')).catch(() => toast('请从下方预览框复制'));
    } else {
      previewBox.select();
      toast('已选中 <填卡> 报文，可 Ctrl+C 复制');
    }
  });
  submitBtn.addEventListener('click', () => {
    const nm = cleanLine(form.name);
    if (!nm) { toast('请先填写你的原创角色姓名', true); return; }
    if (nm === '六平千矿' || nm === '六平千鑛') {
      toast('本卡为纯原创主角沙盒，六平千矿是独立 NPC，请换一个原创角色名！', true);
      return;
    }
    const txt = buildFillCardText();
    previewBox.value = txt;
    if (typeof onSubmitFillCard === 'function') {
      onSubmitFillCard(txt);
      toast('已向模拟酒馆发送 <填卡> 档案');
    } else {
      const ok = defaultSubmitFillCard(txt, toast);
      if (!ok) {
        previewBox.hidden = false;
        previewOpen = true;
        togglePrevBtn.textContent = '收起报文预览';
      }
    }
  });

  grid.appendChild(leftCol);
  grid.appendChild(rightCol);
  scrollWrap.appendChild(grid);
  curtain.appendChild(scrollWrap);

  stageEl.appendChild(sigStage);
  stageEl.appendChild(skipBtn);
  stageEl.appendChild(curtain);
  root.appendChild(stageEl);
  root.appendChild(toastEl);
  container.replaceChildren(root);

  function renderLists() {
    wpTags.replaceChildren();
    if (!form.weapons.length) {
      wpTags.appendChild(el('span', 'kb-sub', '暂未添加常规刃器'));
    } else {
      form.weapons.forEach((w, i) => {
        const pill = el('span', 'kb-cr-pill');
        pill.appendChild(document.createTextNode(w.name));
        pill.appendChild(el('small', '', w.type));
        const rm = el('button', '', '×'); rm.type = 'button';
        rm.addEventListener('click', () => { form.weapons.splice(i, 1); renderLists(); refreshPreview(); });
        pill.appendChild(rm);
        wpTags.appendChild(pill);
      });
    }
    mvTags.replaceChildren();
    if (!form.moves.length) {
      mvTags.appendChild(el('span', 'kb-sub', '暂未添加剑术或招式'));
    } else {
      form.moves.forEach((m, i) => {
        const pill = el('span', 'kb-cr-pill');
        pill.appendChild(document.createTextNode(m.name));
        pill.appendChild(el('small', '', m.cat));
        const rm = el('button', '', '×'); rm.type = 'button';
        rm.addEventListener('click', () => { form.moves.splice(i, 1); renderLists(); refreshPreview(); });
        pill.appendChild(rm);
        mvTags.appendChild(pill);
      });
    }
  }

  function refreshPreview() {
    previewBox.value = buildFillCardText();
    const isIfBlade = form.startMode !== '常规起手';
    if (!isIfBlade) {
      sorcNote.hidden = true;
    } else {
      sorcNote.hidden = false;
      sorcNote.className = form.bladeContractExempt ? 'kb-pill-tag is-accent' : 'kb-pill-tag is-dormant';
      sorcNote.textContent = form.bladeContractExempt
        ? '已勾选 IF 豁免：缔约妖刀后仍保留下方固有妖术'
        : '命灭契约生效：开局缔约妖刀后，下方固有妖术将标为「因命灭契约封印」';
    }
  }

  function syncAllUI() {
    Object.entries(inputs).forEach(([k, ctrl]) => {
      if (form[k] !== undefined && ctrl) ctrl.value = String(form[k]);
    });
    modeBtns.forEach((b, id) => b.classList.toggle('is-active', id === form.startMode));
    const isIfBlade = form.startMode !== '常规起手';
    ifDetailWrap.hidden = !isIfBlade;
    replaceFieldWrap.hidden = form.startMode !== 'IF·替代原著持有者';
    exemptChk.checked = Boolean(form.bladeContractExempt);
    const st = getStageObj();
    stageHint.textContent = `当前切入：阶段 ${st.num} · ${st.code.replace(/^0\d_/, '')}（${st.span}）— ${st.note}`;
    renderLists();
    refreshPreview();
  }

  function clearIntroTimers() { introTimers.forEach((id) => clearTimeout(id)); introTimers = []; }
  function finishIntroImmediately() {
    clearIntroTimers();
    sigStroke.classList.add('is-drawn');
    sigDot.classList.add('is-drawn');
    sigLbl.classList.add('is-drawn');
    stageEl.classList.add('is-curtain-up', 'is-ready');
  }
  function playIntro() {
    clearIntroTimers();
    stageEl.classList.remove('is-curtain-up', 'is-ready');
    sigStroke.classList.remove('is-drawn');
    sigDot.classList.remove('is-drawn');
    sigLbl.classList.remove('is-drawn');
    void sigStage.offsetWidth;
    sigStroke.classList.add('is-drawn');
    sigDot.classList.add('is-drawn');
    sigLbl.classList.add('is-drawn');
    introTimers.push(setTimeout(() => stageEl.classList.add('is-curtain-up'), 760));
    introTimers.push(setTimeout(() => stageEl.classList.add('is-ready'), 1220));
  }

  skipBtn.addEventListener('click', finishIntroImmediately);
  replayBtn.addEventListener('click', () => { setMega(false); playIntro(); });

  syncAllUI();
  if (skipIntro) finishIntroImmediately();
  else playIntro();

  function onKeydown(e) {
    if (e.key === 'Escape') { setMega(false); kb.close(); }
  }
  document.addEventListener('keydown', onKeydown);

  return {
    getFillCardText: buildFillCardText,
    openKb: kb.open,
    destroy() {
      clearIntroTimers();
      clearTimeout(toastTimer);
      document.removeEventListener('keydown', onKeydown);
      kb.destroy();
      root.remove();
    },
  };
}
