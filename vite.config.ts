import vinext from "vinext";
import { defineConfig } from "vite";
import { readExecutionProfile } from "./scripts/execution-profile.mjs";
import { configureToolEnvironment } from "./scripts/tool-environment.mjs";
import { sites } from "./scripts/vite/sites-vite-plugin";

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";
const managedLinux = readExecutionProfile() === "managed-linux";

export default defineConfig(async () => {
  configureToolEnvironment(process.cwd());

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    server: {
      host: managedLinux ? "0.0.0.0" : "127.0.0.1",
      ...(managedLinux ? { allowedHosts: ["terminal.local"] } : {}),
      strictPort: true,
      fs: {
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem}",
          "**/.git/**",
          "**/.sites-runtime/**",
        ],
      },
      watch: {
        ignored: ["**/.sites-runtime/**"],
        ...(isCodexSeatbeltSandbox
          ? { useFsEvents: false, usePolling: true }
          : {}),
      },
    },
    plugins: [
      vinext(),
      sites({ portable: !managedLinux }),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        inspectorPort: false,
        config: {
          // Cloudflare 部署：TABI_D1_ID 由部署時的環境變數提供；本機預設用假 ID。
          name: "tabi",
          main: "./worker/index.ts",
          d1_databases: [{binding:"DB",database_name:process.env.TABI_D1_NAME||"tabi",database_id:process.env.TABI_D1_ID||"00000000-0000-4000-8000-000000000000"}],
          ai: { binding: "AI" },
          compatibility_flags: ["nodejs_compat"],
          // GEMINI_API_KEY、TABI_ROSTER_SHA256、ACCESS_* 在 Cloudflare 後台或 wrangler secret 設定，部署時保留。
          keep_vars: true,
        },
      }),
    ],
  };
});
