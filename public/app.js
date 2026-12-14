/* 爪伴 · 前端单页应用（原生 JavaScript，无第三方依赖） */
const app = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');

const state = {
  user: null,
  unread: 0,
  seq: 0,
  petFormImages: [],
  currentPet: null,
  activeRoute: '/',
};

const HEFEI_AREAS = {
  '蜀山区': ['三里庵街道', '稻香村街道', '五里墩街道', '南七街道', '笔架山街道'],
  '庐阳区': ['三孝口街道', '逍遥津街道', '双岗街道'],
  '包河区': ['芜湖路街道', '望湖街道', '骆岗街道', '包公街道'],
  '瑶海区': ['和平路街道', '明光路街道', '长淮街道'],
  '肥西县': ['上派镇'],
  '肥东县': ['店埠镇'],
  '长丰县': ['双墩镇'],
  '巢湖市': ['卧牛山街道'],
};
const HEFEI_DISTRICTS = Object.keys(HEFEI_AREAS);

function districtOptions(selected = '') {
  return HEFEI_DISTRICTS.map((d) => `<option value="${esc(d)}" ${selected === d ? 'selected' : ''}>${esc(d)}</option>`).join('');
}
function streetOptions(district, selected = '') {
  const list = HEFEI_AREAS[district] || Object.values(HEFEI_AREAS).flat();
  return list.map((s) => `<option value="${esc(s)}" ${selected === s ? 'selected' : ''}>${esc(s)}</option>`).join('');
}
function allStreetOptions(selected = '') {
  return HEFEI_DISTRICTS.map((d) => `<optgroup label="${esc(d)}">${HEFEI_AREAS[d].map((s) => `<option value="${esc(s)}" ${selected === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</optgroup>`).join('');
}
function areaFieldHTML(districtName, streetName, district = '蜀山区', street = '') {
  const d = district || '蜀山区';
  const s = street || (HEFEI_AREAS[d]?.[0] || '');
  return `<label class="field"><span>行政区 *</span><select name="${districtName}" data-area-district>${districtOptions(d)}</select></label><label class="field"><span>街道/镇 *</span><select name="${streetName}" data-area-street>${streetOptions(d, s)}</select></label>`;
}
function locationShort(pet) {
  return [pet.district, pet.street].filter(Boolean).join(' · ') || pet.city || '合肥市';
}
function locationFull(pet) {
  return [pet.city, pet.district, pet.street].filter(Boolean).join(' · ') || '合肥市';
}
function orgLocation(u) {
  return [u.orgDistrict, u.orgStreet].filter(Boolean).join(' · ') || u.orgCity || '合肥市';
}

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21.2l7.8-7.7 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
  paw: '<circle cx="12" cy="15" r="4"/><circle cx="5.5" cy="9.5" r="2.2"/><circle cx="9.5" cy="5.8" r="2.2"/><circle cx="14.5" cy="5.8" r="2.2"/><circle cx="18.5" cy="9.5" r="2.2"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  location: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  shield: '<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 5-5"/>',
  stethoscope: '<path d="M6 3v5a5 5 0 0 0 10 0V3"/><path d="M4 3h4M14 3h4"/><path d="M11 13v3a5 5 0 0 0 10 0v-2"/><circle cx="21" cy="12" r="2"/>',
  home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M9 20v-6h6v6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L20 8l-4-4L4 16v4Z"/><path d="m14 6 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14"/><path d="M10 11v6M14 11v6"/>',
  filter: '<path d="M4 5h16l-6 7v5l-4 2v-7L4 5Z"/>',
  logout: '<path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M14 4h6v16h-6"/>',
  dashboard: '<rect x="3" y="3" width="7" height="8" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="3" y="15" width="7" height="6" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 21a6.5 6.5 0 0 1 13 0"/><path d="M16 5a3.5 3.5 0 0 1 0 7"/><path d="M18 14a6 6 0 0 1 4 5"/>',
  file: '<path d="M6 3h8l5 5v13H6V3Z"/><path d="M14 3v6h6M9 13h7M9 17h7"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4c4-2 7 2 11 0v9c-4 2-7-2-11 0"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  phone: '<path d="M6 3h4l2 5-3 2a15 15 0 0 0 5 5l2-3 5 2v4c0 2-2 3-4 3A17 17 0 0 1 3 7c0-2 1-4 3-4Z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  chat: '<path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.6L3 21l1.9-5.5A8.5 8.5 0 1 1 21 11.5Z"/>',
  pin: '<path d="M12 21s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12Z"/><circle cx="12" cy="9" r="2"/>',
};

function icon(name, size = 18) {
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.paw}</svg>`;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function speciesLabel(s) { return s === 'CAT' ? '猫咪' : '狗狗'; }
function sexLabel(s) { return s === 'MALE' ? '男孩' : '女孩'; }
function sizeLabel(s) { return { SMALL: '小型', MEDIUM: '中型', LARGE: '大型' }[s] || s; }
function ageText(m) {
  const n = Number(m) || 0;
  if (n < 12) return `${n} 个月`;
  const y = Math.floor(n / 12);
  const r = n % 12;
  return r ? `${y} 岁 ${r} 个月` : `${y} 岁`;
}
function petStatus(s) {
  return { DRAFT: '草稿', PENDING: '待审核', AVAILABLE: '待领养', RESERVED: '已锁定', ADOPTED: '已回家', OFF_SHELF: '已下架', REJECTED: '已驳回' }[s] || s;
}
function appStatus(s) {
  return { SUBMITTED: '已提交', REVIEWING: '审核中', INTERVIEW: '见面沟通', APPROVED: '已通过', REJECTED: '未通过', COMPLETED: '已完成', CANCELLED: '已取消' }[s] || s;
}
function statusClass(s) {
  return { AVAILABLE: 'green', RESERVED: 'amber', ADOPTED: 'blue', PENDING: 'amber', REJECTED: 'red', OFF_SHELF: 'gray', DRAFT: 'gray',
    SUBMITTED: 'amber', REVIEWING: 'blue', INTERVIEW: 'purple', APPROVED: 'green', COMPLETED: 'green', CANCELLED: 'gray' }[s] || 'gray';
}
function badge(text, tone = 'gray') { return `<span class="badge badge-${tone}">${esc(text)}</span>`; }
function fmtDate(s) {
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return String(s).slice(0, 10);
  return d.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
}
function fmtDateTime(s) {
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return String(s);
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}
function timeAgo(s) {
  const d = new Date(s).getTime();
  if (!Number.isFinite(d)) return '';
  const mins = Math.floor((Date.now() - d) / 60000);
  if (mins < 60) return `${Math.max(1, mins)} 分钟前`;
  if (mins < 1440) return `${Math.floor(mins / 60)} 小时前`;
  return `${Math.floor(mins / 1440)} 天前`;
}
function initials(name) { return esc((name || '爪').slice(0, 1)); }
function avatar(user, size = 40) {
  return `<span class="avatar" style="--avatar:${esc(user?.avatarColor || '#2F6B57')};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.4)}px">${initials(user?.nickname || user?.orgName)}</span>`;
}

async function api(path, options = {}) {
  const opts = { credentials: 'same-origin', headers: {}, ...options };
  if (opts.body !== undefined && !(opts.body instanceof FormData)) {
    opts.headers['Content-Type'] = 'application/json';
    if (typeof opts.body !== 'string') opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(path, opts);
  let payload = null;
  try { payload = await res.json(); } catch { payload = null; }
  if (!res.ok || !payload?.ok) {
    if (res.status === 401 && !path.includes('/auth/login')) state.user = null;
    const err = new Error(payload?.message || `请求失败（${res.status}）`);
    err.status = res.status;
    err.code = payload?.code;
    throw err;
  }
  return payload.data;
}

function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<span class="toast-icon">${type === 'success' ? icon('check', 16) : type === 'error' ? icon('close', 16) : icon('paw', 16)}</span><span>${esc(message)}</span>`;
  toastRoot.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 3200);
}

function go(path) {
  if (location.hash === `#${path}`) render();
  else location.hash = path;
}
function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  return { path: path || '/', query: new URLSearchParams(qs || '') };
}
function loadingBlock(text = '正在加载…') {
  return `<div class="loading-block"><span class="loading-paw">${icon('paw', 22)}</span><p>${esc(text)}</p></div>`;
}
function emptyState(title, text, action = '') {
  return `<div class="empty-state"><div class="empty-art">${icon('paw', 34)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
}
function pageHead(kicker, title, text = '', extra = '') {
  return `<div class="page-head"><div><div class="eyebrow">${esc(kicker)}</div><h1>${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ''}</div>${extra}</div>`;
}

function headerHTML(path) {
  const nav = [
    ['/', '首页'], ['/pets', '领养中心'], ['/articles', '公益故事'], ['/guide', '领养指南'],
  ];
  const isActive = (href) => href === '/' ? path === '/' : path.startsWith(href);
  return `<header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="#/" aria-label="爪伴首页">
        <span class="brand-mark"><img src="/assets/logo.svg" alt="" width="34" height="34"></span>
        <span class="brand-text"><strong>爪伴</strong><small>PAW HOME</small></span>
      </a>
      <nav class="site-nav" id="site-nav">
        ${nav.map(([href, label]) => `<a href="#${href}" class="${isActive(href) ? 'active' : ''}">${label}</a>`).join('')}
      </nav>
      <div class="header-actions">
        <a class="header-search" href="#/pets" aria-label="搜索宠物">${icon('search', 18)}</a>
        ${state.user ? `
          <a class="icon-btn bell" href="#/me/notifications" aria-label="通知">${icon('bell', 19)}${state.unread ? `<span class="dot-count">${state.unread > 9 ? '9+' : state.unread}</span>` : ''}</a>
          <details class="user-menu">
            <summary>${avatar(state.user, 34)}<span class="user-name">${esc(state.user.nickname)}</span>${icon('down', 14)}</summary>
            <div class="menu-pop">
              <div class="menu-user">${avatar(state.user, 38)}<div><strong>${esc(state.user.nickname)}</strong><small>${state.user.role === 'ADMIN' ? '平台管理员' : state.user.role === 'INSTITUTION' ? '救助机构' : '领养人'}</small></div></div>
              <a href="#/me">${icon('user', 16)}个人中心</a>
              ${state.user.role !== 'USER' ? `<a href="#/org">${icon('home', 16)}机构工作台</a>` : ''}
              ${state.user.role === 'ADMIN' ? `<a href="#/admin">${icon('dashboard', 16)}管理后台</a>` : ''}
              <button type="button" data-action="logout">${icon('logout', 16)}退出登录</button>
            </div>
          </details>` : `
          <a class="btn btn-ghost btn-sm login-link" href="#/login">登录</a>
          <a class="btn btn-primary btn-sm" href="#/register">加入爪伴</a>`}
        <button class="mobile-menu-btn" type="button" data-action="toggle-mobile" aria-label="打开菜单">${icon('menu', 22)}</button>
      </div>
    </div>
  </header>`;
}

function footerHTML() {
  return `<footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">
        <a class="brand" href="#/"><span class="brand-mark"><img src="/assets/logo.svg" alt="" width="34" height="34"></span><span class="brand-text"><strong>爪伴</strong><small>PAW HOME</small></span></a>
        <p>让每一次相遇，都有一个温暖的家。我们只做领养，不卖宠物。</p>
        <div class="footer-paws">${icon('paw', 16)}${icon('paw', 16)}${icon('paw', 16)}</div>
      </div>
      <div><h4>领养</h4><a href="#/pets">待领养宠物</a><a href="#/guide">领养流程</a><a href="#/articles?type=STORY">真实故事</a></div>
      <div><h4>参与</h4><a href="#/register">成为救助机构</a><a href="#/articles?type=NEWS">公益行动</a><a href="#/guide">常见问题</a></div>
      <div><h4>关于</h4><a href="#/guide">平台介绍</a><a href="#/guide">隐私与安全</a><a href="#/guide">联系我们</a></div>
    </div>
    <div class="container footer-bottom"><span>© 2026 爪伴 Paw Home · 软件工程综合实践项目</span><span>课程项目 · 数据均为演示数据</span></div>
  </footer>`;
}

function dashboardShell({ user, active, content, menu, title, subtitle }) {
  return `<div class="container dashboard">
    <aside class="dash-side">
      <div class="dash-profile">${avatar(user, 48)}<div><strong>${esc(user.nickname)}</strong><small>${user.role === 'ADMIN' ? '平台管理员' : user.role === 'INSTITUTION' ? '救助机构' : '领养人'}${user.orgVerified ? ' · 已认证' : ''}</small></div></div>
      <nav class="dash-nav">${menu.map(([href, label, iconName, key]) => `<a href="#${href}" class="${active === key ? 'active' : ''}">${icon(iconName, 17)}${label}</a>`).join('')}</nav>
      <div class="dash-side-foot"><a href="#/">${icon('arrow', 15)} 返回前台</a></div>
    </aside>
    <main class="dash-main">
      <div class="dash-head"><div><div class="eyebrow">${esc(title)}</div><h1>${esc(subtitle)}</h1></div></div>
      ${content}
    </main>
  </div>`;
}

function noAccess(message = '请先登录后再访问此页面。') {
  return `<div class="container narrow"><div class="notice-card">${icon('shield', 30)}<h2>需要登录</h2><p>${esc(message)}</p><a class="btn btn-primary" href="#/login?next=${encodeURIComponent(location.hash.replace(/^#/, ''))}">去登录</a></div></div>`;
}
function forbidden(message = '当前账号没有访问该页面的权限。') {
  return `<div class="container narrow"><div class="notice-card">${icon('shield', 30)}<h2>没有访问权限</h2><p>${esc(message)}</p><a class="btn btn-primary" href="#/">返回首页</a></div></div>`;
}

async function render() {
  const seq = ++state.seq;
  const { path, query } = parseHash();
  state.activeRoute = path;
  app.innerHTML = headerHTML(path) + `<main id="page">${loadingBlock()}</main>` + footerHTML();
  window.scrollTo({ top: 0, behavior: 'instant' });
  try {
    const result = await routePage(path, query);
    if (seq !== state.seq) return;
    document.getElementById('page').innerHTML = result.html;
    document.title = `${result.title ? result.title + ' · ' : ''}爪伴 Paw Home`;
  } catch (error) {
    if (seq !== state.seq) return;
    document.getElementById('page').innerHTML = `<div class="container narrow"><div class="notice-card error-card">${icon('close', 30)}<h2>页面加载失败</h2><p>${esc(error.message)}</p><button class="btn btn-primary" data-action="retry">${icon('arrow', 16)}重新加载</button></div></div>`;
  }
}

async function routePage(path, query) {
  if (path === '/') return renderHome();
  if (path === '/pets') return renderPetsPage(query);
  if (path.startsWith('/pets/')) return renderPetDetail(path.split('/')[2]);
  if (path === '/articles') return renderArticlesPage(query);
  if (path.startsWith('/articles/')) return renderArticlePage(decodeURIComponent(path.split('/')[2]));
  if (path === '/guide') return renderGuide();
  if (path === '/login') return renderLogin(query);
  if (path === '/register') return renderRegister();
  if (path === '/me' || path.startsWith('/me/')) return renderMe(path);
  if (path === '/org' || path.startsWith('/org/')) return renderOrg(path);
  if (path === '/admin' || path.startsWith('/admin/')) return renderAdmin(path);
  return { title: '页面不存在', html: `<div class="container narrow">${emptyState('这里没有找到页面', '可能是链接写错了，回首页看看吧。', `<a class="btn btn-primary" href="#/">回到首页</a>`)}</div>` };
}

// ---------------------------------------------------------------------------
// 首页
// ---------------------------------------------------------------------------
async function renderHome() {
  const [petsRes, stats, articles] = await Promise.all([
    api('/api/pets?status=AVAILABLE&size=6&sort=popular'),
    api('/api/stats/public'),
    api('/api/articles'),
  ]);
  const pets = petsRes.list;
  const stories = articles.filter((a) => a.type === 'STORY').slice(0, 2);
  const guides = articles.filter((a) => a.type === 'GUIDE').slice(0, 2);
  const heroCat = pets.find((p) => p.species === 'CAT') || pets[0];
  const heroDog = pets.find((p) => p.species === 'DOG') || pets[1];
  const heroPets = [heroCat, heroDog, ...pets.filter((p) => p !== heroCat && p !== heroDog)].filter(Boolean).slice(0, 3);
  const hero = `<section class="hero">
    <div class="container hero-grid">
      <div class="hero-copy">
        <div class="hero-kicker"><span class="pulse-dot"></span>校园与社区公益 · 可信领养</div>
        <h1>让每一次相遇，<br><em>都有一个温暖的家。</em></h1>
        <p class="hero-lead">从发布、审核到申请、回访，我们把领养这件事做得更认真一点。这里不卖宠物，只认真对待每一只等待中的小生命。</p>
        <form class="hero-search" data-form="hero-search">
          <label class="sr-only" for="hero-species">我想领养</label>
          <select id="hero-species" name="species"><option value="">猫猫狗狗都可以</option><option value="CAT">猫咪</option><option value="DOG">狗狗</option></select>
          <span class="search-divider"></span>
          <label class="sr-only" for="hero-district">所在区县</label>
          <select id="hero-district" name="district"><option value="">全合肥</option>${districtOptions()}</select>
          <button class="btn btn-primary" type="submit">${icon('search', 17)} 寻找伙伴</button>
        </form>
        <div class="hero-links">
          <a href="#/guide">第一次领养？先看这份指南 ${icon('arrow', 15)}</a>
          <span class="hero-trust">${icon('shield', 16)} 每一只都经过资料审核</span>
        </div>
      </div>
      <div class="hero-art" aria-hidden="true">
        <div class="hero-sun"></div>
        <div class="hero-orbit"></div>
        ${heroPets[0] ? `<a class="hero-pet hp-one" href="#/pets/${heroPets[0].id}"><img src="${esc(heroPets[0].coverUrl)}" alt=""><span>${esc(heroPets[0].name)} · ${ageText(heroPets[0].ageMonth)}</span></a>` : ''}
        ${heroPets[1] ? `<a class="hero-pet hp-two" href="#/pets/${heroPets[1].id}"><img src="${esc(heroPets[1].coverUrl)}" alt=""><span>${esc(heroPets[1].name)} · 在等家</span></a>` : ''}
        <div class="hero-stamp"><strong>${stats.adopted}</strong><span>次温暖相遇</span><small>2022 — 2026</small></div>
        <div class="hero-note">${icon('heart', 15)} 领养代替购买</div>
      </div>
    </div>
  </section>`;

  const statBand = `<section class="stats-band"><div class="container stat-grid">
    ${[{ n: stats.adopted, l: '累计完成领养', s: 'adopted' }, { n: stats.available, l: '正在等待家庭', s: 'available' }, { n: stats.orgs, l: '合作救助机构', s: 'orgs' }, { n: stats.followups, l: '已记录回访', s: 'followups' }]
      .map((x) => `<div class="stat"><strong>${x.n}</strong><span>${x.l}</span></div>`).join('')}
  </div></section>`;

  const petSection = `<section class="section"><div class="container">
    <div class="section-head"><div><div class="eyebrow">FIND A FRIEND</div><h2>它们正在等一个家</h2><p>每一张照片背后，都有一个被认真记录的故事。</p></div><a class="text-link" href="#/pets">查看全部 ${icon('arrow', 15)}</a></div>
    <div class="pet-grid">${pets.map(petCard).join('')}</div>
  </div></section>`;

  const promiseSection = `<section class="section promise-section"><div class="container">
    <div class="section-head center"><div><div class="eyebrow">WHY PAW HOME</div><h2>把“放心”做进每一个环节</h2><p>领养不是一次点击，而是一段需要被认真对待的关系。</p></div></div>
    <div class="feature-grid">
      <article class="feature-card"><div class="feature-icon sage">${icon('shield', 24)}</div><h3>资料审核</h3><p>宠物信息、健康状况与发布者身份经过平台审核后才公开，减少“看图领养”的信息差。</p><span class="feature-num">01</span></article>
      <article class="feature-card"><div class="feature-icon coral">${icon('stethoscope', 24)}</div><h3>健康档案</h3><p>疫苗、驱虫、绝育和体检记录按时间整理，领养前就能看到完整健康轨迹。</p><span class="feature-num">02</span></article>
      <article class="feature-card"><div class="feature-icon gold">${icon('chat', 24)}</div><h3>过程留痕</h3><p>申请、沟通、审核、交接都有状态记录，双方都知道下一步该做什么。</p><span class="feature-num">03</span></article>
      <article class="feature-card"><div class="feature-icon blue">${icon('paw', 24)}</div><h3>送养后回访</h3><p>领养完成不是终点。机构会记录回访情况，必要时提供适应期支持。</p><span class="feature-num">04</span></article>
    </div>
  </div></section>`;

  const steps = `<section class="section steps-section"><div class="container steps-grid">
    <div class="steps-copy"><div class="eyebrow">HOW IT WORKS</div><h2>四步，遇见你的家人</h2><p>不收取任何领养费用。请先确认自己有稳定的住所、时间与预算，再开始申请。</p><a class="btn btn-dark" href="#/guide">阅读完整领养指南 ${icon('arrow', 16)}</a></div>
    <div class="steps-list">
      ${[['01', '找到心动的它', '按城市、种类、年龄筛选，认真读完健康档案与领养要求。'], ['02', '提交领养申请', '填写居住情况、养宠经验与照护计划，机构会在 3 个工作日内回复。'], ['03', '沟通与见面', '线上沟通、家访或线下见面，双方确认彼此适合。'], ['04', '交接与回访', '签署领养协议、完成交接，机构会在适应期进行回访。']]
        .map(([n, t, d]) => `<div class="step"><span>${n}</span><div><h3>${t}</h3><p>${d}</p></div></div>`).join('')}
    </div>
  </div></section>`;

  const storiesSection = `<section class="section story-section"><div class="container">
    <div class="section-head"><div><div class="eyebrow">THEIR STORIES</div><h2>回家之后，故事才刚开始</h2></div><a class="text-link" href="#/articles?type=STORY">更多故事 ${icon('arrow', 15)}</a></div>
    <div class="story-grid">${[...stories, ...guides].slice(0, 3).map(articleCard).join('')}</div>
  </div></section>`;

  const cta = `<section class="cta-band"><div class="container cta-inner"><div><div class="eyebrow light">JOIN US</div><h2>不能领养，也可以成为它的光。</h2><p>转发一次信息、捐一袋猫粮、做一天志愿者，都是在帮它离回家更近一步。</p></div><div class="cta-actions"><a class="btn btn-cream" href="#/articles?type=NEWS">参与公益行动</a><a class="btn btn-outline-light" href="#/register">成为救助机构</a></div></div></section>`;

  return { title: '首页', html: hero + statBand + petSection + promiseSection + steps + storiesSection + cta };
}

function petCard(pet) {
  const adopted = pet.status === 'ADOPTED';
  const reserved = pet.status === 'RESERVED';
  return `<a class="pet-card pet-card-link" href="#/pets/${pet.id}">
    <div class="pet-media">
      <img src="${esc(pet.coverUrl)}" alt="${esc(pet.name)}的领养照片">
      <div class="pet-badges">${badge(adopted ? '已回家' : reserved ? '已锁定' : '待领养', adopted ? 'blue' : reserved ? 'amber' : 'green')}${pet.orgVerified ? `<span class="verify-chip">${icon('check', 11)} 已认证</span>` : ''}</div>
      ${adopted ? `<div class="adopted-veil"><span>${icon('home', 22)}</span><strong>已找到家</strong></div>` : ''}
    </div>
    <div class="pet-body">
      <div class="pet-title"><h3>${esc(pet.name)}</h3><span>${sexLabel(pet.sex)} · ${ageText(pet.ageMonth)}</span></div>
      <p class="pet-desc">${esc(pet.description).slice(0, 64)}${pet.description.length > 64 ? '…' : ''}</p>
      <div class="pet-meta"><span>${icon('pin', 14)}${esc(locationShort(pet))}</span><span>${speciesLabel(pet.species)} · ${esc(pet.breed || '混血')}</span></div>
      <div class="pet-foot"><span>${esc(pet.owner?.orgName || pet.owner?.nickname || '救助人')}</span><span class="pet-arrow">${icon('arrow', 16)}</span></div>
    </div>
  </a>`;
}

function articleCard(a) {
  const type = { GUIDE: '领养指南', STORY: '真实故事', NEWS: '公益公告' }[a.type] || '文章';
  return `<a class="article-card" href="#/articles/${encodeURIComponent(a.slug)}">
    <div class="article-cover"><img src="${esc(a.coverUrl)}" alt=""><span>${type}</span></div>
    <div class="article-body"><div class="article-meta">${fmtDate(a.publishedAt)} · ${a.readMinutes} 分钟阅读</div><h3>${esc(a.title)}</h3><p>${esc(a.summary)}</p><span class="text-link">阅读全文 ${icon('arrow', 14)}</span></div>
  </a>`;
}

// ---------------------------------------------------------------------------
// 领养中心 / 详情
// ---------------------------------------------------------------------------
async function renderPetsPage(query) {
  const params = new URLSearchParams(query);
  params.set('size', '9');
  if (!params.get('status')) params.set('status', 'AVAILABLE');
  const data = await api(`/api/pets?${params.toString()}`);
  const values = (k) => esc(query.get(k) || '');
  const selected = (k, v) => query.get(k) === v ? 'selected' : '';
  const active = [...query.entries()].filter(([k, v]) => ['q', 'species', 'district', 'street', 'sex', 'size', 'age'].includes(k) && v);
  const filterForm = `<form class="filter-panel" data-form="pet-filter">
    <div class="filter-head">${icon('filter', 17)}<strong>筛选</strong><a href="#/pets">重置</a></div>
    <label class="field"><span>关键词</span><input name="q" value="${values('q')}" placeholder="名字、品种、街道"></label>
    <label class="field"><span>种类</span><select name="species"><option value="">全部</option><option value="CAT" ${selected('species','CAT')}>猫咪</option><option value="DOG" ${selected('species','DOG')}>狗狗</option></select></label>
    <label class="field"><span>行政区</span><select name="district" data-area-district><option value="">全部区县</option>${districtOptions(query.get('district') || '')}</select></label>
    <label class="field"><span>街道/镇</span><select name="street" data-area-street><option value="">全部街道/镇</option>${allStreetOptions(query.get('street') || '')}</select></label>
    <label class="field"><span>性别</span><select name="sex"><option value="">全部</option><option value="MALE" ${selected('sex','MALE')}>男孩</option><option value="FEMALE" ${selected('sex','FEMALE')}>女孩</option></select></label>
    <label class="field"><span>年龄</span><select name="age"><option value="">全部</option><option value="BABY" ${selected('age','BABY')}>1 岁以下</option><option value="YOUNG" ${selected('age','YOUNG')}>1—3 岁</option><option value="ADULT" ${selected('age','ADULT')}>3—8 岁</option><option value="SENIOR" ${selected('age','SENIOR')}>8 岁以上</option></select></label>
    <label class="field"><span>体型</span><select name="size"><option value="">全部</option><option value="SMALL" ${selected('size','SMALL')}>小型</option><option value="MEDIUM" ${selected('size','MEDIUM')}>中型</option><option value="LARGE" ${selected('size','LARGE')}>大型</option></select></label>
    <label class="field"><span>排序</span><select name="sort"><option value="newest" ${selected('sort','newest')}>最新发布</option><option value="popular" ${selected('sort','popular')}>最多关注</option><option value="age" ${selected('sort','age')}>年龄从小到大</option></select></label>
    <button class="btn btn-primary btn-block" type="submit">应用筛选</button>
  </form>`;
  const html = `<div class="container">
    ${pageHead('ADOPTION CENTER', '领养中心', '认真筛选，是对彼此都负责的第一步。', `<span class="result-count">共 <strong>${data.total}</strong> 只等待中</span>`)}
    <div class="pets-layout">
      <aside class="filter-col">${filterForm}</aside>
      <section class="pets-main">
        ${active.length ? `<div class="active-filters">${active.map(([k, v]) => `<span>${esc(filterLabel(k, v))}</span>`).join('')}</div>` : ''}
        ${data.list.length ? `<div class="pet-grid pet-grid-three">${data.list.map(petCard).join('')}</div>` : emptyState('没有找到匹配的它', '换个关键词或放宽筛选条件试试。', `<a class="btn btn-ghost" href="#/pets">清空筛选</a>`)}
        ${pager(data.totalPages, data.page, params)}
      </section>
    </div>
  </div>`;
  return { title: '领养中心', html };
}

function filterLabel(k, v) {
  const map = { CAT: '猫咪', DOG: '狗狗', MALE: '男孩', FEMALE: '女孩', SMALL: '小型', MEDIUM: '中型', LARGE: '大型', BABY: '1 岁以下', YOUNG: '1—3 岁', ADULT: '3—8 岁', SENIOR: '8 岁以上' };
  return `${({ q: '关键词', species: '种类', district: '行政区', street: '街道', sex: '性别', age: '年龄', size: '体型' }[k] || k)}：${map[v] || v}`;
}

function pager(totalPages, page, params) {
  if (!totalPages || totalPages <= 1) return '';
  const make = (n) => {
    const p = new URLSearchParams(params);
    p.set('page', String(n));
    return `#/pets?${p.toString()}`;
  };
  const pages = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) pages.push(i);
    else if (pages[pages.length - 1] !== '…') pages.push('…');
  }
  return `<nav class="pagination" aria-label="分页">${page > 1 ? `<a href="${make(page - 1)}" class="page-prev">${icon('chevron', 15)}</a>` : ''}${pages.map((p) => p === '…' ? `<span class="page-ellipsis">…</span>` : `<a href="${make(p)}" class="${p === page ? 'active' : ''}">${p}</a>`).join('')}${page < totalPages ? `<a href="${make(page + 1)}" class="page-next">${icon('chevron', 15)}</a>` : ''}</nav>`;
}

