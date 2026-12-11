(function () {
    const THEME_STORAGE_KEY = "clothing_store_theme";

    function applySavedTheme() {
        try {
            const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
            document.body.classList.toggle("dark-theme", savedTheme === "dark");
        } catch (e) {
            // Ignore storage access errors
        }
    }

    applySavedTheme();

    const themeToggleBtn = document.getElementById("theme-toggle");
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener("click", () => {
            const isDark = document.body.classList.toggle("dark-theme");
            try {
                localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
            } catch (e) {
                // Ignore storage access errors
            }
        });
    }
})();
