<template>
    <div ref="MonitorSettingDialog" class="modal fade" tabindex="-1">
        <div class="modal-dialog">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">
                        {{ $t("Monitor Setting", [monitor.name]) }}
                    </h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" :aria-label="$t('Close')" />
                </div>
                <div class="modal-body">
                    <div class="my-3 form-check">
                        <input
                            id="show-clickable-link"
                            v-model="monitor.isClickAble"
                            class="form-check-input"
                            type="checkbox"
                            data-testid="show-clickable-link"
                            @click="toggleLink(monitor.group_index, monitor.monitor_index)"
                        />
                        <label class="form-check-label" for="show-clickable-link">
                            {{ $t("Show Clickable Link") }}
                        </label>
                        <div class="form-text">
                            {{ $t("Show Clickable Link Description") }}
                        </div>
                    </div>

                    <!-- Custom URL -->
                    <template v-if="monitor.isClickAble">
                        <label for="customUrl" class="form-label">{{ $t("Custom URL") }}</label>
                        <input
                            id="customUrl"
                            :value="monitor.url"
                            type="url"
                            class="form-control"
                            data-testid="custom-url-input"
                            @input="(e) => changeUrl(monitor.group_index, monitor.monitor_index, e.target!.value)"
                        />

                        <div class="form-text mb-3">
                            {{ $t("customUrlDescription") }}
                        </div>
                    </template>

                    <hr />

                    <h6 class="mt-3">{{ $t("Widgets") }}</h6>
                    <p class="form-text">{{ $t("widgetEditorDescription") }}</p>

                    <div v-if="!dataLoaded" class="form-text">{{ $t("Loading...") }}</div>
                    <template v-else>
                        <div v-if="hasSnapshot" class="form-text mb-2">
                            <span>{{ $t("Available data keys") }}:</span>
                            <code v-for="key in availableKeyList" :key="key" class="ms-1">{{ key }}={{ snapshotData[key] }}</code>
                        </div>
                        <div v-else class="alert alert-info py-2 small">
                            {{ $t("widgetNoSnapshot") }}
                        </div>
                    </template>

                    <div v-if="monitorElement && monitorElement.widgets && monitorElement.widgets.length > 0">
                        <div
                            v-for="(widget, index) in monitorElement.widgets"
                            :key="index"
                            class="border rounded p-2 mb-2 widget-editor-row"
                        >
                            <div class="row g-2">
                                <div class="col-6">
                                    <label class="form-label small mb-1">{{ $t("Key") }}</label>
                                    <input
                                        v-model.trim="widget.key"
                                        type="text"
                                        class="form-control form-control-sm"
                                        list="monitor-data-keys"
                                        data-testid="widget-key"
                                    />
                                </div>
                                <div class="col-6">
                                    <label class="form-label small mb-1">{{ $t("Label") }}</label>
                                    <input
                                        v-model="widget.label"
                                        type="text"
                                        class="form-control form-control-sm"
                                        :placeholder="widget.key"
                                        data-testid="widget-label"
                                    />
                                </div>
                                <div class="col-4">
                                    <label class="form-label small mb-1">{{ $t("Kind") }}</label>
                                    <select
                                        v-model="widget.kind"
                                        class="form-select form-select-sm"
                                        data-testid="widget-kind"
                                        @change="onKindChange(widget)"
                                    >
                                        <option value="text">text</option>
                                        <option value="ratio">ratio</option>
                                        <option value="badge">badge</option>
                                    </select>
                                </div>
                                <div v-if="widget.kind === 'ratio'" class="col-4">
                                    <label class="form-label small mb-1">{{ $t("Max key") }}</label>
                                    <input
                                        v-model.trim="widget.maxKey"
                                        type="text"
                                        class="form-control form-control-sm"
                                        list="monitor-data-keys"
                                        data-testid="widget-max-key"
                                    />
                                </div>
                                <div class="col-4">
                                    <label class="form-label small mb-1">{{ $t("Icon") }}</label>
                                    <input
                                        v-model.trim="widget.icon"
                                        type="text"
                                        class="form-control form-control-sm"
                                        placeholder="users"
                                        data-testid="widget-icon"
                                    />
                                </div>
                                <div class="col-4">
                                    <label class="form-label small mb-1">{{ $t("Color") }}</label>
                                    <input
                                        v-model.trim="widget.color"
                                        type="text"
                                        class="form-control form-control-sm"
                                        placeholder="#22c55e"
                                        data-testid="widget-color"
                                    />
                                </div>
                            </div>
                            <div v-if="widgetKeyMissing(widget)" class="form-text text-warning mt-1">
                                {{ $t("widgetKeyNotInSnapshot", [widget.key]) }}
                            </div>
                            <div class="text-end mt-1">
                                <button
                                    type="button"
                                    class="btn btn-sm btn-outline-danger"
                                    data-testid="remove-widget"
                                    @click="removeWidget(index)"
                                >
                                    <font-awesome-icon icon="times" />
                                    {{ $t("Remove") }}
                                </button>
                            </div>
                        </div>
                    </div>

                    <datalist id="monitor-data-keys">
                        <option v-for="key in availableKeyList" :key="key" :value="key"></option>
                    </datalist>

                    <button type="button" class="btn btn-sm btn-outline-primary" data-testid="add-widget" @click="addWidget">
                        <font-awesome-icon icon="plus" />
                        {{ $t("Add Widget") }}
                    </button>

                    <hr />

                    <button
                        class="btn btn-primary btn-add-group me-2"
                        @click="$refs.badgeLinkGeneratorDialog.show(monitor.id, monitor.name)"
                    >
                        <font-awesome-icon icon="certificate" />
                        {{ $t("Open Badge Link Generator") }}
                    </button>
                </div>

                <div class="modal-footer">
                    <button
                        type="submit"
                        class="btn btn-danger"
                        data-bs-dismiss="modal"
                        data-testid="monitor-settings-close"
                    >
                        {{ $t("Close") }}
                    </button>
                </div>
            </div>
        </div>
    </div>
    <BadgeLinkGeneratorDialog ref="badgeLinkGeneratorDialog" />
