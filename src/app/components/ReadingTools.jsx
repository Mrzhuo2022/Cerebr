import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { t } from '../../utils/i18n.js';
import { isExtensionEnvironment } from '../../utils/storage-adapter.js';
import { sourceLinks } from '../../runtime/chat/reading-sources.js';

export function ReadingBar({ session, title, wide, onHistory }) {
    const floating = isExtensionEnvironment && window.parent !== window;
    if (globalThis.cerebrDesktop || (wide && !floating)) return null;
    const close = () => window.parent.postMessage({ type: 'CEREBR_CLOSE_FLOATING_PANEL' }, '*');
    return (
        <header className="reading-bar" data-floating={floating} aria-label={t('nav_chat_navigation')}>
            {!wide && (
                <button type="button" className="chat-navigation-mobile-toggle" aria-label={t('nav_open_navigation')}
                    title={t('nav_open_navigation')} aria-expanded={false} aria-controls="chat-navigation" onClick={onHistory}>
                    <Icon name="sidebar-open" />
                </button>
            )}
            <button type="button" disabled={!session} aria-label={t('settings_new_chat')}
                title={t('settings_new_chat')} onClick={() => void session?.newChat()}>
                <Icon name="compose" />
            </button>
            <span className="reading-title" title={title}>{title}</span>
            {floating && (
                <button type="button" aria-label={t('reading_close')} title={t('reading_close')} onClick={close}>
                    <Icon name="close" />
                </button>
            )}
        </header>
    );
}

export function ReadingSources({ sources, previous }) {
    const [expanded, setExpanded] = useState(false);
    const links = sourceLinks(sources);
    if (!links.length) return null;
    const last = sourceLinks(previous);
    if (last.length === links.length && last.every((item, i) =>
        item.url === links[i].url && item.title === links[i].title)) return null;
    return (
        <div className="reading-links" role="group" aria-label={t('reading_sources')}>
            {(expanded ? links : links.slice(0, 1)).map(({ url, title }) => (
                <a key={url} href={url} title={url} target="_blank" rel="noopener noreferrer">
                    <Icon name="webpage-qa" /><span>{title}</span>
                </a>
            ))}
            {links.length > 1 && (
                <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                    {expanded ? t('reading_collapse') : '+' + (links.length - 1)}
                </button>
            )}
        </div>
    );
}

export function TitleSettings({ values, update }) {
    return (
        <section className="preferences-section">
            <div className="settings-section-heading"><h2>{t('reading_titles')}</h2></div>
            {['autoTitle', 'keepPageTitle'].map(key => (
                <div key={key} className="preference-setting-row">
                    <div className="preference-setting-copy">
                        <label htmlFor={key}>{t(key === 'autoTitle' ? 'reading_auto' : 'reading_keep')}</label>
                        {key === 'autoTitle' && <p>{t('reading_auto_hint')}</p>}
                    </div>
                    <label className="settings-toggle">
                        <input id={key} type="checkbox" checked={!!values[key]}
                            disabled={key === 'keepPageTitle' && !values.autoTitle}
                            onChange={event => update(key, event.target.checked)} />
                        <span aria-hidden="true" />
                    </label>
                </div>
            ))}
            <div className="settings-field">
                <label htmlFor="titleModel">{t('reading_model')}</label>
                <input id="titleModel" className="settings-input" autoComplete="off"
                    defaultValue={values.titleModel} placeholder={t('reading_model_hint')}
                    onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.target.blur(); }}
                    onBlur={event => update('titleModel', event.target.value.trim())} />
            </div>
        </section>
    );
}
