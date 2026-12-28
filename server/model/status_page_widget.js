const { BeanModel } = require("redbean-node/dist/bean-model");
const { R } = require("redbean-node");
const MonitorData = require("./monitor_data");

const KINDS = ["text", "ratio", "badge"];
const MAX_WIDGETS_PER_MONITOR = 12;
const MAX_LABEL_LENGTH = 100;
const ICON_REGEX = /^[a-z0-9-]+$/;
const COLOR_REGEX = /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20})$/;

class StatusPageWidget extends BeanModel {
    /**
     * Validate and normalize widget definitions for one monitor.
     * @param {object[]} widgets Untrusted widget definitions
     * @returns {object[]} Normalized widget definitions
     * @throws {Error} When widget definitions are invalid
     */
    static normalizeWidgets(widgets) {
        if (widgets === undefined || widgets === null) {
            return [];
        }

        if (!Array.isArray(widgets)) {
            throw new Error("Invalid widgets: must be an array");
        }

        if (widgets.length > MAX_WIDGETS_PER_MONITOR) {
            throw new Error(`Invalid widgets: too many widgets (max ${MAX_WIDGETS_PER_MONITOR})`);
        }

        const seen = new Set();
        const result = [];

        widgets.forEach((widget, index) => {
            if (typeof widget !== "object" || widget === null || Array.isArray(widget)) {
                throw new Error("Invalid widget: must be an object");
            }

            const key = typeof widget.key === "string" ? widget.key.trim() : "";
            if (!key || key.length > MonitorData.MAX_KEY_LENGTH || !MonitorData.KEY_REGEX.test(key)) {
                throw new Error("Invalid widget: invalid key");
            }

            if (seen.has(key)) {
                throw new Error(`Invalid widget: duplicate key "${key}"`);
            }
            seen.add(key);

            const label = typeof widget.label === "string" && widget.label.trim() ? widget.label.trim() : key;
            if (label.length > MAX_LABEL_LENGTH) {
                throw new Error("Invalid widget: label is too long");
            }

            const kind = typeof widget.kind === "string" && KINDS.includes(widget.kind) ? widget.kind : "text";

            let maxKey = null;
            if (kind === "ratio") {
                maxKey = typeof widget.maxKey === "string" ? widget.maxKey.trim() : "";
                if (!maxKey || maxKey.length > MonitorData.MAX_KEY_LENGTH || !MonitorData.KEY_REGEX.test(maxKey)) {
                    throw new Error("Invalid widget: ratio widgets need a valid maxKey");
                }
            } else if (typeof widget.maxKey === "string" && widget.maxKey.trim() !== "") {
                maxKey = widget.maxKey.trim();
                if (maxKey.length > MonitorData.MAX_KEY_LENGTH || !MonitorData.KEY_REGEX.test(maxKey)) {
                    throw new Error("Invalid widget: invalid maxKey");
                }
            }

            let icon = null;
            if (typeof widget.icon === "string" && widget.icon.trim() !== "") {
                icon = widget.icon.trim();
                if (icon.length > 64 || !ICON_REGEX.test(icon)) {
                    throw new Error("Invalid widget: invalid icon");
                }
            }

            let color = null;
            if (typeof widget.color === "string" && widget.color.trim() !== "") {
                color = widget.color.trim();
                if (color.length > 32 || !COLOR_REGEX.test(color)) {
                    throw new Error("Invalid widget: invalid color");
                }
            }

            result.push({
                key,
                label,
                kind,
                maxKey,
                icon,
                color,
                sortOrder: index + 1,
            });
        });

        return result;
    }

    /**
     * Public representation of a widget row.
     * @returns {object} Widget definition safe for the public status page
     */
    toPublicJSON() {
        return {
            key: this.key,
            label: this.label,
            kind: this.kind,
            maxKey: this.max_key || null,
            icon: this.icon || null,
            color: this.color || null,
            sortOrder: this.sort_order,
        };
    }