</template>

<script lang="ts">
import { Modal } from "bootstrap";
import BadgeLinkGeneratorDialog from "./BadgeLinkGeneratorDialog.vue";

export default {
    components: {
        BadgeLinkGeneratorDialog,
    },
    props: {},
    emits: [],
    data() {
        return {
            monitor: {
                id: null,
                name: null,
            },
            snapshotData: {},
            dataLoaded: false,
            hasSnapshot: false,
            dataFresh: false,
        };
    },

    computed: {
        /**
         * Monitor object currently being edited in the status page list.
         * @returns {object|null} Monitor element
         */
        monitorElement() {
            if (this.monitor.group_index === undefined || this.monitor.monitor_index === undefined) {
                return null;
            }
            const group = this.$root.publicGroupList[this.monitor.group_index];
            return group?.monitorList?.[this.monitor.monitor_index] ?? null;
        },
        /**
         * Sorted keys present in the latest admin metadata snapshot.
         * @returns {string[]} Available data keys
         */
        availableKeyList() {
            if (!this.hasSnapshot || !this.snapshotData) {
                return [];
            }
            return Object.keys(this.snapshotData).sort();
        },
    },

    mounted() {
        this.MonitorSettingDialog = new Modal(this.$refs.MonitorSettingDialog);
    },

    methods: {
        /**
         * Setting monitor
         * @param {object} group Data of monitor
         * @param {object} monitor Data of monitor
         * @returns {void}
         */
        show(group, monitor) {
            this.monitor = {
                id: monitor.element.id,
                name: monitor.element.name,
                monitor_index: monitor.index,
                group_index: group.index,
                isClickAble: this.showLink(monitor),
                url: monitor.element.url,
            };

            if (this.monitorElement && !Array.isArray(this.monitorElement.widgets)) {
                this.monitorElement.widgets = [];
            }

            this.snapshotData = {};
            this.dataLoaded = false;
            this.hasSnapshot = false;
            this.dataFresh = false;

            const socket = this.$root.getSocket();
            if (socket) {
                socket.emit("getMonitorData", monitor.element.id, (res) => {
                    this.dataLoaded = true;
                    if (res.ok && res.data) {
                        this.snapshotData = res.data;
                        this.hasSnapshot = true;
                        this.dataFresh = res.fresh;
                    }
                });
            } else {
                this.dataLoaded = true;
            }

            this.MonitorSettingDialog.show();
        },

        /**
         * Add a widget definition for the current monitor, pre-filling the first
         * unused key from the latest snapshot when one is available.
         * @returns {void}
         */
        addWidget() {
            if (!this.monitorElement) {
                return;
            }
            if (!Array.isArray(this.monitorElement.widgets)) {
                this.monitorElement.widgets = [];
            }

            const used = new Set(
                this.monitorElement.widgets.map((w) => (typeof w.key === "string" ? w.key : "")).filter(Boolean)
            );
            const suggestion = this.availableKeyList.find((key) => !used.has(key)) || "";

            this.monitorElement.widgets.push({
                key: suggestion,
                label: suggestion,
                kind: "text",
                maxKey: null,
                icon: null,
                color: null,
            });
        },

        /**
         * Remove a widget definition by index.
         * @param {number} index Widget index
         * @returns {void}
         */
        removeWidget(index) {
            if (!this.monitorElement || !Array.isArray(this.monitorElement.widgets)) {
                return;
            }
            this.monitorElement.widgets.splice(index, 1);
        },

        /**
         * Clear ratio-only maxKey when switching to another widget kind.
         * @param {object} widget Widget definition
         * @returns {void}
         */
        onKindChange(widget) {
            if (widget.kind !== "ratio") {
                widget.maxKey = null;
            }
        },

        /**
         * Warn (without blocking) when a configured key is absent from the
         * latest snapshot; the monitor may simply be down while configuring.
         * @param {object} widget Widget definition
         * @returns {boolean} True when the key is missing from an existing snapshot
         */
        widgetKeyMissing(widget) {
            if (!this.hasSnapshot || !widget || !widget.key) {
                return false;
            }
            return !Object.prototype.hasOwnProperty.call(this.snapshotData, widget.key);
        },

        /**
         * Toggle the value of sendUrl
         * @param {number} groupIndex Index of group monitor is member of
         * @param {number} index Index of monitor within group
         * @returns {void}
         */
        toggleLink(groupIndex, index) {
            this.$root.publicGroupList[groupIndex].monitorList[index].sendUrl =
                !this.$root.publicGroupList[groupIndex].monitorList[index].sendUrl;
        },

        /**
         * Should a link to the monitor be shown?
         * Attempts to guess if a link should be shown based upon if
         * sendUrl is set and if the URL is default or not.
         * @param {object} monitor Monitor to check
         * @param {boolean} ignoreSendUrl Should the presence of the sendUrl
         * property be ignored. This will only work in edit mode.
         * @returns {boolean} Should the link be shown?
         */
        showLink(monitor, ignoreSendUrl = false) {
            // We must check if there are any elements in monitorList to
            // prevent undefined errors if it hasn't been loaded yet
            if (this.$parent.editMode && ignoreSendUrl && Object.keys(this.$root.monitorList).length) {
                return (
                    this.$root.monitorList[monitor.element.id].type === "http" ||
                    this.$root.monitorList[monitor.element.id].type === "keyword" ||
                    this.$root.monitorList[monitor.element.id].type === "json-query"
                );
            }
            return (
                monitor.element.sendUrl && monitor.element.url && monitor.element.url !== "https://" && !this.editMode
            );
        },

        /**
         * Toggle the value of sendUrl
         * @param {number} groupIndex Index of group monitor is member of
         * @param {number} index Index of monitor within group
         * @param {string} value The new value of the url
         * @returns {void}
         */
        changeUrl(groupIndex, index, value) {
            this.$root.publicGroupList[groupIndex].monitorList[index].url = value;
        },
    },
};
</script>

<style lang="scss" scoped>
@import "../assets/vars.scss";

.dark {
    .modal-dialog .form-text,
    .modal-dialog p {
        color: $dark-font-color;
    }
}
</style>
