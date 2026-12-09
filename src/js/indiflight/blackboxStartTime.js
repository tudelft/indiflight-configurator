/**
 * The "Log start datetime" header of a blackbox log. The firmware writes it from the flight controller's clock, which
 * runs from power-up until the configurator (or a GPS) sets it; before that it writes year 0. The log database dates
 * and sorts flights by this header, so a log without a plausible one gets a time from the user written into it.
 */

const KEY = "H Log start datetime:";
const KEY_BYTES = new TextEncoder().encode(KEY);
const LF = 0x0a;
const H = 0x48;
const SPACE = 0x20;

// Earlier than this is a clock that was never set, or started from a default date.
export const MIN_PLAUSIBLE_YEAR = 2020;
// Allows for a flight controller clock or time zone setting that is somewhat off.
const MAX_FUTURE_MS = 24 * 3600 * 1000;
// A header that has not ended by then is not one.
export const MAX_HEADER_BYTES = 256 * 1024;

const ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/;

/**
 * The time a header value stands for, or null when it is not a plausible recording time. A value without an offset
 * is UTC, as the log database reads it.
 *
 * @param {string} value
 * @param {Date} [now]
 * @returns {Date|null}
 */
export function parseStartTime(value, now = new Date()) {
    const match = ISO.exec(value.trim());
    if (!match || Number(match[1]) < MIN_PLAUSIBLE_YEAR) {
        return null;
    }
    const date = new Date(match[8] ? value.trim() : `${value.trim()}Z`);
    if (Number.isNaN(date.getTime()) || date.getTime() > now.getTime() + MAX_FUTURE_MS) {
        return null;
    }
    return date;
}

/**
 * Where the first header of a log has its start time, and whether that time is plausible.
 *
 * - incomplete: `bytes` ends before the answer is known (pass `complete` once the whole file is there)
 * - notBlackbox: the data does not start with a blackbox header
 * - ok: `date` is the start time
 * - invalid: the value at [start, end) is not a plausible time
 * - missing: the header (which ends at `headerEnd`) has no start time
 *
 * @param {Uint8Array} bytes  the log from its first byte on
 * @param {boolean} [complete]  `bytes` is the whole log
 * @returns {{status: "incomplete"|"notBlackbox"|"ok"|"invalid"|"missing", date?: Date, value?: string,
 *   start?: number, end?: number, headerEnd?: number}}
 */
export function inspectStartTime(bytes, complete = false) {
    if (bytes.length < 2) {
        return { status: complete ? "notBlackbox" : "incomplete" };
    }
    if (bytes[0] !== H || bytes[1] !== SPACE) {
        return { status: "notBlackbox" };
    }
    let line = 0;
    while (line < bytes.length) {
        if (bytes[line] !== H) {
            return { status: "missing", headerEnd: line };
        }
        const lf = bytes.indexOf(LF, line);
        if (lf < 0) {
            break;
        }
        if (startsWith(bytes, line, KEY_BYTES)) {
            const start = line + KEY_BYTES.length;
            // The firmware ends lines with \n; tolerate a \r before it
            const end = bytes[lf - 1] === 0x0d ? lf - 1 : lf;
            const value = new TextDecoder().decode(bytes.subarray(start, end));
            const date = parseStartTime(value);
            return date ? { status: "ok", date, value, start, end } : { status: "invalid", value, start, end };
        }
        line = lf + 1;
    }
    if (!complete && bytes.length < MAX_HEADER_BYTES) {
        return { status: "incomplete" };
    }
    // A header-only log: it ends after its last complete line
    return complete && line === bytes.length ? { status: "missing", headerEnd: line } : { status: "notBlackbox" };
}

function startsWith(bytes, at, prefix) {
    if (at + prefix.length > bytes.length) {
        return false;
    }
    for (let i = 0; i < prefix.length; i++) {
        if (bytes[at + i] !== prefix[i]) {
            return false;
        }
    }
    return true;
}

const pad = (n, width = 2) => String(Math.abs(n)).padStart(width, "0");

/**
 * `date` in the firmware's format, shaped like `like` so the header keeps its length: with an offset (local time)
 * when `like` has one, else UTC; with milliseconds when `like` has them.
 *
 * @param {Date} date
 * @param {string} [like]  the value it replaces; default "0000-01-01T00:00:00.000+00:00" as the firmware writes it
 * @returns {string}
 */
export function formatStartTime(date, like = "0000-01-01T00:00:00.000+00:00") {
    const match = ISO.exec(like.trim());
    const withMs = !match || match[7] !== undefined;
    const withOffset = !match || match[8] !== undefined;
    const ms = withMs ? `.${pad(date.getMilliseconds(), 3)}` : "";
    if (!withOffset) {
        return (
            `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}` +
            `T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}${ms}`
        );
    }
    const offset = -date.getTimezoneOffset();
    const sign = offset < 0 ? "-" : "+";
    return (
        `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
        `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${ms}` +
        `${sign}${pad(Math.trunc(offset / 60))}:${pad(offset % 60)}`
    );
}

/**
 * `bytes` with `date` as the start time of its first header, when that header has no plausible one. The value is
 * replaced in place (same length, as the firmware writes it); a header without the line gets it at its end.
 * Returns `bytes` itself when there is nothing to change.
 *
 * @param {Uint8Array} bytes  the log from its first byte on, at least up to the end of its first header
 * @param {Date} date
 * @param {boolean} [complete]  `bytes` is the whole log
 * @returns {Uint8Array}
 */
export function patchStartTime(bytes, date, complete = false) {
    const found = inspectStartTime(bytes, complete);
    if (found.status === "invalid") {
        const value = new TextEncoder().encode(formatStartTime(date, found.value));
        return concat([bytes.subarray(0, found.start), value, bytes.subarray(found.end)]);
    }
    if (found.status === "missing") {
        const line = new TextEncoder().encode(`${KEY}${formatStartTime(date)}\n`);
        return concat([bytes.subarray(0, found.headerEnd), line, bytes.subarray(found.headerEnd)]);
    }
    return bytes;
}

/** @param {Uint8Array[]} parts */
export function concat(parts) {
    const out = new Uint8Array(parts.reduce((sum, p) => sum + p.byteLength, 0));
    let offset = 0;
    for (const part of parts) {
        out.set(part, offset);
        offset += part.byteLength;
    }
    return out;
}

/**
 * Patches a log on its way through in chunks: holds the chunks back until its first header is complete, then lets
 * everything pass.
 *
 * @param {Date|null} date  null: pass the log through unchanged
 */
export function startTimePatcher(date) {
    let pending = [];
    let done = date === null;
    function flush(complete) {
        done = true;
        const bytes = concat(pending);
        pending = [];
        return [patchStartTime(bytes, date, complete)];
    }
    return {
        /** @param {Uint8Array} chunk  @returns {Uint8Array[]} what to write now */
        push(chunk) {
            if (done) {
                return [chunk];
            }
            pending.push(chunk);
            const bytes = pending.length === 1 ? chunk : concat(pending);
            pending = [bytes];
            return inspectStartTime(bytes).status === "incomplete" ? [] : flush(false);
        },
        /** @returns {Uint8Array[]} what is left at the end of the log */
        finish() {
            return done ? [] : flush(true);
        },
    };
}