    /**
     * Load configured widgets for a status page keyed by monitor id.
     * @param {number} statusPageID Status page id
     * @returns {Promise<object>} Map of monitorID -> widget definitions
     */
    static async getByStatusPage(statusPageID) {
        const rows = await R.find(
            "status_page_widget",
            " status_page_id = ? ORDER BY monitor_id, sort_order, id ",
            [statusPageID]
        );

        const map = {};
        for (const row of rows) {
            if (!map[row.monitor_id]) {
                map[row.monitor_id] = [];
            }
            map[row.monitor_id].push(row);
        }

        return map;
    }

    /**
     * Public widget definitions for a status page keyed by monitor id.
     * @param {number} statusPageID Status page id
     * @returns {Promise<object>} Map of monitorID -> widget definition array
     */
    static async getPublicByStatusPage(statusPageID) {
        const rowsByMonitor = await StatusPageWidget.getByStatusPage(statusPageID);
        const result = {};
        for (const monitorID of Object.keys(rowsByMonitor)) {
            result[monitorID] = rowsByMonitor[monitorID].map((row) => row.toPublicJSON());
        }
        return result;
    }

    /**
     * Replace the widget configuration for one monitor on a status page.
     * @param {number} statusPageID Status page id
     * @param {number} monitorID Monitor id
     * @param {object[]} widgets Untrusted widget definitions
     * @returns {Promise<void>}
     */
    static async replaceForMonitor(statusPageID, monitorID, widgets) {
        const normalized = StatusPageWidget.normalizeWidgets(widgets);

        await R.exec("DELETE FROM status_page_widget WHERE status_page_id = ? AND monitor_id = ? ", [
            statusPageID,
            monitorID,
        ]);

        for (const widget of normalized) {
            const bean = R.dispense("status_page_widget");
            bean.status_page_id = statusPageID;
            bean.monitor_id = monitorID;
            bean.key = widget.key;
            bean.label = widget.label;
            bean.kind = widget.kind;
            bean.max_key = widget.maxKey;
            bean.icon = widget.icon;
            bean.color = widget.color;
            bean.sort_order = widget.sortOrder;
            await R.store(bean);
        }
    }

    /**
     * Remove widgets for monitors no longer present on a status page.
     * @param {number} statusPageID Status page id
     * @param {number[]} monitorIDs Monitor ids currently on the status page
     * @returns {Promise<void>}
     */
    static async pruneMonitors(statusPageID, monitorIDs) {
        const uniqueIDs = [...new Set(monitorIDs)];

        if (uniqueIDs.length === 0) {
            await R.exec("DELETE FROM status_page_widget WHERE status_page_id = ? ", [statusPageID]);
            return;
        }

        const slots = uniqueIDs.map(() => "?").join(",");
        await R.exec(`DELETE FROM status_page_widget WHERE status_page_id = ? AND monitor_id NOT IN (${slots})`, [
            statusPageID,
            ...uniqueIDs,
        ]);
    }

    /**
     * Return only configured keys present in a fresh snapshot.
     * @param {object[]} widgets Configured widget definitions for the monitor
     * @param {object|null} snapshot MonitorData bean
     * @param {Date|object} now Optional current time for tests
     * @returns {object|null} Public key/value map, or null when nothing to show
     */
    static getPublicValues(widgets, snapshot, now) {
        if (!widgets || widgets.length === 0 || !snapshot) {
            return null;
        }

        if (!MonitorData.isFresh(snapshot.updated_at, now)) {
            return null;
        }

        const data = MonitorData.parseStoredData(snapshot.data_json);
        const allowedKeys = new Set();
        for (const widget of widgets) {
            allowedKeys.add(widget.key);
            if (widget.max_key) {
                allowedKeys.add(widget.max_key);
            }
        }

        const values = {};
        for (const key of allowedKeys) {
            if (Object.prototype.hasOwnProperty.call(data, key)) {
                values[key] = data[key];
            }
        }

        return Object.keys(values).length > 0 ? values : null;
    }

    /**
     * Supported widget kinds.
     * @returns {string[]} Widget kinds
     */
    static get KINDS() {
        return KINDS;
    }

    /**
     * Maximum number of widgets allowed per monitor.
     * @returns {number} Widget count limit
     */
    static get MAX_WIDGETS_PER_MONITOR() {
        return MAX_WIDGETS_PER_MONITOR;
    }
}

module.exports = StatusPageWidget;
