// APP.JS - CLOTHING STORE SYSTEM CORE ENGINE (UPGRADED v2.0)

// 1. DATA MODELS & DEFAULTS
const DEFAULT_WALK_IN_CUSTOMER = { id: "cust-1", name: "Walk-in Customer", phone: "N/A", address: "Physical Store Sale" };

const COLOR_MAP = {
    Black: "#111827",
    White: "#f9fafb",
    Navy: "#1e3a8a",
    Beige: "#d7c49e",
    Sage: "#87a987",
    Burgundy: "#6b1d2f",
    Blush: "#e5a3b3"
};

const PRODUCT_BADGES = {
    "best-seller": { en: "Best Seller", ar: "الأكثر مبيعاً", cls: "badge-best-seller" },
    "new-arrival": { en: "New Arrival", ar: "وصل حديثاً", cls: "badge-new-arrival" },
    "sale": { en: "Sale", ar: "تخفيض", cls: "badge-sale" },
    "limited-edition": { en: "Limited Edition", ar: "إصدار محدود", cls: "badge-limited-edition" }
};

function renderProductBadgePills(badges, isInventory = false) {
    const list = Array.isArray(badges) ? badges : [];
    const clsBase = isInventory ? "inventory-badge-pill" : "product-card-badge";
    return list
        .filter(b => PRODUCT_BADGES[b])
        .map(b => {
            const meta = PRODUCT_BADGES[b];
            const label = currentLanguage === "ar" ? meta.ar : meta.en;
            return `<span class="${clsBase} ${meta.cls}">${escapeHtml(label)}</span>`;
        })
        .join("");
}

function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, ch => (
        { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]
    ));
}

function sanitizeHttpUrl(raw, { requireHttps = false } = {}) {
    const val = String(raw || "").trim();
    if (!val) return "";
    try {
        const parsed = new URL(val, window.location.href);
        if (parsed.protocol === "https:") return parsed.href;
        if (parsed.protocol === "http:") {
            if (!requireHttps || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
                return parsed.href;
            }
        }
        return "";
    } catch (e) {
        return "";
    }
}

function sanitizeImageUrl(raw) {
    const val = String(raw || "").trim();
    if (!val) return "";
    if (/[\s"'()<>\\]/.test(val.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, ""))) {
        // Strip/block CSS & attribute breakout characters in non-base64 URLs
        if (!/^https?:\/\//i.test(val) && !/^blob:/i.test(val)) return "";
    }
    if (/^data:image\/(png|jpeg|jpg|webp|gif|avif|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(val)) {
        return val;
    }
    if (/^blob:/i.test(val)) return val;
    return sanitizeHttpUrl(val);
}

function getCustomColorsMap() {
    return (db.settings && db.settings.customColors && typeof db.settings.customColors === "object")
        ? db.settings.customColors
        : {};
}

function getColorHex(color) {
    if (!color) return "#ccc";
    const custom = getCustomColorsMap();
    if (COLOR_MAP[color]) return COLOR_MAP[color];
    if (custom[color]) return custom[color];
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color.trim())) return color.trim();
    return "#ccc";
}

function getAllColorNames(extraColors = []) {
    const ordered = [...Object.keys(COLOR_MAP), ...Object.keys(getCustomColorsMap()), ...(extraColors || [])];
    return [...new Set(ordered.filter(Boolean))];
}

// ---- Color photos: each color can have up to 2 photos ----
const MAX_PHOTOS_PER_COLOR = 2;
function getColorImgs(product, color) {
    const v = product && product.colorImages ? product.colorImages[color] : null;
    if (!v) return [];
    return (Array.isArray(v) ? v : [v]).filter(Boolean).slice(0, MAX_PHOTOS_PER_COLOR);
}

function getDefaultColor(product) {
    const colors = (product && product.colors) || [];
    return colors.includes(product && product.defaultColor) ? product.defaultColor : (colors[0] || null);
}

// ---- REAL EGYPTIAN MOBILE NUMBER VALIDATOR ----
function normalizeDigits(str) {
    return String(str || "")
        .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
        .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
}

function validateEgyptianMobile(raw) {
    const isAr = currentLanguage === "ar";
    const cleaned = normalizeDigits(raw).replace(/[\s\-().+]/g, "");
    if (!cleaned) {
        return { valid: false, error: isAr ? "يرجى إدخال رقم الموبايل" : "Please enter a mobile number" };
    }

    let local = cleaned;
    if (local.startsWith("0020")) local = "0" + local.slice(4);
    else if (local.startsWith("20") && local.length === 12) local = "0" + local.slice(2);

    if (!/^01[0125]\d{8}$/.test(local)) {
        return {
            valid: false,
            error: isAr
                ? "رقم غير صحيح — يجب أن يكون 11 رقم ويبدأ بـ 010 أو 011 أو 012 أو 015"
                : "Invalid Egyptian mobile — must be 11 digits starting with 010, 011, 012, or 015"
        };
    }

    const subscriber = local.slice(3); // 8 digits after prefix
    // Block all identical digits (e.g. 01000000000)
    if (/^(\d)\1{7}$/.test(subscriber)) {
        return {
            valid: false,
            error: isAr ? "رقم غير حقيقي (أرقام مكررة)" : "Fake number detected (repeated digits)"
        };
    }
    // Block sequential runs (e.g. 01012345678, 01234567890, 01098765432)
    if ("01234567890123456789".includes(subscriber) || "98765432109876543210".includes(subscriber)) {
        return {
            valid: false,
            error: isAr ? "رقم غير حقيقي (أرقام متسلسلة)" : "Fake number detected (sequential digits)"
        };
    }
    // Block repeating 2-digit patterns like 10101010 or 12121212
    if (/^(\d\d)\1{3}$/.test(subscriber)) {
        return {
            valid: false,
            error: isAr ? "رقم غير حقيقي (نمط مكرر)" : "Fake number detected (repeating pattern)"
        };
    }
    // Require at least 3 distinct digits in subscriber part
    const uniqueDigits = new Set(subscriber.split("")).size;
    if (uniqueDigits < 3) {
        return {
            valid: false,
            error: isAr ? "الرقم يبدو وهمياً، يرجى إدخال رقم موبايل حقيقي" : "Number looks fake, please enter a real mobile number"
        };
    }

    const prefix = local.slice(0, 3);
    const carriers = {
        "010": isAr ? "فودافون (Vodafone)" : "Vodafone Egypt",
        "011": isAr ? "اتصالات (e&)" : "e& (Etisalat)",
        "012": isAr ? "أورنج (Orange)" : "Orange Egypt",
        "015": isAr ? "وي (WE)" : "WE Egypt"
    };

    return {
        valid: true,
        normalized: local,
        intl: "20" + local.slice(1),
        carrier: carriers[prefix] || "Egypt Mobile"
    };
}

// ---- PASSCODE HASHING (Works on both HTTPS/localhost and file://) ----
async function hashPasscode(text) {
    const str = String(text || "");
    if (window.crypto && window.crypto.subtle && window.isSecureContext) {
        try {
            const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
            return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
        } catch (e) { /* fallback below */ }
    }
    // Deterministic FNV-1a fallback when opened via file://
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return "fnv_" + (h >>> 0).toString(16);
}

const WEAK_PASSCODES = new Set(["1234", "12345", "123456", "12345678", "admin", "password", "0000", "000000", "111111", "qwerty"]);

function isWeakPasscode(pass) {
    const p = String(pass || "").trim();
    return p.length < 6 || WEAK_PASSCODES.has(p.toLowerCase());
}

function hasAdminPasscode() {
    return Boolean(db.settings && db.settings.adminPassHash);
}

async function verifyAdminPasscode(input) {
    const savedHash = db.settings && db.settings.adminPassHash;
    if (!savedHash) return false;
    const candidateHash = await hashPasscode(input);
    return candidateHash === savedHash;
}

// ---- COLOR x SIZE STOCK MATRIX (Backwards-compatible with old sizeStock & stock) ----
function variantKey(color, size) {
    return `${color}::${size}`;
}

function ensureProductVariantStock(product) {
    if (!product) return;
    const colors = (Array.isArray(product.colors) && product.colors.length) ? product.colors : ["Black"];
    const sizes = (Array.isArray(product.sizes) && product.sizes.length) ? product.sizes : ["M"];
    product.colors = colors;
    product.sizes = sizes;

    if (product.variantStock && typeof product.variantStock === "object") {
        // Ensure all active combinations exist
        colors.forEach(c => {
            sizes.forEach(s => {
                const k = variantKey(c, s);
                if (product.variantStock[k] === undefined) product.variantStock[k] = 0;
            });
        });
        syncProductTotalStock(product);
        return;
    }

    // Migrate from legacy sizeStock or flat stock without inflating total stock
    const matrix = {};
    if (product.sizeStock && typeof product.sizeStock === "object") {
        sizes.forEach(s => {
            const sizeQty = Math.max(0, parseInt(product.sizeStock[s], 10) || 0);
            const base = Math.floor(sizeQty / colors.length);
            let rem = sizeQty % colors.length;
            colors.forEach(c => {
                matrix[variantKey(c, s)] = base + (rem > 0 ? 1 : 0);
                if (rem > 0) rem--;
            });
        });
    } else {
        const total = Math.max(0, parseInt(product.stock, 10) || 0);
        const combos = colors.length * sizes.length;
        const base = combos > 0 ? Math.floor(total / combos) : 0;
        let rem = combos > 0 ? (total % combos) : 0;
        colors.forEach(c => {
            sizes.forEach(s => {
                matrix[variantKey(c, s)] = base + (rem > 0 ? 1 : 0);
                if (rem > 0) rem--;
            });
        });
    }
    product.variantStock = matrix;
    syncProductTotalStock(product);
}

function getVariantStock(product, color, size) {
    if (!product) return 0;
    ensureProductVariantStock(product);
    return Math.max(0, parseInt(product.variantStock[variantKey(color, size)], 10) || 0);
}

function getSizeStock(product, size) {
    if (!product) return 0;
    ensureProductVariantStock(product);
    return product.colors.reduce((sum, c) => sum + getVariantStock(product, c, size), 0);
}

function getColorStock(product, color) {
    if (!product) return 0;
    ensureProductVariantStock(product);
    return product.sizes.reduce((sum, s) => sum + getVariantStock(product, color, s), 0);
}

function getTotalStock(product) {
    if (!product) return 0;
    ensureProductVariantStock(product);
    let total = 0;
    product.colors.forEach(c => {
        product.sizes.forEach(s => {
            total += getVariantStock(product, c, s);
        });
    });
    return total;
}

function getLowStockThreshold(product) {
    if (product && product.lowStockThreshold !== undefined && product.lowStockThreshold !== null && product.lowStockThreshold !== "") {
        return Math.max(0, parseInt(product.lowStockThreshold, 10) || 0);
    }
    return 5;
}

function isProductLowStock(product) {
    const total = getTotalStock(product);
    const threshold = getLowStockThreshold(product);
    return total > 0 && threshold > 0 && total <= threshold;
}

function syncProductTotalStock(product) {
    if (!product || !product.variantStock) return;
    let total = 0;
    const sizeStock = {};
    (product.sizes || []).forEach(s => {
        let sSum = 0;
        (product.colors || []).forEach(c => {
            const q = Math.max(0, parseInt(product.variantStock[variantKey(c, s)], 10) || 0);
            sSum += q;
            total += q;
        });
        sizeStock[s] = sSum;
    });
    product.sizeStock = sizeStock;
    product.stock = total;
}

function deductProductVariantStock(product, color, size, qty) {
    if (!product) return;
    ensureProductVariantStock(product);
    const k = variantKey(color, size);
    product.variantStock[k] = Math.max(0, (parseInt(product.variantStock[k], 10) || 0) - qty);
    syncProductTotalStock(product);
}

function restoreProductVariantStock(product, color, size, qty) {
    if (!product) return;
    ensureProductVariantStock(product);
    const k = variantKey(color, size);
    product.variantStock[k] = (parseInt(product.variantStock[k], 10) || 0) + qty;
    syncProductTotalStock(product);
}

function getCartQtyForVariant(cart, productId, color, size) {
    return cart
        .filter(item => item.id === productId && item.color === color && item.size === size)
        .reduce((sum, item) => sum + item.qty, 0);
}

function hasEnoughStockForItems(items) {
    const needed = {};
    for (const item of items) {
        const key = `${item.id}::${item.color}::${item.size}`;
        if (!needed[key]) needed[key] = { id: item.id, color: item.color, size: item.size, title: item.title, qty: 0 };
        needed[key].qty += item.qty;
    }
    for (const req of Object.values(needed)) {
        const prod = db.products.find(p => p.id === req.id);
        const avail = prod ? getVariantStock(prod, req.color, req.size) : 0;
        if (!prod || avail < req.qty) {
            return { ok: false, title: req.title, color: req.color, size: req.size, avail };
        }
    }
    return { ok: true };
}

// ---- UNIFIED FINANCIAL CALCULATION (ZERO CONFLICT ACROSS CART, CHECKOUT, POS & RECEIPT) ----
function computeOrderFinancials(items, deliveryType = "Delivery", discountAmount = 0, paymentMethod = "", governorate = "", freeDelivery = false) {
    const subtotal = items.reduce((sum, item) => sum + ((parseFloat(item.price) || 0) * (parseInt(item.qty, 10) || 0)), 0);
    const discount = Math.min(subtotal, Math.max(0, parseFloat(discountAmount) || 0));
    const taxable = Math.max(0, subtotal - discount);
    const taxRate = Math.max(0, parseFloat(db.settings && db.settings.taxRate) || 0);
    const tax = taxable * (taxRate / 100);
    const deliveryFee = (deliveryType === "POS" || freeDelivery) ? 0 : calcDeliveryFee(subtotal, deliveryType, governorate);
    const codFee = (subtotal > 0 && deliveryType === "Delivery" && paymentMethod === "COD") ? getDeliveryConfig().codFee : 0;
    const total = taxable + tax + deliveryFee + codFee;
    const totalCost = items.reduce((sum, item) => {
        let unitCost = item.cost;
        if (unitCost === undefined || unitCost === null) {
            const prod = db.products.find(p => p.id === item.id);
            unitCost = prod ? (parseFloat(prod.cost) || 0) : 0;
        }
        return sum + ((parseFloat(unitCost) || 0) * (parseInt(item.qty, 10) || 0));
    }, 0);
    const netProfit = taxable - totalCost;
    return { subtotal, discount, taxable, taxRate, tax, deliveryFee, codFee, total, totalCost, netProfit };
}

function getCurrencySymbol() {
    const saved = db.settings && typeof db.settings.currency === "string" ? db.settings.currency.trim() : "";
    if (!saved || saved === "ج.م" || saved.toUpperCase() === "EGP") {
        return currentLanguage === "en" ? "EGP" : "ج.م";
    }
    return saved;
}

function formatPrice(amount) {
    const num = parseFloat(amount) || 0;
    return `${num.toFixed(2)} ${getCurrencySymbol()}`;
}

// Preset colors for product representation (abstract cards backgrounds)
const GRADIENT_PRESETS = {
    indigo: { start: "hsl(243, 75%, 59%)", end: "hsl(244, 55%, 41%)" },
    charcoal: { start: "hsl(215, 25%, 35%)", end: "hsl(215, 30%, 15%)" },
    sand: { start: "hsl(34, 40%, 65%)", end: "hsl(34, 30%, 45%)" },
    emerald: { start: "hsl(150, 60%, 45%)", end: "hsl(150, 70%, 25%)" },
    blush: { start: "hsl(343, 60%, 75%)", end: "hsl(343, 40%, 55%)" },
    crimson: { start: "hsl(350, 75%, 50%)", end: "hsl(350, 80%, 30%)" }
};

function darkenHexColor(hex, factor = 0.68) {
    const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
    if (!m) return "#1e1b4b";
    const num = parseInt(m[1], 16);
    const r = Math.max(0, Math.round(((num >> 16) & 255) * factor));
    const g = Math.max(0, Math.round(((num >> 8) & 255) * factor));
    const b = Math.max(0, Math.round((num & 255) * factor));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function getProductGradientPreset(productOrImage, customColorHex) {
    const isObj = productOrImage && typeof productOrImage === "object";
    const imageKey = isObj ? productOrImage.image : productOrImage;
    const customHex = isObj ? productOrImage.customImageColor : customColorHex;
    if (imageKey === "custom" && /^#[0-9a-f]{6}$/i.test((customHex || "").trim())) {
        const cleanHex = customHex.trim();
        return { start: cleanHex, end: darkenHexColor(cleanHex) };
    }
    return GRADIENT_PRESETS[imageKey] || GRADIENT_PRESETS.indigo;
}

const DEFAULT_STORE_NAME = "HESN STORE";
const DEFAULT_LOGO_IMAGE = "https://ojpucctkupqpmjchypkp.supabase.co/storage/v1/object/public/product-images/HESN%20Store%20Apparel%20Logo.png";

// 2. STATE INITIALIZATION
let db = {
    products: [],
    orders: [],
    customers: [],
    coupons: [],
    settings: {
        storeName: DEFAULT_STORE_NAME,
        logoImage: DEFAULT_LOGO_IMAGE,
        currency: "ج.م",
        taxRate: 0,
        whatsapp: "",
        strictPhone: true,
        whatsappVerify: true,
        otpWebhook: ""
    }
};

const CUSTOMER_CART_STORAGE_KEY = "clothing_store_customer_cart";

function loadCustomerCart() {
    try {
        const raw = localStorage.getItem(CUSTOMER_CART_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(item =>
            item &&
            typeof item.id === "string" &&
            Number.isFinite(Number(item.qty)) &&
            Number(item.qty) > 0
        ).map(item => ({
            ...item,
            qty: Math.floor(Number(item.qty)),
            price: Number(item.price) || 0
        }));
    } catch (e) {
        return [];
    }
}

function saveCustomerCart() {
    try {
        localStorage.setItem(CUSTOMER_CART_STORAGE_KEY, JSON.stringify(customerCart));
    } catch (e) { /* ignore storage quota errors */ }
}

function reconcileCustomerCartWithDb() {
    if (!Array.isArray(db.products) || db.products.length === 0 || customerCart.length === 0) return;
    let changed = false;
    const nextCart = [];
    for (const item of customerCart) {
        const prod = db.products.find(p => p.id === item.id);
        if (!prod) {
            changed = true;
            continue;
        }
        const avail = getVariantStock(prod, item.color, item.size);
        if (avail <= 0) {
            changed = true;
            continue;
        }
        const cappedQty = Math.min(item.qty, avail);
        const latestPrice = parseFloat(prod.price) || item.price;
        if (cappedQty !== item.qty || latestPrice !== item.price || prod.title !== item.title) {
            changed = true;
        }
        nextCart.push({
            ...item,
            title: prod.title || item.title,
            price: latestPrice,
            qty: cappedQty
        });
    }
    if (changed) {
        customerCart = nextCart;
        saveCustomerCart();
    }
}

let currentPortal = "customer";
let currentLanguage = localStorage.getItem("clothing_store_lang") || "en";
const THEME_STORAGE_KEY = "clothing_store_theme";

function applySavedOrPreferredTheme() {
    let savedTheme = null;
    try {
        savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    } catch (e) { /* ignore */ }
    const shouldUseDark = savedTheme === "dark";
    document.body.classList.toggle("dark-theme", shouldUseDark);
}
applySavedOrPreferredTheme();
let activeAdminPanel = "admin-dashboard";
let customerCart = loadCustomerCart();
let posCart = [];
let appliedCheckoutCoupon = null;

// Active filters for storefront catalog (maxPrice auto-synced to catalog ceiling)
let activeFilters = {
    category: "all",
    search: "",
    sizes: [],
    colors: [],
    maxPrice: 5000,
    maxPriceUserSet: false,
    inStockOnly: false,
    sort: "featured"
};

function getCatalogPriceCeiling() {
    const highest = db.products.reduce((m, p) => Math.max(m, parseFloat(p.price) || 0), 0);
    return Math.max(2000, Math.ceil(highest / 100) * 100);
}

// 3. STORAGE & SEEDING ENGINE (IndexedDB primary with localStorage fallback)
const IDB_NAME = "clothing_store_idb";
const IDB_STORE = "app_state";
const IDB_KEY = "clothing_store_db";
let idbPromise = null;
let saveQueue = Promise.resolve();

function getStorageDb() {
    if (!window.indexedDB) return Promise.resolve(null);
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve) => {
        try {
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = (e) => {
                const database = e.target.result;
                if (!database.objectStoreNames.contains(IDB_STORE)) {
                    database.createObjectStore(IDB_STORE);
                }
            };
            req.onsuccess = (e) => {
                const database = e.target.result;
                database.onversionchange = () => {
                    database.close();
                    idbPromise = null;
                };
                resolve(database);
            };
            req.onerror = () => { idbPromise = null; resolve(null); };
        } catch (err) {
            idbPromise = null;
            resolve(null);
        }
    });
    return idbPromise;
}

async function readDbFromIndexedDB() {
    const idb = await getStorageDb();
    if (!idb) return null;
    return new Promise((resolve) => {
        try {
            const tx = idb.transaction(IDB_STORE, "readonly");
            const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
        } catch (err) {
            resolve(null);
        }
    });
}

async function writeDbToIndexedDB(snapshot) {
    const idb = await getStorageDb();
    if (!idb) return false;
    return new Promise((resolve) => {
        try {
            const tx = idb.transaction(IDB_STORE, "readwrite");
            tx.objectStore(IDB_STORE).put(snapshot, IDB_KEY);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
            tx.onabort = () => resolve(false);
        } catch (err) {
            resolve(false);
        }
    });
}

async function initDatabase() {
    let loaded = await readDbFromIndexedDB();
    if (!loaded) {
        const savedData = localStorage.getItem("clothing_store_db");
        if (savedData) {
            try { loaded = JSON.parse(savedData); } catch (e) { console.error("Failed to parse localStorage DB", e); }
        }
    } else if (typeof loaded === "string") {
        try { loaded = JSON.parse(loaded); } catch (e) { loaded = null; }
    }

    if (loaded && typeof loaded === "object") {
        db = loaded;
        if (!Array.isArray(db.products)) db.products = [];
        if (!Array.isArray(db.orders)) db.orders = [];
        if (!Array.isArray(db.customers)) db.customers = [{ ...DEFAULT_WALK_IN_CUSTOMER }];
        if (!Array.isArray(db.coupons)) db.coupons = [];
        if (!db.settings || typeof db.settings !== "object") {
            db.settings = { storeName: DEFAULT_STORE_NAME, logoImage: DEFAULT_LOGO_IMAGE, currency: "ج.م", taxRate: 0, strictPhone: true, whatsappVerify: true };
        }
        if (!db.settings.storeName) db.settings.storeName = DEFAULT_STORE_NAME;
        if (!db.settings.logoImage) db.settings.logoImage = DEFAULT_LOGO_IMAGE;
        // Respect saved currency (do NOT overwrite user's choice)
        if (!db.settings.currency) db.settings.currency = "ج.م";
        if (db.settings.strictPhone === undefined) db.settings.strictPhone = true;
        if (db.settings.whatsappVerify === undefined) db.settings.whatsappVerify = true;
        db.products.forEach(p => ensureProductVariantStock(p));
        await saveDatabase();
    } else {
        await seedDatabase();
    }
}

function seedDatabase() {
    db.products = [];
    db.customers = [{ ...DEFAULT_WALK_IN_CUSTOMER }];
    db.coupons = [];
    db.settings = {
        storeName: DEFAULT_STORE_NAME,
        logoImage: DEFAULT_LOGO_IMAGE,
        currency: "ج.م",
        taxRate: 0,
        whatsapp: "",
        strictPhone: true,
        whatsappVerify: true,
        otpWebhook: ""
    };
    db.orders = [];
    return saveDatabase();
}

function persistDatabaseOnly() {
    const snapshot = JSON.parse(JSON.stringify(db));
    // Every direct database persistence path also schedules cloud sync.
    // The debounce coalesces repeated saves; remote-apply is guarded by cloudSyncApplyingRemote.
    scheduleCloudPush();
    saveQueue = saveQueue.then(async () => {
        const savedInIdb = await writeDbToIndexedDB(snapshot);
        if (savedInIdb) {
            try { localStorage.removeItem("clothing_store_db"); } catch (e) { /* ignore */ }
            return;
        }
        try {
            localStorage.setItem("clothing_store_db", JSON.stringify(snapshot));
        } catch (e) {
            console.error("Failed to save database", e);
            showToast("Storage is full! Use smaller images or remove some photos.", "danger");
        }
    }).catch((err) => console.error("Database save error:", err));
    return saveQueue;
}

function saveDatabase() {
    persistDatabaseOnly();
    syncApplication();
    scheduleCloudPush();
    return saveQueue;
}

// 4. MAIN SYNCHRONIZER
function syncApplication() {
    document.querySelectorAll(".logo-text").forEach(el => el.textContent = db.settings.storeName || DEFAULT_STORE_NAME);
    document.title = `${db.settings.storeName || DEFAULT_STORE_NAME}`;
    const posTaxLbl = document.getElementById("pos-tax-label");
    if (posTaxLbl) posTaxLbl.textContent = `${db.settings.taxRate || 0}%`;

    const inStockToggle = document.getElementById("filter-in-stock-only");
    if (inStockToggle) {
        inStockToggle.checked = Boolean(activeFilters.inStockOnly);
        if (!inStockToggle.dataset.bound) {
            inStockToggle.dataset.bound = "1";
            inStockToggle.addEventListener("change", (e) => {
                activeFilters.inStockOnly = e.target.checked;
                renderStorefrontProducts();
            });
        }
    }

    const ceiling = getCatalogPriceCeiling();
    if (!activeFilters.maxPriceUserSet || activeFilters.maxPrice > ceiling) {
        activeFilters.maxPrice = ceiling;
    }

    applyHeroBackground();
    applyStorefrontContent();
    applyCheckoutSettings();
    applyReceiptSettings();
    fillSettingsInputs();
    fillStorefrontInputs();
    fillCheckoutSettingsInputs();
    fillReceiptSettingsInputs();
    fillWhatsAppMessagesInputs();
    fillDashboardCustomizeInputs();
    fillProductStandardsInputs();
    renderCouponsList();

    renderStorefrontCategories();
    setupFiltersSidebar();
    renderStorefrontProducts();
    updateCustomerCartUI();

    if (currentPortal === "admin") {
        updateAdminDashboard();
        renderAdminOrdersList();
        renderPOSProducts();
        updatePOSCartUI();
        renderInventoryList();
        renderCustomersList();
        populatePOSCustomers();
    }
}

// 5. TOAST NOTIFICATIONS
function showToast(message, type = "success") {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    
    const iconSvg = type === "success"
        ? `<svg class="toast-icon success" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`
        : `<svg class="toast-icon danger" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;

    toast.innerHTML = `${iconSvg}<span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.animation = "fadeIn 0.3s ease reverse forwards";
        setTimeout(() => toast.remove(), 300);
    }, 3200);
}

// 6. ROUTER, PORTAL SWITCHING & MOBILE ADMIN DRAWER
function closeAdminMobileDrawer() {
    const sidebar = document.getElementById("admin-sidebar");
    const backdrop = document.getElementById("admin-sidebar-backdrop");
    if (sidebar) sidebar.classList.remove("open");
    if (backdrop) backdrop.classList.remove("active");
}

function openAdminMobileDrawer() {
    const sidebar = document.getElementById("admin-sidebar");
    const backdrop = document.getElementById("admin-sidebar-backdrop");
    if (sidebar) sidebar.classList.add("open");
    if (backdrop) backdrop.classList.add("active");
}

const mobileMenuBtn = document.getElementById("admin-mobile-menu-btn");
if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener("click", () => {
        const sidebar = document.getElementById("admin-sidebar");
        if (sidebar && sidebar.classList.contains("open")) closeAdminMobileDrawer();
        else openAdminMobileDrawer();
    });
}
const sidebarCloseBtn = document.getElementById("admin-sidebar-close-btn");
if (sidebarCloseBtn) sidebarCloseBtn.addEventListener("click", closeAdminMobileDrawer);
const sidebarBackdrop = document.getElementById("admin-sidebar-backdrop");
if (sidebarBackdrop) sidebarBackdrop.addEventListener("click", closeAdminMobileDrawer);

function switchToPortal(portalName) {
    const custView = document.getElementById("customer-view");
    const adminView = document.getElementById("admin-view");
    const lockedScreen = document.getElementById("admin-locked-screen");
    const searchContainer = document.getElementById("global-search-container");
    const cartToggleBtn = document.getElementById("cart-toggle-btn");
    const trackBtn = document.getElementById("track-order-btn");
    const isAdminOnly = document.body.dataset.adminOnly === "true";

    if (portalName === "admin") {
        currentPortal = "admin";
        if (custView) custView.classList.add("hidden");
        if (lockedScreen) lockedScreen.classList.add("hidden");
        if (adminView) adminView.classList.remove("hidden");
        if (searchContainer) searchContainer.style.display = "none";
        if (cartToggleBtn) cartToggleBtn.style.display = "none";
        if (trackBtn) trackBtn.style.display = "none";
        if (mobileMenuBtn) mobileMenuBtn.classList.add("visible-in-admin");
    } else {
        currentPortal = "customer";
        if (adminView) adminView.classList.add("hidden");
        if (isAdminOnly) {
            if (lockedScreen) lockedScreen.classList.remove("hidden");
            if (mobileMenuBtn) mobileMenuBtn.classList.remove("visible-in-admin");
            closeAdminMobileDrawer();
            openAdminLoginModal();
        } else {
            if (custView) custView.classList.remove("hidden");
            if (searchContainer) searchContainer.style.display = "flex";
            if (cartToggleBtn) cartToggleBtn.style.display = "flex";
            if (trackBtn) trackBtn.style.display = "flex";
            if (mobileMenuBtn) mobileMenuBtn.classList.remove("visible-in-admin");
            closeAdminMobileDrawer();
        }
    }
    syncApplication();
}

const ADMIN_SESSION_DURATION_MS = 30 * 60 * 1000; // 30 minutes
const ADMIN_SESSION_STORAGE_KEY = "hesn_admin_session";
const ADMIN_LOCK_STORAGE_KEY = "hesn_admin_lock_state";
const SB_AUTH_STORAGE_KEY = "hesn_sb_auth_session";
let adminSessionTimer = null;

function getSupabaseAuthSession() {
    try {
        const raw = localStorage.getItem(SB_AUTH_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function saveSupabaseAuthSession(data) {
    if (!data || !data.access_token) return;
    const expiresIn = Number(data.expires_in) || 3600;
    const session = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || "",
        expires_at: Date.now() + (expiresIn - 60) * 1000,
        email: (data.user && data.user.email) || ""
    };
    try { localStorage.setItem(SB_AUTH_STORAGE_KEY, JSON.stringify(session)); } catch (e) { /* ignore */ }
}

function clearSupabaseAuthSession() {
    try { localStorage.removeItem(SB_AUTH_STORAGE_KEY); } catch (e) { /* ignore */ }
}

function getSupabaseAccessToken() {
    const s = getSupabaseAuthSession();
    if (!s || !s.access_token) return "";
    if (typeof s.expires_at === "number" && Date.now() >= s.expires_at) return "";
    return s.access_token;
}

async function ensureSupabaseAccessToken() {
    const token = getSupabaseAccessToken();
    if (token) return token;
    const s = getSupabaseAuthSession();
    if (!s || !s.refresh_token) return "";
    const sb = getSupabaseConfig();
    if (!sb.url || !sb.key) return "";
    try {
        const resp = await fetch(`${sb.url}/auth/v1/token?grant_type=refresh_token`, {
            method: "POST",
            headers: { "apikey": sb.key, "Content-Type": "application/json" },
            body: JSON.stringify({ refresh_token: s.refresh_token })
        });
        if (!resp.ok) {
            clearSupabaseAuthSession();
            return "";
        }
        const data = await resp.json();
        saveSupabaseAuthSession(data);
        return data.access_token || "";
    } catch (e) {
        return "";
    }
}

async function signInWithSupabaseAuth(email, password) {
    const sb = getSupabaseConfig();
    if (!sb.url || !sb.key) {
        return { ok: false, error: currentLanguage === "ar" ? "إعدادات Supabase غير مكتملة" : "Supabase URL/Key missing" };
    }
    try {
        const resp = await fetch(`${sb.url}/auth/v1/token?grant_type=password`, {
            method: "POST",
            headers: { "apikey": sb.key, "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.access_token) {
            return {
                ok: false,
                error: data.error_description || data.msg || (currentLanguage === "ar" ? "بيانات الدخول غير صحيحة" : "Invalid email or password")
            };
        }
        saveSupabaseAuthSession(data);
        return { ok: true, data };
    } catch (err) {
        return { ok: false, error: err.message || "Network error" };
    }
}

function getAdminSession() {
    try {
        const raw = localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function isAdminSessionValid() {
    const sbSession = getSupabaseAuthSession();
    if (!sbSession || !sbSession.access_token) return false;
    const session = getAdminSession();
    if (!session || typeof session.expiresAt !== "number") return false;
    if (Date.now() >= session.expiresAt) return false;
    return true;
}

function saveAdminSession(preserveExpiry = false) {
    const existing = preserveExpiry ? getAdminSession() : null;
    const expiresAt = (existing && typeof existing.expiresAt === "number" && existing.expiresAt > Date.now())
        ? existing.expiresAt
        : Date.now() + ADMIN_SESSION_DURATION_MS;
    try {
        localStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify({
            expiresAt
        }));
    } catch (e) { /* ignore */ }
}

function clearAdminSession() {
    if (adminSessionTimer) {
        clearTimeout(adminSessionTimer);
        adminSessionTimer = null;
    }
    try { localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY); } catch (e) { /* ignore */ }
}

function expireAdminSession() {
    clearAdminSession();
    clearSupabaseAuthSession();
    if (currentPortal === "admin") {
        switchToPortal("customer");
        showToast(currentLanguage === "ar"
            ? "انتهت جلسة الأدمن (30 دقيقة) — يرجى تسجيل الدخول مجدداً"
            : "Admin session expired (30 minutes). Please sign in again.", "danger");
    }
}

function scheduleAdminSessionExpiry() {
    if (adminSessionTimer) clearTimeout(adminSessionTimer);
    if (currentPortal !== "admin") return;
    const session = getAdminSession();
    if (!session || typeof session.expiresAt !== "number") {
        expireAdminSession();
        return;
    }
    const remainingMs = session.expiresAt - Date.now();
    if (remainingMs <= 0) {
        expireAdminSession();
        return;
    }
    adminSessionTimer = setTimeout(expireAdminSession, remainingMs);
}

function checkAdminSessionOnResume() {
    if (currentPortal === "admin" && !isAdminSessionValid()) {
        expireAdminSession();
    }
}

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkAdminSessionOnResume();
});
window.addEventListener("focus", checkAdminSessionOnResume);

function getAdminLockState() {
    try {
        const raw = localStorage.getItem(ADMIN_LOCK_STORAGE_KEY);
        return raw ? JSON.parse(raw) : { fails: 0, lockUntil: 0 };
    } catch (e) {
        return { fails: 0, lockUntil: 0 };
    }
}

function setAdminLockState(state) {
    try { localStorage.setItem(ADMIN_LOCK_STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
}

function openAdminLoginModal() {
    const modal = document.getElementById("admin-login-modal");
    if (!modal) return;
    modal.classList.add("active");
    const emailInput = document.getElementById("admin-email");
    const pwdInput = document.getElementById("admin-password");
    const label = document.querySelector('label[for="admin-password"]');
    if (label) {
        label.textContent = currentLanguage === "ar" ? "كلمة المرور" : "Password";
    }
    if (pwdInput) pwdInput.value = "";
    const savedSb = getSupabaseAuthSession();
    if (emailInput && !emailInput.value && savedSb && savedSb.email) {
        emailInput.value = savedSb.email;
    }
    setTimeout(() => {
        if (emailInput && !emailInput.value) emailInput.focus();
        else if (pwdInput) pwdInput.focus();
    }, 50);
}

const adminLoginTriggerEl = document.getElementById("admin-login-trigger");
if (adminLoginTriggerEl) {
    adminLoginTriggerEl.addEventListener("click", (e) => {
        e.preventDefault();
        openAdminLoginModal();
    });
}

document.getElementById("admin-login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const now = Date.now();
    const lockState = getAdminLockState();
    if (lockState.lockUntil && now < lockState.lockUntil) {
        const secs = Math.ceil((lockState.lockUntil - now) / 1000);
        showToast(currentLanguage === "ar"
            ? `تم حظر المحاولات مؤقتاً. انتظر ${secs} ثانية.`
            : `Too many failed attempts. Try again in ${secs}s.`, "danger");
        return;
    }

    const email = (document.getElementById("admin-email")?.value || "").trim();
    const pwd = document.getElementById("admin-password").value;
    if (!email || !pwd) {
        showToast(currentLanguage === "ar" ? "أدخل البريد الإلكتروني وكلمة المرور" : "Enter email and password", "danger");
        return;
    }

    const res = await signInWithSupabaseAuth(email, pwd);
    if (res.ok) {
        setAdminLockState({ fails: 0, lockUntil: 0 });
        saveAdminSession();
        document.getElementById("admin-login-modal").classList.remove("active");
        await pullCloudSnapshot({ silent: true });
        startCloudPolling();
        switchToPortal("admin");
        scheduleAdminSessionExpiry();
        showToast(currentLanguage === "ar" ? "تم تسجيل الدخول بنجاح!" : "Access Granted. Welcome back!");
    } else {
        const fails = (lockState.fails || 0) + 1;
        const lockMs = fails >= 8 ? 5 * 60 * 1000 : (fails >= 5 ? 60 * 1000 : 0);
        setAdminLockState({ fails, lockUntil: lockMs ? now + lockMs : 0 });
        showToast(lockMs
            ? (currentLanguage === "ar" ? "بيانات غير صحيحة — تم القفل مؤقتاً للحماية" : "Incorrect credentials — temporarily locked.")
            : res.error, "danger");
    }
});

document.getElementById("admin-logout-btn")?.addEventListener("click", (e) => {
    e.preventDefault();
    clearAdminSession();
    clearSupabaseAuthSession();
    switchToPortal("customer");
    showToast(currentLanguage === "ar" ? "تم الخروج من لوحة التحكم" : "Logged out of Admin Portal.");
});

document.querySelectorAll(".admin-nav .nav-item[data-target]").forEach(item => {
    item.addEventListener("click", (e) => {
        e.preventDefault();
        const targetId = item.dataset.target;
        document.querySelectorAll(".admin-nav .nav-item").forEach(nav => nav.classList.remove("active"));
        item.classList.add("active");
        document.querySelectorAll(".admin-view-panel").forEach(panel => panel.classList.remove("active"));
        document.getElementById(targetId).classList.add("active");
        activeAdminPanel = targetId;
        closeAdminMobileDrawer();
        syncApplication();
    });
});

document.getElementById("theme-toggle")?.addEventListener("click", () => {
    const isDark = document.body.classList.toggle("dark-theme");
    try {
        localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
    } catch (e) { /* ignore */ }
    applyStorefrontContent();
    showToast(currentLanguage === "ar" ? "تم تبديل المظهر" : "Theme Toggled");
});

document.querySelectorAll("[data-close-target]").forEach(btn => {
    btn.addEventListener("click", () => {
        const modalId = btn.dataset.closeTarget;
        const el = document.getElementById(modalId);
        if (el) el.classList.remove("active");
    });
});

// 7. CUSTOMER STOREFRONT PORTAL CONTROLLER
function renderStorefrontCategories() {
    const container = document.getElementById("customer-categories");
    if (!container) return;
    const categories = ["all", ...new Set(db.products.map(p => (p.category || "").trim()).filter(Boolean))];
    container.innerHTML = categories.map(cat => {
        const isActive = activeFilters.category === cat;
        const encoded = encodeURIComponent(cat);
        return `
            <button class="category-tab ${isActive ? 'active' : ''}" onclick="setStoreCategory(decodeURIComponent('${encoded}'))">
                ${escapeHtml(translateCategory(cat))}
            </button>
        `;
    }).join("");
}

window.setStoreCategory = function(cat) {
    activeFilters.category = cat;
    renderStorefrontCategories();
    renderStorefrontProducts();
};

const toggleFiltersBtn = document.getElementById("toggle-filters-btn");
if (toggleFiltersBtn) {
    toggleFiltersBtn.addEventListener("click", () => {
        const panel = document.getElementById("catalog-filters-panel");
        if (!panel) return;
        panel.style.display = panel.style.display === "none" ? "block" : "none";
    });
}

const sortSelect = document.getElementById("catalog-sort-select");
if (sortSelect) {
    sortSelect.addEventListener("change", (e) => {
        activeFilters.sort = e.target.value;
        renderStorefrontProducts();
    });
}

function setupFiltersSidebar() {
    const sizes = ["S", "M", "L", "XL", "XXL"];
    const productColors = db.products.flatMap(p => p.colors || []);
    const colors = getAllColorNames(productColors);

    const sizesContainer = document.getElementById("filter-sizes");
    if (sizesContainer) {
        sizesContainer.innerHTML = sizes.map(size => {
            const isActive = activeFilters.sizes.includes(size);
            return `<button class="size-btn ${isActive ? 'active' : ''}" onclick="toggleFilterSize('${size}')">${size}</button>`;
        }).join("");
    }

    const colorsContainer = document.getElementById("filter-colors");
    if (colorsContainer) {
        colorsContainer.innerHTML = colors.map(color => {
            const isActive = activeFilters.colors.includes(color);
            const hex = getColorHex(color);
            const encoded = encodeURIComponent(color);
            return `
                <button class="color-dot-btn ${isActive ? 'active' : ''}" 
                        style="background: ${hex};" 
                        title="${escapeHtml(translateColor(color))}"
                        onclick="toggleFilterColor(decodeURIComponent('${encoded}'))"></button>
            `;
        }).join("");
    }

    const inStockToggle = document.getElementById("filter-in-stock-only");
    if (inStockToggle) {
        inStockToggle.checked = Boolean(activeFilters.inStockOnly);
        if (!inStockToggle.dataset.bound) {
            inStockToggle.dataset.bound = "1";
            inStockToggle.addEventListener("change", (e) => {
                activeFilters.inStockOnly = e.target.checked;
                renderStorefrontProducts();
            });
        }
    }

    const ceiling = getCatalogPriceCeiling();
    const priceSlider = document.getElementById("price-slider");
    const priceSliderVal = document.getElementById("price-slider-val");
    if (priceSlider) {
        priceSlider.max = ceiling;
        priceSlider.value = Math.min(activeFilters.maxPrice, ceiling);
        if (priceSliderVal) priceSliderVal.textContent = `${priceSlider.value} ${getCurrencySymbol()}`;
        if (!priceSlider.dataset.bound) {
            priceSlider.dataset.bound = "1";
            priceSlider.addEventListener("input", (e) => {
                activeFilters.maxPrice = parseFloat(e.target.value);
                activeFilters.maxPriceUserSet = activeFilters.maxPrice < getCatalogPriceCeiling();
                if (priceSliderVal) priceSliderVal.textContent = `${activeFilters.maxPrice} ${getCurrencySymbol()}`;
                renderStorefrontProducts();
            });
        }
    }
}

window.toggleFilterSize = function(size) {
    const idx = activeFilters.sizes.indexOf(size);
    if (idx === -1) activeFilters.sizes.push(size);
    else activeFilters.sizes.splice(idx, 1);
    setupFiltersSidebar();
    renderStorefrontProducts();
};

window.toggleFilterColor = function(color) {
    const idx = activeFilters.colors.indexOf(color);
    if (idx === -1) activeFilters.colors.push(color);
    else activeFilters.colors.splice(idx, 1);
    setupFiltersSidebar();
    renderStorefrontProducts();
};

const searchInput = document.getElementById("global-search");
if (searchInput) {
    searchInput.addEventListener("input", (e) => {
        activeFilters.search = e.target.value.toLowerCase().trim();
        renderStorefrontProducts();
    });
}

const clearFiltersBtn = document.getElementById("clear-filters-btn");
if (clearFiltersBtn) {
    clearFiltersBtn.addEventListener("click", () => {
        const ceiling = getCatalogPriceCeiling();
        activeFilters.category = "all";
        activeFilters.search = "";
        activeFilters.sizes = [];
        activeFilters.colors = [];
        activeFilters.maxPrice = ceiling;
        activeFilters.maxPriceUserSet = false;
        activeFilters.inStockOnly = false;
        activeFilters.sort = "featured";

        if (searchInput) searchInput.value = "";
        if (sortSelect) sortSelect.value = "featured";
        const inStockToggle = document.getElementById("filter-in-stock-only");
        if (inStockToggle) inStockToggle.checked = false;
        const priceSlider = document.getElementById("price-slider");
        if (priceSlider) { priceSlider.max = ceiling; priceSlider.value = ceiling; }
        const priceSliderVal = document.getElementById("price-slider-val");
        if (priceSliderVal) priceSliderVal.textContent = `${ceiling} ${getCurrencySymbol()}`;

        setupFiltersSidebar();
        renderStorefrontCategories();
        renderStorefrontProducts();
    });
}

function getSalesCountByProduct() {
    const counts = {};
    db.orders.forEach(o => {
        if (o.status === "Cancelled") return;
        (o.items || []).forEach(it => {
            counts[it.id] = (counts[it.id] || 0) + (parseInt(it.qty, 10) || 0);
        });
    });
    return counts;
}

function renderStorefrontProducts() {
    const grid = document.getElementById("customer-products-grid");
    if (!grid) return;
    const ceiling = getCatalogPriceCeiling();

    let filtered = db.products.filter(p => {
        if (activeFilters.category !== "all" && p.category !== activeFilters.category) return false;
        if (activeFilters.search) {
            const term = activeFilters.search;
            const inTitle = (p.title || "").toLowerCase().includes(term);
            const inDesc = (p.desc || "").toLowerCase().includes(term);
            const inSku = (p.sku || "").toLowerCase().includes(term);
            if (!inTitle && !inDesc && !inSku) return false;
        }
        if (activeFilters.maxPriceUserSet && p.price > activeFilters.maxPrice) return false;
        if (activeFilters.sizes.length > 0 && !p.sizes.some(s => activeFilters.sizes.includes(s))) return false;
        if (activeFilters.colors.length > 0 && !p.colors.some(c => activeFilters.colors.includes(c))) return false;
        if (activeFilters.inStockOnly && getTotalStock(p) <= 0) return false;
        return true;
    });

    // Apply sorting
    if (activeFilters.sort === "price-asc") {
        filtered = [...filtered].sort((a, b) => a.price - b.price);
    } else if (activeFilters.sort === "price-desc") {
        filtered = [...filtered].sort((a, b) => b.price - a.price);
    } else if (activeFilters.sort === "newest") {
        filtered = [...filtered].reverse();
    } else if (activeFilters.sort === "bestselling") {
        const salesMap = getSalesCountByProduct();
        filtered = [...filtered].sort((a, b) => (salesMap[b.id] || 0) - (salesMap[a.id] || 0));
    }

    const countEl = document.getElementById("catalog-count-label");
    if (countEl) {
        countEl.textContent = currentLanguage === "ar"
            ? `عرض ${filtered.length} منتج`
            : `Showing ${filtered.length} products`;
    }

    updateFilterTagsUI(ceiling);

    if (filtered.length === 0) {
        grid.innerHTML = `
            <div class="no-results" style="grid-column: 1/-1; text-align: center; padding: 4rem; color: var(--text-muted);">
                <h3>${currentLanguage === "ar" ? "لا توجد منتجات مطابقة للفلاتر" : "No Garments Match Your Filters"}</h3>
                <p>${currentLanguage === "ar" ? "جرب مسح الفلاتر أو تغيير كلمات البحث." : "Try resetting or broadening your search criteria."}</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = filtered.map(p => {
        const totalStock = getTotalStock(p);
        const isOut = totalStock === 0;
        const isLow = isProductLowStock(p);

        let badgeHtml = "";
        if (isOut) badgeHtml = `<span class="product-card-badge out-stock">${currentLanguage === "ar" ? "نفد من المخزون" : "Out of Stock"}</span>`;
        else if (isLow) badgeHtml = `<span class="product-card-badge low-stock">${currentLanguage === "ar" ? "مخزون منخفض" : "Low Stock"}</span>`;
        const customBadgesHtml = renderProductBadgePills(p.badges, false);
        const leftBadgesStack = (badgeHtml || customBadgesHtml)
            ? `<div class="product-card-badges-stack">${badgeHtml}${customBadgesHtml}</div>`
            : "";

        const oldPrice = parseFloat(p.oldPrice) || 0;
        const hasDiscount = oldPrice > p.price;

        const presetColors = getProductGradientPreset(p);
        const colorDotsHtml = (p.colors || []).map(color => {
            const hex = getColorHex(color);
            const hasColorImg = getColorImgs(p, color).length > 0;
            const encoded = encodeURIComponent(color);
            return `
                <button class="card-color-dot" 
                        style="background: ${hex};" 
                        title="${escapeHtml(color)}${hasColorImg ? ' (Photo available)' : ''}"
                        onclick="switchCardColorImage(event, '${p.id}', decodeURIComponent('${encoded}'))"
                        onmouseenter="switchCardColorImage(event, '${p.id}', decodeURIComponent('${encoded}'))"></button>
            `;
        }).join("");

        const firstColorImgs = getColorImgs(p, getDefaultColor(p));
        const anyColorKey = Object.keys(p.colorImages || {}).find(c => getColorImgs(p, c).length);
        const anyColorImg = anyColorKey ? getColorImgs(p, anyColorKey)[0] : "";
        const initialImgSrc = firstColorImgs[0] || p.imageUrl || anyColorImg || "";
        const initialImg2 = firstColorImgs[0] ? (firstColorImgs[1] || "") : "";

        return `
            <div class="product-card" id="card-${p.id}">
                ${leftBadgesStack}
                <div class="product-card-image-area" style="${initialImg2 ? 'cursor:pointer;' : ''}" onclick="cardToggleSecondImage(event, '${p.id}')" onmouseenter="cardShowSecondImage('${p.id}', true)" onmouseleave="cardShowSecondImage('${p.id}', false)">
                    ${initialImgSrc ? 
                        `<img id="card-img-${p.id}" src="${escapeHtml(initialImgSrc)}" data-img1="${escapeHtml(initialImgSrc)}" data-img2="${escapeHtml(initialImg2)}" data-showing="1" alt="${escapeHtml(p.title)}" style="width:100%; height:100%; object-fit:cover;">` :
                        `<div id="card-img-${p.id}" class="product-abstract-img" style="--bg-grad-start: ${presetColors.start}; --bg-grad-end: ${presetColors.end};"><span>${escapeHtml(translateCategory(p.category))}</span></div>`
                    }
                </div>
                <div class="product-card-info">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.4rem;">
                        <span class="product-card-category">${escapeHtml(translateCategory(p.category))}</span>
                        <div class="card-color-dots-bar" style="display:flex; gap:4px; align-items:center;">${colorDotsHtml}</div>
                    </div>
                    <h3 class="product-card-title">${escapeHtml(p.title)}</h3>
                    <div class="product-card-price-row">
                        <div class="product-card-price">${formatPrice(p.price)}</div>
                        ${hasDiscount ? `<span class="product-old-price">${formatPrice(oldPrice)}</span>` : ""}
                    </div>
                    <div class="product-card-actions">
                        <button class="btn btn-secondary btn-block" onclick="openProductQuickview('${p.id}')">${currentLanguage === 'ar' ? 'عرض سريع' : 'Quick View'}</button>
                    </div>
                </div>
            </div>
        `;
    }).join("");
}

window.switchCardColorImage = function(event, productId, color) {
    if (event) event.stopPropagation();
    const product = db.products.find(p => p.id === productId);
    if (!product) return;
    const imgs = getColorImgs(product, color);
    const img1 = imgs[0] || product.imageUrl || "";
    const img2 = imgs[0] ? (imgs[1] || "") : "";
    if (img1) {
        const imgEl = document.getElementById(`card-img-${productId}`);
        if (imgEl) {
            if (imgEl.tagName === "IMG") {
                imgEl.src = img1;
                imgEl.dataset.img1 = img1;
                imgEl.dataset.img2 = img2;
                imgEl.dataset.showing = "1";
            } else {
                imgEl.outerHTML = `<img id="card-img-${productId}" src="${escapeHtml(img1)}" data-img1="${escapeHtml(img1)}" data-img2="${escapeHtml(img2)}" data-showing="1" alt="${escapeHtml(product.title)}" style="width:100%; height:100%; object-fit:cover;">`;
            }
        }
    }
};

window.cardShowSecondImage = function(productId, show) {
    if (window.matchMedia && !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const imgEl = document.getElementById(`card-img-${productId}`);
    if (!imgEl || imgEl.tagName !== "IMG") return;
    const img2 = imgEl.dataset.img2;
    if (show && img2) {
        imgEl.src = img2;
        imgEl.dataset.showing = "2";
    } else if (imgEl.dataset.img1) {
        imgEl.src = imgEl.dataset.img1;
        imgEl.dataset.showing = "1";
    }
};

window.cardToggleSecondImage = function(event, productId) {
    if (event) {
        event.stopPropagation();
        if (event.currentTarget && event.currentTarget.dataset.suppressClick === "1") {
            delete event.currentTarget.dataset.suppressClick;
            return;
        }
    }
    const imgEl = document.getElementById(`card-img-${productId}`);
    if (!imgEl || imgEl.tagName !== "IMG") return;
    const img1 = imgEl.dataset.img1;
    const img2 = imgEl.dataset.img2;
    if (!img1 || !img2) return;
    if (imgEl.dataset.showing === "2") {
        imgEl.src = img1;
        imgEl.dataset.showing = "1";
    } else {
        imgEl.src = img2;
        imgEl.dataset.showing = "2";
    }
};

(function initCardImageSwipe() {
    let activeArea = null;
    let activeImg = null;
    let startX = 0;
    let startY = 0;
    let lastDx = 0;
    let lastDy = 0;
    let isHorizontal = false;

    function resetVisual() {
        if (activeImg) {
            activeImg.style.transition = "";
            activeImg.style.transform = "";
        }
    }

    function begin(target, x, y) {
        const area = target && target.closest ? target.closest(".product-card-image-area") : null;
        if (!area) return false;
        const img = area.querySelector("img[data-img1][data-img2]");
        if (!img || !img.dataset.img1 || !img.dataset.img2) return false;
        activeArea = area;
        activeImg = img;
        startX = x;
        startY = y;
        lastDx = 0;
        lastDy = 0;
        isHorizontal = false;
        return true;
    }

    function move(x, y) {
        if (!activeArea || !activeImg) return;
        lastDx = x - startX;
        lastDy = y - startY;
        if (!isHorizontal && Math.abs(lastDx) > 8 && Math.abs(lastDx) > Math.abs(lastDy)) {
            isHorizontal = true;
        }
        if (isHorizontal) {
            const clamped = Math.max(-55, Math.min(55, lastDx * 0.45));
            activeImg.style.transition = "none";
            activeImg.style.transform = `translateX(${clamped}px)`;
        }
    }

    function end() {
        if (!activeArea || !activeImg) return;
        const area = activeArea;
        const img = activeImg;
        resetVisual();
        activeArea = null;
        activeImg = null;
        if (Math.abs(lastDx) >= 35 && Math.abs(lastDx) > Math.abs(lastDy)) {
            const productId = img.id.replace(/^card-img-/, "");
            area.dataset.suppressClick = "1";
            setTimeout(() => { delete area.dataset.suppressClick; }, 300);
            cardToggleSecondImage(null, productId);
        }
        isHorizontal = false;
    }

    document.addEventListener("touchstart", (e) => {
        if (e.touches.length !== 1) return;
        begin(e.target, e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    document.addEventListener("touchmove", (e) => {
        if (!activeArea || e.touches.length !== 1) return;
        move(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", () => {
        resetVisual();
        activeArea = null;
        activeImg = null;
        isHorizontal = false;
    });

    document.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        if (begin(e.target, e.clientX, e.clientY)) e.preventDefault();
    });
    document.addEventListener("mousemove", (e) => {
        if (!activeArea) return;
        move(e.clientX, e.clientY);
    });
    document.addEventListener("mouseup", end);
})();

function updateFilterTagsUI(ceiling) {
    const container = document.getElementById("active-filters-container");
    const tagsWrapper = document.getElementById("active-filters-tags");
    if (!container || !tagsWrapper) return;
    const isAr = currentLanguage === "ar";
    const tags = [];
    if (activeFilters.category !== "all") tags.push(`${isAr ? "القسم" : "Category"}: ${translateCategory(activeFilters.category)}`);
    if (activeFilters.search) tags.push(`${isAr ? "بحث" : "Search"}: "${activeFilters.search}"`);
    activeFilters.sizes.forEach(s => tags.push(`${isAr ? "مقاس" : "Size"}: ${s}`));
    activeFilters.colors.forEach(c => tags.push(`${isAr ? "لون" : "Color"}: ${translateColor(c)}`));
    if (activeFilters.maxPriceUserSet && activeFilters.maxPrice < ceiling) {
        tags.push(`${isAr ? "الحد الأقصى" : "Max"}: ${activeFilters.maxPrice} ${getCurrencySymbol()}`);
    }
    if (activeFilters.inStockOnly) {
        tags.push(isAr ? "المتوفر فقط" : "In Stock Only");
    }

    if (tags.length === 0) {
        container.style.display = "none";
        return;
    }
    container.style.display = "flex";
    tagsWrapper.innerHTML = tags.map(tag => `<span class="filter-tag">${escapeHtml(tag)}</span>`).join("");
}

// 8. PRODUCT QUICK VIEW (WITH COLOR x SIZE AVAILABILITY & SIZE GUIDE)
let selectedQvProduct = null;
let selectedQvSize = null;
let selectedQvColor = null;
let qvGalleryImages = [];

const qvSizeGuideBtn = document.getElementById("qv-size-guide-btn");
if (qvSizeGuideBtn) {
    qvSizeGuideBtn.addEventListener("click", () => {
        document.getElementById("size-guide-modal").classList.add("active");
    });
}

const SIZE_GUIDE_ORDER = ["S", "M", "L", "XL", "XXL"];

function calculateRecommendedSize(weightKg, heightCm) {
    let wIdx = 4;
    if (weightKg <= 65) wIdx = 0;
    else if (weightKg <= 76) wIdx = 1;
    else if (weightKg <= 87) wIdx = 2;
    else if (weightKg <= 98) wIdx = 3;

    let hIdx = 0;
    if (heightCm >= 194) hIdx = 4;
    else if (heightCm >= 188) hIdx = 3;
    else if (heightCm >= 182) hIdx = 2;
    else if (heightCm >= 175) hIdx = 1;

    return SIZE_GUIDE_ORDER[Math.max(wIdx, hIdx)];
}

const RECOMMENDED_SIZE_KEY = "hesn_recommended_size";

function getSavedRecommendedSize() {
    try {
        return localStorage.getItem(RECOMMENDED_SIZE_KEY) || "";
    } catch (_) {
        return "";
    }
}

function saveRecommendedSize(size) {
    try {
        if (size) localStorage.setItem(RECOMMENDED_SIZE_KEY, size);
    } catch (_) { /* ignore */ }
}

const sgCalcForm = document.getElementById("sg-calc-form");
if (sgCalcForm) {
    sgCalcForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const weight = parseFloat(document.getElementById("sg-calc-weight")?.value);
        const height = parseFloat(document.getElementById("sg-calc-height")?.value);
        const resultEl = document.getElementById("sg-calc-result");
        if (!resultEl || Number.isNaN(weight) || Number.isNaN(height) || weight <= 0 || height <= 0) return;

        const size = calculateRecommendedSize(weight, height);
        saveRecommendedSize(size);
        const isAr = currentLanguage === "ar";

        document.querySelectorAll("#sg-size-table tbody tr").forEach(tr => {
            const match = tr.dataset.size === size;
            tr.style.background = match ? "var(--primary-glow)" : "";
            tr.style.fontWeight = match ? "700" : "";
        });

        const canSelectInQv = selectedQvProduct && Array.isArray(selectedQvProduct.sizes) && selectedQvProduct.sizes.includes(size)
            && getVariantStock(selectedQvProduct, selectedQvColor, size) > 0;
        const applyBtnHtml = canSelectInQv
            ? `<button type="button" class="btn btn-primary" id="sg-apply-size-btn" style="padding:0.25rem 0.7rem; font-size:0.8rem;">${isAr ? `اختيار مقاس ${size}` : `Select ${size}`}</button>`
            : "";

        resultEl.innerHTML = `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:0.6rem; flex-wrap:wrap;">
                <span>${isAr ? "المقاس المناسب لك:" : "Your recommended size:"} <strong style="font-size:1.05rem; color:var(--primary);">${size}</strong></span>
                ${applyBtnHtml}
            </div>
        `;
        resultEl.style.display = "block";

        const applyBtn = document.getElementById("sg-apply-size-btn");
        if (applyBtn) {
            applyBtn.addEventListener("click", () => {
                selectedQvSize = size;
                renderQvSizesForSelectedColor();
                document.getElementById("size-guide-modal").classList.remove("active");
            });
        }
    });
}

function renderQvSizesForSelectedColor() {
    if (!selectedQvProduct) return;
    const sizesContainer = document.getElementById("qv-sizes-container");
    if (!sizesContainer) return;

    // If current selected size has 0 stock in this color, auto-pick first available size for this color
    if (!selectedQvSize || getVariantStock(selectedQvProduct, selectedQvColor, selectedQvSize) === 0) {
        const firstAvail = selectedQvProduct.sizes.find(s => getVariantStock(selectedQvProduct, selectedQvColor, s) > 0);
        if (firstAvail) selectedQvSize = firstAvail;
    }

    sizesContainer.innerHTML = selectedQvProduct.sizes.map(size => {
        const vStock = getVariantStock(selectedQvProduct, selectedQvColor, size);
        const outStyle = vStock === 0 ? ' style="opacity:0.4; text-decoration:line-through;"' : '';
        return `<button class="size-btn ${size === selectedQvSize ? 'active' : ''}" data-size="${escapeHtml(size)}"${outStyle} onclick="selectQvSize('${escapeHtml(size)}')">${escapeHtml(size)}</button>`;
    }).join("");
}

window.openProductQuickview = function(productId) {
    const product = db.products.find(p => p.id === productId);
    if (!product) return;
    ensureProductVariantStock(product);

    selectedQvProduct = product;
    const defColor = getDefaultColor(product);
    selectedQvColor = (defColor && getColorStock(product, defColor) > 0)
        ? defColor
        : (product.colors.find(c => getColorStock(product, c) > 0) || defColor);
    const recSize = getSavedRecommendedSize();
    const recBadge = document.getElementById("qv-recommended-size-badge");
    if (recBadge) {
        if (recSize && Array.isArray(product.sizes) && product.sizes.includes(recSize)) {
            recBadge.style.display = "inline-flex";
            recBadge.textContent = currentLanguage === "ar" ? `مقاسك المقترح: ${recSize}` : `Recommended: ${recSize}`;
        } else {
            recBadge.style.display = "none";
        }
    }
    const recAvailable = recSize && product.sizes.includes(recSize) && getVariantStock(product, selectedQvColor, recSize) > 0;
    selectedQvSize = recAvailable
        ? recSize
        : (product.sizes.find(s => getVariantStock(product, selectedQvColor, s) > 0) || product.sizes[0] || null);

    document.getElementById("qv-product-category").textContent = translateCategory(product.category);
    document.getElementById("qv-product-title").textContent = product.title;
    document.getElementById("qv-product-price").textContent = formatPrice(product.price);
    const oldEl = document.getElementById("qv-product-old-price");
    const qvOldPrice = parseFloat(product.oldPrice) || 0;
    const qvHasDiscount = qvOldPrice > product.price;
    if (oldEl) {
        if (qvHasDiscount) {
            oldEl.textContent = formatPrice(qvOldPrice);
            oldEl.style.display = "inline";
        } else {
            oldEl.style.display = "none";
        }
    }
    document.getElementById("qv-product-desc").textContent = product.desc;

    const preset = getProductGradientPreset(product);
    const imgWrapper = document.getElementById("qv-product-image");
    const initialImgSrc = getColorImgs(product, selectedQvColor)[0] || product.imageUrl || "";
    if (initialImgSrc) {
        imgWrapper.outerHTML = `<img id="qv-product-image" src="${escapeHtml(initialImgSrc)}" alt="${escapeHtml(product.title)}" style="max-width:100%; max-height:100%; object-fit:contain;">`;
    } else {
        imgWrapper.outerHTML = `<div id="qv-product-image" class="product-abstract-img" style="width: 100%; height: 100%; --bg-grad-start: ${preset.start}; --bg-grad-end: ${preset.end};"><span>${escapeHtml(product.sku)}</span></div>`;
    }

    const colorsContainer = document.getElementById("qv-colors-container");
    colorsContainer.innerHTML = product.colors.map(color => {
        const hex = getColorHex(color);
        const encoded = encodeURIComponent(color);
        const cStock = getColorStock(product, color);
        const opacityStyle = cStock === 0 ? "opacity:0.4;" : "";
        return `
            <button class="color-dot-btn ${color === selectedQvColor ? 'active' : ''}" 
                    style="background: ${hex}; ${opacityStyle}" 
                    title="${escapeHtml(translateColor(color))}"
                    onclick="selectQvColor(decodeURIComponent('${encoded}'))"></button>
        `;
    }).join("");

    renderQvSizesForSelectedColor();
    if (selectedQvColor) selectQvColor(selectedQvColor);
    updateQvVariantStockUI();
    document.getElementById("product-quickview-modal").classList.add("active");
};

function updateQvVariantStockUI() {
    if (!selectedQvProduct) return;
    const vStock = (selectedQvColor && selectedQvSize)
        ? getVariantStock(selectedQvProduct, selectedQvColor, selectedQvSize)
        : getTotalStock(selectedQvProduct);

    const indicatorRow = document.getElementById("qv-stock-indicator");
    const stockEl = document.getElementById("qv-product-stock");
    if (indicatorRow && stockEl) {
        const lowTh = getLowStockThreshold(selectedQvProduct);
        if (vStock > 0 && vStock <= Math.max(2, lowTh)) {
            stockEl.textContent = currentLanguage === "ar"
                ? `متبقي ${vStock} فقط من (${selectedQvColor} / ${selectedQvSize})`
                : `Only ${vStock} left in ${selectedQvColor} / ${selectedQvSize}`;
            indicatorRow.style.display = "block";
        } else {
            indicatorRow.style.display = "none";
        }
    }

    const cartBtn = document.getElementById("qv-add-to-cart-btn");
    const buyNowBtn = document.getElementById("qv-buy-now-btn");
    if (cartBtn) {
        if (vStock === 0) {
            cartBtn.disabled = true;
            cartBtn.textContent = currentLanguage === "ar" ? "نفد من المخزون لهذا اللون والمقاس" : "Out of Stock for this Color & Size";
        } else {
            cartBtn.disabled = false;
            cartBtn.textContent = (TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage].add_to_bag) || "Add to Shopping Bag";
        }
    }
    if (buyNowBtn) {
        buyNowBtn.disabled = vStock === 0;
        buyNowBtn.textContent = (TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage].buy_now_btn) || (currentLanguage === "ar" ? "اشترِ الآن" : "Buy Now");
    }
}

window.selectQvSize = function(size) {
    selectedQvSize = size;
    document.querySelectorAll("#qv-sizes-container .size-btn").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.size === size);
    });
    updateQvVariantStockUI();
};

window.selectQvColor = function(color) {
    selectedQvColor = color;
    document.querySelectorAll("#qv-colors-container .color-dot-btn").forEach(btn => {
        btn.classList.toggle("active", btn.title === color);
    });
    if (selectedQvProduct) {
        const imgs = getColorImgs(selectedQvProduct, color);
        const fallback = selectedQvProduct.imageUrl ? [selectedQvProduct.imageUrl] : [];
        qvGalleryImages = imgs.length ? imgs : fallback;
        renderQvGallery(0);
        renderQvSizesForSelectedColor();
        updateQvVariantStockUI();
    }
};

let qvActivePhotoIndex = 0;

function renderQvGallery(activeIndex) {
    qvActivePhotoIndex = activeIndex || 0;
    const product = selectedQvProduct;
    if (!product) return;
    const src = qvGalleryImages[activeIndex];
    if (src) {
        const qvImg = document.getElementById("qv-product-image");
        if (qvImg) {
            if (qvImg.tagName === "IMG") qvImg.src = src;
            else qvImg.outerHTML = `<img id="qv-product-image" src="${escapeHtml(src)}" alt="${escapeHtml(product.title)}" style="max-width:100%; max-height:100%; object-fit:contain;">`;
        }
    }
    const side = document.querySelector(".qv-image-side");
    if (!side) return;
    let thumbs = document.getElementById("qv-thumbs");
    if (!thumbs) {
        thumbs = document.createElement("div");
        thumbs.id = "qv-thumbs";
        thumbs.className = "qv-thumbs";
        side.appendChild(thumbs);
    }
    thumbs.style.display = qvGalleryImages.length > 1 ? "flex" : "none";
    thumbs.innerHTML = qvGalleryImages.length > 1 ? qvGalleryImages.map((u, i) => `
        <button type="button" class="qv-thumb ${i === activeIndex ? 'active' : ''}" onclick="selectQvThumb(${i})">
            <img src="${escapeHtml(u)}" alt="Photo ${i + 1}">
        </button>
    `).join("") : "";
}

window.selectQvThumb = function(i) {
    renderQvGallery(i);
};

let qvZoomScale = 1;
let qvPanX = 0;
let qvPanY = 0;

function applyQvLightboxTransform() {
    const lightboxImg = document.getElementById("qv-lightbox-img");
    const zoomLabel = document.getElementById("qv-zoom-level");
    if (lightboxImg) {
        lightboxImg.style.transform = `translate(${qvPanX}px, ${qvPanY}px) scale(${qvZoomScale})`;
        lightboxImg.style.cursor = qvZoomScale > 1 ? "grab" : "zoom-in";
    }
    if (zoomLabel) {
        zoomLabel.textContent = `${Math.round(qvZoomScale * 100)}%`;
    }
}

function setQvZoom(nextScale) {
    qvZoomScale = Math.min(4, Math.max(0.5, Math.round(nextScale * 100) / 100));
    if (qvZoomScale <= 1) {
        qvPanX = 0;
        qvPanY = 0;
    }
    applyQvLightboxTransform();
}

function openQvLightbox(index) {
    const lightbox = document.getElementById("qv-lightbox-modal");
    const lightboxImg = document.getElementById("qv-lightbox-img");
    const prevBtn = document.getElementById("qv-lightbox-prev");
    const nextBtn = document.getElementById("qv-lightbox-next");
    if (!lightbox || !lightboxImg) return;

    const list = qvGalleryImages.length ? qvGalleryImages : [];
    const mainImg = document.getElementById("qv-product-image");
    const src = list[index] || (mainImg && mainImg.tagName === "IMG" ? mainImg.src : "");
    if (!src) return;

    qvActivePhotoIndex = Math.max(0, Math.min(index, Math.max(0, list.length - 1)));
    qvZoomScale = 1;
    qvPanX = 0;
    qvPanY = 0;
    lightboxImg.src = src;
    applyQvLightboxTransform();

    const showNav = list.length > 1;
    if (prevBtn) prevBtn.style.display = showNav ? "flex" : "none";
    if (nextBtn) nextBtn.style.display = showNav ? "flex" : "none";
    lightbox.classList.add("active");
    lightbox.setAttribute("aria-hidden", "false");
}

function closeQvLightbox() {
    const lightbox = document.getElementById("qv-lightbox-modal");
    if (!lightbox) return;
    lightbox.classList.remove("active");
    lightbox.setAttribute("aria-hidden", "true");
    qvZoomScale = 1;
    qvPanX = 0;
    qvPanY = 0;
    applyQvLightboxTransform();
}

(function initQvLightbox() {
    const side = document.querySelector(".qv-image-side");
    const lightbox = document.getElementById("qv-lightbox-modal");
    const stage = document.getElementById("qv-lightbox-stage");
    const lightboxImg = document.getElementById("qv-lightbox-img");
    const closeBtn = document.getElementById("qv-lightbox-close");
    const prevBtn = document.getElementById("qv-lightbox-prev");
    const nextBtn = document.getElementById("qv-lightbox-next");
    const zoomInBtn = document.getElementById("qv-zoom-in");
    const zoomOutBtn = document.getElementById("qv-zoom-out");
    const zoomResetBtn = document.getElementById("qv-zoom-reset");

    function stepQvGallery(delta) {
        if (qvGalleryImages.length <= 1) return;
        const nextIndex = (qvActivePhotoIndex + delta + qvGalleryImages.length) % qvGalleryImages.length;
        renderQvGallery(nextIndex);
        if (lightbox && lightbox.classList.contains("active")) {
            openQvLightbox(nextIndex);
        }
    }

    let suppressSideClick = false;
    if (side) {
        let pointerActive = false;
        let startX = 0;
        let startY = 0;
        let lastDx = 0;
        let lastDy = 0;
        let isHorizontalSwipe = false;

        const resetDragVisual = () => {
            const img = document.getElementById("qv-product-image");
            if (img && img.tagName === "IMG") {
                img.style.transition = "";
                img.style.transform = "";
            }
        };

        const beginSwipe = (x, y) => {
            if (qvGalleryImages.length <= 1) return false;
            pointerActive = true;
            startX = x;
            startY = y;
            lastDx = 0;
            lastDy = 0;
            isHorizontalSwipe = false;
            return true;
        };

        const moveSwipe = (x, y) => {
            if (!pointerActive) return;
            lastDx = x - startX;
            lastDy = y - startY;
            if (!isHorizontalSwipe && Math.abs(lastDx) > 8 && Math.abs(lastDx) > Math.abs(lastDy)) {
                isHorizontalSwipe = true;
            }
            if (isHorizontalSwipe) {
                const img = document.getElementById("qv-product-image");
                if (img && img.tagName === "IMG") {
                    const clamped = Math.max(-70, Math.min(70, lastDx * 0.45));
                    img.style.transition = "none";
                    img.style.transform = `translateX(${clamped}px)`;
                }
            }
        };

        const endSwipe = () => {
            if (!pointerActive) return;
            pointerActive = false;
            resetDragVisual();
            if (Math.abs(lastDx) >= 40 && Math.abs(lastDx) > Math.abs(lastDy)) {
                suppressSideClick = true;
                setTimeout(() => { suppressSideClick = false; }, 250);
                stepQvGallery(lastDx < 0 ? 1 : -1);
            }
            isHorizontalSwipe = false;
        };

        side.addEventListener("touchstart", (e) => {
            if (e.target.closest("#qv-thumbs") || e.touches.length !== 1) return;
            beginSwipe(e.touches[0].clientX, e.touches[0].clientY);
        }, { passive: true });
        side.addEventListener("touchmove", (e) => {
            if (!pointerActive || e.touches.length !== 1) return;
            moveSwipe(e.touches[0].clientX, e.touches[0].clientY);
        }, { passive: true });
        side.addEventListener("touchend", endSwipe);
        side.addEventListener("touchcancel", () => {
            pointerActive = false;
            isHorizontalSwipe = false;
            resetDragVisual();
        });

        side.addEventListener("mousedown", (e) => {
            if (e.button !== 0 || e.target.closest("#qv-thumbs")) return;
            if (beginSwipe(e.clientX, e.clientY)) e.preventDefault();
        });
        document.addEventListener("mousemove", (e) => {
            if (!pointerActive) return;
            moveSwipe(e.clientX, e.clientY);
        });
        document.addEventListener("mouseup", endSwipe);

        side.addEventListener("click", (e) => {
            if (suppressSideClick) {
                suppressSideClick = false;
                return;
            }
            if (e.target.closest("#qv-thumbs")) return;
            const img = document.getElementById("qv-product-image");
            if (img && img.tagName === "IMG" && img.src) {
                openQvLightbox(qvActivePhotoIndex);
            }
        });
    }
    if (closeBtn) closeBtn.addEventListener("click", closeQvLightbox);
    if (lightbox) {
        lightbox.addEventListener("click", (e) => {
            if (e.target === lightbox || e.target === stage) closeQvLightbox();
        });
        lightbox.addEventListener("wheel", (e) => {
            if (!lightbox.classList.contains("active")) return;
            e.preventDefault();
            setQvZoom(qvZoomScale + (e.deltaY < 0 ? 0.25 : -0.25));
        }, { passive: false });
    }
    if (zoomInBtn) zoomInBtn.addEventListener("click", (e) => { e.stopPropagation(); setQvZoom(qvZoomScale + 0.25); });
    if (zoomOutBtn) zoomOutBtn.addEventListener("click", (e) => { e.stopPropagation(); setQvZoom(qvZoomScale - 0.25); });
    if (zoomResetBtn) zoomResetBtn.addEventListener("click", (e) => { e.stopPropagation(); setQvZoom(1); });

    if (lightboxImg) {
        let isDragging = false;
        let dragStartX = 0;
        let dragStartY = 0;
        let swipeStartX = 0;
        let swipeStartY = 0;
        let swipeTracking = false;

        lightboxImg.addEventListener("dblclick", (e) => {
            e.stopPropagation();
            setQvZoom(qvZoomScale > 1 ? 1 : 2);
        });
        lightboxImg.addEventListener("mousedown", (e) => {
            if (e.button !== 0) return;
            if (qvZoomScale <= 1) {
                if (qvGalleryImages.length > 1) {
                    e.preventDefault();
                    swipeTracking = true;
                    swipeStartX = e.clientX;
                    swipeStartY = e.clientY;
                }
                return;
            }
            e.preventDefault();
            isDragging = true;
            dragStartX = e.clientX - qvPanX;
            dragStartY = e.clientY - qvPanY;
            lightboxImg.style.cursor = "grabbing";
            lightboxImg.style.transition = "none";
        });
        document.addEventListener("mousemove", (e) => {
            if (!isDragging) return;
            qvPanX = e.clientX - dragStartX;
            qvPanY = e.clientY - dragStartY;
            lightboxImg.style.transform = `translate(${qvPanX}px, ${qvPanY}px) scale(${qvZoomScale})`;
        });
        document.addEventListener("mouseup", (e) => {
            if (swipeTracking) {
                swipeTracking = false;
                const dx = e.clientX - swipeStartX;
                const dy = e.clientY - swipeStartY;
                if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
                    stepQvGallery(dx < 0 ? 1 : -1);
                }
            }
            if (!isDragging) return;
            isDragging = false;
            lightboxImg.style.cursor = qvZoomScale > 1 ? "grab" : "zoom-in";
            lightboxImg.style.transition = "transform 0.15s ease-out";
        });

        lightboxImg.addEventListener("touchstart", (e) => {
            if (qvZoomScale > 1 || qvGalleryImages.length <= 1 || e.touches.length !== 1) return;
            swipeTracking = true;
            swipeStartX = e.touches[0].clientX;
            swipeStartY = e.touches[0].clientY;
        }, { passive: true });
        lightboxImg.addEventListener("touchend", (e) => {
            if (!swipeTracking || !e.changedTouches.length) return;
            swipeTracking = false;
            const dx = e.changedTouches[0].clientX - swipeStartX;
            const dy = e.changedTouches[0].clientY - swipeStartY;
            if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
                stepQvGallery(dx < 0 ? 1 : -1);
            }
        });
    }
    if (prevBtn) {
        prevBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            stepQvGallery(-1);
        });
    }
    if (nextBtn) {
        nextBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            stepQvGallery(1);
        });
    }
    document.addEventListener("keydown", (e) => {
        if (!lightbox || !lightbox.classList.contains("active")) return;
        if (e.key === "Escape") closeQvLightbox();
        else if (e.key === "ArrowLeft") stepQvGallery(-1);
        else if (e.key === "ArrowRight") stepQvGallery(1);
    });
})();

/** Add the currently selected Quick View variant to the customer cart. */
function addSelectedQvToCart({ allowIfAlreadyInCart = false } = {}) {
    if (!selectedQvProduct) return false;
    const availStock = getVariantStock(selectedQvProduct, selectedQvColor, selectedQvSize);
    if (availStock === 0) {
        showToast(currentLanguage === "ar" ? "هذا اللون والمقاس غير متوفر حالياً!" : "This color & size is out of stock!", "danger");
        return false;
    }
    const inCart = getCartQtyForVariant(customerCart, selectedQvProduct.id, selectedQvColor, selectedQvSize);
    if (inCart >= availStock) {
        if (allowIfAlreadyInCart && inCart > 0) return true;
        showToast(currentLanguage === "ar" ? `وصلت للحد الأقصى المتاح (${availStock})` : `Maximum available quantity reached (${availStock}).`, "danger");
        return false;
    }

    const existing = customerCart.find(item =>
        item.id === selectedQvProduct.id &&
        item.size === selectedQvSize &&
        item.color === selectedQvColor
    );

    if (existing) {
        existing.qty++;
    } else {
        customerCart.push({
            id: selectedQvProduct.id,
            title: selectedQvProduct.title,
            cost: parseFloat(selectedQvProduct.cost) || 0,
            price: parseFloat(selectedQvProduct.price) || 0,
            qty: 1,
            size: selectedQvSize,
            color: selectedQvColor,
            image: selectedQvProduct.image,
            customImageColor: selectedQvProduct.customImageColor || ""
        });
    }
    return true;
}

const qvAddBtn = document.getElementById("qv-add-to-cart-btn");
if (qvAddBtn) {
    qvAddBtn.addEventListener("click", () => {
        if (!addSelectedQvToCart()) return;
        document.getElementById("product-quickview-modal").classList.remove("active");
        showToast(currentLanguage === "ar" ? `تمت إضافة ${selectedQvProduct.title} للسلة` : `${selectedQvProduct.title} added to cart`);
        updateCustomerCartUI();
        if (cartDrawer) cartDrawer.classList.add("active");
        if (cartOverlay) cartOverlay.classList.add("active");
    });
}

const qvBuyNowBtn = document.getElementById("qv-buy-now-btn");
if (qvBuyNowBtn) {
    qvBuyNowBtn.addEventListener("click", () => {
        if (!addSelectedQvToCart({ allowIfAlreadyInCart: true })) return;
        document.getElementById("product-quickview-modal").classList.remove("active");
        updateCustomerCartUI();
        openCustomerCheckoutModal();
    });
}

// 9. CLIENT SHOPPING CART CONTROLLER (REAL PRODUCT PHOTOS + UNIFIED TAX)
const cartDrawer = document.getElementById("cart-drawer");
const cartOverlay = document.getElementById("cart-drawer-overlay");

const cartToggleEl = document.getElementById("cart-toggle-btn");
if (cartToggleEl && cartDrawer && cartOverlay) {
    cartToggleEl.addEventListener("click", () => {
        cartDrawer.classList.add("active");
        cartOverlay.classList.add("active");
    });
}

const cartCloseEl = document.getElementById("cart-close-btn");
if (cartCloseEl && cartDrawer && cartOverlay) {
    cartCloseEl.addEventListener("click", () => {
        cartDrawer.classList.remove("active");
        cartOverlay.classList.remove("active");
    });
}
if (cartOverlay && cartDrawer) {
    cartOverlay.addEventListener("click", () => {
        cartDrawer.classList.remove("active");
        cartOverlay.classList.remove("active");
    });
}

function updateCustomerCartUI() {
    saveCustomerCart();
    const totalQty = customerCart.reduce((sum, item) => sum + item.qty, 0);
    const cartBadgeEl = document.getElementById("cart-badge-count");
    if (cartBadgeEl) cartBadgeEl.textContent = totalQty;

    const wrapper = document.getElementById("cart-drawer-items-list");
    if (!wrapper) return;
    wrapper.innerHTML = customerCart.map((item, idx) => {
        const prod = db.products.find(p => p.id === item.id);
        const realImg = prod ? (getColorImgs(prod, item.color)[0] || prod.imageUrl || "") : "";
        const preset = getProductGradientPreset(item);
        const sizeOpts = prod && Array.isArray(prod.sizes) && prod.sizes.length ? prod.sizes : [item.size];
        const colorOpts = prod && Array.isArray(prod.colors) && prod.colors.length ? prod.colors : [item.color];
        const variantControlsHtml = prod ? `
            <div class="cart-variant-edit-row">
                <select class="cart-variant-select" aria-label="${currentLanguage === "ar" ? "المقاس" : "Size"}" onchange="updateCustomerCartVariant(${idx}, 'size', this.value)">
                    ${sizeOpts.map(s => {
                        const st = getVariantStock(prod, item.color, s);
                        const disabledAttr = (st === 0 && s !== item.size) ? "disabled" : "";
                        const label = (st === 0 && s !== item.size) ? `${s} (${currentLanguage === "ar" ? "نفد" : "Out"})` : s;
                        return `<option value="${escapeHtml(s)}" ${s === item.size ? "selected" : ""} ${disabledAttr}>${escapeHtml(label)}</option>`;
                    }).join("")}
                </select>
                <select class="cart-variant-select" aria-label="${currentLanguage === "ar" ? "اللون" : "Color"}" onchange="updateCustomerCartVariant(${idx}, 'color', this.value)">
                    ${colorOpts.map(c => {
                        const st = getVariantStock(prod, c, item.size);
                        const disabledAttr = (st === 0 && c !== item.color) ? "disabled" : "";
                        const label = (st === 0 && c !== item.color) ? `${translateColor(c)} (${currentLanguage === "ar" ? "نفد" : "Out"})` : translateColor(c);
                        return `<option value="${escapeHtml(c)}" ${c === item.color ? "selected" : ""} ${disabledAttr}>${escapeHtml(label)}</option>`;
                    }).join("")}
                </select>
            </div>
        ` : `<div class="cart-item-variants">${currentLanguage === "ar" ? "المقاس" : "Size"}: ${escapeHtml(item.size)} | ${currentLanguage === "ar" ? "اللون" : "Color"}: ${escapeHtml(translateColor(item.color))}</div>`;

        return `
            <div class="cart-item">
                <button class="cart-item-remove-btn" onclick="removeCustomerCartItem(${idx})">&times;</button>
                <div class="cart-item-img">
                    ${realImg
                        ? `<img src="${escapeHtml(realImg)}" alt="${escapeHtml(item.title)}">`
                        : `<div class="product-abstract-img" style="width:100%; height:100%; font-size:0.75rem; --bg-grad-start: ${preset.start}; --bg-grad-end: ${preset.end};"><span>${escapeHtml(item.size)}</span></div>`
                    }
                </div>
                <div class="cart-item-details">
                    <h4 class="cart-item-title">${escapeHtml(item.title)}</h4>
                    ${variantControlsHtml}
                    <div class="cart-item-bottom">
                        <div class="qty-controller">
                            <button class="qty-btn" onclick="adjustCustomerCartQty(${idx}, -1)">-</button>
                            <span class="qty-val">${item.qty}</span>
                            <button class="qty-btn" onclick="adjustCustomerCartQty(${idx}, 1)">+</button>
                        </div>
                        <div class="cart-item-price">
                            ${(prod && parseFloat(prod.oldPrice) > item.price)
                                ? `<span class="product-old-price" style="font-size:0.78rem; margin-inline-end:0.35rem;">${formatPrice(parseFloat(prod.oldPrice) * item.qty)}</span>`
                                : ""
                            }${formatPrice(item.price * item.qty)}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join("");

    const savedGov = (loadSavedCustomerProfile && loadSavedCustomerProfile()?.governorate) || "Damietta";
    const fin = computeOrderFinancials(customerCart, "Delivery", 0, "", savedGov);
    const cfg = getDeliveryConfig();
    const freeBar = document.getElementById("cart-free-shipping-bar");
    const freeText = document.getElementById("cart-free-shipping-text");
    const freeFill = document.getElementById("cart-free-shipping-fill");
    if (freeBar && freeText && freeFill) {
        if (cfg.freeDeliveryThreshold > 0 && customerCart.length > 0) {
            freeBar.style.display = "block";
            const remaining = Math.max(0, cfg.freeDeliveryThreshold - fin.subtotal);
            const pct = Math.min(100, Math.round((fin.subtotal / cfg.freeDeliveryThreshold) * 100));
            freeFill.style.width = `${pct}%`;
            if (remaining > 0) {
                freeText.classList.remove("unlocked");
                freeText.textContent = currentLanguage === "ar"
                    ? `أضف ${formatPrice(remaining)} للحصول على شحن مجاني!`
                    : `Add ${formatPrice(remaining)} more for FREE shipping!`;
            } else {
                freeText.classList.add("unlocked");
                freeText.textContent = currentLanguage === "ar"
                    ? "✓ مبروك! حصلت على شحن مجاني"
                    : "✓ Congrats! You unlocked FREE shipping";
            }
        } else {
            freeBar.style.display = "none";
        }
    }

    document.getElementById("cart-subtotal").textContent = formatPrice(fin.subtotal);
    const taxLine = document.getElementById("cart-tax-line");
    const taxLbl = document.getElementById("cart-tax-label");
    const taxVal = document.getElementById("cart-tax");
    if (taxLine && taxVal) {
        if (fin.taxRate > 0 && customerCart.length > 0) {
            taxLine.style.display = "flex";
            if (taxLbl) taxLbl.textContent = currentLanguage === "ar" ? `ضريبة المبيعات (${fin.taxRate}%)` : `Sales Tax (${fin.taxRate}%)`;
            taxVal.textContent = formatPrice(fin.tax);
        } else {
            taxLine.style.display = "none";
        }
    }
    const cartDeliveryEl = document.getElementById("cart-delivery");
    if (cartDeliveryEl) {
        if (customerCart.length > 0 && fin.deliveryFee === 0) {
            cartDeliveryEl.textContent = currentLanguage === "ar" ? "مجاناً" : "Free";
            cartDeliveryEl.style.color = "var(--success)";
            cartDeliveryEl.style.fontWeight = "700";
        } else {
            cartDeliveryEl.textContent = formatPrice(fin.deliveryFee);
            cartDeliveryEl.style.color = "";
            cartDeliveryEl.style.fontWeight = "";
        }
    }
    document.getElementById("cart-grand-total").textContent = formatPrice(fin.total);

    const checkoutBtn = document.getElementById("cart-checkout-btn");
    checkoutBtn.disabled = customerCart.length === 0;
}

window.updateCustomerCartVariant = function(idx, field, value) {
    const item = customerCart[idx];
    if (!item) return;
    const prod = db.products.find(p => p.id === item.id);
    if (!prod) return;

    const nextSize = field === "size" ? value : item.size;
    const nextColor = field === "color" ? value : item.color;
    const avail = getVariantStock(prod, nextColor, nextSize);
    if (avail === 0) {
        showToast(currentLanguage === "ar" ? "هذا اللون والمقاس غير متوفر حالياً!" : "This color & size is out of stock!", "danger");
        updateCustomerCartUI();
        return;
    }

    const dupIdx = customerCart.findIndex((other, i) =>
        i !== idx && other.id === item.id && other.size === nextSize && other.color === nextColor
    );
    if (dupIdx !== -1) {
        const mergedQty = Math.min(avail, customerCart[dupIdx].qty + item.qty);
        customerCart[dupIdx].qty = mergedQty;
        customerCart.splice(idx, 1);
    } else {
        item.size = nextSize;
        item.color = nextColor;
        if (item.qty > avail) {
            item.qty = avail;
            showToast(currentLanguage === "ar" ? `تم تعديل الكمية للحد المتاح (${avail})` : `Quantity adjusted to available stock (${avail})`, "warning");
        }
    }
    updateCustomerCartUI();
};

window.adjustCustomerCartQty = function(idx, offset) {
    const item = customerCart[idx];
    const product = db.products.find(p => p.id === item.id);
    const avail = product ? getVariantStock(product, item.color, item.size) : 0;
    const inCart = getCartQtyForVariant(customerCart, item.id, item.color, item.size);

    if (offset > 0 && product && inCart >= avail) {
        showToast(currentLanguage === "ar" ? `الحد الأقصى المتوفر هو ${avail}` : `Maximum available quantity is ${avail}.`, "danger");
        return;
    }
    item.qty += offset;
    if (item.qty <= 0) customerCart.splice(idx, 1);
    updateCustomerCartUI();
};

window.removeCustomerCartItem = function(idx) {
    customerCart.splice(idx, 1);
    updateCustomerCartUI();
};

// 10. CUSTOMER CHECKOUT, COUPONS & REAL PHONE VERIFICATION
function isCouponFreeDelivery(subtotal, coupon) {
    if (!coupon || !coupon.active || coupon.type !== "free_delivery") return false;
    if (coupon.minOrder && subtotal < coupon.minOrder) return false;
    return true;
}

function calculateCouponDiscount(subtotal, coupon) {
    if (!coupon || !coupon.active) return 0;
    if (coupon.minOrder && subtotal < coupon.minOrder) return 0;
    if (coupon.type === "free_delivery") return 0;
    if (coupon.type === "percent") return subtotal * (Math.min(100, coupon.value) / 100);
    return Math.min(subtotal, parseFloat(coupon.value) || 0);
}

function updateCheckoutModalTotals() {
    const deliverySelect = document.getElementById("checkout-delivery-type");
    const deliveryType = deliverySelect ? deliverySelect.value : "Delivery";
    const govSelect = document.getElementById("checkout-governorate");
    const governorate = govSelect ? govSelect.value : "Damietta";
    const selectedPayRadio = document.querySelector('input[name="checkout-payment-method"]:checked');
    const paymentMethod = selectedPayRadio ? selectedPayRadio.value : "COD";
    const subtotalRaw = customerCart.reduce((sum, item) => sum + (item.price * item.qty), 0);
    const couponDiscount = calculateCouponDiscount(subtotalRaw, appliedCheckoutCoupon);
    const freeDeliveryByCoupon = isCouponFreeDelivery(subtotalRaw, appliedCheckoutCoupon);
    const fin = computeOrderFinancials(customerCart, deliveryType, couponDiscount, paymentMethod, governorate, freeDeliveryByCoupon);
    const cfg = getDeliveryConfig();

    const addrGroup = document.getElementById("checkout-address-group");
    const addrInput = document.getElementById("checkout-address");
    if (addrGroup) addrGroup.style.display = deliveryType === "Delivery" ? "block" : "none";
    if (addrInput) addrInput.required = (deliveryType === "Delivery" && cfg.requireAddress);
    if (govSelect) govSelect.required = (deliveryType === "Delivery");

    const deliveryBase = (cfg.deliveryOptionLabel && cfg.deliveryOptionLabel.trim()) || getCheckoutDefaultText("opt_delivery");
    const optDeliv = document.getElementById("checkout-opt-delivery");
    if (optDeliv && deliveryType === "Delivery") {
        const effectiveFee = freeDeliveryByCoupon ? 0 : getGovernorateDeliveryFee(governorate, cfg);
        optDeliv.textContent = formatDeliveryOptionText(deliveryBase, effectiveFee);
    }

    const setText = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
    setText("ck-sum-subtotal", formatPrice(fin.subtotal));
    const ckDelivEl = document.getElementById("ck-sum-delivery");
    if (ckDelivEl) {
        if (fin.deliveryFee === 0) {
            ckDelivEl.textContent = currentLanguage === "ar" ? "مجاناً" : "Free";
            ckDelivEl.style.color = "var(--success)";
            ckDelivEl.style.fontWeight = "700";
        } else {
            ckDelivEl.textContent = formatPrice(fin.deliveryFee);
            ckDelivEl.style.color = "";
            ckDelivEl.style.fontWeight = "";
        }
    }
    setText("ck-sum-total", formatPrice(fin.total));

    const codRow = document.getElementById("ck-sum-cod-row");
    if (codRow) {
        if (fin.codFee > 0) {
            codRow.style.display = "flex";
            setText("ck-sum-cod", formatPrice(fin.codFee));
        } else {
            codRow.style.display = "none";
        }
    }

    const discRow = document.getElementById("ck-sum-discount-row");
    if (discRow) {
        if (fin.discount > 0) {
            discRow.style.display = "flex";
            setText("ck-sum-discount", `-${formatPrice(fin.discount)}`);
        } else {
            discRow.style.display = "none";
        }
    }

    const taxRow = document.getElementById("ck-sum-tax-row");
    if (taxRow) {
        if (fin.taxRate > 0) {
            taxRow.style.display = "flex";
            setText("ck-sum-tax-label", currentLanguage === "ar" ? `ضريبة المبيعات (${fin.taxRate}%)` : `Sales Tax (${fin.taxRate}%)`);
            setText("ck-sum-tax", formatPrice(fin.tax));
        } else {
            taxRow.style.display = "none";
        }
    }

    const submitBtn = document.getElementById("place-order-submit-btn");
    if (submitBtn) {
        const label = (cfg.submitBtnText && cfg.submitBtnText.trim()) || (TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage].place_order) || "Place Order";
        submitBtn.textContent = `${label} (${formatPrice(fin.total)})`;
    }
}

function updateCheckoutPhoneFeedback() {
    const phoneInput = document.getElementById("checkout-phone");
    const fb = document.getElementById("checkout-phone-feedback");
    if (!phoneInput || !fb) return;
    const raw = phoneInput.value.trim();
    if (!raw) {
        fb.style.display = "none";
        return;
    }
    const res = validateEgyptianMobile(raw);
    fb.style.display = "block";
    if (res.valid) {
        fb.className = "phone-feedback valid";
        fb.textContent = currentLanguage === "ar"
            ? `✓ رقم صحيح — ${res.carrier} (${res.normalized})`
            : `✓ Valid number — ${res.carrier} (${res.normalized})`;
    } else {
        fb.className = "phone-feedback invalid";
        fb.textContent = `✕ ${res.error}`;
    }
}

const CUSTOMER_PROFILE_STORAGE_KEY = "hesn_customer_profile";

function loadSavedCustomerProfile() {
    try {
        const raw = localStorage.getItem(CUSTOMER_PROFILE_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (_) {
        return null;
    }
}

function saveCustomerProfile(profile) {
    try {
        localStorage.setItem(CUSTOMER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch (_) { /* ignore storage quota errors */ }
}

const checkoutPhoneEl = document.getElementById("checkout-phone");
if (checkoutPhoneEl) {
    checkoutPhoneEl.addEventListener("input", () => {
        updateCheckoutPhoneFeedback();
        const raw = checkoutPhoneEl.value.trim();
        const res = validateEgyptianMobile(raw);
        if (res.valid && Array.isArray(db.customers)) {
            const matched = db.customers.find(c => c.phone === res.normalized);
            if (matched) {
                const nameEl = document.getElementById("checkout-name");
                const addrEl = document.getElementById("checkout-address");
                if (nameEl && !nameEl.value.trim() && matched.name) nameEl.value = matched.name;
                if (addrEl && !addrEl.value.trim() && matched.address && matched.address !== "Store Pick Up") {
                    addrEl.value = matched.address;
                }
            }
        }
    });
}

const applyCouponBtn = document.getElementById("checkout-apply-coupon-btn");
if (applyCouponBtn) {
    applyCouponBtn.addEventListener("click", () => {
        const input = document.getElementById("checkout-coupon-input");
        const fb = document.getElementById("checkout-coupon-feedback");
        const code = (input ? input.value : "").trim().toUpperCase();
        if (!code) {
            appliedCheckoutCoupon = null;
            if (fb) fb.style.display = "none";
            updateCheckoutModalTotals();
            return;
        }
        const found = (db.coupons || []).find(c => c.code.toUpperCase() === code && c.active);
        const subtotal = customerCart.reduce((sum, item) => sum + (item.price * item.qty), 0);
        if (!found) {
            appliedCheckoutCoupon = null;
            if (fb) {
                fb.style.display = "block";
                fb.style.color = "var(--danger)";
                fb.textContent = currentLanguage === "ar" ? "كود الخصم غير صحيح أو منتهي" : "Invalid or inactive coupon code";
            }
        } else if (found.minOrder && subtotal < found.minOrder) {
            appliedCheckoutCoupon = null;
            if (fb) {
                fb.style.display = "block";
                fb.style.color = "var(--danger)";
                fb.textContent = currentLanguage === "ar"
                    ? `الحد الأدنى لاستخدام الكود هو ${formatPrice(found.minOrder)}`
                    : `Minimum order for this coupon is ${formatPrice(found.minOrder)}`;
            }
        } else {
            appliedCheckoutCoupon = found;
            const disc = calculateCouponDiscount(subtotal, found);
            if (fb) {
                fb.style.display = "block";
                fb.style.color = "var(--success)";
                if (found.type === "free_delivery") {
                    fb.textContent = currentLanguage === "ar"
                        ? "✓ تم تطبيق كود التوصيل المجاني!"
                        : "✓ Free delivery coupon applied!";
                } else {
                    fb.textContent = currentLanguage === "ar"
                        ? `✓ تم تطبيق الخصم (${formatPrice(disc)})`
                        : `✓ Coupon applied (-${formatPrice(disc)})`;
                }
            }
        }
        updateCheckoutModalTotals();
    });
}

function openCustomerCheckoutModal() {
    cartDrawer.classList.remove("active");
    cartOverlay.classList.remove("active");
    appliedCheckoutCoupon = null;
    const cInput = document.getElementById("checkout-coupon-input");
    const cFb = document.getElementById("checkout-coupon-feedback");
    const pFb = document.getElementById("checkout-phone-feedback");
    if (cInput) cInput.value = "";
    if (cFb) cFb.style.display = "none";
    if (pFb) pFb.style.display = "none";

    const saved = loadSavedCustomerProfile();
    renderCheckoutGovernorates(saved && saved.governorate ? saved.governorate : "Damietta");
    if (saved) {
        const nameEl = document.getElementById("checkout-name");
        const phoneEl = document.getElementById("checkout-phone");
        const addrEl = document.getElementById("checkout-address");
        const delivEl = document.getElementById("checkout-delivery-type");
        const govEl = document.getElementById("checkout-governorate");
        if (nameEl && !nameEl.value.trim() && saved.name) nameEl.value = saved.name;
        if (phoneEl && !phoneEl.value.trim() && saved.phone) {
            phoneEl.value = saved.phone;
            updateCheckoutPhoneFeedback();
        }
        if (addrEl && !addrEl.value.trim() && saved.address) addrEl.value = saved.address;
        if (delivEl && saved.deliveryType) delivEl.value = saved.deliveryType;
        if (govEl && saved.governorate) govEl.value = saved.governorate;
        if (saved.paymentMethod) {
            const payRadio = document.querySelector(`input[name="checkout-payment-method"][value="${saved.paymentMethod}"]`);
            if (payRadio && !payRadio.disabled) payRadio.checked = true;
        }
    }

    applyCheckoutSettings();
    updateCheckoutModalTotals();
    document.getElementById("customer-checkout-modal").classList.add("active");
}

const cartCheckoutBtn = document.getElementById("cart-checkout-btn");
if (cartCheckoutBtn) cartCheckoutBtn.addEventListener("click", openCustomerCheckoutModal);

const checkoutDeliveryTypeEl = document.getElementById("checkout-delivery-type");
if (checkoutDeliveryTypeEl) checkoutDeliveryTypeEl.addEventListener("change", updateCheckoutModalTotals);
const checkoutGovEl = document.getElementById("checkout-governorate");
if (checkoutGovEl) checkoutGovEl.addEventListener("change", updateCheckoutModalTotals);

function formatWhatsAppNumber(raw) {
    let digits = normalizeDigits(raw || "").replace(/\D/g, "");
    if (!digits) return "";
    // Strip international 00 prefix (e.g. 002010... -> 2010...)
    if (digits.startsWith("00")) digits = digits.slice(2);
    // Fix extra 0 after Egypt country code (20010... -> 2010...)
    if (/^2001[0125]\d{8}$/.test(digits)) digits = "20" + digits.slice(3);
    // Convert local Egyptian 11-digit mobile (010/011/012/015...) to international 201...
    if (/^01[0125]\d{8}$/.test(digits)) digits = "20" + digits.slice(1);
    // Convert 10-digit Egyptian mobile without leading 0 (10/11/12/15...) to 201...
    if (/^1[0125]\d{8}$/.test(digits)) digits = "20" + digits;
    return digits;
}

function buildWhatsAppConfirmationUrl(order) {
    const storeWa = formatWhatsAppNumber(db.settings && db.settings.whatsapp);
    const storeName = (db.settings && db.settings.storeName) || DEFAULT_STORE_NAME;
    const isAr = currentLanguage === "ar";
    const cust = (order && order.customer) || {};
    const lines = isAr ? [
        `مرحباً ${storeName}، أؤكد طلبي:`,
        `رقم الطلب: #${(order && order.id) || ""}`,
        ...(order && order.verificationCode ? [`كود التأكيد: ${order.verificationCode}`] : []),
        ...(cust.name ? [`الاسم: ${cust.name}`] : []),
        ...(cust.phone ? [`الموبايل: ${cust.phone}`] : []),
        ...(order && order.governorate ? [`المحافظة: ${getGovernorateLabel(order.governorate)}`] : []),
        ...(cust.address ? [`العنوان: ${cust.address}`] : []),
        `طريقة الدفع: ${translatePaymentMethod((order && order.paymentMethod) || "COD")}`,
        ...(order && order.paymentRef ? [`مرجع التحويل: ${order.paymentRef}`] : []),
        `المنتجات:`,
        ...((order && order.items) || []).map(it => `- ${it.title} (${it.color} / ${it.size}) ×${it.qty}`),
        `الإجمالي: ${formatPrice(order && order.total)}`
    ] : [
        `Hello ${storeName}, I confirm my order:`,
        `Order ID: #${(order && order.id) || ""}`,
        ...(order && order.verificationCode ? [`Verification Code: ${order.verificationCode}`] : []),
        ...(cust.name ? [`Name: ${cust.name}`] : []),
        ...(cust.phone ? [`Phone: ${cust.phone}`] : []),
        ...(order && order.governorate ? [`Governorate: ${getGovernorateLabel(order.governorate)}`] : []),
        ...(cust.address ? [`Address: ${cust.address}`] : []),
        `Payment Method: ${translatePaymentMethod((order && order.paymentMethod) || "COD")}`,
        ...(order && order.paymentRef ? [`Transfer Ref: ${order.paymentRef}`] : []),
        `Items:`,
        ...((order && order.items) || []).map(it => `- ${it.title} (${it.color} / ${it.size}) x${it.qty}`),
        `Total: ${formatPrice(order && order.total)}`
    ];
    const encoded = encodeURIComponent(lines.join("\n"));
    return storeWa ? `https://api.whatsapp.com/send?phone=${storeWa}&text=${encoded}` : `https://api.whatsapp.com/send?text=${encoded}`;
}

function buildCustomerWhatsAppUrl(order) {
    const custWa = formatWhatsAppNumber(order && order.customer && order.customer.phone);
    if (!custWa) return "";
    const normStatus = isFulfilledOrderStatus(order.status) ? "Delivered" : (order.status || "Pending");
    const cfg = getWhatsAppMessagesConfig();
    const template = (cfg[normStatus] && cfg[normStatus].trim()) || getDefaultWhatsAppMessage(normStatus);
    const msg = formatWhatsAppTemplate(template, order);
    return `https://api.whatsapp.com/send?phone=${custWa}&text=${encodeURIComponent(msg)}`;
}

const checkoutShippingForm = document.getElementById("checkout-shipping-form");
if (checkoutShippingForm) checkoutShippingForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (customerCart.length === 0) return;

    // 1. Validate stock availability BEFORE placing order
    const stockCheck = hasEnoughStockForItems(customerCart);
    if (!stockCheck.ok) {
        showToast(
            currentLanguage === "ar"
                ? `المخزون غير كافٍ للمنتج ${stockCheck.title} (${stockCheck.color}/${stockCheck.size}) — المتاح: ${stockCheck.avail}`
                : `Insufficient stock for ${stockCheck.title} (${stockCheck.color}/${stockCheck.size}) — Available: ${stockCheck.avail}`,
            "danger"
        );
        return;
    }

    // 2. Real Egyptian mobile verification
    const rawPhone = document.getElementById("checkout-phone").value.trim();
    const phoneRes = validateEgyptianMobile(rawPhone);
    if (db.settings.strictPhone !== false && !phoneRes.valid) {
        updateCheckoutPhoneFeedback();
        showToast(phoneRes.error, "danger");
        document.getElementById("checkout-phone").focus();
        return;
    }
    const finalPhone = phoneRes.valid ? phoneRes.normalized : rawPhone;

    const cfg = getDeliveryConfig();
    const name = document.getElementById("checkout-name").value.trim();
    const deliveryType = document.getElementById("checkout-delivery-type").value;
    const governorate = deliveryType === "Delivery" ? (document.getElementById("checkout-governorate")?.value || "Damietta") : "";
    const address = deliveryType === "Delivery" ? document.getElementById("checkout-address").value.trim() : "Store Pick Up";

    let customer = db.customers.find(c => c.phone === finalPhone);
    if (!customer) {
        customer = { id: `cust-${Date.now()}`, name, phone: finalPhone, address, ...(governorate ? { governorate } : {}) };
        db.customers.push(customer);
    } else {
        customer.name = name || customer.name;
        if (deliveryType === "Delivery" && address) customer.address = address;
        if (governorate) customer.governorate = governorate;
    }

    const subtotalRaw = customerCart.reduce((sum, item) => sum + (item.price * item.qty), 0);
    const couponDiscount = calculateCouponDiscount(subtotalRaw, appliedCheckoutCoupon);
    const freeDeliveryByCoupon = isCouponFreeDelivery(subtotalRaw, appliedCheckoutCoupon);
    const verificationCode = `VER-${Math.floor(1000 + Math.random() * 9000)}`;
    const selectedPayRadio = document.querySelector('input[name="checkout-payment-method"]:checked');
    const paymentMethod = selectedPayRadio ? selectedPayRadio.value : "COD";
    const fin = computeOrderFinancials(customerCart, deliveryType, couponDiscount, paymentMethod, governorate, freeDeliveryByCoupon);
    const paymentRefInput = document.getElementById("checkout-payment-ref");
    const paymentRef = (paymentMethod === "InstaPay" || paymentMethod === "VodafoneCash") && paymentRefInput
        ? paymentRefInput.value.trim()
        : "";

    const newOrder = {
        id: `ORD-${Math.floor(10000 + Math.random() * 90000)}`,
        date: new Date().toISOString(),
        customer: { ...customer },
        type: deliveryType,
        ...(governorate ? { governorate } : {}),
        paymentMethod,
        ...(paymentRef ? { paymentRef } : {}),
        couponCode: appliedCheckoutCoupon ? appliedCheckoutCoupon.code : "",
        items: customerCart.map(it => ({ ...it })),
        subtotal: fin.subtotal,
        discount: fin.discount,
        tax: fin.tax,
        deliveryFee: fin.deliveryFee,
        codFee: fin.codFee,
        total: fin.total,
        totalCost: fin.totalCost,
        verificationCode,
        phoneCarrier: phoneRes.valid ? phoneRes.carrier : "",
        phoneVerified: false,
        paid: false,
        returns: [],
        status: "Pending"
    };

    db.orders.unshift(newOrder);
    saveCustomerProfile({
        name,
        phone: finalPhone,
        address: deliveryType === "Delivery" ? address : ((loadSavedCustomerProfile() && loadSavedCustomerProfile().address) || ""),
        deliveryType,
        governorate: governorate || ((loadSavedCustomerProfile() && loadSavedCustomerProfile().governorate) || "Damietta"),
        paymentMethod
    });
    customerCart = [];
    appliedCheckoutCoupon = null;
    saveDatabase();
    if (document.body.dataset.adminOnly !== "true") {
        submitCustomerOrderToCloud(newOrder);
    }

    // Optional external OTP webhook trigger (HTTPS only)
    const webhookUrl = sanitizeHttpUrl(db.settings.otpWebhook || "", { requireHttps: true });
    if (webhookUrl && phoneRes.valid) {
        fetch(webhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderId: newOrder.id, phone: phoneRes.intl, code: verificationCode, total: newOrder.total })
        }).catch(() => { /* non-blocking */ });
    }

    document.getElementById("customer-checkout-modal").classList.remove("active");
    document.getElementById("checkout-shipping-form").reset();
    updateCheckoutPaymentUI();

    // Show Order Confirmation & WhatsApp Ownership Verification modal
    const payUrl = sanitizeHttpUrl(getPaymentRedirectUrl(paymentMethod, cfg));
    const payLinkBtn = document.getElementById("oc-payment-link-btn");
    if (payLinkBtn) {
        if (payUrl) {
            payLinkBtn.href = payUrl;
            payLinkBtn.style.display = "block";
            payLinkBtn.textContent = currentLanguage === "ar"
                ? `إتمام الدفع الآن (${translatePaymentMethod(paymentMethod)})`
                : `Complete Payment Now (${translatePaymentMethod(paymentMethod)})`;
        } else {
            payLinkBtn.href = "#";
            payLinkBtn.style.display = "none";
        }
    }

    if (db.settings.whatsappVerify !== false) {
        const sub = document.getElementById("oc-subtitle");
        const codeEl = document.getElementById("oc-ver-code");
        const waBtn = document.getElementById("confirm-whatsapp-btn");
        if (sub) {
            sub.textContent = currentLanguage === "ar"
                ? `رقم الطلب #${newOrder.id} — الإجمالي ${formatPrice(newOrder.total)}`
                : `Order #${newOrder.id} — Total ${formatPrice(newOrder.total)}`;
        }
        if (codeEl) codeEl.textContent = verificationCode;
        if (waBtn) waBtn.href = buildWhatsAppConfirmationUrl(newOrder);
        document.getElementById("order-confirm-modal").classList.add("active");
    } else {
        const customMsg = cfg.successMessage && cfg.successMessage.trim();
        const defaultMsg = currentLanguage === "ar"
            ? `تم تسجيل الطلب ${newOrder.id} بنجاح! في انتظار المراجعة.`
            : `Order ${newOrder.id} placed successfully! Awaiting approval.`;
        showToast(customMsg ? customMsg.replace("{id}", newOrder.id) : defaultMsg, "success");
    }

    if (payUrl && cfg.payAutoRedirect) {
        window.open(payUrl, "_blank", "noopener,noreferrer");
    }
});

// ---- ORDER TRACKING MODAL (CUSTOMER PORTAL) ----
function openTrackOrderModal() {
    const input = document.getElementById("track-order-input");
    const res = document.getElementById("track-order-results");
    if (input) input.value = "";
    if (res) res.innerHTML = "";
    document.getElementById("track-order-modal").classList.add("active");
    if (input) setTimeout(() => input.focus(), 50);
}

const trackHeaderBtn = document.getElementById("track-order-btn");
if (trackHeaderBtn) trackHeaderBtn.addEventListener("click", openTrackOrderModal);
const trackFooterLink = document.getElementById("footer-track-order-link");
if (trackFooterLink) trackFooterLink.addEventListener("click", (e) => { e.preventDefault(); openTrackOrderModal(); });

const trackForm = document.getElementById("track-order-form");
if (trackForm) {
    trackForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const q = normalizeDigits(document.getElementById("track-order-input").value).trim().replace(/^#/, "");
        const resEl = document.getElementById("track-order-results");
        if (!q || !resEl) return;

        resEl.innerHTML = `<p style="text-align:center; color:var(--text-muted); padding:1rem;">${currentLanguage === "ar" ? "جاري البحث..." : "Searching..."}</p>`;

        try {
            let matches = null;
            if (document.body.dataset.adminOnly !== "true") {
                matches = await trackCustomerOrderInCloud(q);
            }
            if (!Array.isArray(matches)) {
                const qLower = q.toLowerCase();
                matches = db.orders.filter(o =>
                    (o.id || "").toLowerCase().includes(qLower) ||
                    normalizeDigits(o.customer && o.customer.phone).includes(q)
                );
            }

            if (matches.length === 0) {
                resEl.innerHTML = `<p style="text-align:center; color:var(--text-muted); padding:1rem;">${currentLanguage === "ar" ? "لم يتم العثور على طلبات بهذا الرقم." : "No orders found matching this ID or phone."}</p>`;
                return;
            }

            const isAr = currentLanguage === "ar";
            const stages = ["Pending", "Accepted", "Prepared", "Delivered"];
            const stageNames = isAr
                ? { Pending: "قيد المراجعة", Accepted: "تم القبول", Prepared: "تم التجهيز", Delivered: "تم التوصيل" }
                : { Pending: "Pending", Accepted: "Accepted", Prepared: "Prepared", Delivered: "Delivered" };

            resEl.innerHTML = matches.slice(0, 5).map(o => {
                const orderId = o.id || o.order_id || "";
                const orderDate = o.date || o.created_at || "";
                const paymentMethod = o.paymentMethod || o.payment_method || "";
                const phoneVerified = o.phoneVerified !== undefined ? o.phoneVerified : Boolean(o.phone_verified);
                const itemsArr = Array.isArray(o.items) ? o.items : [];
                const normStatus = o.status === "Completed" ? "Delivered" : (o.status || "Pending");
                const currentIdx = stages.indexOf(normStatus);
                const stepsHtml = normStatus === "Cancelled"
                    ? `<div class="badge badge-cancelled" style="margin:0.6rem 0;">${isAr ? "تم إلغاء الطلب" : "Order Cancelled"}</div>`
                    : `<div class="track-steps">
                        ${stages.map((st, idx) => {
                            const cls = idx < currentIdx || (normStatus === "Delivered" && idx === 3) ? "done" : (idx === currentIdx ? "current" : "");
                            return `<div class="track-step ${cls}">${stageNames[st]}</div>`;
                        }).join("")}
                       </div>`;
                const itemsList = itemsArr.map(it => `${escapeHtml(it.title)} (${escapeHtml(it.color)}/${escapeHtml(it.size)}) ×${it.qty}`).join("، ");
                const dateText = orderDate ? new Date(orderDate).toLocaleDateString() : "";
                return `
                    <div class="track-card">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                            <strong>#${escapeHtml(orderId)}</strong>
                            <span style="font-size:0.8rem; color:var(--text-muted);">${escapeHtml(dateText)}</span>
                        </div>
                        ${stepsHtml}
                        <div style="font-size:0.82rem; color:var(--text-secondary); margin-bottom:0.35rem;">${itemsList}</div>
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                            <div style="font-weight:700; color:var(--primary); font-size:0.92rem;">${isAr ? "الإجمالي:" : "Total:"} ${formatPrice(o.total)}</div>
                            ${paymentMethod ? `<span style="font-size:0.78rem; color:var(--text-muted);">${escapeHtml(translatePaymentMethod(paymentMethod))}</span>` : ""}
                        </div>
                        ${normStatus !== "Cancelled" && !phoneVerified && normStatus === "Pending" ? `<a class="btn btn-primary btn-block" href="${buildWhatsAppConfirmationUrl({ ...o, id: orderId, paymentMethod, items: itemsArr })}" target="_blank" rel="noopener" style="background:#25D366; box-shadow:none; text-decoration:none; margin-top:0.65rem;">
                            ${isAr ? "إعادة تأكيد الطلب عبر واتساب" : "Confirm Order Again via WhatsApp"}
                        </a>` : ""}
                    </div>
                `;
            }).join("");
        } catch (err) {
            console.error("Track order error:", err);
            resEl.innerHTML = `<p style="text-align:center; color:var(--text-muted); padding:1rem;">${currentLanguage === "ar" ? "حدث خطأ أثناء عرض الطلب. حاول مرة أخرى." : "Error displaying order details. Please try again."}</p>`;
        }
    });
}

// 11. ADMIN DASHBOARD CONTROLLER (WITH NET PROFIT & COGS)
const DASHBOARD_TITLE_FIELDS = [
    { key: "title", inputId: "dash-title-input", targetId: "dash-main-title", i18nKey: "dash_overview" },
    { key: "revTitle", inputId: "dash-rev-title-input", targetId: "dash-card-rev-title", i18nKey: "metric_revenue" },
    { key: "profitTitle", inputId: "dash-profit-title-input", targetId: "dash-card-profit-title", i18nKey: "metric_profit" },
    { key: "prodTitle", inputId: "dash-prod-title-input", targetId: "dash-card-prod-title", i18nKey: "metric_products" },
    { key: "completedTitle", inputId: "dash-completed-title-input", targetId: "dash-card-completed-title", i18nKey: "metric_completed_orders" },
    { key: "chartTitle", inputId: "dash-chart-title-input", targetId: "dash-chart-title", i18nKey: "sales_trend_title" }
];

function getDashboardConfig() {
    const d = (db.settings && db.settings.dashboard) || {};
    return {
        period: d.period || "all",
        showRevenue: d.showRevenue !== undefined ? Boolean(d.showRevenue) : true,
        showProfit: d.showProfit !== undefined ? Boolean(d.showProfit) : true,
        showProducts: d.showProducts !== undefined ? Boolean(d.showProducts) : true,
        showCompletedOrders: d.showCompletedOrders !== undefined ? Boolean(d.showCompletedOrders) : true,
        showChart: d.showChart !== undefined ? Boolean(d.showChart) : true,
        chartDays: parseInt(d.chartDays, 10) || 7,
        title: d.title || "",
        revTitle: d.revTitle || "",
        profitTitle: d.profitTitle || "",
        prodTitle: d.prodTitle || "",
        completedTitle: d.completedTitle || "",
        chartTitle: d.chartTitle || ""
    };
}

function filterOrdersByPeriod(orders, period) {
    if (!period || period === "all") return orders;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (period === "today") return orders.filter(o => new Date(o.date).getTime() >= startOfToday);
    const days = period === "7d" ? 7 : 30;
    const cutoff = startOfToday - (days - 1) * 24 * 60 * 60 * 1000;
    return orders.filter(o => new Date(o.date).getTime() >= cutoff);
}

function applyDashboardConfig(cfg) {
    const setShow = (id, show, displayType = "block") => {
        const el = document.getElementById(id);
        if (el) el.style.display = show ? displayType : "none";
    };
    setShow("dash-card-revenue", cfg.showRevenue);
    setShow("dash-card-profit", cfg.showProfit);
    setShow("dash-card-products", cfg.showProducts);
    setShow("dash-card-completed-orders", cfg.showCompletedOrders);
    setShow("dash-metrics-grid", cfg.showRevenue || cfg.showProfit || cfg.showProducts || cfg.showCompletedOrders, "grid");
    setShow("dash-chart-card", cfg.showChart);

    const periodSel = document.getElementById("dash-period-select");
    if (periodSel) periodSel.value = cfg.period;

    DASHBOARD_TITLE_FIELDS.forEach(({ key, targetId, i18nKey }) => {
        const el = document.getElementById(targetId);
        if (!el) return;
        const custom = cfg[key] && cfg[key].trim();
        const def = (TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage][i18nKey]) || "";
        el.textContent = custom || def;
    });
}

function fillDashboardCustomizeInputs() {
    const cfg = getDashboardConfig();
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = v; };
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };

    setChk("dash-opt-revenue", cfg.showRevenue);
    setChk("dash-opt-profit", cfg.showProfit);
    setChk("dash-opt-products", cfg.showProducts);
    setChk("dash-opt-completed", cfg.showCompletedOrders);
    setChk("dash-opt-chart", cfg.showChart);
    setVal("dash-opt-chart-days", String(cfg.chartDays));
    setVal("dash-period-select", cfg.period);

    DASHBOARD_TITLE_FIELDS.forEach(({ key, inputId, i18nKey }) => {
        const custom = cfg[key] && cfg[key].trim();
        const def = (TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage][i18nKey]) || "";
        setVal(inputId, custom || def);
    });
}

const dashPeriodSelect = document.getElementById("dash-period-select");
if (dashPeriodSelect) {
    dashPeriodSelect.addEventListener("change", (e) => {
        db.settings = { ...db.settings, dashboard: { ...(db.settings.dashboard || {}), period: e.target.value } };
        saveDatabase();
    });
}

const toggleDashCustomBtn = document.getElementById("toggle-dash-customize-btn");
if (toggleDashCustomBtn) {
    toggleDashCustomBtn.addEventListener("click", () => {
        const panel = document.getElementById("dash-customize-panel");
        if (panel) panel.style.display = panel.style.display === "none" ? "block" : "none";
    });
}

const togglePayBreakdownBtn = document.getElementById("toggle-payment-breakdown-btn");
const hidePayBreakdownBtn = document.getElementById("hide-payment-breakdown-btn");
function setPaymentBreakdownVisible(visible) {
    const card = document.getElementById("dash-payment-breakdown-card");
    if (card) card.style.display = visible ? "block" : "none";
    if (togglePayBreakdownBtn) {
        togglePayBreakdownBtn.classList.toggle("btn-primary", visible);
        togglePayBreakdownBtn.classList.toggle("btn-secondary", !visible);
    }
}
if (togglePayBreakdownBtn) {
    togglePayBreakdownBtn.addEventListener("click", () => {
        const card = document.getElementById("dash-payment-breakdown-card");
        const isHidden = !card || card.style.display === "none";
        setPaymentBreakdownVisible(isHidden);
    });
}
if (hidePayBreakdownBtn) {
    hidePayBreakdownBtn.addEventListener("click", () => setPaymentBreakdownVisible(false));
}

const saveDashBtn = document.getElementById("save-dash-settings-btn");
if (saveDashBtn) {
    saveDashBtn.addEventListener("click", () => {
        const getChk = (id) => Boolean(document.getElementById(id)?.checked);
        const dashboard = {
            period: getDashboardConfig().period,
            showRevenue: getChk("dash-opt-revenue"),
            showProfit: getChk("dash-opt-profit"),
            showProducts: getChk("dash-opt-products"),
            showCompletedOrders: getChk("dash-opt-completed"),
            showChart: getChk("dash-opt-chart"),
            chartDays: parseInt(document.getElementById("dash-opt-chart-days")?.value, 10) || 7
        };
        DASHBOARD_TITLE_FIELDS.forEach(({ key, inputId, i18nKey }) => {
            const raw = (document.getElementById(inputId)?.value || "").trim();
            const def = (TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage][i18nKey]) || "";
            dashboard[key] = (!raw || raw === def) ? "" : raw;
        });
        db.settings = { ...db.settings, dashboard };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تم حفظ إعدادات لوحة القيادة بنجاح!" : "Dashboard settings saved!");
    });
}

const resetDashBtn = document.getElementById("reset-dash-settings-btn");
if (resetDashBtn) {
    resetDashBtn.addEventListener("click", () => {
        db.settings = { ...db.settings, dashboard: {} };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تمت استعادة الإعدادات الافتراضية" : "Dashboard reset to defaults.");
    });
}

function getOrderNetProfit(order) {
    const netSales = Math.max(0, (parseFloat(order.subtotal) || 0) - (parseFloat(order.discount) || 0));
    let cost = order.totalCost;
    if (cost === undefined || cost === null) {
        cost = (order.items || []).reduce((sum, it) => {
            const p = db.products.find(x => x.id === it.id);
            const c = it.cost !== undefined ? it.cost : (p ? p.cost : 0);
            return sum + ((parseFloat(c) || 0) * (parseInt(it.qty, 10) || 0));
        }, 0);
    }
    return netSales - cost;
}

function updateAdminDashboard() {
    const cfg = getDashboardConfig();
    applyDashboardConfig(cfg);

    const periodOrders = filterOrdersByPeriod(db.orders, cfg.period);
    const activeOrders = periodOrders.filter(o => o.status !== "Cancelled");
    const fulfilledOrders = activeOrders.filter(o => isFulfilledOrderStatus(o.status));
    const paidOrders = activeOrders.filter(o => isOrderPaid(o));

    const totalRev = paidOrders.reduce((sum, o) => sum + (parseFloat(o.total) || 0), 0);
    const totalNetSales = paidOrders.reduce((sum, o) => sum + Math.max(0, (parseFloat(o.subtotal) || 0) - (parseFloat(o.discount) || 0)), 0);
    const totalProfit = paidOrders.reduce((sum, o) => sum + getOrderNetProfit(o), 0);
    const marginPct = totalNetSales > 0 ? Math.round((totalProfit / totalNetSales) * 100) : 0;

    document.getElementById("dashboard-total-revenue").textContent = formatPrice(totalRev);
    const profitEl = document.getElementById("dashboard-total-profit");
    const marginEl = document.getElementById("dashboard-profit-margin");
    if (profitEl) profitEl.textContent = formatPrice(totalProfit);
    if (marginEl) {
        marginEl.textContent = currentLanguage === "ar" ? `هامش ربح ${marginPct}%` : `${marginPct}% profit margin`;
    }

    const completedOrdersEl = document.getElementById("dashboard-completed-orders");
    if (completedOrdersEl) completedOrdersEl.textContent = fulfilledOrders.length;

    const payBuckets = {
        cash: { total: 0, count: 0 },
        vodafone: { total: 0, count: 0 },
        instapay: { total: 0, count: 0 },
        card: { total: 0, count: 0 }
    };
    paidOrders.forEach(o => {
        const amt = parseFloat(o.total) || 0;
        const m = o.paymentMethod || "Cash";
        const key = m === "VodafoneCash" ? "vodafone"
            : (m === "InstaPay" ? "instapay"
            : (m === "Card" ? "card" : "cash"));
        payBuckets[key].total += amt;
        payBuckets[key].count += 1;
    });
    const isArDash = currentLanguage === "ar";
    [["cash", "cash"], ["vodafone", "vodafone"], ["instapay", "instapay"], ["card", "card"]].forEach(([key, suffix]) => {
        const totEl = document.getElementById(`pay-total-${suffix}`);
        const cntEl = document.getElementById(`pay-count-${suffix}`);
        if (totEl) totEl.textContent = formatPrice(payBuckets[key].total);
        if (cntEl) cntEl.textContent = isArDash ? `${payBuckets[key].count} طلب` : `${payBuckets[key].count} orders`;
    });

    const allPendingCount = db.orders.filter(o => o.status === "Pending").length;
    const pendingBadge = document.getElementById("pending-orders-badge");
    if (allPendingCount > 0) {
        pendingBadge.style.display = "inline-block";
        pendingBadge.textContent = allPendingCount;
    } else {
        pendingBadge.style.display = "none";
    }

    const activeProducts = db.products.length;
    const lowStockCount = db.products.filter(p => getTotalStock(p) === 0 || isProductLowStock(p)).length;
    document.getElementById("dashboard-active-products").textContent = activeProducts;
    document.getElementById("dashboard-low-stock").textContent = currentLanguage === "ar"
        ? `${lowStockCount} تنبيه نقص مخزون`
        : `${lowStockCount} low-stock alerts`;

    if (cfg.showChart) renderSalesTrendChart(cfg.chartDays);
}

function renderSalesTrendChart(daysCount = 7) {
    const svg = document.getElementById("sales-svg-chart");
    const labelsWrapper = document.getElementById("sales-chart-labels");
    const numDays = Math.max(2, parseInt(daysCount, 10) || 7);

    const dailySales = [];
    const now = new Date();
    for (let i = numDays - 1; i >= 0; i--) {
        const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        const dateStr = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        const totalAmount = db.orders
            .filter(o => isOrderPaid(o) && new Date(o.date).toDateString() === date.toDateString())
            .reduce((sum, o) => sum + o.total, 0);
        dailySales.push({ label: dateStr, amount: totalAmount });
    }

    const width = 600, height = 200, padding = 20;
    const maxAmt = Math.max(...dailySales.map(d => d.amount), 50);

    const points = dailySales.map((d, index) => {
        const x = padding + (index * (width - 2 * padding) / (dailySales.length - 1));
        const y = height - padding - (d.amount * (height - 2 * padding) / maxAmt);
        return { x, y, amount: d.amount, label: d.label };
    });

    let svgContent = `
        <defs>
            <linearGradient id="chart-gradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--primary)" stop-opacity="0.3" />
                <stop offset="100%" stop-color="var(--primary)" stop-opacity="0" />
            </linearGradient>
        </defs>
    `;
    for (let j = 0; j <= 3; j++) {
        const gridY = padding + (j * (height - 2 * padding) / 3);
        svgContent += `<line x1="${padding}" y1="${gridY}" x2="${width - padding}" y2="${gridY}" class="chart-grid" />`;
    }

    const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(" ");
    const areaPath = `${linePath} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;
    svgContent += `<path d="${areaPath}" class="chart-area" /><path d="${linePath}" class="chart-line" />`;

    points.forEach(p => {
        svgContent += `<circle cx="${p.x}" cy="${p.y}" class="chart-dot"><title>${escapeHtml(p.label)}: ${formatPrice(p.amount)}</title></circle>`;
    });
    svg.innerHTML = svgContent;

    const step = numDays > 16 ? 5 : (numDays > 10 ? 2 : 1);
    labelsWrapper.innerHTML = dailySales
        .filter((_, idx) => idx % step === 0 || idx === dailySales.length - 1)
        .map(d => `<span>${escapeHtml(d.label)}</span>`).join("");
}

// 12. ADMIN ORDER FULFILLMENT, PARTIAL RETURNS & EXCHANGES
let activeOrdersFilterStatus = "all";

document.querySelectorAll("#admin-orders .filter-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll("#admin-orders .filter-tab-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        activeOrdersFilterStatus = btn.dataset.status;
        renderAdminOrdersList();
    });
});

const clearOrdersBtn = document.getElementById("clear-all-orders-btn");
if (clearOrdersBtn) {
    clearOrdersBtn.addEventListener("click", () => {
        if (confirm(currentLanguage === "ar" ? "هل أنت متأكد من مسح جميع الطلبات المسجلة؟" : "Are you sure you want to delete all registered orders?")) {
            db.orders = [];
            saveDatabase();
            showToast(currentLanguage === "ar" ? "تم مسح جميع الطلبات بنجاح" : "All registered orders deleted successfully");
        }
    });
}

const ORDER_STAGES = ["Accepted", "Prepared", "Delivered"];
function isFulfilledOrderStatus(status) { return status === "Delivered" || status === "Completed"; }
function isOrderPaid(order) {
    if (!order || order.status === "Cancelled") return false;
    return order.paid !== undefined ? Boolean(order.paid) : isFulfilledOrderStatus(order.status);
}
function hasDeductedStockStatus(status) { return ["Accepted", "Prepared", "Delivered", "Completed"].includes(status); }

function getOrderBadgeClass(status) {
    if (status === "Accepted") return "badge-accepted";
    if (status === "Prepared") return "badge-prepared";
    if (isFulfilledOrderStatus(status)) return "badge-completed";
    if (status === "Cancelled") return "badge-cancelled";
    return "badge-pending";
}

function getOrderStatusLabel(status) {
    const isAr = currentLanguage === "ar";
    if (status === "Pending") return isAr ? "قيد المراجعة" : "Pending";
    if (status === "Accepted") return isAr ? "1. تم القبول" : "1. Accepted";
    if (status === "Prepared") return isAr ? "2. تم التجهيز" : "2. Prepared";
    if (isFulfilledOrderStatus(status)) return isAr ? "3. تم التوصيل" : "3. Delivered";
    if (status === "Cancelled") return isAr ? "ملغي" : "Cancelled";
    return status;
}

function translatePaymentMethod(method) {
    const isAr = currentLanguage === "ar";
    const map = {
        Cash: isAr ? "كاش" : "Cash",
        Card: isAr ? "فيزا / كارت" : "Visa / Card",
        InstaPay: isAr ? "إنستا باي" : "InstaPay",
        VodafoneCash: isAr ? "فودافون كاش" : "Vodafone Cash",
        COD: isAr ? "دفع عند الاستلام" : "COD"
    };
    return map[method] || method || "";
}

function renderOrderStageControls(order) {
    if (order.status === "Cancelled") return "";
    const normalized = order.status === "Completed" ? "Delivered" : order.status;
    const currentIdx = ORDER_STAGES.indexOf(normalized);
    const labels = currentLanguage === "ar"
        ? { Accepted: "اتقبل", Prepared: "اتجهز", Delivered: "تم التوصيل" }
        : { Accepted: "Accepted", Prepared: "Prepared", Delivered: "Delivered" };

    return `
        <div class="order-stages-bar">
            ${ORDER_STAGES.map((stage, idx) => {
                const isDone = currentIdx > idx || (normalized === "Delivered" && idx === 2);
                const isCurrent = currentIdx === idx && normalized !== "Delivered";
                const cls = isDone ? "done" : (isCurrent ? "current" : "");
                return `<button type="button" class="stage-step-btn ${cls}" onclick="setOrderStage('${order.id}', '${stage}')">${isDone ? "✓ " : `${idx + 1}. `}${labels[stage]}</button>`;
            }).join("")}
        </div>
    `;
}

window.setOrderStage = function(orderId, nextStage) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return;
    if (order.status === nextStage || (order.status === "Completed" && nextStage === "Delivered")) return;

    if (!hasDeductedStockStatus(order.status) && hasDeductedStockStatus(nextStage)) {
        const check = hasEnoughStockForItems(order.items);
        if (!check.ok) {
            showToast(currentLanguage === "ar" ? `المخزون غير كافٍ للمنتج ${check.title} (${check.color}/${check.size})!` : `Not enough stock for ${check.title} (${check.color}/${check.size})!`, "danger");
            return;
        }
        order.items.forEach(item => {
            const prod = db.products.find(p => p.id === item.id);
            if (prod) deductProductVariantStock(prod, item.color, item.size, item.qty);
        });
    }

    order.status = nextStage;
    saveDatabase();
    showToast(currentLanguage === "ar" ? `تم تحديث الطلب #${orderId} إلى: ${getOrderStatusLabel(nextStage)}` : `Order #${orderId} moved to ${getOrderStatusLabel(nextStage)}`);
};

window.toggleOrderPhoneVerified = function(orderId) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return;
    order.phoneVerified = !order.phoneVerified;
    saveDatabase();
};

window.toggleOrderPaid = function(orderId) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return;
    order.paid = !isOrderPaid(order);
    saveDatabase();
};

window.setOrderPaymentMethod = function(orderId, method) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return;
    order.paymentMethod = method;
    saveDatabase();
    showToast(currentLanguage === "ar"
        ? `تم تحديث طريقة الدفع للطلب #${orderId}: ${translatePaymentMethod(method)}`
        : `Order #${orderId} payment method set to ${translatePaymentMethod(method)}`);
};

function buildOrderActionButtons(o) {
    const isAr = currentLanguage === "ar";
    const returnBtn = hasDeductedStockStatus(o.status)
        ? `<button class="btn btn-secondary btn-icon-only" onclick="openReturnModal('${o.id}')" title="${isAr ? "مرتجع / استبدال" : "Return / Exchange"}">↩️</button>`
        : "";

    if (o.status === "Pending") {
        return `
            <div class="action-buttons-flex">
                <button class="btn btn-primary" onclick="setOrderStage('${o.id}', 'Accepted')">${isAr ? "قبول" : "Accept"}</button>
                <button class="btn btn-secondary btn-icon-only" onclick="openEditOrderModal('${o.id}')" title="${isAr ? "تعديل" : "Edit"}">📝</button>
                <button class="btn btn-danger" onclick="cancelWebOrder('${o.id}')">${isAr ? "إلغاء" : "Cancel"}</button>
                <button class="btn btn-danger btn-icon-only" onclick="deleteOrder('${o.id}')" title="${isAr ? "حذف" : "Delete"}">🗑️</button>
            </div>
        `;
    }
    if (o.status === "Accepted" || o.status === "Prepared") {
        const nextSt = o.status === "Accepted" ? "Prepared" : "Delivered";
        const nextLbl = o.status === "Accepted" ? (isAr ? "تجهيز" : "Prepare") : (isAr ? "توصيل" : "Deliver");
        return `
            <div class="action-buttons-flex">
                <button class="btn btn-primary" onclick="setOrderStage('${o.id}', '${nextSt}')">${nextLbl}</button>
                ${returnBtn}
                <button class="btn btn-secondary btn-icon-only" onclick="openEditOrderModal('${o.id}')" title="${isAr ? "تعديل" : "Edit"}">📝</button>
                <button class="btn btn-secondary btn-icon-only" onclick="viewPrintReceipt('${o.id}')" title="${isAr ? "فاتورة" : "Receipt"}">🧾</button>
                <button class="btn btn-danger" onclick="cancelWebOrder('${o.id}')">${isAr ? "إلغاء" : "Cancel"}</button>
                <button class="btn btn-danger btn-icon-only" onclick="deleteOrder('${o.id}')" title="${isAr ? "حذف" : "Delete"}">🗑️</button>
            </div>
        `;
    }
    if (isFulfilledOrderStatus(o.status)) {
        return `
            <div class="action-buttons-flex">
                <button class="btn btn-secondary" onclick="viewPrintReceipt('${o.id}')">${isAr ? "فاتورة" : "Receipt"}</button>
                ${returnBtn}
                <button class="btn btn-secondary btn-icon-only" onclick="openEditOrderModal('${o.id}')" title="${isAr ? "تعديل" : "Edit"}">📝</button>
                <button class="btn btn-danger" onclick="cancelWebOrder('${o.id}')">${isAr ? "إلغاء" : "Cancel"}</button>
                <button class="btn btn-danger btn-icon-only" onclick="deleteOrder('${o.id}')" title="${isAr ? "حذف" : "Delete"}">🗑️</button>
            </div>
        `;
    }
    return `
        <div class="action-buttons-flex">
            <button class="btn btn-danger btn-icon-only" onclick="deleteOrder('${o.id}')" title="${isAr ? "حذف" : "Delete"}">🗑️</button>
        </div>
    `;
}

function renderAdminOrdersList() {
    const tbody = document.getElementById("admin-orders-list");
    if (!tbody) return;
    const filtered = db.orders.filter(o => {
        if (activeOrdersFilterStatus === "all") return true;
        if (activeOrdersFilterStatus === "Delivered") return isFulfilledOrderStatus(o.status);
        return o.status === activeOrdersFilterStatus;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:var(--text-muted);">${currentLanguage === "ar" ? "لا توجد طلبات في هذا القسم." : `No orders found for status "${activeOrdersFilterStatus}".`}</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(o => {
        const dateStr = new Date(o.date).toLocaleString();
        const itemsDetail = (o.items || []).map(item =>
            `• ${escapeHtml(item.title)} (${escapeHtml(item.size)}/${escapeHtml(item.color)}) x${item.qty}`
        ).join("<br>");
        const custWaUrl = buildCustomerWhatsAppUrl(o);
        const waDirectLink = custWaUrl
            ? `<a href="${escapeHtml(custWaUrl)}" target="_blank" rel="noopener" class="stage-step-btn done" style="font-size:0.68rem; text-decoration:none;" title="WhatsApp">WhatsApp</a>`
            : "";
        const paid = isOrderPaid(o);
        const curPayMethod = o.paymentMethod || "Cash";
        const payMethodSelect = o.status !== "Cancelled"
            ? `<select onchange="setOrderPaymentMethod('${o.id}', this.value)" title="${currentLanguage === "ar" ? "طريقة الدفع" : "Payment Method"}" style="font-size:0.68rem; padding:0.18rem 0.35rem; border-radius:8px; border:1px solid var(--border-color); background:var(--bg-base); color:var(--text-primary); font-weight:600; cursor:pointer;">
                    ${["Cash", "VodafoneCash", "InstaPay", "Card", "COD"].map(m => `<option value="${m}" ${curPayMethod === m ? "selected" : ""}>${escapeHtml(translatePaymentMethod(m))}</option>`).join("")}
               </select>`
            : "";
        const paidBtn = o.status !== "Cancelled"
            ? `<button type="button" onclick="toggleOrderPaid('${o.id}')" class="stage-step-btn ${paid ? 'done' : ''}" style="font-size:0.68rem;">
                    ${paid ? (currentLanguage === "ar" ? "✓ مدفوع" : "✓ Paid") : (currentLanguage === "ar" ? "غير مدفوع" : "Unpaid")}
                </button>`
            : "";
        const verBadge = (o.verificationCode || waDirectLink || paidBtn)
            ? `<div style="margin-top:0.25rem; display:flex; align-items:center; gap:0.3rem; flex-wrap:wrap;">
                ${o.verificationCode ? `<code style="font-size:0.72rem; background:var(--bg-base); padding:0.1rem 0.35rem; border-radius:4px;">${escapeHtml(o.verificationCode)}</code>
                <button type="button" onclick="toggleOrderPhoneVerified('${o.id}')" class="stage-step-btn ${o.phoneVerified ? 'done' : ''}" style="font-size:0.68rem;">
                    ${o.phoneVerified ? (currentLanguage === "ar" ? "✓ رقم مؤكد" : "✓ Verified") : (currentLanguage === "ar" ? "تأكيد الرقم" : "Verify #")}
                </button>` : ""}
                ${waDirectLink}
                ${paidBtn}
                ${payMethodSelect}
               </div>`
            : "";
        const payTag = o.paymentMethod ? `<div style="font-size:0.74rem; color:var(--text-muted); margin-top:0.2rem;">${escapeHtml(translatePaymentMethod(o.paymentMethod))}${o.paymentRef ? ` · <span dir="ltr">${escapeHtml(o.paymentRef)}</span>` : ""}</div>` : "";
        const retTag = (o.returns && o.returns.length) ? `<div style="font-size:0.72rem; color:var(--warning); margin-top:0.2rem;">↩ ${o.returns.length} ${currentLanguage === "ar" ? "مرتجع/استبدال" : "return/exch"}</div>` : "";

        return `
            <tr>
                <td><strong>#${escapeHtml(o.id)}</strong>${retTag}</td>
                <td>${escapeHtml(dateStr)}</td>
                <td>
                    <strong>${escapeHtml(o.customer.name)}</strong><br>
                    <small style="color:var(--text-muted);">${escapeHtml(o.customer.phone)}${o.phoneCarrier ? ` · ${escapeHtml(o.phoneCarrier)}` : ""}</small><br>
                    <small style="color:var(--text-muted);">${escapeHtml(o.customer.address)}</small>
                    ${verBadge}
                </td>
                <td>
                    <span class="badge ${o.type === 'POS' ? 'badge-completed' : 'badge-pending'}">${escapeHtml(o.type)}</span>
                    ${payTag}
                </td>
                <td><div style="font-size:0.85rem;">${itemsDetail}</div></td>
                <td>
                    <strong>${formatPrice(o.total)}</strong>
                    ${o.couponCode ? `<div style="font-size:0.72rem; color:var(--success);">🏷 ${escapeHtml(o.couponCode)}</div>` : ""}
                </td>
                <td>
                    <span class="badge ${getOrderBadgeClass(o.status)}">${getOrderStatusLabel(o.status)}</span>
                    ${renderOrderStageControls(o)}
                </td>
                <td>${buildOrderActionButtons(o)}</td>
            </tr>
        `;
    }).join("");
}

window.cancelWebOrder = function(orderId) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order || order.status === "Cancelled") return;
    if (hasDeductedStockStatus(order.status)) {
        order.items.forEach(item => {
            const prod = db.products.find(p => p.id === item.id);
            if (prod) restoreProductVariantStock(prod, item.color, item.size, item.qty);
        });
    }
    order.status = "Cancelled";
    saveDatabase();
    showToast(currentLanguage === "ar" ? `تم إلغاء الطلب #${orderId} وإرجاع المخزون` : `Order ${orderId} cancelled & stock restored.`, "danger");
};

// FIXED BUG: deleteOrder now restores stock if the order had deducted stock!
window.deleteOrder = function(orderId) {
    if (!confirm(currentLanguage === "ar" ? "هل تريد مسح هذا الطلب نهائياً؟ (سيتم إرجاع المخزون إن كان مخصوماً)" : `Delete order #${orderId} permanently? (Deducted stock will be restored)`)) return;
    const order = db.orders.find(o => o.id === orderId);
    if (order && hasDeductedStockStatus(order.status)) {
        order.items.forEach(item => {
            const prod = db.products.find(p => p.id === item.id);
            if (prod) restoreProductVariantStock(prod, item.color, item.size, item.qty);
        });
    }
    db.orders = db.orders.filter(o => o.id !== orderId);
    saveDatabase();
    showToast(currentLanguage === "ar" ? `تم مسح الطلب #${orderId}` : `Order #${orderId} deleted.`, "danger");
};

// ---- PARTIAL RETURN / EXCHANGE MODAL ----
window.openReturnModal = function(orderId) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return;
    document.getElementById("return-order-id").value = order.id;
    const titleEl = document.getElementById("return-modal-title");
    if (titleEl) titleEl.textContent = currentLanguage === "ar" ? `مرتجع / استبدال للطلب #${order.id}` : `Return / Exchange — Order #${order.id}`;

    const container = document.getElementById("return-items-container");
    const isAr = currentLanguage === "ar";
    container.innerHTML = order.items.map((item, idx) => {
        const prod = db.products.find(p => p.id === item.id);
        const sizes = (prod && prod.sizes) ? prod.sizes : [item.size];
        const colors = (prod && prod.colors) ? prod.colors : [item.color];
        const sizeOpts = sizes.map(s => `<option value="${escapeHtml(s)}" ${s === item.size ? "selected" : ""}>${escapeHtml(s)}</option>`).join("");
        const colorOpts = colors.map(c => `<option value="${escapeHtml(c)}" ${c === item.color ? "selected" : ""}>${escapeHtml(c)}</option>`).join("");
        return `
            <div class="return-item-row" data-idx="${idx}" style="background:var(--bg-base); border:1px solid var(--border-color); border-radius:12px; padding:0.85rem;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
                    <strong>${escapeHtml(item.title)}</strong>
                    <span style="font-size:0.8rem; color:var(--text-muted);">${escapeHtml(item.color)} / ${escapeHtml(item.size)} · ×${item.qty}</span>
                </div>
                <div class="form-row" style="flex-wrap:wrap; gap:0.6rem;">
                    <div class="form-group col" style="margin-bottom:0; min-width:110px;">
                        <label style="font-size:0.75rem;">${isAr ? "كمية المرتجع" : "Return Qty"}</label>
                        <input type="number" class="ret-qty-input" min="0" max="${item.qty}" value="0" style="padding:0.4rem 0.6rem;">
                    </div>
                    <div class="form-group col" style="margin-bottom:0; min-width:110px;">
                        <label style="font-size:0.75rem;">${isAr ? "استبدال المقاس" : "Exchange Size"}</label>
                        <select class="ret-size-select" style="padding:0.4rem 0.6rem;">${sizeOpts}</select>
                    </div>
                    <div class="form-group col" style="margin-bottom:0; min-width:120px;">
                        <label style="font-size:0.75rem;">${isAr ? "استبدال اللون" : "Exchange Color"}</label>
                        <select class="ret-color-select" style="padding:0.4rem 0.6rem;">${colorOpts}</select>
                    </div>
                </div>
            </div>
        `;
    }).join("");

    document.getElementById("return-exchange-modal").classList.add("active");
};

const processReturnBtn = document.getElementById("process-return-btn");
if (processReturnBtn) {
    processReturnBtn.addEventListener("click", () => {
        const orderId = document.getElementById("return-order-id").value;
        const order = db.orders.find(o => o.id === orderId);
        if (!order) return;

        const rows = document.querySelectorAll("#return-items-container .return-item-row");
        const updatedItems = [];
        const logEntries = [];

        // Validate exchanges first
        for (const row of rows) {
            const idx = parseInt(row.dataset.idx, 10);
            const item = order.items[idx];
            const retQty = Math.min(item.qty, Math.max(0, parseInt(row.querySelector(".ret-qty-input").value, 10) || 0));
            const newSize = row.querySelector(".ret-size-select").value;
            const newColor = row.querySelector(".ret-color-select").value;
            const keepQty = item.qty - retQty;

            if (keepQty > 0 && (newSize !== item.size || newColor !== item.color)) {
                const prod = db.products.find(p => p.id === item.id);
                const avail = prod ? getVariantStock(prod, newColor, newSize) : 0;
                if (!prod || avail < keepQty) {
                    showToast(currentLanguage === "ar" ? `المخزون غير كافٍ للاستبدال إلى (${newColor}/${newSize})` : `Not enough stock to exchange to ${newColor}/${newSize}`, "danger");
                    return;
                }
            }
        }

        // Apply returns & exchanges
        rows.forEach(row => {
            const idx = parseInt(row.dataset.idx, 10);
            const item = order.items[idx];
            const retQty = Math.min(item.qty, Math.max(0, parseInt(row.querySelector(".ret-qty-input").value, 10) || 0));
            const newSize = row.querySelector(".ret-size-select").value;
            const newColor = row.querySelector(".ret-color-select").value;
            const keepQty = item.qty - retQty;
            const prod = db.products.find(p => p.id === item.id);

            if (retQty > 0) {
                if (prod) restoreProductVariantStock(prod, item.color, item.size, retQty);
                logEntries.push(`Returned ${retQty}x ${item.title} (${item.color}/${item.size})`);
            }
            if (keepQty > 0) {
                if (newSize !== item.size || newColor !== item.color) {
                    if (prod) {
                        restoreProductVariantStock(prod, item.color, item.size, keepQty);
                        deductProductVariantStock(prod, newColor, newSize, keepQty);
                    }
                    logEntries.push(`Exchanged ${keepQty}x ${item.title}: ${item.color}/${item.size} -> ${newColor}/${newSize}`);
                    updatedItems.push({ ...item, qty: keepQty, size: newSize, color: newColor });
                } else {
                    updatedItems.push({ ...item, qty: keepQty });
                }
            }
        });

        if (logEntries.length === 0) {
            showToast(currentLanguage === "ar" ? "لم يتم إجراء أي تغيير" : "No changes selected.", "danger");
            return;
        }

        order.returns = [...(order.returns || []), { date: new Date().toISOString(), notes: logEntries }];
        order.items = updatedItems;

        if (order.items.length === 0) {
            order.subtotal = 0;
            order.tax = 0;
            order.total = 0;
            order.totalCost = 0;
            order.status = "Cancelled";
        } else {
            const fin = computeOrderFinancials(order.items, order.type, order.discount || 0);
            order.subtotal = fin.subtotal;
            order.tax = fin.tax;
            order.total = fin.taxable + fin.tax + (order.deliveryFee || 0) + (order.codFee || 0);
            order.totalCost = fin.totalCost;
        }

        saveDatabase();
        document.getElementById("return-exchange-modal").classList.remove("active");
        showToast(currentLanguage === "ar" ? "تم تنفيذ المرتجع/الاستبدال وتحديث المخزون والحسابات!" : "Return/Exchange applied and inventory updated!");
    });
}

// ---- Order Editor Modal ----
let editingOrderItemsDraft = [];

window.openEditOrderModal = function(orderId) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return;

    document.getElementById("edit-order-id").value = order.id;
    document.getElementById("order-edit-modal-title").textContent = currentLanguage === "ar" ? `تعديل الطلب #${order.id}` : `Edit Order #${order.id}`;
    document.getElementById("edit-order-cust-name").value = order.customer.name || "";
    document.getElementById("edit-order-cust-phone").value = order.customer.phone || "";
    document.getElementById("edit-order-cust-address").value = order.customer.address || "";
    document.getElementById("edit-order-type").value = order.type || "Delivery";
    document.getElementById("edit-order-delivery").value = order.deliveryFee || 0;
    document.getElementById("edit-order-discount").value = order.discount || 0;

    editingOrderItemsDraft = order.items.map(it => ({ ...it }));
    renderEditOrderItems();
    updateEditOrderTotalPreview();
    document.getElementById("order-edit-modal").classList.add("active");
};

function renderEditOrderItems() {
    const container = document.getElementById("edit-order-items-container");
    if (!container) return;
    if (editingOrderItemsDraft.length === 0) {
        container.innerHTML = `<p style="font-size:0.85rem; color:var(--danger);">${currentLanguage === "ar" ? "لا توجد منتجات في الطلب!" : "No items in this order!"}</p>`;
        return;
    }

    container.innerHTML = editingOrderItemsDraft.map((item, idx) => {
        const prod = db.products.find(p => p.id === item.id);
        const sizes = (prod && prod.sizes && prod.sizes.length) ? prod.sizes : [item.size];
        const colors = (prod && prod.colors && prod.colors.length) ? prod.colors : [item.color];
        const sizeOpts = sizes.map(s => `<option value="${escapeHtml(s)}" ${s === item.size ? "selected" : ""}>${escapeHtml(s)}</option>`).join("");
        const colorOpts = colors.map(c => `<option value="${escapeHtml(c)}" ${c === item.color ? "selected" : ""}>${escapeHtml(c)}</option>`).join("");

        return `
            <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap; background:var(--bg-surface); padding:0.6rem 0.75rem; border-radius:8px; border:1px solid var(--border-color);">
                <div style="flex:1; min-width:140px;">
                    <strong style="font-size:0.85rem;">${escapeHtml(item.title)}</strong>
                    <div style="font-size:0.75rem; color:var(--text-muted);">${formatPrice(item.price)}</div>
                </div>
                <select onchange="updateEditOrderItem(${idx}, 'size', this.value)" style="width:auto; padding:0.35rem 0.5rem; font-size:0.82rem;">${sizeOpts}</select>
                <select onchange="updateEditOrderItem(${idx}, 'color', this.value)" style="width:auto; padding:0.35rem 0.5rem; font-size:0.82rem;">${colorOpts}</select>
                <input type="number" min="1" value="${item.qty}" oninput="updateEditOrderItem(${idx}, 'qty', this.value)" style="width:70px; padding:0.35rem 0.5rem; font-size:0.85rem;">
                <button type="button" class="btn btn-danger btn-icon-only" onclick="removeEditOrderItem(${idx})" title="Remove Item">&times;</button>
            </div>
        `;
    }).join("");
}

window.updateEditOrderItem = function(idx, field, value) {
    if (!editingOrderItemsDraft[idx]) return;
    editingOrderItemsDraft[idx][field] = field === "qty" ? Math.max(1, parseInt(value, 10) || 1) : value;
    updateEditOrderTotalPreview();
};

window.removeEditOrderItem = function(idx) {
    editingOrderItemsDraft.splice(idx, 1);
    renderEditOrderItems();
    updateEditOrderTotalPreview();
};

function updateEditOrderTotalPreview() {
    const subtotal = editingOrderItemsDraft.reduce((s, it) => s + (it.price * it.qty), 0);
    const deliveryFee = Math.max(0, parseFloat(document.getElementById("edit-order-delivery")?.value) || 0);
    const discount = Math.max(0, parseFloat(document.getElementById("edit-order-discount")?.value) || 0);
    const taxRate = Math.max(0, parseFloat(db.settings && db.settings.taxRate) || 0);
    const tax = Math.max(0, subtotal - discount) * (taxRate / 100);
    const total = Math.max(0, subtotal - discount) + tax + deliveryFee;
    const el = document.getElementById("edit-order-total-preview");
    if (el) el.textContent = formatPrice(total);
}

["edit-order-delivery", "edit-order-discount"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", updateEditOrderTotalPreview);
});

const orderEditorForm = document.getElementById("order-editor-form");
if (orderEditorForm) {
    orderEditorForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const orderId = document.getElementById("edit-order-id").value;
        const order = db.orders.find(o => o.id === orderId);
        if (!order) return;

        if (editingOrderItemsDraft.length === 0) {
            showToast(currentLanguage === "ar" ? "يجب أن يحتوي الطلب على منتج واحد على الأقل!" : "Order must have at least one item!", "danger");
            return;
        }

        if (hasDeductedStockStatus(order.status)) {
            const oldByVar = {};
            order.items.forEach(it => {
                const k = `${it.id}::${it.color}::${it.size}`;
                oldByVar[k] = (oldByVar[k] || 0) + it.qty;
            });
            const newByVar = {};
            editingOrderItemsDraft.forEach(it => {
                const k = `${it.id}::${it.color}::${it.size}`;
                newByVar[k] = { id: it.id, color: it.color, size: it.size, title: it.title, qty: ((newByVar[k] && newByVar[k].qty) || 0) + it.qty };
            });
            for (const [k, req] of Object.entries(newByVar)) {
                const delta = req.qty - (oldByVar[k] || 0);
                if (delta > 0) {
                    const prod = db.products.find(p => p.id === req.id);
                    const avail = prod ? getVariantStock(prod, req.color, req.size) : 0;
                    if (!prod || avail < delta) {
                        showToast(currentLanguage === "ar" ? `المخزون غير كافٍ للمنتج ${req.title} (${req.color}/${req.size})!` : `Insufficient stock for ${req.title} (${req.color}/${req.size})!`, "danger");
                        return;
                    }
                }
            }
            order.items.forEach(it => {
                const prod = db.products.find(p => p.id === it.id);
                if (prod) restoreProductVariantStock(prod, it.color, it.size, it.qty);
            });
            editingOrderItemsDraft.forEach(it => {
                const prod = db.products.find(p => p.id === it.id);
                if (prod) deductProductVariantStock(prod, it.color, it.size, it.qty);
            });
        }

        const deliveryFee = Math.max(0, parseFloat(document.getElementById("edit-order-delivery").value) || 0);
        const discount = Math.max(0, parseFloat(document.getElementById("edit-order-discount").value) || 0);
        const fin = computeOrderFinancials(editingOrderItemsDraft, "POS", discount);

        order.customer = {
            ...order.customer,
            name: document.getElementById("edit-order-cust-name").value.trim(),
            phone: document.getElementById("edit-order-cust-phone").value.trim(),
            address: document.getElementById("edit-order-cust-address").value.trim()
        };
        order.type = document.getElementById("edit-order-type").value;
        order.items = editingOrderItemsDraft.map(it => ({ ...it }));
        order.subtotal = fin.subtotal;
        order.discount = fin.discount;
        order.tax = fin.tax;
        order.deliveryFee = deliveryFee;
        order.total = fin.taxable + fin.tax + deliveryFee + (order.codFee || 0);
        order.totalCost = fin.totalCost;

        saveDatabase();
        document.getElementById("order-edit-modal").classList.remove("active");
        showToast(currentLanguage === "ar" ? `تم تحديث الطلب #${order.id} بنجاح` : `Order #${order.id} updated.`);
    });
}

// 13. ADMIN POS (POINT OF SALE) WITH BARCODE/SKU SCAN & PAYMENT METHODS
let posSearchTerm = "";
let posCategoryFilter = "all";

const posSearchInput = document.getElementById("pos-search-input");
if (posSearchInput) {
    posSearchInput.addEventListener("input", (e) => {
        posSearchTerm = e.target.value.toLowerCase().trim();
        renderPOSProducts();
    });
    // Instant Barcode / SKU scanner support (press Enter)
    posSearchInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            const code = posSearchInput.value.trim().toLowerCase();
            if (!code) return;
            const exactMatch = db.products.find(p => (p.sku || "").toLowerCase() === code);
            if (exactMatch) {
                if (getTotalStock(exactMatch) > 0) {
                    addPOSCartItem(exactMatch.id);
                    posSearchInput.value = "";
                    posSearchTerm = "";
                    renderPOSProducts();
                    showToast(currentLanguage === "ar" ? `تمت إضافة ${exactMatch.title} بالباركود` : `Scanned & added: ${exactMatch.title}`);
                } else {
                    showToast(currentLanguage === "ar" ? "هذا المنتج نفد من المخزون!" : "Item is out of stock!", "danger");
                }
            }
        }
    });
}

document.getElementById("pos-category-filter")?.addEventListener("change", (e) => {
    posCategoryFilter = e.target.value;
    renderPOSProducts();
});

function renderPOSProducts() {
    const select = document.getElementById("pos-category-filter");
    const categories = ["all", ...new Set(db.products.map(p => (p.category || "").trim()).filter(Boolean))];
    const selectedVal = posCategoryFilter;
    select.innerHTML = categories.map(cat => `<option value="${escapeHtml(cat)}" ${cat === selectedVal ? 'selected' : ''}>${escapeHtml(translateCategory(cat))}</option>`).join("");

    const grid = document.getElementById("pos-products-grid");
    const filtered = db.products.filter(p => {
        if (posCategoryFilter !== "all" && p.category !== posCategoryFilter) return false;
        if (posSearchTerm) {
            return (p.title || "").toLowerCase().includes(posSearchTerm) || (p.sku || "").toLowerCase().includes(posSearchTerm);
        }
        return true;
    });

    if (filtered.length === 0) {
        grid.innerHTML = `<div style="grid-column:1/-1; color:var(--text-muted); padding:3rem; text-align:center;">${currentLanguage === "ar" ? "لا توجد منتجات." : "No items found."}</div>`;
        return;
    }

    grid.innerHTML = filtered.map(p => {
        const totalStock = getTotalStock(p);
        const isOut = totalStock === 0;
        const preset = getProductGradientPreset(p);
        const thumbImg = getColorImgs(p, getDefaultColor(p))[0] || p.imageUrl || "";
        return `
            <div class="pos-product-card" onclick="${isOut ? '' : `addPOSCartItem('${p.id}')`}">
                ${isOut ? `<span class="pos-product-badge">${currentLanguage === "ar" ? "نفد" : "Out"}</span>` : ''}
                <div class="pos-product-img">
                    ${thumbImg ?
                        `<img src="${escapeHtml(thumbImg)}" alt="${escapeHtml(p.title)}" style="width:100%; height:100%; object-fit:cover;">` :
                        `<div class="product-abstract-img" style="width:100%; height:100%; font-size:0.75rem; --bg-grad-start: ${preset.start}; --bg-grad-end: ${preset.end};"><span>${escapeHtml(p.sku)}</span></div>`
                    }
                </div>
                <div class="pos-product-title">${escapeHtml(p.title)}</div>
                <div class="pos-product-price">${formatPrice(p.price)}</div>
                <div class="pos-product-stock">${currentLanguage === "ar" ? "المخزون:" : "Stock:"} ${totalStock}</div>
            </div>
        `;
    }).join("");
}

window.addPOSCartItem = function(productId) {
    const product = db.products.find(p => p.id === productId);
    if (!product || getTotalStock(product) === 0) return;

    // Pick first (color, size) combination that has stock
    let chosenColor = getDefaultColor(product) || product.colors[0];
    let chosenSize = product.sizes.find(s => getVariantStock(product, chosenColor, s) > 0);
    if (!chosenSize) {
        outer: for (const c of product.colors) {
            for (const s of product.sizes) {
                if (getVariantStock(product, c, s) > 0) { chosenColor = c; chosenSize = s; break outer; }
            }
        }
    }
    if (!chosenSize) return;

    const avail = getVariantStock(product, chosenColor, chosenSize);
    if (getCartQtyForVariant(posCart, productId, chosenColor, chosenSize) >= avail) {
        showToast(currentLanguage === "ar" ? `وصلت للحد الأقصى لـ (${chosenColor}/${chosenSize})` : `Stock limit reached for ${chosenColor}/${chosenSize}.`, "danger");
        return;
    }

    const existing = posCart.find(item => item.id === productId && item.size === chosenSize && item.color === chosenColor);
    if (existing) {
        existing.qty++;
    } else {
        posCart.push({
            id: product.id,
            title: product.title,
            cost: parseFloat(product.cost) || 0,
            price: parseFloat(product.price) || 0,
            qty: 1,
            size: chosenSize,
            color: chosenColor,
            availableSizes: product.sizes,
            availableColors: product.colors
        });
    }
    updatePOSCartUI();
};

function updatePOSCartUI() {
    const container = document.getElementById("pos-cart-items-container");
    container.innerHTML = posCart.map((item, idx) => {
        const sizeOptions = item.availableSizes.map(s => `<option value="${escapeHtml(s)}" ${s === item.size ? 'selected' : ''}>${escapeHtml(s)}</option>`).join("");
        const colorOptions = item.availableColors.map(c => `<option value="${escapeHtml(c)}" ${c === item.color ? 'selected' : ''}>${escapeHtml(c)}</option>`).join("");
        return `
            <div class="cart-item" style="padding:0.6rem;">
                <button class="cart-item-remove-btn" onclick="removePOSCartItem(${idx})">&times;</button>
                <div class="cart-item-details" style="gap:0.3rem;">
                    <div class="cart-item-title" style="font-size:0.85rem; padding-right:1rem;">${escapeHtml(item.title)}</div>
                    <div style="display:flex; gap:0.4rem; margin-top:0.2rem;">
                        <select style="padding:0.2rem 0.4rem; font-size:0.75rem;" onchange="changePOSCartSize(${idx}, this.value)">${sizeOptions}</select>
                        <select style="padding:0.2rem 0.4rem; font-size:0.75rem;" onchange="changePOSCartColor(${idx}, this.value)">${colorOptions}</select>
                    </div>
                    <div class="cart-item-bottom" style="margin-top:0.2rem;">
                        <div class="qty-controller">
                            <button class="qty-btn" style="width:22px; height:22px;" onclick="adjustPOSCartQty(${idx}, -1)">-</button>
                            <span class="qty-val" style="width:24px;">${item.qty}</span>
                            <button class="qty-btn" style="width:22px; height:22px;" onclick="adjustPOSCartQty(${idx}, 1)">+</button>
                        </div>
                        <div style="font-weight:700; font-size:0.9rem; color:var(--primary);">${formatPrice(item.price * item.qty)}</div>
                    </div>
                </div>
            </div>
        `;
    }).join("");

    const discount = parseFloat(document.getElementById("pos-discount").value) || 0;
    const fin = computeOrderFinancials(posCart, "POS", discount);
    document.getElementById("pos-subtotal").textContent = formatPrice(fin.subtotal);
    document.getElementById("pos-total").textContent = formatPrice(fin.total);
}

window.adjustPOSCartQty = function(idx, offset) {
    const item = posCart[idx];
    const product = db.products.find(p => p.id === item.id);
    const avail = product ? getVariantStock(product, item.color, item.size) : 0;
    if (offset > 0 && product && getCartQtyForVariant(posCart, item.id, item.color, item.size) >= avail) {
        showToast(currentLanguage === "ar" ? `المتوفر من (${item.color}/${item.size}) هو ${avail} فقط.` : `Stock limit reached for ${item.color}/${item.size} (${avail}).`, "danger");
        return;
    }
    item.qty += offset;
    if (item.qty <= 0) posCart.splice(idx, 1);
    updatePOSCartUI();
};

window.removePOSCartItem = function(idx) {
    posCart.splice(idx, 1);
    updatePOSCartUI();
};

window.changePOSCartSize = function(idx, size) {
    const item = posCart[idx];
    const product = db.products.find(p => p.id === item.id);
    const avail = product ? getVariantStock(product, item.color, size) : 0;
    const otherQty = posCart.reduce((sum, it, i) => (i !== idx && it.id === item.id && it.color === item.color && it.size === size ? sum + it.qty : sum), 0);
    const maxForLine = Math.max(0, avail - otherQty);
    if (maxForLine === 0) {
        showToast(currentLanguage === "ar" ? `(${item.color}/${size}) غير متوفر في المخزون!` : `${item.color}/${size} is out of stock!`, "danger");
        updatePOSCartUI();
        return;
    }
    item.size = size;
    if (item.qty > maxForLine) item.qty = maxForLine;
    updatePOSCartUI();
};

window.changePOSCartColor = function(idx, color) {
    const item = posCart[idx];
    const product = db.products.find(p => p.id === item.id);
    const avail = product ? getVariantStock(product, color, item.size) : 0;
    const otherQty = posCart.reduce((sum, it, i) => (i !== idx && it.id === item.id && it.color === color && it.size === item.size ? sum + it.qty : sum), 0);
    const maxForLine = Math.max(0, avail - otherQty);
    if (maxForLine === 0) {
        showToast(currentLanguage === "ar" ? `(${color}/${item.size}) غير متوفر في المخزون!` : `${color}/${item.size} is out of stock!`, "danger");
        updatePOSCartUI();
        return;
    }
    item.color = color;
    if (item.qty > maxForLine) item.qty = maxForLine;
    updatePOSCartUI();
};

document.getElementById("pos-discount")?.addEventListener("input", updatePOSCartUI);
document.getElementById("pos-clear-btn")?.addEventListener("click", () => {
    posCart = [];
    document.getElementById("pos-discount").value = 0;
    updatePOSCartUI();
});

function populatePOSCustomers() {
    const select = document.getElementById("pos-customer-select");
    const prev = select.value;
    select.innerHTML = db.customers.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${escapeHtml(c.phone)})</option>`).join("");
    if (prev && db.customers.some(c => c.id === prev)) select.value = prev;
}

document.getElementById("pos-new-customer-btn")?.addEventListener("click", () => openCustomerModal(null));

document.getElementById("pos-checkout-btn")?.addEventListener("click", () => {
    if (posCart.length === 0) {
        showToast(currentLanguage === "ar" ? "السلة فارغة!" : "Cart is empty!", "danger");
        return;
    }
    const check = hasEnoughStockForItems(posCart);
    if (!check.ok) {
        showToast(currentLanguage === "ar" ? `المنتج ${check.title} (${check.color}/${check.size}) مخزونه غير كافٍ!` : `Item ${check.title} (${check.color}/${check.size}) has insufficient stock!`, "danger");
        return;
    }

    posCart.forEach(item => {
        const prod = db.products.find(p => p.id === item.id);
        if (prod) deductProductVariantStock(prod, item.color, item.size, item.qty);
    });

    const custId = document.getElementById("pos-customer-select").value;
    const customer = db.customers.find(c => c.id === custId) || { ...DEFAULT_WALK_IN_CUSTOMER };
    const discount = parseFloat(document.getElementById("pos-discount").value) || 0;
    const paymentMethod = document.getElementById("pos-payment-method")?.value || "Cash";
    const fin = computeOrderFinancials(posCart, "POS", discount);

    const newOrder = {
        id: `ORD-${Math.floor(10000 + Math.random() * 90000)}`,
        date: new Date().toISOString(),
        customer: { ...customer },
        type: "POS",
        paymentMethod,
        items: posCart.map(it => ({ ...it })),
        subtotal: fin.subtotal,
        discount: fin.discount,
        tax: fin.tax,
        deliveryFee: 0,
        total: fin.total,
        totalCost: fin.totalCost,
        paid: true,
        returns: [],
        status: "Completed"
    };

    db.orders.unshift(newOrder);
    posCart = [];
    document.getElementById("pos-discount").value = 0;
    saveDatabase();

    viewPrintReceipt(newOrder.id);
    showToast(currentLanguage === "ar" ? "تم إتمام البيع بنجاح!" : "POS Sale checkout completed!");
});

// 14. RECEIPT VIEWER AND PRINT CONTROLLER
window.viewPrintReceipt = function(orderId) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return;

    applyReceiptSettings();
    const cfg = getReceiptConfig();

    document.getElementById("receipt-order-id").textContent = `#${order.id}`;
    document.getElementById("receipt-date").textContent = new Date(order.date).toLocaleString();
    document.getElementById("receipt-customer-name").textContent = order.customer.name;

    const payRow = document.getElementById("receipt-meta-payment-row");
    const payVal = document.getElementById("receipt-payment-method");
    if (payRow && payVal) {
        if (order.paymentMethod) {
            payRow.style.display = "block";
            payVal.textContent = translatePaymentMethod(order.paymentMethod);
        } else {
            payRow.style.display = "none";
        }
    }

    const tbody = document.getElementById("receipt-items-tbody");
    tbody.innerHTML = order.items.map(item => `
        <tr>
            <td>
                ${escapeHtml(item.title)}${cfg.showVariants ? `<br><small style="color:#555;">Size: ${escapeHtml(item.size)} / Color: ${escapeHtml(item.color)}</small>` : ""}
            </td>
            <td>${item.qty}</td>
            <td>${formatPrice(item.price)}</td>
            <td>${formatPrice(item.price * item.qty)}</td>
        </tr>
    `).join("");

    document.getElementById("receipt-subtotal").textContent = formatPrice(order.subtotal);
    const discLine = document.getElementById("receipt-discount-line");
    if (order.discount > 0) {
        discLine.style.display = "flex";
        document.getElementById("receipt-discount").textContent = `-${formatPrice(order.discount)}`;
    } else {
        discLine.style.display = "none";
    }

    const taxLine = document.getElementById("receipt-tax-line");
    if (taxLine) taxLine.style.display = (cfg.showTax && order.tax > 0) ? "flex" : "none";
    document.getElementById("receipt-tax").textContent = formatPrice(order.tax);

    const delLine = document.getElementById("receipt-delivery-line");
    if (order.deliveryFee > 0) {
        delLine.style.display = "flex";
        document.getElementById("receipt-delivery").textContent = formatPrice(order.deliveryFee);
    } else {
        delLine.style.display = "none";
    }

    const codLine = document.getElementById("receipt-cod-line");
    if (codLine) {
        if (order.codFee > 0) {
            codLine.style.display = "flex";
            document.getElementById("receipt-cod").textContent = formatPrice(order.codFee);
        } else {
            codLine.style.display = "none";
        }
    }

    document.getElementById("receipt-grand-total").textContent = formatPrice(order.total);
    document.getElementById("receipt-modal").classList.add("active");
};

document.getElementById("print-receipt-btn")?.addEventListener("click", () => window.print());

// 15. INVENTORY MANAGEMENT CONTROLLER (COLOR x SIZE MATRIX + OLD PRICE)
function renderInventoryList() {
    const tbody = document.getElementById("admin-inventory-list");
    if (!tbody) return;
    tbody.innerHTML = db.products.map((p, idx) => {
        ensureProductVariantStock(p);
        const totalStock = getTotalStock(p);
        const lowThreshold = getLowStockThreshold(p);
        const isOut = totalStock === 0;
        const isLow = isOut || isProductLowStock(p);
        const sizeBreakdown = p.sizes.map(s => {
            const qty = getSizeStock(p, s);
            return `<span style="color:${qty === 0 ? 'var(--danger)' : 'var(--text-secondary)'}; font-weight:${qty === 0 ? '700' : '500'};">${escapeHtml(s)}: ${qty}</span>`;
        }).join(" · ");
        const thumbImg = getColorImgs(p, getDefaultColor(p))[0] || p.imageUrl || "";
        const oldPrice = parseFloat(p.oldPrice) || 0;

        return `
            <tr>
                <td>
                    <div class="inventory-order-cell">
                        <button type="button" class="order-move-btn" onclick="moveProductOrder(${idx}, -1)" ${idx === 0 ? "disabled" : ""} title="${currentLanguage === "ar" ? "تحريك لأعلى" : "Move Up"}">&#9650;</button>
                        <input type="number" class="order-num-input" min="1" max="${db.products.length}" value="${idx + 1}" onchange="setProductOrder(${idx}, this.value)" title="${currentLanguage === "ar" ? "رقم الترتيب" : "Position"}">
                        <button type="button" class="order-move-btn" onclick="moveProductOrder(${idx}, 1)" ${idx === db.products.length - 1 ? "disabled" : ""} title="${currentLanguage === "ar" ? "تحريك لأسفل" : "Move Down"}">&#9660;</button>
                    </div>
                </td>
                <td>
                    <div class="table-img">
                        ${thumbImg ?
                            `<img src="${escapeHtml(thumbImg)}" alt="${escapeHtml(p.title)}" style="width:100%; height:100%; object-fit:cover;">` :
                            (() => { const pr = getProductGradientPreset(p); return `<div class="product-abstract-img" style="width:100%; height:100%; font-size:0.6rem; --bg-grad-start: ${pr.start}; --bg-grad-end: ${pr.end}"><span>${escapeHtml(p.sku.substring(0,3))}</span></div>`; })()
                        }
                    </div>
                </td>
                <td>
                    <strong>${escapeHtml(p.title)}</strong>
                    ${Array.isArray(p.badges) && p.badges.length ? `<div class="inventory-badges-row">${renderProductBadgePills(p.badges, true)}</div>` : ""}
                </td>
                <td>${escapeHtml(translateCategory(p.category))}</td>
                <td><code style="background:var(--bg-base); padding:0.2rem 0.4rem; border-radius:4px;">${escapeHtml(p.sku)}</code></td>
                <td>${formatPrice(p.cost)}</td>
                <td>
                    <strong>${formatPrice(p.price)}</strong>
                    ${oldPrice > p.price ? `<div style="font-size:0.75rem; color:var(--text-muted); text-decoration:line-through;">${formatPrice(oldPrice)}</div>` : ""}
                </td>
                <td><small>${escapeHtml(p.sizes.join(", "))}</small></td>
                <td><small>${escapeHtml(p.colors.join(", "))}</small></td>
                <td>
                    <span style="font-weight: 700; color: ${isLow ? 'var(--danger)' : 'var(--success)'}">${totalStock}</span>
                    <div style="font-size:0.75rem; margin-top:0.2rem; line-height:1.4;">${sizeBreakdown}</div>
                    <div style="font-size:0.72rem; color:var(--text-muted);">${currentLanguage === "ar" ? "حد التنبيه:" : "Low at:"} ${lowThreshold}</div>
                    ${isLow ? `<span style="color:var(--danger); font-size:0.72rem; font-weight:700;">${isOut ? 'OUT OF STOCK' : 'LOW STOCK'}</span>` : ''}
                </td>
                <td>
                    <div class="action-buttons-flex">
                        <button class="btn btn-secondary btn-icon-only" onclick="openEditProductModal('${p.id}')" title="Edit Item">📝</button>
                        <button class="btn btn-danger btn-icon-only" onclick="deleteProduct('${p.id}')" title="Delete Item">🗑️</button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

window.moveProductOrder = function(idx, delta) {
    const target = idx + delta;
    if (idx < 0 || idx >= db.products.length || target < 0 || target >= db.products.length) return;
    const [item] = db.products.splice(idx, 1);
    db.products.splice(target, 0, item);
    saveDatabase();
};

window.setProductOrder = function(idx, rawPos) {
    const parsed = parseInt(rawPos, 10);
    if (Number.isNaN(parsed)) {
        renderInventoryList();
        return;
    }
    const target = Math.max(0, Math.min(db.products.length - 1, parsed - 1));
    if (target === idx) {
        renderInventoryList();
        return;
    }
    const [item] = db.products.splice(idx, 1);
    db.products.splice(target, 0, item);
    saveDatabase();
};

let currentUploadedImageBase64 = "";
let currentProductColorImages = {};
let currentDefaultColor = "";
let renderedUploadColors = [];
let currentVariantStockDraft = {};

function getColorSlots(color) {
    const v = currentProductColorImages[color];
    const arr = !v ? [] : (Array.isArray(v) ? v.slice() : [v]);
    while (arr.length < MAX_PHOTOS_PER_COLOR) arr.push("");
    return arr.slice(0, MAX_PHOTOS_PER_COLOR);
}

function updateFormTotalStockFromMatrix() {
    const sizes = getCheckedCheckboxValues("form-product-sizes");
    const colors = getCheckedCheckboxValues("form-product-colors");
    let total = 0;
    colors.forEach(c => {
        sizes.forEach(s => {
            total += Math.max(0, parseInt(currentVariantStockDraft[variantKey(c, s)], 10) || 0);
        });
    });
    const stockEl = document.getElementById("form-product-stock");
    if (stockEl) stockEl.value = total;
}

window.handleVariantStockInput = function(encodedColor, encodedSize, val) {
    const c = decodeURIComponent(encodedColor);
    const s = decodeURIComponent(encodedSize);
    currentVariantStockDraft[variantKey(c, s)] = Math.max(0, parseInt(val, 10) || 0);
    updateFormTotalStockFromMatrix();
};

function renderVariantStockMatrix() {
    const container = document.getElementById("form-variant-stock-container");
    if (!container) return;
    const sizes = getCheckedCheckboxValues("form-product-sizes");
    const colors = getCheckedCheckboxValues("form-product-colors");

    if (sizes.length === 0 || colors.length === 0) {
        container.innerHTML = `<p style="font-size:0.8rem; color:var(--text-muted); font-style:italic;">${currentLanguage === "ar" ? "اختر المقاسات والألوان أعلاه لتحديد كمية كل لون ومقاس." : "Select sizes and colors above to set stock per combination."}</p>`;
        updateFormTotalStockFromMatrix();
        return;
    }

    const defaultQty = getProductDefaults().stock;
    const headerCells = sizes.map(s => `<th>${escapeHtml(s)}</th>`).join("");
    const bodyRows = colors.map(c => {
        const hex = getColorHex(c);
        const encC = encodeURIComponent(c);
        const cells = sizes.map(s => {
            const k = variantKey(c, s);
            if (currentVariantStockDraft[k] === undefined) currentVariantStockDraft[k] = defaultQty;
            const qty = Math.max(0, parseInt(currentVariantStockDraft[k], 10) || 0);
            const encS = encodeURIComponent(s);
            return `<td><input type="number" min="0" value="${qty}" oninput="handleVariantStockInput('${encC}', '${encS}', this.value)"></td>`;
        }).join("");
        return `
            <tr>
                <td>
                    <div style="display:flex; align-items:center; gap:0.4rem; white-space:nowrap;">
                        <span style="width:12px; height:12px; border-radius:50%; background:${hex}; border:1px solid rgba(0,0,0,0.22); flex-shrink:0;"></span>
                        <strong>${escapeHtml(c)}</strong>
                    </div>
                </td>
                ${cells}
            </tr>
        `;
    }).join("");

    container.innerHTML = `
        <table class="variant-matrix-table">
            <thead><tr><th>${currentLanguage === "ar" ? "اللون / المقاس" : "Color \\ Size"}</th>${headerCells}</tr></thead>
            <tbody>${bodyRows}</tbody>
        </table>
    `;
    updateFormTotalStockFromMatrix();
}

function renderColorImagesUploadSection() {
    const container = document.getElementById("form-color-images-container");
    if (!container) return;

    const checkedColors = getCheckedCheckboxValues("form-product-colors");
    renderedUploadColors = checkedColors.slice();

    if (checkedColors.length === 0) {
        container.innerHTML = `<p style="font-size:0.8rem; color:var(--text-muted); font-style:italic;">${currentLanguage === 'ar' ? 'اختر الألوان أعلاه لإرفاق صورتين لكل لون.' : 'Please select available colors above to attach photos.'}</p>`;
        return;
    }

    const isAr = currentLanguage === 'ar';
    if (!checkedColors.includes(currentDefaultColor)) currentDefaultColor = checkedColors[0];
    container.innerHTML = checkedColors.map((color, colorIdx) => {
        const hex = getColorHex(color);
        const slots = getColorSlots(color);
        const slotsHtml = slots.map((img, slot) => {
            const isUrl = img && !img.startsWith("data:");
            const hasImg = Boolean(img);
            return `
                <div class="color-slot-card">
                    <div class="color-slot-preview">
                        <img id="color-preview-${colorIdx}-${slot}" src="${escapeHtml(img || '')}" style="width:100%; height:100%; object-fit:cover; display:${hasImg ? 'block' : 'none'};">
                        <span id="color-noprev-${colorIdx}-${slot}" style="font-size:0.65rem; color:var(--text-muted); text-align:center; padding:0.2rem; display:${hasImg ? 'none' : 'block'};">${isAr ? 'لا توجد' : 'No Img'}</span>
                    </div>
                    <div class="color-slot-controls">
                        <div class="color-slot-top">
                            <span style="font-size:0.75rem; font-weight:700; color:${slot === 0 ? 'var(--primary)' : 'var(--text-muted)'};">${slot === 0 ? (isAr ? 'الصورة الأساسية' : 'Default photo') : (isAr ? 'صورة الماوس' : 'Hover photo')}</span>
                            <button type="button" id="color-clear-${colorIdx}-${slot}" class="color-clear-btn" style="display:${hasImg ? 'inline-flex' : 'none'};" title="${isAr ? 'حذف الصورة' : 'Remove photo'}" onclick="clearColorSlot(${colorIdx}, ${slot})">&times;</button>
                        </div>
                        <div class="color-slot-actions">
                            <label class="btn btn-secondary color-file-btn">
                                <span>&#128247; ${isAr ? 'اختر صورة' : 'Choose file'}</span>
                                <input type="file" accept="image/*" style="display:none;" onchange="handleColorFileUpload(${colorIdx}, ${slot}, this)">
                            </label>
                            <span id="color-status-${colorIdx}-${slot}" class="color-file-status" style="display:${hasImg ? 'inline-block' : 'none'};">&#10003; ${isAr ? 'مرفقة' : 'Ready'}</span>
                        </div>
                        <input type="text" id="color-url-${colorIdx}-${slot}" class="color-url-input" placeholder="${isAr ? 'أو رابط الصورة ' + (slot + 1) : 'Or photo ' + (slot + 1) + ' URL...'}" value="${isUrl ? escapeHtml(img) : ''}" oninput="handleColorUrlInput(${colorIdx}, ${slot}, this.value)">
                    </div>
                </div>`;
        }).join("");

        return `
            <div class="color-upload-row">
                <div class="color-upload-header">
                    <div class="color-upload-title">
                        <span style="width:15px; height:15px; border-radius:50%; background:${hex}; border:1px solid rgba(0,0,0,0.2); flex-shrink:0;"></span>
                        <strong style="font-size:0.88rem;">${escapeHtml(color)}</strong>
                    </div>
                    <div class="color-upload-meta">
                        <label class="color-default-label">
                            <input type="radio" name="form-default-color" ${color === currentDefaultColor ? 'checked' : ''} onchange="setDefaultColor(${colorIdx})">
                            ${isAr ? 'اللون الأساسي' : 'Default color'}
                        </label>
                        <button type="button" class="btn btn-secondary" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="swapColorPhotos(${colorIdx})">&#8645; ${isAr ? 'تبديل' : 'Swap'}</button>
                    </div>
                </div>
                <div class="color-upload-slots">${slotsHtml}</div>
            </div>
        `;
    }).join("");
}

function syncColorSlotUI(colorIdx, slot, value) {
    const val = value || "";
    const hasImg = Boolean(val);
    const isUrl = hasImg && !val.startsWith("data:");
    const imgEl = document.getElementById(`color-preview-${colorIdx}-${slot}`);
    const noPrev = document.getElementById(`color-noprev-${colorIdx}-${slot}`);
    const urlEl = document.getElementById(`color-url-${colorIdx}-${slot}`);
    const clearEl = document.getElementById(`color-clear-${colorIdx}-${slot}`);
    const statusEl = document.getElementById(`color-status-${colorIdx}-${slot}`);
    if (imgEl) { imgEl.src = val; imgEl.style.display = hasImg ? "block" : "none"; }
    if (noPrev) { noPrev.style.display = hasImg ? "none" : "block"; }
    if (urlEl && document.activeElement !== urlEl) { urlEl.value = isUrl ? val : ""; }
    if (clearEl) { clearEl.style.display = hasImg ? "inline-flex" : "none"; }
    if (statusEl) { statusEl.style.display = hasImg ? "inline-block" : "none"; }
}

window.swapColorPhotos = function(colorIdx) {
    const color = renderedUploadColors[colorIdx];
    if (!color) return;
    const slots = getColorSlots(color);
    const swapped = [slots[1], slots[0]];
    currentProductColorImages[color] = swapped;
    syncColorSlotUI(colorIdx, 0, swapped[0]);
    syncColorSlotUI(colorIdx, 1, swapped[1]);
};

window.clearColorSlot = function(colorIdx, slot) {
    setColorSlot(colorIdx, slot, "");
};

window.setDefaultColor = function(colorIdx) {
    const color = renderedUploadColors[colorIdx];
    if (color) currentDefaultColor = color;
};

function setColorSlot(colorIdx, slot, value) {
    const color = renderedUploadColors[colorIdx];
    if (!color) return;
    const slots = getColorSlots(color);
    slots[slot] = value || "";
    currentProductColorImages[color] = slots;
    syncColorSlotUI(colorIdx, slot, slots[slot]);
}

function compressImageFile(file, maxSize, quality, cb) {
    const reader = new FileReader();
    reader.onload = function(evt) {
        const img = new Image();
        img.onload = function() {
            const ratio = Math.min(1, maxSize / Math.max(img.width, img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * ratio);
            canvas.height = Math.round(img.height * ratio);
            canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
            cb(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = function() { cb(evt.target.result); };
        img.src = evt.target.result;
    };
    reader.readAsDataURL(file);
}

function readOriginalImageFile(file, cb) {
    const reader = new FileReader();
    reader.onload = function(evt) { cb(evt.target.result); };
    reader.readAsDataURL(file);
}

window.handleColorFileUpload = function(colorIdx, slot, inputEl) {
    const file = inputEl.files && inputEl.files[0];
    if (file) {
        readOriginalImageFile(file, dataUrl => setColorSlot(colorIdx, slot, dataUrl));
    }
    inputEl.value = "";
};

window.handleColorUrlInput = function(colorIdx, slot, url) { setColorSlot(colorIdx, slot, url.trim()); };

document.getElementById("form-product-file")?.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) {
        readOriginalImageFile(file, dataUrl => {
            currentUploadedImageBase64 = dataUrl;
            document.getElementById("form-preview-img").src = currentUploadedImageBase64;
            document.getElementById("form-image-preview").style.display = "block";
        });
    }
});

document.getElementById("form-product-url")?.addEventListener("input", (e) => {
    const url = e.target.value.trim();
    if (url) {
        currentUploadedImageBase64 = url;
        document.getElementById("form-preview-img").src = url;
        document.getElementById("form-image-preview").style.display = "block";
    } else {
        currentUploadedImageBase64 = "";
        document.getElementById("form-image-preview").style.display = "none";
    }
});

// ---- New Product Standards ----
const DEFAULT_PRODUCT_STANDARDS = {
    category: "Tops",
    cost: 150,
    price: 350,
    stock: 5,
    lowStockThreshold: 5,
    desc: "",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Black", "White", "Navy", "Beige"],
    image: "indigo",
    customImageColor: "#6366f1"
};

function getProductDefaults() {
    const saved = (db.settings && db.settings.productDefaults) || {};
    return {
        category: saved.category || DEFAULT_PRODUCT_STANDARDS.category,
        cost: saved.cost !== undefined ? saved.cost : DEFAULT_PRODUCT_STANDARDS.cost,
        price: saved.price !== undefined ? saved.price : DEFAULT_PRODUCT_STANDARDS.price,
        stock: saved.stock !== undefined ? saved.stock : DEFAULT_PRODUCT_STANDARDS.stock,
        lowStockThreshold: saved.lowStockThreshold !== undefined ? saved.lowStockThreshold : DEFAULT_PRODUCT_STANDARDS.lowStockThreshold,
        desc: saved.desc !== undefined ? saved.desc : DEFAULT_PRODUCT_STANDARDS.desc,
        sizes: Array.isArray(saved.sizes) && saved.sizes.length ? saved.sizes : [...DEFAULT_PRODUCT_STANDARDS.sizes],
        colors: Array.isArray(saved.colors) && saved.colors.length ? saved.colors : [...DEFAULT_PRODUCT_STANDARDS.colors],
        image: saved.image || DEFAULT_PRODUCT_STANDARDS.image,
        customImageColor: saved.customImageColor || DEFAULT_PRODUCT_STANDARDS.customImageColor
    };
}

function getCheckedCheckboxValues(containerId) {
    const values = [];
    document.querySelectorAll(`#${containerId} input[type="checkbox"]:checked`).forEach(chk => values.push(chk.value));
    return values;
}

function toggleCustomImageColorPicker(selectId, pickerId) {
    const sel = document.getElementById(selectId);
    const picker = document.getElementById(pickerId);
    if (sel && picker) picker.style.display = sel.value === "custom" ? "block" : "none";
}

function onFormColorsOrSizesChange() {
    renderVariantStockMatrix();
    renderColorImagesUploadSection();
}

function renderColorCheckboxList(containerId, selectedColors, options = {}) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const customMap = getCustomColorsMap();
    const allNames = getAllColorNames(options.extraColors);
    const selectedSet = new Set(selectedColors || []);

    container.innerHTML = allNames.map(color => {
        const hex = getColorHex(color);
        const isCustom = Boolean(customMap[color] && !COLOR_MAP[color]);
        const encoded = encodeURIComponent(color);
        const removeBtn = (options.allowRemove && isCustom)
            ? `<button type="button" onclick="removeCustomColor(event, decodeURIComponent('${encoded}'))" title="Remove custom color" style="border:none; background:none; color:var(--danger); cursor:pointer; font-size:0.9rem; line-height:1; padding:0 0.15rem;">&times;</button>`
            : "";
        return `
            <label style="display:inline-flex; align-items:center; gap:0.35rem;">
                <input type="checkbox" value="${escapeHtml(color)}" ${selectedSet.has(color) ? "checked" : ""}>
                <span style="width:12px; height:12px; border-radius:50%; background:${hex}; border:1px solid rgba(0,0,0,0.22); display:inline-block; flex-shrink:0;"></span>
                <span>${escapeHtml(color)}</span>
                ${removeBtn}
            </label>
        `;
    }).join("");

    if (typeof options.onChange === "function") {
        container.querySelectorAll('input[type="checkbox"]').forEach(chk => chk.addEventListener("change", options.onChange));
    }
}

function addCustomColorEntry(pickerId, nameInputId, activeContainerId) {
    const picker = document.getElementById(pickerId);
    const nameInput = document.getElementById(nameInputId);
    if (!picker || !nameInput) return;

    const hex = (picker.value || "#2563eb").trim();
    const colorName = (nameInput.value || "").trim() || hex.toUpperCase();
    const customColors = { ...getCustomColorsMap(), [colorName]: hex };
    const prevDefaults = getProductDefaults();
    const nextDefaultColors = prevDefaults.colors.includes(colorName) ? prevDefaults.colors : [...prevDefaults.colors, colorName];

    db.settings = { ...db.settings, customColors, productDefaults: { ...(db.settings.productDefaults || {}), colors: nextDefaultColors } };
    const stdChecked = [...new Set([...getCheckedCheckboxValues("std-product-colors"), colorName])];
    renderColorCheckboxList("std-product-colors", stdChecked, { allowRemove: true });

    const formContainer = document.getElementById("form-product-colors");
    if (formContainer) {
        const formChecked = activeContainerId === "form-product-colors"
            ? [...new Set([...getCheckedCheckboxValues("form-product-colors"), colorName])]
            : getCheckedCheckboxValues("form-product-colors");
        renderColorCheckboxList("form-product-colors", formChecked, { allowRemove: true, onChange: onFormColorsOrSizesChange });
        if (activeContainerId === "form-product-colors") onFormColorsOrSizesChange();
    }

    nameInput.value = "";
    setupFiltersSidebar();
    persistDatabaseOnly();
    showToast(currentLanguage === "ar" ? `تمت إضافة اللون "${colorName}"!` : `Custom color "${colorName}" added!`);
}

window.removeCustomColor = function(event, colorName) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const customColors = { ...getCustomColorsMap() };
    delete customColors[colorName];
    const stdChecked = getCheckedCheckboxValues("std-product-colors").filter(c => c !== colorName);
    const formChecked = getCheckedCheckboxValues("form-product-colors").filter(c => c !== colorName);
    const prevDefaults = getProductDefaults();
    const cleanedDefaults = prevDefaults.colors.filter(c => c !== colorName);

    db.settings = {
        ...db.settings,
        customColors,
        productDefaults: { ...(db.settings.productDefaults || {}), colors: cleanedDefaults.length ? cleanedDefaults : [...DEFAULT_PRODUCT_STANDARDS.colors] }
    };
    renderColorCheckboxList("std-product-colors", stdChecked, { allowRemove: true });
    renderColorCheckboxList("form-product-colors", formChecked, { allowRemove: true, onChange: onFormColorsOrSizesChange });
    onFormColorsOrSizesChange();
    setupFiltersSidebar();
    persistDatabaseOnly();
};

function renderCategorySuggestions() {
    const datalist = document.getElementById("category-suggestions");
    if (!datalist) return;
    const categories = [...new Set([
        getProductDefaults().category,
        ...db.products.map(p => (p.category || "").trim())
    ].filter(Boolean))];
    datalist.innerHTML = categories.map(cat => `<option value="${escapeHtml(cat)}">`).join("");
}

function fillProductStandardsInputs() {
    renderCategorySuggestions();
    const d = getProductDefaults();
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set("std-product-category", d.category);
    set("std-product-cost", d.cost);
    set("std-product-price", d.price);
    set("std-product-stock", d.stock);
    set("std-product-low-stock", d.lowStockThreshold);
    set("std-product-desc", d.desc);
    set("std-product-image", d.image);
    set("std-product-custom-color", d.customImageColor);
    toggleCustomImageColorPicker("std-product-image", "std-product-custom-color");
    document.querySelectorAll("#std-product-sizes input").forEach(chk => { chk.checked = d.sizes.includes(chk.value); });
    renderColorCheckboxList("std-product-colors", d.colors, { allowRemove: true });
}

const stdImageSelect = document.getElementById("std-product-image");
if (stdImageSelect) stdImageSelect.addEventListener("change", () => toggleCustomImageColorPicker("std-product-image", "std-product-custom-color"));
const formImageSelect = document.getElementById("form-product-image");
if (formImageSelect) formImageSelect.addEventListener("change", () => toggleCustomImageColorPicker("form-product-image", "form-product-custom-color"));
const addStdColorBtn = document.getElementById("add-std-custom-color-btn");
if (addStdColorBtn) addStdColorBtn.addEventListener("click", () => addCustomColorEntry("std-custom-color-picker", "std-custom-color-name", "std-product-colors"));
const addFormColorBtn = document.getElementById("add-form-custom-color-btn");
if (addFormColorBtn) addFormColorBtn.addEventListener("click", () => addCustomColorEntry("form-custom-color-picker", "form-custom-color-name", "form-product-colors"));

const toggleStandardsBtn = document.getElementById("toggle-standards-btn");
if (toggleStandardsBtn) {
    toggleStandardsBtn.addEventListener("click", () => {
        const body = document.getElementById("inventory-standards-body");
        if (!body) return;
        const isHidden = body.style.display === "none";
        body.style.display = isHidden ? "block" : "none";
        const key = isHidden ? "inv_standards_hide" : "inv_standards_show";
        toggleStandardsBtn.dataset.i18n = key;
        toggleStandardsBtn.textContent = (TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage][key]) || (isHidden ? "Hide" : "Show");
    });
}

const saveStandardsBtn = document.getElementById("save-product-standards-btn");
if (saveStandardsBtn) {
    saveStandardsBtn.addEventListener("click", () => {
        const sizes = getCheckedCheckboxValues("std-product-sizes");
        const colors = getCheckedCheckboxValues("std-product-colors");
        if (sizes.length === 0 || colors.length === 0) {
            showToast(currentLanguage === "ar" ? "اختر مقاساً واحداً ولوناً واحداً على الأقل!" : "Please choose at least one size and color!", "danger");
            return;
        }
        db.settings = {
            ...db.settings,
            productDefaults: {
                category: document.getElementById("std-product-category").value.trim() || DEFAULT_PRODUCT_STANDARDS.category,
                cost: Math.max(0, parseFloat(document.getElementById("std-product-cost").value) || 0),
                price: Math.max(0, parseFloat(document.getElementById("std-product-price").value) || 0),
                stock: Math.max(0, parseInt(document.getElementById("std-product-stock").value, 10) || 0),
                lowStockThreshold: Math.max(0, parseInt(document.getElementById("std-product-low-stock").value, 10) || 5),
                desc: document.getElementById("std-product-desc").value.trim(),
                sizes, colors,
                image: document.getElementById("std-product-image").value,
                customImageColor: document.getElementById("std-product-custom-color")?.value || DEFAULT_PRODUCT_STANDARDS.customImageColor
            }
        };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تم حفظ الإعدادات الافتراضية!" : "New product standards saved!");
    });
}

const resetStandardsBtn = document.getElementById("reset-product-standards-btn");
if (resetStandardsBtn) {
    resetStandardsBtn.addEventListener("click", () => {
        db.settings = { ...db.settings, productDefaults: { ...DEFAULT_PRODUCT_STANDARDS } };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تمت استعادة الإعدادات الافتراضية" : "Product standards reset to defaults.");
    });
}

document.querySelectorAll("#form-product-sizes input").forEach(chk => chk.addEventListener("change", renderVariantStockMatrix));

function syncProductDiscountFieldFromPrices() {
    const priceInput = document.getElementById("form-product-price");
    const oldInput = document.getElementById("form-product-old-price");
    const discInput = document.getElementById("form-product-discount");
    if (!priceInput || !oldInput || !discInput) return;
    const price = parseFloat(priceInput.value) || 0;
    const oldPrice = parseFloat(oldInput.value) || 0;
    if (oldPrice > price && oldPrice > 0) {
        discInput.value = Math.round(((oldPrice - price) / oldPrice) * 100);
    } else {
        discInput.value = "";
    }
}

(function setupProductDiscountInputs() {
    const priceInput = document.getElementById("form-product-price");
    const oldInput = document.getElementById("form-product-old-price");
    const discInput = document.getElementById("form-product-discount");
    if (!priceInput || !oldInput || !discInput) return;

    discInput.addEventListener("input", () => {
        const raw = discInput.value.trim();
        const pct = Math.min(99, Math.max(0, parseFloat(raw) || 0));
        const curPrice = parseFloat(priceInput.value) || 0;
        const curOld = parseFloat(oldInput.value) || 0;

        if (!raw || pct === 0) {
            if (curOld > curPrice) {
                priceInput.value = curOld;
            }
            oldInput.value = "";
            return;
        }

        const basePrice = curOld > curPrice ? curOld : curPrice;
        if (basePrice > 0) {
            oldInput.value = basePrice;
            priceInput.value = (basePrice * (1 - pct / 100)).toFixed(2).replace(/\.00$/, "");
        }
    });

    priceInput.addEventListener("input", syncProductDiscountFieldFromPrices);
    oldInput.addEventListener("input", syncProductDiscountFieldFromPrices);
})();

document.getElementById("add-product-modal-btn")?.addEventListener("click", () => {
    const defaults = getProductDefaults();
    document.getElementById("product-form-title").textContent = currentLanguage === "ar" ? "إضافة قطعة ملابس" : "Add Clothing Item";
    document.getElementById("product-editor-form").reset();
    document.getElementById("edit-product-id").value = "";

    document.getElementById("form-product-category").value = defaults.category;
    document.getElementById("form-product-cost").value = defaults.cost;
    document.getElementById("form-product-price").value = defaults.price;
    document.getElementById("form-product-old-price").value = "";
    const discEl = document.getElementById("form-product-discount");
    if (discEl) discEl.value = "";
    document.getElementById("form-product-low-stock").value = defaults.lowStockThreshold;
    document.getElementById("form-product-desc").value = defaults.desc;
    document.getElementById("form-product-image").value = defaults.image;
    const formCustomColorInput = document.getElementById("form-product-custom-color");
    if (formCustomColorInput) formCustomColorInput.value = defaults.customImageColor;
    toggleCustomImageColorPicker("form-product-image", "form-product-custom-color");

    currentVariantStockDraft = {};
    document.querySelectorAll("#form-product-sizes input").forEach(chk => { chk.checked = defaults.sizes.includes(chk.value); });
    document.querySelectorAll("#form-product-badges input").forEach(chk => { chk.checked = false; });
    renderColorCheckboxList("form-product-colors", defaults.colors, { allowRemove: true, onChange: onFormColorsOrSizesChange });

    currentUploadedImageBase64 = "";
    currentProductColorImages = {};
    currentDefaultColor = defaults.colors[0] || "";
    document.getElementById("form-image-preview").style.display = "none";
    renderVariantStockMatrix();
    renderColorImagesUploadSection();
    document.getElementById("product-form-modal").classList.add("active");
});

window.openEditProductModal = function(productId) {
    const product = db.products.find(p => p.id === productId);
    if (!product) return;
    ensureProductVariantStock(product);

    document.getElementById("product-form-title").textContent = currentLanguage === "ar" ? "تعديل قطعة ملابس" : "Modify Clothing Item";
    document.getElementById("edit-product-id").value = product.id;
    document.getElementById("form-product-title").value = product.title;
    document.getElementById("form-product-category").value = product.category;
    document.getElementById("form-product-cost").value = product.cost;
    document.getElementById("form-product-price").value = product.price;
    document.getElementById("form-product-old-price").value = product.oldPrice || "";
    syncProductDiscountFieldFromPrices();
    document.getElementById("form-product-low-stock").value = getLowStockThreshold(product);
    document.getElementById("form-product-desc").value = product.desc;
    document.getElementById("form-product-image").value = product.image;
    const formCustomColorInput = document.getElementById("form-product-custom-color");
    if (formCustomColorInput) formCustomColorInput.value = product.customImageColor || getProductDefaults().customImageColor;
    toggleCustomImageColorPicker("form-product-image", "form-product-custom-color");

    currentUploadedImageBase64 = product.imageUrl || "";
    currentDefaultColor = getDefaultColor(product) || "";
    currentProductColorImages = {};
    Object.keys(product.colorImages || {}).forEach(c => { currentProductColorImages[c] = getColorImgs(product, c); });
    currentVariantStockDraft = { ...(product.variantStock || {}) };

    document.getElementById("form-product-file").value = "";
    document.getElementById("form-product-url").value = (product.imageUrl && !product.imageUrl.startsWith("data:")) ? product.imageUrl : "";
    if (product.imageUrl) {
        document.getElementById("form-preview-img").src = product.imageUrl;
        document.getElementById("form-image-preview").style.display = "block";
    } else {
        document.getElementById("form-image-preview").style.display = "none";
    }

    document.querySelectorAll("#form-product-sizes input").forEach(chk => { chk.checked = product.sizes.includes(chk.value); });
    const prodBadges = Array.isArray(product.badges) ? product.badges : [];
    document.querySelectorAll("#form-product-badges input").forEach(chk => { chk.checked = prodBadges.includes(chk.value); });
    renderColorCheckboxList("form-product-colors", product.colors, { allowRemove: true, extraColors: product.colors, onChange: onFormColorsOrSizesChange });

    renderVariantStockMatrix();
    renderColorImagesUploadSection();
    document.getElementById("product-form-modal").classList.add("active");
};

document.getElementById("product-editor-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("edit-product-id").value;
    const title = document.getElementById("form-product-title").value.trim();
    const category = document.getElementById("form-product-category").value.trim();
    if (!category) {
        showToast(currentLanguage === "ar" ? "من فضلك اكتب القسم!" : "Please enter a category!", "danger");
        return;
    }
    const cost = parseFloat(document.getElementById("form-product-cost").value) || 0;
    const price = parseFloat(document.getElementById("form-product-price").value) || 0;
    const oldPrice = parseFloat(document.getElementById("form-product-old-price").value) || 0;
    const parsedLow = parseInt(document.getElementById("form-product-low-stock").value, 10);
    const lowStockThreshold = Number.isNaN(parsedLow) ? 5 : Math.max(0, parsedLow);
    const desc = document.getElementById("form-product-desc").value.trim();
    const image = document.getElementById("form-product-image").value;
    const customImageColor = image === "custom" ? (document.getElementById("form-product-custom-color")?.value || DEFAULT_PRODUCT_STANDARDS.customImageColor) : "";
    const imageUrl = currentUploadedImageBase64 || document.getElementById("form-product-url").value.trim();

    const sizes = getCheckedCheckboxValues("form-product-sizes");
    const colors = getCheckedCheckboxValues("form-product-colors");
    const badges = getCheckedCheckboxValues("form-product-badges");
    if (sizes.length === 0 || colors.length === 0) {
        showToast(currentLanguage === "ar" ? "اختر مقاساً واحداً ولوناً واحداً على الأقل!" : "Please choose at least one size and color!", "danger");
        return;
    }

    const variantStock = {};
    colors.forEach(c => {
        sizes.forEach(s => {
            const k = variantKey(c, s);
            variantStock[k] = Math.max(0, parseInt(currentVariantStockDraft[k], 10) || 0);
        });
    });

    const colorImages = {};
    colors.forEach(c => {
        const raw = currentProductColorImages[c];
        const list = (Array.isArray(raw) ? raw : [raw]).filter(Boolean).slice(0, MAX_PHOTOS_PER_COLOR);
        if (list.length) colorImages[c] = list;
    });
    const defaultColor = colors.includes(currentDefaultColor) ? currentDefaultColor : colors[0];

    if (id) {
        const index = db.products.findIndex(p => p.id === id);
        if (index !== -1) {
            db.products[index] = {
                ...db.products[index],
                title, category, cost, price, oldPrice, variantStock, lowStockThreshold, desc, sizes, colors, badges, defaultColor, image, customImageColor, imageUrl, colorImages
            };
            syncProductTotalStock(db.products[index]);
            showToast(currentLanguage === "ar" ? "تم تحديث بيانات المنتج" : "Garment details updated.");
        }
    } else {
        const newSku = `${category.substring(0,3).toUpperCase()}-${title.substring(0,3).toUpperCase()}-${Math.floor(100+Math.random()*900)}`;
        const newProduct = {
            id: `prod-${Date.now()}`,
            title, category, cost, price, oldPrice, variantStock, lowStockThreshold, sizes, colors, badges, defaultColor, desc, image, customImageColor, imageUrl, colorImages, sku: newSku
        };
        syncProductTotalStock(newProduct);
        db.products.push(newProduct);
        showToast(currentLanguage === "ar" ? "تمت إضافة المنتج للمخزن" : "New clothing item added to inventory.");
    }

    saveDatabase();
    document.getElementById("product-form-modal").classList.remove("active");
});

window.deleteProduct = function(productId) {
    if (confirm(currentLanguage === "ar" ? "هل أنت متأكد من حذف هذا المنتج؟" : "Are you sure you want to delete this garment?")) {
        db.products = db.products.filter(p => p.id !== productId);
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تم حذف المنتج" : "Product deleted from inventory.", "danger");
    }
};

// 16. CUSTOMER DIRECTORY CONTROLLER (ADD, EDIT, ORDER HISTORY & DELETE)
function openCustomerModal(custId) {
    const isAr = currentLanguage === "ar";
    const idEl = document.getElementById("edit-customer-id");
    const titleEl = document.getElementById("customer-form-title");
    const btnEl = document.getElementById("customer-form-submit-btn");

    if (custId) {
        const c = db.customers.find(x => x.id === custId);
        if (!c) return;
        idEl.value = c.id;
        document.getElementById("form-customer-name").value = c.name || "";
        document.getElementById("form-customer-phone").value = c.phone || "";
        document.getElementById("form-customer-address").value = c.address || "";
        if (titleEl) titleEl.textContent = isAr ? "تعديل بيانات العميل" : "Edit Customer";
        if (btnEl) btnEl.textContent = isAr ? "حفظ التعديلات" : "Save Changes";
    } else {
        document.getElementById("customer-editor-form").reset();
        idEl.value = "";
        if (titleEl) titleEl.textContent = isAr ? "تسجيل عميل جديد" : "Add New Customer";
        if (btnEl) btnEl.textContent = isAr ? "تسجيل العميل" : "Register Customer";
    }
    document.getElementById("customer-form-modal").classList.add("active");
}

document.getElementById("customer-editor-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const editId = document.getElementById("edit-customer-id").value;
    const name = document.getElementById("form-customer-name").value.trim();
    const phone = normalizeDigits(document.getElementById("form-customer-phone").value).trim();
    const address = document.getElementById("form-customer-address").value.trim();

    if (editId) {
        const c = db.customers.find(x => x.id === editId);
        if (c) {
            c.name = name;
            c.phone = phone;
            c.address = address || "N/A";
            saveDatabase();
            showToast(currentLanguage === "ar" ? "تم تحديث بيانات العميل" : "Customer updated.");
        }
    } else {
        if (db.customers.some(c => c.phone === phone)) {
            showToast(currentLanguage === "ar" ? "رقم الهاتف مسجل بالفعل!" : "Phone number already registered!", "danger");
            return;
        }
        const newCustomer = { id: `cust-${Date.now()}`, name, phone, address: address || "N/A" };
        db.customers.push(newCustomer);
        saveDatabase();
        const posSel = document.getElementById("pos-customer-select");
        if (posSel) posSel.value = newCustomer.id;
        showToast(currentLanguage === "ar" ? "تم تسجيل العميل بنجاح" : "Customer registered successfully.");
    }
    document.getElementById("customer-form-modal").classList.remove("active");
    document.getElementById("customer-editor-form").reset();
});

window.openCustomerHistoryModal = function(custId) {
    const c = db.customers.find(x => x.id === custId);
    if (!c) return;
    const orders = db.orders.filter(o => o.customer && (o.customer.id === c.id || (c.phone && c.phone !== "N/A" && o.customer.phone === c.phone)));
    document.getElementById("cust-history-title").textContent = currentLanguage === "ar" ? `سجل طلبات: ${c.name}` : `Order History: ${c.name}`;
    const body = document.getElementById("cust-history-body");
    if (orders.length === 0) {
        body.innerHTML = `<p style="color:var(--text-muted); text-align:center; padding:1.5rem;">${currentLanguage === "ar" ? "لا توجد طلبات مسجلة لهذا العميل." : "No orders found for this customer."}</p>`;
    } else {
        body.innerHTML = orders.map(o => `
            <div class="track-card">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
                    <strong>#${escapeHtml(o.id)}</strong>
                    <span class="badge ${getOrderBadgeClass(o.status)}">${getOrderStatusLabel(o.status)}</span>
                </div>
                <div style="font-size:0.78rem; color:var(--text-muted); margin:0.25rem 0;">${new Date(o.date).toLocaleString()}</div>
                <div style="font-size:0.84rem; margin:0.35rem 0;">${(o.items || []).map(it => `${escapeHtml(it.title)} (${escapeHtml(it.color)}/${escapeHtml(it.size)}) ×${it.qty}`).join("<br>")}</div>
                <div style="font-weight:700; color:var(--primary);">${formatPrice(o.total)}</div>
            </div>
        `).join("");
    }
    document.getElementById("customer-history-modal").classList.add("active");
};

function renderCustomersList() {
    const tbody = document.getElementById("admin-customers-list");
    if (!tbody) return;
    tbody.innerHTML = db.customers.map(c => {
        const custOrders = db.orders.filter(o => o.customer && o.customer.id === c.id && isFulfilledOrderStatus(o.status));
        const orderCount = custOrders.length;
        const totalSpent = custOrders.reduce((sum, o) => sum + o.total, 0);
        return `
            <tr>
                <td><strong>${escapeHtml(c.name)}</strong></td>
                <td>${escapeHtml(c.phone)}</td>
                <td><small style="color:var(--text-secondary);">${escapeHtml(c.address)}</small></td>
                <td>${orderCount}</td>
                <td><strong>${formatPrice(totalSpent)}</strong></td>
                <td>
                    <div class="action-buttons-flex">
                        <button class="btn btn-secondary btn-icon-only" onclick="openCustomerHistoryModal('${c.id}')" title="Order History">📋</button>
                        ${c.id !== 'cust-1' ? `
                            <button class="btn btn-secondary btn-icon-only" onclick="openCustomerModal('${c.id}')" title="Edit">📝</button>
                            <button class="btn btn-danger btn-icon-only" onclick="deleteCustomer('${c.id}')" title="Remove">🗑️</button>
                        ` : '<span style="color:var(--text-muted); font-size:0.78rem;">Protected</span>'}
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

document.getElementById("add-customer-modal-btn")?.addEventListener("click", () => openCustomerModal(null));

window.deleteCustomer = function(custId) {
    if (confirm(currentLanguage === "ar" ? "هل تريد حذف هذا العميل؟" : "Are you sure you want to remove this customer?")) {
        db.customers = db.customers.filter(c => c.id !== custId);
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تم حذف العميل" : "Customer removed.", "danger");
    }
};

// 17. SETTINGS, COUPONS, CLOUD SYNC (SUPABASE) & MAINTENANCE
document.getElementById("save-shop-settings")?.addEventListener("click", async () => {
    const storeName = document.getElementById("setting-store-name").value.trim() || DEFAULT_STORE_NAME;
    const currency = document.getElementById("setting-currency").value.trim() || "ج.م";
    const taxRate = Math.max(0, parseFloat(document.getElementById("setting-tax-rate").value) || 0);
    const whatsapp = formatWhatsAppNumber(document.getElementById("setting-whatsapp")?.value || "");
    const storeEmail = (document.getElementById("setting-store-email")?.value || "").trim();
    const strictPhone = Boolean(document.getElementById("setting-strict-phone")?.checked);
    const whatsappVerify = Boolean(document.getElementById("setting-whatsapp-verify")?.checked);
    const rawOtpWebhook = (document.getElementById("setting-otp-webhook")?.value || "").trim();
    const otpWebhook = rawOtpWebhook ? sanitizeHttpUrl(rawOtpWebhook, { requireHttps: true }) : "";
    if (rawOtpWebhook && !otpWebhook) {
        showToast(currentLanguage === "ar" ? "رابط Webhook غير صالح — يجب أن يبدأ بـ https://" : "Invalid Webhook URL — must use https://", "danger");
        return;
    }
    const newPass = (document.getElementById("setting-new-passcode")?.value || "").trim();

    let adminPassHash = db.settings.adminPassHash || "";
    if (newPass) {
        if (isWeakPasscode(newPass)) {
            showToast(currentLanguage === "ar"
                ? "الرمز الجديد ضعيف! يجب أن يكون 6 أحرف على الأقل وغير شائع."
                : "New passcode is too weak! Use at least 6 non-trivial characters.", "danger");
            return;
        }
        adminPassHash = await hashPasscode(newPass);
        document.getElementById("setting-new-passcode").value = "";
    }

    db.settings = { ...db.settings, storeName, currency, taxRate, whatsapp, storeEmail, strictPhone, whatsappVerify, otpWebhook, adminPassHash };
    saveDatabase();
    if (newPass && currentPortal === "admin") {
        saveAdminSession(true);
    }
    showToast(currentLanguage === "ar" ? "تم حفظ إعدادات المحل بنجاح!" : "Store configurations saved.");
});

function normalizeSocialUrl(raw) {
    const trimmed = String(raw || "").trim();
    if (!trimmed) return "";
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return sanitizeHttpUrl(withScheme);
}

const saveSocialBtn = document.getElementById("save-social-settings");
if (saveSocialBtn) {
    saveSocialBtn.addEventListener("click", () => {
        const fields = [
            { key: "facebook", id: "setting-social-facebook", labelAr: "فيسبوك", labelEn: "Facebook" },
            { key: "instagram", id: "setting-social-instagram", labelAr: "إنستجرام", labelEn: "Instagram" },
            { key: "tiktok", id: "setting-social-tiktok", labelAr: "تيك توك", labelEn: "TikTok" }
        ];
        const socialLinks = {};
        for (const f of fields) {
            const raw = document.getElementById(f.id)?.value || "";
            const clean = normalizeSocialUrl(raw);
            if (raw.trim() && !clean) {
                showToast(
                    currentLanguage === "ar"
                        ? `رابط ${f.labelAr} غير صالح`
                        : `Invalid ${f.labelEn} URL`,
                    "danger"
                );
                return;
            }
            socialLinks[f.key] = clean;
        }
        socialLinks.address = (document.getElementById("setting-social-address")?.value || "").trim();
        socialLinks.phone = (document.getElementById("setting-social-phone")?.value || "").trim();
        db.settings = { ...db.settings, socialLinks };
        saveDatabase();
        applyStorefrontAppearance();
        showToast(currentLanguage === "ar" ? "تم حفظ روابط السوشيال ميديا بنجاح!" : "Social links saved.");
    });
}

// ---- Coupons Manager ----
function renderCouponsList() {
    const list = document.getElementById("admin-coupons-list");
    if (!list) return;
    const coupons = db.coupons || [];
    if (coupons.length === 0) {
        list.innerHTML = `<p style="font-size:0.82rem; color:var(--text-muted);">${currentLanguage === "ar" ? "لا توجد كوبونات خصم بعد." : "No coupons created yet."}</p>`;
        return;
    }
    list.innerHTML = coupons.map(c => `
        <div class="coupon-row">
            <div>
                <strong style="letter-spacing:1px; color:var(--primary);">${escapeHtml(c.code)}</strong>
                <span style="margin:0 0.4rem; color:var(--text-secondary);">
                    ${c.type === "free_delivery"
                        ? (currentLanguage === "ar" ? "توصيل مجاني" : "Free Delivery")
                        : (c.type === "percent" ? `${c.value}%` : formatPrice(c.value))}
                </span>
                ${c.minOrder > 0 ? `<small style="color:var(--text-muted);">(${currentLanguage === "ar" ? "حد أدنى" : "Min"}: ${formatPrice(c.minOrder)})</small>` : ""}
            </div>
            <div style="display:flex; align-items:center; gap:0.4rem;">
                <button type="button" class="stage-step-btn ${c.active ? 'done' : ''}" onclick="toggleCouponActive('${c.id}')">${c.active ? (currentLanguage === "ar" ? "مفعل" : "Active") : (currentLanguage === "ar" ? "متوقف" : "Off")}</button>
                <button type="button" class="btn btn-danger btn-icon-only" style="width:30px; height:30px;" onclick="deleteCoupon('${c.id}')">&times;</button>
            </div>
        </div>
    `).join("");
}

const couponTypeSelectEl = document.getElementById("coupon-type-select");
function syncCouponValueFieldVisibility() {
    const valGroup = document.getElementById("coupon-value-group");
    const valInput = document.getElementById("coupon-value-input");
    if (!couponTypeSelectEl || !valGroup || !valInput) return;
    const isFreeDeliv = couponTypeSelectEl.value === "free_delivery";
    valGroup.style.display = isFreeDeliv ? "none" : "";
    valInput.disabled = isFreeDeliv;
}
if (couponTypeSelectEl) {
    couponTypeSelectEl.addEventListener("change", syncCouponValueFieldVisibility);
    syncCouponValueFieldVisibility();
}

const addCouponBtn = document.getElementById("add-coupon-btn");
if (addCouponBtn) {
    addCouponBtn.addEventListener("click", () => {
        const code = (document.getElementById("coupon-code-input").value || "").trim().toUpperCase().replace(/\s+/g, "");
        const type = document.getElementById("coupon-type-select").value;
        const value = type === "free_delivery" ? 0 : (parseFloat(document.getElementById("coupon-value-input").value) || 0);
        const minOrder = Math.max(0, parseFloat(document.getElementById("coupon-min-input").value) || 0);
        if (!code || (type !== "free_delivery" && value <= 0)) {
            showToast(currentLanguage === "ar" ? "أدخل كود وقيمة خصم صحيحة" : "Enter a valid coupon code and value", "danger");
            return;
        }
        if ((db.coupons || []).some(c => c.code.toUpperCase() === code)) {
            showToast(currentLanguage === "ar" ? "الكود موجود بالفعل!" : "Coupon code already exists!", "danger");
            return;
        }
        db.coupons = [...(db.coupons || []), { id: `cp-${Date.now()}`, code, type, value, minOrder, active: true }];
        document.getElementById("coupon-code-input").value = "";
        saveDatabase();
        showToast(currentLanguage === "ar" ? `تمت إضافة الكوبون ${code}` : `Coupon ${code} added!`);
    });
}

window.toggleCouponActive = function(id) {
    const c = (db.coupons || []).find(x => x.id === id);
    if (!c) return;
    c.active = !c.active;
    saveDatabase();
};

window.deleteCoupon = function(id) {
    db.coupons = (db.coupons || []).filter(x => x.id !== id);
    saveDatabase();
};

// ---- Supabase bootstrap config for fresh browsers ----
// Fill these with the project's Supabase URL and publishable/anon key.
// NEVER use a service_role/secret key in browser code.
const SUPABASE_BOOTSTRAP_CONFIG = {
    url: "https://ojpucctkupqpmjchypkp.supabase.co",
    key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9qcHVjY3RrdXBxcG1qY2h5cGtwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NzQ4NDcsImV4cCI6MjExMjI1MDg0N30.UugWJ-tgYpVj1cV00xPFCoLSUjk8yRLW4igEn1YnUUc"
};

function getSupabaseConfig() {
    const saved = (db.settings && db.settings.supabase) || {};
    const url = (saved.url || SUPABASE_BOOTSTRAP_CONFIG.url || "").trim().replace(/\/+$/, "");
    const key = (saved.key || SUPABASE_BOOTSTRAP_CONFIG.key || "").trim();
    return { url, key };
}

// Shared cloud sync: push local saves and poll for changes from other browsers.
let cloudSyncInitialized = false;
let cloudSyncApplyingRemote = false;
let cloudSyncPushTimer = null;
let cloudSyncPollTimer = null;
let cloudLastUpdatedAt = null;
let cloudSyncPushInFlight = false;

function buildPublicStorefrontPayload() {
    const publicProducts = (db.products || []).map(p => {
        const clone = { ...p };
        delete clone.cost;
        return clone;
    });
    const publicSettings = { ...(db.settings || {}) };
    delete publicSettings.adminPassHash;
    delete publicSettings.otpWebhook;
    delete publicSettings.supabase;
    delete publicSettings.dashboard;
    delete publicSettings.productDefaults;
    return {
        products: publicProducts,
        coupons: db.coupons || [],
        settings: publicSettings
    };
}

function buildAdminStoreDataPayload() {
    const productCosts = {};
    (db.products || []).forEach(p => {
        if (p && p.id && p.cost !== undefined) productCosts[p.id] = p.cost;
    });
    const s = db.settings || {};
    return {
        orders: db.orders || [],
        customers: db.customers || [],
        private_settings: {
            productCosts,
            otpWebhook: s.otpWebhook || "",
            dashboard: s.dashboard || {},
            productDefaults: s.productDefaults || {}
        }
    };
}

async function submitCustomerOrderToCloud(orderObj) {
    const sb = getSupabaseConfig();
    if (!sb.url || !sb.key) return false;
    try {
        const resp = await fetch(`${sb.url}/rest/v1/rpc/submit_customer_order`, {
            method: "POST",
            headers: {
                "apikey": sb.key,
                "Authorization": `Bearer ${sb.key}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ p_order: orderObj })
        });
        return resp.ok;
    } catch (err) {
        console.warn("submitCustomerOrderToCloud failed:", err);
        return false;
    }
}

async function trackCustomerOrderInCloud(query) {
    const sb = getSupabaseConfig();
    if (!sb.url || !sb.key) return null;
    try {
        const resp = await fetch(`${sb.url}/rest/v1/rpc/track_customer_order`, {
            method: "POST",
            headers: {
                "apikey": sb.key,
                "Authorization": `Bearer ${sb.key}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ p_query: query })
        });
        if (!resp.ok) return null;
        const rows = await resp.json();
        return Array.isArray(rows) ? rows : null;
    } catch (err) {
        return null;
    }
}

async function pushCloudSnapshot({ silent = true, force = false } = {}) {
    if (document.body.dataset.adminOnly !== "true") return false;
    if (!force && (!cloudSyncInitialized || cloudSyncApplyingRemote || cloudSyncPushInFlight)) return false;
    const sb = getSupabaseConfig();
    if (!sb.url || !sb.key) return false;
    const token = await ensureSupabaseAccessToken();
    if (!token) {
        if (!silent) setSbStatus(currentLanguage === "ar" ? "سجّل الدخول كأدمن أولاً للرفع للسحابة" : "Sign in as admin first to push to cloud.", true);
        return false;
    }
    cloudSyncPushInFlight = true;
    try {
        const stamp = new Date().toISOString();
        const headers = {
            "apikey": sb.key,
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal"
        };
        const pub = buildPublicStorefrontPayload();
        const priv = buildAdminStoreDataPayload();

        const [pubResp, privResp] = await Promise.all([
            fetch(`${sb.url}/rest/v1/public_storefront`, {
                method: "POST",
                headers,
                body: JSON.stringify({ id: "main", ...pub, updated_at: stamp })
            }),
            fetch(`${sb.url}/rest/v1/admin_store_data`, {
                method: "POST",
                headers,
                body: JSON.stringify({ id: "main", ...priv, updated_at: stamp })
            })
        ]);
        if (!pubResp.ok) throw new Error(`public_storefront HTTP ${pubResp.status}`);
        if (!privResp.ok) throw new Error(`admin_store_data HTTP ${privResp.status}`);
        cloudLastUpdatedAt = stamp;
        cloudSyncInitialized = true;
        if (!silent) setSbStatus(currentLanguage === "ar" ? "✓ تم تحديث بيانات المتجر على السحابة بأمان" : "✓ Store data synced securely to cloud");
        return true;
    } catch (err) {
        console.warn("Automatic cloud push failed:", err);
        if (!silent) setSbStatus(`${currentLanguage === "ar" ? "فشل الرفع:" : "Push failed:"} ${err.message}`, true);
        return false;
    } finally {
        cloudSyncPushInFlight = false;
    }
}

function scheduleCloudPush() {
    if (document.body.dataset.adminOnly !== "true") return;
    if (!cloudSyncInitialized || cloudSyncApplyingRemote) return;
    if (!getSupabaseAuthSession()?.access_token) return;
    if (cloudSyncPushTimer) clearTimeout(cloudSyncPushTimer);
    cloudSyncPushTimer = setTimeout(() => pushCloudSnapshot({ silent: true }), 700);
}

function startCloudPolling() {
    if (cloudSyncPollTimer) clearInterval(cloudSyncPollTimer);
    const isAdminOnly = document.body.dataset.adminOnly === "true";
    const intervalMs = isAdminOnly ? 15000 : 60000;
    cloudSyncPollTimer = setInterval(() => {
        if (document.visibilityState === "visible") pullCloudSnapshot({ silent: true });
    }, intervalMs);
}

async function pullCloudSnapshot({ silent = false } = {}) {
    const sb = getSupabaseConfig();
    if (!sb.url || !sb.key) {
        if (!silent) setSbStatus(currentLanguage === "ar"
            ? "أدخل رابط Supabase ومفتاح Publishable/anon في إعدادات السحابة أو إعدادات الكود أولاً"
            : "Set the Supabase URL and publishable/anon key in Cloud Settings or the code config first.", true);
        return false;
    }
    const isAdminOnly = document.body.dataset.adminOnly === "true";
    const token = isAdminOnly ? await ensureSupabaseAccessToken() : "";
    try {
        const pubResp = await fetch(`${sb.url}/rest/v1/public_storefront?id=eq.main&select=products,coupons,settings,updated_at`, {
            headers: { "apikey": sb.key, "Authorization": `Bearer ${token || sb.key}` },
            cache: "no-store"
        });

        // Graceful fallback if legacy store_state exists and public_storefront isn't created yet
        if (pubResp.status === 404) {
            const legacyResp = await fetch(`${sb.url}/rest/v1/store_state?id=eq.main&select=data,updated_at`, {
                headers: { "apikey": sb.key, "Authorization": `Bearer ${token || sb.key}` },
                cache: "no-store"
            });
            if (!legacyResp.ok) throw new Error(`HTTP ${legacyResp.status}`);
            const legacyRows = await legacyResp.json();
            if (!Array.isArray(legacyRows) || !legacyRows.length || !legacyRows[0].data) return false;
            const legacyDb = legacyRows[0].data;
            legacyDb.settings = { ...(legacyDb.settings || {}), supabase: sb };
            db = legacyDb;
            if (!Array.isArray(db.products)) db.products = [];
            if (!Array.isArray(db.orders)) db.orders = [];
            if (!Array.isArray(db.customers)) db.customers = [];
            if (!Array.isArray(db.coupons)) db.coupons = [];
            (db.products || []).forEach(p => ensureProductVariantStock(p));
            cloudSyncApplyingRemote = true;
            try { await saveDatabase(); } finally { cloudSyncApplyingRemote = false; }
            cloudLastUpdatedAt = legacyRows[0].updated_at || new Date().toISOString();
            cloudSyncInitialized = true;
            return true;
        }

        if (!pubResp.ok) throw new Error(`HTTP ${pubResp.status}`);
        const pubRows = await pubResp.json();
        if (!Array.isArray(pubRows) || !pubRows.length) {
            if (!silent) setSbStatus(currentLanguage === "ar" ? "لا توجد بيانات محفوظة على السحابة بعد" : "No cloud snapshot found yet.", true);
            return false;
        }
        const pubRow = pubRows[0];

        let privRow = null;
        if (isAdminOnly && token) {
            const privResp = await fetch(`${sb.url}/rest/v1/admin_store_data?id=eq.main&select=orders,customers,private_settings,updated_at`, {
                headers: { "apikey": sb.key, "Authorization": `Bearer ${token}` },
                cache: "no-store"
            });
            if (privResp.ok) {
                const privRows = await privResp.json();
                if (Array.isArray(privRows) && privRows.length) privRow = privRows[0];
            }
        }

        const pubTime = pubRow.updated_at ? Date.parse(pubRow.updated_at) : 0;
        const privTime = privRow && privRow.updated_at ? Date.parse(privRow.updated_at) : 0;
        const maxTime = Math.max(pubTime, privTime);
        if (cloudSyncInitialized && maxTime && cloudLastUpdatedAt && maxTime <= Date.parse(cloudLastUpdatedAt)) {
            return true;
        }

        const privSettings = (privRow && privRow.private_settings) || {};
        const productCosts = privSettings.productCosts || {};
        const nextProducts = Array.isArray(pubRow.products) ? pubRow.products.map(p => ({
            ...p,
            ...(productCosts[p.id] !== undefined ? { cost: productCosts[p.id] } : {})
        })) : [];

        // Only replace if non-empty or already initialized in cloud
        const mergedSettings = {
            ...(db.settings || {}),
            ...(pubRow.settings || {}),
            ...(privSettings.otpWebhook !== undefined ? { otpWebhook: privSettings.otpWebhook } : {}),
            ...(privSettings.dashboard ? { dashboard: privSettings.dashboard } : {}),
            ...(privSettings.productDefaults ? { productDefaults: privSettings.productDefaults } : {}),
            supabase: sb
        };

        db = {
            products: nextProducts.length ? nextProducts : (db.products || []),
            orders: privRow && Array.isArray(privRow.orders) ? privRow.orders : (isAdminOnly ? (db.orders || []) : []),
            customers: privRow && Array.isArray(privRow.customers) ? privRow.customers : (isAdminOnly ? (db.customers || []) : []),
            coupons: Array.isArray(pubRow.coupons) ? pubRow.coupons : (db.coupons || []),
            settings: mergedSettings
        };
        (db.products || []).forEach(p => ensureProductVariantStock(p));

        cloudSyncApplyingRemote = true;
        try {
            await saveDatabase();
        } finally {
            cloudSyncApplyingRemote = false;
        }
        cloudLastUpdatedAt = maxTime ? new Date(maxTime).toISOString() : new Date().toISOString();
        cloudSyncInitialized = true;
        if (!silent) setSbStatus(currentLanguage === "ar" ? "✓ تم سحب وتحديث البيانات من السحابة!" : "✓ Cloud data pulled and synced!");
        return true;
    } catch (err) {
        if (!silent) setSbStatus(`${currentLanguage === "ar" ? "فشل السحب:" : "Pull failed:"} ${err.message}`, true);
        else console.warn("Automatic Supabase cloud pull failed:", err);
        return false;
    }
}

async function autoPullCloudOnStartup() {
    const sb = getSupabaseConfig();
    if (!sb.url || !sb.key) return false;
    const loaded = await pullCloudSnapshot({ silent: true });
    if (loaded) startCloudPolling();
    return loaded;
}

// ---- Cloud Sync (Supabase REST) ----
function setSbStatus(msg, isError = false) {
    const el = document.getElementById("sb-sync-status");
    if (!el) return;
    el.style.color = isError ? "var(--danger)" : "var(--success)";
    el.textContent = msg;
}

const saveSbBtn = document.getElementById("save-sb-settings-btn");
if (saveSbBtn) {
    saveSbBtn.addEventListener("click", () => {
        const url = (document.getElementById("sb-url-input").value || "").trim().replace(/\/+$/, "");
        const key = (document.getElementById("sb-key-input").value || "").trim();
        db.settings = { ...db.settings, supabase: { url, key } };
        saveDatabase();
        setSbStatus(currentLanguage === "ar" ? "تم حفظ بيانات الاتصال بـ Supabase" : "Supabase credentials saved.");
    });
}

const sbPushBtn = document.getElementById("sb-push-btn");
if (sbPushBtn) {
    sbPushBtn.addEventListener("click", async () => {
        const sb = getSupabaseConfig();
        if (!sb.url || !sb.key) {
            setSbStatus(currentLanguage === "ar" ? "أدخل رابط ومفتاح Supabase أولاً" : "Please enter Supabase URL & Key first.", true);
            return;
        }
        await pushCloudSnapshot({ silent: false, force: true });
    });
}

const sbPullBtn = document.getElementById("sb-pull-btn");
if (sbPullBtn) {
    sbPullBtn.addEventListener("click", async () => {
        await pullCloudSnapshot({ silent: false });
    });
}

// ---- Homepage banner (hero) image ----
function heroBgCss(src) {
    const fallback = "linear-gradient(to right, #111827, #1f2937)";
    const safeSrc = sanitizeImageUrl(src);
    return safeSrc ? `url("${safeSrc.replace(/"/g, "%22")}"), ${fallback}` : fallback;
}

function applyHeroBackground() {
    const hero = document.querySelector(".hero-section");
    if (!hero) return;
    const src = db.settings.heroImage || "";
    const overlay = db.settings.heroOverlay !== undefined ? db.settings.heroOverlay : 100;
    hero.style.backgroundImage = heroBgCss(src);
    const ov = hero.querySelector(".hero-overlay");
    if (ov) ov.style.opacity = overlay / 100;
}

function fillSettingsInputs() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = v; };
    set("setting-store-name", db.settings.storeName || DEFAULT_STORE_NAME);
    set("setting-currency", db.settings.currency || "ج.م");
    set("setting-tax-rate", db.settings.taxRate !== undefined ? db.settings.taxRate : 0);
    set("setting-whatsapp", db.settings.whatsapp || "");
    set("setting-store-email", db.settings.storeEmail || "");
    set("setting-otp-webhook", db.settings.otpWebhook || "");
    setChk("setting-strict-phone", db.settings.strictPhone !== false);
    setChk("setting-whatsapp-verify", db.settings.whatsappVerify !== false);

    const sb = db.settings.supabase || {};
    set("sb-url-input", sb.url || "");
    set("sb-key-input", sb.key || "");

    const social = db.settings.socialLinks || {};
    set("setting-social-facebook", social.facebook || "");
    set("setting-social-instagram", social.instagram || "");
    set("setting-social-tiktok", social.tiktok || "");
    set("setting-social-address", social.address || "");
    set("setting-social-phone", social.phone || "");

    const src = db.settings.heroImage || "";
    heroDraft = { image: src, overlay: db.settings.heroOverlay !== undefined ? db.settings.heroOverlay : 100 };
    set("setting-hero-url", src && !src.startsWith("data:") ? src : "");
    set("setting-hero-overlay", heroDraft.overlay);
    updateHeroPreview();
}

// ---- Storefront name & text customization ----
const STOREFRONT_FIELD_MAP = [
    { key: "heroSubtitle", inputId: "sf-hero-subtitle", i18nKey: "hero_subtitle", selector: ".hero-subtitle" },
    { key: "heroTitle", inputId: "sf-hero-title", i18nKey: "hero_title", selector: ".hero-title" },
    { key: "heroDesc", inputId: "sf-hero-desc", i18nKey: "hero_desc", selector: ".hero-desc" },
    { key: "heroCta", inputId: "sf-hero-cta", i18nKey: "hero_cta", selector: ".hero-content .cta-btn" },
    { key: "browseCategories", inputId: "sf-browse-categories", i18nKey: "browse_categories", selector: "#store-catalog .section-header h2" },
    { key: "footerText", inputId: "sf-footer-text", i18nKey: "copyright", selector: ".store-footer .footer-container p" }
];

function getDefaultStorefrontText(i18nKey, storeName) {
    if (i18nKey === "copyright") {
        const brand = (storeName || DEFAULT_STORE_NAME).trim();
        return currentLanguage === "ar" ? `© 2026 ${brand}. جميع الحقوق محفوظة.` : `© 2026 ${brand}. All rights reserved.`;
    }
    return (TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage][i18nKey]) || "";
}

let logoDraft = { image: "", size: 32 };

function compressLogoFile(file, maxSize, cb) {
    const reader = new FileReader();
    reader.onload = function(evt) {
        if (file.type === "image/svg+xml") { cb(evt.target.result); return; }
        const img = new Image();
        img.onload = function() {
            const ratio = Math.min(1, maxSize / Math.max(img.width, img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(img.width * ratio));
            canvas.height = Math.max(1, Math.round(img.height * ratio));
            canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
            const preserveAlpha = file.type === "image/png" || file.type === "image/webp" || file.type === "image/gif";
            cb(preserveAlpha ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.85));
        };
        img.onerror = function() { cb(evt.target.result); };
        img.src = evt.target.result;
    };
    reader.readAsDataURL(file);
}

function applyStoreLogo() {
    const rawLogo = (db.settings && db.settings.logoImage) || DEFAULT_LOGO_IMAGE;
    const logoSrc = sanitizeImageUrl(rawLogo) || DEFAULT_LOGO_IMAGE;
    const faviconEl = document.getElementById("site-favicon");
    if (faviconEl && logoSrc) faviconEl.href = logoSrc;
    const logoSize = Math.min(60, Math.max(20, parseInt(db.settings && db.settings.logoSize, 10) || 32));
    const imgEl = document.getElementById("header-logo-img");
    const svgEl = document.getElementById("header-logo-default-icon");
    if (imgEl && svgEl) {
        if (logoSrc) {
            imgEl.src = logoSrc;
            imgEl.style.height = `${logoSize}px`;
            imgEl.style.display = "block";
            svgEl.style.display = "none";
        } else {
            imgEl.src = "";
            imgEl.style.display = "none";
            const iconSize = Math.min(44, logoSize);
            svgEl.setAttribute("width", iconSize);
            svgEl.setAttribute("height", iconSize);
            svgEl.style.display = "block";
        }
    }
}

const STOREFRONT_COLOR_MAP = [
    { key: "storeName", inputId: "sf-color-store-name", selector: ".logo-text", previewId: "sf-preview-logo", defaultHex: "#4f46e5", isLogoText: true },
    { key: "heroSubtitle", inputId: "sf-color-hero-subtitle", selector: ".hero-subtitle", previewId: "sf-preview-subtitle", defaultHex: "#6366f1" },
    { key: "heroTitle", inputId: "sf-color-hero-title", selector: ".hero-title", previewId: "sf-preview-title-text", defaultHex: "#ffffff" },
    { key: "heroDesc", inputId: "sf-color-hero-desc", selector: ".hero-desc", previewId: "sf-preview-desc", defaultHex: "#d1d5db" },
    { key: "heroCta", inputId: "sf-color-hero-cta", selector: ".hero-content .cta-btn", previewId: "sf-preview-cta", defaultHex: "#ffffff" },
    { key: "browseCategories", inputId: "sf-color-browse-categories", selector: "#store-catalog .section-header h2", previewId: "sf-preview-catalog-label", defaultHex: "#111827" },
    { key: "footerText", inputId: "sf-color-footer-text", selector: ".store-footer .footer-container p", previewId: "sf-preview-footer", defaultHex: "#9ca3af" }
];

let storefrontColorDraft = {};

function applyElementTextColor(el, color, isLogoText) {
    if (!el) return;
    if (isLogoText) {
        const isDark = document.body.classList.contains("dark-theme");
        const isBlack = color && (color.trim().toLowerCase() === "#000000" || color.trim().toLowerCase() === "#000");
        const effectiveColor = (isDark && isBlack) ? "" : color;
        if (effectiveColor) {
            el.style.background = "none";
            el.style.webkitBackgroundClip = "initial";
            el.style.webkitTextFillColor = effectiveColor;
            el.style.color = effectiveColor;
        } else {
            el.style.background = "";
            el.style.webkitBackgroundClip = "";
            el.style.webkitTextFillColor = "";
            el.style.color = "";
        }
    } else {
        el.style.color = color || "";
    }
}

function applyStorefrontContent() {
    applyStoreLogo();
    const sf = db.settings.storefront || {};
    const colors = db.settings.storefrontColors || {};
    const storeName = db.settings.storeName || DEFAULT_STORE_NAME;
    STOREFRONT_FIELD_MAP.forEach(({ key, i18nKey, selector }) => {
        const el = document.querySelector(selector);
        if (!el) return;
        const custom = sf[key] && sf[key].trim();
        const enDefault = i18nKey === "copyright"
            ? `© 2026 ${(storeName || DEFAULT_STORE_NAME).trim()}. All rights reserved.`
            : ((TRANSLATIONS.en && TRANSLATIONS.en[i18nKey]) || "");
        const isUnchangedEnDefault = custom && enDefault && custom === enDefault;
        el.textContent = (custom && !isUnchangedEnDefault) ? custom : getDefaultStorefrontText(i18nKey, storeName);
    });
    STOREFRONT_COLOR_MAP.forEach(({ key, selector, isLogoText }) => {
        document.querySelectorAll(selector).forEach(el => applyElementTextColor(el, colors[key] || "", isLogoText));
    });
    const footerEmailEl = document.getElementById("footer-store-email");
    if (footerEmailEl) {
        const email = (db.settings && db.settings.storeEmail ? db.settings.storeEmail : "").trim();
        if (email) {
            footerEmailEl.href = `mailto:${email}`;
            footerEmailEl.textContent = `✉️ ${email}`;
            footerEmailEl.style.display = "inline-flex";
        } else {
            footerEmailEl.href = "#";
            footerEmailEl.textContent = "";
            footerEmailEl.style.display = "none";
        }
    }
    applyFooterSocialLinks();
}

function applyFooterSocialLinks() {
    const container = document.getElementById("footer-social-links");
    if (!container) return;
    const social = (db.settings && db.settings.socialLinks) || {};
    const platforms = [
        { key: "facebook", id: "footer-social-facebook" },
        { key: "instagram", id: "footer-social-instagram" },
        { key: "tiktok", id: "footer-social-tiktok" }
    ];
    let anyVisible = false;
    platforms.forEach(({ key, id }) => {
        const el = document.getElementById(id);
        if (!el) return;
        const url = sanitizeHttpUrl(social[key] || "");
        if (url) {
            el.href = url;
            el.style.display = "inline-flex";
            anyVisible = true;
        } else {
            el.href = "#";
            el.style.display = "none";
        }
    });
    container.style.display = anyVisible ? "flex" : "none";

    const contactWrap = document.getElementById("footer-contact-info");
    const addrEl = document.getElementById("footer-store-address");
    const phoneEl = document.getElementById("footer-store-phone");
    const address = (social.address || "").trim();
    const phone = (social.phone || "").trim();
    if (addrEl) {
        if (address) {
            addrEl.textContent = `📍 ${address}`;
            addrEl.style.display = "inline-flex";
        } else {
            addrEl.textContent = "";
            addrEl.style.display = "none";
        }
    }
    if (phoneEl) {
        if (phone) {
            const telHref = phone.replace(/[^\d+]/g, "");
            phoneEl.href = telHref ? `tel:${telHref}` : "#";
            phoneEl.textContent = `📞 ${phone}`;
            phoneEl.style.display = "inline-flex";
        } else {
            phoneEl.href = "#";
            phoneEl.textContent = "";
            phoneEl.style.display = "none";
        }
    }
    if (contactWrap) {
        const email = (db.settings && db.settings.storeEmail ? db.settings.storeEmail : "").trim();
        contactWrap.style.display = (address || phone || email) ? "flex" : "none";
    }
}

function updateStorefrontPreview() {
    const val = (id, fallback) => { const el = document.getElementById(id); return el ? el.value : fallback; };
    const setText = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    setText("sf-preview-logo", val("sf-store-name", db.settings.storeName || DEFAULT_STORE_NAME).trim() || DEFAULT_STORE_NAME);
    setText("sf-preview-subtitle", val("sf-hero-subtitle", ""));
    setText("sf-preview-title-text", val("sf-hero-title", ""));
    setText("sf-preview-desc", val("sf-hero-desc", ""));
    setText("sf-preview-cta", val("sf-hero-cta", ""));
    setText("sf-preview-catalog-label", val("sf-browse-categories", ""));
    setText("sf-preview-footer", val("sf-footer-text", ""));

    STOREFRONT_COLOR_MAP.forEach(({ key, previewId }) => {
        const prevEl = document.getElementById(previewId);
        if (prevEl) prevEl.style.color = storefrontColorDraft[key] || "";
    });

    const sizeVal = Math.min(60, Math.max(20, parseInt(logoDraft.size, 10) || 32));
    setText("sf-logo-size-val", `${sizeVal}px`);
    const prevLogoImg = document.getElementById("sf-preview-logo-img");
    const prevLogoSvg = document.getElementById("sf-preview-logo-default-icon");
    if (prevLogoImg && prevLogoSvg) {
        if (logoDraft.image) {
            prevLogoImg.src = logoDraft.image;
            prevLogoImg.style.height = `${sizeVal}px`;
            prevLogoImg.style.display = "block";
            prevLogoSvg.style.display = "none";
        } else {
            prevLogoImg.src = "";
            prevLogoImg.style.display = "none";
            const iconSize = Math.min(44, sizeVal);
            prevLogoSvg.setAttribute("width", iconSize);
            prevLogoSvg.setAttribute("height", iconSize);
            prevLogoSvg.style.display = "block";
        }
    }

    const prevHero = document.getElementById("sf-preview-hero");
    const prevOv = document.getElementById("sf-preview-hero-overlay");
    if (prevHero) prevHero.style.backgroundImage = heroBgCss(db.settings.heroImage || "");
    if (prevOv) prevOv.style.opacity = (db.settings.heroOverlay !== undefined ? db.settings.heroOverlay : 100) / 100;
}

function fillStorefrontInputs() {
    const storeName = db.settings.storeName || DEFAULT_STORE_NAME;
    const sf = db.settings.storefront || {};
    const savedColors = db.settings.storefrontColors || {};
    storefrontColorDraft = {};
    const nameEl = document.getElementById("sf-store-name");
    if (nameEl) nameEl.value = storeName;

    const logoSrc = db.settings.logoImage || "";
    const logoSize = Math.min(60, Math.max(20, parseInt(db.settings.logoSize, 10) || 32));
    logoDraft = { image: logoSrc, size: logoSize };
    const logoUrlEl = document.getElementById("sf-logo-url");
    if (logoUrlEl) logoUrlEl.value = (logoSrc && !logoSrc.startsWith("data:")) ? logoSrc : "";
    const logoSizeEl = document.getElementById("sf-logo-size");
    if (logoSizeEl) logoSizeEl.value = logoSize;

    STOREFRONT_FIELD_MAP.forEach(({ key, inputId, i18nKey }) => {
        const el = document.getElementById(inputId);
        if (!el) return;
        const custom = sf[key] && sf[key].trim();
        el.value = custom || getDefaultStorefrontText(i18nKey, storeName);
    });
    STOREFRONT_COLOR_MAP.forEach(({ key, inputId, defaultHex }) => {
        storefrontColorDraft[key] = savedColors[key] || "";
        const el = document.getElementById(inputId);
        if (el) el.value = savedColors[key] || defaultHex;
    });
    updateStorefrontPreview();
}

STOREFRONT_COLOR_MAP.forEach(({ key, inputId }) => {
    const el = document.getElementById(inputId);
    if (el) el.addEventListener("input", (e) => { storefrontColorDraft[key] = e.target.value; updateStorefrontPreview(); });
});
document.querySelectorAll(".sf-color-clear").forEach(btn => {
    btn.addEventListener("click", () => {
        const cfg = STOREFRONT_COLOR_MAP.find(c => c.key === btn.dataset.colorKey);
        if (!cfg) return;
        storefrontColorDraft[cfg.key] = "";
        const inputEl = document.getElementById(cfg.inputId);
        if (inputEl) inputEl.value = cfg.defaultHex;
        updateStorefrontPreview();
    });
});
const sfColorsResetBtn = document.getElementById("sf-colors-reset");
if (sfColorsResetBtn) {
    sfColorsResetBtn.addEventListener("click", () => {
        STOREFRONT_COLOR_MAP.forEach(({ key, inputId, defaultHex }) => {
            storefrontColorDraft[key] = "";
            const inputEl = document.getElementById(inputId);
            if (inputEl) inputEl.value = defaultHex;
        });
        updateStorefrontPreview();
    });
}
const sfLogoFileEl = document.getElementById("sf-logo-file");
if (sfLogoFileEl) {
    sfLogoFileEl.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        readOriginalImageFile(file, (dataUrl) => {
            const logoUrlEl = document.getElementById("sf-logo-url");
            if (logoUrlEl) logoUrlEl.value = "";
            logoDraft.image = dataUrl;
            updateStorefrontPreview();
        });
    });
}
const sfLogoUrlEl = document.getElementById("sf-logo-url");
if (sfLogoUrlEl) sfLogoUrlEl.addEventListener("input", (e) => { logoDraft.image = e.target.value.trim(); updateStorefrontPreview(); });
const sfLogoSizeEl = document.getElementById("sf-logo-size");
if (sfLogoSizeEl) sfLogoSizeEl.addEventListener("input", (e) => { logoDraft.size = Math.min(60, Math.max(20, parseInt(e.target.value, 10) || 32)); updateStorefrontPreview(); });
const sfLogoRemoveEl = document.getElementById("sf-logo-remove");
if (sfLogoRemoveEl) {
    sfLogoRemoveEl.addEventListener("click", () => {
        if (sfLogoFileEl) sfLogoFileEl.value = "";
        if (sfLogoUrlEl) sfLogoUrlEl.value = "";
        logoDraft.image = "";
        db.settings = { ...db.settings, logoImage: "" };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تم حذف اللوجو" : "Store logo removed.");
    });
}
["sf-store-name", ...STOREFRONT_FIELD_MAP.map(f => f.inputId)].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", updateStorefrontPreview);
});
const saveStorefrontBtn = document.getElementById("save-storefront-settings");
if (saveStorefrontBtn) {
    saveStorefrontBtn.addEventListener("click", () => {
        const prevStoreName = db.settings.storeName || DEFAULT_STORE_NAME;
        const storeName = document.getElementById("sf-store-name").value.trim() || DEFAULT_STORE_NAME;
        const storefront = {};
        STOREFRONT_FIELD_MAP.forEach(({ key, inputId, i18nKey }) => {
            const raw = document.getElementById(inputId).value.trim();
            const defNew = getDefaultStorefrontText(i18nKey, storeName);
            const defPrev = getDefaultStorefrontText(i18nKey, prevStoreName);
            storefront[key] = (!raw || raw === defNew || raw === defPrev) ? "" : raw;
        });
        db.settings = { ...db.settings, storeName, storefront, storefrontColors: { ...storefrontColorDraft }, logoImage: logoDraft.image, logoSize: logoDraft.size };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تم حفظ تعديلات واجهة المشتري بنجاح" : "Storefront changes saved!");
    });
}
const resetStorefrontBtn = document.getElementById("reset-storefront-settings");
if (resetStorefrontBtn) {
    resetStorefrontBtn.addEventListener("click", () => {
        db.settings = { ...db.settings, storefront: {}, storefrontColors: {} };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تمت استعادة النصوص والألوان الافتراضية" : "Storefront texts & colors reset.");
    });
}

// ---- Checkout Page & Delivery Settings ----
const CHECKOUT_TEXT_FIELDS = [
    { key: "title", inputId: "ck-title", i18nKey: "complete_order" },
    { key: "note", inputId: "ck-note", i18nKey: "" },
    { key: "nameLabel", inputId: "ck-name-label", i18nKey: "label_full_name" },
    { key: "namePlaceholder", inputId: "ck-name-placeholder", i18nKey: "placeholder_name" },
    { key: "phoneLabel", inputId: "ck-phone-label", i18nKey: "label_phone" },
    { key: "phonePlaceholder", inputId: "ck-phone-placeholder", i18nKey: "placeholder_phone" },
    { key: "deliveryChoiceLabel", inputId: "ck-delivery-choice-label", i18nKey: "label_delivery_choice" },
    { key: "deliveryOptionLabel", inputId: "ck-delivery-opt-label", i18nKey: "opt_delivery" },
    { key: "pickupOptionLabel", inputId: "ck-pickup-opt-label", i18nKey: "opt_pickup" },
    { key: "addressLabel", inputId: "ck-address-label", i18nKey: "label_delivery_address" },
    { key: "addressPlaceholder", inputId: "ck-address-placeholder", i18nKey: "placeholder_address" },
    { key: "submitBtnText", inputId: "ck-submit-text", i18nKey: "place_order" },
    { key: "successMessage", inputId: "ck-success-msg", i18nKey: "ck_default_success" }
];

const EGYPT_GOVERNORATES = [
    { key: "Damietta", en: "Damietta", ar: "دمياط" },
    { key: "Cairo", en: "Cairo", ar: "القاهرة" },
    { key: "Giza", en: "Giza", ar: "الجيزة" },
    { key: "Alexandria", en: "Alexandria", ar: "الإسكندرية" },
    { key: "Dakahlia", en: "Dakahlia", ar: "الدقهلية" },
    { key: "Port Said", en: "Port Said", ar: "بورسعيد" },
    { key: "Ismailia", en: "Ismailia", ar: "الإسماعيلية" },
    { key: "Suez", en: "Suez", ar: "السويس" },
    { key: "Sharqia", en: "Sharqia", ar: "الشرقية" },
    { key: "Gharbia", en: "Gharbia", ar: "الغربية" },
    { key: "Qalyubia", en: "Qalyubia", ar: "القليوبية" },
    { key: "Monufia", en: "Monufia", ar: "المنوفية" },
    { key: "Beheira", en: "Beheira", ar: "البحيرة" },
    { key: "Kafr El Sheikh", en: "Kafr El Sheikh", ar: "كفر الشيخ" },
    { key: "Fayoum", en: "Fayoum", ar: "الفيوم" },
    { key: "Beni Suef", en: "Beni Suef", ar: "بني سويف" },
    { key: "Minya", en: "Minya", ar: "المنيا" },
    { key: "Assiut", en: "Assiut", ar: "أسيوط" },
    { key: "Sohag", en: "Sohag", ar: "سوهاج" },
    { key: "Qena", en: "Qena", ar: "قنا" },
    { key: "Luxor", en: "Luxor", ar: "الأقصر" },
    { key: "Aswan", en: "Aswan", ar: "أسوان" },
    { key: "Red Sea", en: "Red Sea", ar: "البحر الأحمر" },
    { key: "Matrouh", en: "Matrouh", ar: "مطروح" },
    { key: "New Valley", en: "New Valley", ar: "الوادي الجديد" },
    { key: "North Sinai", en: "North Sinai", ar: "شمال سيناء" },
    { key: "South Sinai", en: "South Sinai", ar: "جنوب سيناء" }
];

function getGovernorateLabel(govKey) {
    const found = EGYPT_GOVERNORATES.find(g => g.key === govKey);
    if (!found) return govKey || "";
    return currentLanguage === "ar" ? found.ar : found.en;
}

function getGovernorateDeliveryFee(governorate, cfg = getDeliveryConfig()) {
    if (governorate && cfg.governorateFees && Object.prototype.hasOwnProperty.call(cfg.governorateFees, governorate)) {
        const custom = parseFloat(cfg.governorateFees[governorate]);
        if (!Number.isNaN(custom) && custom >= 0) return custom;
    }
    return cfg.deliveryFee;
}

function renderGovernorateFeesInputs(govFees = {}, defaultFee = 50) {
    const grid = document.getElementById("ck-governorate-fees-grid");
    if (!grid) return;
    const isAr = currentLanguage === "ar";
    const defLabel = isAr ? `افتراضي (${defaultFee})` : `Default (${defaultFee})`;
    grid.innerHTML = EGYPT_GOVERNORATES.map(g => {
        const hasVal = govFees && Object.prototype.hasOwnProperty.call(govFees, g.key) && govFees[g.key] !== "" && govFees[g.key] !== null && govFees[g.key] !== undefined;
        const val = hasVal ? govFees[g.key] : "";
        const label = isAr ? g.ar : g.en;
        const isDamietta = g.key === "Damietta";
        return `
            <div class="gov-fee-item ${isDamietta ? "is-damietta" : ""}">
                <label for="ck-gov-fee-${g.key.replace(/\s+/g, "-")}">${escapeHtml(label)}${isDamietta ? (isAr ? " ★" : " ★") : ""}</label>
                <input type="number" class="ck-gov-fee-input" id="ck-gov-fee-${g.key.replace(/\s+/g, "-")}" data-gov="${escapeHtml(g.key)}" min="0" step="0.01" value="${escapeHtml(String(val))}" placeholder="${escapeHtml(defLabel)}">
            </div>
        `;
    }).join("");
}

function renderCheckoutGovernorates(preferredGov = "Damietta") {
    const sel = document.getElementById("checkout-governorate");
    if (!sel) return;
    const cfg = getDeliveryConfig();
    const isAr = currentLanguage === "ar";
    const currentVal = sel.value || preferredGov || "Damietta";
    sel.innerHTML = EGYPT_GOVERNORATES.map(g => {
        const fee = getGovernorateDeliveryFee(g.key, cfg);
        const feeTxt = fee > 0 ? formatPrice(fee) : (isAr ? "مجاناً" : "Free");
        const label = isAr ? g.ar : g.en;
        return `<option value="${escapeHtml(g.key)}">${escapeHtml(label)} (${escapeHtml(feeTxt)})</option>`;
    }).join("");
    if (EGYPT_GOVERNORATES.some(g => g.key === currentVal)) {
        sel.value = currentVal;
    } else {
        sel.value = "Damietta";
    }
}

function getDeliveryConfig() {
    const c = (db.settings && db.settings.checkout) || {};
    const parsedFee = parseFloat(c.deliveryFee);
    const parsedFree = parseFloat(c.freeDeliveryThreshold);
    const parsedCodFee = parseFloat(c.codFee);
    const rawGovFees = (c.governorateFees && typeof c.governorateFees === "object") ? c.governorateFees : {};
    const governorateFees = {};
    Object.keys(rawGovFees).forEach(k => {
        const v = parseFloat(rawGovFees[k]);
        if (!Number.isNaN(v) && v >= 0) governorateFees[k] = v;
    });
    return {
        deliveryFee: (c.deliveryFee !== undefined && c.deliveryFee !== "" && !Number.isNaN(parsedFee)) ? Math.max(0, parsedFee) : 50,
        governorateFees,
        freeDeliveryThreshold: (c.freeDeliveryThreshold !== undefined && c.freeDeliveryThreshold !== "" && !Number.isNaN(parsedFree)) ? Math.max(0, parsedFree) : 0,
        codFee: (c.codFee !== undefined && c.codFee !== "" && !Number.isNaN(parsedCodFee)) ? Math.max(0, parsedCodFee) : 10,
        allowPickup: c.allowPickup !== undefined ? Boolean(c.allowPickup) : true,
        requireAddress: c.requireAddress !== undefined ? Boolean(c.requireAddress) : true,
        payCod: c.payCod !== undefined ? Boolean(c.payCod) : true,
        payCard: c.payCard !== undefined ? Boolean(c.payCard) : true,
        payInstaPay: c.payInstaPay !== undefined ? Boolean(c.payInstaPay) : true,
        payVodafone: c.payVodafone !== undefined ? Boolean(c.payVodafone) : true,
        instapayAccount: c.instapayAccount || "",
        vodafoneNumber: c.vodafoneNumber || "",
        cardNote: c.cardNote || "",
        cardUrl: c.cardUrl || "",
        instapayUrl: c.instapayUrl || "",
        vodafoneUrl: c.vodafoneUrl || "",
        payAutoRedirect: Boolean(c.payAutoRedirect),
        title: c.title || "", note: c.note || "", nameLabel: c.nameLabel || "", namePlaceholder: c.namePlaceholder || "",
        phoneLabel: c.phoneLabel || "", phonePlaceholder: c.phonePlaceholder || "", deliveryChoiceLabel: c.deliveryChoiceLabel || "",
        deliveryOptionLabel: c.deliveryOptionLabel || "", pickupOptionLabel: c.pickupOptionLabel || "",
        addressLabel: c.addressLabel || "", addressPlaceholder: c.addressPlaceholder || "", submitBtnText: c.submitBtnText || "", successMessage: c.successMessage || ""
    };
}

function calcDeliveryFee(subtotal, deliveryType = "Delivery", governorate = "") {
    if (subtotal <= 0 || deliveryType !== "Delivery") return 0;
    const cfg = getDeliveryConfig();
    if (cfg.freeDeliveryThreshold > 0 && subtotal >= cfg.freeDeliveryThreshold) return 0;
    return getGovernorateDeliveryFee(governorate, cfg);
}

function getCheckoutDefaultText(i18nKey) {
    if (!i18nKey) return "";
    return (TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage][i18nKey]) || "";
}

function formatDeliveryOptionText(baseLabel, fee) {
    return fee > 0 ? `${baseLabel} (+${formatPrice(fee)})` : `${baseLabel} (${currentLanguage === "ar" ? "مجاناً" : "Free"})`;
}

function applyCheckoutSettings() {
    const cfg = getDeliveryConfig();
    const setText = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    const setPh = (id, txt) => { const el = document.getElementById(id); if (el) el.setAttribute("placeholder", txt); };
    const resolveCheckoutText = (customVal, i18nKey) => {
        const custom = customVal && customVal.trim();
        const enDefault = (TRANSLATIONS.en && TRANSLATIONS.en[i18nKey]) || "";
        if (!custom || (enDefault && custom === enDefault)) {
            return getCheckoutDefaultText(i18nKey);
        }
        return custom;
    };

    setText("checkout-modal-title", resolveCheckoutText(cfg.title, "complete_order"));
    const noteEl = document.getElementById("checkout-custom-note");
    if (noteEl) {
        if (cfg.note && cfg.note.trim()) { noteEl.textContent = cfg.note.trim(); noteEl.style.display = "block"; }
        else { noteEl.textContent = ""; noteEl.style.display = "none"; }
    }
    setText("checkout-name-label", resolveCheckoutText(cfg.nameLabel, "label_full_name"));
    setPh("checkout-name", resolveCheckoutText(cfg.namePlaceholder, "placeholder_name"));
    setText("checkout-phone-label", resolveCheckoutText(cfg.phoneLabel, "label_phone"));
    setPh("checkout-phone", resolveCheckoutText(cfg.phonePlaceholder, "placeholder_phone"));
    setText("checkout-delivery-label", resolveCheckoutText(cfg.deliveryChoiceLabel, "label_delivery_choice"));

    const deliveryBase = resolveCheckoutText(cfg.deliveryOptionLabel, "opt_delivery");
    setText("checkout-opt-delivery", formatDeliveryOptionText(deliveryBase, cfg.deliveryFee));
    setText("checkout-opt-pickup", resolveCheckoutText(cfg.pickupOptionLabel, "opt_pickup"));

    const pickupOpt = document.getElementById("checkout-opt-pickup");
    const deliverySelect = document.getElementById("checkout-delivery-type");
    if (pickupOpt && deliverySelect) {
        pickupOpt.style.display = cfg.allowPickup ? "" : "none";
        pickupOpt.disabled = !cfg.allowPickup;
        if (!cfg.allowPickup && deliverySelect.value === "PickUp") deliverySelect.value = "Delivery";
    }
    setText("checkout-address-label", resolveCheckoutText(cfg.addressLabel, "label_delivery_address"));
    setPh("checkout-address", resolveCheckoutText(cfg.addressPlaceholder, "placeholder_address"));

    const payEnabled = {
        COD: cfg.payCod,
        Card: cfg.payCard,
        InstaPay: cfg.payInstaPay,
        VodafoneCash: cfg.payVodafone
    };
    const payOptions = document.querySelectorAll("#checkout-payment-methods .payment-method-option");
    let firstVisibleRadio = null;
    let checkedVisible = false;
    payOptions.forEach(opt => {
        const key = opt.getAttribute("data-pay");
        const enabled = payEnabled[key] !== false;
        opt.style.display = enabled ? "flex" : "none";
        const radio = opt.querySelector('input[type="radio"]');
        if (radio) {
            radio.disabled = !enabled;
            if (enabled && !firstVisibleRadio) firstVisibleRadio = radio;
            if (enabled && radio.checked) checkedVisible = true;
        }
    });
    if (!checkedVisible && firstVisibleRadio) {
        firstVisibleRadio.checked = true;
    }
    updateCheckoutPaymentUI();
    updateCheckoutModalTotals();
}

function sanitizePaymentUrl(raw) {
    const trimmed = (raw || "").trim();
    if (!trimmed) return "";
    return /^https?:\/\//i.test(trimmed) ? trimmed : "";
}

function getPaymentRedirectUrl(method, cfg = getDeliveryConfig()) {
    if (method === "Card") return sanitizePaymentUrl(cfg.cardUrl);
    if (method === "InstaPay") return sanitizePaymentUrl(cfg.instapayUrl);
    if (method === "VodafoneCash") return sanitizePaymentUrl(cfg.vodafoneUrl);
    return "";
}

function updateCheckoutPaymentUI() {
    const cfg = getDeliveryConfig();
    const isAr = currentLanguage === "ar";
    const options = document.querySelectorAll("#checkout-payment-methods .payment-method-option");
    let selected = "COD";
    options.forEach(opt => {
        const radio = opt.querySelector('input[type="radio"]');
        const active = Boolean(radio && radio.checked && !radio.disabled);
        opt.classList.toggle("selected", active);
        if (active) selected = radio.value;
    });

    const detailsBox = document.getElementById("checkout-payment-details");
    const refGroup = document.getElementById("checkout-payment-ref-group");
    if (refGroup) {
        refGroup.style.display = (selected === "InstaPay" || selected === "VodafoneCash") ? "block" : "none";
    }
    if (!detailsBox) return;

    const copyLabel = getCheckoutDefaultText("copy_btn") || (isAr ? "نسخ" : "Copy");
    const renderAccountRow = (val) => `
        <div class="payment-account-row">
            <span>${escapeHtml(val)}</span>
            <button type="button" class="payment-copy-btn" data-copy-val="${escapeHtml(val)}">${escapeHtml(copyLabel)}</button>
        </div>
    `;
    const payUrl = getPaymentRedirectUrl(selected, cfg);
    const redirectHint = payUrl
        ? `<div style="color:var(--primary); font-weight:600; font-size:0.8rem;">🔗 ${isAr ? "سيظهر لك رابط الدفع مباشرة بعد تأكيد الطلب." : "A direct payment link will open/appear right after placing your order."}</div>`
        : "";

    if (selected === "COD") {
        detailsBox.style.display = "flex";
        detailsBox.innerHTML = `<div>${isAr ? "💵 الدفع كاش عند الاستلام." : "💵 Pay in cash upon delivery or pickup."}</div>`;
    } else if (selected === "Card") {
        detailsBox.style.display = "flex";
        const customNote = (cfg.cardNote || "").trim();
        detailsBox.innerHTML = `
            <div>💳 ${escapeHtml(customNote || (isAr ? "متاح الدفع ببطاقة الفيزا / الماستركارد عند الاستلام أو عبر رابط الدفع الذي يرسله المتجر." : "Pay by Visa / Mastercard on delivery or via the payment link shared by the store."))}</div>
            ${redirectHint}
        `;
    } else if (selected === "InstaPay") {
        detailsBox.style.display = "flex";
        const acct = (cfg.instapayAccount || "").trim();
        detailsBox.innerHTML = `
            <div>${isAr ? "⚡ حوّل إجمالي الطلب عبر <strong>إنستا باي (InstaPay)</strong> ثم أرفق صورة التحويل عبر الواتساب:" : "⚡ Transfer the order total via <strong>InstaPay</strong> and share the screenshot on WhatsApp:"}</div>
            ${acct ? renderAccountRow(acct) : (!payUrl ? `<div style="color:var(--text-muted); font-size:0.8rem;">${isAr ? "سيتم تزويدك بحساب إنستا باي عبر الواتساب فور تأكيد الطلب." : "InstaPay account details will be shared via WhatsApp upon confirmation."}</div>` : "")}
            ${redirectHint}
        `;
    } else if (selected === "VodafoneCash") {
        detailsBox.style.display = "flex";
        const num = (cfg.vodafoneNumber || "").trim();
        detailsBox.innerHTML = `
            <div>${isAr ? "📱 حوّل إجمالي الطلب عبر <strong>فودافون كاش</strong> ثم أرفق صورة التحويل عبر الواتساب:" : "📱 Transfer the order total via <strong>Vodafone Cash</strong> and share the screenshot on WhatsApp:"}</div>
            ${num ? renderAccountRow(num) : (!payUrl ? `<div style="color:var(--text-muted); font-size:0.8rem;">${isAr ? "سيتم تزويدك برقم فودافون كاش عبر الواتساب فور تأكيد الطلب." : "Vodafone Cash number will be shared via WhatsApp upon confirmation."}</div>` : "")}
            ${redirectHint}
        `;
    } else {
        detailsBox.style.display = "none";
        detailsBox.innerHTML = "";
    }
}

document.querySelectorAll('input[name="checkout-payment-method"]').forEach(radio => {
    radio.addEventListener("change", () => {
        updateCheckoutPaymentUI();
        updateCheckoutModalTotals();
    });
});

const ckPaymentDetailsEl = document.getElementById("checkout-payment-details");
if (ckPaymentDetailsEl) {
    ckPaymentDetailsEl.addEventListener("click", (e) => {
        const btn = e.target.closest(".payment-copy-btn");
        if (!btn) return;
        const val = btn.getAttribute("data-copy-val") || "";
        if (!val) return;
        const notifyCopied = () => {
            showToast(getCheckoutDefaultText("copied_toast") || (currentLanguage === "ar" ? "تم النسخ!" : "Copied!"));
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(val).then(notifyCopied).catch(() => {});
        } else {
            const ta = document.createElement("textarea");
            ta.value = val;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            try {
                if (document.execCommand("copy")) notifyCopied();
            } catch (_) { /* ignore */ }
            document.body.removeChild(ta);
        }
    });
}

function updateCheckoutPreview() {
    const val = (id) => { const el = document.getElementById(id); return el ? el.value : ""; };
    const setText = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    const setPh = (id, txt) => { const el = document.getElementById(id); if (el) el.setAttribute("placeholder", txt); };
    const fee = Math.max(0, parseFloat(val("ck-delivery-fee")) || 0);
    const allowPickup = Boolean(document.getElementById("ck-allow-pickup")?.checked);
    setText("ck-preview-title", val("ck-title"));
    const noteText = val("ck-note").trim();
    const prevNote = document.getElementById("ck-preview-note");
    if (prevNote) { prevNote.textContent = noteText; prevNote.style.display = noteText ? "block" : "none"; }
    setText("ck-preview-name-label", val("ck-name-label"));
    setPh("ck-preview-name-input", val("ck-name-placeholder"));
    setText("ck-preview-phone-label", val("ck-phone-label"));
    setPh("ck-preview-phone-input", val("ck-phone-placeholder"));
    setText("ck-preview-delivery-label", val("ck-delivery-choice-label"));
    setText("ck-preview-delivery-opt", formatDeliveryOptionText(val("ck-delivery-opt-label") || getCheckoutDefaultText("opt_delivery"), fee));
    const prevPickup = document.getElementById("ck-preview-pickup-opt");
    if (prevPickup) { prevPickup.textContent = val("ck-pickup-opt-label"); prevPickup.style.display = allowPickup ? "" : "none"; }
    setText("ck-preview-address-label", val("ck-address-label"));
    setPh("ck-preview-address-input", val("ck-address-placeholder"));
    const previewPayEl = document.getElementById("ck-preview-payment-methods");
    if (previewPayEl) {
        const badges = [];
        if (document.getElementById("ck-pay-cod")?.checked) badges.push(`💵 ${getCheckoutDefaultText("pay_cod_label") || "Cash"}`);
        if (document.getElementById("ck-pay-card")?.checked) badges.push(`💳 ${getCheckoutDefaultText("pay_card_label") || "Visa / Card"}`);
        if (document.getElementById("ck-pay-instapay")?.checked) badges.push(`⚡ ${getCheckoutDefaultText("pay_instapay_label") || "InstaPay"}`);
        if (document.getElementById("ck-pay-vodafone")?.checked) badges.push(`📱 ${getCheckoutDefaultText("pay_vodafone_label") || "Vodafone Cash"}`);
        previewPayEl.innerHTML = badges.map(b => `<span style="font-size:0.75rem; padding:0.25rem 0.6rem; border-radius:8px; border:1px solid var(--border-color); background:var(--bg-base);">${escapeHtml(b)}</span>`).join("");
    }
    setText("ck-preview-submit-btn", `${val("ck-submit-text") || getCheckoutDefaultText("place_order")} (${formatPrice(fee)})`);
}

function fillCheckoutSettingsInputs() {
    const cfg = getDeliveryConfig();
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set("ck-delivery-fee", cfg.deliveryFee);
    set("ck-free-above", cfg.freeDeliveryThreshold);
    set("ck-cod-fee", cfg.codFee);
    renderGovernorateFeesInputs(cfg.governorateFees, cfg.deliveryFee);
    const allowEl = document.getElementById("ck-allow-pickup");
    if (allowEl) allowEl.checked = cfg.allowPickup;
    const reqEl = document.getElementById("ck-require-address");
    if (reqEl) reqEl.checked = cfg.requireAddress;
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = v; };
    setChk("ck-pay-cod", cfg.payCod);
    setChk("ck-pay-card", cfg.payCard);
    setChk("ck-pay-instapay", cfg.payInstaPay);
    setChk("ck-pay-vodafone", cfg.payVodafone);
    set("ck-instapay-account", cfg.instapayAccount);
    set("ck-vodafone-number", cfg.vodafoneNumber);
    set("ck-card-note", cfg.cardNote);
    set("ck-card-url", cfg.cardUrl);
    set("ck-instapay-url", cfg.instapayUrl);
    set("ck-vodafone-url", cfg.vodafoneUrl);
    setChk("ck-pay-auto-redirect", cfg.payAutoRedirect);
    CHECKOUT_TEXT_FIELDS.forEach(({ key, inputId, i18nKey }) => {
        const custom = cfg[key] && cfg[key].trim();
        set(inputId, custom || getCheckoutDefaultText(i18nKey));
    });
    updateCheckoutPreview();
}

["ck-delivery-fee", "ck-free-above", "ck-cod-fee", "ck-instapay-account", "ck-vodafone-number", "ck-card-note", "ck-card-url", "ck-instapay-url", "ck-vodafone-url", ...CHECKOUT_TEXT_FIELDS.map(f => f.inputId)].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", updateCheckoutPreview);
});
["ck-allow-pickup", "ck-require-address", "ck-pay-cod", "ck-pay-card", "ck-pay-instapay", "ck-pay-vodafone", "ck-pay-auto-redirect"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("change", updateCheckoutPreview);
});

const saveCheckoutBtn = document.getElementById("save-checkout-settings");
if (saveCheckoutBtn) {
    saveCheckoutBtn.addEventListener("click", () => {
        const parsedFee = parseFloat(document.getElementById("ck-delivery-fee").value);
        const parsedFree = parseFloat(document.getElementById("ck-free-above").value);
        const parsedCodFee = parseFloat(document.getElementById("ck-cod-fee")?.value);
        const payCod = Boolean(document.getElementById("ck-pay-cod")?.checked);
        const payCard = Boolean(document.getElementById("ck-pay-card")?.checked);
        const payInstaPay = Boolean(document.getElementById("ck-pay-instapay")?.checked);
        const payVodafone = Boolean(document.getElementById("ck-pay-vodafone")?.checked);
        if (!payCod && !payCard && !payInstaPay && !payVodafone) {
            showToast(currentLanguage === "ar" ? "يجب تفعيل طريقة دفع واحدة على الأقل" : "Please enable at least one payment method.", "danger");
            return;
        }
        const governorateFees = {};
        document.querySelectorAll(".ck-gov-fee-input").forEach(inp => {
            const gov = inp.getAttribute("data-gov");
            const raw = inp.value.trim();
            if (gov && raw !== "") {
                const v = parseFloat(raw);
                if (!Number.isNaN(v) && v >= 0) governorateFees[gov] = v;
            }
        });
        const checkout = {
            deliveryFee: Number.isNaN(parsedFee) ? 0 : Math.max(0, parsedFee),
            governorateFees,
            freeDeliveryThreshold: Number.isNaN(parsedFree) ? 0 : Math.max(0, parsedFree),
            codFee: Number.isNaN(parsedCodFee) ? 10 : Math.max(0, parsedCodFee),
            allowPickup: Boolean(document.getElementById("ck-allow-pickup")?.checked),
            requireAddress: Boolean(document.getElementById("ck-require-address")?.checked),
            payCod,
            payCard,
            payInstaPay,
            payVodafone,
            instapayAccount: (document.getElementById("ck-instapay-account")?.value || "").trim(),
            vodafoneNumber: (document.getElementById("ck-vodafone-number")?.value || "").trim(),
            cardNote: (document.getElementById("ck-card-note")?.value || "").trim(),
            cardUrl: sanitizePaymentUrl(document.getElementById("ck-card-url")?.value),
            instapayUrl: sanitizePaymentUrl(document.getElementById("ck-instapay-url")?.value),
            vodafoneUrl: sanitizePaymentUrl(document.getElementById("ck-vodafone-url")?.value),
            payAutoRedirect: Boolean(document.getElementById("ck-pay-auto-redirect")?.checked)
        };
        CHECKOUT_TEXT_FIELDS.forEach(({ key, inputId, i18nKey }) => {
            const raw = document.getElementById(inputId).value.trim();
            const def = getCheckoutDefaultText(i18nKey);
            checkout[key] = (!raw || (def && raw === def)) ? "" : raw;
        });
        db.settings = { ...db.settings, checkout };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تم حفظ إعدادات الدفع والتوصيل!" : "Checkout & delivery settings saved!");
    });
}
const resetCheckoutBtn = document.getElementById("reset-checkout-settings");
if (resetCheckoutBtn) {
    resetCheckoutBtn.addEventListener("click", () => {
        db.settings = { ...db.settings, checkout: {} };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تمت استعادة إعدادات الدفع" : "Checkout settings reset.");
    });
}

// ---- Invoice / Receipt Settings ----
const RECEIPT_TEXT_FIELDS = [
    { key: "storeName", inputId: "rc-store-name", i18nKey: "" },
    { key: "subtitle", inputId: "rc-subtitle", i18nKey: "receipt_sub" },
    { key: "address", inputId: "rc-address", i18nKey: "receipt_address" },
    { key: "phone", inputId: "rc-phone", i18nKey: "" },
    { key: "extraHeader", inputId: "rc-extra-header", i18nKey: "" },
    { key: "cashierName", inputId: "rc-cashier", i18nKey: "" },
    { key: "taxLabel", inputId: "rc-tax-label", i18nKey: "receipt_tax" },
    { key: "totalLabel", inputId: "rc-total-label", i18nKey: "receipt_total_amount" },
    { key: "thanksMessage", inputId: "rc-thanks", i18nKey: "receipt_thanks" },
    { key: "exchangePolicy", inputId: "rc-policy", i18nKey: "receipt_exchange_policy" },
    { key: "footerNote", inputId: "rc-footer-note", i18nKey: "" }
];
const RECEIPT_TOGGLE_FIELDS = [
    { key: "showLogo", inputId: "rc-show-logo", def: true },
    { key: "showOrderId", inputId: "rc-show-order-id", def: true },
    { key: "showDate", inputId: "rc-show-date", def: true },
    { key: "showCashier", inputId: "rc-show-cashier", def: true },
    { key: "showCustomer", inputId: "rc-show-customer", def: true },
    { key: "showVariants", inputId: "rc-show-variants", def: true },
    { key: "showTax", inputId: "rc-show-tax", def: true }
];

function getReceiptConfig() {
    const r = (db.settings && db.settings.receipt) || {};
    const cfg = {
        storeName: r.storeName || "", subtitle: r.subtitle || "", address: r.address || "",
        phone: r.phone !== undefined ? r.phone : "Tel: +20 2 555-0199",
        extraHeader: r.extraHeader || "", cashierName: r.cashierName !== undefined ? r.cashierName : "Store Admin",
        taxLabel: r.taxLabel || "", totalLabel: r.totalLabel || "", thanksMessage: r.thanksMessage || "",
        exchangePolicy: r.exchangePolicy || "", footerNote: r.footerNote || "",
        paperWidth: r.paperWidth || "400", fontSize: r.fontSize || "12"
    };
    RECEIPT_TOGGLE_FIELDS.forEach(({ key, def }) => { cfg[key] = r[key] !== undefined ? Boolean(r[key]) : def; });
    return cfg;
}

function getReceiptDefaultText(i18nKey, key) {
    if (key === "storeName") return db.settings.storeName || DEFAULT_STORE_NAME;
    if (key === "phone") return "Tel: +20 2 555-0199";
    if (key === "cashierName") return "Store Admin";
    if (key === "thanksMessage") {
        const brand = (db.settings.storeName || DEFAULT_STORE_NAME).trim();
        return currentLanguage === "ar" ? `شكرًا لتسوقكم من ${brand}!` : `Thank you for shopping at ${brand}!`;
    }
    if (key === "taxLabel") {
        const rate = db.settings.taxRate !== undefined ? db.settings.taxRate : 0;
        return currentLanguage === "ar" ? `ضريبة المبيعات (${rate}%)` : `Sales Tax (${rate}%)`;
    }
    return i18nKey ? ((TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage][i18nKey]) || "") : "";
}

function applyReceiptSettings() {
    const cfg = getReceiptConfig();
    const setText = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    const setShow = (id, show, displayType = "block") => { const el = document.getElementById(id); if (el) el.style.display = show ? displayType : "none"; };
    const modalBox = document.querySelector(".receipt-modal-box");
    const printArea = document.getElementById("receipt-print-area");
    if (modalBox) modalBox.style.maxWidth = `${cfg.paperWidth}px`;
    if (printArea) printArea.style.fontSize = `${cfg.fontSize}px`;

    const logoImg = document.getElementById("receipt-logo-img");
    if (logoImg) {
        if (cfg.showLogo && db.settings.logoImage) { logoImg.src = db.settings.logoImage; logoImg.style.display = "block"; }
        else { logoImg.src = ""; logoImg.style.display = "none"; }
    }
    setText("receipt-store-name", (cfg.storeName && cfg.storeName.trim()) || getReceiptDefaultText("", "storeName"));
    const subText = (cfg.subtitle && cfg.subtitle.trim()) || getReceiptDefaultText("receipt_sub", "subtitle");
    setText("receipt-store-sub", subText); setShow("receipt-store-sub", Boolean(subText));
    const addrText = (cfg.address && cfg.address.trim()) || getReceiptDefaultText("receipt_address", "address");
    setText("receipt-store-info", addrText); setShow("receipt-store-info", Boolean(addrText));
    const phoneText = cfg.phone !== undefined ? cfg.phone.trim() : "Tel: +20 2 555-0199";
    setText("receipt-store-phone", phoneText); setShow("receipt-store-phone", Boolean(phoneText));
    const extraText = (cfg.extraHeader && cfg.extraHeader.trim()) || "";
    setText("receipt-extra-header", extraText); setShow("receipt-extra-header", Boolean(extraText));
    setText("receipt-cashier", (cfg.cashierName && cfg.cashierName.trim()) || "Store Admin");
    setShow("receipt-meta-order-row", cfg.showOrderId);
    setShow("receipt-meta-date-row", cfg.showDate);
    setShow("receipt-meta-cashier-row", cfg.showCashier);
    setShow("receipt-meta-customer-row", cfg.showCustomer);
    setShow("receipt-tax-line", cfg.showTax, "flex");
    setText("receipt-tax-label", (cfg.taxLabel && cfg.taxLabel.trim()) || getReceiptDefaultText("receipt_tax", "taxLabel"));
    setText("receipt-total-label", (cfg.totalLabel && cfg.totalLabel.trim()) || getReceiptDefaultText("receipt_total_amount", "totalLabel"));
    setText("receipt-thanks", (cfg.thanksMessage && cfg.thanksMessage.trim()) || getReceiptDefaultText("receipt_thanks", "thanksMessage"));
    setText("receipt-exchange-policy", (cfg.exchangePolicy && cfg.exchangePolicy.trim()) || getReceiptDefaultText("receipt_exchange_policy", "exchangePolicy"));
    const footerNote = (cfg.footerNote && cfg.footerNote.trim()) || "";
    setText("receipt-footer-note", footerNote); setShow("receipt-footer-note", Boolean(footerNote));
}

function updateReceiptPreview() {
    const val = (id) => { const el = document.getElementById(id); return el ? el.value : ""; };
    const chk = (id) => Boolean(document.getElementById(id)?.checked);
    const setText = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    const setShow = (id, show, displayType = "block") => { const el = document.getElementById(id); if (el) el.style.display = show ? displayType : "none"; };
    const box = document.getElementById("rc-preview-box");
    if (box) { box.style.maxWidth = `${val("rc-paper-width") || "400"}px`; box.style.fontSize = `${val("rc-font-size") || "12"}px`; }
    const prevLogo = document.getElementById("rc-preview-logo-img");
    if (prevLogo) {
        if (chk("rc-show-logo") && db.settings.logoImage) { prevLogo.src = db.settings.logoImage; prevLogo.style.display = "block"; }
        else { prevLogo.src = ""; prevLogo.style.display = "none"; }
    }
    setText("rc-preview-store-name", val("rc-store-name") || db.settings.storeName || DEFAULT_STORE_NAME);
    setText("rc-preview-subtitle", val("rc-subtitle")); setShow("rc-preview-subtitle", Boolean(val("rc-subtitle").trim()));
    setText("rc-preview-address", val("rc-address")); setShow("rc-preview-address", Boolean(val("rc-address").trim()));
    setText("rc-preview-phone", val("rc-phone")); setShow("rc-preview-phone", Boolean(val("rc-phone").trim()));
    setText("rc-preview-extra-header", val("rc-extra-header")); setShow("rc-preview-extra-header", Boolean(val("rc-extra-header").trim()));
    setText("rc-preview-cashier-val", val("rc-cashier") || "Store Admin");
    setShow("rc-preview-meta-order", chk("rc-show-order-id"));
    setShow("rc-preview-meta-date", chk("rc-show-date"));
    setShow("rc-preview-meta-cashier", chk("rc-show-cashier"));
    setShow("rc-preview-meta-customer", chk("rc-show-customer"));
    setShow("rc-preview-variants", chk("rc-show-variants"));
    setShow("rc-preview-tax-line", chk("rc-show-tax"), "flex");
    setText("rc-preview-tax-label", val("rc-tax-label"));
    setText("rc-preview-total-label", val("rc-total-label"));
    setText("rc-preview-thanks", val("rc-thanks"));
    setText("rc-preview-policy", val("rc-policy"));
    setText("rc-preview-footer-note", val("rc-footer-note")); setShow("rc-preview-footer-note", Boolean(val("rc-footer-note").trim()));
}

function fillReceiptSettingsInputs() {
    const cfg = getReceiptConfig();
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    RECEIPT_TEXT_FIELDS.forEach(({ key, inputId, i18nKey }) => {
        if (key === "phone" || key === "cashierName") set(inputId, cfg[key]);
        else { const custom = cfg[key] && cfg[key].trim(); set(inputId, custom || getReceiptDefaultText(i18nKey, key)); }
    });
    RECEIPT_TOGGLE_FIELDS.forEach(({ key, inputId }) => { const el = document.getElementById(inputId); if (el) el.checked = cfg[key]; });
    set("rc-paper-width", cfg.paperWidth);
    set("rc-font-size", cfg.fontSize);
    updateReceiptPreview();
}

RECEIPT_TEXT_FIELDS.map(f => f.inputId).forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener("input", updateReceiptPreview); });
[...RECEIPT_TOGGLE_FIELDS.map(f => f.inputId), "rc-paper-width", "rc-font-size"].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener("change", updateReceiptPreview); });

const saveReceiptBtn = document.getElementById("save-receipt-settings");
if (saveReceiptBtn) {
    saveReceiptBtn.addEventListener("click", () => {
        const receipt = { paperWidth: document.getElementById("rc-paper-width")?.value || "400", fontSize: document.getElementById("rc-font-size")?.value || "12" };
        RECEIPT_TOGGLE_FIELDS.forEach(({ key, inputId }) => { receipt[key] = Boolean(document.getElementById(inputId)?.checked); });
        RECEIPT_TEXT_FIELDS.forEach(({ key, inputId, i18nKey }) => {
            const raw = document.getElementById(inputId).value.trim();
            if (["phone", "cashierName", "extraHeader", "footerNote"].includes(key)) receipt[key] = raw;
            else { const def = getReceiptDefaultText(i18nKey, key); receipt[key] = (!raw || (def && raw === def)) ? "" : raw; }
        });
        db.settings = { ...db.settings, receipt };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تم حفظ إعدادات الفاتورة!" : "Invoice settings saved!");
    });
}
const resetReceiptBtn = document.getElementById("reset-receipt-settings");
if (resetReceiptBtn) {
    resetReceiptBtn.addEventListener("click", () => {
        db.settings = { ...db.settings, receipt: {} };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تمت استعادة إعدادات الفاتورة" : "Invoice settings reset.");
    });
}

// --- WHATSAPP ORDER STATUS MESSAGES ---
const WHATSAPP_MESSAGE_FIELDS = [
    { status: "Pending", inputId: "wa-msg-pending" },
    { status: "Accepted", inputId: "wa-msg-accepted" },
    { status: "Prepared", inputId: "wa-msg-prepared" },
    { status: "Delivered", inputId: "wa-msg-delivered" },
    { status: "Cancelled", inputId: "wa-msg-cancelled" }
];

function getWhatsAppMessagesConfig() {
    return (db.settings && db.settings.whatsappMessages) || {};
}

function getDefaultWhatsAppMessage(status) {
    const isAr = currentLanguage === "ar";
    const defaults = isAr ? {
        Pending: "مرحباً {customer_name}، تم استلام طلبك #{order_id} بنجاح من {store_name} وهو الآن قيد المراجعة. الإجمالي: {total}",
        Accepted: "مرحباً {customer_name}، تم قبول طلبك #{order_id} من {store_name} وجارٍ البدء في تجهيزه.",
        Prepared: "مرحباً {customer_name}، تم تجهيز طلبك #{order_id} من {store_name} وهو جاهز للشحن/الاستلام. الإجمالي: {total}",
        Delivered: "مرحباً {customer_name}، تم توصيل طلبك #{order_id} من {store_name}. شكرًا لتسوقك معنا!",
        Cancelled: "مرحباً {customer_name}، نأسف لإبلاغك بأنه تم إلغاء طلبك #{order_id} من {store_name}. تواصل معنا لأي استفسار."
    } : {
        Pending: "Hello {customer_name}, we received your order #{order_id} at {store_name} and it is currently pending review. Total: {total}",
        Accepted: "Hello {customer_name}, your order #{order_id} from {store_name} has been accepted and will be prepared soon.",
        Prepared: "Hello {customer_name}, your order #{order_id} from {store_name} is prepared and ready for delivery/pickup. Total: {total}",
        Delivered: "Hello {customer_name}, your order #{order_id} from {store_name} has been delivered. Thank you for shopping with us!",
        Cancelled: "Hello {customer_name}, we regret to inform you that your order #{order_id} from {store_name} has been cancelled. Contact us if you have any questions."
    };
    return defaults[status] || (isAr
        ? "مرحباً {customer_name}، معك {store_name} بخصوص طلبك #{order_id} (الحالة: {status})."
        : "Hello {customer_name}, this is {store_name} regarding your order #{order_id} (Status: {status}).");
}

function formatWhatsAppTemplate(template, order) {
    const storeName = (db.settings && db.settings.storeName) || DEFAULT_STORE_NAME;
    const itemsText = (order.items || []).map(it => `- ${it.title} (${it.color} / ${it.size}) x${it.qty}`).join("\n");
    const replacements = {
        "{customer_name}": (order.customer && order.customer.name) || "",
        "{customer_phone}": (order.customer && order.customer.phone) || "",
        "{customer_address}": (order.customer && order.customer.address) || "",
        "{order_id}": order.id || "",
        "{status}": getOrderStatusLabel(order.status),
        "{store_name}": storeName,
        "{total}": formatPrice(order.total || 0),
        "{items}": itemsText,
        "{payment_method}": translatePaymentMethod(order.paymentMethod || "COD")
    };
    return Object.entries(replacements).reduce((text, [token, value]) => text.split(token).join(value), template);
}

function updateWhatsAppMessagesPreview() {
    const bubble = document.getElementById("wa-preview-bubble");
    const statusSelect = document.getElementById("wa-preview-status");
    if (!bubble || !statusSelect) return;
    const status = statusSelect.value || "Pending";
    const field = WHATSAPP_MESSAGE_FIELDS.find(f => f.status === status);
    const input = field ? document.getElementById(field.inputId) : null;
    const template = (input && input.value.trim()) || getDefaultWhatsAppMessage(status);
    const isAr = currentLanguage === "ar";
    const sampleOrder = {
        id: "ORD-10245",
        status,
        total: 850,
        paymentMethod: "COD",
        customer: {
            name: isAr ? "أحمد محمد" : "Ahmed Mohamed",
            phone: "01012345678",
            address: isAr ? "مدينة نصر، القاهرة" : "Nasr City, Cairo"
        },
        items: [{ title: isAr ? "تيشيرت قطن" : "Cotton T-Shirt", color: isAr ? "أسود" : "Black", size: "L", qty: 2 }]
    };
    bubble.textContent = formatWhatsAppTemplate(template, sampleOrder);
}

function fillWhatsAppMessagesInputs() {
    const cfg = getWhatsAppMessagesConfig();
    WHATSAPP_MESSAGE_FIELDS.forEach(({ status, inputId }) => {
        const el = document.getElementById(inputId);
        if (!el) return;
        const custom = cfg[status] && cfg[status].trim();
        el.value = custom || getDefaultWhatsAppMessage(status);
    });
    updateWhatsAppMessagesPreview();
}

let activeWaTextarea = document.getElementById("wa-msg-pending");
WHATSAPP_MESSAGE_FIELDS.forEach(({ status, inputId }) => {
    const el = document.getElementById(inputId);
    if (!el) return;
    el.addEventListener("focus", () => {
        activeWaTextarea = el;
        const statusSelect = document.getElementById("wa-preview-status");
        if (statusSelect && statusSelect.value !== status) {
            statusSelect.value = status;
        }
        updateWhatsAppMessagesPreview();
    });
    el.addEventListener("input", updateWhatsAppMessagesPreview);
});

const waPreviewStatusSelect = document.getElementById("wa-preview-status");
if (waPreviewStatusSelect) {
    waPreviewStatusSelect.addEventListener("change", updateWhatsAppMessagesPreview);
}

document.querySelectorAll(".wa-var-chip").forEach(btn => {
    btn.addEventListener("click", () => {
        const token = btn.dataset.var || "";
        const target = activeWaTextarea || document.getElementById("wa-msg-pending");
        if (!target || !token) return;
        const start = target.selectionStart ?? target.value.length;
        const end = target.selectionEnd ?? target.value.length;
        target.value = target.value.slice(0, start) + token + target.value.slice(end);
        target.focus();
        target.setSelectionRange(start + token.length, start + token.length);
        updateWhatsAppMessagesPreview();
    });
});

const saveWaMessagesBtn = document.getElementById("save-wa-messages");
if (saveWaMessagesBtn) {
    saveWaMessagesBtn.addEventListener("click", () => {
        const whatsappMessages = {};
        WHATSAPP_MESSAGE_FIELDS.forEach(({ status, inputId }) => {
            const raw = document.getElementById(inputId)?.value.trim() || "";
            const def = getDefaultWhatsAppMessage(status);
            whatsappMessages[status] = (!raw || raw === def) ? "" : raw;
        });
        db.settings = { ...db.settings, whatsappMessages };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تم حفظ رسائل الواتساب!" : "WhatsApp messages saved!");
    });
}

const resetWaMessagesBtn = document.getElementById("reset-wa-messages");
if (resetWaMessagesBtn) {
    resetWaMessagesBtn.addEventListener("click", () => {
        db.settings = { ...db.settings, whatsappMessages: {} };
        saveDatabase();
        showToast(currentLanguage === "ar" ? "تمت استعادة رسائل الواتساب الافتراضية" : "WhatsApp messages reset to default.");
    });
}

let heroDraft = { image: "", overlay: 100 };
function updateHeroPreview() {
    const prev = document.getElementById("setting-hero-preview");
    const ov = document.getElementById("setting-hero-preview-overlay");
    const val = document.getElementById("setting-hero-overlay-val");
    if (prev) prev.style.backgroundImage = heroBgCss(heroDraft.image);
    if (ov) ov.style.opacity = heroDraft.overlay / 100;
    if (val) val.textContent = heroDraft.overlay + "%";
}
function setHeroDraftImage(src) {
    if (src && !heroDraft.image && heroDraft.overlay === 100) {
        heroDraft.overlay = 50;
        document.getElementById("setting-hero-overlay").value = 50;
    }
    heroDraft.image = src;
    updateHeroPreview();
}
document.getElementById("setting-hero-file")?.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    readOriginalImageFile(file, dataUrl => { document.getElementById("setting-hero-url").value = ""; setHeroDraftImage(dataUrl); });
});
document.getElementById("setting-hero-url")?.addEventListener("input", (e) => setHeroDraftImage(e.target.value.trim()));
document.getElementById("setting-hero-overlay")?.addEventListener("input", (e) => { heroDraft.overlay = parseInt(e.target.value, 10) || 0; updateHeroPreview(); });
document.getElementById("save-hero-settings")?.addEventListener("click", () => {
    db.settings = { ...db.settings, heroImage: heroDraft.image, heroOverlay: heroDraft.overlay };
    saveDatabase();
    showToast(currentLanguage === "ar" ? "تم حفظ صورة الواجهة" : "Homepage banner saved.");
});
document.getElementById("remove-hero-image")?.addEventListener("click", () => {
    document.getElementById("setting-hero-file").value = "";
    heroDraft = { image: "", overlay: 100 };
    document.getElementById("setting-hero-url").value = "";
    document.getElementById("setting-hero-overlay").value = 100;
    db.settings = { ...db.settings, heroImage: "", heroOverlay: 100 };
    saveDatabase();
    showToast(currentLanguage === "ar" ? "تم حذف صورة الواجهة" : "Homepage banner image removed.");
});

document.getElementById("db-reset-btn")?.addEventListener("click", () => {
    if (confirm(currentLanguage === "ar" ? "تحذير: سيتم مسح جميع البيانات واستعادة الوضع الافتراضي. هل تريد المتابعة؟" : "CRITICAL WARNING: Delete ALL records and restore factory defaults?")) {
        seedDatabase();
        showToast(currentLanguage === "ar" ? "تمت استعادة البيانات الافتراضية" : "Database restored to factory values.", "danger");
    }
});

document.getElementById("db-export-btn")?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const dlAnchorElem = document.createElement("a");
    dlAnchorElem.setAttribute("href", url);
    dlAnchorElem.setAttribute("download", `hesn_store_db_${Date.now()}.json`);
    dlAnchorElem.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(currentLanguage === "ar" ? "تم تنزيل النسخة الاحتياطية" : "Database backup file downloaded.");
});

document.getElementById("db-import-file")?.addEventListener("change", (e) => {
    const fileReader = new FileReader();
    fileReader.onload = function(event) {
        try {
            const importedDb = JSON.parse(event.target.result);
            if (importedDb.products && importedDb.orders && importedDb.customers) {
                db = importedDb;
                (db.products || []).forEach(p => ensureProductVariantStock(p));
                saveDatabase();
                showToast(currentLanguage === "ar" ? "تم استيراد النسخة الاحتياطية بنجاح!" : "Database restored from backup!");
            } else {
                showToast(currentLanguage === "ar" ? "ملف غير صالح!" : "Invalid backup file format!", "danger");
            }
        } catch (err) {
            showToast(currentLanguage === "ar" ? "فشل قراءة الملف!" : "Failed to parse backup file!", "danger");
        }
    };
    if (e.target.files[0]) fileReader.readAsText(e.target.files[0]);
});

function translateCategory(cat) {
    if (currentLanguage === "ar") {
        const map = { all: "كل الأقسام", Tops: "ملابس علوية", Bottoms: "ملابس سفلية", Outerwear: "ملابس خارجية", Dresses: "فساتين", Shoes: "أحذية", Accessories: "إكسسوارات" };
        return map[cat] || cat;
    }
    return cat === "all" ? "All Categories" : cat;
}

function translateColor(color) {
    if (currentLanguage !== "ar" || !color) return color;
    const map = {
        black: "أسود",
        white: "أبيض",
        navy: "كحلي",
        beige: "بيج",
        sage: "أخضر مريمية",
        burgundy: "عنابي",
        blush: "وردي هادئ",
        red: "أحمر",
        blue: "أزرق",
        green: "أخضر",
        grey: "رمادي",
        gray: "رمادي",
        brown: "بني",
        olive: "زيتوني",
        yellow: "أصفر",
        orange: "برتقالي",
        purple: "بنفسجي",
        pink: "وردي",
        cream: "كريمي",
        khaki: "كاكي",
        charcoal: "فحمي"
    };
    return map[String(color).trim().toLowerCase()] || color;
}

const TRANSLATIONS = {
    en: {
        lang_btn: "العربية",
        track_order_btn: "Track Order",
        search_placeholder: "Search for clothing, styles...",
        hero_subtitle: "NEW ARRIVALS 2026",
        hero_title: "Feel the Power. Drive the Style.",
        hero_desc: "Explore our high-quality automotive products and unique designs, made to match your style and make every drive better.",
        hero_cta: "Shop Collection",
        browse_categories: "Browse Categories",
        filter_toggle_btn: "Filters",
        filter_availability: "Availability",
        filter_in_stock_only: "In Stock Only",
        buy_now_btn: "Buy Now",
        sort_featured: "Sort: Featured",
        sort_newest: "Newest First",
        sort_price_asc: "Price: Low to High",
        sort_price_desc: "Price: High to Low",
        sort_bestselling: "Best Selling",
        active_filters: "Active Filters:",
        clear_all: "Clear All",
        filter_sizes: "Sizes",
        filter_colors: "Colors",
        filter_price: "Price Range",
        showing_products: "Showing products",
        copyright: "© 2026 HESN. All rights reserved.",
        staff_portal: "Staff Portal",
        footer_exchange_policy: "Exchange & Refund Policy",
        footer_privacy_policy: "Privacy Policy",
        footer_terms_conditions: "Terms & Conditions",
        admin_panel_title: "Admin Dashboard",
        admin_panel_sub: "Store Owner",
        menu_dashboard: "Dashboard",
        menu_orders: "Customer Orders",
        menu_pos: "POS (Checkout)",
        menu_storefront: "Storefront Text",
        menu_inventory: "Inventory",
        menu_customers: "Customers",
        menu_checkout: "Checkout Page",
        menu_whatsapp: "WhatsApp Messages",
        menu_receipt: "Invoice / Receipt",
        menu_social: "Social Links",
        menu_settings: "Settings",
        social_links_title: "Social Media Links",
        social_links_desc: "Add your store's social media links to display them in the storefront footer. Leave any field empty to hide its icon.",
        social_facebook_label: "Facebook URL",
        social_instagram_label: "Instagram URL",
        social_tiktok_label: "TikTok URL",
        social_address_label: "Store Address",
        social_phone_label: "Phone Number",
        save_social_links: "Save Social Links",
        menu_logout: "Exit Admin Panel",
        storefront_editor_title: "Customer Page Name & Text",
        storefront_fields_title: "Edit Storefront Content",
        sf_store_name: "Store Name (Logo & Title)",
        sf_logo_title: "Store Logo (Top Left)",
        sf_logo_upload: "Upload Logo Image",
        sf_logo_url: "Or paste logo URL",
        sf_logo_size: "Logo Size",
        sf_logo_remove: "Remove Logo",
        sf_hero_subtitle: "Top Badge Text",
        sf_hero_title: "Main Headline",
        sf_hero_desc: "Welcome Description",
        sf_hero_cta: "Button Text",
        sf_browse_categories: "Catalog Heading",
        sf_footer_text: "Footer Copyright Text",
        sf_colors_title: "Text Colors",
        sf_colors_reset: "Reset Colors",
        sf_color_store_name: "Store Name",
        sf_save_btn: "Save Storefront Changes",
        sf_reset_btn: "Reset Texts to Default",
        sf_preview_title: "Live Customer Page Preview",
        dash_overview: "Dashboard Overview",
        income_by_payment_title: "Income by Payment Method",
        dash_period_all: "All Time",
        dash_period_today: "Today",
        dash_period_7d: "Last 7 Days",
        dash_period_30d: "Last 30 Days",
        dash_customize_btn: "Customize Dashboard",
        dash_payment_breakdown_btn: "Payment Breakdown",
        dash_customize_title: "Control Dashboard Items",
        dash_visible_widgets: "Visible Sections",
        dash_chart_days: "Chart Range",
        dash_days_7: "7 Days",
        dash_days_14: "14 Days",
        dash_days_30: "30 Days",
        dash_custom_title: "Dashboard Title",
        dash_save_btn: "Save Dashboard Settings",
        dash_reset_btn: "Reset to Default",
        metric_revenue: "Total Revenue",
        metric_revenue_sub: "Store sales & web orders approved",
        metric_profit: "Net Profit",
        metric_products: "Active Products",
        metric_products_sub: "low-stock alerts",
        metric_completed_orders: "Completed Orders",
        metric_completed_orders_sub: "Delivered & completed orders",
        sales_trend_title: "Sales History Trend",
        th_order_id: "Order ID",
        th_date: "Date",
        th_customer_details: "Customer Details",
        th_delivery_type: "Delivery / Pay",
        th_items_ordered: "Items Ordered",
        th_order_total: "Order Total",
        th_status: "Status",
        th_actions: "Actions",
        th_featured_order: "Featured Order",
        web_orders_title: "Web Customer Orders",
        order_filter_all: "All Orders",
        order_filter_pending: "Pending",
        order_filter_accepted: "Accepted",
        order_filter_prepared: "Prepared",
        order_filter_delivered: "Delivered",
        order_filter_cancelled: "Cancelled",
        pos_search_placeholder: "Search title or scan SKU + Enter...",
        all_categories: "All Categories",
        current_sale_cart: "Current Sale Cart",
        walk_in_customer: "Walk-in Customer",
        pos_payment_method: "Payment Method",
        pay_cash: "Cash",
        pay_card: "Visa / Card",
        pay_instapay: "InstaPay",
        pay_vodafone: "Vodafone Cash",
        subtotal: "Subtotal",
        pos_discount: "Discount",
        pos_tax: "Tax Rate (%)",
        total_due: "Total Due",
        clear_btn: "Clear",
        complete_and_print: "Complete Sale & Print",
        inventory_title: "Product Inventory",
        add_new_product: "Add New Clothing Item",
        inv_standards_title: "New Product Standards",
        inv_standards_sub: "Default values applied automatically whenever you add a new item.",
        inv_standards_hide: "Hide",
        inv_standards_show: "Show",
        inv_standards_save: "Save Standards",
        inv_standards_reset: "Reset Standards",
        th_image: "Image",
        th_product_title: "Title",
        th_category: "Category",
        th_sku: "SKU",
        th_cost: "Cost Price",
        th_price: "Selling Price",
        th_sizes: "Available Sizes",
        th_colors: "Available Colors",
        th_stock: "Stock Level",
        customer_dir_title: "Customer Directory",
        add_customer: "Add Customer",
        th_name: "Name",
        th_phone: "Phone",
        th_email_address: "Email / Address",
        th_orders_count: "Order Count",
        th_total_purchases: "Total Purchases",
        system_settings: "System Settings",
        shop_customization: "Shop Customization",
        setting_store_name: "Store Name",
        setting_currency: "Currency Symbol",
        setting_tax_rate: "Sales Tax Rate (%)",
        setting_whatsapp: "Store WhatsApp (Order Verification)",
        setting_store_email: "Store Email (Displayed in Footer)",
        setting_new_passcode: "New Admin Passcode (Optional)",
        setting_strict_phone: "Verify Real Egyptian Mobile Number",
        setting_whatsapp_verify: "Show WhatsApp Ownership Confirmation",
        setting_otp_webhook: "Custom SMS/WhatsApp OTP Webhook URL (Optional)",
        save_store_details: "Save Store Details",
        coupons_title: "Coupons & Promo Codes",
        coupon_code_label: "Code",
        coupon_type_label: "Type",
        coupon_percent: "Percent (%)",
        coupon_fixed: "Fixed Amount",
        coupon_free_delivery: "Free Delivery",
        coupon_value_label: "Value",
        coupon_min_label: "Min Order",
        coupon_add_btn: "+ Add Coupon",
        cloud_sync_title: "Cloud Database Sync (Supabase)",
        cloud_sync_desc: "Connect a free Supabase project to sync products, orders, and customers across devices.",
        sb_url_label: "Supabase Project URL",
        sb_key_label: "Supabase Anon Public Key",
        sb_save_btn: "Save Cloud Config",
        sb_push_btn: "Push to Cloud",
        sb_pull_btn: "Pull from Cloud",
        sb_sql_summary: "Show Supabase Table SQL Setup",
        db_maintenance: "Database Maintenance",
        db_maintenance_desc: "Export all products, customers, and transaction histories to a local JSON file, or restore from a previous backup.",
        export_backup: "Export DB Backup",
        import_backup: "Import DB Backup",
        reset_database: "Reset Factory Database",
        your_cart: "Your Shopping Cart",
        delivery_charge: "Delivery Charge",
        grand_total: "Grand Total",
        proceed_to_checkout: "Proceed to Checkout",
        select_size: "Select Size",
        size_guide_btn: "Size Guide",
        size_guide_title: "Size Guide (cm)",
        size_guide_sub: "Measurements are approximate body measurements in centimeters.",
        sg_size: "Size",
        sg_chest: "Chest (cm)",
        sg_waist: "Waist (cm)",
        sg_weight: "Weight (kg)",
        sg_calc_title: "Find Your Recommended Size",
        sg_calc_weight: "Weight (kg)",
        sg_calc_height: "Height (cm)",
        sg_calc_btn: "Calculate Size",
        track_order_title: "Track Your Order",
        track_order_sub: "Enter your Order ID (e.g. ORD-12345) or mobile number to check your order status.",
        track_order_ph: "ORD-12345 or 010...",
        track_search_btn: "Track",
        select_color: "Select Color",
        add_to_bag: "Add to Shopping Bag",
        complete_order: "Complete Your Order",
        label_full_name: "Your Full Name",
        placeholder_name: "e.g. Ahmed Mohamed",
        label_phone: "Mobile Phone Number",
        placeholder_phone: "e.g. 01012345678",
        label_delivery_choice: "Delivery Choice",
        opt_delivery: "Home Delivery",
        opt_pickup: "Store Pick Up (Free)",
        label_delivery_address: "Delivery Address",
        label_governorate: "Governorate",
        placeholder_address: "Apartment, Street Name, District, City",
        checkout_coupon_label: "Promo Code (Optional)",
        checkout_coupon_ph: "Enter coupon code...",
        checkout_payment_label: "Payment Method",
        pay_cod_label: "Cash on Delivery",
        pay_card_label: "Visa / Card",
        pay_instapay_label: "InstaPay",
        pay_vodafone_label: "Vodafone Cash",
        checkout_payment_ref_label: "Sender Number / Transfer Reference (Optional)",
        checkout_payment_ref_ph: "e.g. 010... or transaction ref",
        copy_btn: "Copy",
        copied_toast: "Copied to clipboard!",
        ck_payment_section: "Payment Methods",
        ck_pay_cod: "Cash on Delivery",
        ck_pay_card: "Visa / Card",
        ck_pay_instapay: "InstaPay",
        ck_pay_vodafone: "Vodafone Cash",
        ck_instapay_account: "InstaPay Account / Phone",
        ck_vodafone_number: "Vodafone Cash Number",
        ck_card_note: "Visa / Card Note (Optional)",
        ck_card_url: "Visa / Card Redirect Link (URL)",
        ck_instapay_url: "InstaPay Redirect Link (URL)",
        ck_vodafone_url: "Vodafone Cash Redirect Link (URL)",
        ck_pay_auto_redirect: "Auto-open payment link after placing order",
        oc_pay_now_btn: "Complete Payment Now",
        coupon_apply_btn: "Apply",
        place_order: "Place Order",
        oc_title: "Order Placed Successfully!",
        oc_ver_code_label: "Order Verification Code",
        oc_wa_hint: "Confirm your order via WhatsApp from your registered number to verify ownership & speed up approval.",
        oc_wa_btn: "Confirm Order via WhatsApp",
        ck_default_success: "Order {id} placed successfully! Awaiting approval.",
        ck_editor_title: "Checkout Page & Delivery Settings",
        ck_delivery_section: "Delivery Fee & Options",
        ck_delivery_fee: "Default Delivery Price (Other Govs)",
        ck_gov_fees_title: "Governorate Delivery Prices (Damietta & All Governorates)",
        ck_gov_fees_hint: "Set a custom delivery price per governorate. Leave blank to use the default Delivery Price above.",
        ck_free_above: "Free Delivery Above (0 = Off)",
        ck_cod_fee: "Cash on Delivery Fee",
        cod_fee_label: "Cash on Delivery Fee",
        ck_allow_pickup: "Allow Store Pick Up",
        ck_require_address: "Require Delivery Address",
        ck_texts_section: "Checkout Texts & Labels",
        ck_title_label: "Checkout Heading",
        ck_note_label: "Notice / Message Above Form (Optional)",
        ck_note_placeholder: "e.g. Cash on delivery - Ships within 2-3 business days",
        ck_name_label: "Name Field Label",
        ck_name_ph: "Name Placeholder",
        ck_phone_label: "Phone Field Label",
        ck_phone_ph: "Phone Placeholder",
        ck_delivery_choice_label: "Delivery Method Label",
        ck_delivery_opt_label: "Home Delivery Option Text",
        ck_pickup_opt_label: "Store Pick Up Option Text",
        ck_address_label: "Address Field Label",
        ck_address_ph: "Address Placeholder",
        ck_submit_text: "Confirm Button Text",
        ck_success_msg: "Order Confirmation Message",
        ck_save_btn: "Save Checkout Settings",
        ck_reset_btn: "Reset to Default",
        ck_preview_title: "Live Checkout Preview",
        add_clothing_title: "Add Clothing Item",
        form_product_title: "Product Name",
        placeholder_prod_name: "e.g. Vintage Denim Jacket",
        form_product_category: "Category",
        placeholder_prod_category: "e.g. Tops, Hoodies...",
        cat_tops: "Tops",
        cat_bottoms: "Bottoms",
        cat_outerwear: "Outerwear",
        cat_dresses: "Dresses",
        cat_shoes: "Shoes",
        cat_accessories: "Accessories",
        form_product_cost: "Cost Price",
        form_product_price: "Selling Price",
        form_product_old_price: "Old Price (Optional)",
        form_product_discount: "Discount (%)",
        form_total_stock: "Total Stock",
        std_stock_per_variant: "Stock per Color/Size",
        form_low_stock_at: "Low Stock Alert At",
        form_variant_stock_title: "Stock Matrix (Color × Size)",
        form_variant_stock_sub: "Set exact available quantity for each Color and Size combination. Total stock updates automatically.",
        form_product_desc: "Description",
        placeholder_prod_desc: "Describe the fabrics, style, and fit details...",
        form_sizes_avail: "Available Sizes",
        form_colors_avail: "Available Colors",
        form_product_badges: "Product Badges (Optional)",
        badge_best_seller: "Best Seller",
        badge_new_arrival: "New Arrival",
        badge_sale: "Sale",
        badge_limited_edition: "Limited Edition",
        std_custom_color_placeholder: "Color name (e.g. Olive)",
        std_add_color_btn: "+ Add Color",
        form_upload_image: "Product Photo (Upload File or Image URL)",
        form_color_preset: "Select Fallback Color Preset",
        preset_indigo: "Deep Indigo (Denim Style)",
        preset_charcoal: "Charcoal Grey (Sophisticated)",
        preset_sand: "Sand Beige (Casual Linen)",
        preset_emerald: "Emerald Green (Statement)",
        preset_blush: "Blush Pink (Elegant)",
        preset_crimson: "Crimson Red (Vibrant)",
        preset_custom: "Custom Color (Pick Specific Color)",
        save_to_inventory: "Save to Inventory",
        receipt_sub: "High Fashion Apparel & Accessories",
        receipt_address: "123 Fashion Blvd, Cairo, Egypt",
        receipt_order_id: "Order ID:",
        receipt_date: "Date:",
        receipt_cashier: "Cashier:",
        receipt_customer: "Customer:",
        receipt_th_item: "Item",
        receipt_th_qty: "Qty",
        receipt_th_price: "Price",
        receipt_th_total: "Total",
        receipt_discount: "Discount",
        receipt_tax: "Sales Tax",
        receipt_delivery: "Delivery Fee",
        receipt_total_amount: "TOTAL AMOUNT",
        receipt_thanks: "Thank you for shopping at HESN STORE!",
        receipt_exchange_policy: "Returns & Exchanges within 14 days with original receipt.",
        close_btn: "Close",
        print_receipt: "Print Receipt",
        add_new_customer: "Add New Customer",
        form_cust_address: "Address (Optional)",
        placeholder_address_opt: "e.g. 45 Degla St, Maadi, Cairo",
        register_customer: "Register Customer",
        return_modal_title: "Partial Return / Exchange",
        return_modal_sub: "Return specific quantities to stock or exchange size/color. Order total and inventory update automatically.",
        return_confirm_btn: "Apply Return / Exchange",
        staff_portal_access: "Staff Portal Access",
        admin_email_label: "Admin Email",
        enter_passcode: "Enter Store Passcode",
        confirm_passcode: "Confirm passcode",
        clear_all_orders: "Delete All Orders",
        form_color_photos_title: "Color Specific Photos (2 photos for each color)",
        form_color_photos_sub: "Upload up to 2 photos per color. Customers see the 2nd photo on hover and as a thumbnail in Quick View.",
        hero_bg_title: "Homepage Banner Image",
        hero_bg_desc: "The big image customers see first when they open the website.",
        hero_bg_upload: "Upload Image",
        hero_bg_url: "Or paste image URL",
        hero_bg_overlay: "Dark overlay over the image",
        hero_bg_save: "Save Banner",
        hero_bg_remove: "Remove Image",
        wa_editor_title: "WhatsApp Order Status Messages",
        wa_templates_section: "Message Templates by Order Status",
        wa_vars_hint: "Click any variable to insert it into the active message:",
        wa_label_pending: "Pending (Under Review)",
        wa_label_accepted: "1. Accepted",
        wa_label_prepared: "2. Prepared",
        wa_label_delivered: "3. Delivered",
        wa_label_cancelled: "Cancelled",
        wa_save_btn: "Save WhatsApp Messages",
        wa_reset_btn: "Reset to Default",
        wa_preview_title: "Live Message Preview",
        wa_preview_status_label: "Select Order Status to Preview",
        rc_editor_title: "Invoice / Receipt Settings",
        rc_header_section: "Header & Store Info",
        rc_store_name: "Invoice Store Name",
        rc_subtitle: "Subtitle / Slogan",
        rc_address: "Store Address",
        rc_phone: "Phone Number",
        rc_extra_header: "Extra Header Line (e.g. Tax ID / Website)",
        rc_extra_header_ph: "Optional...",
        rc_cashier_name: "Default Cashier Name",
        rc_display_section: "Visible Fields & Layout",
        rc_show_logo: "Show Logo",
        rc_show_order_id: "Order ID",
        rc_show_date: "Date",
        rc_show_cashier: "Cashier",
        rc_show_customer: "Customer",
        rc_show_variants: "Size & Color",
        rc_show_tax: "Tax Line",
        rc_paper_width: "Receipt Width",
        rc_font_size: "Font Size",
        rc_footer_section: "Totals & Footer Texts",
        rc_tax_label: "Tax Label",
        rc_total_label: "Total Amount Label",
        rc_thanks_label: "Thank You Message",
        rc_policy_label: "Return / Exchange Policy",
        rc_footer_note: "Extra Footer Note (Optional)",
        rc_footer_note_ph: "e.g. WhatsApp / Instagram @store",
        rc_save_btn: "Save Invoice Settings",
        rc_reset_btn: "Reset to Default",
        rc_preview_title: "Live Invoice Preview",
        order_edit_title: "Edit Order",
        order_edit_items: "Order Items",
        order_edit_save: "Save Order Changes",
        order_delivery_fee: "Delivery Fee",
        order_discount: "Discount"
    },
    ar: {
        lang_btn: "English",
        track_order_btn: "تتبع طلبك",
        search_placeholder: "ابحث عن الملابس، الموديلات...",
        hero_subtitle: "وصل حديثاً 2026",
        hero_title: "اشعر بالقوة. انطلق بأسلوبك.",
        hero_desc: "اكتشف منتجاتنا عالية الجودة وتصاميمنا الفريدة المصممة لتناسب أسلوبك.",
        hero_cta: "تسوق المجموعة",
        browse_categories: "تصفح الأقسام",
        filter_toggle_btn: "فلاتر البحث",
        filter_availability: "التوفر",
        filter_in_stock_only: "المتوفر فقط",
        buy_now_btn: "اشترِ الآن",
        sort_featured: "الترتيب: المميزة",
        sort_newest: "الأحدث أولاً",
        sort_price_asc: "السعر: من الأقل للأعلى",
        sort_price_desc: "السعر: من الأعلى للأقل",
        sort_bestselling: "الأكثر مبيعاً",
        active_filters: "الفلاتر النشطة:",
        clear_all: "مسح الكل",
        clear_all_orders: "مسح جميع الطلبات",
        form_color_photos_title: "صور الألوان (صورتان لكل لون)",
        form_color_photos_sub: "ارفع حتى صورتين لكل لون. عند اختيار اللون في المتجر تتغير الصور تلقائياً، وتظهر الصورة الثانية عند تمرير الماوس وفي العرض السريع.",
        hero_bg_title: "صورة الواجهة الرئيسية",
        hero_bg_desc: "الصورة الكبيرة اللي بتظهر للزبون أول ما يفتح الموقع.",
        hero_bg_upload: "رفع صورة",
        hero_bg_url: "أو ضع رابط الصورة",
        hero_bg_overlay: "درجة التعتيم فوق الصورة",
        hero_bg_save: "حفظ الصورة",
        hero_bg_remove: "حذف الصورة",
        filter_sizes: "المقاسات",
        filter_colors: "الألوان",
        filter_price: "نطاق السعر",
        showing_products: "عرض المنتجات",
        copyright: "© 2026 HESN. جميع الحقوق محفوظة.",
        staff_portal: "بوابة الموظفين",
        footer_exchange_policy: "سياسة الاستبدال والاسترجاع",
        footer_privacy_policy: "سياسة الخصوصية",
        footer_terms_conditions: "الشروط والأحكام",
        admin_panel_title: "لوحة التحكم",
        admin_panel_sub: "مالك المحل",
        menu_dashboard: "لوحة القيادة",
        menu_orders: "طلبات العملاء",
        menu_pos: "نقطة البيع (الكاشير)",
        menu_storefront: "واجهة المشتري",
        menu_inventory: "المخزن",
        menu_customers: "العملاء",
        menu_checkout: "صفحة الدفع والتوصيل",
        menu_whatsapp: "رسائل الواتساب",
        menu_receipt: "تعديل الفاتورة",
        menu_social: "السوشيال ميديا",
        menu_settings: "الإعدادات",
        social_links_title: "روابط السوشيال ميديا",
        social_links_desc: "أضف روابط صفحات المتجر لتظهر أيقوناتها في أسفل الموقع. اترك أي حقل فارغاً لإخفاء أيقونته.",
        social_facebook_label: "رابط فيسبوك",
        social_instagram_label: "رابط إنستجرام",
        social_tiktok_label: "رابط تيك توك",
        social_address_label: "العنوان",
        social_phone_label: "رقم الهاتف",
        save_social_links: "حفظ الروابط",
        menu_logout: "الخروج من الإدارة",
        storefront_editor_title: "اسم ونصوص صفحة المشتري",
        storefront_fields_title: "تعديل محتوى صفحة المشتري",
        sf_store_name: "اسم المتجر (الشعار وعنوان الصفحة)",
        sf_logo_title: "لوجو المتجر (أعلى اليسار)",
        sf_logo_upload: "رفع صورة اللوجو",
        sf_logo_url: "أو ضع رابط اللوجو",
        sf_logo_size: "حجم اللوجو",
        sf_logo_remove: "حذف اللوجو",
        sf_hero_subtitle: "النص العلوي الصغير",
        sf_hero_title: "العنوان الرئيسي",
        sf_hero_desc: "النص الترحيبي / الوصف",
        sf_hero_cta: "نص الزر",
        sf_browse_categories: "عنوان قسم المنتجات",
        sf_footer_text: "نص الحقوق أسفل الصفحة",
        sf_colors_title: "ألوان النصوص",
        sf_colors_reset: "استعادة الألوان",
        sf_color_store_name: "اسم المتجر",
        sf_save_btn: "حفظ التغييرات",
        sf_reset_btn: "استعادة النصوص الافتراضية",
        sf_preview_title: "معاينة مباشرة لصفحة المشتري",
        dash_overview: "نظرة عامة على الإحصائيات",
        income_by_payment_title: "تفصيل الدخل حسب طريقة الدفع",
        dash_period_all: "كل الأوقات",
        dash_period_today: "اليوم فقط",
        dash_period_7d: "آخر 7 أيام",
        dash_period_30d: "آخر 30 يوم",
        dash_customize_btn: "تخصيص لوحة القيادة",
        dash_payment_breakdown_btn: "تفصيل طرق الدفع",
        dash_customize_title: "التحكم في عناصر لوحة القيادة",
        dash_visible_widgets: "الأقسام الظاهرة",
        dash_chart_days: "نطاق الرسم البياني",
        dash_days_7: "7 أيام",
        dash_days_14: "14 يوم",
        dash_days_30: "30 يوم",
        dash_custom_title: "عنوان لوحة القيادة",
        dash_save_btn: "حفظ إعدادات لوحة القيادة",
        dash_reset_btn: "استعادة الافتراضي",
        metric_revenue: "إجمالي الإيرادات",
        metric_revenue_sub: "مبيعات المحل + طلبات الويب المكتملة",
        metric_profit: "صافي الربح",
        metric_products: "المنتجات النشطة",
        metric_products_sub: "تنبيهات نقص المخزون",
        metric_completed_orders: "الطلبات المكتملة",
        metric_completed_orders_sub: "الطلبات التي تم توصيلها أو إتمامها",
        sales_trend_title: "مؤشر حركة المبيعات",
        th_order_id: "رقم الطلب",
        th_date: "التاريخ",
        th_customer_details: "بيانات العميل",
        th_delivery_type: "التوصيل / الدفع",
        th_items_ordered: "المنتجات المطلوبة",
        th_order_total: "إجمالي الطلب",
        th_status: "الحالة",
        th_actions: "الإجراءات",
        th_featured_order: "ترتيب العرض",
        web_orders_title: "طلبات العملاء من المتجر الإلكتروني",
        order_filter_all: "كل الطلبات",
        order_filter_pending: "قيد المراجعة",
        order_filter_accepted: "تم القبول",
        order_filter_prepared: "تم التجهيز",
        order_filter_delivered: "تم التوصيل",
        order_filter_cancelled: "الملغاة",
        pos_search_placeholder: "ابحث بالاسم أو امسح الباركود/SKU واضغط Enter...",
        all_categories: "كل الأقسام",
        current_sale_cart: "سلة المبيعات الحالية",
        walk_in_customer: "عميل مباشر",
        pos_payment_method: "طريقة الدفع",
        pay_cash: "كاش",
        pay_card: "فيزا / كارت",
        pay_instapay: "إنستا باي",
        pay_vodafone: "فودافون كاش",
        subtotal: "المجموع الفرعي",
        pos_discount: "الخصم",
        pos_tax: "الضريبة (%)",
        total_due: "المبلغ المطلوب",
        clear_btn: "مسح السلة",
        complete_and_print: "إتمام البيع والطباعة",
        inventory_title: "مخزون المنتجات",
        add_new_product: "إضافة منتج جديد للمخزن",
        inv_standards_title: "الإعدادات الافتراضية (Standards) لأي منتج جديد",
        inv_standards_sub: "القيم دي بتتطبق تلقائياً أول ما تضغط على إضافة منتج جديد.",
        inv_standards_hide: "إخفاء",
        inv_standards_show: "إظهار",
        inv_standards_save: "حفظ الإعدادات",
        inv_standards_reset: "استعادة الافتراضي",
        th_image: "الصورة",
        th_product_title: "اسم المنتج",
        th_category: "القسم",
        th_sku: "رمز SKU",
        th_cost: "سعر التكلفة",
        th_price: "سعر البيع",
        th_sizes: "المقاسات المتاحة",
        th_colors: "الألوان المتاحة",
        th_stock: "كمية المخزون",
        customer_dir_title: "دليل العملاء",
        add_customer: "تسجيل عميل جديد",
        th_name: "الاسم",
        th_phone: "الهاتف",
        th_email_address: "العنوان",
        th_orders_count: "عدد الطلبات",
        th_total_purchases: "إجمالي المشتريات",
        system_settings: "إعدادات النظام",
        shop_customization: "تخصيص المحل والأمان",
        setting_store_name: "اسم المحل",
        setting_currency: "رمز العملة",
        setting_tax_rate: "نسبة ضريبة المبيعات (%)",
        setting_whatsapp: "رقم واتساب المحل (لتأكيد الطلبات)",
        setting_store_email: "البريد الإلكتروني للمتجر (يظهر أسفل الصفحة)",
        setting_new_passcode: "تغيير الرمز السري للإدارة (اختياري)",
        setting_strict_phone: "التأكد من أن رقم الموبايل مصري حقيقي",
        setting_whatsapp_verify: "إظهار تأكيد ملكية الرقم عبر واتساب بعد الطلب",
        setting_otp_webhook: "رابط Webhook لإرسال كود SMS/واتساب تلقائياً (اختياري)",
        save_store_details: "حفظ بيانات المحل",
        coupons_title: "كوبونات الخصم والعروض",
        coupon_code_label: "الكود",
        coupon_type_label: "النوع",
        coupon_percent: "نسبة مئوية (%)",
        coupon_fixed: "مبلغ ثابت",
        coupon_free_delivery: "توصيل مجاني",
        coupon_value_label: "القيمة",
        coupon_min_label: "حد أدنى للطلب",
        coupon_add_btn: "+ إضافة كوبون",
        cloud_sync_title: "مزامنة السحابة (Supabase)",
        cloud_sync_desc: "اربط مشروع Supabase مجاني لمزامنة المنتجات والطلبات والعملاء أونلاين بين الأجهزة.",
        sb_url_label: "رابط مشروع Supabase",
        sb_key_label: "مفتاح Anon Public Key",
        sb_save_btn: "حفظ بيانات السحابة",
        sb_push_btn: "رفع البيانات للسحابة",
        sb_pull_btn: "سحب البيانات من السحابة",
        sb_sql_summary: "عرض كود SQL لإنشاء الجدول في Supabase",
        db_maintenance: "صيانة قاعدة البيانات",
        db_maintenance_desc: "تصدير كل المنتجات والعملاء وسجلات المبيعات إلى ملف JSON محلي، أو استعادة نسخة احتياطية.",
        export_backup: "تصدير نسخة احتياطية",
        import_backup: "استيراد نسخة احتياطية",
        reset_database: "إعادة ضبط المصنع للبيانات",
        your_cart: "سلة المشتريات الخاصة بك",
        delivery_charge: "تكلفة التوصيل",
        grand_total: "المجموع الكلي",
        proceed_to_checkout: "الذهاب للدفع",
        select_size: "اختر المقاس",
        size_guide_btn: "دليل المقاسات",
        size_guide_title: "دليل المقاسات (بالسنتيمتر)",
        size_guide_sub: "المقاسات تقريبية لمحيط الجسم بالسنتيمتر والوزن بالكيلوجرام.",
        sg_size: "المقاس",
        sg_chest: "الصدر (سم)",
        sg_waist: "الوسط (سم)",
        sg_weight: "الوزن (كجم)",
        sg_calc_title: "اعرف مقاسك المناسب",
        sg_calc_weight: "الوزن (كجم)",
        sg_calc_height: "الطول (سم)",
        sg_calc_btn: "احسب المقاس",
        track_order_title: "تتبع حالة طلبك",
        track_order_sub: "اكتب رقم الطلب (مثل ORD-12345) أو رقم موبايلك لمعرفة حالة طلبك.",
        track_order_ph: "ORD-12345 أو 010...",
        track_search_btn: "بحث",
        select_color: "اختر اللون",
        add_to_bag: "إضافة لحقيبة التسوق",
        complete_order: "إتمام عملية الشراء",
        label_full_name: "الاسم بالكامل",
        placeholder_name: "مثال: أحمد محمد",
        label_phone: "رقم الموبايل",
        placeholder_phone: "مثال: 01012345678",
        label_delivery_choice: "طريقة الاستلام",
        opt_delivery: "توصيل للمنزل",
        opt_pickup: "استلام من المحل (مجاناً)",
        label_delivery_address: "عنوان التوصيل",
        label_governorate: "المحافظة",
        placeholder_address: "الشقة، الشارع، المنطقة، المدينة",
        checkout_coupon_label: "كود خصم (اختياري)",
        checkout_coupon_ph: "أدخل كود الخصم...",
        checkout_payment_label: "طريقة الدفع",
        pay_cod_label: "كاش عند الاستلام",
        pay_card_label: "فيزا / كارت",
        pay_instapay_label: "إنستا باي",
        pay_vodafone_label: "فودافون كاش",
        checkout_payment_ref_label: "رقم المحول منه / مرجع التحويل (اختياري)",
        checkout_payment_ref_ph: "مثال: 010... أو رقم العملية",
        copy_btn: "نسخ",
        copied_toast: "تم النسخ!",
        ck_payment_section: "طرق الدفع المتاحة",
        ck_pay_cod: "كاش عند الاستلام",
        ck_pay_card: "فيزا / كارت",
        ck_pay_instapay: "إنستا باي",
        ck_pay_vodafone: "فودافون كاش",
        ck_instapay_account: "حساب أو رقم إنستا باي",
        ck_vodafone_number: "رقم فودافون كاش",
        ck_card_note: "ملاحظة الفيزا (اختياري)",
        ck_card_url: "رابط التحويل للفيزا / الكارت (URL)",
        ck_instapay_url: "رابط التحويل لإنستا باي (URL)",
        ck_vodafone_url: "رابط التحويل لفودافون كاش (URL)",
        ck_pay_auto_redirect: "فتح رابط الدفع تلقائياً بعد تأكيد الطلب",
        oc_pay_now_btn: "إتمام الدفع الآن",
        coupon_apply_btn: "تطبيق",
        place_order: "تأكيد الطلب",
        oc_title: "تم تسجيل طلبك بنجاح!",
        oc_ver_code_label: "كود تأكيد الطلب",
        oc_wa_hint: "اضغط لتأكيد الطلب من رقم الواتساب الخاص بك لإثبات ملكية الرقم وتسريع التجهيز.",
        oc_wa_btn: "تأكيد الطلب عبر واتساب",
        ck_default_success: "تم تسجيل الطلب {id} بنجاح! في انتظار المراجعة.",
        ck_editor_title: "إعدادات صفحة الدفع وسعر التوصيل",
        ck_delivery_section: "سعر الدليفري والخيارات",
        ck_delivery_fee: "سعر الدليفري الافتراضي (باقي المحافظات)",
        ck_gov_fees_title: "أسعار الشحن حسب المحافظة (دمياط وباقي المحافظات)",
        ck_gov_fees_hint: "حدد سعر شحن مخصص لكل محافظة. اترك الخانة فارغة لاستخدام السعر الافتراضي أعلاه.",
        ck_free_above: "توصيل مجاني للطلبات فوق (0 = غير مفعل)",
        ck_cod_fee: "رسوم الدفع عند الاستلام",
        cod_fee_label: "رسوم الدفع عند الاستلام",
        ck_allow_pickup: "تفعيل الاستلام من المحل",
        ck_require_address: "إلزام العميل بكتابة العنوان",
        ck_texts_section: "نصوص وعناوين صفحة الدفع",
        ck_title_label: "عنوان نافذة الدفع",
        ck_note_label: "ملاحظة / رسالة أعلى النموذج (اختياري)",
        ck_note_placeholder: "مثال: الدفع عند الاستلام - التوصيل خلال 2 إلى 3 أيام",
        ck_name_label: "عنوان خانة الاسم",
        ck_name_ph: "النص التوضيحي للاسم",
        ck_phone_label: "عنوان خانة الموبايل",
        ck_phone_ph: "النص التوضيحي للموبايل",
        ck_delivery_choice_label: "عنوان اختيار طريقة التوصيل",
        ck_delivery_opt_label: "نص خيار التوصيل للمنزل",
        ck_pickup_opt_label: "نص خيار الاستلام من المحل",
        ck_address_label: "عنوان خانة العنوان",
        ck_address_ph: "النص التوضيحي للعنوان",
        ck_submit_text: "نص زر تأكيد الطلب",
        ck_success_msg: "رسالة تأكيد نجاح الطلب",
        ck_save_btn: "حفظ إعدادات الدفع",
        ck_reset_btn: "استعادة الافتراضي",
        ck_preview_title: "معاينة مباشرة لصفحة الدفع",
        add_clothing_title: "إضافة قطعة ملابس",
        form_product_title: "اسم المنتج",
        placeholder_prod_name: "مثال: جاكيت جينز كلاسيك",
        form_product_category: "القسم",
        placeholder_prod_category: "مثال: تيشيرتات، هوديز...",
        cat_tops: "ملابس علوية",
        cat_bottoms: "ملابس سفلية",
        cat_outerwear: "ملابس خارجية",
        cat_dresses: "فساتين",
        cat_shoes: "أحذية",
        cat_accessories: "إكسسوارات",
        form_product_cost: "سعر التكلفة",
        form_product_price: "سعر البيع",
        form_product_old_price: "السعر قبل الخصم (اختياري)",
        form_product_discount: "نسبة الخصم (%)",
        form_total_stock: "إجمالي المخزون",
        std_stock_per_variant: "الكمية لكل لون/مقاس",
        form_low_stock_at: "حد إظهار Low Stock",
        form_variant_stock_title: "جدول المخزون (اللون × المقاس)",
        form_variant_stock_sub: "حدد الكمية المتوفرة لكل لون ومقاس بدقة، وإجمالي المخزون بيتحسب تلقائياً.",
        form_product_desc: "الوصف والتفاصيل",
        placeholder_prod_desc: "اكتب تفاصيل القماش والمظهر...",
        form_sizes_avail: "المقاسات المتوفرة",
        form_colors_avail: "الألوان المتوفرة",
        form_product_badges: "شارات المنتج (اختياري)",
        badge_best_seller: "الأكثر مبيعاً",
        badge_new_arrival: "وصل حديثاً",
        badge_sale: "تخفيض",
        badge_limited_edition: "إصدار محدود",
        std_custom_color_placeholder: "اسم اللون (مثلاً: زيتوني)",
        std_add_color_btn: "+ إضافة لون",
        form_upload_image: "صورة المنتج (رفع ملف أو رابط صورة)",
        form_color_preset: "اختر درجة مظهر المنتج",
        preset_indigo: "أزرق جينز غامق",
        preset_charcoal: "رمادي غامق فخم",
        preset_sand: "بيج كتان هادئ",
        preset_emerald: "أخضر زمردي جذاب",
        preset_blush: "وردي هادئ",
        preset_crimson: "أحمر نابض بالحياة",
        preset_custom: "لون مخصص (اختر لون معين)",
        save_to_inventory: "حفظ في المخزن",
        receipt_sub: "أرقى الملابس الجاهزة والإكسسوارات",
        receipt_address: "123 شارع الموضة، القاهرة، مصر",
        receipt_order_id: "رقم الفاتورة:",
        receipt_date: "التاريخ:",
        receipt_cashier: "الكاشير:",
        receipt_customer: "العميل:",
        receipt_th_item: "الصنف",
        receipt_th_qty: "الكمية",
        receipt_th_price: "السعر",
        receipt_th_total: "الإجمالي",
        receipt_discount: "الخصم",
        receipt_tax: "ضريبة المبيعات",
        receipt_delivery: "تكلفة التوصيل",
        receipt_total_amount: "المبلغ الإجمالي الكلي",
        receipt_thanks: "شكرًا لتسوقكم من HESN STORE!",
        receipt_exchange_policy: "الاسترجاع والاستبدال خلال 14 يومًا بوجود الفاتورة الأصلية.",
        close_btn: "إغلاق",
        print_receipt: "طباعة الفاتورة",
        add_new_customer: "تسجيل عميل جديد",
        form_cust_address: "العنوان (اختياري)",
        placeholder_address_opt: "مثال: 45 شارع دجلة، المعادي، القاهرة",
        register_customer: "تسجيل العميل",
        return_modal_title: "مرتجع أو استبدال جزئي",
        return_modal_sub: "أرجع كميات محددة للمخزن أو استبدل المقاس/اللون، ويتم تحديث الفاتورة والمخزون تلقائياً.",
        return_confirm_btn: "تنفيذ المرتجع / الاستبدال",
        staff_portal_access: "تسجيل دخول الموظفين",
        admin_email_label: "البريد الإلكتروني للأدمن",
        enter_passcode: "أدخل الرمز السري للمحل",
        confirm_passcode: "تأكيد الرمز",
        wa_editor_title: "رسائل الواتساب لحالات الطلب",
        wa_templates_section: "قوالب الرسائل حسب حالة الطلب",
        wa_vars_hint: "اضغط على أي متغير لإضافته داخل الرسالة المحددة:",
        wa_label_pending: "قيد المراجعة (Pending)",
        wa_label_accepted: "1. تم القبول",
        wa_label_prepared: "2. تم التجهيز",
        wa_label_delivered: "3. تم التوصيل",
        wa_label_cancelled: "ملغي",
        wa_save_btn: "حفظ رسائل الواتساب",
        wa_reset_btn: "استعادة الافتراضي",
        wa_preview_title: "معاينة مباشرة للرسالة",
        wa_preview_status_label: "اختر حالة الطلب للمعاينة",
        rc_editor_title: "إعدادات وتعديل الفاتورة",
        rc_header_section: "رأس الفاتورة وبيانات المحل",
        rc_store_name: "اسم المحل في الفاتورة",
        rc_subtitle: "العنوان الفرعي / الوصف",
        rc_address: "عنوان المحل",
        rc_phone: "رقم الهاتف",
        rc_extra_header: "سطر إضافي أعلى الفاتورة (مثل السجل الضريبي أو الموقع)",
        rc_extra_header_ph: "اختياري...",
        rc_cashier_name: "اسم الكاشير الافتراضي",
        rc_display_section: "العناصر الظاهرة وحجم الفاتورة",
        rc_show_logo: "إظهار اللوجو",
        rc_show_order_id: "رقم الفاتورة",
        rc_show_date: "التاريخ",
        rc_show_cashier: "الكاشير",
        rc_show_customer: "العميل",
        rc_show_variants: "المقاس واللون",
        rc_show_tax: "سطر الضريبة",
        rc_paper_width: "عرض الفاتورة",
        rc_font_size: "حجم الخط",
        rc_footer_section: "نصوص الإجمالي وأسفل الفاتورة",
        rc_tax_label: "اسم الضريبة",
        rc_total_label: "عنوان الإجمالي الكلي",
        rc_thanks_label: "رسالة الشكر",
        rc_policy_label: "سياسة الاسترجاع والاستبدال",
        rc_footer_note: "ملاحظة إضافية أسفل الفاتورة (اختياري)",
        rc_footer_note_ph: "مثال: واتساب أو إنستجرام المحل",
        rc_save_btn: "حفظ إعدادات الفاتورة",
        rc_reset_btn: "استعادة الافتراضي",
        rc_preview_title: "معاينة مباشرة للفاتورة",
        order_edit_title: "تعديل الطلب",
        order_edit_items: "المنتجات داخل الطلب",
        order_edit_save: "حفظ تعديلات الطلب",
        order_delivery_fee: "رسوم التوصيل",
        order_discount: "الخصم"
    }
};

function translatePage(lang) {
    currentLanguage = lang;
    localStorage.setItem("clothing_store_lang", lang);
    document.documentElement.lang = lang;
    document.body.classList.toggle("rtl", lang === "ar");
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";

    document.querySelectorAll("[data-i18n]").forEach(el => {
        const key = el.dataset.i18n;
        if (TRANSLATIONS[lang] && TRANSLATIONS[lang][key]) {
            const svg = el.querySelector("svg");
            if (svg) {
                el.childNodes.forEach(child => {
                    if (child.nodeType === 3) child.nodeValue = " " + TRANSLATIONS[lang][key] + " ";
                });
            } else {
                el.textContent = TRANSLATIONS[lang][key];
            }
        }
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
        const key = el.dataset.i18nPlaceholder;
        if (TRANSLATIONS[lang] && TRANSLATIONS[lang][key]) {
            el.setAttribute("placeholder", TRANSLATIONS[lang][key]);
        }
    });

    const langBtn = document.getElementById("lang-toggle-btn");
    if (langBtn) langBtn.textContent = lang === "en" ? "العربية" : "English";
    syncApplication();
}

// 18. APPLICATION BOOTSTRAP
window.addEventListener("DOMContentLoaded", async () => {
    await initDatabase();
    // Load the shared store snapshot automatically on every fresh browser/device.
    // Configure the public URL + publishable/anon key above for fresh browsers.
    await autoPullCloudOnStartup();
    reconcileCustomerCartWithDb();
    setupFiltersSidebar();

    // Restore active admin session across refreshes (only on admin-only page)
    if (document.body.dataset.adminOnly === "true") {
        if (isAdminSessionValid()) {
            switchToPortal("admin");
            scheduleAdminSessionExpiry();
        } else {
            clearAdminSession();
            openAdminLoginModal();
        }
    }

    const langBtn = document.getElementById("lang-toggle-btn");
    if (langBtn) {
        langBtn.addEventListener("click", () => {
            const nextLang = currentLanguage === "en" ? "ar" : "en";
            translatePage(nextLang);
            showToast(nextLang === "ar" ? "تم تغيير اللغة إلى العربية" : "Switched language to English");
        });
    }

    translatePage(currentLanguage);
});
// Discourage casual saving/opening of product images (not absolute DRM).
(function protectProductImagesFromCasualActions() {
    const isImage = (target) => target && target.closest && target.closest('img');
    document.addEventListener('contextmenu', (event) => {
        if (isImage(event.target)) event.preventDefault();
    }, true);
    document.addEventListener('dragstart', (event) => {
        if (isImage(event.target)) event.preventDefault();
    }, true);
    document.addEventListener('touchstart', (event) => {
        if (isImage(event.target)) event.target.style.webkitTouchCallout = 'none';
    }, { capture: true, passive: true });
})();
