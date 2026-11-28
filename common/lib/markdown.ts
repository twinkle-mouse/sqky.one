import type { SatteriProcessorOptions } from "@astrojs/markdown-satteri";

import hastCleanBreaks from "./hast-clean-breaks";
import hastEscapeLtGt from "./hast-escape-lt-gt";

export type Options = {
    sectionize: SectionizeOptions;
};

export function createMarkdownConfig(options: Options = { sectionize: { maxDepth: 6 } }): SatteriProcessorOptions {
    return {
        mdastPlugins: [
            fileImportDirective,
            preserveBlankSpace,
            sampDirective,
            plainDirectives,
            sectionize(options.sectionize),
            pronouns,
            textDirectivesAsPlaintext,
            // do it last
            hardBreaks,
        ],
        hastPlugins: [hastCleanBreaks, hastEscapeLtGt],
        features: {
            subscript: true,
            superscript: true,
            directive: true,
        },
    };
}

export const defaultMarkdownConfig = createMarkdownConfig();
