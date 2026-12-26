// Keep only display metadata in the message. Page bodies belong to the webpage cache.
export function sourceLinks(pages) {
    const links = new Map();
    if (!Array.isArray(pages)) return [];
    for (const page of pages) {
        if (typeof page?.url !== 'string') continue;
        try {
            const url = new URL(page.url);
            if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) continue;
            const title = typeof page.title === 'string' ? page.title.trim().slice(0, 240) : '';
            links.set(url.href, { url: url.href, title: title || url.hostname });
        } catch { /* Ignore invalid URLs in imported history. */ }
    }
    return [...links.values()];
}

export function recordSources(message, webpageInfo, selectionOrigin) {
    const pages = selectionOrigin ? [selectionOrigin] :
        webpageInfo?.pages?.filter(page => typeof page?.content === 'string' && page.content.trim());
    const links = sourceLinks(pages);
    if (links.length) message.readingSources = links;
    else delete message.readingSources;
}
