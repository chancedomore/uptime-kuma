<template>
    <div v-if="visibleWidgets.length > 0" class="monitor-widgets" data-testid="monitor-widgets">
        <template v-for="widget in visibleWidgets" :key="widget.key">
            <span v-if="widget.kind === 'badge'" class="monitor-widget widget-badge" :style="badgeStyle(widget)">
                <font-awesome-icon v-if="widget.icon" :icon="widget.icon" class="widget-icon" />
                <span class="widget-label">{{ widget.label }}</span>
                <span v-if="hasValue(widget)" class="widget-value">{{ formatValue(widget) }}</span>
            </span>

            <span v-else class="monitor-widget widget-text" data-testid="monitor-widget">
                <font-awesome-icon v-if="widget.icon" :icon="widget.icon" class="widget-icon" />
                <span class="widget-label">{{ widget.label }}</span>
                <span class="widget-separator">:</span>
                <span class="widget-value">{{ formatValue(widget) }}</span>
                <template v-if="widget.kind === 'ratio' && hasMaxValue(widget)">
                    <span class="widget-separator">/</span>
                    <span class="widget-max">{{ values[widget.maxKey] }}</span>
                </template>
                <span
                    v-if="widget.kind === 'ratio' && hasProgress(widget)"
                    class="widget-progress"
                    :title="progressTitle(widget)"
                >
                    <span class="widget-progress-bar" :style="{ width: progressPercent(widget) + '%' }"></span>
                </span>
            </span>
        </template>
    </div>
</template>

<script>
const DEFAULT_BADGE_COLOR = "#6c757d";

export default {
    props: {
        /**
         * Configured widget definitions from the public status page response.
         * @type {object[]}
         */
        widgets: {
            type: Array,
            default: () => [],
        },
        /**
         * Published values for this monitor, keyed by data key.
         * @type {object}
         */
        values: {
            type: Object,
            default: () => ({}),
        },
    },
    computed: {
        /**
         * Widgets that have a published value to render.
         * @returns {object[]} Visible widgets
         */
        visibleWidgets() {
            if (!Array.isArray(this.widgets) || !this.values) {
                return [];
            }
            return this.widgets.filter((widget) => this.hasValue(widget));
        },
    },
    methods: {
        /**
         * Whether a widget's primary value is present in the snapshot.
         * @param {object} widget Widget definition
         * @returns {boolean} True when value exists
         */
        hasValue(widget) {
            return (
                widget &&
                widget.key &&
                this.values &&
                Object.prototype.hasOwnProperty.call(this.values, widget.key) &&
                this.values[widget.key] !== null &&
                this.values[widget.key] !== undefined
            );
        },
        /**
         * Whether a ratio widget's max value is present.
         * @param {object} widget Widget definition
         * @returns {boolean} True when maxKey value exists
         */
        hasMaxValue(widget) {
            return (
                widget.maxKey &&
                Object.prototype.hasOwnProperty.call(this.values, widget.maxKey) &&
                this.values[widget.maxKey] !== null &&
                this.values[widget.maxKey] !== undefined
            );
        },
        /**
         * Format a value as text without interpreting markup.
         * @param {object} widget Widget definition
         * @returns {string} Display value
         */
        formatValue(widget) {
            const value = this.values[widget.key];
            if (typeof value === "boolean") {
                return value ? "Yes" : "No";
            }
            return String(value);
        },
        /**
         * Style for badge widgets.
         * @param {object} widget Widget definition
         * @returns {object} Inline style object
         */
        badgeStyle(widget) {
            return {
                backgroundColor: widget.color || DEFAULT_BADGE_COLOR,
            };
        },
        /**
         * Numeric ratio values, or null when not numeric.
         * @param {object} widget Widget definition
         * @returns {{ value: number, max: number } | null} Ratio numbers
         */
        ratioNumbers(widget) {
            if (!this.hasValue(widget) || !this.hasMaxValue(widget)) {
                return null;
            }
            const value = Number(this.values[widget.key]);
            const max = Number(this.values[widget.maxKey]);
            if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) {
                return null;
            }
            return { value, max };
        },
        /**
         * Whether to show a progress bar for a ratio widget.
         * @param {object} widget Widget definition
         * @returns {boolean} True when ratio numbers are valid
         */
        hasProgress(widget) {
            return this.ratioNumbers(widget) !== null;
        },
        /**
         * Progress bar width percentage clamped to 0-100.
         * @param {object} widget Widget definition
         * @returns {number} Percentage
         */
        progressPercent(widget) {
            const numbers = this.ratioNumbers(widget);
            if (!numbers) {
                return 0;
            }
            return Math.max(0, Math.min(100, (numbers.value / numbers.max) * 100));
        },
        /**
         * Accessible title for the progress bar.
         * @param {object} widget Widget definition
         * @returns {string} Title text
         */
        progressTitle(widget) {
            return `${widget.label}: ${this.formatValue(widget)} / ${this.values[widget.maxKey]}`;
        },
    },
};
</script>

<style lang="scss" scoped>
@import "../assets/vars.scss";

.monitor-widgets {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem 0.75rem;
    margin: 0.25rem 0 0.25rem 0.25rem;
    font-size: 0.8em;
}

.monitor-widget {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-width: 0;
    max-width: 100%;
}

.widget-icon {
    opacity: 0.75;
}

.widget-label {
    color: #6c757d;

    .dark & {
        color: $dark-font-color;
        opacity: 0.8;
    }
}

.widget-separator {
    color: #6c757d;

    .dark & {
        color: $dark-font-color;
        opacity: 0.8;
    }
}

.widget-value,
.widget-max {
    font-weight: 600;
}

.widget-text {
    flex-wrap: wrap;
}

.widget-badge {
    padding: 0.05rem 0.5rem;
    border-radius: 0.375rem;
    color: #fff;
    background-color: #6c757d;
}

.widget-progress {
    display: inline-block;
    width: 3.5rem;
    height: 0.35rem;
    margin-left: 0.15rem;
    overflow: hidden;
    vertical-align: middle;
    background-color: rgba(108, 117, 125, 0.25);
    border-radius: 999px;
}

.widget-progress-bar {
    display: block;
    height: 100%;
    background-color: $primary;
    border-radius: inherit;
    transition: width 0.3s ease;
}

body.domore {
    .widget-label,
    .widget-separator {
        color: $domore-muted;
        opacity: 1;
    }

    .widget-progress {
        background-color: rgba($domore-accent, 0.25);
    }

    .widget-progress-bar {
        background-color: $domore-accent-light;
    }
}
</style>
