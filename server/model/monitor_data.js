const { BeanModel } = require("redbean-node/dist/bean-model");
const { R } = require("redbean-node");
const dayjs = require("dayjs");

const MAX_DATA_BYTES = 4096;
const MAX_KEYS = 32;
const MAX_KEY_LENGTH = 64;
const MAX_STRING_LENGTH = 256;
const MAX_DATA_AGE_SECONDS = 600;

const KEY_REGEX = /^[A-Za-z0-9_.-]+$/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

class MonitorData extends BeanModel {
    /**
     * Validate and normalize an untrusted flat JSON object of scalar values.
     * Accepts either the raw query string or an already parsed object.
     * Returns undefined when no data was supplied (absent/empty), so callers can
     * leave the existing snapshot untouched.
     * @param {string|object|undefined|null} input Raw `data` query value or object
     * @returns {{ data: object, json: string } | undefined} Normalized payload
     * @throws {Error} When the payload is not a valid flat scalar object
     */
    static validateAndNormalize(input) {
        if (input === undefined || input === null || input === "") {
            return undefined;
        }

        let parsed = input;

        if (typeof input === "string") {
            if (Buffer.byteLength(input, "utf8") > MAX_DATA_BYTES) {
                throw new Error("Invalid data: payload too large");
            }

            try {
                parsed = JSON.parse(input);
            } catch (e) {
                throw new Error("Invalid data: must be valid JSON");
            }
        }

        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
            throw new Error("Invalid data: must be a JSON object");
        }

        const keys = Object.keys(parsed);
        if (keys.length > MAX_KEYS) {
            throw new Error(`Invalid data: too many keys (max ${MAX_KEYS})`);
        }

        const normalized = {};

        for (const key of keys) {
            if (typeof key !== "string" || key.length === 0 || key.length > MAX_KEY_LENGTH) {
                throw new Error(`Invalid data: key must be 1-${MAX_KEY_LENGTH} characters`);
            }

            if (!KEY_REGEX.test(key) || FORBIDDEN_KEYS.has(key)) {
                throw new Error(`Invalid data: invalid key "${key}"`);
            }

            const value = parsed[key];

            if (typeof value === "string") {
                if (value.length > MAX_STRING_LENGTH) {
                    throw new Error(`Invalid data: value for "${key}" is too long`);
                }
                normalized[key] = value;
            } else if (typeof value === "number") {
                if (!Number.isFinite(value)) {
                    throw new Error(`Invalid data: value for "${key}" must be finite`);
                }
                normalized[key] = value;
            } else if (typeof value === "boolean") {
                normalized[key] = value;
            } else {
                throw new Error(`Invalid data: value for "${key}" must be a string, number, or boolean`);
            }
        }

        const json = JSON.stringify(normalized);
        if (Buffer.byteLength(json, "utf8") > MAX_DATA_BYTES) {
            throw new Error("Invalid data: payload too large");
        }

        return {
            data: normalized,
            json,
        };
    }

    /**
     * Parse stored snapshot JSON; returns an empty object if corrupt.
     * @param {string} dataJson Stored JSON
     * @returns {object} Flat data object
     */
    static parseStoredData(dataJson) {
        try {
            const parsed = JSON.parse(dataJson);
            if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
                return parsed;
            }
        } catch (e) {
            // fall through
        }
        return {};
    }

    /**
     * Whether a snapshot timestamp is still fresh enough to publish.
     * @param {string|Date} updatedAt Stored updated_at value
     * @param {Date|object} now Optional current time for tests
     * @returns {boolean} True when fresh
     */
    static isFresh(updatedAt, now = dayjs.utc()) {
        if (!updatedAt) {
            return false;
        }

        const updated = dayjs.utc(updatedAt);
        if (!updated.isValid()) {
            return false;
        }

        const current = dayjs.isDayjs(now) ? now : dayjs.utc(now);
        return current.diff(updated, "second") <= MAX_DATA_AGE_SECONDS;
    }

    /**
     * Get the stored snapshot for a monitor.
     * @param {number} monitorID Monitor id
     * @returns {Promise<MonitorData|null>} Monitor data bean or null
     */
    static async getByMonitorID(monitorID) {
        return await R.findOne("monitor_data", " monitor_id = ? ", [monitorID]);
    }

    /**
     * Store the latest metadata snapshot for a monitor.
     * @param {number} monitorID Monitor id
     * @param {string|object} input Raw JSON string or flat object
     * @param {Date|object} now Optional current time for tests
     * @returns {Promise<MonitorData|null>} Stored bean, or null when input was empty
     */
    static async save(monitorID, input, now = dayjs.utc()) {
        const validated = MonitorData.validateAndNormalize(input);
        if (!validated) {
            return null;
        }

        let bean = await MonitorData.getByMonitorID(monitorID);
        if (!bean) {
            bean = R.dispense("monitor_data");
            bean.monitor_id = monitorID;
        }

        bean.data_json = validated.json;
        bean.updated_at = R.isoDateTimeMillis(dayjs.utc(now));
        await R.store(bean);

        return bean;
    }

    /**
     * Maximum accepted payload size in bytes.
     * @returns {number} Byte limit
     */
    static get MAX_DATA_BYTES() {
        return MAX_DATA_BYTES;
    }

    /**
     * Maximum number of keys in one snapshot.
     * @returns {number} Key count limit
     */
    static get MAX_KEYS() {
        return MAX_KEYS;
    }

    /**
     * Maximum length of a data key.
     * @returns {number} Key length limit
     */
    static get MAX_KEY_LENGTH() {
        return MAX_KEY_LENGTH;
    }

    /**
     * Maximum length of a string value.
     * @returns {number} String length limit
     */
    static get MAX_STRING_LENGTH() {
        return MAX_STRING_LENGTH;
    }

    /**
     * Seconds before a snapshot is treated as stale.
     * @returns {number} Freshness window in seconds
     */
    static get MAX_DATA_AGE_SECONDS() {
        return MAX_DATA_AGE_SECONDS;
    }

    /**
     * Allowed key charset/length pattern.
     * @returns {RegExp} Key regex
     */
    static get KEY_REGEX() {
        return KEY_REGEX;
    }
}

module.exports = MonitorData;
