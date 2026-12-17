import { onUnmounted, toValue, watchEffect } from "vue";

// Read once: the next tab's setup runs before the previous tab unmounts, so the live title may still carry its prefix.
const BASE_TITLE = document.title;

/**
 * Prefixes the browser tab title with a name (e.g. the open log file) while the component is mounted.
 * @param {import("vue").MaybeRefOrGetter<string>} name empty for the plain title
 */
export function useDocumentTitle(name) {
    let own = BASE_TITLE;
    watchEffect(() => {
        const prefix = toValue(name);
        own = prefix ? `${prefix} – ${BASE_TITLE}` : BASE_TITLE;
        document.title = own;
    });
    onUnmounted(() => {
        // leave a title the next tab has set already
        if (document.title === own) {
            document.title = BASE_TITLE;
        }
    });
}