async function renderPetDetail(id) {
  const pet = await api(`/api/pets/${id}`);
  state.currentPet = pet;
  const app = pet.activeApplicationId;
  const canApply = pet.status === 'AVAILABLE' && state.user && !pet.isOwner && !app;
  const cta = (() => {
    if (pet.status === 'ADOPTED') return `<div class="cta-note success">${icon('home', 18)} 它已经找到了自己的家</div><a class="btn btn-ghost btn-block" href="#/pets">看看其他伙伴</a>`;
    if (pet.isOwner) return `<a class="btn btn-primary btn-block" href="#/org/pets/${pet.id}/edit">${icon('edit', 16)}管理这只宠物</a>`;
    if (pet.status === 'RESERVED') return `<div class="cta-note amber">${icon('clock', 18)} 已有申请通过，暂时锁定</div><a class="btn btn-ghost btn-block" href="#/pets">看看其他伙伴</a>`;
    if (app) return `<a class="btn btn-primary btn-block" href="#/me/applications">${icon('file', 16)}查看我的申请</a><p class="cta-small">状态：${appStatus(pet.activeApplicationStatus)}</p>`;
    if (!state.user) return `<a class="btn btn-primary btn-block" href="#/login?next=${encodeURIComponent(`/pets/${pet.id}`)}">${icon('heart', 16)}登录后申请领养</a>`;
    if (canApply) return `<button class="btn btn-primary btn-block" type="button" data-action="apply" data-id="${pet.id}">${icon('heart', 16)}申请领养</button><p class="cta-small">提交后机构会在 3 个工作日内联系你</p>`;
    return `<div class="cta-note">该宠物当前不可申请</div>`;
  })();

  const gallery = `<div class="gallery">
    <div class="gallery-main"><img id="gallery-main" src="${esc(pet.images[0] || pet.coverUrl)}" alt="${esc(pet.name)}"><span class="status-float">${badge(petStatus(pet.status), statusClass(pet.status))}</span></div>
    ${pet.images.length > 1 ? `<div class="gallery-thumbs">${pet.images.map((src, i) => `<button type="button" class="gallery-thumb ${i === 0 ? 'active' : ''}" data-action="gallery" data-src="${esc(src)}" aria-label="查看第 ${i + 1} 张图片"><img src="${esc(src)}" alt=""></button>`).join('')}</div>` : ''}
  </div>`;

  const health = pet.healthRecords.length ? `<div class="timeline">${pet.healthRecords.map((h) => `<div class="timeline-item"><span class="timeline-dot">${icon(h.type === 'VACCINE' ? 'shield' : h.type === 'CHECKUP' ? 'stethoscope' : 'paw', 15)}</span><div class="timeline-content"><div class="timeline-top"><strong>${esc(h.title)}</strong><span>${fmtDate(h.recordDate)}</span></div><p>${esc(h.description || '已完成记录')}</p>${h.nextDueDate ? `<small>下次：${fmtDate(h.nextDueDate)}</small>` : ''}</div></div>`).join('')}</div>` : `<p class="muted">暂无健康记录，建议在见面时向机构了解。</p>`;

  const html = `<div class="container detail-container">
    <a class="back-link" href="#/pets">${icon('chevron', 15)}返回领养中心</a>
    <div class="detail-grid">
      <div class="detail-main">
        ${gallery}
        <section class="detail-card pet-intro">
          <div class="detail-title-row"><div><div class="eyebrow">MEET ${esc(pet.name.toUpperCase())}</div><h1>${esc(pet.name)}</h1><p class="detail-sub">${speciesLabel(pet.species)} · ${esc(pet.breed || '混血')} · ${sexLabel(pet.sex)} · ${ageText(pet.ageMonth)}</p></div><div class="detail-actions"><button type="button" class="icon-btn like-btn ${pet.isFavorite ? 'liked' : ''}" data-action="fav" data-id="${pet.id}" aria-label="收藏">${icon('heart', 20)}</button><button type="button" class="icon-btn" data-action="report" data-type="PET" data-id="${pet.id}" aria-label="举报">${icon('flag', 19)}</button></div></div>
          <div class="tag-row"><span class="tag">${icon('pin', 14)}${esc(locationFull(pet))}</span><span class="tag">${sizeLabel(pet.size)}体型</span><span class="tag">${pet.viewCount} 次浏览</span><span class="tag">${pet.favoriteCount} 人收藏</span></div>
          <div class="prose">${pet.description.split('\n').filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('')}</div>
        </section>
        <section class="detail-card"><div class="card-head"><h2>健康状况</h2><span class="card-hint">${icon('shield', 15)} 由发布机构维护</span></div>${health}</section>
        <section class="detail-card"><div class="card-head"><h2>领养要求</h2></div><div class="requirements-box"><p>${esc(pet.requirements || '暂无特殊要求，请与机构沟通确认。')}</p><ul class="check-list"><li>${icon('check', 15)}年满 18 周岁，有稳定住所与收入</li><li>${icon('check', 15)}全家同意，租房需房东同意</li><li>${icon('check', 15)}接受机构回访，不弃养、不随意转送</li></ul></div></section>
      </div>
      <aside class="detail-side">
        <div class="side-card sticky-card">
          <div class="side-price"><span>领养费用</span><strong>免费</strong><small>不包含后续医疗与生活开销</small></div>
          ${cta}
          <div class="side-divider"></div>
          <div class="side-org">${avatar({ nickname: pet.owner.orgName || pet.owner.nickname, avatarColor: pet.owner.avatarColor }, 44)}<div><strong>${esc(pet.owner.orgName || pet.owner.nickname)}</strong><span>${pet.owner.orgVerified ? `${icon('check', 12)} 已认证机构` : '个人救助者'} · ${esc(orgLocation(pet.owner))}</span></div></div>
          <div class="side-meta"><span>${icon('phone', 14)}${esc(pet.owner.phone || '登录后可见')}</span><span>${icon('clock', 14)}通常 3 个工作日内回复</span></div>
          <button class="btn btn-ghost btn-block" type="button" data-action="copy-link">${icon('copy', 15)}复制分享链接</button>
        </div>
        <div class="safety-card"><div class="safety-head">${icon('shield', 18)}领养安全提示</div><p>平台不收取任何领养费用。请勿向个人转账“押金”“运费”，遇到异常请立即举报。</p></div>
      </aside>
    </div>
  </div>`;
  return { title: `${pet.name} · 待领养`, html };
}

