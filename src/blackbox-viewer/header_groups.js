// Groups the parsed log header (FlightLog.getSysConfig()) for the searchable header tables of the blackbox viewer
// and the flight plotter.

/** The groups of Betaflight settings, in display order. Other groups follow them. */
export const GROUP_ORDER = [
    "PID Settings",
    "PID Sliders",
    "PID Controller",
    "Feedforward",
    "Rates",
    "Rate Limits",
    "Parameters",
    "Motor / ESC",
    "Gyro Filters",
    "Dynamic Notch",
    "RPM Filter",
    "D-Term Filters",
    "RC Smoothing",
    "Features",
    "Disabled Fields",
];

// Group assignment by sysConfig key
const EXPLICIT_GROUPS = {
    rollPID: "PID Settings",
    pitchPID: "PID Settings",
    yawPID: "PID Settings",
    levelPID: "PID Settings",
    altPID: "PID Settings",
    velPID: "PID Settings",
    magPID: "PID Settings",
    posPID: "PID Settings",
    posrPID: "PID Settings",
    navrPID: "PID Settings",
    rates_type: "Rates",
    rates: "Rates",
    rate_limits: "Rate Limits",
    rc_rates: "Rates",
    rc_expo: "Rates",
    rcYawRate: "Rates",
    rcYawExpo: "Rates",
    d_max: "PID Controller",
    d_max_gain: "PID Controller",
    d_max_advance: "PID Controller",
    tpa_rate: "PID Controller",
    tpa_breakpoint: "PID Controller",
    thrust_linear: "PID Controller",
    pidSumLimit: "PID Controller",
    pidSumLimitYaw: "PID Controller",
    vbat_sag_compensation: "PID Controller",
    vbat_pid_compensation: "PID Controller",
    iterm_relax: "PID Controller",
    iterm_relax_type: "PID Controller",
    iterm_relax_cutoff: "PID Controller",
    abs_control_gain: "PID Controller",
    use_integrated_yaw: "PID Controller",
    pidAtMinThrottle: "PID Controller",
    features: "Features",
    fields_disabled_mask: "Disabled Fields",
    looptime: "Parameters",
    gyro_sync_denom: "Parameters",
    pid_process_denom: "Parameters",
    debug_mode: "Parameters",
    deadband: "Parameters",
    yaw_deadband: "Parameters",
    vbatscale: "Parameters",
    vbatref: "Parameters",
    vbatmincellvoltage: "Parameters",
    vbatmaxcellvoltage: "Parameters",
    vbatwarningcellvoltage: "Parameters",
    minthrottle: "Parameters",
    maxthrottle: "Parameters",
    thrMid: "Parameters",
    thrExpo: "Parameters",
    yawRateAccelLimit: "Parameters",
    rateAccelLimit: "Parameters",
    setpointRelaxRatio: "Parameters",
    pidController: "Parameters",
    yaw_p_limit: "Parameters",
    rollPitchItermResetRate: "Parameters",
    yawItermResetRate: "Parameters",
    itermThrottleGain: "Parameters",
    ptermSetpointWeight: "Parameters",
    dtermSetpointWeight: "Parameters",
    H_sensitivity: "Parameters",
    iterm_reset_offset: "Parameters",
    airmode_activate_throttle: "Parameters",
    acc_hardware: "Parameters",
    baro_hardware: "Parameters",
    mag_hardware: "Parameters",
    currentMeter: "Parameters",
    currentMeterOffset: "Parameters",
    currentMeterScale: "Parameters",
    gyro_to_use: "Parameters",
    gyro_enabled_bitmask: "Parameters",
    serialrx_provider: "RC Smoothing",
    yaw_lpf_hz: "Gyro Filters",
    digitalIdleOffset: "Motor / ESC",
};

const PREFIX_GROUPS = [
    ["simplified_", "PID Sliders"],
    ["ff_", "Feedforward"],
    ["anti_gravity_", "PID Controller"],
    ["tpa_low_", "PID Controller"],
    ["gyro_rpm_", "RPM Filter"],
    ["rpm_", "RPM Filter"],
    ["dterm_rpm_", "RPM Filter"],
    ["dyn_notch_", "Dynamic Notch"],
    ["gyro_", "Gyro Filters"],
    ["dterm_", "D-Term Filters"],
    ["rc_smoothing_", "RC Smoothing"],
    ["rc_interpolation", "RC Smoothing"],
    ["motor", "Motor / ESC"],
    ["throttle", "Motor / ESC"],
    ["dshot", "Motor / ESC"],
    ["dyn_idle_", "Motor / ESC"],
    ["dynamic_idle", "Motor / ESC"],
    ["unsynced_", "Motor / ESC"],
    ["fast_pwm_", "Motor / ESC"],
    // Indiflight
    ["indi_tails_", "INDI Tailsitter"],
    ["indi_act_", "INDI Actuators"],
    ["indi_wls_", "INDI Actuators"],
    ["indi_", "INDI"],
    ["position_", "Position Control"],
    ["ekf_", "EKF"],
    ["learner_", "Learner"],
    ["catapult_", "Catapult / Throw to Arm"],
    ["throw_to_arm_", "Catapult / Throw to Arm"],
    ["gps_rescue_", "GPS Rescue"],
    ["gps_", "GPS"],
];

