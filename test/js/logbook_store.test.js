import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useLogbookStore } from "../../src/stores/logbook";
import { LogbookClient } from "../../src/js/indiflight/logbookClient";

const header = (start) =>
    `H Product:Blackbox flight data recorder by Nicholas Sherlock\n${start}H Craft name:hex\nI\x00\x01`;

describe("logbook store upload", () => {
    let upload;
    let logbook;
    beforeEach(() => {
        setActivePinia(createPinia());
        logbook = useLogbookStore();
        Object.assign(logbook, { url: "https://logs.example.org", token: "logdb_x" });
        upload = vi.spyOn(LogbookClient.prototype, "upload").mockResolvedValue({ status: "accepted", ingestId: 1 });
    });
    afterEach(() => vi.restoreAllMocks());

    it.each([
        ["the firmware's unset clock", "H Log start datetime:0000-01-01T00:00:00.000+00:00\n"],
        ["a clock that started from a default date", "H Log start datetime:2000-01-01T00:00:12.000+00:00\n"],
        ["no start time", ""],
    ])("refuses a blackbox log with %s, as a Blob or as bytes", async (_what, line) => {
        const text = header(line);
        for (const bytes of [new Blob([text]), new TextEncoder().encode(text)]) {
            expect((await logbook.upload("LOG00001.BFL", bytes)).state).toBe("failed");
        }
        expect(upload).not.toHaveBeenCalled();
    });

    it("uploads a blackbox log with a plausible start time, and files that are not blackbox logs", async () => {
        await expect(
            logbook.upload("LOG00001.BFL", new Blob([header("H Log start datetime:2026-01-02T10:00:00.000+01:00\n")])),
        ).resolves.toEqual({ state: "uploaded" });
        await expect(logbook.upload("build.log", new Blob(["compiler output"]))).resolves.toEqual({
            state: "uploaded",
        });
        expect(upload).toHaveBeenCalledTimes(2);
    });
});
