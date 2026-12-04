// ==========================================
// 共用 UI 元件：Bottom Sheet 導覽、自動隱藏頂欄、Toast、Loading、系統彈窗
// ==========================================
import { eventBus } from './eventBus.js';
import { getNavSummaries } from './store.js';

let toastTimeout = null;
let isPrivacyModeGetter = () => false;

export function registerPrivacyGetter(fn) {
    isPrivacyModeGetter = fn;
}

export function showToast(msg) {
    const toast = document.getElementById('toast-container');
    if (!toast) return;
    toast.innerText = msg;
    toast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove('show'), 2500);
}

export function setLoading(show, msg = '正在分析金融數據...') {
    const textEl = document.getElementById('loading-text');
    if (textEl) textEl.innerText = msg;
    const overlayEl = document.getElementById('loading-overlay');
    if (overlayEl) overlayEl.style.display = show ? 'flex' : 'none';
}

export function generateId() {
    return Math.random().toString(36).substr(2, 9);
}

export function parseNum(str) {
    if (!str) return 0;
    const val = parseFloat(str.toString().replace(/,/g, '').replace('%', ''));
    return isNaN(val) ? 0 : val;
}

// ==========================================
// 方案 B：底部彈出導覽選單 (Bottom Sheet)
// ==========================================
export function refreshNavSummaries() {
    const summaries = getNavSummaries(isPrivacyModeGetter());
    const invEl = document.getElementById('nav-sub-invest');
    const accEl = document.getElementById('nav-sub-accounting');
    const lifeEl = document.getElementById('nav-sub-life');
    if (invEl) invEl.textContent = summaries.invest;
    if (accEl) accEl.textContent = summaries.accounting;
    if (lifeEl) lifeEl.textContent = summaries.life;
}

export function openNavSheet() {
    refreshNavSummaries();
    const overlay = document.getElementById('nav-sheet-overlay');
    const sheet = document.getElementById('nav-sheet');
    if (!overlay || !sheet) return;
    overlay.classList.add('show');
    requestAnimationFrame(() => sheet.classList.add('show'));
}

export function closeNavSheet() {
    const overlay = document.getElementById('nav-sheet-overlay');
    const sheet = document.getElementById('nav-sheet');
    if (!overlay || !sheet) return;
    sheet.classList.remove('show');
    setTimeout(() => overlay.classList.remove('show'), 240);
}

// ==========================================
// 自動隱藏頂部極簡列 (下滑收起、上滑浮現，最大化手機閱讀空間)
// ==========================================
export function initAutoHideTopbar() {
    const topbar = document.getElementById('app-topbar');
    if (!topbar) return;
    let lastY = window.scrollY;
    let ticking = false;

    window.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
            const curY = window.scrollY;
            if (curY <= 24) {
                topbar.classList.remove('is-hidden');
            } else if (curY > lastY + 8) {
                topbar.classList.add('is-hidden');
            } else if (curY < lastY - 6) {
                topbar.classList.remove('is-hidden');
            }
            lastY = curY;
            ticking = false;
        });
    }, { passive: true });

    eventBus.on('invest:updated', refreshNavSummaries);
    eventBus.on('accounting:updated', refreshNavSummaries);
    eventBus.on('life:updated', refreshNavSummaries);
}

// ==========================================
// 共用系統彈窗系統 (Confirm / Prompt / Info)
// ==========================================
export let confirmCallback = null;
export function openConfirmModal(title, desc, btnText, callback) {
    document.getElementById('confirm-modal-title').innerText = title;
    document.getElementById('confirm-modal-desc').innerHTML = desc;
    document.getElementById('btn-confirm-danger').innerText = btnText;
    confirmCallback = callback;
    document.getElementById('confirm-modal-overlay').classList.add('active');
}
export function closeConfirmModal() {
    document.getElementById('confirm-modal-overlay').classList.remove('active');
}

export let promptCallback = null;
export function openScenPrompt(title, defaultText, callback) {
    document.getElementById('scen-prompt-title').innerText = title;
    document.getElementById('scen-prompt-input').value = defaultText || '';
    promptCallback = callback;
    document.getElementById('scen-prompt-modal').classList.add('active');
    setTimeout(() => document.getElementById('scen-prompt-input').focus(), 100);
}
export function closeScenPrompt() {
    document.getElementById('scen-prompt-modal').classList.remove('active');
}

export let infoCallback = null;
export function showInfoModal(title, desc, isError = false, callback = null) {
    document.getElementById('info-modal-title').innerText = title;
    document.getElementById('info-modal-desc').innerHTML = desc;
    const icon = document.getElementById('info-modal-icon');
    if (isError) {
        icon.innerText = '!';
        icon.style.background = '#FDECEA';
        icon.style.color = '#D93025';
    } else {
        icon.innerText = '✓';
        icon.style.background = '#E8F5E9';
        icon.style.color = '#188038';
    }
    infoCallback = callback;
    document.getElementById('info-modal-overlay').classList.add('active');
}
export function closeInfoModal() {
    document.getElementById('info-modal-overlay').classList.remove('active');
    if (infoCallback) {
        const cb = infoCallback;
        infoCallback = null;
        cb();
    }
}

export function bindSystemModals() {
    const confirmBtn = document.getElementById('btn-confirm-danger');
    if (confirmBtn) {
        confirmBtn.onclick = () => {
            closeConfirmModal();
            if (confirmCallback) {
                const cb = confirmCallback;
                confirmCallback = null;
                cb();
            }
        };
    }
    const promptBtn = document.getElementById('scen-prompt-confirm');
    if (promptBtn) {
        promptBtn.onclick = () => {
            closeScenPrompt();
            if (promptCallback) {
                const cb = promptCallback;
                promptCallback = null;
                cb(document.getElementById('scen-prompt-input').value);
            }
        };
    }
}
