// Demo mode (?demo): made-up data, no Google, nothing kept past this tab. Decided once per page load.
export const DEMO = new URLSearchParams(globalThis.location?.search).has("demo");

export const enterDemo = () => location.assign("/?demo");
/** Back to the sign-in screen (or the visitor's own library). That page load clears what the demo kept. */
export const leaveDemo = () => location.assign("/");

// In the demo both storages are this tab's session storage under their own prefix, so the demo and a
// signed-in user's copy, drafts and keys never meet. Use these, not localStorage or sessionStorage.
// Like the real ones they throw when storage is blocked: callers catch.
const PRE = "demo.";
const box = (real: () => Storage) => ({
  getItem: (k: string) => (DEMO ? sessionStorage.getItem(PRE + k) : real().getItem(k)),
  setItem: (k: string, v: string) => (DEMO ? sessionStorage.setItem(PRE + k, v) : real().setItem(k, v)),
  removeItem: (k: string) => (DEMO ? sessionStorage.removeItem(PRE + k) : real().removeItem(k)),
});
export const local = box(() => localStorage);
export const session = box(() => sessionStorage);

if (!DEMO) try {
  for (const k of Object.keys(sessionStorage)) if (k.startsWith(PRE)) sessionStorage.removeItem(k);
} catch { /* storage blocked */ }
