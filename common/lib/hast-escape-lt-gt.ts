import { defineHastPlugin } from "satteri";

export default function plugin() {
    return defineHastPlugin({
        name: "escape-lt-gt",
        text(text, ctx) {
            ctx.setProperty(text, "value", text.value.replaceAll("<", "&lt;").replaceAll(">", "&gt;"));
        },
    });
}
