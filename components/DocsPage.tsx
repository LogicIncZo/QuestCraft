import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DOC_LINKS } from '../constants';
import DocContent, { Heading } from './DocContent';
import { useTranslation } from '../services/i18n';

const DOC_KICKERS: Record<string, string> = {
    introduction: 'Introduction',
    beta: 'Beta',
    'quest-schema': 'Reference',
    'maker-guide': 'Guide',
    architecture: 'Reference',
    privacy: 'Trust',
    'model-evals': 'Reference',
};

const prefersReducedMotion = (): boolean =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const DocsPage: React.FC = () => {
    const [activeDocId, setActiveDocId] = useState(DOC_LINKS[0].id);
    const [headings, setHeadings] = useState<Heading[]>([]);
    const [activeHeading, setActiveHeading] = useState<string>('');
    const { t } = useTranslation();
    const contentRef = useRef<HTMLElement>(null);

    const tocHeadings = useMemo(() => headings.filter((h) => h.level === 2), [headings]);

    const handleHeadings = useCallback((next: Heading[]) => {
        setHeadings(next);
        const first = next.find((h) => h.level === 2);
        setActiveHeading(first?.id || '');
    }, []);

    useEffect(() => {
        if (!contentRef.current || tocHeadings.length === 0) return;

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        setActiveHeading(entry.target.id);
                    }
                });
            },
            { rootMargin: '-15% 0px -70% 0px' }
        );

        const elements = tocHeadings
            .map((h) => document.getElementById(h.id))
            .filter((el): el is HTMLElement => el !== null);
        elements.forEach((el) => observer.observe(el));

        return () => {
            observer.disconnect();
        };
    }, [tocHeadings, activeDocId]);

    const handleDocLinkClick = (id: string) => {
        setActiveDocId(id);
        setHeadings([]);
        setActiveHeading('');
        window.requestAnimationFrame(() => {
            const screen = contentRef.current?.closest('.screen') as HTMLElement | null;
            if (screen && typeof screen.scrollTo === 'function') {
                screen.scrollTo({ top: 0 });
            }
        });
    };

    const scrollToHeading = (id: string) => {
        const target = document.getElementById(id);
        if (!target) return;
        setActiveHeading(id);
        target.scrollIntoView({
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'start',
        });
    };

    return (
        <div className="docs-layout">
            <aside className="docs-nav" aria-label="Documentation">
                <div className="docs-nav-head">{t('docs')}</div>
                <nav>
                    {DOC_LINKS.map((link) => (
                        <button
                            key={link.id}
                            type="button"
                            className={`docs-nav-item${activeDocId === link.id ? ' active' : ''}`}
                            aria-current={activeDocId === link.id ? 'page' : undefined}
                            onClick={() => handleDocLinkClick(link.id)}
                        >
                            {link.title}
                        </button>
                    ))}
                </nav>
            </aside>

            <main className="doc-scroll" ref={contentRef}>
                <article className="paper doc-sheet">
                    <div className="paper-band accent-brass" />
                    <DocContent
                        docId={activeDocId}
                        kicker={DOC_KICKERS[activeDocId]}
                        onHeadingsExtracted={handleHeadings}
                    />
                </article>
            </main>

            {tocHeadings.length > 0 && (
                <aside className="docs-toc" aria-label="On this page">
                    <div className="toc-head">On this page</div>
                    {tocHeadings.map((heading) => (
                        <a
                            key={heading.id}
                            href={`#${heading.id}`}
                            className={activeHeading === heading.id ? 'active' : undefined}
                            onClick={(event) => {
                                event.preventDefault();
                                scrollToHeading(heading.id);
                            }}
                        >
                            {heading.text}
                        </a>
                    ))}
                </aside>
            )}
        </div>
    );
};

export default DocsPage;
