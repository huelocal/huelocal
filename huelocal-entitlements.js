/**
 * HUELOCAL PASS - HỆ THỐNG PHÂN QUYỀN GÓI (FREE / PLUS / PREMIUM)
 * Cập nhật tức thì không cần reload trang.
 */
(function () {
    const FREE_DAILY_AI_LIMIT = 5;
    const FREE_ALLOWED_SPOTS = ['dainoi', 'nonla', 'huong', 'thienmu', 'colau', 'vongcanh'];
    const VALID_PLANS = ['free', 'plus', 'premium'];

    const PREMIUM_SPECIAL_MISSIONS = [
        {
            id: 'food_explorer',
            icon: '🍜',
            title: 'Food Explorer',
            desc: 'Hành trình khám phá tinh hoa ẩm thực cung đình & dân gian Huế (Bún bò, Cơm hến, Chè hẻm).',
            bonusPts: 40,
            spots: ['colau', 'dainoi']
        },
        {
            id: 'traditional_craft',
            icon: '🪷',
            title: 'Traditional Craft',
            desc: 'Chạm tay vào di sản thủ công 300 năm: Hoa giấy Thanh Tiên, Nón bài thơ Tây Hồ & Hương Thủy Xuân.',
            bonusPts: 50,
            spots: ['hoagiay', 'nonla', 'huong']
        },
        {
            id: 'cultural_journey',
            icon: '🏯',
            title: 'Cultural Journey',
            desc: 'Giải mã kiến trúc triều Nguyễn qua Đại Nội, Lăng Khải Định, Lăng Minh Mạng & Cung An Định.',
            bonusPts: 50,
            spots: ['dainoi', 'khaidinh', 'minhmang', 'andinh']
        },
        {
            id: 'hidden_hue',
            icon: '🌅',
            title: 'Hidden Hue',
            desc: 'Săn hoàng hôn tại những tọa độ tĩnh lặng nhất: Phá Tam Giang, Đồi Vọng Cảnh & Hồ Thủy Tiên.',
            bonusPts: 45,
            spots: ['tamgiang', 'vongcanh', 'thuytien']
        }
    ];

    let activePlanCache = null;
    let isSyncing = false;
    let syncTimer = null;

    function normalizePlan(rawPlan) {
        const val = String(rawPlan || '').toLowerCase().trim();
        return VALID_PLANS.includes(val) ? val : null;
    }

    function readPassportStorage() {
        try {
            return JSON.parse(localStorage.getItem('huelocal_passport') || '{}') || {};
        } catch (_) {
            return {};
        }
    }

    function getCurrentPlan() {
        if (activePlanCache) return activePlanCache;
        const fromStorage = normalizePlan(readPassportStorage().plan);
        if (fromStorage) {
            activePlanCache = fromStorage;
            return activePlanCache;
        }
        if (typeof db !== 'undefined' && db && db.passport) {
            const fromDb = normalizePlan(db.passport.plan);
            if (fromDb) {
                activePlanCache = fromDb;
                return activePlanCache;
            }
        }
        activePlanCache = 'free';
        return activePlanCache;
    }

    function persistPlan(planId) {
        const nextPlan = normalizePlan(planId) || 'free';
        activePlanCache = nextPlan;

        const p = readPassportStorage();
        p.plan = nextPlan;
        try {
            localStorage.setItem('huelocal_passport', JSON.stringify(p));
        } catch (_) {}

        if (typeof db !== 'undefined' && db) {
            if (!db.passport) db.passport = {};
            db.passport.plan = nextPlan;
        }
        if (typeof saveDB === 'function') {
            try {
                saveDB();
            } catch (_) {}
        }
        return nextPlan;
    }

    function getTodayKey() {
        const d = new Date();
        return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    }

    function getAiUsageToday() {
        try {
            const raw = JSON.parse(localStorage.getItem('huelocal_ai_usage') || '{}');
            if (raw.date !== getTodayKey()) return 0;
            return Number(raw.count || 0);
        } catch (_) {
            return 0;
        }
    }

    function incrementAiUsage() {
        const count = getAiUsageToday() + 1;
        try {
            localStorage.setItem('huelocal_ai_usage', JSON.stringify({
                date: getTodayKey(),
                count
            }));
        } catch (_) {}
        updateAiQuotaBadge();
        renderCmsEntitlementStatus();
    }

    function scrollToPlans(requiredPlanLabel) {
        if (typeof showNotice === 'function') {
            showNotice(`Tính năng này yêu cầu gói ${requiredPlanLabel}. Mời bạn nâng cấp gói HueLocal Pass bên dưới!`);
        }
        const plansEl = document.getElementById('plans');
        if (plansEl) plansEl.scrollIntoView({ behavior: 'smooth' });
    }

    /* ================= 1. AI ĐỒNG HÀNH & LỊCH TRÌNH CHUYÊN SÂU ================= */
    function updateAiQuotaBadge() {
        const plan = getCurrentPlan();
        const pill = document.getElementById('ai-status-pill');
        if (!pill) return;

        if (plan === 'free') {
            const used = getAiUsageToday();
            const left = Math.max(0, FREE_DAILY_AI_LIMIT - used);
            pill.textContent = `Free: còn ${left}/${FREE_DAILY_AI_LIMIT} lượt hôm nay`;
        } else if (plan === 'plus') {
            pill.textContent = 'Plus • Không giới hạn AI';
        } else {
            pill.textContent = 'Premium • AI Lịch trình chuyên sâu';
        }
    }

    function injectPremiumAiPlannerBar() {
        const chatBox = document.getElementById('ai-chat-messages');
        if (!chatBox || !chatBox.parentElement) return;
        if (document.getElementById('premium-ai-planner-box')) return;

        const box = document.createElement('div');
        box.id = 'premium-ai-planner-box';
        box.className = 'bg-white/10 border border-[#F3C68F]/40 rounded-2xl p-4 space-y-3';
        chatBox.parentElement.insertBefore(box, chatBox);
    }

    function renderPremiumAiPlannerBar() {
        injectPremiumAiPlannerBar();
        const box = document.getElementById('premium-ai-planner-box');
        if (!box) return;
        const plan = getCurrentPlan();

        if (plan === 'premium') {
            box.innerHTML = `
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-extrabold text-[#F3C68F] flex items-center gap-1.5">
                        <i class="fa-solid fa-crown"></i> ĐẶC QUYỀN PREMIUM: Lập lịch trình AI chuyên sâu theo ngân sách & sở thích
                    </span>
                    <span class="text-[11px] bg-[#F3C68F] text-[#0D3322] font-bold px-2.5 py-0.5 rounded-full">Đã kích hoạt</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <select id="prem-days" class="bg-cream text-black rounded-xl px-3 py-2 text-xs font-semibold">
                        <option value="1 ngày">1 ngày tại Huế</option>
                        <option value="2 ngày 1 đêm" selected>2 ngày 1 đêm</option>
                        <option value="3 ngày 2 đêm">3 ngày 2 đêm</option>
                    </select>
                    <select id="prem-budget" class="bg-cream text-black rounded-xl px-3 py-2 text-xs font-semibold">
                        <option value="Tiết kiệm (dưới 1 triệu)">Ngân sách: Tiết kiệm</option>
                        <option value="Tiêu chuẩn (1.5 - 3 triệu)" selected>Ngân sách: Tiêu chuẩn</option>
                        <option value="Nghỉ dưỡng cao cấp (trên 4 triệu)">Ngân sách: Cao cấp</option>
                    </select>
                    <select id="prem-style" class="bg-cream text-black rounded-xl px-3 py-2 text-xs font-semibold">
                        <option value="Di sản & Làng nghề thủ công">Sở thích: Di sản & Làng nghề</option>
                        <option value="Ẩm thực bản địa & Cà phê chill">Sở thích: Ẩm thực & Cà phê</option>
                        <option value="Du lịch xanh & Chụp ảnh nghệ thuật">Sở thích: Du lịch xanh & Ảnh</option>
                    </select>
                    <button type="button" onclick="window.HL_runPremiumPlanner()" class="bg-[#F3C68F] text-[#0D3322] font-extrabold text-xs px-3 py-2 rounded-xl hover:opacity-95 transition">
                        <i class="fa-solid fa-wand-magic-sparkles mr-1"></i> Tạo lịch trình sâu
                    </button>
                </div>
            `;
        } else {
            box.innerHTML = `
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div class="text-cream/90">
                        <i class="fa-solid fa-lock text-[#F3C68F] mr-1.5"></i>
                        <strong>Lịch trình AI chuyên sâu theo ngân sách & sở thích</strong> chỉ mở cho gói <strong>Premium</strong>.
                    </div>
                    <button type="button" onclick="window.HL_scrollToPlans('Premium')" class="bg-[#F3C68F] text-[#0D3322] font-extrabold px-3 py-1.5 rounded-lg text-[11px] shrink-0">
                        Mở khóa Premium →
                    </button>
                </div>
            `;
        }
    }

    window.HL_runPremiumPlanner = function () {
        if (getCurrentPlan() !== 'premium') return scrollToPlans('Premium');
        const days = document.getElementById('prem-days')?.value || '2 ngày 1 đêm';
        const budget = document.getElementById('prem-budget')?.value || 'Tiêu chuẩn';
        const style = document.getElementById('prem-style')?.value || 'Di sản & Làng nghề';
        const input = document.getElementById('ai-chat-input');
        const form = document.getElementById('ai-chat-form');
        if (input && form) {
            input.value = `[LỊCH TRÌNH CHUYÊN SÂU PREMIUM] Hãy thiết kế lịch trình du lịch Huế chi tiết ${days}, mức ngân sách ${budget}, tập trung vào chủ đề "${style}". Kèm phân bổ chi phí ước tính từng buổi, điểm quét QR tích HuePoints, gợi ý quán ăn bản địa chuẩn vị và mẹo di chuyển xanh.`;
            form.requestSubmit();
        }
    };

    /* ================= 2. BỘ NHIỆM VỤ ĐẶC BIỆT (CHỈ PREMIUM) ================= */
    function renderPremiumMissionsSection() {
        const exploreContainer = document.querySelector('#explore .container');
        if (!exploreContainer) return;

        let wrapper = document.getElementById('premium-special-missions-wrap');
        if (!wrapper) {
            wrapper = document.createElement('div');
            wrapper.id = 'premium-special-missions-wrap';
            wrapper.className = 'mt-12 pt-8 border-t border-white/15 space-y-4';
            exploreContainer.appendChild(wrapper);
        }

        const plan = getCurrentPlan();
        const isPremium = plan === 'premium';
        const completedSpots = (typeof db !== 'undefined' && db && db.passport && Array.isArray(db.passport.completedSpots))
            ? db.passport.completedSpots : [];

        wrapper.innerHTML = `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <span class="text-[11px] font-extrabold uppercase tracking-widest bg-[#F3C68F] text-[#0D3322] px-3 py-1 rounded-full">
                        <i class="fa-solid fa-crown mr-1"></i> Exclusive Quest Track • Premium
                    </span>
                    <h3 class="font-serif text-xl sm:text-2xl font-bold text-white mt-2">
                        Bộ nhiệm vụ đặc biệt (Food Explorer • Traditional Craft • Cultural Journey • Hidden Hue)
                    </h3>
                </div>
                ${!isPremium ? `<button type="button" onclick="window.HL_scrollToPlans('Premium')" class="bg-[#F3C68F] text-[#0D3322] px-4 py-2 rounded-xl text-xs font-extrabold shrink-0">Nâng cấp Premium để mở khóa</button>` : ''}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                ${PREMIUM_SPECIAL_MISSIONS.map(m => {
                    const doneCount = m.spots.filter(id => completedSpots.includes(id)).length;
                    const finished = doneCount >= m.spots.length;
                    return `
                        <div class="rounded-2xl p-4 border ${isPremium ? 'bg-white/10 border-[#F3C68F]/50' : 'bg-black/30 border-white/10 opacity-75'} flex flex-col justify-between gap-3">
                            <div class="space-y-1.5">
                                <div class="flex items-center justify-between">
                                    <span class="text-2xl">${m.icon}</span>
                                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${isPremium ? 'bg-[#F3C68F] text-[#0D3322]' : 'bg-white/15 text-cream'}">
                                        ${isPremium ? `+${m.bonusPts} pts thưởng` : '🔒 Premium'}
                                    </span>
                                </div>
                                <h4 class="font-bold text-white text-sm">${m.title}</h4>
                                <p class="text-[11px] text-cream/80 leading-relaxed">${m.desc}</p>
                            </div>
                            <div class="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
                                <span class="text-[#F3C68F] font-bold">Tiến độ: ${doneCount}/${m.spots.length} trạm</span>
                                ${isPremium
                                    ? `<span class="font-bold ${finished ? 'text-emerald-400' : 'text-white'}">${finished ? 'Hoàn thành ✓' : 'Đang mở'}</span>`
                                    : `<button type="button" onclick="window.HL_scrollToPlans('Premium')" class="underline text-[#F3C68F] font-bold">Mở khóa</button>`
                                }
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    /* ================= 3. KHÓA / MỞ ĐIỂM QR QUEST THEO GÓI ================= */
    function applyExploreEntitlements() {
        const plan = getCurrentPlan();
        const isFree = plan === 'free';
        if (typeof spotsData === 'undefined' || !Array.isArray(spotsData)) return;

        const filteredSpots = spotsData.filter(spot =>
            typeof currentExploreFilter === 'undefined' || currentExploreFilter === 'all' || spot.category === currentExploreFilter
        );
        const cards = document.querySelectorAll('#explore-grid .explore-card');

        filteredSpots.forEach((spot, i) => {
            const card = cards[i];
            if (!card) return;

            card.classList.remove('opacity-75');
            card.querySelectorAll('.hl-lock-pill').forEach(el => el.remove());

            const lockedForFree = isFree && !FREE_ALLOWED_SPOTS.includes(spot.id);
            if (lockedForFree) {
                card.classList.add('opacity-75');
                const imgBox = card.querySelector('div > div');
                if (imgBox) {
                    imgBox.insertAdjacentHTML('beforeend', `
                        <span class="hl-lock-pill absolute inset-0 bg-black/55 flex items-center justify-center text-center p-3">
                            <span class="bg-[#F3C68F] text-[#0D3322] text-[11px] font-extrabold px-3 py-1.5 rounded-full shadow">
                                <i class="fa-solid fa-lock mr-1"></i> Gói Plus / Premium
                            </span>
                        </span>
                    `);
                }
                card.onclick = (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    scrollToPlans('Plus');
                };
            } else {
                card.onclick = () => {
                    if (typeof window.openPlaceDetail === 'function') {
                        window.openPlaceDetail(spot.id);
                    }
                };
            }
        });
    }

    /* ================= 4. PHÂN QUYỀN HỘ CHIẾU SỐ & ĐỐI TÁC ================= */
    function applyPassportEntitlements() {
        const plan = getCurrentPlan();

        document.getElementById('prem-exclusive-badge')?.remove();
        document.getElementById('prem-vip-perk')?.remove();

        const bContainer = document.getElementById('badges-container');
        if (bContainer) {
            const isPrem = plan === 'premium';
            const pts = (typeof db !== 'undefined' && db && db.passport) ? Number(db.passport.points || 0) : 0;
            const unlocked = isPrem && pts >= 80;
            bContainer.insertAdjacentHTML('beforeend', `
                <div id="prem-exclusive-badge" class="col-span-2 sm:col-span-4 p-3 rounded-xl border ${isPrem ? 'bg-[#0D3322] text-cream border-[#F3C68F]' : 'bg-white/50 border-dashed border-[#0D3322]/30'} flex items-center justify-between gap-3">
                    <div class="flex items-center gap-2.5">
                        <span class="text-2xl">💎</span>
                        <div>
                            <div class="font-bold text-xs ${isPrem ? 'text-[#F3C68F]' : 'text-[#0D3322]'}">
                                Huy hiệu độc quyền: Tinh Hoa Cố Đô (Premium Royal Badge)
                            </div>
                            <div class="text-[11px] ${isPrem ? 'text-cream/85' : 'text-black/70'}">
                                ${isPrem ? (unlocked ? 'Đã mở khóa đặc quyền thành viên Premium!' : 'Tích đủ 80 HuePoints để kích hoạt huy hiệu độc quyền.') : 'Chỉ dành cho chủ sở hữu gói HueLocal Pass Premium.'}
                            </div>
                        </div>
                    </div>
                    ${!isPrem ? `<button type="button" onclick="window.HL_scrollToPlans('Premium')" class="bg-[#0D3322] text-[#F3C68F] px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0">Nâng cấp</button>` : ''}
                </div>
            `);
        }

        const rContainer = document.getElementById('rewards-container');
        if (rContainer) {
            if (plan === 'free') {
                rContainer.querySelectorAll('button').forEach(btn => {
                    if (btn.closest('#prem-vip-perk')) return;
                    btn.outerHTML = `<button type="button" onclick="window.HL_scrollToPlans('Plus')" class="bg-[#F3C68F] text-[#0D3322] px-3 py-1 rounded-lg text-[11px] font-extrabold"><i class="fa-solid fa-lock mr-1"></i> Mở ở Plus</button>`;
                });
            }
            if (plan === 'premium') {
                rContainer.insertAdjacentHTML('beforeend', `
                    <div id="prem-vip-perk" class="sm:col-span-2 p-3.5 rounded-xl border-2 border-[#0D3322] bg-[#0D3322] text-cream flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                            <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-[#F3C68F] text-[#0D3322]">Đặc quyền Premium</span>
                            <div class="font-bold text-white mt-1">Ưu tiên giữ chỗ & Tặng quà lưu niệm bản địa miễn phí tại đối tác Huế</div>
                        </div>
                        <button type="button" onclick="applyRewardToBooking('PREMIUM-VIP', 'Ưu tiên giữ chỗ & Quà lưu niệm bản địa Premium')" class="bg-[#F3C68F] text-[#0D3322] px-3.5 py-2 rounded-lg text-[11px] font-extrabold shrink-0">
                            Đặt ưu tiên ngay
                        </button>
                    </div>
                `);
            }
        }
    }

    /* ================= 5. ĐỒNG BỘ TỨC THÌ TOÀN BỘ GIAO DIỆN ================= */
    function applyAllEntitlementsNow() {
        applyExploreEntitlements();
        applyPassportEntitlements();
        renderPremiumMissionsSection();
        updateAiQuotaBadge();
        renderPremiumAiPlannerBar();
        renderCmsEntitlementStatus();
    }

    function scheduleEntitlementSync() {
        if (syncTimer) clearTimeout(syncTimer);
        syncTimer = setTimeout(() => {
            if (isSyncing) return;
            isSyncing = true;
            try {
                applyAllEntitlementsNow();
            } finally {
                isSyncing = false;
            }
        }, 0);
    }

    function hookExistingFunctions() {
        const fnNames = [
            'applyManualTranslations',
            'openPlaceDetail',
            'handleAiChatSubmit',
            'renderExploreGrid',
            'renderPassport',
            'renderPlans',
            'choosePlan'
        ];

        fnNames.forEach(name => {
            const orig = window[name];
            if (typeof orig !== 'function' || orig._hlWrapped) return;

            const wrapped = function (...args) {
                if (name === 'openPlaceDetail') {
                    const spotId = args[0];
                    if (getCurrentPlan() === 'free' && !FREE_ALLOWED_SPOTS.includes(spotId)) {
                        scrollToPlans('Plus');
                        return;
                    }
                }
                if (name === 'handleAiChatSubmit' && args[0]) {
                    const e = args[0];
                    if (getCurrentPlan() === 'free') {
                        const used = getAiUsageToday();
                        if (used >= FREE_DAILY_AI_LIMIT) {
                            if (typeof e.preventDefault === 'function') e.preventDefault();
                            scrollToPlans('Plus (không giới hạn lượt hỏi AI)');
                            return;
                        }
                        const input = document.getElementById('ai-chat-input');
                        if (input && input.value.trim()) {
                            incrementAiUsage();
                        }
                    }
                }
                if (name === 'choosePlan' && args[0]) {
                    persistPlan(args[0]);
                }

                const res = orig.apply(this, args);
                scheduleEntitlementSync();
                return res;
            };
            wrapped._hlWrapped = true;
            window[name] = wrapped;
        });
    }

    /* ================= 6. 3 NÚT PHÂN QUYỀN GÓI TRONG CMS ================= */
    function renderCmsEntitlementStatus() {
        const bar = document.getElementById('cms-entitlement-bar');
        if (!bar) return;

        const plan = getCurrentPlan();
        const planUpper = plan.toUpperCase();
        const used = getAiUsageToday();

        const plans = [
            { id: 'free', label: 'Gói Free ($0)' },
            { id: 'plus', label: 'Gói Plus ($4.99)' },
            { id: 'premium', label: 'Gói Premium ($9.99)' }
        ];

        bar.innerHTML = `
            <div class="bg-white p-5 rounded-3xl shadow-lg border border-[#0D3322]/15 space-y-4 text-xs">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <span class="font-extrabold text-[#0D3322] uppercase">Phân quyền gói trong CMS:</span>
                        <span id="hl-cms-active-badge" class="ml-2 bg-[#0D3322] text-[#F3C68F] px-3 py-1 rounded-full font-black">${planUpper}</span>
                    </div>
                    <div class="text-black/75 font-semibold">
                        Lượt hỏi AI hôm nay: <strong>${used}</strong> ${plan === 'free' ? `/ ${FREE_DAILY_AI_LIMIT} (Giới hạn Free)` : '(Không giới hạn)'}
                    </div>
                </div>

                <div class="flex flex-wrap gap-2">
                    ${plans.map(item => {
                        const active = plan === item.id;
                        return `
                            <button type="button" data-hl-plan-btn="${item.id}" onclick="window.HL_cmsSetPlan('${item.id}')"
                                class="px-4 py-2 rounded-xl font-extrabold transition ${
                                    active
                                        ? 'bg-[#0D3322] text-[#F3C68F] ring-2 ring-[#A3E635]'
                                        : 'bg-cream text-[#0D3322] border border-[#0D3322]/25 hover:bg-[#0D3322]/10'
                                }">
                                ${item.label} ${active ? '✓' : ''}
                            </button>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    function updateCmsButtonsVisual(planId) {
        const activePlan = normalizePlan(planId) || getCurrentPlan();
        const badge = document.getElementById('hl-cms-active-badge');
        if (badge) badge.textContent = activePlan.toUpperCase();

        document.querySelectorAll('[data-hl-plan-btn]').forEach(btn => {
            const btnPlan = btn.getAttribute('data-hl-plan-btn');
            const isSelected = btnPlan === activePlan;
            const baseLabel = btnPlan === 'free'
                ? 'Gói Free ($0)'
                : btnPlan === 'plus'
                    ? 'Gói Plus ($4.99)'
                    : 'Gói Premium ($9.99)';

            btn.textContent = `${baseLabel} ${isSelected ? '✓' : ''}`.trim();
            btn.className = `px-4 py-2 rounded-xl font-extrabold transition ${
                isSelected
                    ? 'bg-[#0D3322] text-[#F3C68F] ring-2 ring-[#A3E635]'
                    : 'bg-cream text-[#0D3322] border border-[#0D3322]/25 hover:bg-[#0D3322]/10'
            }`;
        });
    }

    window.HL_cmsSetPlan = function (planId) {
        const nextPlan = persistPlan(planId);
        updateCmsButtonsVisual(nextPlan);
        applyAllEntitlementsNow();

        if (typeof showNotice === 'function') {
            showNotice(`Đã chuyển sang gói ${nextPlan.toUpperCase()} thành công!`);
        }
    };

    window.HL_scrollToPlans = scrollToPlans;

    function watchLiveDomChanges() {
        if (typeof MutationObserver === 'undefined' || !document.body) return;
        const observer = new MutationObserver((mutations) => {
            if (isSyncing) return;
            for (const m of mutations) {
                for (const node of m.addedNodes) {
                    if (node.nodeType !== 1) continue;
                    if (node.id === 'cms-entitlement-bar' || (node.querySelector && node.querySelector('#cms-entitlement-bar'))) {
                        renderCmsEntitlementStatus();
                        return;
                    }
                    if (node.id === 'ai-chat-messages' || (node.querySelector && node.querySelector('#ai-chat-messages'))) {
                        updateAiQuotaBadge();
                        renderPremiumAiPlannerBar();
                        return;
                    }
                }
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    window.addEventListener('storage', (ev) => {
        if (ev.key === 'huelocal_passport') {
            activePlanCache = null;
            applyAllEntitlementsNow();
        }
    });

    function initEntitlements() {
        hookExistingFunctions();
        watchLiveDomChanges();
        applyAllEntitlementsNow();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initEntitlements);
    } else {
        initEntitlements();
    }
})();
