import { describe, expect, it } from "vitest";
import {
    formatStartTime,
    inspectStartTime,
    MAX_HEADER_BYTES,
    parseStartTime,
    patchStartTime,
    startTimePatcher,
    concat,
} from "../../src/js/indiflight/blackboxStartTime";

const enc = (s) => new TextEncoder().encode(s);
const dec = (b) => new TextDecoder("latin1").decode(b);

const FRAMES = new Uint8Array([0x49, 0x00, 0x0a, 0x48, 0x20, 0xff, 0x50, 0x01]); // binary, with a stray "\nH "
function log(startLine, { tail = FRAMES } = {}) {
    return concat([
        enc("H Product:Blackbox flight data recorder by Nicholas Sherlock\nH Firmware type:Cleanflight\n"),
        enc(startLine),
        enc("H Craft name:hex\n"),
        tail,
    ]);
}
const UNSET = "H Log start datetime:0000-01-01T00:00:00.000+00:00\n";
const when = new Date(2026, 11, 9, 14, 3, 0); // local time

describe("parseStartTime", () => {
    it.each([
        "0000-01-01T00:00:00.000+00:00",
        "0000-01-01T00:00:00.000",
        "1970-01-01T00:00:00.000+00:00",
        "2019-12-31T23:59:59.999+00:00",
        "",
        "garbage",
        "2026-13-45T99:99:99.000+00:00",
    ])("rejects %j", (value) => {
        expect(parseStartTime(value, new Date("2026-12-09T12:00:00Z"))).toBeNull();
    });

    it("reads an offset, and a value without one as UTC", () => {
        const now = new Date("2026-12-09T12:00:00Z");
        expect(parseStartTime("2026-12-09T11:00:00.000+01:00", now).toISOString()).toBe("2026-12-09T10:00:00.000Z");
        expect(parseStartTime("2026-12-09T11:00:00.000", now).toISOString()).toBe("2026-12-09T11:00:00.000Z");
    });

    it("rejects a time far in the future", () => {
        const now = new Date("2026-12-09T12:00:00Z");
        expect(parseStartTime("2026-12-09T20:00:00.000+00:00", now)).not.toBeNull();
        expect(parseStartTime("2026-12-12T12:00:00.000+00:00", now)).toBeNull();
    });
});

describe("inspectStartTime", () => {
    it("finds a plausible time", () => {
        const found = inspectStartTime(log("H Log start datetime:2026-01-02T10:00:00.000+00:00\n"));
        expect(found.status).toBe("ok");
        expect(found.date.toISOString()).toBe("2026-01-02T10:00:00.000Z");
    });

    it("flags the firmware's unset clock", () => {
        expect(inspectStartTime(log(UNSET)).status).toBe("invalid");
    });

    it("flags a header without the line, and ends it before the frames", () => {
        const bytes = log("");
        const found = inspectStartTime(bytes);
        expect(found.status).toBe("missing");
        expect(bytes[found.headerEnd]).toBe(0x49);
    });

    it("waits for more data while the header may still have the line", () => {
        const bytes = log(UNSET);
        const cut = dec(bytes).indexOf("0000-01-01");
        expect(inspectStartTime(bytes.subarray(0, cut)).status).toBe("incomplete");
        expect(inspectStartTime(bytes.subarray(0, 1)).status).toBe("incomplete");
    });

    it("does not take a later recording's header, or binary data, for the first one", () => {
        // first header without the line, then frames, then a second header that has one
        const bytes = concat([log("", { tail: FRAMES }), enc("H Log start datetime:2026-01-02T10:00:00.000\n")]);
        expect(inspectStartTime(bytes).status).toBe("missing");
    });

    it("leaves files that are not blackbox logs alone", () => {
        expect(inspectStartTime(enc("PK\x03\x04 a zip file")).status).toBe("notBlackbox");
        expect(inspectStartTime(new Uint8Array(0), true).status).toBe("notBlackbox");
        expect(inspectStartTime(new Uint8Array(MAX_HEADER_BYTES).fill(0x48)).status).toBe("notBlackbox");
    });

    it("knows a header-only log has no time only once it is complete", () => {
        const bytes = enc("H Product:Blackbox\nH Craft name:hex\n");
        expect(inspectStartTime(bytes).status).toBe("incomplete");
        expect(inspectStartTime(bytes, true)).toEqual({ status: "missing", headerEnd: bytes.length });
    });

    it("tolerates CRLF line ends", () => {
        const found = inspectStartTime(enc("H Product:Blackbox\r\nH Log start datetime:2026-01-02T10:00:00.000\r\nI"));
        expect(found.status).toBe("ok");
    });
});

describe("formatStartTime", () => {
    it("keeps the shape of the value it replaces", () => {
        for (const like of ["0000-01-01T00:00:00.000+00:00", "0000-01-01T00:00:00.000", "0000-01-01T00:00:00"]) {
            const value = formatStartTime(when, like);
            expect(value).toHaveLength(like.length);
            expect(parseStartTime(value).getTime()).toBe(when.getTime());
        }
    });
});

describe("patchStartTime", () => {
    it("replaces the unset time in place: same length, nothing else touched", () => {
        const bytes = log(UNSET);
        const patched = patchStartTime(bytes, when);
        expect(patched.length).toBe(bytes.length);
        const changed = [...patched].flatMap((b, i) => (b === bytes[i] ? [] : [i]));
        const at = dec(bytes).indexOf("0000-01-01");
        expect(Math.min(...changed)).toBeGreaterThanOrEqual(at);
        expect(Math.max(...changed)).toBeLessThan(at + "0000-01-01T00:00:00.000+00:00".length);
        const found = inspectStartTime(patched);
        expect(found.status).toBe("ok");
        expect(found.date.getTime()).toBe(when.getTime());
    });

    it("adds the line to a header without it, before the frames", () => {
        const bytes = log("");
        const patched = patchStartTime(bytes, when);
        expect(inspectStartTime(patched).date.getTime()).toBe(when.getTime());
        expect(patched.subarray(patched.length - FRAMES.length)).toEqual(FRAMES);
    });

    it("leaves a log with a plausible time, and other files, as they are", () => {
        const dated = log("H Log start datetime:2026-01-02T10:00:00.000+00:00\n");
        expect(patchStartTime(dated, when)).toBe(dated);
        const other = enc("not a log");
        expect(patchStartTime(other, when)).toBe(other);
    });
});

describe("startTimePatcher", () => {
    // Every way of cutting the log into chunks gives the same result as patching it whole.
    it.each([1, 2, 7, 13, 64, 4096])("patches a log streamed in %i-byte chunks", (size) => {
        const bytes = log(UNSET);
        const patcher = startTimePatcher(when);
        const out = [];
        for (let i = 0; i < bytes.length; i += size) {
            out.push(...patcher.push(bytes.slice(i, i + size)));
        }
        out.push(...patcher.finish());
        expect(concat(out)).toEqual(patchStartTime(bytes, when));
    });

    it("patches a header-only log at its end", () => {
        const bytes = enc("H Product:Blackbox\nH Craft name:hex\n");
        const patcher = startTimePatcher(when);
        expect(patcher.push(bytes)).toEqual([]);
        expect(inspectStartTime(concat(patcher.finish()), true).status).toBe("ok");
    });

    it("passes everything through without a time", () => {
        const patcher = startTimePatcher(null);
        const chunk = log(UNSET);
        expect(patcher.push(chunk)).toEqual([chunk]);
        expect(patcher.finish()).toEqual([]);
    });
});
