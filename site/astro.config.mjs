import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

export default defineConfig({
  site: "https://lemon0417.github.io",
  base: "/comic-scroller",
  integrations: [
    starlight({
      title: "Comic Scroller",
      description: "Comic Scroller Chrome 擴充功能的安裝說明與開發文件。",
      // Traditional Chinese stays at the root: the extension links to /install/.
      defaultLocale: "root",
      locales: {
        root: { label: "繁體中文", lang: "zh-TW" },
        en: { label: "English", lang: "en" },
      },
      logo: {
        src: "./src/assets/comics.svg",
        alt: "",
        replacesTitle: false,
      },
      favicon: "/favicon.svg",
      customCss: ["/src/styles/tokens.css", "/src/styles/custom.css"],
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/lemon0417/comic-scroller",
        },
      ],
      sidebar: [
        {
          label: "文件",
          translations: { en: "Docs" },
          items: ["install", "development", "release"],
        },
      ],
    }),
  ],
});
