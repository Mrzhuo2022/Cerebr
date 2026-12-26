import { browserAdapter } from '../utils/storage-adapter.js';
import { setWebpageSwitchesForChat } from '../utils/webpage-switches.js';
import { t } from '../utils/i18n.js';
import { notify, openPage } from './state/ui-store.js';
import { getSelectedApiConfig } from './state/api-configs.js';

export async function startReading({ chatManager, switchChat, pipeline, signal }, request) {
    const tab = await browserAdapter.getCurrentTab();
    if (signal.aborted) return;
    if (!tab || tab.url !== request.url || (request.tabId != null && tab.id !== request.tabId))
        throw new Error(t('reading_page_changed'));
    const config = getSelectedApiConfig();
    if (!config?.apiKey || !config.baseUrl || !config.modelName) {
        openPage('api');
        throw new Error(t('error_api_config_incomplete'));
    }
    // A tab only has one transient draft slot. Give the summary its own
    // regular chat ID so the next New Chat still restores the pending draft.
    const chat = chatManager.createChat({ title: t('chat_new_title') });
    await setWebpageSwitchesForChat(chat.id, { [tab.id]: !request.selection });
    if (signal.aborted) return;
    await switchChat(chat.id, { restoreReadingProgress: false });
    if (!signal.aborted) await pipeline.sendSummary(chat.id, { ...request, title: request.title || tab.title });
}

export function attachReadingCommands(context) {
    const { signal } = context;
    const runtime = globalThis.chrome?.runtime;
    if (!runtime?.onMessage || !runtime.sendMessage) return;
    const check = async (windowId) => {
        const tab = await browserAdapter.getCurrentTab();
        if (!tab || signal.aborted || (windowId != null && windowId !== tab.windowId)) return;
        const request = await runtime.sendMessage({ type: 'READING_CLAIM', tabId: tab.id, windowId: tab.windowId });
        if (!request || signal.aborted) return;
        await startReading(context, request);
    };
    const report = error => {
        if (!signal.aborted) notify(error.message, { type: 'error' });
    };
    const receive = (message, sender) => {
        if (message?.type === 'READING_READY' && sender.id === runtime.id && !sender.tab)
            void check(message.windowId).catch(report);
    };
    runtime.onMessage.addListener(receive);
    signal.addEventListener('abort', () => runtime.onMessage.removeListener(receive), { once: true });
    void check().catch(report);
}
