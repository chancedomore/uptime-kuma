process.env.UPTIME_KUMA_HIDE_LOG = ["info_db", "info_server", "info_monitor", "warn_monitor", "debug"].join(",");

const { describe, test, before, after } = require("node:test");
const assert = require("node:assert");
const express = require("express");
const { R } = require("redbean-node");
const dayjs = require("dayjs");
const utc = require("dayjs/plugin/utc");
const TestDB = require("../mock-testdb");
const MonitorData = require("../../server/model/monitor_data");
const StatusPageWidget = require("../../server/model/status_page_widget");
const StatusPage = require("../../server/model/status_page");
const { Settings } = require("../../server/settings");
const { UP, DOWN } = require("../../src/util");

dayjs.extend(utc);

const testDb = new TestDB("./data/test-status-widgets");

let userID;
let statusPage;
let monitorA;
let monitorB;
let httpServer;
let httpPort;

describe("MonitorData validation", () => {
    test("accepts flat scalar objects and preserves types", () => {
        const result = MonitorData.validateAndNormalize(
            JSON.stringify({
                players: 3,
                max_players: 10,
                version: "1.21.90",
                modded: false,
                label: "A B",
            })
        );

        assert.deepStrictEqual(result.data, {
            players: 3,
            max_players: 10,
            version: "1.21.90",
            modded: false,
            label: "A B",
        });
        assert.strictEqual(result.json, JSON.stringify(result.data));
    });

    test("treats absent/empty input as no update", () => {
        assert.strictEqual(MonitorData.validateAndNormalize(undefined), undefined);
        assert.strictEqual(MonitorData.validateAndNormalize(null), undefined);
        assert.strictEqual(MonitorData.validateAndNormalize(""), undefined);
    });

    test("rejects malformed, nested, null, oversized and invalid-key payloads", () => {
        const bad = [
            "{",
            "[]",
            "null",
            '"x"',
            JSON.stringify({ a: { b: 1 } }),
            JSON.stringify({ a: [1] }),
            JSON.stringify({ a: null }),
            JSON.stringify({ "bad key": 1 }),
            JSON.stringify({ "a/b": 1 }),
            '{"__proto__":1}',
            JSON.stringify({ version: "x".repeat(MonitorData.MAX_STRING_LENGTH + 1) }),
            JSON.stringify(Object.fromEntries(Array.from({ length: MonitorData.MAX_KEYS + 1 }, (_, i) => [`k${i}`, i]))),
            `{${" ".repeat(MonitorData.MAX_DATA_BYTES)}}`,
        ];

        for (const payload of bad) {
            assert.throws(() => MonitorData.validateAndNormalize(payload), /Invalid data/, payload.slice(0, 40));
        }
    });
});

describe("StatusPageWidget validation", () => {
    test("normalizes valid text, ratio and badge widgets", () => {
        const widgets = StatusPageWidget.normalizeWidgets([
            { key: "players", label: "Players", kind: "ratio", maxKey: "max_players", icon: "users" },
            { key: "version", label: "Version", kind: "text", icon: "cube" },
            { key: "online", kind: "badge", color: "#22c55e" },
        ]);

        assert.deepStrictEqual(widgets, [
            {
                key: "players",
                label: "Players",
                kind: "ratio",
                maxKey: "max_players",
                icon: "users",
                color: null,
                sortOrder: 1,
            },
            {
                key: "version",
                label: "Version",
                kind: "text",
                maxKey: null,
                icon: "cube",
                color: null,
                sortOrder: 2,
            },
            {
                key: "online",
                label: "online",
                kind: "badge",
                maxKey: null,
                icon: null,
                color: "#22c55e",
                sortOrder: 3,
            },
        ]);
    });

    test("rejects duplicate keys, missing ratio maxKey and unsafe fields", () => {
        const bad = [
            "not-an-array",
            [{ key: "players" }, { key: "players" }],
            [{ key: "players", kind: "ratio" }],
            [{ key: "players", kind: "ratio", maxKey: "bad key" }],
            [{ key: "players", icon: "users;drop" }],
            [{ key: "players", color: "url(javascript:alert(1))" }],
            [{ key: "bad key" }],
            Array.from({ length: StatusPageWidget.MAX_WIDGETS_PER_MONITOR + 1 }, (_, i) => ({ key: `k${i}` })),
        ];

        for (const widgets of bad) {
            assert.throws(() => StatusPageWidget.normalizeWidgets(widgets), /Invalid widget/, JSON.stringify(widgets));
        }
    });
});

