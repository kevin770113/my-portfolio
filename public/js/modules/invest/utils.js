// ==========================================
// 投資模組工具橋接層 (連結 Core UI 與 Invest State)
// ==========================================
import { state } from './state.js';
export {
    openNavSheet as openDrawer,
    closeNavSheet as closeDrawer,
    showToast,
    setLoading,
    generateId,
    parseNum,
    openConfirmModal,
    closeConfirmModal,
    openScenPrompt,
    closeScenPrompt,
    showInfoModal,
    closeInfoModal,
    confirmCallback,
    promptCallback
} from '../../core/ui.js';
export { navigateTo } from '../../core/router.js';

export const fmtMoney = (n) => state.isPrivacyMode ? '****' : Math.round(n).toLocaleString();
