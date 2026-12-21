import path from "node:path";
export default {
  root: process.cwd(),
  publicDir: "apps/web/public",
  configFile: false,
  resolve: {
    alias: {
      react: path.resolve("apps/web/node_modules/react"),
      "react-dom": path.resolve("apps/web/node_modules/react-dom"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 4305,
    strictPort: true,
    watch: { ignored: ["**/private/**", "**/.git/**"] },
  },
};
