// ==========================================
// 財富管理中心 - 單頁應用主入口 (SPA Bootstrap)
// ==========================================
import { registerRoute, startRouter, navigateTo } from './core/router.js';
import {
    openNavSheet, closeNavSheet,
    closeConfirmModal, closeScenPrompt, closeInfoModal,
    bindSystemModals, initAutoHideTopbar
} from './core/ui.js';
import { investController } from './modules/invest/investMain.js';
import { accountingController } from './modules/accounting/accountingMain.js';
import { lifeController } from './modules/life/lifeMain.js';

// 掛載共用導覽與系統彈窗全域介面
window.openNavSheet = openNavSheet;
window.closeNavSheet = closeNavSheet;
window.openDrawer = openNavSheet;
window.closeDrawer = closeNavSheet;
window.navigateTo = navigateTo;
window.closeConfirmModal = closeConfirmModal;
window.closeScenPrompt = closeScenPrompt;
window.closeInfoModal = closeInfoModal;

// 註冊三大模組路由
registerRoute('invest', investController);
registerRoute('accounting', accountingController);
registerRoute('life', lifeController);

document.addEventListener('DOMContentLoaded', () => {
    bindSystemModals();
    initAutoHideTopbar();
    startRouter();
});
