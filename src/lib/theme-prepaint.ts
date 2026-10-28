// The one inline script we author: sets the theme before first paint. Static text, so the
// Content-Security-Policy allows it by SHA-256 hash (see security-headers.ts). Changing this text
// requires updating THEME_PREPAINT_HASH; tests/security-headers.test.ts fails if they drift.
export const THEME_PREPAINT_SCRIPT = `(function(){try{var k=localStorage.getItem('ucb-appearance-key')||'ucb-appearance:public',v=JSON.parse(localStorage.getItem(k)||'null')||{theme:localStorage.getItem('ucb-theme')||'system'},r=document.documentElement;r.classList.toggle('dark',v.theme==='dark'||(v.theme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches));r.dataset.theme=v.theme;r.dataset.density=v.density||'comfortable';r.dataset.reduceMotion=String(v.reduceMotion===true);}catch(e){document.documentElement.classList.toggle('dark',matchMedia('(prefers-color-scheme: dark)').matches);}})();`;
export const THEME_PREPAINT_HASH = 'sha256-nM9q8YMcz1OMSipdxAN5eUi8/k/LDRmTt3r9RCFGqgw=';
