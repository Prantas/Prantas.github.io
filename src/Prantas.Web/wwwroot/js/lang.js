// Language persistence. Everything is wrapped because localStorage can throw
// (private windows, blocked site data) and the page must work without it.
const KEY = 'prantas-lang';

export function getInitialLang() {
    try {
        const saved = localStorage.getItem(KEY);
        if (saved === 'en' || saved === 'el') return saved;
    } catch { }
    const prefs = navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
    return prefs.some((l) => l.toLowerCase().startsWith('el')) ? 'el' : 'en';
}

export function saveLang(lang) {
    try { localStorage.setItem(KEY, lang); } catch { }
}

export function applyLang(lang) {
    document.documentElement.lang = lang;
}
