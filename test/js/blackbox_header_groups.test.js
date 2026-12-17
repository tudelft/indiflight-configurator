import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { FlightLog } from "../../src/blackbox-viewer/flightlog.js";
import { groupHeaders, headersAsText, sysConfigEntries } from "../../src/blackbox-viewer/header_groups.js";

// A minimal log with Betaflight headers the parser knows and Indiflight ones it doesn't (unknownHeaders).
function openLog(extraHeaders) {
    const names = ["loopIteration", "time"];
    const list = (value) => names.map(() => value).join(",");
    const header = [
        "H Product:Blackbox flight data recorder by Nicholas Sherlock",
        "H Data version:2",
        "H Firmware type:Cleanflight",
        "H Firmware revision:Indiflight 5.0.0 (test) MOCKUP",
        "H Craft name:testcraft",
        "H I interval:1",
        "H P interval:1/1",
        `H Field I name:${names.join(",")}`,
        `H Field I signed:${list(0)}`,
        `H Field I predictor:${list(0)}`,
        `H Field I encoding:${list(1)}`,
        `H Field P predictor:${list(0)}`,
        `H Field P encoding:${list(1)}`,
        ...extraHeaders,
    ].join("\n");
    const bytes = [...new TextEncoder().encode(`${header}\n`)];
    for (let i = 0; i < 3; i++) {
        bytes.push("I".charCodeAt(0), i, 100 + i);
    }
    bytes.push("E".charCodeAt(0), 0xff, ...new TextEncoder().encode("End of log\0"));
    const log = new FlightLog(new Uint8Array(bytes));
    expect(log.openLog(0)).toBe(true);
    return log;
}

const HEADERS = [
    "H rollPID:45,80,30",
    "H gyro_lpf1_static_hz:250",
    "H indi_act_num:4",
    "H indi_act_g1_fx:0,0,0,0",
    "H indi_tails_cxw:12",
    "H indi_rate_gains:900,900,300",
    "H learner_mode:2",
    "H position_horizontal_p:30",
    "H ekf_use_quat:1",
    "H throw_to_arm_acc_high:300",
];

const find = (groups, name) =>
    groups.flatMap((g) => g.fields.map((f) => ({ ...f, group: g.name }))).find((f) => f.name === name);

describe("header lines as written in the log", () => {
    beforeEach(() => setActivePinia(createPinia()));

    it("keeps names and values the parser renames or converts", () => {
        const lines = openLog(HEADERS).getHeaderLines();
        expect(lines).toContainEqual({ name: "gyro_lpf1_static_hz", value: "250" });
        expect(lines).toContainEqual({ name: "rollPID", value: "45,80,30" });
        expect(lines).toContainEqual({ name: "Craft name", value: "testcraft" });
        expect(lines[0]).toEqual({ name: "Product", value: "Blackbox flight data recorder by Nicholas Sherlock" });
    });

    it("belong to the open log only", () => {
        const log = openLog(HEADERS);
        const n = log.getHeaderLines().length;
        expect(log.openLog(0)).toBe(true);
        expect(log.getHeaderLines()).toHaveLength(n);
    });
});

describe("groupHeaders", () => {
    beforeEach(() => setActivePinia(createPinia()));

    it("groups Indiflight headers by prefix, not into Parameters", () => {
        const groups = groupHeaders(openLog(HEADERS).getHeaderLines());
        expect(find(groups, "indi_act_num")).toMatchObject({ group: "INDI Actuators", value: "4" });
        expect(find(groups, "indi_act_g1_fx")).toMatchObject({ group: "INDI Actuators", value: "0,0,0,0" });
        expect(find(groups, "indi_tails_cxw").group).toBe("INDI Tailsitter");
        expect(find(groups, "indi_rate_gains").group).toBe("INDI");
        expect(find(groups, "learner_mode").group).toBe("Learner");
        expect(find(groups, "position_horizontal_p").group).toBe("Position Control");
        expect(find(groups, "ekf_use_quat").group).toBe("EKF");
        expect(find(groups, "throw_to_arm_acc_high").group).toBe("Catapult / Throw to Arm");
        expect(find(groups, "rollPID").group).toBe("PID Settings");
        expect(find(groups, "gyro_lpf1_static_hz").group).toBe("Gyro Filters");
    });

    it("puts the log identity first and the frame definitions last", () => {
        const groups = groupHeaders(openLog(HEADERS).getHeaderLines());
        expect(groups[0].name).toBe("Log");
        expect(groups[0].fields.map((f) => f.name)).toContain("Firmware revision");
        expect(groups.at(-1).name).toBe("Field Definitions");
        expect(groups.at(-1).fields.map((f) => f.name)).toContain("Field I name");
    });

    it("lists every header line once, and no empty group", () => {
        const lines = openLog(HEADERS).getHeaderLines();
        const groups = groupHeaders(lines);
        const names = groups.flatMap((g) => g.fields.map((f) => f.name));
        expect(names.sort()).toEqual(lines.map((l) => l.name).sort());
        expect(groups.every((g) => g.fields.length > 0)).toBe(true);
    });

    it("groups the parsed header too, Indiflight headers the parser doesn't know included", () => {
        const groups = groupHeaders(sysConfigEntries(openLog(HEADERS).getSysConfig()));
        expect(find(groups, "rollPID")).toMatchObject({ group: "PID Settings", value: "45, 80, 30" });
        expect(find(groups, "indi_act_num")).toMatchObject({ group: "INDI Actuators", value: "4" });
        expect(find(groups, "unknownHeaders")).toBeUndefined();
    });

    it("filters by name or value, case-insensitively, and drops groups without a match", () => {
        const lines = openLog(HEADERS).getHeaderLines();
        const byName = groupHeaders(lines, { query: "  INDI_ACT " });
        expect(byName.map((g) => g.name)).toEqual(["INDI Actuators"]);
        expect(byName[0].fields.map((f) => f.name).sort()).toEqual(["indi_act_g1_fx", "indi_act_num"]);

        const byValue = groupHeaders(lines, { query: "TESTCRAFT" });
        expect(byValue.flatMap((g) => g.fields.map((f) => f.name))).toEqual(["Craft name"]);

        expect(groupHeaders(lines, { query: "no such header" })).toEqual([]);
    });

    it("sorts fields within groups and groups by name on request", () => {
        const sorted = groupHeaders(openLog(HEADERS).getHeaderLines(), { sortAlpha: true, sortGroups: true });
        expect(sorted.map((g) => g.name)).toEqual([...sorted.map((g) => g.name)].sort((a, b) => a.localeCompare(b)));
        for (const g of sorted) {
            const names = g.fields.map((f) => f.name);
            expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
        }
    });

    it("copes with no header", () => {
        expect(groupHeaders(null)).toEqual([]);
        expect(groupHeaders(undefined, { query: "x" })).toEqual([]);
        expect(sysConfigEntries(null)).toEqual([]);
    });
});

describe("headersAsText", () => {
    it("writes one name: value line per field under its group", () => {
        const text = headersAsText([
            { name: "INDI", fields: [{ name: "indi_rate_gains", value: "900,900,300" }] },
            { name: "EKF", fields: [{ name: "ekf_use_quat", value: "1" }] },
        ]);
        expect(text).toBe("[INDI]\nindi_rate_gains: 900,900,300\n\n[EKF]\nekf_use_quat: 1");
    });
});
