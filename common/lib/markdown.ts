import type { SatteriProcessorOptions } from "@astrojs/markdown-satteri";

import hastCleanBreaks from "./hast-clean-breaks";
import hastEscapeLtGt from "./hast-escape-lt-gt";
import mdastFileImportDirective from "./mdast-file-import-directive";
import mdastHardBreaks from "./mdast-hard-breaks";
import mdastPlainDirectives from "./mdast-plain-directives";
import mdastPreserveBlankSpace from "./mdast-preserve-blank-space";
import mdastPronouns from "./mdast-pronouns";
import mdastSampDirective from "./mdast-samp-directive";
import mdastSectionize, { type Options as SectionizeOptions } from "./mdast-sectionize";
import mdastTextDirectivesAsPlaintext from "./mdast-text-directives-as-plaintext";

export type Options = {
    sectionize: SectionizeOptions;
};

export function createMarkdownConfig(options: Options = { sectionize: { maxDepth: 6 } }): SatteriProcessorOptions {
    return {
        mdastPlugins: [
            mdastFileImportDirective,
            mdastPreserveBlankSpace,
            mdastSampDirective,
            mdastPlainDirectives,
            mdastSectionize(options.sectionize),
            mdastPronouns,
            mdastTextDirectivesAsPlaintext,
            // do it last
            mdastHardBreaks,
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
