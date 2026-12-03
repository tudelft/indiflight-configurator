<template>
    <!-- remote.env: the companion computer the remote_flash_* make targets upload to and flash on -->
    <div class="flex flex-col gap-2 rounded-md border border-default p-3">
        <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold text-sm">{{ $t("localBuildRemoteTitle") }}</span>
            <span class="font-mono text-xs text-muted">{{ store.remoteEnv.path }}</span>
            <UBadge v-if="store.remoteEnv.loaded && !store.remoteEnv.exists" color="warning" variant="subtle" size="sm">
                {{ $t("localBuildRemoteMissing") }}
            </UBadge>
            <UBadge v-else-if="store.remoteEnvModified" color="warning" variant="subtle" size="sm">
                {{ $t("localBuildRemoteUnsaved") }}
            </UBadge>
        </div>
        <p class="text-xs text-muted">{{ $t("localBuildRemoteNote") }}</p>

        <div class="flex flex-wrap items-end gap-2">
            <UFormField label="REMOTE_IP" size="sm">
                <UInput
                    v-model="store.remoteEnv.values.REMOTE_IP"
                    size="sm"
                    class="w-44 font-mono"
                    placeholder="10.0.0.1"
                    :disabled="disabled"
                />
            </UFormField>
            <UFormField label="REMOTE_USER" size="sm">
                <UInput
                    v-model="store.remoteEnv.values.REMOTE_USER"
                    size="sm"
                    class="w-32 font-mono"
                    placeholder="pi"
                    :disabled="disabled"
                />
            </UFormField>
            <UFormField label="REMOTE_PASSWORD" size="sm">
                <UInput
                    v-model="store.remoteEnv.values.REMOTE_PASSWORD"
                    :type="showPassword ? 'text' : 'password'"
                    size="sm"
                    class="w-44 font-mono"
                    autocomplete="off"
                    :disabled="disabled"
                    :ui="{ trailing: 'pe-1' }"
                >
                    <template #trailing>
                        <UButton
                            color="neutral"
                            variant="link"
                            size="sm"
                            :icon="showPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                            :aria-label="
                                $t(showPassword ? 'localBuildRemoteHidePassword' : 'localBuildRemoteShowPassword')
                            "
                            :title="$t(showPassword ? 'localBuildRemoteHidePassword' : 'localBuildRemoteShowPassword')"
                            :aria-pressed="showPassword"
                            @click="showPassword = !showPassword"
                        />
                    </template>
                </UInput>
            </UFormField>
            <UButton
                size="sm"
                variant="soft"
                icon="i-lucide-save"
                :loading="saving"
                :disabled="disabled || !store.remoteEnvModified"
                @click="save"
            >
                {{ $t("localBuildRemoteSave") }}
            </UButton>
            <UButton
                size="sm"
                variant="ghost"
                icon="i-lucide-refresh-cw"
                :disabled="disabled"
                :title="$t('localBuildRemoteReloadTitle')"
                @click="load"
            >
                {{ $t("localBuildReloadDisk") }}
            </UButton>
        </div>
        <p class="text-xs text-muted">{{ $t("localBuildRemoteChars") }}</p>
        <p v-if="error" class="text-xs text-error">{{ error }}</p>
    </div>
</template>

<script setup>
import { inject, onMounted, ref, watch } from "vue";
import { useLocalBuildStore } from "@/stores/localBuild";
import { i18n } from "@/js/localization";

defineProps({
    disabled: { type: Boolean, default: false },
});

const $t = inject("$t", (key, params) => i18n.getMessage(key, params));
const store = useLocalBuildStore();

const showPassword = ref(false);
const saving = ref(false);
const error = ref("");

async function load() {
    error.value = "";
    try {
        await store.loadRemoteEnv();
    } catch (e) {
        error.value = e.message;
    }
}

async function save() {
    error.value = "";
    saving.value = true;
    try {
        await store.saveRemoteEnv();
    } catch (e) {
        // e.g. the daemon refusing characters the Makefile can't pass to the shell
        error.value = e.message;
    } finally {
        saving.value = false;
    }
}

// A save error refers to the values as they were
watch(
    () => ({ ...store.remoteEnv.values }),
    () => (error.value = ""),
);

onMounted(() => {
    if (!store.remoteEnv.loaded) {
        load();
    }
});
</script>