// ---------------------------------------------------------------------------
// 文章 / 指南
// ---------------------------------------------------------------------------
async function renderArticlesPage(query) {
  const type = query.get('type') || '';
  const all = await api('/api/articles');
  const articles = type ? all.filter((a) => a.type === type) : all;
  const tabs = [['', '全部'], ['GUIDE', '领养指南'], ['STORY', '真实故事'], ['NEWS', '公益公告']];
  const featured = articles[0];
  const html = `<div class="container">
    ${pageHead('STORIES & GUIDES', '公益故事', '关于领养、陪伴与责任的真实记录。')}
    <div class="article-tabs">${tabs.map(([v, l]) => `<a href="#/articles${v ? `?type=${v}` : ''}" class="${type === v ? 'active' : ''}">${l}</a>`).join('')}</div>
    ${featured ? `<a class="featured-article" href="#/articles/${encodeURIComponent(featured.slug)}"><img src="${esc(featured.coverUrl)}" alt=""><div><span class="eyebrow">FEATURED</span><h2>${esc(featured.title)}</h2><p>${esc(featured.summary)}</p><span class="text-link">阅读全文 ${icon('arrow', 15)}</span></div></a>` : ''}
    <div class="article-grid">${articles.slice(featured ? 1 : 0).map(articleCard).join('')}</div>
    ${articles.length === 0 ? emptyState('这个分类还没有文章', '去其他分类看看吧。') : ''}
  </div>`;
  return { title: '公益故事', html };
}

async function renderArticlePage(slug) {
  const a = await api(`/api/articles/${encodeURIComponent(slug)}`);
  const related = (await api('/api/articles')).filter((x) => x.slug !== slug).slice(0, 3);
  const paragraphs = a.content.split(/\n\n+/).map((p) => {
    const lines = p.split('\n');
    if (p.includes('\n- ')) return `<ul>${lines.filter((l) => l.startsWith('- ')).map((l) => `<li>${esc(l.slice(2))}</li>`).join('')}</ul>`;
    return `<p>${lines.map(esc).join('<br>')}</p>`;
  }).join('');
  const html = `<div class="container article-page">
    <a class="back-link" href="#/articles">${icon('chevron', 15)}返回公益故事</a>
    <article class="article-full">
      <div class="article-full-head"><span class="badge badge-green">${{ GUIDE: '领养指南', STORY: '真实故事', NEWS: '公益公告' }[a.type] || '文章'}</span><h1>${esc(a.title)}</h1><p class="article-deck">${esc(a.summary)}</p><div class="article-byline"><span>${esc(a.authorName)}</span><span>${fmtDate(a.publishedAt)}</span><span>${a.readMinutes} 分钟阅读</span></div></div>
      <img class="article-hero" src="${esc(a.coverUrl)}" alt="">
      <div class="article-prose">${paragraphs}</div>
      <div class="article-end"><div>${icon('paw', 20)}<span>感谢你愿意认真了解领养</span></div><button class="btn btn-ghost btn-sm" type="button" data-action="copy-link">${icon('copy', 14)}复制链接</button></div>
    </article>
    <section class="section related"><div class="section-head"><h2>继续阅读</h2></div><div class="article-grid">${related.map(articleCard).join('')}</div></section>
  </div>`;
  return { title: a.title, html };
}

