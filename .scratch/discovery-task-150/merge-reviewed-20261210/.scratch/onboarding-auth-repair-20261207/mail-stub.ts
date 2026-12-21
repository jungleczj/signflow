export function createBrowserSupabaseClient() { return { auth: { signInWithOtp: async (credentials: unknown) => { (window as any).__mail = credentials; return { error: null }; } } }; }