describe("Status page widget exposure", () => {
    before(async () => {
        await testDb.create();

        assert.strictEqual(await R.hasTable("monitor_data"), true);
        assert.strictEqual(await R.hasTable("status_page_widget"), true);

        const user = R.dispense("user");
        user.username = "widgets-test";
        user.password = "widgets-test";
        user.active = true;
        await R.store(user);
        userID = user.id;

        statusPage = R.dispense("status_page");
        statusPage.slug = "widgets";
        statusPage.title = "Widgets";
        statusPage.icon = "";
        statusPage.theme = "auto";
        statusPage.autoRefreshInterval = 300;
        await R.store(statusPage);

        monitorA = await createMonitor("brody");
        monitorB = await createMonitor("palworld");

        const group = R.dispense("group");
        group.name = "Games";
        group.public = true;
        group.status_page_id = statusPage.id;
        group.weight = 1;
        await R.store(group);

        for (const monitor of [monitorA, monitorB]) {
            const relation = R.dispense("monitor_group");
            relation.group_id = group.id;
            relation.monitor_id = monitor.id;
            relation.weight = 1;
            await R.store(relation);
        }

        const router = require("../../server/routers/status-page-router");
        const app = express();
        app.use(router);
        httpServer = app.listen(0);
        httpPort = httpServer.address().port;
    });

    after(async () => {
        Settings.stopCacheCleaner();
        httpServer.closeAllConnections();
        await new Promise((resolve) => httpServer.close(resolve));
        await testDb.destroy();
    });

    test("public status page data returns widget definitions but never values", async () => {
        await MonitorData.save(monitorA.id, {
            players: 3,
            max_players: 10,
            version: "1.21.90",
            private_note: "do not publish",
        });

        await StatusPageWidget.replaceForMonitor(statusPage.id, monitorA.id, [
            { key: "players", label: "Players", kind: "ratio", maxKey: "max_players" },
            { key: "version", label: "Version", kind: "text" },
        ]);

        const data = await StatusPage.getStatusPageData(statusPage);
        const monitors = data.publicGroupList[0].monitorList;
        const publicA = monitors.find((m) => m.id === monitorA.id);
        const publicB = monitors.find((m) => m.id === monitorB.id);

        assert.deepStrictEqual(publicA.widgets, [
            {
                key: "players",
                label: "Players",
                kind: "ratio",
                maxKey: "max_players",
                icon: null,
                color: null,
                sortOrder: 1,
            },
            {
                key: "version",
                label: "Version",
                kind: "text",
                maxKey: null,
                icon: null,
                color: null,
                sortOrder: 2,
            },
        ]);
        assert.deepStrictEqual(publicB.widgets, []);
        assert.ok(!JSON.stringify(data).includes("private_note"));
        assert.ok(!JSON.stringify(data).includes("1.21.90"));
    });

    test("heartbeat widget data only includes configured keys for UP, fresh monitors", async () => {
        const now = dayjs.utc();
        await MonitorData.save(
            monitorA.id,
            {
                players: 3,
                max_players: 10,
                version: "1.21.90",
                private_note: "do not publish",
            },
            now
        );

        await MonitorData.save(
            monitorB.id,
            {
                players: 4,
                max_players: 20,
            },
            now
        );

        const fresh = await StatusPage.getWidgetData(
            statusPage.id,
            [monitorA.id, monitorB.id],
            {
                [monitorA.id]: UP,
                [monitorB.id]: UP,
            },
            now
        );

        // monitorB has no widgets configured, so its snapshot stays private.
        assert.deepStrictEqual(fresh, {
            [monitorA.id]: {
                players: 3,
                max_players: 10,
                version: "1.21.90",
            },
        });

        const down = await StatusPage.getWidgetData(
            statusPage.id,
            [monitorA.id],
            { [monitorA.id]: DOWN },
            now
        );
        assert.deepStrictEqual(down, {});

        const stale = await StatusPage.getWidgetData(
            statusPage.id,
            [monitorA.id],
            { [monitorA.id]: UP },
            now.add(MonitorData.MAX_DATA_AGE_SECONDS + 1, "second")
        );
        assert.deepStrictEqual(stale, {});
    });

    test("heartbeat endpoint publishes widgetData for configured keys only", async () => {
        const now = dayjs.utc();
        await MonitorData.save(
            monitorA.id,
            {
                players: 5,
                max_players: 10,
                version: "1.21.90",
                private_note: "do not publish",
            },
            now
        );
        await StatusPageWidget.replaceForMonitor(statusPage.id, monitorA.id, [
            { key: "players", label: "Players", kind: "ratio", maxKey: "max_players" },
            { key: "version", label: "Version", kind: "text" },
        ]);

        const beat = R.dispense("heartbeat");
        beat.monitor_id = monitorA.id;
        beat.status = UP;
        beat.msg = "OK";
        beat.ping = null;
        beat.time = R.isoDateTimeMillis(now);
        beat.end_time = beat.time;
        beat.duration = 0;
        beat.retries = 0;
        beat.downCount = 0;
        await R.store(beat);

        const response = await fetch(`http://127.0.0.1:${httpPort}/api/status-page/heartbeat/widgets`);
        assert.strictEqual(response.status, 200);
        const body = await response.json();

        assert.deepStrictEqual(body.widgetData, {
            [monitorA.id]: {
                players: 5,
                max_players: 10,
                version: "1.21.90",
            },
        });
        assert.ok(!JSON.stringify(body).includes("private_note"));

        const pageResponse = await fetch(`http://127.0.0.1:${httpPort}/api/status-page/widgets`);
        assert.strictEqual(pageResponse.status, 200);
        const pageBody = await pageResponse.json();
        const publicA = pageBody.publicGroupList[0].monitorList.find((m) => m.id === monitorA.id);
        assert.deepStrictEqual(
            publicA.widgets.map((w) => w.key),
            ["players", "version"]
        );
        assert.ok(!JSON.stringify(pageBody).includes("private_note"));
    });

    test("replacing widgets updates the allow-list and pruning removes monitors no longer on the page", async () => {
        await StatusPageWidget.replaceForMonitor(statusPage.id, monitorA.id, [
            { key: "version", label: "Version", kind: "text" },
        ]);

        const definitions = await StatusPageWidget.getPublicByStatusPage(statusPage.id);
        assert.deepStrictEqual(
            definitions[monitorA.id].map((w) => w.key),
            ["version"]
        );
        assert.strictEqual(definitions[monitorB.id], undefined);

        await StatusPageWidget.replaceForMonitor(statusPage.id, monitorB.id, [
            { key: "players", label: "Players", kind: "text" },
        ]);
        await StatusPageWidget.pruneMonitors(statusPage.id, [monitorA.id]);

        const pruned = await StatusPageWidget.getPublicByStatusPage(statusPage.id);
        assert.deepStrictEqual(Object.keys(pruned), [String(monitorA.id)]);
        assert.strictEqual(pruned[monitorB.id], undefined);
    });
});

/**
 * Create a push monitor for tests.
 * @param {string} name monitor name
 * @returns {Promise<object>} Stored monitor bean
 */
async function createMonitor(name) {
    const monitor = R.dispense("monitor");
    monitor.name = name;
    monitor.type = "push";
    monitor.active = true;
    monitor.user_id = userID;
    monitor.interval = 60;
    monitor.maxretries = 0;
    monitor.upside_down = false;
    await R.store(monitor);
    return monitor;
}
