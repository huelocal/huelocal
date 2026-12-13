/* ==========================================================================
 * HueLocal Pass - Standalone Entitlements & CMS Plan Switcher
 * - Đọc: data-min-plan="free|plus|premium", data-min-cycle="monthly|yearly",
 *        data-lock-mode="blur|hide" (mặc định: "blur")
 * - Tự render 3 nút bấm Free / Plus / Premium vào #cms-entitlement-bar
 *   (hoặc tự chèn đầu #adminDashboardModal nếu không có #cms-entitlement-bar)
 * - Bấm nút nào -> cấp/chuyển quyền theo gói đó và áp dụng ngay lập tức.
 * ========================================================================== */
(function (global) {
    'use strict';

    const PLANS = ['free', 'plus', 'premium'];
    const PLAN_RANK = { free: 0, plus: 1, premium: 2 };
    const CYCLE_RANK = { monthly: 0, yearly: 1 };

    function getCurrentPlan() {
        try {
            if (global.db && global.db.passport && global.db.passport.plan) {
                const p = String(global.db.passport.plan).toLowerCase();
                if (PLAN_RANK[p] !== undefined) return p;
            }
            const raw = global.localStorage.getItem('huelocal_passport');
            if (raw) {
                const parsed = JSON.parse(raw);
                const p = parsed && parsed.plan ? String(parsed.plan).toLowerCase() : '';
                if (PLAN_RANK[p] !== undefined) return p;
            }
        } catch (_) {}
        return 'free';
    }

    function setCurrentPlan(planId) {
        const valid = PLAN_RANK[planId] !== undefined ? planId : 'free';
        try {
            if (global.db && global.db.passport) {
                global.db.passport.plan = valid;
                if (typeof global.saveDB === 'function') global.saveDB();
            }
            const raw = global.localStorage.getItem('huelocal_passport');
            const parsed = raw ? JSON.parse(raw) : {};
            parsed.plan = valid;
            global.localStorage.setItem('huelocal_passport', JSON.stringify(parsed));
        } catch (_) {}

        if (typeof global.renderPlans === 'function') {
            global.renderPlans();
        }
        applyEntitlements();
        renderCmsBar();

        if (typeof global.showNotice === 'function') {
            global.showNotice('Đã cấp quyền gói ' + valid.toUpperCase() + '.');
        }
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

    function isUnlocked(minPlan, minCycle, currentPlan, currentCycle) {
        const reqPlan = PLAN_RANK[(minPlan || 'free').toLowerCase()] ?? 0;
        const curPlan = PLAN_RANK[(currentPlan || 'free').toLowerCase()] ?? 0;
        if (curPlan < reqPlan) return false;

        if (minCycle && CYCLE_RANK[minCycle.toLowerCase()] !== undefined) {
            const reqCycle = CYCLE_RANK[minCycle.toLowerCase()];
            const curCycle = CYCLE_RANK[(currentCycle || 'monthly').toLowerCase()] ?? 0;
            if (curCycle < reqCycle) return false;
        }
        return true;
    }

    function ensureStyle() {
        if (document.getElementById('hl-entitlement-style')) return;
        const style = document.createElement('style');
        style.id = 'hl-entitlement-style';
        style.textContent = `
            .hl-ent-hide { display: none !important; }
            .hl-ent-blur {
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
                text-decoration: none;
                display: inline-flex;
                align-items: center;
                gap: 6px;
            }
            .hl-cms-ent-box {
                background: #ffffff;
                border: 1px solid rgba(13, 51, 34, 0.15);
                border-radius: 24px;
                padding: 20px 24px;
                box-shadow: 0 10px 25px rgba(0, 0, 0, 0.08);
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
            }
            .hl-cms-ent-title {
                font-weight: 700;
                color: #0D3322;
                font-size: 15px;
            }
            .hl-cms-ent-sub {
                font-size: 12px;
                color: rgba(0, 0, 0, 0.65);
                margin-top: 2px;
            }
            .hl-cms-ent-btns {
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
            }
            .hl-cms-plan-btn {
                padding: 8px 16px;
                border-radius: 12px;
                font-size: 12px;
                font-weight: 800;
                cursor: pointer;
                border: 1px solid rgba(13, 51, 34, 0.25);
                background: #F5F0E6;
                color: #0D3322;
                transition: all .18s ease;
            }
            .hl-cms-plan-btn:hover {
                background: rgba(13, 51, 34, 0.1);
            }
            .hl-cms-plan-btn.is-active {
                background: #0D3322;
                color: #F3C68F;
                border-color: #0D3322;
                box-shadow: 0 6px 14px rgba(13, 51, 34, 0.22);
            }
        `;
        document.head.appendChild(style);
    }

    function buildBadgeText(minPlan, minCycle) {
        const planLabel = (minPlan || 'plus').toUpperCase();
        const cycleLabel = minCycle === 'yearly' ? ' • Hàng năm (Yearly)' : '';
        return 'Yêu cầu gói ' + planLabel + cycleLabel + ' để mở khóa';
    }

    function applyToElement(el, minPlan, minCycle, lockMode, unlocked) {
        const mode = (lockMode || 'blur').toLowerCase();
        const prev = el.previousElementSibling;
        const existingBadge = prev && prev.classList && prev.classList.contains('hl-ent-gate-badge') ? prev : null;

        if (unlocked) {
            el.classList.remove('hl-ent-hide', 'hl-ent-blur');
            if (existingBadge) existingBadge.remove();
            return;
        }

        if (mode === 'hide') {
            el.classList.remove('hl-ent-blur');
            el.classList.add('hl-ent-hide');
            if (existingBadge) existingBadge.remove();
            return;
        }

        el.classList.remove('hl-ent-hide');
        el.classList.add('hl-ent-blur');

        if (!existingBadge && el.parentNode) {
            const badge = document.createElement('div');
            badge.className = 'hl-ent-gate-badge';
            badge.innerHTML =
                '<span><i class="fa-solid fa-lock" style="color:#F3C68F;margin-right:6px;"></i><strong>' +
                buildBadgeText(minPlan, minCycle) +
                '</strong></span>' +
                '<a href="#plans" class="hl-ent-gate-btn"><i class="fa-solid fa-crown"></i> Nâng cấp gói</a>';
            el.parentNode.insertBefore(badge, el);
        } else if (existingBadge) {
            existingBadge.querySelector('strong').textContent = buildBadgeText(minPlan, minCycle);
        }
    }

    function applyEntitlements() {
        ensureStyle();
        const curPlan = getCurrentPlan();
        const curCycle = getCurrentCycle();
        const nodes = document.querySelectorAll('[data-min-plan], [data-min-cycle]');

        nodes.forEach((el) => {
            const minPlan = el.getAttribute('data-min-plan') || 'free';
            const minCycle = el.getAttribute('data-min-cycle') || '';
            const lockMode = el.getAttribute('data-lock-mode') || 'blur';
            const ok = isUnlocked(minPlan, minCycle, curPlan, curCycle);
            applyToElement(el, minPlan, minCycle, lockMode, ok);
        });
    }

    function ensureCmsContainer() {
        let mount = document.getElementById('cms-entitlement-bar');
        if (mount) return mount;

        const adminModal = document.getElementById('adminDashboardModal');
        if (!adminModal) return null;
        const body = adminModal.querySelector('.overflow-y-auto');
        if (!body) return null;

        mount = document.createElement('div');
        mount.id = 'cms-entitlement-bar';
        body.appendChild(mount);
        return mount;
    }

    function renderCmsBar() {
        ensureStyle();
        const mount = ensureCmsContainer();
        if (!mount) return;

        const curPlan = getCurrentPlan();
        const curCycle = getCurrentCycle();

        mount.innerHTML =
            '<div class="hl-cms-ent-box">' +
                '<div>' +
                    '<div class="hl-cms-ent-title">3. Cấp quyền theo gói (CMS)</div>' +
                    '<div class="hl-cms-ent-sub">Gói hiện tại: <strong>' + curPlan.toUpperCase() + '</strong> • Chu kỳ: <strong>' + curCycle + '</strong></div>' +
                '</div>' +
                '<div class="hl-cms-ent-btns">' +
                    PLANS.map((p) => {
                        const activeClass = p === curPlan ? ' is-active' : '';
                        const label = p.charAt(0).toUpperCase() + p.slice(1);
                        return '<button type="button" data-grant-plan="' + p + '" class="hl-cms-plan-btn' + activeClass + '">' + label + '</button>';
                    }).join('') +
                '</div>' +
            '</div>';

        mount.querySelectorAll('[data-grant-plan]').forEach((btn) => {
            btn.onclick = function () {
                setCurrentPlan(this.getAttribute('data-grant-plan'));
            };
        });
    }

    function hookPlanActions() {
        if (typeof global.setBilling === 'function' && !global.setBilling.__hlWrapped) {
            const origSetBilling = global.setBilling;
            const wrappedBilling = function (b) {
                global.__HUELOCAL_BILLING_CYCLE__ = b === 'yearly' ? 'yearly' : 'monthly';
                const res = origSetBilling.apply(this, arguments);
                applyEntitlements();
                renderCmsBar();
                return res;
            };
            wrappedBilling.__hlWrapped = true;
            global.setBilling = wrappedBilling;
        }

        if (typeof global.choosePlan === 'function' && !global.choosePlan.__hlWrapped) {
            const origChoosePlan = global.choosePlan;
            const wrappedChoose = function (id) {
                const res = origChoosePlan.apply(this, arguments);
                applyEntitlements();
                renderCmsBar();
                return res;
            };
            wrappedChoose.__hlWrapped = true;
            global.choosePlan = wrappedChoose;
        }
    }

    document.addEventListener('DOMContentLoaded', function () {
        hookPlanActions();
        renderCmsBar();
        applyEntitlements();
    });

    window.addEventListener('load', function () {
        hookPlanActions();
        renderCmsBar();
        applyEntitlements();
    });

    window.addEventListener('storage', function (e) {
        if (e.key === 'huelocal_passport') {
            applyEntitlements();
            renderCmsBar();
        }
    });

    global.HueLocalEntitlements = {
        apply: applyEntitlements,
        renderCmsBar,
        getCurrentPlan,
        setCurrentPlan,
        getCurrentCycle,
        isUnlocked
    };
})(window);
