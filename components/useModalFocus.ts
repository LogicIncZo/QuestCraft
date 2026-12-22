import { useEffect, type RefObject } from 'react';

const FOCUSABLE_SELECTOR =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const getFocusableElements = (container: HTMLElement | null): HTMLElement[] => {
    if (!container) return [];
    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => element.getAttribute('aria-hidden') !== 'true'
    );
};

/**
 * Keeps keyboard focus inside an open dialog/drawer, moves initial focus to
 * the supplied control, and returns focus to the trigger on close.
 */
export const useModalFocus = (
    active: boolean,
    containerRef: RefObject<HTMLElement | null>,
    initialFocusRef?: RefObject<HTMLElement | null>
) => {
    useEffect(() => {
        if (!active) return;
        const previouslyFocused = document.activeElement as HTMLElement | null;

        const focusInitial = () => {
            const target =
                initialFocusRef?.current || getFocusableElements(containerRef.current)[0];
            target?.focus();
        };
        focusInitial();

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Tab') return;
            const container = containerRef.current;
            if (!container) return;
            const focusable = getFocusableElements(container);
            if (focusable.length === 0) {
                event.preventDefault();
                container.focus();
                return;
            }
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const current = document.activeElement as HTMLElement | null;
            if (event.shiftKey && (!current || current === first || !container.contains(current))) {
                event.preventDefault();
                last.focus();
            } else if (
                !event.shiftKey &&
                (!current || current === last || !container.contains(current))
            ) {
                event.preventDefault();
                first.focus();
            }
        };

        window.addEventListener('keydown', onKeyDown, true);
        return () => {
            window.removeEventListener('keydown', onKeyDown, true);
            previouslyFocused?.focus?.();
        };
    }, [active, containerRef, initialFocusRef]);
};
