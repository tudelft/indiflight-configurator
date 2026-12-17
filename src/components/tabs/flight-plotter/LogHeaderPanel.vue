<template>
    <!-- not modal, so the plots stay usable next to it -->
    <USlideover
        v-model:open="open"
        side="right"
        :modal="false"
        :dismissible="false"
        :title="$t('flightPlotterHeaderTitle')"
        :description="subtitle"
        :ui="{ content: 'max-w-xl', body: 'p-0 sm:p-0 flex flex-col' }"
    >
        <template #body>
            <div class="flex items-center gap-2 border-b border-default px-4 py-2">
                <UInput
                    v-model="query"
                    icon="i-lucide-search"
                    size="sm"
                    class="flex-1"
                    :placeholder="$t('flightPlotterHeaderFilter')"
                    :aria-label="$t('flightPlotterHeaderFilter')"
                />
                <UButton
                    icon="i-lucide-arrow-down-a-z"
                    size="sm"
                    :variant="sortAlpha ? 'solid' : 'ghost'"
                    :color="sortAlpha ? 'primary' : 'neutral'"
                    :title="$t('flightPlotterHeaderSort')"
                    :aria-pressed="sortAlpha"
                    @click="sortAlpha = !sortAlpha"
                />
                <UButton
                    :icon="copied ? 'i-lucide-check' : 'i-lucide-clipboard-copy'"
                    size="sm"
                    variant="ghost"
                    color="neutral"
                    :title="$t('flightPlotterHeaderCopy')"
                    @click="copy"
                />
            </div>
            <div class="px-4 py-1 text-xs text-dimmed">
                {{ $t("flightPlotterHeaderCount", { count: fieldCount, groups: groups.length }) }}
            </div>
            <div class="min-h-0 flex-1 overflow-y-auto font-mono text-xs">
                <table class="w-full border-collapse">
                    <tbody v-for="group in groups" :key="group.name">
                        <tr
                            class="sticky top-0 cursor-pointer select-none bg-elevated"
                            :aria-expanded="isExpanded(group.name)"
                            @click="toggle(group.name)"
                        >
                            <th colspan="2" class="border-b border-default px-2 py-1 text-left font-sans font-semibold">
                                <span class="flex items-center gap-1">
                                    <UIcon
                                        :name="
                                            isExpanded(group.name) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'
                                        "
                                        class="size-3.5 shrink-0 text-dimmed"
                                    />
                                    {{ group.name }}
                                    <span class="font-normal text-dimmed">({{ group.fields.length }})</span>
                                </span>
                            </th>
                        </tr>
                        <template v-if="isExpanded(group.name)">
                            <tr v-for="(field, i) in group.fields" :key="i" class="border-b border-default">
                                <td class="whitespace-nowrap px-2 py-0.5 align-top text-dimmed">{{ field.name }}</td>
                                <td class="w-full break-all px-2 py-0.5 select-text">{{ field.value }}</td>
                            </tr>
                        </template>
                    </tbody>
                </table>
            </div>
        </template>
    </USlideover>
</template>

<script setup>
import { computed, inject, ref } from "vue";
import { i18n } from "@/js/localization";
import BFClipboard from "@/js/Clipboard";
import { groupHeaders, headersAsText } from "@/blackbox-viewer/header_groups";

const props = defineProps({
    /** FlightLog.getHeaderLines() of the shown log: names and values as written in it */
    lines: { type: Array, default: () => [] },
});
const open = defineModel("open", { type: Boolean, default: false });

const $t = inject("$t", (key, params) => i18n.getMessage(key, params));

const query = ref("");
const sortAlpha = ref(false);
const collapsed = ref(new Set());
const copied = ref(false);

const groups = computed(() => groupHeaders(props.lines, { query: query.value, sortAlpha: sortAlpha.value }));
const fieldCount = computed(() => groups.value.reduce((n, g) => n + g.fields.length, 0));

const subtitle = computed(() => {
    const value = (name) => props.lines.find((l) => l.name === name)?.value.trim();
    return ["Craft name", "Firmware revision", "Board information"].map(value).filter(Boolean).join(" · ") || undefined;
});

// a search shows every match, collapsed groups included
const searching = computed(() => !!query.value.trim());
const isExpanded = (name) => searching.value || !collapsed.value.has(name);

function toggle(name) {
    if (searching.value) {
        return;
    }
    const s = new Set(collapsed.value);
    if (!s.delete(name)) {
        s.add(name);
    }
    collapsed.value = s;
}

function copy() {
    BFClipboard.writeText(headersAsText(groups.value), () => {
        copied.value = true;
        setTimeout(() => (copied.value = false), 1500);
    });
}
</script>