const LOG_HEADERS = new Set([
    "Product",
    "Data version",
    "Firmware type",
    "Firmware revision",
    "Firmware date",
    "Board information",
    "MCU ID",
    "Log start datetime",
    "Craft name",
    "I interval",
    "P interval",
    "P ratio",
]);

function getHeaderGroup(key) {
    if (LOG_HEADERS.has(key)) {
        return "Log";
    }
    if (key.startsWith("Field ")) {
        return "Field Definitions";
    }
    if (EXPLICIT_GROUPS[key]) {
        return EXPLICIT_GROUPS[key];
    }
    for (const [prefix, group] of PREFIX_GROUPS) {
        if (key.startsWith(prefix)) {
            return group;
        }
    }
    return "Parameters";
}

function formatHeaderValue(val) {
    if (val == null) {
        return null;
    }
    if (Array.isArray(val)) {
        if (val.every((v) => v == null)) {
            return null;
        }
        return val.map((v) => (v == null ? "-" : String(v))).join(", ");
    }
    return String(val);
}

const HEADER_SKIP_KEYS = new Set([
    "unknownHeaders",
    "firmwareType",
    "Craft_name",
    "firmware",
    "firmwareVersion",
    "boardIdentifier",
    "flightControllerIdentifier",
    "flightControllerVersion",
]);

/**
 * The parsed header as a list, skipping unset values. The parser renames some headers and converts some values.
 * @param {Object} sysConfig  FlightLog.getSysConfig()
 * @returns {{name: string, value: string}[]}
 */
export function sysConfigEntries(sysConfig) {
    const s = sysConfig || {};
    const entries = [];
    for (const key of Object.keys(s)) {
        const formatted = HEADER_SKIP_KEYS.has(key) ? null : formatHeaderValue(s[key]);
        if (formatted != null) {
            entries.push({ name: key, value: formatted });
        }
    }
    for (const h of Array.isArray(s.unknownHeaders) ? s.unknownHeaders : []) {
        entries.push({ name: h.name, value: String(h.value) });
    }
    return entries;
}

function filterAndSort(fields, query, sortAlpha) {
    let result = fields;
    if (query) {
        result = result.filter((f) => f.name.toLowerCase().includes(query) || f.value.toLowerCase().includes(query));
    }
    if (sortAlpha && result.length > 0) {
        result = [...result].sort((a, b) => a.name.localeCompare(b.name));
    }
    return result;
}

/**
 * Header entries by group: "Log" first, then GROUP_ORDER, other groups, and the frame definitions last. Groups
 * without a match are left out.
 * @param {{name: string, value: string}[]} entries  sysConfigEntries(), or FlightLog.getHeaderLines()
 * @param {{query?: string, sortAlpha?: boolean, sortGroups?: boolean}} [options]  query matches name or value,
 *     case-insensitive; sortAlpha sorts the fields of each group by name, sortGroups the groups by name
 * @returns {{name: string, fields: {name: string, value: string, group: string}[]}[]}
 */
export function groupHeaders(entries, { query = "", sortAlpha = false, sortGroups = false } = {}) {
    const groups = {};
    for (const { name, value } of entries || []) {
        const group = getHeaderGroup(name);
        (groups[group] ??= []).push({ name, value, group });
    }
    const first = ["Log", ...GROUP_ORDER];
    const last = ["Field Definitions"];
    const names = [
        ...first,
        ...Object.keys(groups).filter((name) => !first.includes(name) && !last.includes(name)),
        ...last,
    ].filter((name) => groups[name]);
    const q = query.trim().toLowerCase();
    const result = names
        .map((name) => ({ name, fields: filterAndSort(groups[name], q, sortAlpha) }))
        .filter((g) => g.fields.length > 0);
    if (sortGroups) {
        result.sort((a, b) => a.name.localeCompare(b.name));
    }
    return result;
}

/** The groups as plain text, one "name: value" line per field, for the clipboard. */
export function headersAsText(groups) {
    return groups.map((g) => [`[${g.name}]`, ...g.fields.map((f) => `${f.name}: ${f.value}`)].join("\n")).join("\n\n");
}
