/* ==========================================================================
 * HueLocal Pass - Entitlement & Plan Access Control (Standalone Module)
 * Supports:
 *  - data-min-plan="free|plus|premium"
 *  - data-min-cycle="monthly|yearly" (optional)
 *  - data-lock-mode="blur|hide" (default: "blur")
 *  - Overrides stored in localStorage ("huelocal_entitlement_overrides")
 *    manageable from CMS Control Center.
 * ========================================================================== */
(function (global) {
    'use strict';

    const PLAN_RANK = {
        free: 0,
        plus: 1,
        premium: 2
    };

    const CYCLE_RANK = {
        monthly: 0,
        yearly: 1
    };

    const STORAGE_KEY = 'huelocal_entitlement_overrides';

    const DEFAULT_RULES = {
        // Có thể thêm rule theo id hoặc selector từ CMS, ví dụ:
        // "green-tourism": { minPlan: "plus", minCycle: "", lockMode: "blur" }
    };

    function readJson(key, fallback) {
        try {
            const raw = global.localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (_) {
            return fallback;
        }
    }

    function writeJson(key, val) {
        try {
            global.localStorage.setItem(key, JSON.stringify(val));
        } catch (_) {}
    }

    function getCurrentPlan() {
        const p = global.db && global.db.passport && global.db.passport.plan;
        if (p && PLAN_RANK[p] !== undefined) return p;
        const saved = readJson('huelocal_passport', null);
        if (saved && saved.plan && PLAN_RANK[saved.plan] !== undefined) return saved.plan;
        return 'free';
    }

    function getCurrentCycle() {
        if (global.__HUELOCAL_BILLING_CYCLE__ && CYCLE_RANK[global.__HUELOCAL_BILLING_CYCLE__] !== undefined) {
            return global.__HUELOCAL_BILLING_CYCLE__;
        }
        const by = document.getElementById('bill-yearly');
        if (by && (by.className.includes('text-[#F3C68F]') || by.getAttribute('aria-pressed') === 'true')) {
            return 'yearly';
        }
        return 'monthly';
    }

    function getOverrides() {
        return readJson(STORAGE_KEY, DEFAULT_RULES) || {};
    }

    function saveOverrides(overrides) {
        writeJson(STORAGE_KEY, overrides);
        applyAllEntitlements();
    }

    function setOverride(targetKey, rule) {
        const cleanKey = String(targetKey || '').trim();
        if (!cleanKey) return;
        const overrides = getOverrides();
        if (!rule || (!rule.minPlan && !rule.minCycle && !rule.lockMode)) {
            delete overrides[cleanKey];
        } else {
            overrides[cleanKey] = {
                minPlan: PLAN_RANK[rule.minPlan] !== undefined ? rule.minPlan : 'free',
                minCycle: CYCLE_RANK[rule.minCycle] !== undefined ? rule.minCycle : '',
                lockMode: rule.lockMode === 'hide' ? 'hide' : 'blur'
            };
        }
        saveOverrides(overrides);
    }

    function removeOverride(targetKey) {
        const overrides = getOverrides();
        delete overrides[String(targetKey || '').trim()];
        saveOverrides(overrides);
    }

    function isUnlocked(minPlan, minCycle, currentPlan, currentCycle) {
        const reqPlanRank = PLAN_RANK[(minPlan || 'free').toLowerCase()] ?? 0;
        const curPlanRank = PLAN_RANK[(currentPlan || 'free').toLowerCase()] ?? 0;
        if (curPlanRank < reqPlanRank) return false;

        if (minCycle && CYCLE_RANK[minCycle.toLowerCase()] !== undefined) {
            const reqCycleRank = CYCLE_RANK[minCycle.toLowerCase()];
            const curCycleRank = CYCLE_RANK[(currentCycle || 'monthly').toLowerCase()] ?? 0;
            if (curCycleRank < reqCycleRank) return false;
        }
        return true;
    }

    function ensureStyles() {
        if (document.getElementById('huelocal-entitlement-style')) return;
        const style = document.createElement('style');
        style.id = 'huelocal-entitlement-style';
        style.textContent = `
            .hl-ent-hidden { display: none !important; }
            .hl-ent-locked-wrap { position: relative; }
            .hl-ent-locked-content {
                filter: blur(5px);
                opacity: 0.45;
                pointer-events: none;
                user-select: none;
                transition: filter .2s ease, opacity .2s ease;
            }
            .hl-ent-gate-badge {
                position: relative;
                z-index: 10;
                margin-bottom: 10px;
                background: #0D3322;
                color: #F5F0E6;
                border: 1.5px solid #F3C68F;
                border-radius: 14px;
                padding: 10px 14px;
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                font-size: 12px;
                box-shadow: 0 10px 24px rgba(13, 51, 34, 0.22);
            }
            .hl-ent-gate-badge strong { color: #F3C68F; }
            .hl-ent-gate-btn {
                background: #F3C68F;
                color: #0D3322;
                font-weight: 800;
                font-size: 11px;
                padding: 6px 12px;
                border-radius: 9px;
                border: none;
                cursor: pointer;
                text-decoration: none;
                display: inline-flex;
                align-items: center;
                gap: 6px;
            }
            .hl-ent-gate-btn:hover { filter: brightness(1.05); }
        `;
        document.head.appendChild(style);
    }

    function buildBadgeText(minPlan, minCycle) {
        const planLabel = (minPlan || 'plus').toUpperCase();
        const cycleLabel = minCycle === 'yearly' ? ' • Chu kỳ Hàng năm (Yearly)' : '';
        return `Yêu cầu gói ${planLabel}${cycleLabel} để mở khóa`;
    }

    function applyToElement(el, minPlan, minCycle, lockMode, unlocked) {
        const mode = (lockMode || 'blur').toLowerCase();
        const existingBadge = el.previousElementSibling && el.previousElementSibling.classList && el.previousElementSibling.classList.contains('hl-ent-gate-badge')
            ? el.previousElementSibling
            : null;

        if (unlocked) {
            el.classList.remove('hl-ent-hidden', 'hl-ent-locked-content');
            if (existingBadge) existingBadge.remove();
            return;
        }

        if (mode === 'hide') {
            el.classList.remove('hl-ent-locked-content');
            el.classList.add('hl-ent-hidden');
            if (existingBadge) existingBadge.remove();
            return;
        }

        // Default: blur mode
        el.classList.remove('hl-ent-hidden');
        el.classList.add('hl-ent-locked-content');

        if (!existingBadge) {
            const badge = document.createElement('div');
            badge.className = 'hl-ent-gate-badge';
            badge.innerHTML = `
                <span><i class="fa-solid fa-lock" style="color:#F3C68F;margin-right:6px;"></i><strong>${buildBadgeText(minPlan, minCycle)}</strong></span>
                <a href="#plans" class="hl-ent-gate-btn"><i class="fa-solid fa-crown"></i> Nâng cấp gói</a>
            `;
            el.parentNode.insertBefore(badge, el);
        } else {
            existingBadge.querySelector('strong').textContent = buildBadgeText(minPlan, minCycle);
        }
    }

    function applyAllEntitlements() {
        ensureStyles();
        const curPlan = getCurrentPlan();
        const curCycle = getCurrentCycle();
        const overrides = getOverrides();

        // 1. Áp dụng cho các phần tử có sẵn data-min-plan hoặc data-min-cycle
        const attrNodes = document.querySelectorAll('[data-min-plan], [data-min-cycle]');
        attrNodes.forEach((el) => {
            const minPlan = el.getAttribute('data-min-plan') || 'free';
            const minCycle = el.getAttribute('data-min-cycle') || '';
            const lockMode = el.getAttribute('data-lock-mode') || 'blur';
            const ok = isUnlocked(minPlan, minCycle, curPlan, curCycle);
            applyToElement(el, minPlan, minCycle, lockMode, ok);
        });

        // 2. Áp dụng cho các rule cấu hình từ CMS (theo #id hoặc CSS selector)
        Object.keys(overrides).forEach((key) => {
            const rule = overrides[key];
            if (!rule) return;
            const selector = key.startsWith('#') || key.startsWith('.') || key.includes('[') || key.includes(' ')
                ? key
                : `#${CSS.escape(key)}`;
            let targets = [];
            try {
                targets = Array.from(document.querySelectorAll(selector));
            } catch (_) {
                targets = [];
            }
            targets.forEach((el) => {
                // Nếu phần tử đã có data-min-plan riêng thì rule CMS ghi đè
                const minPlan = rule.minPlan || el.getAttribute('data-min-plan') || 'free';
                const minCycle = rule.minCycle !== undefined ? rule.minCycle : (el.getAttribute('data-min-cycle') || '');
                const lockMode = rule.lockMode || el.getAttribute('data-lock-mode') || 'blur';
                const ok = isUnlocked(minPlan, minCycle, curPlan, curCycle);
                applyToElement(el, minPlan, minCycle, lockMode, ok);
            });
        });

        if (typeof global.renderCmsEntitlementsTable === 'function') {
            global.renderCmsEntitlementsTable();
        }
    }

    // Hook nhẹ vào setBilling và choosePlan nếu tồn tại
    function hookExistingPlanFunctions() {
        const origSetBilling = global.setBilling;
        if (typeof origSetBilling === 'function' && !origSetBilling.__hlWrapped) {
            const wrappedBilling = function (b) {
                global.__HUELOCAL_BILLING_CYCLE__ = b === 'yearly' ? 'yearly' : 'monthly';
                const res = origSetBilling.apply(this, arguments);
                applyAllEntitlements();
                return res;
            };
            wrappedBilling.__hlWrapped = true;
            global.setBilling = wrappedBilling;
        }

        const origChoosePlan = global.choosePlan;
        if (typeof origChoosePlan === 'function' && !origChoosePlan.__hlWrapped) {
            const wrappedChoose = function (id) {
                const res = origChoosePlan.apply(this, arguments);
                applyAllEntitlements();
                return res;
            };
            wrappedChoose.__hlWrapped = true;
            global.choosePlan = wrappedChoose;
        }
    }

    document.addEventListener('DOMContentLoaded', function () {
        hookExistingPlanFunctions();
        applyAllEntitlements();
    });

    // Chạy thêm một lần sau khi toàn bộ script cuối trang đã load
    window.addEventListener('load', function () {
        hookExistingPlanFunctions();
        applyAllEntitlements();
    });

    global.HueLocalEntitlements = {
        apply: applyAllEntitlements,
        getCurrentPlan,
        getCurrentCycle,
        getOverrides,
        setOverride,
        removeOverride,
        isUnlocked
    };
})(window);
