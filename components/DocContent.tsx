import React, { useState, useEffect } from 'react';
import showdown from 'showdown';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { fetchDocAsset, type DocLanguage } from '../utils/staticAssets';

const converter = new showdown.Converter({
    ghCompatibleHeaderId: true,
    simpleLineBreaks: true,
    tables: true,
});

export interface Heading {
    id: string;
    level: number;
    text: string;
}

interface DocContentProps {
    docId: string;
    language?: DocLanguage;
    kicker?: string;
    loadingLabel?: string;
    errorLabel?: string;
    onHeadingsExtracted: (headings: Heading[]) => void;
}

const DocContent: React.FC<DocContentProps> = ({
    docId,
    language = 'en',
    kicker,
    loadingLabel = 'Loading documentation…',
    errorLabel = 'Could not load this documentation page. Check your connection and try again.',
    onHeadingsExtracted,
}) => {
    const [content, setContent] = useState('');
    const [contentLanguage, setContentLanguage] = useState<DocLanguage>(language);
    const [fellBack, setFellBack] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        setIsLoading(true);
        setError(null);
        fetchDocAsset(docId, language)
            .then(({ text, language: loadedLanguage, fellBack: usedFallback }) => {
                if (cancelled) return;
                setContentLanguage(loadedLanguage);
                setFellBack(usedFallback);
                const html = sanitizeHtml(converter.makeHtml(text));

                const tempDiv = document.createElement('div');
                tempDiv.innerHTML = html;
                const headings: Heading[] = Array.from(tempDiv.querySelectorAll('h1, h2, h3')).map(
                    (h) => ({
                        id: h.id,
                        level: parseInt(h.tagName.substring(1), 10),
                        text: h.textContent || '',
                    })
                );
                onHeadingsExtracted(headings);

                setContent(html);
            })
            .catch((err) => {
                if (cancelled) return;
                console.error(err);
                setError(errorLabel);
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [docId, language, onHeadingsExtracted, errorLabel]);

    if (isLoading) {
        return (
            <div className="doc-body" lang={language} data-doc-lang={language}>
                {kicker && <p className="kicker">{kicker}</p>}
                <p role="status">{loadingLabel}</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="doc-body" lang={language} data-doc-lang={language}>
                {kicker && <p className="kicker">{kicker}</p>}
                <p role="alert">{error}</p>
            </div>
        );
    }

    return (
        <div
            className="doc-body"
            lang={contentLanguage}
            data-doc-lang={contentLanguage}
            data-doc-fallback={fellBack ? 'true' : 'false'}
        >
            {kicker && <p className="kicker">{kicker}</p>}
            <div dangerouslySetInnerHTML={{ __html: content }} />
        </div>
    );
};

export default DocContent;