function renderGuide() {
  const faqs = [
    ['领养需要付费吗？', '平台和入驻机构不收取领养费。领养人需要承担宠物后续的疫苗、驱虫、绝育、医疗与生活费用。任何以“押金”“运费”“品种费”为由的转账请求都应拒绝并举报。'],
    ['租房可以领养吗？', '可以，但需要房东和同住人明确同意，并能提供稳定的居住环境。部分机构会要求提供租房合同或进行家访。'],
    ['没有养宠经验可以申请吗？', '可以。请如实填写经验，并说明你已了解的基础照护知识。机构会优先评估居住稳定性、时间投入和家庭共识，而不是只看经验年限。'],
    ['申请后多久有回复？', '通常 3 个工作日内。你可以在“个人中心—我的申请”查看实时状态；超过 5 个工作日可礼貌提醒机构。'],
    ['为什么申请会被拒绝？', '常见原因包括居住条件不匹配、家庭成员未达成一致、无法满足运动/陪伴需求、对医疗支出预估不足等。拒绝不代表你不好，只是彼此不适合。'],
    ['领养后还能退养吗？', '不能随意退养。如遇重大变故，应第一时间联系原救助机构，由机构协助安置，不得自行转送或遗弃。'],
  ];
  const html = `<div class="container guide-page">
    ${pageHead('ADOPTION GUIDE', '领养指南', '在点下“申请”之前，先把这份指南读完。')}
    <div class="guide-hero"><div><span class="eyebrow">READ FIRST</span><h2>领养，是一段十年左右的承诺。</h2><p>它会把沙发弄满毛，会在凌晨叫你起床，会生病、会变老。但它也会在你回家时，第一个跑到门口。</p></div><div class="guide-quote">${icon('paw', 30)}<span>“领养代替购买，<br>绝育代替捕杀。”</span></div></div>
    <div class="guide-grid">
      <section class="guide-card"><span class="step-num">01</span><h3>先确认自己</h3><p>稳定住所、全家同意、每天可投入的时间、可承担的医疗预算，缺一不可。不要因为“它好可爱”而仓促决定。</p></section>
      <section class="guide-card"><span class="step-num">02</span><h3>认真筛选</h3><p>看健康档案、性格描述和领养要求。适合别人的宠物，不一定适合你。优先选择与你的生活方式匹配的伙伴。</p></section>
      <section class="guide-card"><span class="step-num">03</span><h3>诚实沟通</h3><p>如实填写居住、经验和家庭成员情况。机构问得越细，越说明它在认真对待这条生命。</p></section>
      <section class="guide-card"><span class="step-num">04</span><h3>做好准备</h3><p>封窗、收好危险物品、准备笼舍/猫砂盆/牵引绳，预留适应期。不要急着带它见所有朋友。</p></section>
      <section class="guide-card"><span class="step-num">05</span><h3>完成交接</h3><p>签署领养协议，确认疫苗、绝育与医疗记录，交换联系方式。保留机构的回访渠道。</p></section>
      <section class="guide-card"><span class="step-num">06</span><h3>终身负责</h3><p>不弃养、不随意转送。遇到困难先联系机构。每年体检、按时免疫，让它健康地变老。</p></section>
    </div>
    <section class="faq-section"><div class="section-head"><div class="eyebrow">FAQ</div><h2>常见问题</h2></div><div class="faq-list">${faqs.map(([q, a]) => `<details class="faq"><summary>${esc(q)}${icon('down', 18)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>
    <div class="guide-cta"><div><h3>准备好了吗？</h3><p>去看看那些正在等待的它们。</p></div><a class="btn btn-primary" href="#/pets">进入领养中心 ${icon('arrow', 16)}</a></div>
  </div>`;
  return { title: '领养指南', html };
}

// ---------------------------------------------------------------------------
// 登录 / 注册
// ---------------------------------------------------------------------------
function renderLogin(query) {
  const next = query.get('next') || '/';
  const html = `<div class="auth-page"><div class="container auth-grid">
    <div class="auth-art"><div class="auth-art-inner"><span class="eyebrow light">WELCOME BACK</span><h1>欢迎回来，<br>今天也有小生命在等你。</h1><p>登录后可以收藏、提交领养申请，或进入机构工作台处理申请。</p><div class="auth-art-pets">${['pet-01.svg','pet-02.svg','pet-07.svg'].map((p, i) => `<img src="/assets/pets/${p}" alt="" class="ap-${i}">`).join('')}</div><div class="auth-quote">“领养不是拯救，是彼此选择。”<span>—— 爪伴志愿者</span></div></div></div>
    <div class="auth-panel">
      <div class="auth-panel-head"><a class="brand small" href="#/"><span class="brand-mark"><img src="/assets/logo.svg" alt="" width="28" height="28"></span><span class="brand-text"><strong>爪伴</strong></span></a><h2>登录账号</h2><p>还没有账号？<a href="#/register">立即注册</a></p></div>
      <form class="auth-form" data-form="login">
        <input type="hidden" name="next" value="${esc(next)}">
        <label class="field"><span>用户名</span><input name="username" required autocomplete="username" placeholder="请输入用户名"></label>
        <label class="field"><span>密码</span><input name="password" type="password" required autocomplete="current-password" placeholder="请输入密码"></label>
        <button class="btn btn-primary btn-block btn-lg" type="submit">登录</button>
      </form>
      <div class="demo-box"><div class="demo-head"><span>演示账号</span><small>点击自动填充</small></div><div class="demo-list"><button type="button" data-demo="adopter">领养人 adopter</button><button type="button" data-demo="rescue">机构 rescue</button><button type="button" data-demo="admin">管理员 admin</button></div><p class="demo-hint">密码：Adopter@123 / Rescue@123 / Admin@123</p></div>
      <p class="auth-fine">登录即表示你同意平台的服务条款与隐私说明。演示环境中的数据均为虚构。</p>
    </div>
  </div></div>`;
  return { title: '登录', html };
}

function renderRegister() {
  const html = `<div class="auth-page"><div class="container auth-grid">
    <div class="auth-art register-art"><div class="auth-art-inner"><span class="eyebrow light">JOIN PAW HOME</span><h1>一起，让更多<br>等待有回音。</h1><p>注册成为领养人，或申请入驻成为救助机构。我们会在 1 个工作日内审核机构资料。</p><div class="register-points"><span>${icon('check', 15)}免费使用</span><span>${icon('check', 15)}资料审核</span><span>${icon('check', 15)}回访支持</span></div><div class="auth-quote">“每一个转发，都可能是一次回家的开始。”</div></div></div>
    <div class="auth-panel">
      <div class="auth-panel-head"><a class="brand small" href="#/"><span class="brand-mark"><img src="/assets/logo.svg" alt="" width="28" height="28"></span><span class="brand-text"><strong>爪伴</strong></span></a><h2>创建账号</h2><p>已有账号？<a href="#/login">去登录</a></p></div>
      <form class="auth-form" data-form="register">
        <div class="role-switch"><label><input type="radio" name="role" value="USER" checked data-role-toggle><span>${icon('heart', 17)}我是领养人</span></label><label><input type="radio" name="role" value="INSTITUTION" data-role-toggle><span>${icon('home', 17)}我是救助机构</span></label></div>
        <div class="form-row"><label class="field"><span>用户名</span><input name="username" required minlength="3" maxlength="24" placeholder="字母/数字/下划线"></label><label class="field"><span>昵称</span><input name="nickname" required maxlength="30" placeholder="怎么称呼你"></label></div>
        <div class="form-row"><label class="field"><span>密码</span><input name="password" type="password" required minlength="8" placeholder="至少 8 位，含字母和数字"></label><label class="field"><span>确认密码</span><input name="password2" type="password" required minlength="8" placeholder="再次输入"></label></div>
        <label class="field"><span>手机号 <small>仅用于领养沟通，默认脱敏展示</small></span><input name="phone" maxlength="11" placeholder="13800000000"></label>
        <div class="org-fields" id="org-fields" hidden>
          <input type="hidden" name="orgCity" value="合肥市">
          <div class="form-row"><label class="field"><span>机构名称</span><input name="orgName" maxlength="60" placeholder="如：暖爪救助站"></label></div>
          <div class="form-row">${areaFieldHTML('orgDistrict', 'orgStreet', '蜀山区', '三里庵街道')}</div>
          <label class="field"><span>机构简介</span><textarea name="orgIntro" rows="3" maxlength="500" placeholder="介绍你的救助方向、成立时间与服务范围"></textarea></label>
        </div>
        <label class="check-field"><input type="checkbox" name="agree" required><span>我已阅读并同意《领养与隐私公约》，承诺不弃养、不买卖。</span></label>
        <button class="btn btn-primary btn-block btn-lg" type="submit">创建账号</button>
      </form>
      <p class="auth-fine">机构账号需管理员审核认证后展示认证徽章，但仍可发布宠物并等待平台审核。</p>
    </div>
  </div></div>`;
  return { title: '注册', html };
}

// ---------------------------------------------------------------------------
// 个人中心
// ---------------------------------------------------------------------------
async function renderMe(path) {
  if (!state.user) return { title: '个人中心', html: noAccess('登录后可以查看申请、收藏和通知。') };
  const [me, apps, favorites, notifications] = await Promise.all([
    api('/api/auth/me'), api('/api/me/applications'), api('/api/me/favorites'), api('/api/me/notifications'),
  ]);
  state.user = me.user; state.unread = me.unreadNotifications;
  const section = path.replace('/me', '').replace(/^\//, '') || 'overview';
  const menu = [['/me', '概览', 'dashboard', 'overview'], ['/me/applications', '我的申请', 'file', 'applications'], ['/me/favorites', '我的收藏', 'heart', 'favorites'], ['/me/notifications', '通知', 'bell', 'notifications'], ['/me/profile', '资料设置', 'user', 'profile']];
  let content = '';
  if (section === 'applications') {
    content = `<div class="panel"><div class="panel-head"><div><h2>我的领养申请</h2><p>共 ${apps.length} 条申请，点击可查看状态时间线。</p></div><a class="btn btn-primary btn-sm" href="#/pets">继续寻找</a></div>${apps.length ? `<div class="app-list">${apps.map((a) => applicationCard(a, 'me')).join('')}</div>` : emptyState('还没有申请记录', '遇到心动的它，就认真填写一份申请吧。', `<a class="btn btn-primary" href="#/pets">去领养中心</a>`)}</div>`;
  } else if (section === 'favorites') {
    content = `<div class="panel"><div class="panel-head"><div><h2>我的收藏</h2><p>${favorites.length} 只伙伴被你悄悄记下。</p></div></div>${favorites.length ? `<div class="pet-grid pet-grid-three">${favorites.map(petCard).join('')}</div>` : emptyState('收藏夹还是空的', '在宠物详情页点一下爱心，就能在这里找到它。', `<a class="btn btn-primary" href="#/pets">去逛逛</a>`)}</div>`;
  } else if (section === 'notifications') {
    content = `<div class="panel"><div class="panel-head"><div><h2>通知</h2><p>申请进度、审核结果与平台消息。</p></div><button class="btn btn-ghost btn-sm" data-action="read-all">全部标记已读</button></div><div class="notif-list">${notifications.length ? notifications.map((n) => `<div class="notif-item ${n.isRead ? '' : 'unread'}"><span class="notif-dot"></span><div><div class="notif-title">${esc(n.title)}<span>${timeAgo(n.createdAt)}</span></div><p>${esc(n.body)}</p>${n.link ? `<a href="${esc(n.link)}">查看详情 ${icon('arrow', 13)}</a>` : ''}</div></div>`).join('') : emptyState('暂时没有通知', '有新消息时会在这里提醒你。')}</div></div>`;
  } else if (section === 'profile') {
    content = `<div class="panel"><div class="panel-head"><div><h2>资料设置</h2><p>更新你的昵称、手机号与机构信息。</p></div></div><form class="form-card" data-form="profile">
      <div class="form-row"><label class="field"><span>用户名</span><input value="${esc(me.user.username)}" disabled></label><label class="field"><span>账号角色</span><input value="${me.user.role === 'INSTITUTION' ? '救助机构' : me.user.role === 'ADMIN' ? '管理员' : '领养人'}" disabled></label></div>
      <div class="form-row"><label class="field"><span>昵称</span><input name="nickname" value="${esc(me.user.nickname)}" required maxlength="30"></label><label class="field"><span>手机号</span><input name="phone" value="${esc(me.user.phone || '')}" maxlength="11"></label></div>
      ${me.user.role === 'INSTITUTION' ? `<div class="form-row"><label class="field"><span>机构名称</span><input name="orgName" value="${esc(me.user.orgName)}" maxlength="60"></label></div><div class="form-row">${areaFieldHTML('orgDistrict', 'orgStreet', me.user.orgDistrict || '蜀山区', me.user.orgStreet || '')}</div><label class="field"><span>机构简介</span><textarea name="orgIntro" rows="4" maxlength="500">${esc(me.user.orgIntro)}</textarea></label>` : ''}
      <button class="btn btn-primary" type="submit">保存资料</button>
    </form></div>`;
  } else {
    const active = apps.filter((a) => ['SUBMITTED', 'REVIEWING', 'INTERVIEW', 'APPROVED'].includes(a.status));
    const done = apps.filter((a) => a.status === 'COMPLETED');
    content = `<div class="welcome-strip"><div><div class="eyebrow">GOOD TO SEE YOU</div><h2>${greeting()}，${esc(state.user.nickname)}</h2><p>今天也有人在等一个家。你的每一次认真了解，都让相遇更近一点。</p></div><div class="welcome-mark">${icon('paw', 42)}</div></div>
      <div class="metrics-grid"><div class="metric"><span>进行中的申请</span><strong>${active.length}</strong><a href="#/me/applications">查看进度 ${icon('arrow', 13)}</a></div><div class="metric"><span>已完成的领养</span><strong>${done.length}</strong><span class="metric-note">感谢你给过的家</span></div><div class="metric"><span>收藏的伙伴</span><strong>${favorites.length}</strong><a href="#/me/favorites">打开收藏夹 ${icon('arrow', 13)}</a></div></div>
      <div class="panel"><div class="panel-head"><div><h2>最近的申请</h2><p>状态更新会同步到通知。</p></div><a class="text-link" href="#/me/applications">全部申请 ${icon('arrow', 14)}</a></div>${apps.length ? `<div class="app-list">${apps.slice(0, 3).map((a) => applicationCard(a, 'me')).join('')}</div>` : emptyState('还没有申请记录', '先去看看正在等待的它们吧。', `<a class="btn btn-primary" href="#/pets">进入领养中心</a>`)}</div>`;
  }
  return { title: '个人中心', html: dashboardShell({ user: me.user, active: section, menu, content, title: 'MY SPACE', subtitle: '个人中心' }) };
}

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function applicationCard(a, view = 'me') {
  const timeline = a.logs.slice(-3).map((l) => `<li><span>${appStatus(l.toStatus)}</span><small>${fmtDateTime(l.createdAt)}</small></li>`).join('');
  const canCancel = ['SUBMITTED', 'REVIEWING', 'INTERVIEW', 'APPROVED'].includes(a.status) && view === 'me';
  return `<article class="app-card">
    <a class="app-pet" href="#/pets/${a.petId}"><img src="${esc(a.pet?.coverUrl)}" alt=""><div><strong>${esc(a.pet?.name)}</strong><span>${a.pet ? speciesLabel(a.pet.species) : ''} · ${esc(a.pet?.district || a.pet?.city || '')}</span></div></a>
    <div class="app-status">${badge(appStatus(a.status), statusClass(a.status))}<small>${fmtDate(a.createdAt)} 提交</small></div>
    <div class="app-note">${esc(a.reviewNote || '等待机构处理中，请保持电话畅通。')}</div>
    <div class="app-actions"><button class="btn btn-ghost btn-sm" type="button" data-action="app-detail" data-id="${a.id}">查看详情</button>${canCancel ? `<button class="btn btn-text btn-sm danger-text" type="button" data-action="cancel-app" data-id="${a.id}">取消申请</button>` : ''}</div>
    <div class="app-timeline-mini"><ul>${timeline}</ul></div>
  </article>`;
}

// ---------------------------------------------------------------------------
// 机构工作台
// ---------------------------------------------------------------------------
async function renderOrg(path) {
  if (!state.user) return { title: '机构工作台', html: noAccess('登录机构账号后可以进入工作台。') };
  if (state.user.role === 'USER') return { title: '机构工作台', html: forbidden('当前账号是领养人账号。请使用机构账号（rescue / Rescue@123）登录。') };
  if (/^\/org\/pets\/(new|\d+\/edit)$/.test(path)) return renderPetForm(path);
  const section = path.replace('/org', '').replace(/^\//, '') || 'overview';
  const menu = [['/org', '工作台', 'dashboard', 'overview'], ['/org/pets', '宠物管理', 'paw', 'pets'], ['/org/applications', '领养申请', 'file', 'applications'], ['/org/profile', '机构资料', 'home', 'profile']];
  let content = '';
  let title = '机构工作台';
  if (section === 'pets') {
    const pets = await api('/api/org/pets');
    content = `<div class="panel"><div class="panel-head"><div><h2>宠物管理</h2><p>共 ${pets.length} 只，发布后需平台审核通过才会公开。</p></div><a class="btn btn-primary btn-sm" href="#/org/pets/new">${icon('plus', 16)}发布宠物</a></div>
      ${pets.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>宠物</th><th>状态</th><th>申请</th><th>浏览</th><th>更新时间</th><th>操作</th></tr></thead><tbody>${pets.map((p) => `<tr><td><div class="table-pet"><img src="${esc(p.coverUrl)}" alt=""><div><strong>${esc(p.name)}</strong><small>${speciesLabel(p.species)} · ${ageText(p.ageMonth)}</small></div></div></td><td>${badge(petStatus(p.status), statusClass(p.status))}</td><td>${p.applicationCount}</td><td>${p.viewCount}</td><td>${fmtDate(p.createdAt)}</td><td><div class="table-actions"><a class="table-link" href="#/pets/${p.id}">查看</a><a class="table-link" href="#/org/pets/${p.id}/edit">编辑</a>${['DRAFT','REJECTED','OFF_SHELF'].includes(p.status) ? `<button class="table-link" type="button" data-action="pet-submit" data-id="${p.id}">提交审核</button>` : ''}${p.status !== 'OFF_SHELF' ? `<button class="table-link danger-text" type="button" data-action="pet-delete" data-id="${p.id}">下架</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : emptyState('还没有发布宠物', '发布第一只待领养宠物，审核通过后就会出现在领养中心。', `<a class="btn btn-primary" href="#/org/pets/new">发布宠物</a>`)}</div>`;
  } else if (section === 'applications') {
    const apps = await api('/api/org/applications');
    const status = new URLSearchParams(location.hash.split('?')[1] || '').get('status') || '';
    const filtered = status ? apps.filter((a) => a.status === status) : apps;
    content = `<div class="panel"><div class="panel-head"><div><h2>领养申请</h2><p>共 ${apps.length} 条申请，及时回复会让匹配更顺利。</p></div></div><div class="tabs-row">${[['', '全部'], ['SUBMITTED', '待处理'], ['REVIEWING', '审核中'], ['INTERVIEW', '见面沟通'], ['APPROVED', '已通过'], ['COMPLETED', '已完成']].map(([v, l]) => `<a href="#/org/applications${v ? '?status=' + v : ''}" class="${status === v ? 'active' : ''}">${l}</a>`).join('')}</div>${filtered.length ? `<div class="org-app-list">${filtered.map((a) => orgApplicationRow(a)).join('')}</div>` : emptyState('这个状态下暂无申请', '切换其他状态看看。')}</div>`;
  } else if (section === 'profile') {
    const me = await api('/api/auth/me');
    content = `<div class="panel"><div class="panel-head"><div><h2>机构资料</h2><p>认证状态：${me.user.orgVerified ? badge('已认证', 'green') : badge('审核中', 'amber')}</p></div></div><form class="form-card" data-form="profile"><div class="form-row"><label class="field"><span>机构名称</span><input name="orgName" value="${esc(me.user.orgName)}" maxlength="60"></label></div><div class="form-row">${areaFieldHTML('orgDistrict', 'orgStreet', me.user.orgDistrict || '蜀山区', me.user.orgStreet || '')}</div><div class="form-row"><label class="field"><span>联系人昵称</span><input name="nickname" value="${esc(me.user.nickname)}" maxlength="30"></label><label class="field"><span>联系电话</span><input name="phone" value="${esc(me.user.phone || '')}" maxlength="11"></label></div><label class="field"><span>机构简介</span><textarea name="orgIntro" rows="4" maxlength="500">${esc(me.user.orgIntro)}</textarea></label><button class="btn btn-primary" type="submit">保存资料</button></form></div>`;
  } else {
    const stats = await api('/api/org/stats');
    const max = Math.max(stats.available, stats.pending, stats.adopted, stats.activeApps, 1);
    content = `<div class="metrics-grid four"><div class="metric"><span>发布宠物</span><strong>${stats.petCount}</strong><small>累计</small></div><div class="metric"><span>待领养</span><strong>${stats.available}</strong><small>正在展示</small></div><div class="metric"><span>待处理申请</span><strong>${stats.activeApps}</strong><a href="#/org/applications">去处理 ${icon('arrow', 13)}</a></div><div class="metric"><span>完成领养</span><strong>${stats.adopted}</strong><small>回访 ${stats.followups} 次</small></div></div>
      <div class="dash-grid"><div class="panel"><div class="panel-head"><div><h2>运营概览</h2><p>数据实时来自当前机构。</p></div></div><div class="bar-chart">${[['待领养', stats.available], ['待审核', stats.pending], ['已领养', stats.adopted], ['进行中申请', stats.activeApps]].map(([l, v]) => `<div class="bar-row"><span>${l}</span><div class="bar-track"><i style="width:${Math.round(v / max * 100)}%"></i></div><strong>${v}</strong></div>`).join('')}</div><div class="chart-note">${icon('spark', 14)} 建议优先处理「待审核」宠物与「待处理申请」，让信息保持新鲜。</div></div>
      <div class="panel"><div class="panel-head"><div><h2>快捷操作</h2></div></div><div class="quick-actions"><a href="#/org/pets/new">${icon('plus', 18)}<span>发布宠物<small>补充一只待领养</small></span></a><a href="#/org/applications">${icon('file', 18)}<span>处理申请<small>${stats.activeApps} 条待跟进</small></span></a><a href="#/org/pets">${icon('paw', 18)}<span>宠物管理<small>编辑资料与健康记录</small></span></a></div></div></div>
      <div class="panel"><div class="panel-head"><div><h2>最近申请</h2><p>按提交时间倒序。</p></div><a class="text-link" href="#/org/applications">全部 ${icon('arrow', 14)}</a></div>${stats.recent.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>申请人</th><th>宠物</th><th>状态</th><th>提交时间</th><th></th></tr></thead><tbody>${stats.recent.map((a) => `<tr><td>${esc(a.applicant?.nickname)}</td><td>${esc(a.pet?.name)}</td><td>${badge(appStatus(a.status), statusClass(a.status))}</td><td>${fmtDate(a.createdAt)}</td><td><button class="table-link" data-action="app-detail" data-id="${a.id}">查看</button></td></tr>`).join('')}</tbody></table></div>` : emptyState('暂无申请', '宠物公开后，申请会出现在这里。')}</div>`;
  }
  return { title, html: dashboardShell({ user: state.user, active: section, menu, content, title: 'RESCUE CONSOLE', subtitle: title }) };
}

function orgApplicationRow(a) {
  const actions = [];
  if (a.status === 'SUBMITTED') actions.push(`<button class="btn btn-primary btn-sm" data-action="transition-open" data-id="${a.id}" data-act="review">开始审核</button>`);
  if (a.status === 'REVIEWING') actions.push(`<button class="btn btn-primary btn-sm" data-action="transition-open" data-id="${a.id}" data-act="interview">约见面</button>`);
  if (a.status === 'INTERVIEW') actions.push(`<button class="btn btn-primary btn-sm" data-action="transition-open" data-id="${a.id}" data-act="approve">通过</button><button class="btn btn-ghost btn-sm" data-action="transition-open" data-id="${a.id}" data-act="reject">拒绝</button>`);
  if (a.status === 'APPROVED') actions.push(`<button class="btn btn-primary btn-sm" data-action="transition-open" data-id="${a.id}" data-act="complete">完成交接</button>`);
  if (a.status === 'COMPLETED') actions.push(`<button class="btn btn-ghost btn-sm" data-action="followup-open" data-id="${a.id}">新增回访</button>`);
  return `<div class="org-app"><div class="org-app-main"><div class="table-pet"><img src="${esc(a.pet?.coverUrl)}" alt=""><div><strong>${esc(a.pet?.name)}</strong><small>${esc(a.applicant?.nickname)} · ${fmtDateTime(a.createdAt)}</small></div></div><div class="org-app-reason">${esc(a.reason).slice(0, 90)}${a.reason.length > 90 ? '…' : ''}</div></div><div class="org-app-side">${badge(appStatus(a.status), statusClass(a.status))}<div class="table-actions"><button class="table-link" data-action="app-detail" data-id="${a.id}">详情</button>${actions.join('')}</div></div></div>`;
}

async function renderPetForm(path) {
  const isNew = path.endsWith('/new');
  const id = isNew ? null : Number(path.split('/')[3]);
  const pet = isNew ? null : await api(`/api/pets/${id}`);
  if (!isNew && pet.isOwner === false && state.user.role !== 'ADMIN') return { title: '编辑宠物', html: forbidden('只能编辑自己发布的宠物。') };
  state.currentPet = pet;
  state.petFormImages = pet ? [...pet.images] : [];
  const health = pet?.healthRecords || [];
  const html = `<div class="container narrow-container">
    <a class="back-link" href="#/org/pets">${icon('chevron', 15)}返回宠物管理</a>
    <div class="form-page-head"><div class="eyebrow">${isNew ? 'NEW PET' : 'EDIT PET'}</div><h1>${isNew ? '发布一只待领养宠物' : `编辑「${esc(pet.name)}」`}</h1><p>信息越完整，越容易遇到合适的人。提交后由平台审核。</p></div>
    <form class="pet-form panel" data-form="pet" data-id="${id || ''}">
      <section class="form-section"><h2>基本信息</h2><div class="form-row three"><label class="field"><span>名字 *</span><input name="name" required maxlength="30" value="${esc(pet?.name || '')}" placeholder="如：奶糖"></label><label class="field"><span>种类 *</span><select name="species"><option value="CAT" ${pet?.species === 'CAT' ? 'selected' : ''}>猫咪</option><option value="DOG" ${pet?.species === 'DOG' ? 'selected' : ''}>狗狗</option></select></label><label class="field"><span>品种</span><input name="breed" maxlength="40" value="${esc(pet?.breed || '')}" placeholder="如：中华田园猫"></label></div>
      <div class="form-row three"><label class="field"><span>性别 *</span><select name="sex"><option value="FEMALE" ${pet?.sex === 'FEMALE' ? 'selected' : ''}>女孩</option><option value="MALE" ${pet?.sex === 'MALE' ? 'selected' : ''}>男孩</option></select></label><label class="field"><span>年龄（月）*</span><input name="ageMonth" type="number" min="1" max="300" required value="${pet?.ageMonth || 12}"></label><label class="field"><span>体型 *</span><select name="size"><option value="SMALL" ${pet?.size === 'SMALL' ? 'selected' : ''}>小型</option><option value="MEDIUM" ${pet?.size === 'MEDIUM' ? 'selected' : ''}>中型</option><option value="LARGE" ${pet?.size === 'LARGE' ? 'selected' : ''}>大型</option></select></label></div>
      <div class="form-row three">${areaFieldHTML('district', 'street', pet?.district || '蜀山区', pet?.street || '')}<label class="field"><span>领养要求</span><input name="requirements" maxlength="1500" value="${esc(pet?.requirements || '')}" placeholder="如：封窗、全家同意、接受回访"></label></div>
      <label class="field"><span>它的故事 * <small>至少 20 字，写清楚性格、习惯与健康状况</small></span><textarea name="description" rows="6" required minlength="20" maxlength="3000" placeholder="它从哪里来？性格如何？喜欢什么？有什么需要注意的地方？">${esc(pet?.description || '')}</textarea></label></section>
      <section class="form-section"><div class="form-section-head"><h2>宠物照片</h2><span>1—6 张，首图为封面，单张不超过 5MB</span></div><div id="image-previews" class="image-previews"></div><label class="upload-box"><input id="pet-image-input" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden>${icon('image', 26)}<strong>点击上传照片</strong><span>支持 JPG / PNG / WebP</span></label></section>
      <section class="form-section"><div class="form-section-head"><h2>健康记录</h2><button class="btn btn-ghost btn-sm" type="button" data-action="add-health">${icon('plus', 14)}添加记录</button></div><div id="health-rows" class="health-rows">${health.map(healthRowHTML).join('')}</div><p class="form-hint">健康记录会按日期倒序展示在宠物详情页，建议至少填写疫苗与体检。</p></section>
      <div class="form-actions"><a class="btn btn-ghost" href="#/org/pets">取消</a><button class="btn btn-dark" type="submit" name="action" value="draft">保存草稿</button><button class="btn btn-primary" type="submit" name="action" value="pending">${isNew ? '提交审核' : '保存并提交审核'}</button></div>
    </form>
  </div>`;
  setTimeout(renderImagePreviews, 0);
  return { title: isNew ? '发布宠物' : '编辑宠物', html };
}

function healthRowHTML(h = {}) {
  return `<div class="health-row"><select name="h_type"><option value="VACCINE" ${h.type === 'VACCINE' ? 'selected' : ''}>疫苗</option><option value="DEWORM" ${h.type === 'DEWORM' ? 'selected' : ''}>驱虫</option><option value="NEUTER" ${h.type === 'NEUTER' ? 'selected' : ''}>绝育</option><option value="CHECKUP" ${h.type === 'CHECKUP' ? 'selected' : ''}>体检</option><option value="OTHER" ${h.type === 'OTHER' ? 'selected' : ''}>其他</option></select><input name="h_date" type="date" value="${esc((h.recordDate || '').slice(0, 10))}" required><input name="h_title" placeholder="记录标题，如：完成猫三联" value="${esc(h.title || '')}" required><input name="h_desc" placeholder="补充说明" value="${esc(h.description || '')}"><button type="button" class="icon-btn health-remove" data-action="remove-health" aria-label="删除记录">${icon('close', 15)}</button></div>`;
}

function renderImagePreviews() {
  const box = document.getElementById('image-previews');
  if (!box) return;
  box.innerHTML = state.petFormImages.map((src, i) => `<div class="image-preview ${i === 0 ? 'cover' : ''}"><img src="${esc(src)}" alt=""><span>${i === 0 ? '封面' : i + 1}</span><button type="button" data-action="remove-image" data-src="${esc(src)}" aria-label="删除">${icon('close', 13)}</button></div>`).join('');
}

// ---------------------------------------------------------------------------
// 管理后台
// ---------------------------------------------------------------------------
async function renderAdmin(path) {
  if (!state.user) return { title: '管理后台', html: noAccess('请使用管理员账号登录。') };
  if (state.user.role !== 'ADMIN') return { title: '管理后台', html: forbidden('当前账号没有管理员权限。请使用 admin / Admin@123 登录。') };
  if (path === '/admin/articles/new') return renderArticleEditor(null);
  if (/^\/admin\/articles\/\d+\/edit$/.test(path)) return renderArticleEditor(Number(path.split('/')[3]));
  const section = path.replace('/admin', '').replace(/^\//, '') || 'overview';
  const menu = [['/admin', '数据看板', 'dashboard', 'overview'], ['/admin/pets', '宠物审核', 'paw', 'pets'], ['/admin/reports', '举报处理', 'flag', 'reports'], ['/admin/users', '用户与机构', 'users', 'users'], ['/admin/articles', '内容管理', 'file', 'articles']];
  let content = '';
  let title = '管理后台';
  if (section === 'pets') {
    const status = new URLSearchParams(location.hash.split('?')[1] || '').get('status') || 'PENDING';
    const pets = await api(`/api/admin/pets?status=${status}`);
    content = `<div class="panel"><div class="panel-head"><div><h2>宠物审核</h2><p>审核通过后宠物才会出现在领养中心。</p></div><div class="tabs-row compact">${[['PENDING', '待审核'], ['AVAILABLE', '已上架'], ['REJECTED', '已驳回'], ['OFF_SHELF', '已下架']].map(([v, l]) => `<a href="#/admin/pets?status=${v}" class="${status === v ? 'active' : ''}">${l}</a>`).join('')}</div></div>
      ${pets.length ? `<div class="audit-list">${pets.map((p) => `<div class="audit-item"><a class="table-pet" href="#/pets/${p.id}"><img src="${esc(p.coverUrl)}" alt=""><div><strong>${esc(p.name)}</strong><small>${esc(p.owner?.orgName || p.owner?.nickname)} · ${speciesLabel(p.species)} · ${ageText(p.ageMonth)} · ${esc(locationShort(p))}</small></div></a><div class="audit-meta">${badge(petStatus(p.status), statusClass(p.status))}<small>${fmtDate(p.createdAt)}</small></div><div class="table-actions"><a class="table-link" href="#/pets/${p.id}">预览</a>${p.status === 'PENDING' ? `<button class="btn btn-primary btn-sm" data-action="admin-pet-audit" data-id="${p.id}" data-decision="APPROVE">通过</button><button class="btn btn-ghost btn-sm" data-action="admin-pet-audit" data-id="${p.id}" data-decision="REJECT">驳回</button>` : ''}${p.status === 'AVAILABLE' ? `<button class="table-link danger-text" data-action="admin-pet-audit" data-id="${p.id}" data-decision="OFF_SHELF">下架</button>` : ''}</div></div>`).join('')}</div>` : emptyState('当前没有待处理宠物', '切换状态查看其他记录。')}</div>`;
  } else if (section === 'reports') {
    const reports = await api('/api/admin/reports');
    content = `<div class="panel"><div class="panel-head"><div><h2>举报处理</h2><p>受理宠物举报会同时下架该宠物。</p></div></div>${reports.length ? `<div class="report-list">${reports.map((r) => `<div class="report-item"><div class="report-icon">${icon('flag', 18)}</div><div class="report-main"><div class="report-title"><strong>${esc(r.reasonType)}</strong>${badge(r.status === 'PENDING' ? '待处理' : r.status === 'ACCEPTED' ? '已受理' : '已驳回', r.status === 'PENDING' ? 'amber' : r.status === 'ACCEPTED' ? 'green' : 'gray')}</div><p>${esc(r.description)}</p><small>${r.targetType === 'PET' ? '宠物' : r.targetType === 'USER' ? '用户' : '文章'}：${esc(r.targetName || '#' + r.targetId)} · 举报人 ${esc(r.reporterName)} · ${fmtDate(r.createdAt)}</small>${r.handleNote ? `<div class="report-handle">处理意见：${esc(r.handleNote)}</div>` : ''}</div><div class="report-actions">${r.status === 'PENDING' ? `<button class="btn btn-primary btn-sm" data-action="admin-report" data-id="${r.id}" data-act="ACCEPT">受理</button><button class="btn btn-ghost btn-sm" data-action="admin-report" data-id="${r.id}" data-act="REJECT">驳回</button>` : `<span class="muted">${fmtDate(r.handledAt)}</span>`}</div></div>`).join('')}</div>` : emptyState('暂无举报', '平台目前很安静。')}</div>`;
  } else if (section === 'users') {
    const q = new URLSearchParams(location.hash.split('?')[1] || '').get('q') || '';
    const users = await api(`/api/admin/users?q=${encodeURIComponent(q)}`);
    content = `<div class="panel"><div class="panel-head"><div><h2>用户与机构</h2><p>共 ${users.length} 个账号。停用后该账号会立即退出登录。</p></div><form class="inline-search" data-form="admin-user-search"><input name="q" value="${esc(q)}" placeholder="搜索用户名 / 昵称 / 机构"><button class="btn btn-ghost btn-sm">搜索</button></form></div><div class="table-wrap"><table class="data-table"><thead><tr><th>账号</th><th>角色</th><th>状态</th><th>数据</th><th>注册时间</th><th>操作</th></tr></thead><tbody>${users.map((u) => `<tr><td><div class="table-user">${avatar(u, 32)}<div><strong>${esc(u.nickname)}</strong><small>@${esc(u.username)} ${u.orgName ? '· ' + esc(u.orgName) : ''}</small></div></div></td><td>${u.role === 'ADMIN' ? '管理员' : u.role === 'INSTITUTION' ? '机构' : '领养人'}</td><td>${u.status === 'ACTIVE' ? badge('正常', 'green') : badge('已停用', 'red')}${u.role === 'INSTITUTION' ? (u.orgVerified ? badge('已认证', 'blue') : badge('待认证', 'amber')) : ''}</td><td><small>宠物 ${u.petCount} · 申请 ${u.applicationCount}</small></td><td>${fmtDate(u.createdAt)}</td><td><div class="table-actions">${u.role === 'INSTITUTION' ? `<button class="table-link" data-action="admin-verify" data-id="${u.id}" data-verified="${u.orgVerified ? '0' : '1'}">${u.orgVerified ? '取消认证' : '认证'}</button>` : ''}${u.id !== state.user.id ? `<button class="table-link ${u.status === 'ACTIVE' ? 'danger-text' : ''}" data-action="admin-user-status" data-id="${u.id}" data-status="${u.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'}">${u.status === 'ACTIVE' ? '停用' : '启用'}</button>` : '<span class="muted">当前账号</span>'}</div></td></tr>`).join('')}</tbody></table></div></div>`;
  } else if (section === 'articles') {
    const articles = await api('/api/admin/articles');
    content = `<div class="panel"><div class="panel-head"><div><h2>内容管理</h2><p>共 ${articles.length} 篇内容。下线后前台不可见。</p></div><a class="btn btn-primary btn-sm" href="#/admin/articles/new">${icon('plus', 15)}新建文章</a></div><div class="table-wrap"><table class="data-table"><thead><tr><th>标题</th><th>类型</th><th>状态</th><th>发布时间</th><th>操作</th></tr></thead><tbody>${articles.map((a) => `<tr><td><strong>${esc(a.title)}</strong><br><small>${esc(a.summary).slice(0, 50)}…</small></td><td>${a.type === 'GUIDE' ? '指南' : a.type === 'STORY' ? '故事' : '公告'}</td><td>${a.status === 'PUBLISHED' ? badge('已发布', 'green') : a.status === 'DRAFT' ? badge('草稿', 'gray') : badge('已下线', 'red')}</td><td>${fmtDate(a.publishedAt)}</td><td><div class="table-actions"><a class="table-link" href="#/articles/${encodeURIComponent(a.slug)}">预览</a><a class="table-link" href="#/admin/articles/${a.id}/edit">编辑</a><button class="table-link" data-action="article-status" data-id="${a.id}" data-status="${a.status === 'PUBLISHED' ? 'OFFLINE' : 'PUBLISHED'}">${a.status === 'PUBLISHED' ? '下线' : '发布'}</button></div></td></tr>`).join('')}</tbody></table></div></div>`;
  } else {
    const stats = await api('/api/admin/stats');
    const maxMonth = Math.max(...stats.monthly.map((m) => m.count), 1);
    content = `<div class="metrics-grid four"><div class="metric"><span>注册用户</span><strong>${stats.users}</strong><small>${stats.orgs} 家机构</small></div><div class="metric"><span>宠物总数</span><strong>${stats.pets}</strong><small>${stats.available} 只待领养</small></div><div class="metric"><span>累计申请</span><strong>${stats.applications}</strong><small>${stats.completedApplications} 条完成</small></div><div class="metric"><span>待办</span><strong>${stats.todoTotal}</strong><small>${stats.pendingPets} 宠物 · ${stats.pendingReports} 举报 · ${stats.pendingOrgs} 机构</small></div></div>
      <div class="dash-grid"><div class="panel"><div class="panel-head"><div><h2>近 6 个月申请</h2><p>按提交月份统计。</p></div></div><div class="month-chart">${stats.monthly.map((m) => `<div class="month-col"><span>${m.count}</span><div class="month-bar" style="height:${Math.max(8, Math.round(m.count / maxMonth * 130))}px"></div><small>${m.month.slice(5)} 月</small></div>`).join('') || '<p class="muted">暂无数据</p>'}</div><div class="chart-note">${icon('spark', 14)} 领养完成率 ${stats.adoptionRate}% · 回访 ${stats.followups} 次</div></div>
      <div class="panel"><div class="panel-head"><div><h2>待办清单</h2><p>优先处理会影响前台展示的事项。</p></div></div><div class="todo-list"><a href="#/admin/pets?status=PENDING"><span>${icon('paw', 17)}宠物审核</span><strong>${stats.pendingPets}</strong></a><a href="#/admin/reports"><span>${icon('flag', 17)}举报处理</span><strong>${stats.pendingReports}</strong></a><a href="#/admin/users"><span>${icon('users', 17)}机构认证</span><strong>${stats.pendingOrgs}</strong></a></div><div class="panel-sub"><h3>最近操作</h3>${stats.recentAudit.slice(0, 5).map((l) => `<div class="audit-line"><span>${esc(l.actor_name || '系统')}</span><p>${esc(l.detail)}</p><small>${fmtDateTime(l.created_at)}</small></div>`).join('')}</div></div></div>
      <div class="panel"><div class="panel-head"><div><h2>物种分布</h2><p>当前全部宠物档案。</p></div></div><div class="bar-chart">${stats.species.map((s) => `<div class="bar-row"><span>${s.species === 'CAT' ? '猫咪' : '狗狗'}</span><div class="bar-track"><i style="width:${Math.round(s.count / Math.max(1, stats.pets) * 100)}%"></i></div><strong>${s.count}</strong></div>`).join('')}</div></div>`;
  }
  return { title, html: dashboardShell({ user: state.user, active: section, menu, content, title: 'ADMIN CONSOLE', subtitle: title }) };
}

async function renderArticleEditor(id) {
  const article = id ? (await api('/api/admin/articles')).find((a) => a.id === id) : null;
  if (id && !article) return { title: '编辑文章', html: forbidden('文章不存在。') };
  const covers = Array.from({ length: 12 }, (_, i) => `/assets/pets/pet-${String(i + 1).padStart(2, '0')}.svg`);
  const html = `<div class="container narrow-container"><a class="back-link" href="#/admin/articles">${icon('chevron', 15)}返回内容管理</a><div class="form-page-head"><div class="eyebrow">CONTENT EDITOR</div><h1>${article ? '编辑文章' : '新建文章'}</h1><p>用清楚、克制的语言，讲清楚领养这件事。</p></div><form class="panel form-card" data-form="article" data-id="${article?.id || ''}"><div class="form-row"><label class="field"><span>标题 *</span><input name="title" required maxlength="100" value="${esc(article?.title || '')}"></label><label class="field"><span>类型 *</span><select name="type"><option value="GUIDE" ${article?.type === 'GUIDE' ? 'selected' : ''}>领养指南</option><option value="STORY" ${article?.type === 'STORY' ? 'selected' : ''}>真实故事</option><option value="NEWS" ${article?.type === 'NEWS' ? 'selected' : ''}>公益公告</option></select></label></div><label class="field"><span>摘要 *</span><textarea name="summary" rows="2" required maxlength="300">${esc(article?.summary || '')}</textarea></label><label class="field"><span>封面</span><select name="coverUrl">${covers.map((c) => `<option value="${c}" ${article?.coverUrl === c ? 'selected' : ''}>${c.split('/').pop()}</option>`).join('')}</select></label><label class="field"><span>正文 * <small>段落之间空一行</small></span><textarea name="content" rows="16" required minlength="20">${esc(article?.content || '')}</textarea></label><label class="field"><span>状态</span><select name="status"><option value="PUBLISHED" ${article?.status === 'PUBLISHED' ? 'selected' : ''}>发布</option><option value="DRAFT" ${article?.status === 'DRAFT' ? 'selected' : ''}>草稿</option><option value="OFFLINE" ${article?.status === 'OFFLINE' ? 'selected' : ''}>下线</option></select></label><div class="form-actions"><a class="btn btn-ghost" href="#/admin/articles">取消</a><button class="btn btn-primary" type="submit">保存文章</button></div></form></div>`;
  return { title: article ? '编辑文章' : '新建文章', html };
}

// ---------------------------------------------------------------------------
// 弹窗
// ---------------------------------------------------------------------------
function openModal({ title, body, footer = '', size = '' }) {
  modalRoot.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal-card ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" type="button" data-action="close-modal" aria-label="关闭">${icon('close', 20)}</button></div><div class="modal-body">${body}</div>${footer ? `<div class="modal-foot">${footer}</div>` : ''}</div></div>`;
  document.body.classList.add('modal-open');
  setTimeout(() => modalRoot.querySelector('input,textarea,select')?.focus(), 50);
}
function closeModal() {
  modalRoot.innerHTML = '';
  document.body.classList.remove('modal-open');
}

function openApplyModal(petId) {
  const pet = state.currentPet;
  openModal({
    title: `申请领养「${pet?.name || ''}」`,
    size: 'wide',
    body: `<div class="modal-intro">${icon('heart', 20)}<p>请认真填写。机构会据此判断你是否适合照顾它，信息仅用于领养审核。</p></div><form id="apply-form" class="form-card" data-form="apply" data-id="${petId}">
      <label class="field"><span>为什么想领养它？* <small>至少 10 字</small></span><textarea name="reason" rows="4" required minlength="10" maxlength="1000" placeholder="说说你的动机、生活安排和你能提供的陪伴"></textarea></label>
      <div class="form-row"><label class="field"><span>居住情况 *</span><input name="housing" required minlength="5" maxlength="500" placeholder="如：整租一居室，已封窗"></label><label class="field"><span>养宠经验 *</span><input name="experience" required minlength="2" maxlength="500" placeholder="如：养猫 3 年，了解科学喂养"></label></div>
      <label class="field"><span>联系电话 *</span><input name="phone" required maxlength="11" value="${esc(state.user?.phone || '')}" placeholder="用于机构联系"></label>
      <label class="check-field"><input type="checkbox" name="agree" required><span>我承诺不弃养、不随意转送，接受机构回访；如遇重大变故第一时间联系机构。</span></label>
      <div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="close-modal">取消</button><button class="btn btn-primary" type="submit">提交申请</button></div>
    </form>`,
  });
}

function openReportModal(type, id) {
  const label = type === 'PET' ? '宠物' : type === 'USER' ? '用户' : '文章';
  openModal({
    title: `举报这个${label}`,
    body: `<form class="form-card" data-form="report" data-type="${type}" data-id="${id}"><label class="field"><span>举报原因 *</span><select name="reasonType"><option>信息不实</option><option>健康问题</option><option>描述误导</option><option>涉嫌买卖</option><option>不当内容</option><option>其他</option></select></label><label class="field"><span>具体说明 * <small>至少 10 字</small></span><textarea name="description" rows="5" required minlength="10" maxlength="1000" placeholder="请描述你看到的问题，便于管理员核查"></textarea></label><p class="form-hint">恶意举报会被记录。管理员会在 3 个工作日内处理。</p><div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="close-modal">取消</button><button class="btn btn-primary" type="submit">提交举报</button></div></form>`,
  });
}

function openTransitionModal(appId, action) {
  const cfg = {
    review: ['开始审核', '确认开始处理这条申请？可以补充一句备注。', '开始审核', false],
    interview: ['约见面', '记录沟通方式或见面时间，方便双方准备。', '确认进入见面', false],
    approve: ['通过申请', '通过后宠物会被锁定，其他申请将无法再通过。请确认已完成家访与沟通。', '确认通过', true],
    reject: ['拒绝申请', '请填写具体、友善的原因，申请人会看到这段说明。', '确认拒绝', true],
    complete: ['完成交接', '确认已完成线下交接、协议签署与物资移交。完成后宠物状态将变为“已回家”。', '确认完成', true],
  }[action];
  openModal({
    title: cfg[0],
    body: `<form class="form-card" data-form="transition" data-id="${appId}" data-act="${action}"><div class="modal-intro">${icon(action === 'reject' ? 'flag' : 'check', 20)}<p>${esc(cfg[1])}</p></div><label class="field"><span>${cfg[3] ? '备注 / 原因 *' : '备注'}</span><textarea name="note" rows="4" ${cfg[3] ? 'required minlength="2"' : ''} maxlength="500" placeholder="写清楚下一步安排或原因"></textarea></label><div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="close-modal">取消</button><button class="btn ${action === 'reject' ? 'btn-danger' : 'btn-primary'}" type="submit">${cfg[2]}</button></div></form>`,
  });
}

function openFollowupModal(appId) {
  openModal({
    title: '新增回访记录',
    body: `<form class="form-card" data-form="followup" data-id="${appId}"><label class="field"><span>回访日期 *</span><input type="date" name="followDate" required value="${new Date().toISOString().slice(0, 10)}"></label><label class="field"><span>回访方式 *</span><select name="method"><option value="PHONE">电话</option><option value="WECHAT">微信 / 视频</option><option value="VISIT">上门</option><option value="OTHER">其他</option></select></label><label class="field"><span>回访情况 * <small>至少 5 字</small></span><textarea name="conditionNote" rows="4" required minlength="5" maxlength="1000" placeholder="精神、饮食、排泄、适应情况、是否需要支持"></textarea></label><label class="field"><span>下次回访日期</span><input type="date" name="nextDate"></label><div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="close-modal">取消</button><button class="btn btn-primary" type="submit">保存回访</button></div></form>`,
  });
}

function openAuditModal(petId, decision) {
  const isReject = decision === 'REJECT';
  openModal({
    title: isReject ? '驳回宠物发布' : '下架宠物',
    body: `<form class="form-card" data-form="admin-pet-audit" data-id="${petId}" data-decision="${decision}"><div class="modal-intro">${icon(isReject ? 'flag' : 'shield', 20)}<p>${isReject ? '请写清楚需要补充或修改的内容，发布者会看到这段意见。' : '下架后该宠物将从领养中心移除，可稍后恢复。'}</p></div><label class="field"><span>${isReject ? '驳回原因 *' : '下架原因 *'}</span><textarea name="note" rows="4" required minlength="2" maxlength="500"></textarea></label><div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="close-modal">取消</button><button class="btn ${isReject ? 'btn-danger' : 'btn-primary'}" type="submit">${isReject ? '确认驳回' : '确认下架'}</button></div></form>`,
  });
}

async function openAppDetail(appId) {
  try {
    const a = await api(`/api/applications/${appId}`);
    const logs = a.logs.map((l) => `<div class="timeline-item"><span class="timeline-dot">${icon('check', 13)}</span><div class="timeline-content"><div class="timeline-top"><strong>${appStatus(l.toStatus)}</strong><span>${fmtDateTime(l.createdAt)}</span></div><p>${esc(l.note || '状态更新')}</p><small>操作人：${esc(l.operatorName || '系统')}</small></div></div>`).join('');
    const followups = a.followUps.length ? `<div class="followup-list">${a.followUps.map((f) => `<div class="followup"><strong>${fmtDate(f.followDate)} · ${({ PHONE: '电话', WECHAT: '微信', VISIT: '上门', OTHER: '其他' })[f.method] || f.method}</strong><p>${esc(f.conditionNote)}</p>${f.nextDate ? `<small>下次：${fmtDate(f.nextDate)}</small>` : ''}</div>`).join('')}</div>` : '<p class="muted">暂无回访记录。</p>';
    openModal({
      title: `申请详情 · ${a.pet?.name || ''}`,
      size: 'wide',
      body: `<div class="app-detail-head"><div class="table-pet"><img src="${esc(a.pet?.coverUrl)}" alt=""><div><strong>${esc(a.pet?.name)}</strong><small>${esc(a.applicant?.nickname)} 提交于 ${fmtDateTime(a.createdAt)}</small></div></div>${badge(appStatus(a.status), statusClass(a.status))}</div>
        <div class="detail-block"><h3>申请理由</h3><p>${esc(a.reason)}</p></div><div class="form-row"><div class="detail-block"><h3>居住情况</h3><p>${esc(a.housing)}</p></div><div class="detail-block"><h3>养宠经验</h3><p>${esc(a.experience)}</p></div></div><div class="detail-block"><h3>联系方式</h3><p>${esc(a.phone)}</p></div>
        <div class="detail-block"><h3>状态时间线</h3><div class="timeline">${logs}</div></div><div class="detail-block"><h3>回访记录</h3>${followups}</div>`,
    });
  } catch (error) { toast(error.message, 'error'); }
}

// ---------------------------------------------------------------------------
// 事件处理
// ---------------------------------------------------------------------------
document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action],[data-demo]');
  if (!target) return;
  if (target.dataset.demo) {
    const demo = { admin: ['admin', 'Admin@123'], rescue: ['rescue', 'Rescue@123'], adopter: ['adopter', 'Adopter@123'] }[target.dataset.demo];
    const form = document.querySelector('form[data-form="login"]');
    if (form && demo) { form.querySelector('[name=username]').value = demo[0]; form.querySelector('[name=password]').value = demo[1]; toast('已填入演示账号，点击登录即可', 'info'); }
    return;
  }
  const action = target.dataset.action;
  try {
    if (action === 'toggle-mobile') document.getElementById('site-nav')?.classList.toggle('open');
    else if (action === 'logout') { await api('/api/auth/logout', { method: 'POST' }); state.user = null; state.unread = 0; toast('已退出登录', 'success'); go('/'); }
    else if (action === 'retry') render();
    else if (action === 'modal-backdrop') { if (event.target === target) closeModal(); }
    else if (action === 'close-modal') closeModal();
    else if (action === 'copy-link') {
      await navigator.clipboard.writeText(location.href.replace(location.hash, '') + location.hash);
      toast('链接已复制', 'success');
    }
    else if (action === 'gallery') {
      const main = document.getElementById('gallery-main');
      if (main) main.src = target.dataset.src;
      document.querySelectorAll('.gallery-thumb').forEach((b) => b.classList.toggle('active', b === target));
    }
    else if (action === 'fav') {
      if (!state.user) { go(`/login?next=${encodeURIComponent(location.hash.replace(/^#/, ''))}`); return; }
      const liked = target.classList.contains('liked');
      await api(`/api/pets/${target.dataset.id}/favorite`, { method: liked ? 'DELETE' : 'POST' });
      target.classList.toggle('liked', !liked);
      toast(liked ? '已取消收藏' : '已收藏', 'success');
    }
    else if (action === 'apply') {
      if (!state.user) { go(`/login?next=${encodeURIComponent(location.hash.replace(/^#/, ''))}`); return; }
      openApplyModal(target.dataset.id);
    }
    else if (action === 'report') openReportModal(target.dataset.type, target.dataset.id);
    else if (action === 'cancel-app') {
      if (!confirm('确定取消这条领养申请吗？取消后可以重新申请。')) return;
      await api(`/api/applications/${target.dataset.id}/transition`, { method: 'POST', body: { action: 'cancel', note: '申请人主动取消' } });
      toast('申请已取消', 'success'); render();
    }
    else if (action === 'transition-open') openTransitionModal(target.dataset.id, target.dataset.act);
    else if (action === 'followup-open') openFollowupModal(target.dataset.id);
    else if (action === 'app-detail') openAppDetail(target.dataset.id);
    else if (action === 'add-health') {
      document.getElementById('health-rows')?.insertAdjacentHTML('beforeend', healthRowHTML());
    }
    else if (action === 'remove-health') target.closest('.health-row')?.remove();
    else if (action === 'remove-image') {
      state.petFormImages = state.petFormImages.filter((x) => x !== target.dataset.src);
      renderImagePreviews();
    }
    else if (action === 'read-all') { await api('/api/me/notifications/read-all', { method: 'POST' }); state.unread = 0; toast('已全部标记为已读', 'success'); render(); }
    else if (action === 'pet-submit') {
      await api(`/api/pets/${target.dataset.id}/submit`, { method: 'POST' });
      toast('已提交审核', 'success'); render();
    }
    else if (action === 'pet-delete') {
      if (!confirm('确定下架这只宠物吗？下架后前台将不再展示。')) return;
      await api(`/api/pets/${target.dataset.id}`, { method: 'DELETE' });
      toast('已下架', 'success'); render();
    }
    else if (action === 'admin-pet-audit') {
      if (target.dataset.decision === 'APPROVE') {
        if (!confirm('确认通过这只宠物的发布审核？')) return;
        await api(`/api/admin/pets/${target.dataset.id}/audit`, { method: 'POST', body: { action: 'APPROVE', note: '资料完整，审核通过' } });
        toast('已通过审核', 'success'); render();
      } else openAuditModal(target.dataset.id, target.dataset.decision);
    }
    else if (action === 'admin-report') {
      openModal({
        title: target.dataset.act === 'ACCEPT' ? '受理举报' : '驳回举报',
        body: `<form class="form-card" data-form="admin-report" data-id="${target.dataset.id}" data-act="${target.dataset.act}"><div class="modal-intro">${icon('flag', 20)}<p>${target.dataset.act === 'ACCEPT' ? '受理后，如果举报对象是宠物，将同时下架该宠物。' : '请说明驳回理由，举报人会看到处理意见。'}</p></div><label class="field"><span>处理意见 *</span><textarea name="note" rows="4" required minlength="2" maxlength="500"></textarea></label><div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="close-modal">取消</button><button class="btn ${target.dataset.act === 'ACCEPT' ? 'btn-primary' : 'btn-ghost'}" type="submit">确认</button></div></form>`,
      });
    }
    else if (action === 'admin-user-status') {
      const status = target.dataset.status;
      if (status === 'DISABLED' && !confirm('停用后该账号会立即退出登录，确定继续？')) return;
      await api(`/api/admin/users/${target.dataset.id}/status`, { method: 'PATCH', body: { status } });
      toast(status === 'DISABLED' ? '账号已停用' : '账号已启用', 'success'); render();
    }
    else if (action === 'admin-verify') {
      await api(`/api/admin/users/${target.dataset.id}/verify`, { method: 'PATCH', body: { verified: target.dataset.verified === '1' } });
      toast('机构认证状态已更新', 'success'); render();
    }
    else if (action === 'article-status') {
      await api(`/api/admin/articles/${target.dataset.id}/status`, { method: 'PATCH', body: { status: target.dataset.status } });
      toast('文章状态已更新', 'success'); render();
    }
  } catch (error) { toast(error.message, 'error'); }
});

document.addEventListener('change', async (event) => {
  const t = event.target;
  if (t.matches('[data-role-toggle]')) {
    const org = document.getElementById('org-fields');
    if (org) org.hidden = !document.querySelector('[name=role][value=INSTITUTION]').checked;
  }
  if (t.matches('[data-area-district]')) {
    const row = t.closest('.form-row') || t.closest('.filter-panel');
    const street = row?.querySelector('[data-area-street]');
    if (street) street.innerHTML = streetOptions(t.value, '');
  }
  if (t.id === 'pet-image-input') {
    const files = [...t.files];
    if (!files.length) return;
    if (state.petFormImages.length + files.length > 6) { toast('最多上传 6 张图片', 'error'); t.value = ''; return; }
    for (const file of files) {
      if (file.size > 5 * 1024 * 1024) { toast(`${file.name} 超过 5MB`, 'error'); continue; }
      try {
        const dataUrl = await fileToDataURL(file);
        const res = await api('/api/uploads', { method: 'POST', body: { dataUrl } });
        state.petFormImages.push(res.url);
        renderImagePreviews();
      } catch (error) { toast(error.message, 'error'); }
    }
    t.value = '';
  }
  if (t.matches('[data-auto-submit]')) t.closest('form')?.requestSubmit();
});

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

document.addEventListener('submit', async (event) => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const type = form.dataset.form;
  const fd = new FormData(form);
  const value = (name) => String(fd.get(name) || '').trim();
  const submit = form.querySelector('[type=submit]');
  const original = submit?.innerHTML;
  if (submit) { submit.disabled = true; submit.innerHTML = '处理中…'; }
  try {
    if (type === 'hero-search') {
      const params = new URLSearchParams();
      if (value('species')) params.set('species', value('species'));
      if (value('district')) params.set('district', value('district'));
      go(`/pets${params.toString() ? '?' + params.toString() : ''}`);
    } else if (type === 'pet-filter') {
      const params = new URLSearchParams();
      for (const key of ['q', 'species', 'district', 'street', 'sex', 'size', 'age', 'sort']) {
        if (value(key)) params.set(key, value(key));
      }
      go(`/pets${params.toString() ? '?' + params.toString() : ''}`);
    } else if (type === 'login') {
      const data = await api('/api/auth/login', { method: 'POST', body: { username: value('username'), password: value('password') } });
      const me = await api('/api/auth/me');
      state.user = data.user; state.unread = me.unreadNotifications || 0;
      toast(`欢迎回来，${data.user.nickname}`, 'success');
      const next = value('next') || '/';
      go(next.startsWith('/') ? next : '/');
    } else if (type === 'register') {
      if (value('password') !== value('password2')) throw new Error('两次输入的密码不一致');
      const role = value('role') || 'USER';
      const payload = { username: value('username'), password: value('password'), nickname: value('nickname'), phone: value('phone'), role };
      if (role === 'INSTITUTION') { payload.orgName = value('orgName'); payload.orgCity = '合肥市'; payload.orgDistrict = value('orgDistrict'); payload.orgStreet = value('orgStreet'); payload.orgIntro = value('orgIntro'); }
      await api('/api/auth/register', { method: 'POST', body: payload });
      const data = await api('/api/auth/login', { method: 'POST', body: { username: value('username'), password: value('password') } });
      state.user = data.user; state.unread = 0;
      toast('账号创建成功，欢迎加入爪伴', 'success');
      go(role === 'INSTITUTION' ? '/org' : '/me');
    } else if (type === 'profile') {
      const payload = { nickname: value('nickname'), phone: value('phone') };
      if (state.user.role === 'INSTITUTION') { payload.orgName = value('orgName'); payload.orgCity = '合肥市'; payload.orgDistrict = value('orgDistrict'); payload.orgStreet = value('orgStreet'); payload.orgIntro = value('orgIntro'); }
      const data = await api('/api/auth/me', { method: 'PATCH', body: payload });
      state.user = data.user;
      toast('资料已保存', 'success'); render();
    } else if (type === 'apply') {
      const data = await api(`/api/pets/${form.dataset.id}/applications`, { method: 'POST', body: {
        reason: value('reason'), housing: value('housing'), experience: value('experience'), phone: value('phone'), agree: fd.get('agree') === 'on',
      } });
      closeModal(); toast('申请已提交，机构会尽快联系你', 'success'); go(`/me/applications`);
    } else if (type === 'report') {
      await api('/api/reports', { method: 'POST', body: { targetType: form.dataset.type, targetId: Number(form.dataset.id), reasonType: value('reasonType'), description: value('description') } });
      closeModal(); toast('举报已提交，感谢你的监督', 'success');
    } else if (type === 'transition') {
      await api(`/api/applications/${form.dataset.id}/transition`, { method: 'POST', body: { action: form.dataset.act, note: value('note') } });
      closeModal(); toast('申请状态已更新', 'success'); render();
    } else if (type === 'followup') {
      await api(`/api/applications/${form.dataset.id}/follow-ups`, { method: 'POST', body: {
        followDate: value('followDate'), method: value('method'), conditionNote: value('conditionNote'), nextDate: value('nextDate') || null,
      } });
      closeModal(); toast('回访记录已保存', 'success');
    } else if (type === 'admin-pet-audit') {
      await api(`/api/admin/pets/${form.dataset.id}/audit`, { method: 'POST', body: { action: form.dataset.decision, note: value('note') } });
      closeModal(); toast('审核状态已更新', 'success'); render();
    } else if (type === 'admin-report') {
      await api(`/api/admin/reports/${form.dataset.id}/handle`, { method: 'POST', body: { action: form.dataset.act, note: value('note') } });
      closeModal(); toast('举报已处理', 'success'); render();
    } else if (type === 'admin-user-search') {
      go(`/admin/users?q=${encodeURIComponent(value('q'))}`);
    } else if (type === 'article') {
      const payload = { title: value('title'), summary: value('summary'), content: value('content'), type: value('type'), coverUrl: value('coverUrl'), status: value('status') };
      if (form.dataset.id) await api(`/api/admin/articles/${form.dataset.id}`, { method: 'PUT', body: payload });
      else await api('/api/admin/articles', { method: 'POST', body: payload });
      toast('文章已保存', 'success'); go('/admin/articles');
    } else if (type === 'pet') {
      if (state.petFormImages.length === 0) throw new Error('请至少上传一张宠物照片');
      const healthRecords = [...form.querySelectorAll('.health-row')].map((row) => ({
        type: row.querySelector('[name=h_type]').value,
        recordDate: row.querySelector('[name=h_date]').value,
        title: row.querySelector('[name=h_title]').value,
        description: row.querySelector('[name=h_desc]').value,
      })).filter((h) => h.recordDate && h.title);
      const action = event.submitter?.value || 'pending';
      const payload = {
        name: value('name'), species: value('species'), breed: value('breed'), sex: value('sex'), ageMonth: Number(value('ageMonth')),
        size: value('size'), city: '合肥市', district: value('district'), street: value('street'), description: value('description'), requirements: value('requirements'),
        images: state.petFormImages, healthRecords,
      };
      if (form.dataset.id) {
        await api(`/api/pets/${form.dataset.id}`, { method: 'PUT', body: payload });
        if (action === 'pending' && ['DRAFT', 'REJECTED', 'OFF_SHELF'].includes(state.currentPet?.status)) await api(`/api/pets/${form.dataset.id}/submit`, { method: 'POST' });
      } else {
        payload.status = action === 'draft' ? 'DRAFT' : 'PENDING';
        await api('/api/pets', { method: 'POST', body: payload });
      }
      toast(action === 'draft' ? '草稿已保存' : '已提交审核', 'success'); go('/org/pets');
    }
  } catch (error) {
    toast(error.message, 'error');
  } finally {
    if (submit) { submit.disabled = false; submit.innerHTML = original || '提交'; }
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeModal();
});

// Hash 路由：点击链接、登录后跳转、浏览器前进/后退都依赖这一行。
window.addEventListener('hashchange', render);

// 启动
(async function boot() {
  try {
    const me = await api('/api/auth/me');
    state.user = me.user;
    state.unread = me.unreadNotifications || 0;
  } catch { /* 未登录时继续 */ }
  await render();
})();
