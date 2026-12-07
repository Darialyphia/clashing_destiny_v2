// vite.config.ts
import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv } from "file:///C:/dev/clashing_destiny_v2/node_modules/vite/dist/node/index.js";
import vue from "file:///C:/dev/clashing_destiny_v2/node_modules/@vitejs/plugin-vue/dist/index.mjs";
import { VitePWA } from "file:///C:/dev/clashing_destiny_v2/node_modules/vite-plugin-pwa/dist/index.js";
import vueDevTools from "file:///C:/dev/clashing_destiny_v2/node_modules/vite-plugin-vue-devtools/dist/vite.mjs";
import autoImport from "file:///C:/dev/clashing_destiny_v2/node_modules/unplugin-auto-import/dist/vite.js";
import vueRouter from "file:///C:/dev/clashing_destiny_v2/node_modules/unplugin-vue-router/dist/vite.js";
import { VueRouterAutoImports } from "file:///C:/dev/clashing_destiny_v2/node_modules/unplugin-vue-router/dist/index.js";
import unoCSS from "file:///C:/dev/clashing_destiny_v2/node_modules/unocss/dist/vite.mjs";
import markdown, { Mode } from "file:///C:/dev/clashing_destiny_v2/node_modules/vite-plugin-markdown/dist/index.js";
import { isCustomElement, transformAssetUrls } from "file:///C:/dev/clashing_destiny_v2/node_modules/vue3-pixi/dist/compiler.js";
var __vite_injected_original_import_meta_url = "file:///C:/dev/clashing_destiny_v2/packages/client/vite.config.ts";
var customElements = [
  "viewport",
  "layer",
  "outline-filter",
  "adjustment-filter",
  "camera-3d",
  "container-2d",
  "container-3d",
  "mesh-2d",
  "mesh-3d-2d",
  "simple-mesh-2d",
  "simple-mesh-3d-2d",
  "sprite-2d",
  "sprite-2s",
  "sprite-3d",
  "text-2d",
  "text-2s",
  "text-3d"
];
var prefix = "pixi-";
var vite_config_default = defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd());
  return {
    plugins: [
      vueRouter({
        extensions: [".page.vue"],
        // development tools that must not ship
        exclude: command === "build" ? ["src/pages/pack-playground/**"] : []
      }),
      vue({
        script: {
          defineModel: true,
          propsDestructure: true
        },
        template: {
          compilerOptions: {
            isCustomElement(name) {
              let normalizedName = name.replace(
                /[A-Z]/g,
                (m) => `-${m.toLowerCase()}`
              );
              if (normalizedName.startsWith("-"))
                normalizedName = normalizedName.slice(1);
              const isPixiElement = customElements.includes(normalizedName);
              const isPrefixElement = normalizedName.startsWith(prefix) && customElements.includes(normalizedName.slice(prefix.length));
              return isCustomElement(name) || isPixiElement || isPrefixElement;
            }
          },
          transformAssetUrls
        }
      }),
      VitePWA({
        registerType: "prompt",
        srcDir: "src",
        filename: "sw.ts",
        strategies: "injectManifest",
        injectManifest: {
          maximumFileSizeToCacheInBytes: 4e6,
          // Workbox drops each file's `size` from the manifest it injects:
          // keep it as `bytes` for the update download progress (see sw.ts).
          manifestTransforms: [
            async (entries) => ({
              manifest: entries.map((entry) => ({ ...entry, bytes: entry.size }))
            })
          ]
        },
        devOptions: {
          enabled: env.VITE_DEV_PWA === "true",
          type: "module"
        },
        manifest: {
          name: "Duelyst Dominion",
          short_name: "Duelyst Dominion",
          description: "The Duelyst Dominion digital Trading Card Game",
          theme_color: "#ffffff",
          display: "standalone",
          orientation: "landscape",
          start_url: "/client",
          icons: [
            {
              src: "/icon/logo-192x192.png",
              sizes: "192x192",
              type: "image/png"
            },
            {
              src: "/icon/logo-512x512.png",
              sizes: "512x512",
              type: "image/png"
            },
            {
              src: "/icon/logo-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any maskable"
            }
          ]
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,json,png}"]
        }
      }),
      vueDevTools(),
      autoImport({
        imports: ["vue", VueRouterAutoImports],
        dts: true,
        eslintrc: {
          enabled: true
        }
      }),
      unoCSS(),
      // icons({}),
      // assetpackPlugin(),
      // @ts-expect-error
      markdown.default({
        mode: [Mode.VUE]
      })
    ],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", __vite_injected_original_import_meta_url))
      }
    },
    server: {
      port: 3e3
    }
  };
});
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImNvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9kaXJuYW1lID0gXCJDOlxcXFxkZXZcXFxcY2xhc2hpbmdfZGVzdGlueV92MlxcXFxwYWNrYWdlc1xcXFxjbGllbnRcIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfZmlsZW5hbWUgPSBcIkM6XFxcXGRldlxcXFxjbGFzaGluZ19kZXN0aW55X3YyXFxcXHBhY2thZ2VzXFxcXGNsaWVudFxcXFx2aXRlLmNvbmZpZy50c1wiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9pbXBvcnRfbWV0YV91cmwgPSBcImZpbGU6Ly8vQzovZGV2L2NsYXNoaW5nX2Rlc3RpbnlfdjIvcGFja2FnZXMvY2xpZW50L3ZpdGUuY29uZmlnLnRzXCI7aW1wb3J0IHsgZmlsZVVSTFRvUGF0aCwgVVJMIH0gZnJvbSAnbm9kZTp1cmwnO1xuaW1wb3J0IHsgZGVmaW5lQ29uZmlnLCBsb2FkRW52IH0gZnJvbSAndml0ZSc7XG5pbXBvcnQgdnVlIGZyb20gJ0B2aXRlanMvcGx1Z2luLXZ1ZSc7XG5pbXBvcnQgeyBWaXRlUFdBIH0gZnJvbSAndml0ZS1wbHVnaW4tcHdhJztcbmltcG9ydCB2dWVEZXZUb29scyBmcm9tICd2aXRlLXBsdWdpbi12dWUtZGV2dG9vbHMnO1xuaW1wb3J0IGF1dG9JbXBvcnQgZnJvbSAndW5wbHVnaW4tYXV0by1pbXBvcnQvdml0ZSc7XG5pbXBvcnQgdnVlUm91dGVyIGZyb20gJ3VucGx1Z2luLXZ1ZS1yb3V0ZXIvdml0ZSc7XG5pbXBvcnQgeyBWdWVSb3V0ZXJBdXRvSW1wb3J0cyB9IGZyb20gJ3VucGx1Z2luLXZ1ZS1yb3V0ZXInO1xuaW1wb3J0IHVub0NTUyBmcm9tICd1bm9jc3Mvdml0ZSc7XG4vLyBpbXBvcnQgaWNvbnMgZnJvbSAndW5wbHVnaW4taWNvbnMvdml0ZSc7XG5pbXBvcnQgbWFya2Rvd24sIHsgTW9kZSB9IGZyb20gJ3ZpdGUtcGx1Z2luLW1hcmtkb3duJztcbmltcG9ydCB7IGlzQ3VzdG9tRWxlbWVudCwgdHJhbnNmb3JtQXNzZXRVcmxzIH0gZnJvbSAndnVlMy1waXhpL2NvbXBpbGVyJztcbi8vIGltcG9ydCBhc3NldHBhY2tDb25maWcgZnJvbSAnQGdhbWUvYXNzZXRwYWNrJztcblxuY29uc3QgY3VzdG9tRWxlbWVudHMgPSBbXG4gICd2aWV3cG9ydCcsXG4gICdsYXllcicsXG4gICdvdXRsaW5lLWZpbHRlcicsXG4gICdhZGp1c3RtZW50LWZpbHRlcicsXG4gICdjYW1lcmEtM2QnLFxuICAnY29udGFpbmVyLTJkJyxcbiAgJ2NvbnRhaW5lci0zZCcsXG4gICdtZXNoLTJkJyxcbiAgJ21lc2gtM2QtMmQnLFxuICAnc2ltcGxlLW1lc2gtMmQnLFxuICAnc2ltcGxlLW1lc2gtM2QtMmQnLFxuICAnc3ByaXRlLTJkJyxcbiAgJ3Nwcml0ZS0ycycsXG4gICdzcHJpdGUtM2QnLFxuICAndGV4dC0yZCcsXG4gICd0ZXh0LTJzJyxcbiAgJ3RleHQtM2QnXG5dO1xuY29uc3QgcHJlZml4ID0gJ3BpeGktJztcblxuLy8gaW1wb3J0IHsgQXNzZXRQYWNrIH0gZnJvbSAnQGFzc2V0cGFjay9jb3JlJztcblxuLy8gZnVuY3Rpb24gYXNzZXRwYWNrUGx1Z2luKCk6IFBsdWdpbiB7XG4vLyAgIGNvbnN0IGFwQ29uZmlnID0gYXNzZXRwYWNrQ29uZmlnKCcuL3NyYy9hc3NldHMvJywgJy4vcHVibGljL2Fzc2V0cy8nKTtcblxuLy8gICBsZXQgbW9kZTogUmVzb2x2ZWRDb25maWdbJ2NvbW1hbmQnXTtcbi8vICAgbGV0IGFwOiBBc3NldFBhY2sgfCB1bmRlZmluZWQ7XG5cbi8vICAgcmV0dXJuIHtcbi8vICAgICBuYW1lOiAndml0ZS1wbHVnaW4tYXNzZXRwYWNrJyxcbi8vICAgICBjb25maWdSZXNvbHZlZChyZXNvbHZlZENvbmZpZykge1xuLy8gICAgICAgbW9kZSA9IHJlc29sdmVkQ29uZmlnLmNvbW1hbmQ7XG4vLyAgICAgfSxcbi8vICAgICBidWlsZFN0YXJ0OiBhc3luYyAoKSA9PiB7XG4vLyAgICAgICBpZiAobW9kZSA9PT0gJ3NlcnZlJykge1xuLy8gICAgICAgICBpZiAoYXApIHJldHVybjtcbi8vICAgICAgICAgYXAgPSBuZXcgQXNzZXRQYWNrKGFwQ29uZmlnKTtcbi8vICAgICAgICAgdm9pZCBhcC53YXRjaCgpO1xuLy8gICAgICAgfSBlbHNlIHtcbi8vICAgICAgICAgYXdhaXQgbmV3IEFzc2V0UGFjayhhcENvbmZpZykucnVuKCk7XG4vLyAgICAgICB9XG4vLyAgICAgfSxcbi8vICAgICBidWlsZEVuZDogYXN5bmMgKCkgPT4ge1xuLy8gICAgICAgaWYgKGFwKSB7XG4vLyAgICAgICAgIGF3YWl0IGFwLnN0b3AoKTtcbi8vICAgICAgICAgYXAgPSB1bmRlZmluZWQ7XG4vLyAgICAgICB9XG4vLyAgICAgfVxuLy8gICB9O1xuLy8gfVxuXG5leHBvcnQgZGVmYXVsdCBkZWZpbmVDb25maWcoKHsgY29tbWFuZCwgbW9kZSB9KSA9PiB7XG4gIGNvbnN0IGVudiA9IGxvYWRFbnYobW9kZSwgcHJvY2Vzcy5jd2QoKSk7XG5cbiAgcmV0dXJuIHtcbiAgICBwbHVnaW5zOiBbXG4gICAgICB2dWVSb3V0ZXIoe1xuICAgICAgICBleHRlbnNpb25zOiBbJy5wYWdlLnZ1ZSddLFxuICAgICAgICAvLyBkZXZlbG9wbWVudCB0b29scyB0aGF0IG11c3Qgbm90IHNoaXBcbiAgICAgICAgZXhjbHVkZTogY29tbWFuZCA9PT0gJ2J1aWxkJyA/IFsnc3JjL3BhZ2VzL3BhY2stcGxheWdyb3VuZC8qKiddIDogW11cbiAgICAgIH0pLFxuICAgICAgdnVlKHtcbiAgICAgICAgc2NyaXB0OiB7XG4gICAgICAgICAgZGVmaW5lTW9kZWw6IHRydWUsXG4gICAgICAgICAgcHJvcHNEZXN0cnVjdHVyZTogdHJ1ZVxuICAgICAgICB9LFxuICAgICAgICB0ZW1wbGF0ZToge1xuICAgICAgICAgIGNvbXBpbGVyT3B0aW9uczoge1xuICAgICAgICAgICAgaXNDdXN0b21FbGVtZW50KG5hbWUpIHtcbiAgICAgICAgICAgICAgbGV0IG5vcm1hbGl6ZWROYW1lID0gbmFtZS5yZXBsYWNlKFxuICAgICAgICAgICAgICAgIC9bQS1aXS9nLFxuICAgICAgICAgICAgICAgIG0gPT4gYC0ke20udG9Mb3dlckNhc2UoKX1gXG4gICAgICAgICAgICAgICk7XG4gICAgICAgICAgICAgIGlmIChub3JtYWxpemVkTmFtZS5zdGFydHNXaXRoKCctJykpXG4gICAgICAgICAgICAgICAgbm9ybWFsaXplZE5hbWUgPSBub3JtYWxpemVkTmFtZS5zbGljZSgxKTtcblxuICAgICAgICAgICAgICBjb25zdCBpc1BpeGlFbGVtZW50ID0gY3VzdG9tRWxlbWVudHMuaW5jbHVkZXMobm9ybWFsaXplZE5hbWUpO1xuICAgICAgICAgICAgICBjb25zdCBpc1ByZWZpeEVsZW1lbnQgPVxuICAgICAgICAgICAgICAgIG5vcm1hbGl6ZWROYW1lLnN0YXJ0c1dpdGgocHJlZml4KSAmJlxuICAgICAgICAgICAgICAgIGN1c3RvbUVsZW1lbnRzLmluY2x1ZGVzKG5vcm1hbGl6ZWROYW1lLnNsaWNlKHByZWZpeC5sZW5ndGgpKTtcblxuICAgICAgICAgICAgICByZXR1cm4gaXNDdXN0b21FbGVtZW50KG5hbWUpIHx8IGlzUGl4aUVsZW1lbnQgfHwgaXNQcmVmaXhFbGVtZW50O1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH0sXG4gICAgICAgICAgdHJhbnNmb3JtQXNzZXRVcmxzXG4gICAgICAgIH1cbiAgICAgIH0pLFxuICAgICAgVml0ZVBXQSh7XG4gICAgICAgIHJlZ2lzdGVyVHlwZTogJ3Byb21wdCcsXG4gICAgICAgIHNyY0RpcjogJ3NyYycsXG4gICAgICAgIGZpbGVuYW1lOiAnc3cudHMnLFxuICAgICAgICBzdHJhdGVnaWVzOiAnaW5qZWN0TWFuaWZlc3QnLFxuICAgICAgICBpbmplY3RNYW5pZmVzdDoge1xuICAgICAgICAgIG1heGltdW1GaWxlU2l6ZVRvQ2FjaGVJbkJ5dGVzOiA0MDAwMDAwLFxuICAgICAgICAgIC8vIFdvcmtib3ggZHJvcHMgZWFjaCBmaWxlJ3MgYHNpemVgIGZyb20gdGhlIG1hbmlmZXN0IGl0IGluamVjdHM6XG4gICAgICAgICAgLy8ga2VlcCBpdCBhcyBgYnl0ZXNgIGZvciB0aGUgdXBkYXRlIGRvd25sb2FkIHByb2dyZXNzIChzZWUgc3cudHMpLlxuICAgICAgICAgIG1hbmlmZXN0VHJhbnNmb3JtczogW1xuICAgICAgICAgICAgYXN5bmMgZW50cmllcyA9PiAoe1xuICAgICAgICAgICAgICBtYW5pZmVzdDogZW50cmllcy5tYXAoZW50cnkgPT4gKHsgLi4uZW50cnksIGJ5dGVzOiBlbnRyeS5zaXplIH0pKVxuICAgICAgICAgICAgfSlcbiAgICAgICAgICBdXG4gICAgICAgIH0sXG4gICAgICAgIGRldk9wdGlvbnM6IHtcbiAgICAgICAgICBlbmFibGVkOiBlbnYuVklURV9ERVZfUFdBID09PSAndHJ1ZScsXG4gICAgICAgICAgdHlwZTogJ21vZHVsZSdcbiAgICAgICAgfSxcbiAgICAgICAgbWFuaWZlc3Q6IHtcbiAgICAgICAgICBuYW1lOiAnRHVlbHlzdCBEb21pbmlvbicsXG4gICAgICAgICAgc2hvcnRfbmFtZTogJ0R1ZWx5c3QgRG9taW5pb24nLFxuICAgICAgICAgIGRlc2NyaXB0aW9uOiAnVGhlIER1ZWx5c3QgRG9taW5pb24gZGlnaXRhbCBUcmFkaW5nIENhcmQgR2FtZScsXG4gICAgICAgICAgdGhlbWVfY29sb3I6ICcjZmZmZmZmJyxcbiAgICAgICAgICBkaXNwbGF5OiAnc3RhbmRhbG9uZScsXG4gICAgICAgICAgb3JpZW50YXRpb246ICdsYW5kc2NhcGUnLFxuICAgICAgICAgIHN0YXJ0X3VybDogJy9jbGllbnQnLFxuICAgICAgICAgIGljb25zOiBbXG4gICAgICAgICAgICB7XG4gICAgICAgICAgICAgIHNyYzogJy9pY29uL2xvZ28tMTkyeDE5Mi5wbmcnLFxuICAgICAgICAgICAgICBzaXplczogJzE5MngxOTInLFxuICAgICAgICAgICAgICB0eXBlOiAnaW1hZ2UvcG5nJ1xuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgc3JjOiAnL2ljb24vbG9nby01MTJ4NTEyLnBuZycsXG4gICAgICAgICAgICAgIHNpemVzOiAnNTEyeDUxMicsXG4gICAgICAgICAgICAgIHR5cGU6ICdpbWFnZS9wbmcnXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAge1xuICAgICAgICAgICAgICBzcmM6ICcvaWNvbi9sb2dvLTUxMng1MTIucG5nJyxcbiAgICAgICAgICAgICAgc2l6ZXM6ICc1MTJ4NTEyJyxcbiAgICAgICAgICAgICAgdHlwZTogJ2ltYWdlL3BuZycsXG4gICAgICAgICAgICAgIHB1cnBvc2U6ICdhbnkgbWFza2FibGUnXG4gICAgICAgICAgICB9XG4gICAgICAgICAgXVxuICAgICAgICB9LFxuICAgICAgICB3b3JrYm94OiB7XG4gICAgICAgICAgZ2xvYlBhdHRlcm5zOiBbJyoqLyoue2pzLGNzcyxodG1sLGpzb24scG5nfSddXG4gICAgICAgIH1cbiAgICAgIH0pLFxuICAgICAgdnVlRGV2VG9vbHMoKSxcbiAgICAgIGF1dG9JbXBvcnQoe1xuICAgICAgICBpbXBvcnRzOiBbJ3Z1ZScsIFZ1ZVJvdXRlckF1dG9JbXBvcnRzXSxcbiAgICAgICAgZHRzOiB0cnVlLFxuICAgICAgICBlc2xpbnRyYzoge1xuICAgICAgICAgIGVuYWJsZWQ6IHRydWVcbiAgICAgICAgfVxuICAgICAgfSksXG4gICAgICB1bm9DU1MoKSxcbiAgICAgIC8vIGljb25zKHt9KSxcbiAgICAgIC8vIGFzc2V0cGFja1BsdWdpbigpLFxuICAgICAgLy8gQHRzLWV4cGVjdC1lcnJvclxuICAgICAgbWFya2Rvd24uZGVmYXVsdCh7XG4gICAgICAgIG1vZGU6IFtNb2RlLlZVRV1cbiAgICAgIH0pXG4gICAgXSxcbiAgICByZXNvbHZlOiB7XG4gICAgICBhbGlhczoge1xuICAgICAgICAnQCc6IGZpbGVVUkxUb1BhdGgobmV3IFVSTCgnLi9zcmMnLCBpbXBvcnQubWV0YS51cmwpKVxuICAgICAgfVxuICAgIH0sXG4gICAgc2VydmVyOiB7XG4gICAgICBwb3J0OiAzMDAwXG4gICAgfVxuICB9O1xufSk7XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQTBULFNBQVMsZUFBZSxXQUFXO0FBQzdWLFNBQVMsY0FBYyxlQUFlO0FBQ3RDLE9BQU8sU0FBUztBQUNoQixTQUFTLGVBQWU7QUFDeEIsT0FBTyxpQkFBaUI7QUFDeEIsT0FBTyxnQkFBZ0I7QUFDdkIsT0FBTyxlQUFlO0FBQ3RCLFNBQVMsNEJBQTRCO0FBQ3JDLE9BQU8sWUFBWTtBQUVuQixPQUFPLFlBQVksWUFBWTtBQUMvQixTQUFTLGlCQUFpQiwwQkFBMEI7QUFYaUosSUFBTSwyQ0FBMkM7QUFjdFAsSUFBTSxpQkFBaUI7QUFBQSxFQUNyQjtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFDRjtBQUNBLElBQU0sU0FBUztBQWlDZixJQUFPLHNCQUFRLGFBQWEsQ0FBQyxFQUFFLFNBQVMsS0FBSyxNQUFNO0FBQ2pELFFBQU0sTUFBTSxRQUFRLE1BQU0sUUFBUSxJQUFJLENBQUM7QUFFdkMsU0FBTztBQUFBLElBQ0wsU0FBUztBQUFBLE1BQ1AsVUFBVTtBQUFBLFFBQ1IsWUFBWSxDQUFDLFdBQVc7QUFBQTtBQUFBLFFBRXhCLFNBQVMsWUFBWSxVQUFVLENBQUMsOEJBQThCLElBQUksQ0FBQztBQUFBLE1BQ3JFLENBQUM7QUFBQSxNQUNELElBQUk7QUFBQSxRQUNGLFFBQVE7QUFBQSxVQUNOLGFBQWE7QUFBQSxVQUNiLGtCQUFrQjtBQUFBLFFBQ3BCO0FBQUEsUUFDQSxVQUFVO0FBQUEsVUFDUixpQkFBaUI7QUFBQSxZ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
