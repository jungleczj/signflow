import path from "node:path";
export default { root: process.cwd(), cacheDir: ".scratch/onboarding-auth-repair-20261207/.vite-cache", publicDir: false, configFile: false, esbuild: { jsx: "automatic" }, optimizeDeps: { entries: [".scratch/onboarding-auth-repair-20261207/preview.html"], include: ["react", "react-dom/client", "react/jsx-dev-runtime"] }, resolve: { dedupe: ["react", "react-dom"], alias: [
  { find: "next/navigation", replacement: path.resolve(".scratch/onboarding-auth-repair-20261207/navigation-stub.ts") },
  { find: /.*src\/lib\/supabase\/browser$/, replacement: path.resolve(".scratch/onboarding-auth-repair-20261207/mail-stub.ts") },
  { find: "react", replacement: path.resolve("apps/web/node_modules/react") },
  { find: "react-dom", replacement: path.resolve("apps/web/node_modules/react-dom") },
] }, server: { host: "127.0.0.1", port: 4306, strictPort: true, watch: { ignored: ["**/private/**", "**/.git/**"] } } };
