<template>
    <UModal
        :open="request !== null"
        :title="$t('blackboxLogsStartTimeTitle')"
        :ui="{ content: 'w-[40rem] max-w-[calc(100vw-2rem)]' }"
        @update:open="!$event && cancel()"
    >
        <template #body>
            <p class="mb-3 text-sm">{{ $t("blackboxLogsStartTimeText") }}</p>
            <div class="flex flex-col gap-3">
                <div v-for="(log, index) in logs" :key="log.name" class="flex flex-col gap-1">
                    <div class="flex flex-wrap items-center gap-3">
                        <span class="w-32 font-mono text-sm">{{ log.name }}</span>
                        <UInput
                            v-model="values[log.name]"
                            type="datetime-local"
                            :aria-label="$t('blackboxLogsStartTimeInput', { name: log.name })"
                            :color="problems[index] === 'invalid' ? 'error' : 'primary'"
                            :highlight="problems[index] === 'invalid'"
                        />
                    </div>
                    <span v-if="log.after || log.before" class="text-xs text-muted">
                        {{ hint(log) }}
                    </span>
                    <span v-if="problems[index] === 'invalid'" class="text-xs text-error">
                        {{ $t("blackboxLogsStartTimeInvalid") }}
                    </span>
                    <span v-else-if="problems[index] === 'order'" class="text-xs text-warning">
                        {{ $t("blackboxLogsStartTimeOrder") }}
                    </span>
                </div>
            </div>
        </template>
        <template #footer>
            <div class="flex w-full justify-end gap-2">
                <UButton variant="outline" color="neutral" :label="$t('blackboxLogsStartTimeCancel')" @click="cancel" />
                <UButton
                    icon="i-lucide-download"
                    :label="$t('blackboxLogsStartTimeOk')"
                    :disabled="!complete"
                    @click="confirm"
                />
            </div>
        </template>
    </UModal>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useTranslation } from "i18next-vue";
import { parseStartTime } from "@/js/indiflight/blackboxStartTime";

/**
 * Asks for the start time of the logs that have no plausible one (see askStartTimes in useBlackboxLogs). The times
 * only have to be good enough to sort the flights, so the dialog flags times that break the order of the log numbers.
 */
const props = defineProps({
    // {logs: [{name, after: Date|null, before: Date|null}], resolve(Map<string, Date>|null)}, or null when closed
    request: { type: Object, default: null },
});

const { t } = useTranslation();
const values = ref({});

watch(
    () => props.request,
    () => {
        values.value = {};
    },
);

const logs = computed(() => props.request?.logs ?? []);

// datetime-local values are local times without an offset
const dates = computed(() =>
    logs.value.map((log) => {
        const value = values.value[log.name];
        if (!value) {
            return null;
        }
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    }),
);

// Per log: null, "invalid" (not a plausible time) or "order" (earlier than a log before it or later than one after)
const problems = computed(() =>
    logs.value.map((log, i) => {
        const date = dates.value[i];
        if (!values.value[log.name]) {
            return null;
        }
        if (!date || !parseStartTime(date.toISOString())) {
            return "invalid";
        }
        const earlier = [log.after, ...dates.value.slice(0, i)].filter(Boolean);
        const later = [log.before, ...dates.value.slice(i + 1)].filter(Boolean);
        if (earlier.some((d) => d > date) || later.some((d) => d < date)) {
            return "order";
        }
        return null;
    }),
);

const complete = computed(
    () => logs.value.length > 0 && dates.value.every(Boolean) && !problems.value.includes("invalid"),
);

function hint(log) {
    const after = log.after?.toLocaleString();
    const before = log.before?.toLocaleString();
    // i18next would turn the slashes of a date into entities; the template escapes the text already
    const params = { after, before, interpolation: { escapeValue: false } };
    if (after && before) {
        return t("blackboxLogsStartTimeBetween", params);
    }
    return after ? t("blackboxLogsStartTimeAfter", params) : t("blackboxLogsStartTimeBefore", params);
}

function confirm() {
    props.request?.resolve(new Map(logs.value.map((log, i) => [log.name, dates.value[i]])));
}

function cancel() {
    props.request?.resolve(null);
}
</script>
