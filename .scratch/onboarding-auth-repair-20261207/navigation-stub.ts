export function useSearchParams() { return new URLSearchParams(window.location.search); }
export function useRouter() { return { replace: (destination: string) => { (window as any).__destination = destination; }, refresh: () => {} }; }
