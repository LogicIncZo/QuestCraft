import React from 'react';

export type IconName =
    | 'coin'
    | 'clock'
    | 'info'
    | 'search'
    | 'import'
    | 'plus'
    | 'close'
    | 'chevron'
    | 'spark'
    | 'chat'
    | 'audit'
    | 'gear'
    | 'play'
    | 'edit'
    | 'book'
    | 'flag'
    | 'chest'
    | 'receipt'
    | 'bolt'
    | 'bars'
    | 'parking'
    | 'arrow'
    | 'back'
    | 'check'
    | 'trash'
    | 'drag'
    | 'shield'
    | 'alert';

export const IconSprite: React.FC = () => (
    <svg
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: 'none' }}
        aria-hidden="true"
        focusable="false"
    >
        <symbol id="i-coin" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="8.25" />
            <path d="M9.2 8.6h4.3a2.2 2.2 0 0 1 0 4.4h-3a2.2 2.2 0 0 0 0 4.4h4.6" />
        </symbol>
        <symbol id="i-clock" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="8.25" />
            <path d="M12 7.5V12l3 1.8" />
        </symbol>
        <symbol id="i-info" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="8.25" />
            <path d="M12 10.8v5.2M12 7.8v.2" />
        </symbol>
        <symbol id="i-search" viewBox="0 0 24 24">
            <circle cx="10.8" cy="10.8" r="6.3" />
            <path d="m15.6 15.6 4.2 4.2" />
        </symbol>
        <symbol id="i-import" viewBox="0 0 24 24">
            <path d="M12 4.5v10M8 11l4 4 4-4M5 19.5h14" />
        </symbol>
        <symbol id="i-plus" viewBox="0 0 24 24">
            <path d="M12 5v14M5 12h14" />
        </symbol>
        <symbol id="i-close" viewBox="0 0 24 24">
            <path d="m6 6 12 12M18 6 6 18" />
        </symbol>
        <symbol id="i-chevron" viewBox="0 0 24 24">
            <path d="m6 9 6 6 6-6" />
        </symbol>
        <symbol id="i-spark" viewBox="0 0 24 24">
            <path d="M12 3.5 14.1 9.9 20.5 12l-6.4 2.1L12 20.5 9.9 14.1 3.5 12l6.4-2.1z" />
        </symbol>
        <symbol id="i-chat" viewBox="0 0 24 24">
            <path d="M4.5 6.5h15v9.8h-8.2L7 19.8v-3.5H4.5z" />
        </symbol>
        <symbol id="i-audit" viewBox="0 0 24 24">
            <path d="M6.5 4.5h8l3 3v12h-11zM9 10h6M9 13.2h6M9 16.4h4" />
        </symbol>
        <symbol id="i-gear" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 3.8v2.1M12 18.1v2.1M4.8 12H6.9M17.1 12h2.1M6.9 6.9l1.5 1.5M15.6 15.6l1.5 1.5M17.1 6.9l-1.5 1.5M8.4 15.6l-1.5 1.5" />
        </symbol>
        <symbol id="i-play" viewBox="0 0 24 24">
            <path d="M8 5.5 18.5 12 8 18.5z" />
        </symbol>
        <symbol id="i-edit" viewBox="0 0 24 24">
            <path d="M5 19h3.2l9.6-9.6-3.2-3.2L5 15.8zM13.8 6.8l2.3-2.3 3.2 3.2-2.3 2.3" />
        </symbol>
        <symbol id="i-book" viewBox="0 0 24 24">
            <path d="M4.5 5.5c2.6-.8 5.2-.5 7.5 1v12.3c-2.3-1.5-4.9-1.8-7.5-1zM19.5 5.5c-2.6-.8-5.2-.5-7.5 1v12.3c2.3-1.5 4.9-1.8 7.5-1z" />
        </symbol>
        <symbol id="i-flag" viewBox="0 0 24 24">
            <path d="M7 20V4.8M7 5.2h10.5l-2.4 3.8 2.4 3.8H7" />
        </symbol>
        <symbol id="i-chest" viewBox="0 0 24 24">
            <path d="M4.5 10h15v9.5h-15zM4.5 10c0-3 3.3-5 7.5-5s7.5 2 7.5 5M10.3 10v3h3.4v-3" />
        </symbol>
        <symbol id="i-receipt" viewBox="0 0 24 24">
            <path d="M6.5 4.5h11v15l-2.2-1.4-2.2 1.4-2.2-1.4-2.2 1.4-2.2-1.4zM9 9h6M9 12.4h6" />
        </symbol>
        <symbol id="i-bolt" viewBox="0 0 24 24">
            <path d="M13.2 3.5 5.8 13.4h5.1l-.9 7.1 7.4-9.9h-5.1z" />
        </symbol>
        <symbol id="i-bars" viewBox="0 0 24 24">
            <path d="M5.5 18.5v-13M10 18.5v-13M14 18.5v-13M18.5 18.5v-13M4 8h16M4 15h16" />
        </symbol>
        <symbol id="i-parking" viewBox="0 0 24 24">
            <rect x="4.5" y="4.5" width="15" height="15" rx="3" />
            <path d="M10 16.5v-9h3.1a2.7 2.7 0 0 1 0 5.4H10" />
        </symbol>
        <symbol id="i-arrow" viewBox="0 0 24 24">
            <path d="M5 12h14M13 6l6 6-6 6" />
        </symbol>
        <symbol id="i-back" viewBox="0 0 24 24">
            <path d="M19 12H5M11 6l-6 6 6 6" />
        </symbol>
        <symbol id="i-check" viewBox="0 0 24 24">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
        </symbol>
        <symbol id="i-trash" viewBox="0 0 24 24">
            <path d="M5.5 7.5h13M9.5 7.5V5.2h5v2.3M7.2 7.5l.8 12h8l.8-12M10.2 11v5M13.8 11v5" />
        </symbol>
        <symbol id="i-drag" viewBox="0 0 24 24">
            <circle cx="9" cy="7" r="1" fill="currentColor" stroke="none" />
            <circle cx="15" cy="7" r="1" fill="currentColor" stroke="none" />
            <circle cx="9" cy="12" r="1" fill="currentColor" stroke="none" />
            <circle cx="15" cy="12" r="1" fill="currentColor" stroke="none" />
            <circle cx="9" cy="17" r="1" fill="currentColor" stroke="none" />
            <circle cx="15" cy="17" r="1" fill="currentColor" stroke="none" />
        </symbol>
        <symbol id="i-shield" viewBox="0 0 24 24">
            <path d="M12 4 19 6.5v5c0 4.2-2.8 7.2-7 8.5-4.2-1.3-7-4.3-7-8.5v-5z" />
        </symbol>
        <symbol id="i-alert" viewBox="0 0 24 24">
            <path d="M12 4.5 21 19.5H3zM12 9.5v4.2M12 16.6v.2" />
        </symbol>
    </svg>
);

export const Icon: React.FC<{ name: IconName; className?: string }> = ({
    name,
    className = '',
}) => (
    <svg className={`icon ${className}`.trim()} aria-hidden="true">
        <use href={`#i-${name}`} />
    </svg>
);
