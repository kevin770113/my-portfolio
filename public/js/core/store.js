// ==========================================
// 統一資料中心 (Store) - 100% 相容既有 localStorage Key
// ==========================================
import { eventBus } from './eventBus.js';

export const STORAGE_KEYS = {
    PORTFOLIO_TW: 'portfolio_tw',
    PORTFOLIO_US: 'portfolio_us',
    INVEST_SCENARIOS: 'invest_scenarios_v1',
    AI_CONSENT: 'ai_privacy_consented',
    SYNC_INVEST: 'sync_invest_data',
    FINANCE_DB: 'financeDB',
    FINANCE_EXCLUSIONS: 'financeExclusions',
    SYNC_ACCOUNT: 'sync_account_data',
    LIFE_V2: 'life_financial_data_v2'
};

export function readJSON(key, fallback = null) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

export function writeJSON(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
        console.error(`[Store] Failed writing ${key}:`, err);
    }
}

export function publishInvestSync(payload) {
    writeJSON(STORAGE_KEYS.SYNC_INVEST, payload);
    eventBus.emit('invest:updated', payload);
}

export function publishAccountSync(payload) {
    writeJSON(STORAGE_KEYS.SYNC_ACCOUNT, payload);
    eventBus.emit('accounting:updated', payload);
}

export function publishLifeUpdate(summary) {
    eventBus.emit('life:updated', summary);
}

export function getNavSummaries(isPrivacyMode = false) {
    const inv = readJSON(STORAGE_KEYS.SYNC_INVEST, null);
    const acc = readJSON(STORAGE_KEYS.SYNC_ACCOUNT, null);
    const db = readJSON(STORAGE_KEYS.FINANCE_DB, []);
    const life = readJSON(STORAGE_KEYS.LIFE_V2, null);

    let investSub = '尚未匯入持股資料';
    if (inv && inv.totalValue > 0) {
        investSub = isPrivacyMode
            ? '總市值 $****'
            : `總市值 $${Math.round(inv.totalValue).toLocaleString()}`;
    }

    let accountingSub = '尚未匯入帳單明細';
    if (acc && (acc.latestBalance || db.length > 0)) {
        const balStr = isPrivacyMode ? '****' : Math.round(acc.latestBalance || 0).toLocaleString();
        accountingSub = `最新餘額 $${balStr} · 共 ${db.length} 筆`;
    } else if (db.length > 0) {
        accountingSub = `已記帳 ${db.length} 筆明細`;
    }

    let lifeSub = '目前劇本：預設基準';
    if (life && Array.isArray(life.scenarios)) {
        const active = life.scenarios.find(s => s.id === life.currentId) || life.scenarios[0];
        if (active) {
            const dep = active.results && active.results.depletionAge ? ` · 耗盡 ${active.results.depletionAge}` : '';
            lifeSub = `劇本：${active.name}${dep}`;
        }
    }

    return { invest: investSub, accounting: accountingSub, life: lifeSub };
}
