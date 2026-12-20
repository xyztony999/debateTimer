import { createContext, useContext, useMemo, useRef } from 'react';

/**
 * The channel through which one area (today: the mail-template editing view)
 * asks the console's own exits — the navigation items, "Back to timer",
 * sign-out — to confirm before an unsaved edit is thrown away (admin-page
 * v2.0 FX-42i, same shape as the settings page's FX-15c guard). The guard is
 * a `() => Promise<boolean>`; no area having installed one means every exit
 * is free.
 */
const UnsavedGuardContext = createContext(null);

export function UnsavedGuardProvider({ children }) {
    const guardRef = useRef(null);
    const value = useMemo(() => ({
        setGuard(next) {
            guardRef.current = typeof next === 'function' ? next : null;
        },
        async run() {
            const guard = guardRef.current;
            return guard ? Boolean(await guard()) : true;
        },
    }), []);
    return (
        <UnsavedGuardContext.Provider value={value}>
            {children}
        </UnsavedGuardContext.Provider>
    );
}

export function useUnsavedGuard() {
    return useContext(UnsavedGuardContext);
}
