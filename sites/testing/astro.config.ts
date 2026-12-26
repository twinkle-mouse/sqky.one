// @ts-check
import { satteri } from "@astrojs/markdown-satteri";
import { defaultMarkdownConfig } from "@sqky-one/common/lib/markdown";
import { defineConfig } from "astro/config";

// https://astro.build/config
export const config = defineConfig({
    site: "https://testing.the.sqky.one",
    server: {
        port: 4369,
    },
});

export const markdownProcessor = satteri({
    ...defaultMarkdownConfig,
});

export default { config, markdownProcessor };
