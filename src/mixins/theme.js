const DOMORE_THEME = "domore";
const DOMORE_ACCENT = "#7851a9";

export default {
    data() {
        return {
            system: window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
            userTheme: localStorage.theme,
            userHeartbeatBar: localStorage.heartbeatBarTheme,
            styleElapsedTime: localStorage.styleElapsedTime,
            statusPageTheme: "light",
            forceStatusPageTheme: false,
            path: "",
        };
    },

    mounted() {
        // Default Light
        if (!this.userTheme) {
            this.userTheme = "auto";
        }

        // Default Heartbeat Bar
        if (!this.userHeartbeatBar) {
            this.userHeartbeatBar = "normal";
        }

        // Default Elapsed Time Style
        if (!this.styleElapsedTime) {
            this.styleElapsedTime = "no-line";
        }

        document.body.classList.add(this.theme);
        this.syncBrandThemeClass();
        this.updateThemeColorMeta();
    },

    computed: {
        theme() {
            let resolvedTheme;

            if (this.forceStatusPageTheme) {
                resolvedTheme = this.statusPageTheme;
            } else if (this.path === "") {
                // Entry no need dark
                return "light";
            } else if (this.path.startsWith("/status-page") || this.path.startsWith("/status")) {
                resolvedTheme = this.statusPageTheme;
            } else {
                resolvedTheme = this.userTheme;
            }

            if (resolvedTheme === "auto") {
                resolvedTheme = this.system;
            }

            // Branded themes build on the dark base by adding a body class
            return resolvedTheme === DOMORE_THEME ? "dark" : resolvedTheme;
        },

        brandThemeClass() {
            const usingStatusPageTheme =
                this.forceStatusPageTheme || this.path.startsWith("/status-page") || this.path.startsWith("/status");

            if (usingStatusPageTheme && this.statusPageTheme === DOMORE_THEME) {
                return DOMORE_THEME;
            }
            return null;
        },

        isDark() {
            return this.theme === "dark";
        },
    },

    watch: {
        "$route.fullPath"(path) {
            this.path = path;
        },

        userTheme(to, from) {
            localStorage.theme = to;
        },

        styleElapsedTime(to, from) {
            localStorage.styleElapsedTime = to;
        },

        theme(to, from) {
            document.body.classList.remove(from);
            document.body.classList.add(this.theme);
            this.syncBrandThemeClass();
            this.updateThemeColorMeta();
        },

        brandThemeClass(to, from) {
            if (from) {
                document.body.classList.remove(from);
            }
            if (to) {
                document.body.classList.add(to);
            }
            this.updateThemeColorMeta();
        },

        userHeartbeatBar(to, from) {
            localStorage.heartbeatBarTheme = to;
        },

        heartbeatBarTheme(to, from) {
            document.body.classList.remove(from);
            document.body.classList.add(this.heartbeatBarTheme);
        },
    },

    methods: {
        /**
         * Keep the branded theme body class in sync with the active theme.
         * @returns {void}
         */
        syncBrandThemeClass() {
            if (this.brandThemeClass) {
                document.body.classList.add(this.brandThemeClass);
            } else {
                document.body.classList.remove(DOMORE_THEME);
            }
        },

        /**
         * Update the theme color meta tag
         * @returns {void}
         */
        updateThemeColorMeta() {
            if (this.brandThemeClass === DOMORE_THEME) {
                document.querySelector("#theme-color").setAttribute("content", DOMORE_ACCENT);
            } else if (this.theme === "dark") {
                document.querySelector("#theme-color").setAttribute("content", "#161B22");
            } else {
                document.querySelector("#theme-color").setAttribute("content", "#5cdd8b");
            }
        },
    },
};
