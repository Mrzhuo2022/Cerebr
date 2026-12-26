import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateTitle } from '../src/runtime/chat/ai-title.js';
import { sourceLinks } from '../src/runtime/chat/reading-sources.js';
import { registerReadingMenu } from '../src/host/background/reading-menu.js';
import { normalizeConfig, apiStore, retryModelDiscovery } from '../src/app/state/api-configs.js';

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

const config = { baseUrl: 'https://example.org/v1', apiKey: 'test-only', modelName: 'chat' };
function conversation(source = 'question') {
    const chat = { id: 'one', title: 'Question', titleSource: source, messages: [
        { role: 'user', content: 'Question' },
        { role: 'assistant', content: 'Answer' },
    ] };
    const manager = { chats: new Map([[chat.id, chat]]), markChatDirty: vi.fn(), saveChats: vi.fn() };
    return { manager, chat };
}
const reply = () => Response.json({ choices: [{ message: { content: '"Generated"' } }] });

describe('title generation', () => {
    it('uses the optional model, saves only the originating chat and leaves sorting untouched', async () => {
        const { manager, chat } = conversation();
        vi.stubGlobal('fetch', vi.fn(async () => reply()));
        expect(await generateTitle(manager, chat, config, { autoTitle: true, titleModel: 'small' })).toBe(true);
        expect(fetch.mock.calls[0][0]).toBe('https://example.org/v1/chat/completions');
        expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ model: 'small', stream: false });
        expect(chat).toMatchObject({ title: 'Generated', titleSource: 'ai' });
        expect(manager.markChatDirty).toHaveBeenCalledWith('one', { touchUpdatedAt: false });
    });
    it.each(['manual', 'webpage'])('preserves %s titles unless explicitly requested', async source => {
        const { manager, chat } = conversation(source);
        vi.stubGlobal('fetch', vi.fn(async () => reply()));
        const options = { autoTitle: true, keepPageTitle: true };
        expect(await generateTitle(manager, chat, config, options)).toBe(false);
        expect(fetch).not.toHaveBeenCalled();
        expect(await generateTitle(manager, chat, config, options, true)).toBe(true);
    });
    it('respects opt-out and an intervening manual rename', async () => {
        const { manager, chat } = conversation();
        vi.stubGlobal('fetch', vi.fn(async () => reply()));
        expect(await generateTitle(manager, chat, config, { autoTitle: false })).toBe(false);
        expect(fetch).not.toHaveBeenCalled();
        const job = generateTitle(manager, chat, config, { autoTitle: true });
        chat.titleSource = 'manual';
        chat.title = 'Personal title';
        expect(await job).toBe(false);
        expect(chat.title).toBe('Personal title');
        expect(manager.saveChats).not.toHaveBeenCalled();
    });
    it('leaves the fallback title intact on provider failure', async () => {
        const { manager, chat } = conversation();
        vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 429 })));
        expect(await generateTitle(manager, chat, config, { autoTitle: true })).toBe(false);
        expect(chat.title).toBe('Question');
    });
});

it('stores only safe source labels and unique web URLs', () => {
    expect(sourceLinks([
        { url: 'javascript:alert(1)' }, { url: 'file:///local/file' },
        { url: 'https://user:password@example.com' }, { url: 'invalid' },
        { url: 'https://example.org' }, { url: 'https://example.org/', title: ' Example ', content: 'body' },
    ])).toEqual([{ url: 'https://example.org/', title: 'Example' }]);
});

it('keeps new endpoints empty and retains connections on model retry', () => {
    expect(normalizeConfig().baseUrl).toBe('');
    expect(normalizeConfig(config).baseUrl).toBe('https://example.org/v1/chat/completions');
    const initial = apiStore.getSnapshot();
    apiStore.set({ configs: [config], modelLists: { a: [], b: ['other'] } });
    retryModelDiscovery('a');
    expect(apiStore.getSnapshot()).toMatchObject({ configs: [config], modelLists: { b: ['other'] } });
    expect(apiStore.getSnapshot().modelLists.a).toBeUndefined();
    apiStore.set(() => initial);
});

it('opens the page without toggling it closed and allows only the matching panel to claim a selection once', async () => {
    vi.useFakeTimers();
    const event = () => ({ addListener: vi.fn() });
    const appUrl = 'chrome-extension://cerebr/index.html';
    const api = {
        contextMenus: { onClicked: event(), create: vi.fn() },
        i18n: { getMessage: key => key },
        runtime: { id: 'cerebr', onInstalled: event(), onMessage: event(), sendMessage: vi.fn(async () => {}) },
        storage: { local: { get: (key, callback) => callback({}) } },
        tabs: { sendMessage: vi.fn(async () => ({ success: true })) },
    };
    registerReadingMenu({ api, appUrl, isTabConnected: async () => true });
    api.runtime.onInstalled.addListener.mock.calls[0][0]();
    expect(api.contextMenus.create).toHaveBeenCalledTimes(2);
    const tab = { id: 17, url: 'https://example.com/', windowId: 1 };
    api.contextMenus.onClicked.addListener.mock.calls[0][0](
        { menuItemId: 'cerebr-read-selection', selectionText: 'Selected text' }, tab);
    await vi.advanceTimersByTimeAsync(1);
    expect(api.tabs.sendMessage).toHaveBeenCalledWith(17, { type: 'OPEN_READING_PANEL' }, { frameId: 0 });
    const receive = api.runtime.onMessage.addListener.mock.calls[0][0];
    const claim = { type: 'READING_CLAIM', tabId: 17, windowId: 1 };
    const sender = { id: 'cerebr', tab, url: appUrl + '#token' };
    const respond = vi.fn();
    receive(claim, { ...sender, url: tab.url }, respond);
    expect(respond).not.toHaveBeenCalled();
    receive(claim, { ...sender, tab: { id: 18 } }, respond);
    expect(respond).toHaveBeenLastCalledWith(null);
    receive(claim, sender, respond);
    expect(respond).toHaveBeenLastCalledWith(expect.objectContaining({ selection: 'Selected text' }));
    receive(claim, sender, respond);
    expect(respond).toHaveBeenLastCalledWith(null);
});
