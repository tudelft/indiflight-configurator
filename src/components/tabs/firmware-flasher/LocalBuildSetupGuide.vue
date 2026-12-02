<template>
    <div class="flex flex-col gap-2">
        <SubtabNav v-model="os" :items="osItems" />
        <ol class="flex flex-col gap-3 pl-5 list-decimal text-sm">
            <!-- li stays display:list-item so it keeps its number; layout goes on the inner div -->
            <li v-for="step in guides[os]" :key="step.text">
                <div class="flex flex-col gap-1">
                    <span class="font-semibold text-highlighted">{{ $t(step.text) }}</span>
                    <span v-if="step.links" class="flex flex-wrap gap-x-4 gap-y-1">
                        <a
                            v-for="link in step.links"
                            :key="link.href"
                            :href="link.href"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="text-primary underline"
                            >{{ $t(link.label) }}</a
                        >
                    </span>
                    <!-- Settings without a command are easy to skip, so they get a callout -->
                    <UAlert
                        v-if="step.note"
                        color="warning"
                        variant="subtle"
                        icon="i-lucide-triangle-alert"
                        :title="$t(step.note)"
                    />
                    <div v-if="step.command" class="flex items-start gap-1">
                        <pre class="grow overflow-x-auto rounded-md bg-muted px-2 py-1 font-mono text-xs">{{
                            step.command
                        }}</pre>
                        <UButton
                            size="xs"
                            variant="ghost"
                            icon="i-lucide-copy"
                            :aria-label="$t('localBuildSetupCopy')"
                            :title="$t('localBuildSetupCopy')"
                            @click="copy(step.command)"
                        />
                    </div>
                </div>
            </li>
        </ol>
        <details v-if="troubleshooting[os]" class="text-sm">
            <summary class="cursor-pointer text-muted">{{ $t("localBuildSetupTroubleshooting") }}</summary>
            <ul class="flex flex-col gap-3 pt-2 pl-5 list-disc">
                <li v-for="item in troubleshooting[os]" :key="item.text">
                    <div class="flex flex-col gap-1">
                        <span>{{ $t(item.text) }}</span>
                        <div v-if="item.command" class="flex items-start gap-1">
                            <pre class="grow overflow-x-auto rounded-md bg-muted px-2 py-1 font-mono text-xs">{{
                                item.command
                            }}</pre>
                            <UButton
                                size="xs"
                                variant="ghost"
                                icon="i-lucide-copy"
                                :aria-label="$t('localBuildSetupCopy')"
                                :title="$t('localBuildSetupCopy')"
                                @click="copy(item.command)"
                            />
                        </div>
                    </div>
                </li>
            </ul>
        </details>
    </div>
</template>

<script setup>
import { inject, ref } from "vue";
import SubtabNav from "@/components/elements/SubtabNav.vue";
import Clipboard from "@/js/Clipboard";
import { gui_log } from "@/js/gui_log";
import { i18n } from "@/js/localization";

const $t = inject("$t", (key, params) => i18n.getMessage(key, params));

const REPO_URL = "https://github.com/tudelft/indiflight.git";
// The default branch (master) lacks the current start.py and Docker images
const FIRMWARE_BRANCH = "modular_drone2";
const CLONE = `git clone --recurse-submodules -b ${FIRMWARE_BRANCH} ${REPO_URL}\ncd indiflight`;
const START = "python3 start.py";

const LINKS = {
    dockerEngine: { href: "https://docs.docker.com/engine/install/", label: "localBuildSetupLinkDockerEngine" },
    dockerPostInstall: {
        href: "https://docs.docker.com/engine/install/linux-postinstall/",
        label: "localBuildSetupLinkDockerPostInstall",
    },
    dockerMac: {
        href: "https://docs.docker.com/desktop/setup/install/mac-install/",
        label: "localBuildSetupLinkDockerMac",
    },
    dockerWindows: {
        href: "https://docs.docker.com/desktop/setup/install/windows-install/",
        label: "localBuildSetupLinkDockerWindows",
    },
    dockerWsl: { href: "https://docs.docker.com/desktop/features/wsl/", label: "localBuildSetupLinkDockerWsl" },
    wsl: { href: "https://learn.microsoft.com/en-us/windows/wsl/install", label: "localBuildSetupLinkWsl" },
};

const tokenStep = { text: "localBuildSetupToken" };
const simStep = { text: "localBuildSetupSimulation" };

const guides = {
    linux: [
        {
            text: "localBuildSetupLinuxDocker",
            links: [LINKS.dockerEngine, LINKS.dockerPostInstall],
            command: "sudo usermod -aG docker $USER",
        },
        { text: "localBuildSetupLinuxTools", command: "sudo apt update && sudo apt install -y git python3" },
        { text: "localBuildSetupClone", command: CLONE },
        { text: "localBuildSetupStart", command: START },
        tokenStep,
        simStep,
    ],
    mac: [
        { text: "localBuildSetupMacDocker", links: [LINKS.dockerMac] },
        { text: "localBuildSetupMacTools", command: "xcode-select --install" },
        { text: "localBuildSetupClone", command: CLONE },
        { text: "localBuildSetupMacStart", command: START },
        tokenStep,
        simStep,
    ],
    windows: [
        { text: "localBuildSetupWslInstall", links: [LINKS.wsl], command: "wsl --install -d Ubuntu" },
        {
            text: "localBuildSetupWinDocker",
            links: [LINKS.dockerWindows, LINKS.dockerWsl],
            note: "localBuildSetupWinDockerWsl",
        },
        { text: "localBuildSetupWslDefault", command: "wsl --set-default Ubuntu" },
        {
            text: "localBuildSetupWslCheck",
            command: "git --version && python3 --version && docker run --rm hello-world",
        },
        { text: "localBuildSetupWslClone", command: `cd ~\n${CLONE}` },
        { text: "localBuildSetupStart", command: START },
        { text: "localBuildSetupWslToken" },
        simStep,
    ],
};

// Ubuntu's default package sources are plain http, which some networks block
const aptHttps = {
    text: "localBuildSetupTroubleAptHttp",
    command: "sudo grep -rl http:// /etc/apt/sources.list* | xargs sudo sed -i 's|http://|https://|g'\nsudo apt update",
};

const troubleshooting = {
    linux: [aptHttps],
    windows: [{ text: "localBuildSetupTroubleWslDocker" }, { text: "localBuildSetupTroubleDockerPull" }, aptHttps],
};

const osItems = [
    { label: "Linux", value: "linux" },
    { label: "macOS", value: "mac" },
    { label: "Windows (WSL2)", value: "windows" },
];

function detectOs() {
    const platform = navigator.userAgentData?.platform ?? navigator.platform ?? "";
    if (/win/i.test(platform)) {
        return "windows";
    }
    if (/mac/i.test(platform)) {
        return "mac";
    }
    return "linux";
}

const os = ref(detectOs());

function copy(text) {
    Clipboard.writeText(text, () => gui_log($t("localBuildSetupCopied")));
}
</script>
