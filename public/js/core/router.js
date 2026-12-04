// ==========================================
// 單頁 Hash 路由器 (SPA Router with Lazy Mount)
// ==========================================
import { eventBus } from './eventBus.js';
import { closeNavSheet, refreshNavSummaries } from './ui.js';

const ROUTE_META = {
    invest: { icon: '📈', title: '投資儀表板', viewId: 'view-invest' },
    accounting: { icon: '🏦', title: '財務記帳本', viewId: 'view-accounting' },
    life: { icon: '📊', title: '財務自由模擬', viewId: 'view-life' }
};

const controllers = {};
const mounted = new Set();
let currentRoute = null;

function parseHash() {
    const raw = (window.location.hash || '').replace(/^#\/?/, '').toLowerCase();
    if (ROUTE_META[raw]) return raw;
    return 'invest';
}

export function registerRoute(name, controller) {
    controllers[name] = controller;
}

export function getCurrentRoute() {
    return currentRoute || parseHash();
}

export function navigateTo(target) {
    let route = target;
    if (target === 'index.html') route = 'invest';
    else if (target === 'accounting.html') route = 'accounting';
    else if (target === 'life.html') route = 'life';
    route = (route || 'invest').replace(/^#\/?/, '');
    if (!ROUTE_META[route]) route = 'invest';

    closeNavSheet();

    if (window.location.hash !== `#${route}`) {
        window.location.hash = `#${route}`;
    } else {
        activateRoute(route);
    }
}

async function activateRoute(route) {
    if (!ROUTE_META[route]) route = 'invest';
    const prev = currentRoute;
    currentRoute = route;

    // 切換視圖容器
    Object.entries(ROUTE_META).forEach(([key, meta]) => {
        const el = document.getElementById(meta.viewId);
        if (el) el.classList.toggle('active', key === route);
    });

    // 更新頂部切換膠囊標題
    const meta = ROUTE_META[route];
    const iconEl = document.getElementById('topbar-icon');
    const titleEl = document.getElementById('topbar-title');
    if (iconEl) iconEl.textContent = meta.icon;
    if (titleEl) titleEl.textContent = meta.title;
    document.title = `${meta.title} - 財富管理中心`;

    // 更新頂部右側模組專屬快捷鍵
    document.querySelectorAll('.topbar-slot').forEach(slot => {
        slot.classList.toggle('active', slot.dataset.route === route);
    });

    // 更新 Bottom Sheet 選中狀態
    document.querySelectorAll('.nav-sheet-card').forEach(card => {
        card.classList.toggle('active', card.dataset.route === route);
    });

    // 確保頂部列顯示並回到頂端
    const topbar = document.getElementById('app-topbar');
    if (topbar) topbar.classList.remove('is-hidden');
    if (prev && prev !== route) window.scrollTo({ top: 0, behavior: 'instant' });

    // Lazy Mount：首次進入才初始化該模組
    const ctrl = controllers[route];
    if (ctrl) {
        if (!mounted.has(route)) {
            mounted.add(route);
            if (typeof ctrl.onMount === 'function') {
                await ctrl.onMount();
            }
        }
        if (typeof ctrl.onActivate === 'function') {
            requestAnimationFrame(() => ctrl.onActivate());
        }
    }

    refreshNavSummaries();
    eventBus.emit('route:changed', { from: prev, to: route });
}

export function startRouter() {
    window.addEventListener('hashchange', () => activateRoute(parseHash()));
    const initial = parseHash();
    if (!window.location.hash) {
        history.replaceState(null, '', `#${initial}`);
    }
    activateRoute(initial);
}
