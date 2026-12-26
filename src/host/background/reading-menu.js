import { PANEL_MODE_KEY, readPanelMode } from '../../platform/panel-mode.js';

const PAGE = 'cerebr-read-page';
const SELECTION = 'cerebr-read-selection';

// Never pass selected text through the host page. An extension panel claims the
// one-shot command after startup, including when a cold iframe takes time to load.
export function registerReadingMenu({ api, appUrl, isTabConnected, reinjectContentScript }) {
    if (!api.contextMenus) return;
    const pending = new Map();
    api.runtime.onInstalled.addListener(() => {
        for (const [id, context, key] of [
            [PAGE, 'page', 'reading_menu_page'],
            [SELECTION, 'selection', 'reading_menu_selection'],
        ]) {
            api.contextMenus.create({
                id, contexts: [context], title: api.i18n.getMessage(key),
                documentUrlPatterns: ['https://*/*', 'http://*/*'],
            });
        }
    });

    api.runtime.onMessage.addListener((message, sender, respond) => {
        if (message?.type !== 'READING_CLAIM' || sender.id !== api.runtime.id ||
            sender.url?.split(/[?#]/)[0] !== appUrl) return;
        const key = sender.tab ? 'tab:' + sender.tab.id : 'window:' + message.windowId;
        const request = pending.get(key);
        if (!request || request.tabId !== message.tabId) return respond(null);
        pending.delete(key);
        respond(request);
    });

    async function deliver(tab, selection, native) {
        const key = native ? 'window:' + tab.windowId : 'tab:' + tab.id;
        const request = { url: tab.url, title: tab.title, tabId: tab.id, selection };
        pending.set(key, request);
        setTimeout(() => {
            if (pending.get(key) === request) pending.delete(key);
        }, 30000);
        try {
            if (native) {
                if (api.sidebarAction) await api.sidebarAction.open();
                else await api.sidePanel.open({ windowId: tab.windowId });
            } else {
                if (!(await isTabConnected(tab.id)) && !(await reinjectContentScript(tab.id)))
                    throw new Error('Page unavailable');
                const result = await api.tabs.sendMessage(tab.id, { type: 'OPEN_READING_PANEL' }, { frameId: 0 });
                if (!result?.success) throw new Error('Panel unavailable');
            }
            // A newly created panel also checks once on mount.
            await api.runtime.sendMessage({ type: 'READING_READY', windowId: tab.windowId }).catch(() => {});
        } catch (error) {
            if (pending.get(key) === request) pending.delete(key);
            console.warn('[Cerebr] Could not open summary', error);
        }
    }

    api.contextMenus.onClicked.addListener((info, tab) => {
        if (![PAGE, SELECTION].includes(info.menuItemId) || !Number.isInteger(tab?.id) ||
            !/^https?:\/\//i.test(tab.url)) return;
        const selection = info.menuItemId === SELECTION ? info.selectionText?.trim() : '';
        if (info.menuItemId === SELECTION && !selection) return;
        // Match sidebar-command.js: Gecko needs a synchronous open, Chrome
        // retains the user gesture in this direct storage callback.
        if (api.sidebarAction) {
            void deliver(tab, selection, readPanelMode(api) === 'sidebar' || /\.pdf([?#]|$)/i.test(tab.url));
        } else {
            api.storage.local.get(PANEL_MODE_KEY, data =>
                void deliver(tab, selection, !!api.sidePanel?.open && data[PANEL_MODE_KEY] === 'sidebar'));
        }
    });
}
