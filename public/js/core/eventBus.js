// ==========================================
// 輕量級跨模組事件匯流排 (EventBus)
// ==========================================
const listeners = new Map();

export const eventBus = {
    on(event, handler) {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event).add(handler);
        return () => this.off(event, handler);
    },
    off(event, handler) {
        if (listeners.has(event)) listeners.get(event).delete(handler);
    },
    emit(event, payload) {
        if (!listeners.has(event)) return;
        listeners.get(event).forEach(fn => {
            try { fn(payload); } catch (err) { console.error(`[EventBus:${event}]`, err); }
        });
    }
};
