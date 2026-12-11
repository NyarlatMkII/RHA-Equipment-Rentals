// ============================================================
// Equipment Rental & Barcode Tracking System — Frontend App
// Works live with Supabase + Edge Function, or locally in Demo Mode
// when config.js still contains placeholder credentials.
// ============================================================

(function () {
  const cfg = window.APP_CONFIG || {};
  const STAFF_AUTH_EMAIL = cfg.STAFF_AUTH_EMAIL || "staff@rentals.local";
  const IS_DEMO =
    !cfg.SUPABASE_URL ||
    cfg.SUPABASE_URL.includes("YOUR_SUPABASE_URL") ||
    !cfg.SUPABASE_ANON_KEY ||
    cfg.SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY");

  const supabaseClient = IS_DEMO
    ? null
    : window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  // ---- Distinct Accessible Palette for Pairing Calendar Pickups & Returns ----
  const BOOKING_PALETTE = [
    { bg: "#dbeafe", text: "#1e3a8a", accent: "#2563eb" }, // Blue
    { bg: "#dcfce7", text: "#14532d", accent: "#16a34a" }, // Emerald
    { bg: "#f3e8ff", text: "#581c87", accent: "#9333ea" }, // Purple
    { bg: "#ffe4e6", text: "#881337", accent: "#e11d48" }, // Rose
    { bg: "#ffedd5", text: "#7c2d12", accent: "#ea580c" }, // Orange
    { bg: "#ccfbf1", text: "#134e4a", accent: "#0d9488" }, // Teal
    { bg: "#e0e7ff", text: "#312e81", accent: "#4f46e5" }, // Indigo
    { bg: "#fce7f3", text: "#831843", accent: "#db2777" }, // Pink
    { bg: "#cffafe", text: "#164e63", accent: "#0891b2" }, // Cyan
    { bg: "#fef3c7", text: "#78350f", accent: "#d97706" }, // Amber
    { bg: "#ecfccb", text: "#365314", accent: "#65a30d" }, // Lime
    { bg: "#fee2e2", text: "#7f1d1d", accent: "#dc2626" }, // Red
  ];

  function getBookingColor(bookingId) {
    const str = String(bookingId || "");
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return BOOKING_PALETTE[Math.abs(hash) % BOOKING_PALETTE.length];
  }

  // ---- Application State ----
  const state = {
    staffUser: null,
    publicItems: [],
    availableItems: [],
    selectedGroupQty: new Map(),
    staffItems: [],
    bookings: [],
    history: [],
    checkoutQueue: [], // [{ barcode, name, category, conflictNote }]
    linkedBookingId: null,
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    selectedLabelBarcodes: new Set(),
  };

  // ---- Demo Mode In-Memory Data ----
  const demoDb = {
    items: [
      { barcode: "TBL-001", name: "Tables", category: "Event Setup & Furniture", status: "available", current_borrower: null, current_group: null, checked_out_at: null, notes: "" },
      { barcode: "TBL-002", name: "Tables", category: "Event Setup & Furniture", status: "available", current_borrower: null, current_group: null, checked_out_at: null, notes: "" },
      { barcode: "TBL-003", name: "Tables", category: "Event Setup & Furniture", status: "available", current_borrower: null, current_group: null, checked_out_at: null, notes: "" },
      { barcode: "TBL-004", name: "Tables", category: "Event Setup & Furniture", status: "available", current_borrower: null, current_group: null, checked_out_at: null, notes: "" },
      { barcode: "TBL-005", name: "Tables", category: "Event Setup & Furniture", status: "available", current_borrower: null, current_group: null, checked_out_at: null, notes: "" },
      { barcode: "TBL-006", name: "Tables", category: "Event Setup & Furniture", status: "checked_out", current_borrower: "Jordan Lee", current_group: "Nye RAs", checked_out_at: new Date(Date.now() - 4 * 3600 * 1000).toISOString(), notes: "" },
      { barcode: "TBL-007", name: "Tables", category: "Event Setup & Furniture", status: "checked_out", current_borrower: "Jordan Lee", current_group: "Nye RAs", checked_out_at: new Date(Date.now() - 4 * 3600 * 1000).toISOString(), notes: "" },
      { barcode: "TBL-008", name: "Tables", category: "Event Setup & Furniture", status: "checked_out", current_borrower: "Jordan Lee", current_group: "Nye RAs", checked_out_at: new Date(Date.now() - 4 * 3600 * 1000).toISOString(), notes: "" },
      { barcode: "SPK-001", name: "Block Rocker Bluetooth Speaker", category: "Audio Lighting & Effects", status: "available", current_borrower: null, current_group: null, checked_out_at: null, notes: "" },
      { barcode: "POP-001", name: "Popcorn Machine", category: "Food & Beverage", status: "available", current_borrower: null, current_group: null, checked_out_at: null, notes: "" },
      { barcode: "NSW-001", name: "Nintendo Switch", category: "Video Games & Consoles", status: "available", current_borrower: null, current_group: null, checked_out_at: null, notes: "" },
    ],
    bookings: [
      {
        id: "demo-bk-1001",
        borrower_name: "Samira Patel",
        borrower_email: "samira@example.com",
        group_name: "Nye RAs",
        pickup_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        return_at: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
        extended_reason: null,
        status: "confirmed",
        booking_items: [{ barcode: "TBL-001" }, { barcode: "TBL-002" }, { barcode: "SPK-001" }],
      },
      {
        id: "demo-bk-2002",
        borrower_name: "Devon Brooks",
        borrower_email: "devon@example.com",
        group_name: "Nye RAs",
        pickup_at: new Date(Date.now() + 26 * 3600 * 1000).toISOString(),
        return_at: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
        extended_reason: "Weekend hall event",
        status: "confirmed",
        booking_items: [{ barcode: "POP-001" }, { barcode: "NSW-001" }],
      },
    ],
    history: [
      {
        id: 1,
        timestamp: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
        barcode: "TBL-006",
        item_name: "Tables",
        action: "check_out",
        borrower: "Jordan Lee",
        group_name: "Nye RAs",
        staff_renter: "Alex",
        notes: "Lobby tabling",
      },
      {
        id: 2,
        timestamp: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
        barcode: "TBL-007",
        item_name: "Tables",
        action: "check_out",
        borrower: "Jordan Lee",
        group_name: "Nye RAs",
        staff_renter: "Alex",
        notes: "Lobby tabling",
      },
      {
        id: 3,
        timestamp: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
        barcode: "TBL-008",
        item_name: "Tables",
        action: "check_out",
        borrower: "Jordan Lee",
        group_name: "Nye RAs",
        staff_renter: "Alex",
        notes: "Lobby tabling",
      },
    ],
  };

  // ---- Utilities ----
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function clumpKey(name, category) {
    return `${String(name || "").trim().toLowerCase()}||${String(category || "").trim().toLowerCase()}`;
  }

  function isSameLocalDay(d1, d2) {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  }

  function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function toLocalInputValue(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function showToast(message, type = "info") {
    const container = $("toastContainer");
    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 4600);
  }

  function playBeep(kind = "scan") {
    const toggle = $("soundToggle");
    if (toggle && !toggle.checked) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      if (kind === "checkin") {
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
      } else if (kind === "error") {
        osc.frequency.setValueAtTime(240, ctx.currentTime);
        gain.gain.setValueAtTime(0.09, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.22);
      } else {
        osc.frequency.setValueAtTime(920, ctx.currentTime);
        gain.gain.setValueAtTime(0.07, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.09);
      }
    } catch (_) {
      // Ignore audio errors if browser blocks autoplay
    }
  }

  function generateBatchBarcodes(startBarcode, quantity) {
    const qty = Math.max(1, Math.min(100, Number(quantity) || 1));
    const clean = startBarcode.trim().toUpperCase();
    if (qty === 1) return [clean];

    const match = clean.match(/^(.*?)(\d+)$/);
    if (match) {
      const prefix = match[1];
      const numStr = match[2];
      const startNum = parseInt(numStr, 10);
      const padLen = numStr.length;
      return Array.from({ length: qty }, (_, idx) => `${prefix}${String(startNum + idx).padStart(padLen, "0")}`);
    }
    const prefix = clean.endsWith("-") ? clean : `${clean}-`;
    return Array.from({ length: qty }, (_, idx) => `${prefix}${String(idx + 1).padStart(3, "0")}`);
  }

  // ---- 48-Hour & Friday-to-Monday Weekend Rule ----
  function evaluateRentalDuration(pickupLocal, returnLocal) {
    if (!pickupLocal || !returnLocal) return { valid: false, reason: "empty" };
    const pickup = new Date(pickupLocal);
    const ret = new Date(returnLocal);
    if (isNaN(pickup.getTime()) || isNaN(ret.getTime())) return { valid: false, reason: "invalid" };
    if (ret <= pickup) return { valid: false, reason: "order", message: "Return time must be after pickup time." };

    const diffHours = (ret.getTime() - pickup.getTime()) / (1000 * 60 * 60);

    const pDay = new Date(pickup.getFullYear(), pickup.getMonth(), pickup.getDate());
    const rDay = new Date(ret.getFullYear(), ret.getMonth(), ret.getDate());
    const calDays = Math.round((rDay - pDay) / (1000 * 60 * 60 * 24));
    const isWeekendException = pDay.getDay() === 5 && rDay.getDay() === 1 && calDays === 3;

    const needsReason = diffHours > 48 && !isWeekendException;
    return {
      valid: true,
      diffHours,
      isWeekendException,
      needsReason,
      pickupIso: pickup.toISOString(),
      returnIso: ret.toISOString(),
    };
  }

  // ---- Navigation ----
  function switchView(viewName) {
    document.querySelectorAll(".view").forEach((el) => el.classList.remove("active"));
    document.querySelectorAll(".nav-btn").forEach((btn) => btn.classList.remove("active"));
    const target = $(`view-${viewName}`);
    if (target) target.classList.add("active");
    const activeBtn = document.querySelector(`.nav-btn[data-view="${viewName}"]`);
    if (activeBtn) activeBtn.classList.add("active");

    if (viewName === "public-inventory") loadPublicInventory();
    if (viewName === "public-booking") refreshPublicAvailability();
    if (viewName === "staff-portal" && state.staffUser) {
      loadStaffData();
      setTimeout(() => $("barcodeInput")?.focus(), 100);
    } else if (viewName === "staff-portal" && !state.staffUser) {
      setTimeout(() => $("loginPassword")?.focus(), 100);
    }
  }

  function switchStaffTab(tabName) {
    document.querySelectorAll(".staff-tab").forEach((el) => el.classList.remove("active"));
    document.querySelectorAll(".tab-btn").forEach((btn) => btn.classList.remove("active"));
    $(`staff-tab-${tabName}`)?.classList.add("active");
    document.querySelector(`.tab-btn[data-staff-tab="${tabName}"]`)?.classList.add("active");

    if (tabName === "scan") setTimeout(() => $("barcodeInput")?.focus(), 80);
    if (tabName === "calendar") renderAdminCalendar();
    if (tabName === "labels") renderLabelSelector();
  }

  // ---- Public Inventory (Clumped by Name + Category) ----
  async function loadPublicInventory() {
    if (IS_DEMO) {
      state.publicItems = demoDb.items
        .filter((i) => i.status !== "maintenance")
        .map(({ barcode, name, category, status }) => ({ barcode, name, category, status }));
    } else {
      const { data, error } = await supabaseClient.rpc("get_public_inventory");
      if (error) {
        showToast("Could not load equipment catalog.", "error");
        return;
      }
      state.publicItems = data || [];
    }

    const catSelect = $("pubCategoryFilter");
    const currentVal = catSelect.value;
    const categories = [...new Set(state.publicItems.map((i) => i.category))].sort();
    catSelect.innerHTML =
      `<option value="all">All Categories</option>` +
      categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    if (categories.includes(currentVal)) catSelect.value = currentVal;

    renderPublicInventory();
  }

  function buildClumpedPublicList(items) {
    const groups = new Map();
    for (const item of items) {
      const key = clumpKey(item.name, item.category);
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          name: item.name,
          category: item.category,
          total: 0,
          available: 0,
        });
      }
      const g = groups.get(key);
      g.total += 1;
      if (item.status === "available") g.available += 1;
    }
    return [...groups.values()].sort((a, b) =>
      a.category.localeCompare(b.category) || a.name.localeCompare(b.name)
    );
  }

  function renderPublicInventory() {
    const q = $("pubSearch").value.trim().toLowerCase();
    const cat = $("pubCategoryFilter").value;
    const st = $("pubStatusFilter").value;

    const clumped = buildClumpedPublicList(state.publicItems).filter((group) => {
      if (cat !== "all" && group.category !== cat) return false;
      if (st === "available" && group.available === 0) return false;
      if (st === "out" && group.available > 0) return false;
      if (q && !`${group.name} ${group.category}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const tbody = $("publicInventoryBody");
    if (clumped.length === 0) {
      tbody.innerHTML = `<tr><td colspan="3" class="empty-cell">No matching equipment found.</td></tr>`;
      return;
    }

    tbody.innerHTML = clumped
      .map((group) => {
        const isAvailable = group.available > 0;
        const badgeText =
          group.total > 1
            ? `${group.available}/${group.total} available`
            : isAvailable
              ? "Available"
              : "Currently Out";

        return `
          <tr>
            <td><strong>${escapeHtml(group.name)}</strong></td>
            <td>${escapeHtml(group.category)}</td>
            <td>
              <span class="pill pill-${isAvailable ? "available" : "checked_out"}">
                ${escapeHtml(badgeText)}
              </span>
            </td>
          </tr>`;
      })
      .join("");
  }

  // ---- Public Booking Portal (Clumped with Quantity Steppers) ----
  function initDefaultBookingTimes() {
    const now = new Date();
    now.setMinutes(0, 0, 0);
    const pickup = new Date(now.getTime() + 2 * 3600 * 1000);
    const ret = new Date(pickup.getTime() + 24 * 3600 * 1000);
    $("bookPickup").value = toLocalInputValue(pickup);
    $("bookReturn").value = toLocalInputValue(ret);
  }

  function getClumpedAvailableGroups() {
    const groups = new Map();
    for (const item of state.availableItems) {
      const key = clumpKey(item.name, item.category);
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          name: item.name,
          category: item.category,
          barcodes: [],
        });
      }
      groups.get(key).barcodes.push(item.barcode);
    }
    return [...groups.values()].sort((a, b) =>
      a.category.localeCompare(b.category) || a.name.localeCompare(b.name)
    );
  }

  function getTotalSelectedItemCount() {
    let total = 0;
    for (const qty of state.selectedGroupQty.values()) total += qty;
    return total;
  }

  async function refreshPublicAvailability() {
    const pickupVal = $("bookPickup").value;
    const returnVal = $("bookReturn").value;
    const banner = $("durationBanner");
    const extGroup = $("extendedReasonGroup");
    const extInput = $("bookExtendedReason");
    const listEl = $("availableItemsList");
    const helper = $("availHelperText");

    const check = evaluateRentalDuration(pickupVal, returnVal);
    if (!check.valid) {
      banner.className = "duration-banner duration-err";
      banner.textContent = check.message || "Select valid pickup and return times.";
      banner.classList.remove("hidden");
      extGroup.classList.add("hidden");
      extInput.required = false;
      listEl.innerHTML = "";
      helper.textContent = "Fix pickup and return times above to view available gear.";
      return;
    }

    const hrsRounded = Math.round(check.diffHours * 10) / 10;
    if (check.isWeekendException && check.diffHours > 48) {
      banner.className = "duration-banner duration-ok";
      banner.textContent = `Weekend rental (${hrsRounded} hours, Friday to Monday) — eligible under weekend exception.`;
      extGroup.classList.add("hidden");
      extInput.required = false;
    } else if (check.needsReason) {
      banner.className = "duration-banner duration-warn";
      banner.textContent = `Extended rental (${hrsRounded} hours) — longer than 48 hours. Please explain why below to continue.`;
      extGroup.classList.remove("hidden");
      extInput.required = true;
    } else {
      banner.className = "duration-banner duration-ok";
      banner.textContent = `Standard rental duration: ${hrsRounded} hours.`;
      extGroup.classList.add("hidden");
      extInput.required = false;
    }
    banner.classList.remove("hidden");

    helper.textContent = "Checking availability for your selected time window...";
    if (IS_DEMO) {
      const pMs = new Date(check.pickupIso).getTime();
      const rMs = new Date(check.returnIso).getTime();
      const soon = pMs <= Date.now() + 2 * 3600 * 1000;
      state.availableItems = demoDb.items.filter((item) => {
        if (item.status === "maintenance") return false;
        if (item.status === "checked_out" && soon) return false;
        const overlaps = demoDb.bookings.some(
          (b) =>
            (b.status === "confirmed" || b.status === "picked_up") &&
            new Date(b.pickup_at).getTime() < rMs &&
            new Date(b.return_at).getTime() > pMs &&
            b.booking_items.some((bi) => bi.barcode === item.barcode)
        );
        return !overlaps;
      });
    } else {
      const { data, error } = await supabaseClient.rpc("get_available_items", {
        p_pickup: check.pickupIso,
        p_return: check.returnIso,
      });
      if (error) {
        helper.textContent = "Could not load availability. Please try again.";
        return;
      }
      state.availableItems = data || [];
    }

    const groups = getClumpedAvailableGroups();
    const maxByKey = new Map(groups.map((g) => [g.key, g.barcodes.length]));
    for (const [key, qty] of [...state.selectedGroupQty.entries()]) {
      const maxAvail = maxByKey.get(key) || 0;
      if (maxAvail === 0) state.selectedGroupQty.delete(key);
      else if (qty > maxAvail) state.selectedGroupQty.set(key, maxAvail);
    }

    renderAvailableItems();
  }

  function renderAvailableItems() {
    const listEl = $("availableItemsList");
    const helper = $("availHelperText");
    const groups = getClumpedAvailableGroups();
    $("selectedCountPill").textContent = `${getTotalSelectedItemCount()} selected`;

    if (groups.length === 0) {
      helper.textContent = "No equipment is available during this time window. Try a different date or time.";
      listEl.innerHTML = "";
      return;
    }

    helper.textContent = `${state.availableItems.length} total unit(s) available across ${groups.length} equipment type(s):`;
    listEl.innerHTML = groups
      .map((g) => {
        const availCount = g.barcodes.length;
        const qty = state.selectedGroupQty.get(g.key) || 0;
        const isSelected = qty > 0;

        if (availCount === 1) {
          return `
            <label class="avail-item-card single-toggle ${isSelected ? "selected" : ""}">
              <input type="checkbox" data-single-key="${escapeHtml(g.key)}" ${isSelected ? "checked" : ""} />
              <div>
                <span class="avail-item-name">${escapeHtml(g.name)}</span>
                <span class="avail-item-cat">${escapeHtml(g.category)}</span>
              </div>
            </label>`;
        }

        return `
          <div class="avail-item-card ${isSelected ? "selected" : ""}" data-group-card="${escapeHtml(g.key)}">
            <div>
              <span class="avail-item-name">${escapeHtml(g.name)}</span>
              <span class="avail-item-cat">${escapeHtml(g.category)} &middot; ${availCount} available</span>
            </div>
            <div class="qty-stepper">
              <button type="button" class="qty-btn" data-qty-delta="-1" data-qty-key="${escapeHtml(g.key)}" ${qty <= 0 ? "disabled" : ""} aria-label="Decrease quantity">&minus;</button>
              <span class="qty-val">${qty}</span>
              <button type="button" class="qty-btn" data-qty-delta="1" data-qty-key="${escapeHtml(g.key)}" ${qty >= availCount ? "disabled" : ""} aria-label="Increase quantity">+</button>
            </div>
          </div>`;
      })
      .join("");

    listEl.querySelectorAll("[data-single-key]").forEach((cb) => {
      cb.addEventListener("change", (e) => {
        const key = e.target.dataset.singleKey;
        if (e.target.checked) state.selectedGroupQty.set(key, 1);
        else state.selectedGroupQty.delete(key);
        renderAvailableItems();
      });
    });

    listEl.querySelectorAll("[data-qty-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.qtyKey;
        const delta = Number(btn.dataset.qtyDelta);
        const group = groups.find((g) => g.key === key);
        if (!group) return;
        const next = Math.max(0, Math.min(group.barcodes.length, (state.selectedGroupQty.get(key) || 0) + delta));
        if (next === 0) state.selectedGroupQty.delete(key);
        else state.selectedGroupQty.set(key, next);
        renderAvailableItems();
      });
    });
  }

  async function handlePublicBookingSubmit(e) {
    e.preventDefault();
    const pickupLocal = $("bookPickup").value;
    const returnLocal = $("bookReturn").value;
    const check = evaluateRentalDuration(pickupLocal, returnLocal);
    if (!check.valid) {
      showToast(check.message || "Please choose valid pickup and return times.", "error");
      return;
    }

    const groups = getClumpedAvailableGroups();
    const chosenBarcodes = [];
    for (const g of groups) {
      const qty = state.selectedGroupQty.get(g.key) || 0;
      if (qty > 0) {
        chosenBarcodes.push(...g.barcodes.slice(0, qty));
      }
    }

    if (chosenBarcodes.length === 0) {
      showToast("Please select at least one equipment item.", "warn");
      return;
    }
    const extendedReason = $("bookExtendedReason").value.trim();
    if (check.needsReason && !extendedReason) {
      showToast("Please explain why you need an extended rental (>48 hours).", "warn");
      $("bookExtendedReason").focus();
      return;
    }

    const payload = {
      borrower_name: $("bookName").value.trim(),
      borrower_email: $("bookEmail").value.trim(),
      group_name: $("bookGroup").value.trim(),
      pickup_at: check.pickupIso,
      return_at: check.returnIso,
      pickup_local: pickupLocal,
      return_local: returnLocal,
      barcodes: chosenBarcodes,
      extended_reason: check.needsReason ? extendedReason : "",
    };

    const btn = $("submitBookingBtn");
    btn.disabled = true;
    btn.textContent = "Submitting...";

    try {
      let result;
      if (IS_DEMO) {
        const newId = "demo-" + Math.random().toString(36).slice(2, 10);
        demoDb.bookings.push({
          id: newId,
          borrower_name: payload.borrower_name,
          borrower_email: payload.borrower_email,
          group_name: payload.group_name,
          pickup_at: payload.pickup_at,
          return_at: payload.return_at,
          extended_reason: payload.extended_reason || null,
          status: "confirmed",
          booking_items: payload.barcodes.map((barcode) => ({ barcode })),
        });
        result = {
          reference: newId.slice(0, 8).toUpperCase(),
          email_sent: false,
          email_note: "Demo Mode: booking added to local Admin Calendar (no email sent in Demo Mode).",
        };
      } else {
        const { data, error } = await supabaseClient.functions.invoke("create-booking", {
          body: payload,
        });
        if (error) throw new Error(error.message || "Could not create booking.");
        if (data?.error) throw new Error(data.error);
        result = data;
      }

      $("confirmTitle").textContent = `Reservation #${result.reference}`;
      $("confirmSummary").textContent = `Reserved ${payload.barcodes.length} item(s) for ${payload.borrower_name} (${payload.group_name}) from ${formatDateTime(payload.pickup_at)} to ${formatDateTime(payload.return_at)}.`;
      $("confirmEmailNote").textContent = result.email_sent
        ? `A confirmation email has been sent to ${payload.borrower_email}.`
        : result.email_note || "";

      $("publicBookingForm").classList.add("hidden");
      $("bookingConfirmationCard").classList.remove("hidden");
      state.selectedGroupQty.clear();
      showToast("Booking confirmed!", "success");
    } catch (err) {
      showToast(err.message || "Booking failed.", "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Confirm Booking";
    }
  }

  // ---- Staff Authentication (Single Shared Password) ----
  async function checkStaffSession() {
    if (IS_DEMO) {
      $("demoLoginHint").classList.remove("hidden");
      return;
    }
    const { data } = await supabaseClient.auth.getSession();
    if (data?.session?.user) {
      setStaffSignedIn(data.session.user);
    }
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      if (session?.user) setStaffSignedIn(session.user);
      else setStaffSignedOut();
    });
  }

  function setStaffSignedIn(user) {
    state.staffUser = user;
    $("staffLoginCard").classList.add("hidden");
    $("staffWorkspace").classList.remove("hidden");
    $("staffUserStatus").textContent = IS_DEMO ? "Staff Mode (Demo)" : "Staff Mode";
    const savedRenter = sessionStorage.getItem("staff_renter_name");
    if (savedRenter && $("checkoutRenter") && !$("checkoutRenter").value) {
      $("checkoutRenter").value = savedRenter;
    }
    loadStaffData();
  }

  function setStaffSignedOut() {
    state.staffUser = null;
    $("staffWorkspace").classList.add("hidden");
    $("staffLoginCard").classList.remove("hidden");
    $("loginPassword").value = "";
  }

  async function handleStaffLogin(e) {
    e.preventDefault();
    const errEl = $("loginError");
    errEl.classList.add("hidden");

    if (IS_DEMO) {
      setStaffSignedIn({ email: STAFF_AUTH_EMAIL });
      showToast("Unlocked Staff Portal (Demo Mode)", "success");
      return;
    }

    const password = $("loginPassword").value;
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: STAFF_AUTH_EMAIL,
      password,
    });
    if (error) {
      errEl.textContent = "Incorrect staff password. Please try again.";
      errEl.classList.remove("hidden");
      $("loginPassword").select();
      return;
    }
    setStaffSignedIn(data.user);
    showToast("Staff Portal unlocked.", "success");
  }

  // ---- Load All Staff Data ----
  async function loadStaffData() {
    if (IS_DEMO) {
      state.staffItems = [...demoDb.items];
      state.bookings = [...demoDb.bookings];
      state.history = [...demoDb.history].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    } else {
      const [itemsRes, bookingsRes, histRes] = await Promise.all([
        supabaseClient.from("items").select("*").order("category").order("name").order("barcode"),
        supabaseClient.from("bookings").select("*, booking_items(barcode)").order("pickup_at", { ascending: true }),
        supabaseClient.from("rental_history").select("*").order("timestamp", { ascending: false }).limit(500),
      ]);
      if (itemsRes.error || bookingsRes.error || histRes.error) {
        showToast("Error refreshing staff data.", "error");
        return;
      }
      state.staffItems = itemsRes.data || [];
      state.bookings = bookingsRes.data || [];
      state.history = histRes.data || [];
    }

    renderStaffInventory();
    renderAdminCalendar();
    renderAdminBookingsTable();
    renderHistoryTable();
    renderLabelSelector();
  }

  // ---- Barcode Scan Station ----
  function addSessionActivity(text, kind) {
    const ul = $("sessionActivityList");
    if (ul.querySelector(".muted-text")) ul.innerHTML = "";
    const li = document.createElement("li");
    li.className = kind === "in" ? "activity-in" : "activity-out";
    li.textContent = `${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} — ${text}`;
    ul.prepend(li);
  }

  function findUpcomingBookingConflict(barcode) {
    const now = Date.now();
    const horizon = now + 48 * 3600 * 1000;
    return state.bookings.find((b) => {
      if (b.status !== "confirmed") return false;
      if (state.linkedBookingId && b.id === state.linkedBookingId) return false;
      const start = new Date(b.pickup_at).getTime();
      return start >= now - 2 * 3600 * 1000 && start <= horizon && b.booking_items?.some((bi) => bi.barcode === barcode);
    });
  }

  async function handleBarcodeScan(e) {
    e.preventDefault();
    const input = $("barcodeInput");
    const code = input.value.trim().toUpperCase();
    input.value = "";
    input.focus();
    if (!code) return;

    $("unknownBarcodeBox").classList.add("hidden");
    const item = state.staffItems.find((i) => i.barcode.toUpperCase() === code);

    if (!item) {
      playBeep("error");
      $("unknownBarcodeValue").textContent = code;
      $("quickItemName").value = "";
      $("quickItemCategory").value = "General";
      $("unknownBarcodeBox").classList.remove("hidden");
      $("quickItemName").focus();
      return;
    }

    if (item.status === "checked_out") {
      await checkInItem(item);
      return;
    }

    if (item.status === "maintenance") {
      playBeep("error");
      showToast(`${item.name} is currently marked as Maintenance.`, "warn");
      return;
    }

    if (state.checkoutQueue.some((q) => q.barcode === item.barcode)) {
      playBeep("error");
      showToast(`${item.name} (${item.barcode}) is already in the checkout list.`, "warn");
      return;
    }

    const conflict = findUpcomingBookingConflict(item.barcode);
    const conflictNote = conflict
      ? `Heads up: booked by ${conflict.borrower_name} (${conflict.group_name}) at ${formatDateTime(conflict.pickup_at)}`
      : "";

    state.checkoutQueue.push({
      barcode: item.barcode,
      name: item.name,
      category: item.category,
      conflictNote,
    });
    playBeep("scan");
    renderCheckoutQueue();
    if (conflictNote) showToast(conflictNote, "warn");
  }

  async function checkInItem(item) {
    const prevBorrower = item.current_borrower || "Unknown";
    const prevGroup = item.current_group || "";
    const staffRenter = ($("checkoutRenter")?.value || "").trim() || null;

    if (IS_DEMO) {
      const target = demoDb.items.find((i) => i.barcode === item.barcode);
      if (target) {
        target.status = "available";
        target.current_borrower = null;
        target.current_group = null;
        target.checked_out_at = null;
      }
      demoDb.history.unshift({
        id: Date.now(),
        timestamp: new Date().toISOString(),
        barcode: item.barcode,
        item_name: item.name,
        action: "check_in",
        borrower: prevBorrower,
        group_name: prevGroup,
        staff_renter: staffRenter,
        notes: "Auto check-in via barcode scan",
      });
    } else {
      const { error: upErr } = await supabaseClient
        .from("items")
        .update({
          status: "available",
          current_borrower: null,
          current_group: null,
          checked_out_at: null,
        })
        .eq("barcode", item.barcode);

      if (upErr) {
        playBeep("error");
        showToast(`Check-in failed: ${upErr.message}`, "error");
        return;
      }

      const { error: histErr } = await supabaseClient.from("rental_history").insert({
        barcode: item.barcode,
        item_name: item.name,
        action: "check_in",
        borrower: prevBorrower,
        group_name: prevGroup,
        staff_renter: staffRenter,
        notes: "Auto check-in",
      });
      if (histErr) {
        showToast(`History log warning: ${histErr.message}`, "warn");
      }

      const matchingBooking = state.bookings.find(
        (b) => b.status === "picked_up" && b.booking_items?.some((bi) => bi.barcode === item.barcode)
      );
      if (matchingBooking) {
        const otherStillOut = matchingBooking.booking_items.some((bi) => {
          if (bi.barcode === item.barcode) return false;
          const other = state.staffItems.find((x) => x.barcode === bi.barcode);
          return other && other.status === "checked_out";
        });
        if (!otherStillOut) {
          await supabaseClient.from("bookings").update({ status: "returned" }).eq("id", matchingBooking.id);
        }
      }
    }

    playBeep("checkin");
    const msg = `Checked in: ${item.name} (${item.barcode}) — returned from ${prevBorrower}${prevGroup ? ` / ${prevGroup}` : ""}`;
    showToast(msg, "success");
    addSessionActivity(msg, "in");
    await loadStaffData();
    $("barcodeInput")?.focus();
  }

  function renderCheckoutQueue() {
    $("queueCount").textContent = state.checkoutQueue.length;
    const ul = $("checkoutQueueList");
    if (state.checkoutQueue.length === 0) {
      ul.innerHTML = `<li class="queue-empty">No items scanned yet.</li>`;
      return;
    }

    ul.innerHTML = state.checkoutQueue
      .map(
        (item, idx) => `
        <li class="queue-item">
          <div>
            <strong>${escapeHtml(item.name)}</strong> <span class="muted-text">(${escapeHtml(item.barcode)})</span>
            ${item.conflictNote ? `<span class="queue-item-warn">&#9888; ${escapeHtml(item.conflictNote)}</span>` : ""}
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-remove-queue="${idx}">Remove</button>
        </li>`
      )
      .join("");

    ul.querySelectorAll("[data-remove-queue]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.checkoutQueue.splice(Number(btn.dataset.removeQueue), 1);
        renderCheckoutQueue();
        $("barcodeInput")?.focus();
      });
    });
  }

  async function handleCompleteCheckout(e) {
    e.preventDefault();
    if (state.checkoutQueue.length === 0) {
      showToast("Scan at least one available item first.", "warn");
      $("barcodeInput")?.focus();
      return;
    }

    const staffRenter = $("checkoutRenter").value.trim();
    const borrower = $("checkoutBorrower").value.trim();
    const group = $("checkoutGroup").value.trim();
    const notes = $("checkoutNotes").value.trim();
    const nowIso = new Date().toISOString();
    const barcodes = state.checkoutQueue.map((i) => i.barcode);

    if (staffRenter) {
      sessionStorage.setItem("staff_renter_name", staffRenter);
    }

    if (IS_DEMO) {
      for (const qItem of state.checkoutQueue) {
        const target = demoDb.items.find((i) => i.barcode === qItem.barcode);
        if (target) {
          target.status = "checked_out";
          target.current_borrower = borrower;
          target.current_group = group;
          target.checked_out_at = nowIso;
        }
        demoDb.history.unshift({
          id: Date.now() + Math.random(),
          timestamp: nowIso,
          barcode: qItem.barcode,
          item_name: qItem.name,
          action: "check_out",
          borrower,
          group_name: group,
          staff_renter: staffRenter,
          notes,
        });
      }
      if (state.linkedBookingId) {
        const bk = demoDb.bookings.find((b) => b.id === state.linkedBookingId);
        if (bk) bk.status = "picked_up";
      }
    } else {
      const { error: upErr } = await supabaseClient
        .from("items")
        .update({
          status: "checked_out",
          current_borrower: borrower,
          current_group: group,
          checked_out_at: nowIso,
        })
        .in("barcode", barcodes);

      if (upErr) {
        showToast(`Checkout failed: ${upErr.message}`, "error");
        return;
      }

      const historyRows = state.checkoutQueue.map((qItem) => ({
        barcode: qItem.barcode,
        item_name: qItem.name,
        action: "check_out",
        borrower,
        group_name: group,
        staff_renter: staffRenter,
        booking_id: state.linkedBookingId || null,
        notes: notes || null,
      }));
      const { error: histErr } = await supabaseClient.from("rental_history").insert(historyRows);
      if (histErr) {
        showToast(`Items checked out, but history log failed: ${histErr.message}`, "warn");
      }

      if (state.linkedBookingId) {
        await supabaseClient.from("bookings").update({ status: "picked_up" }).eq("id", state.linkedBookingId);
      }
    }

    const summary = `Checked out ${barcodes.length} item(s) to ${borrower} (${group}) — by ${staffRenter}`;
    showToast(summary, "success");
    addSessionActivity(summary, "out");

    state.checkoutQueue = [];
    clearLinkedBooking();
    $("checkoutBorrower").value = "";
    $("checkoutGroup").value = "";
    $("checkoutNotes").value = "";
    renderCheckoutQueue();
    await loadStaffData();
    $("barcodeInput")?.focus();
  }

  function setLinkedBooking(booking) {
    state.linkedBookingId = booking.id;
    $("linkedBookingText").textContent = `${booking.borrower_name} (${booking.group_name}) — #${booking.id.slice(0, 8).toUpperCase()}`;
    $("linkedBookingBanner").classList.remove("hidden");
    $("checkoutBorrower").value = booking.borrower_name;
    $("checkoutGroup").value = booking.group_name;
  }

  function clearLinkedBooking() {
    state.linkedBookingId = null;
    $("linkedBookingBanner").classList.add("hidden");
  }

  // ---- Admin Calendar (Color-Paired Pickups & Returns) ----
  function summarizeBookingItems(bookingItems) {
    const counts = new Map();
    for (const bi of bookingItems || []) {
      const found = state.staffItems.find((i) => i.barcode === bi.barcode);
      const name = found ? found.name : bi.barcode;
      if (!counts.has(name)) counts.set(name, []);
      counts.get(name).push(bi.barcode);
    }
    return [...counts.entries()].map(([name, codes]) =>
      codes.length > 1 ? `${name} ×${codes.length} (${codes.join(", ")})` : `${name} (${codes[0]})`
    );
  }

  function renderAdminCalendar() {
    const grid = $("adminCalendarGrid");
    const year = state.calYear;
    const month = state.calMonth;
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();

    $("calMonthLabel").textContent = firstDay.toLocaleDateString([], { month: "long", year: "numeric" });

    const cells = [];
    const prevMonthDays = new Date(year, month, 0).getDate();
    for (let i = startWeekday - 1; i >= 0; i--) {
      cells.push({ date: new Date(year, month - 1, prevMonthDays - i), muted: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: new Date(year, month, d), muted: false });
    }
    while (cells.length % 7 !== 0) {
      const nextIdx = cells.length - (startWeekday + daysInMonth) + 1;
      cells.push({ date: new Date(year, month + 1, nextIdx), muted: true });
    }

    grid.innerHTML = cells
      .map((cell) => {
        const dayStart = new Date(cell.date.getFullYear(), cell.date.getMonth(), cell.date.getDate(), 0, 0, 0).getTime();
        const dayEnd = new Date(cell.date.getFullYear(), cell.date.getMonth(), cell.date.getDate(), 23, 59, 59).getTime();
        const isToday = isSameLocalDay(cell.date, today);

        const dayBookings = state.bookings.filter((b) => {
          const s = new Date(b.pickup_at).getTime();
          const e = new Date(b.return_at).getTime();
          return s <= dayEnd && e >= dayStart;
        });

        const eventsHtml = dayBookings
          .map((b) => {
            const pickupDate = new Date(b.pickup_at);
            const returnDate = new Date(b.return_at);
            const isPickupDay = isSameLocalDay(cell.date, pickupDate);
            const isReturnDay = isSameLocalDay(cell.date, returnDate);

            let marker = "─";
            let roleClass = "cal-event-mid";
            let borderStyle = "";
            const color = getBookingColor(b.id);

            if (isPickupDay && isReturnDay) {
              marker = "◆";
              roleClass = "";
              borderStyle = `border-left: 4px solid ${color.accent}; border-right: 4px solid ${color.accent};`;
            } else if (isPickupDay) {
              marker = "▶";
              roleClass = "";
              borderStyle = `border-left: 4px solid ${color.accent};`;
            } else if (isReturnDay) {
              marker = "◀";
              roleClass = "";
              borderStyle = `border-right: 4px solid ${color.accent};`;
            } else {
              borderStyle = `border-color: ${color.accent}33;`;
            }

            const statusTag = b.status === "returned" ? " ✓" : "";
            const flag = b.extended_reason && isPickupDay ? " [>48h]" : "";
            const cancelledClass = b.status === "cancelled" ? "cal-event-cancelled" : "";
            const styleAttr =
              b.status === "cancelled"
                ? ""
                : `style="background:${color.bg};color:${color.text};${borderStyle}"`;

            const tooltip = `${b.borrower_name} (${b.group_name}) • Pickup: ${formatDateTime(b.pickup_at)} → Return: ${formatDateTime(b.return_at)} [${b.status}]`;

            return `<button class="cal-event ${roleClass} ${cancelledClass}" ${styleAttr} data-open-booking="${escapeHtml(b.id)}" title="${escapeHtml(tooltip)}">${marker} ${escapeHtml(b.borrower_name)}${statusTag}${flag}</button>`;
          })
          .join("");

        return `
          <div class="cal-day ${cell.muted ? "cal-day-muted" : ""} ${isToday ? "cal-day-today" : ""}">
            <div class="cal-day-num">${cell.date.getDate()}</div>
            ${eventsHtml}
          </div>`;
      })
      .join("");

    grid.querySelectorAll("[data-open-booking]").forEach((btn) => {
      btn.addEventListener("click", () => openBookingModal(btn.dataset.openBooking));
    });
  }

  function renderAdminBookingsTable() {
    const filter = $("bookingStatusFilter").value;
    const filtered = state.bookings.filter((b) => {
      if (filter === "active") return b.status === "confirmed" || b.status === "picked_up";
      if (filter === "all") return true;
      return b.status === filter;
    });

    const tbody = $("adminBookingsBody");
    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-cell">No bookings match this filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((b) => {
        const itemLabels = summarizeBookingItems(b.booking_items).join(", ");
        const color = getBookingColor(b.id);
        const swatch =
          b.status === "cancelled"
            ? `<span class="booking-color-swatch" style="background:#cbd5e1;"></span>`
            : `<span class="booking-color-swatch" style="background:${color.accent};"></span>`;

        return `
          <tr>
            <td>
              ${swatch}<strong>${formatDateTime(b.pickup_at)}</strong><br/>
              <span class="muted-text">&rarr; ${formatDateTime(b.return_at)}</span>
              ${b.extended_reason ? `<span class="pill pill-extended">&gt;48h</span>` : ""}
            </td>
            <td>
              <strong>${escapeHtml(b.borrower_name)}</strong><br/>
              <span class="muted-text">${escapeHtml(b.group_name)} &middot; ${escapeHtml(b.borrower_email)}</span>
            </td>
            <td>${escapeHtml(itemLabels || "—")}</td>
            <td><span class="pill pill-${b.status}">${escapeHtml(b.status.replace("_", " "))}</span></td>
            <td>
              <button class="btn btn-secondary btn-sm" data-view-booking="${escapeHtml(b.id)}">Details</button>
            </td>
          </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-view-booking]").forEach((btn) => {
      btn.addEventListener("click", () => openBookingModal(btn.dataset.viewBooking));
    });
  }

  function openBookingModal(bookingId) {
    const b = state.bookings.find((x) => x.id === bookingId);
    if (!b) return;

    const color = getBookingColor(b.id);
    $("bookingModalTitle").innerHTML = `<span class="booking-color-swatch" style="background:${color.accent};"></span>Booking #${escapeHtml(b.id.slice(0, 8).toUpperCase())}`;
    const itemsHtml = summarizeBookingItems(b.booking_items)
      .map((line) => `<li>${escapeHtml(line)}</li>`)
      .join("");

    $("bookingModalBody").innerHTML = `
      <p><strong>Status:</strong> <span class="pill pill-${b.status}">${escapeHtml(b.status.replace("_", " "))}</span></p>
      <p><strong>Borrower:</strong> ${escapeHtml(b.borrower_name)} (${escapeHtml(b.borrower_email)})</p>
      <p><strong>Group:</strong> ${escapeHtml(b.group_name)}</p>
      <p><strong>Pickup:</strong> ${formatDateTime(b.pickup_at)}</p>
      <p><strong>Return:</strong> ${formatDateTime(b.return_at)}</p>
      ${b.extended_reason ? `<p style="background:#fef3c7;padding:0.6rem;border-radius:6px;"><strong>Extended Rental Reason (&gt;48h):</strong> ${escapeHtml(b.extended_reason)}</p>` : ""}
      <p><strong>Reserved Equipment:</strong></p>
      <ul>${itemsHtml || "<li>None listed</li>"}</ul>
    `;

    const actions = $("bookingModalActions");
    actions.innerHTML = "";

    if (b.status === "confirmed") {
      const loadBtn = document.createElement("button");
      loadBtn.className = "btn btn-primary";
      loadBtn.textContent = "Load into Scan Station";
      loadBtn.onclick = () => {
        setLinkedBooking(b);
        $("bookingModal").classList.add("hidden");
        switchStaffTab("scan");
        showToast("Booking loaded — scan the reserved items to check them out.", "info");
      };
      actions.appendChild(loadBtn);
    }

    if (b.status === "confirmed" || b.status === "picked_up") {
      const retBtn = document.createElement("button");
      retBtn.className = "btn btn-secondary";
      retBtn.textContent = "Mark Returned";
      retBtn.onclick = () => updateBookingStatus(b.id, "returned");
      actions.appendChild(retBtn);

      const cancelBtn = document.createElement("button");
      cancelBtn.className = "btn btn-danger";
      cancelBtn.textContent = "Cancel Booking";
      cancelBtn.onclick = () => updateBookingStatus(b.id, "cancelled");
      actions.appendChild(cancelBtn);
    }

    const closeBtn = document.createElement("button");
    closeBtn.className = "btn btn-ghost";
    closeBtn.textContent = "Close";
    closeBtn.onclick = () => $("bookingModal").classList.add("hidden");
    actions.appendChild(closeBtn);

    $("bookingModal").classList.remove("hidden");
  }

  async function updateBookingStatus(bookingId, newStatus) {
    if (IS_DEMO) {
      const bk = demoDb.bookings.find((b) => b.id === bookingId);
      if (bk) bk.status = newStatus;
    } else {
      const { error } = await supabaseClient.from("bookings").update({ status: newStatus }).eq("id", bookingId);
      if (error) {
        showToast(`Could not update booking: ${error.message}`, "error");
        return;
      }
    }
    $("bookingModal").classList.add("hidden");
    showToast(`Booking marked as ${newStatus}.`, "success");
    await loadStaffData();
  }

  // ---- Staff Full Inventory CRUD (with Batch Add Copies) ----
  function renderStaffInventory() {
    const q = $("staffInvSearch").value.trim().toLowerCase();
    const st = $("staffInvStatusFilter").value;

    const filtered = state.staffItems.filter((item) => {
      if (st !== "all" && item.status !== st) return false;
      if (q && !`${item.barcode} ${item.name} ${item.category} ${item.current_borrower || ""} ${item.current_group || ""}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const tbody = $("staffInventoryBody");
    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-cell">No equipment matches your filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (item) => `
        <tr>
          <td><code>${escapeHtml(item.barcode)}</code></td>
          <td><strong>${escapeHtml(item.name)}</strong>${item.notes ? `<br/><span class="muted-text">${escapeHtml(item.notes)}</span>` : ""}</td>
          <td>${escapeHtml(item.category)}</td>
          <td><span class="pill pill-${item.status}">${escapeHtml(item.status.replace("_", " "))}</span></td>
          <td>${item.current_borrower ? `<strong>${escapeHtml(item.current_borrower)}</strong><br/><span class="muted-text">${escapeHtml(item.current_group || "")}</span>` : "—"}</td>
          <td>${formatDateTime(item.checked_out_at)}</td>
          <td>
            <div class="btn-group">
              ${item.status === "checked_out" ? `<button class="btn btn-secondary btn-sm" data-manual-checkin="${escapeHtml(item.barcode)}">Check In</button>` : ""}
              <button class="btn btn-ghost btn-sm" data-edit-item="${escapeHtml(item.barcode)}">Edit</button>
              <button class="btn btn-danger btn-sm" data-delete-item="${escapeHtml(item.barcode)}">Delete</button>
            </div>
          </td>
        </tr>`
      )
      .join("");

    tbody.querySelectorAll("[data-manual-checkin]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = state.staffItems.find((i) => i.barcode === btn.dataset.manualCheckin);
        if (item) checkInItem(item);
      });
    });

    tbody.querySelectorAll("[data-edit-item]").forEach((btn) => {
      btn.addEventListener("click", () => openItemModal("edit", btn.dataset.editItem));
    });

    tbody.querySelectorAll("[data-delete-item]").forEach((btn) => {
      btn.addEventListener("click", () => deleteItem(btn.dataset.deleteItem));
    });
  }

  function updateBatchHint() {
    const mode = $("editItemMode").value;
    const hint = $("batchHintText");
    if (mode !== "add") {
      hint.classList.add("hidden");
      return;
    }
    const qty = Number($("modalQuantity").value) || 1;
    const start = $("modalBarcode").value.trim();
    if (qty > 1 && start) {
      const codes = generateBatchBarcodes(start, qty);
      hint.textContent = `Will create ${codes.length} separate barcoded items: ${codes[0]} through ${codes[codes.length - 1]} (clumped together on the public page).`;
      hint.classList.remove("hidden");
    } else {
      hint.classList.add("hidden");
    }
  }

  function openItemModal(mode, barcode = "") {
    $("editItemMode").value = mode;
    if (mode === "edit") {
      const item = state.staffItems.find((i) => i.barcode === barcode);
      if (!item) return;
      $("itemModalTitle").textContent = "Edit Equipment";
      $("modalBarcode").value = item.barcode;
      $("modalBarcode").disabled = true;
      $("modalQuantityGroup").classList.add("hidden");
      $("modalName").value = item.name;
      $("modalCategory").value = item.category;
      $("modalStatus").value = item.status === "maintenance" ? "maintenance" : "available";
      $("modalNotes").value = item.notes || "";
    } else {
      $("itemModalTitle").textContent = "Add Equipment";
      $("itemModalForm").reset();
      $("modalBarcode").disabled = false;
      $("modalQuantity").value = "1";
      $("modalQuantityGroup").classList.remove("hidden");
    }
    updateBatchHint();
    $("itemModal").classList.remove("hidden");
  }

  async function handleSaveItemModal(e) {
    e.preventDefault();
    const mode = $("editItemMode").value;
    const baseBarcode = $("modalBarcode").value.trim().toUpperCase();
    const quantity = mode === "add" ? Math.max(1, Math.min(100, Number($("modalQuantity").value) || 1)) : 1;
    const payload = {
      name: $("modalName").value.trim(),
      category: $("modalCategory").value.trim() || "General",
      status: $("modalStatus").value,
      notes: $("modalNotes").value.trim() || null,
    };

    if (mode === "add") {
      const barcodes = generateBatchBarcodes(baseBarcode, quantity);
      const rows = barcodes.map((barcode) => ({ barcode, ...payload }));

      if (IS_DEMO) {
        const existingSet = new Set(demoDb.items.map((i) => i.barcode));
        const dup = barcodes.find((b) => existingSet.has(b));
        if (dup) {
          showToast(`Barcode ${dup} already exists.`, "error");
          return;
        }
        for (const r of rows) {
          demoDb.items.push({ ...r, current_borrower: null, current_group: null, checked_out_at: null });
        }
      } else {
        const { error } = await supabaseClient.from("items").insert(rows);
        if (error) {
          showToast(error.message, "error");
          return;
        }
      }
      showToast(barcodes.length > 1 ? `Added ${barcodes.length} copies (${barcodes[0]}–${barcodes[barcodes.length - 1]}).` : "Equipment added.", "success");
    } else {
      if (IS_DEMO) {
        const target = demoDb.items.find((i) => i.barcode === baseBarcode);
        if (target) Object.assign(target, payload);
      } else {
        const { error } = await supabaseClient.from("items").update(payload).eq("barcode", baseBarcode);
        if (error) {
          showToast(error.message, "error");
          return;
        }
      }
      showToast("Equipment updated.", "success");
    }

    $("itemModal").classList.add("hidden");
    await loadStaffData();
  }

  async function deleteItem(barcode) {
    if (!confirm(`Delete equipment ${barcode}? This cannot be undone.`)) return;
    if (IS_DEMO) {
      demoDb.items = demoDb.items.filter((i) => i.barcode !== barcode);
    } else {
      const { error } = await supabaseClient.from("items").delete().eq("barcode", barcode);
      if (error) {
        showToast(error.message, "error");
        return;
      }
    }
    showToast(`Deleted ${barcode}.`, "info");
    await loadStaffData();
  }

  // ---- Rental History & CSV Export ----
  function renderHistoryTable() {
    const q = $("historySearch").value.trim().toLowerCase();
    const act = $("historyActionFilter").value;

    const filtered = state.history.filter((h) => {
      if (act !== "all" && h.action !== act) return false;
      if (
        q &&
        !`${h.barcode} ${h.item_name} ${h.borrower || ""} ${h.group_name || ""} ${h.staff_renter || ""} ${h.notes || ""}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });

    const tbody = $("historyBody");
    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="empty-cell">No history entries yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (h) => `
        <tr>
          <td>${formatDateTime(h.timestamp)}</td>
          <td><span class="pill pill-${h.action === "check_in" ? "available" : "checked_out"}">${h.action === "check_in" ? "Check-In" : "Check-Out"}</span></td>
          <td><code>${escapeHtml(h.barcode)}</code></td>
          <td>${escapeHtml(h.item_name)}</td>
          <td>${escapeHtml(h.borrower || "—")}</td>
          <td>${escapeHtml(h.group_name || "—")}</td>
          <td>${escapeHtml(h.staff_renter || "—")}</td>
          <td>${escapeHtml(h.notes || "")}</td>
        </tr>`
      )
      .join("");
  }

  function exportHistoryCsv() {
    const headers = ["Timestamp", "Action", "Barcode", "Equipment", "Borrower", "Group", "Renter (Staff)", "Notes"];
    const rows = state.history.map((h) => [
      h.timestamp,
      h.action,
      h.barcode,
      h.item_name,
      h.borrower || "",
      h.group_name || "",
      h.staff_renter || "",
      h.notes || "",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rental-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ---- Printable Barcode Labels (Code 128 + Cricut Print Then Cut PNG Export) ----
  function renderLabelSelector() {
    const container = $("labelSelectorList");
    if (state.selectedLabelBarcodes.size === 0 && state.staffItems.length > 0) {
      state.staffItems.forEach((i) => state.selectedLabelBarcodes.add(i.barcode));
    }

    container.innerHTML = state.staffItems
      .map((item) => {
        const checked = state.selectedLabelBarcodes.has(item.barcode);
        return `
          <label class="label-check-item">
            <input type="checkbox" value="${escapeHtml(item.barcode)}" ${checked ? "checked" : ""} />
            <span><strong>${escapeHtml(item.barcode)}</strong> &mdash; ${escapeHtml(item.name)}</span>
          </label>`;
      })
      .join("");

    container.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener("change", (e) => {
        if (e.target.checked) state.selectedLabelBarcodes.add(e.target.value);
        else state.selectedLabelBarcodes.delete(e.target.value);
        renderStickerSheet();
      });
    });

    renderStickerSheet();
  }

  function renderStickerSheet() {
    const grid = $("printableStickerGrid");
    const items = state.staffItems.filter((i) => state.selectedLabelBarcodes.has(i.barcode));
    if (items.length === 0) {
      grid.innerHTML = `<p class="muted-text no-print">Select at least one item above to preview printable labels.</p>`;
      return;
    }

    grid.innerHTML = items
      .map(
        (item, idx) => `
        <div class="sticker-card">
          <div class="sticker-name">${escapeHtml(item.name)}</div>
          <svg id="bc-svg-${idx}"></svg>
        </div>`
      )
      .join("");

    items.forEach((item, idx) => {
      if (window.JsBarcode) {
        window.JsBarcode(`#bc-svg-${idx}`, item.barcode, {
          format: "CODE128",
          width: 1.8,
          height: 44,
          fontSize: 13,
          margin: 4,
        });
      }
    });
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function truncateCanvasText(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + "…").width > maxWidth) {
      t = t.slice(0, -1);
    }
    return t + "…";
  }

  function exportCricutPngSheets() {
    if (!window.JsBarcode) {
      showToast("Barcode library not loaded yet. Please refresh.", "error");
      return;
    }
    const items = state.staffItems.filter((i) => state.selectedLabelBarcodes.has(i.barcode));
    if (items.length === 0) {
      showToast("Select at least one item to export.", "warn");
      return;
    }

    // 300 DPI sheet sized to 6.75" x 9.25" (fits every Cricut Print Then Cut boundary)
    const SHEET_W = 2025;
    const SHEET_H = 2775;
    const COLS = 3;
    const ROWS = 8;
    const PER_SHEET = COLS * ROWS; // 24 labels per sheet
    const LABEL_W = 630;           // 2.10 in at 300 DPI
    const LABEL_H = 315;           // 1.05 in at 300 DPI
    const COL_GAP = 60;            // 0.20 in transparent gutter
    const ROW_GAP = 34;            // 0.11 in transparent gutter
    const CORNER_R = 24;           // 0.08 in smooth rounded corners
    const START_X = Math.floor((SHEET_W - (COLS * LABEL_W + (COLS - 1) * COL_GAP)) / 2);
    const START_Y = Math.floor((SHEET_H - (ROWS * LABEL_H + (ROWS - 1) * ROW_GAP)) / 2);

    const totalSheets = Math.ceil(items.length / PER_SHEET);

    for (let s = 0; s < totalSheets; s++) {
      const chunk = items.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
      const canvas = document.createElement("canvas");
      canvas.width = SHEET_W;
      canvas.height = SHEET_H;
      const ctx = canvas.getContext("2d");

      // Keep canvas background fully transparent so Cricut cuts cleanly around each white sticker
      ctx.clearRect(0, 0, SHEET_W, SHEET_H);

      chunk.forEach((item, idx) => {
        const col = idx % COLS;
        const row = Math.floor(idx / COLS);
        const x = START_X + col * (LABEL_W + COL_GAP);
        const y = START_Y + row * (LABEL_H + ROW_GAP);

        // 1. Solid opaque white rounded sticker card (zero border stroke for clean kiss-cut edges)
        drawRoundedRectPath(ctx, x, y, LABEL_W, LABEL_H, CORNER_R);
        ctx.fillStyle = "#ffffff";
        ctx.fill();

        // 2. Equipment name at top of sticker
        ctx.fillStyle = "#0f172a";
        ctx.font = '700 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const displayName = truncateCanvasText(ctx, item.name, LABEL_W - 56);
        ctx.fillText(displayName, x + LABEL_W / 2, y + 48);

        // 3. Render crisp high-DPI Code 128 barcode onto temporary canvas
        const bcCanvas = document.createElement("canvas");
        window.JsBarcode(bcCanvas, item.barcode, {
          format: "CODE128",
          width: 3.4,
          height: 145,
          displayValue: true,
          font: "monospace",
          fontOptions: "bold",
          fontSize: 32,
          textMargin: 8,
          margin: 0,
          background: "#ffffff",
          lineColor: "#000000",
        });

        // Fit barcode cleanly inside card with generous scanner quiet zones
        const maxBcW = LABEL_W - 76;
        const maxBcH = LABEL_H - 98;
        const scale = Math.min(1, maxBcW / bcCanvas.width, maxBcH / bcCanvas.height);
        const drawW = Math.round(bcCanvas.width * scale);
        const drawH = Math.round(bcCanvas.height * scale);
        const drawX = Math.round(x + (LABEL_W - drawW) / 2);
        const drawY = Math.round(y + 82 + (maxBcH - drawH) / 2);

        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(bcCanvas, drawX, drawY, drawW, drawH);
        ctx.imageSmoothingEnabled = true;
      });

      const filename =
        totalSheets === 1
          ? "cricut-barcodes-sheet.png"
          : `cricut-barcodes-sheet-${s + 1}-of-${totalSheets}.png`;

      // Stagger multi-sheet downloads slightly so browsers allow all files cleanly
      setTimeout(() => {
        canvas.toBlob((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, "image/png");
      }, s * 350);
    }

    showToast(
      `Exported ${totalSheets} Cricut PNG sheet${totalSheets > 1 ? "s" : ""} (24/sheet). In Cricut Design Space, upload as Print Then Cut and set width to 6.75".`,
      "success"
    );
  }

  // ---- Wire Up Events & Initialize ----
  function init() {
    if (cfg.ORG_NAME) {
      $("orgNameHeader").textContent = cfg.ORG_NAME;
      document.title = cfg.ORG_NAME;
    }
    if (IS_DEMO) {
      $("demoBanner").classList.remove("hidden");
    }

    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    $("jumpToBookBtn").addEventListener("click", () => switchView("public-booking"));
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchStaffTab(btn.dataset.staffTab));
    });

    // Public Inventory filters
    $("pubSearch").addEventListener("input", renderPublicInventory);
    $("pubCategoryFilter").addEventListener("change", renderPublicInventory);
    $("pubStatusFilter").addEventListener("change", renderPublicInventory);

    // Public Booking
    initDefaultBookingTimes();
    $("bookPickup").addEventListener("change", refreshPublicAvailability);
    $("bookReturn").addEventListener("change", refreshPublicAvailability);
    $("publicBookingForm").addEventListener("submit", handlePublicBookingSubmit);
    $("newBookingBtn").addEventListener("click", () => {
      $("bookingConfirmationCard").classList.add("hidden");
      $("publicBookingForm").classList.remove("hidden");
      $("publicBookingForm").reset();
      initDefaultBookingTimes();
      refreshPublicAvailability();
    });

    // Staff Auth
    $("staffLoginForm").addEventListener("submit", handleStaffLogin);
    $("demoQuickLoginBtn").addEventListener("click", () => {
      setStaffSignedIn({ email: STAFF_AUTH_EMAIL });
      showToast("Unlocked Staff Portal (Demo Mode)", "success");
    });
    $("staffLogoutBtn").addEventListener("click", async () => {
      if (!IS_DEMO) await supabaseClient.auth.signOut();
      setStaffSignedOut();
      showToast("Staff Portal locked.", "info");
    });

    // Scan Station
    $("barcodeScanForm").addEventListener("submit", handleBarcodeScan);
    $("completeCheckoutForm").addEventListener("submit", handleCompleteCheckout);
    $("checkoutRenter").addEventListener("input", (e) => {
      sessionStorage.setItem("staff_renter_name", e.target.value.trim());
    });
    $("clearQueueBtn").addEventListener("click", () => {
      state.checkoutQueue = [];
      renderCheckoutQueue();
      $("barcodeInput")?.focus();
    });
    $("unlinkBookingBtn").addEventListener("click", clearLinkedBooking);

    // Quick register unknown barcode
    $("quickCancelBtn").addEventListener("click", () => {
      $("unknownBarcodeBox").classList.add("hidden");
      $("barcodeInput")?.focus();
    });
    $("quickAddItemBtn").addEventListener("click", async () => {
      const code = $("unknownBarcodeValue").textContent.trim().toUpperCase();
      const name = $("quickItemName").value.trim();
      const category = $("quickItemCategory").value.trim() || "General";
      if (!name) {
        showToast("Enter an item name first.", "warn");
        return;
      }
      if (IS_DEMO) {
        demoDb.items.push({ barcode: code, name, category, status: "available", current_borrower: null, current_group: null, checked_out_at: null, notes: "" });
      } else {
        const { error } = await supabaseClient.from("items").insert({ barcode: code, name, category, status: "available" });
        if (error) {
          showToast(error.message, "error");
          return;
        }
      }
      $("unknownBarcodeBox").classList.add("hidden");
      await loadStaffData();
      state.checkoutQueue.push({ barcode: code, name, category, conflictNote: "" });
      renderCheckoutQueue();
      playBeep("scan");
      showToast(`Registered ${name} (${code}) and added to checkout list.`, "success");
      $("barcodeInput")?.focus();
    });

    // Admin Calendar navigation
    $("calPrevBtn").addEventListener("click", () => {
      state.calMonth -= 1;
      if (state.calMonth < 0) { state.calMonth = 11; state.calYear -= 1; }
      renderAdminCalendar();
    });
    $("calNextBtn").addEventListener("click", () => {
      state.calMonth += 1;
      if (state.calMonth > 11) { state.calMonth = 0; state.calYear += 1; }
      renderAdminCalendar();
    });
    $("calTodayBtn").addEventListener("click", () => {
      const now = new Date();
      state.calYear = now.getFullYear();
      state.calMonth = now.getMonth();
      renderAdminCalendar();
    });
    $("bookingStatusFilter").addEventListener("change", renderAdminBookingsTable);

    // Staff Inventory & History
    $("openAddItemModalBtn").addEventListener("click", () => openItemModal("add"));
    $("modalBarcode").addEventListener("input", updateBatchHint);
    $("modalQuantity").addEventListener("input", updateBatchHint);
    $("itemModalForm").addEventListener("submit", handleSaveItemModal);
    $("staffInvSearch").addEventListener("input", renderStaffInventory);
    $("staffInvStatusFilter").addEventListener("change", renderStaffInventory);
    $("historySearch").addEventListener("input", renderHistoryTable);
    $("historyActionFilter").addEventListener("change", renderHistoryTable);
    $("exportHistoryCsvBtn").addEventListener("click", exportHistoryCsv);

    // Labels
    $("selectAllLabelsBtn").addEventListener("click", () => {
      state.staffItems.forEach((i) => state.selectedLabelBarcodes.add(i.barcode));
      renderLabelSelector();
    });
    $("clearAllLabelsBtn").addEventListener("click", () => {
      state.selectedLabelBarcodes.clear();
      renderLabelSelector();
    });
    $("downloadCricutBtn").addEventListener("click", exportCricutPngSheets);
    $("printLabelsBtn").addEventListener("click", () => window.print());

    // Modal close buttons & backdrop clicks
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => $(btn.dataset.closeModal).classList.add("hidden"));
    });
    document.querySelectorAll(".modal-backdrop").forEach((bd) => {
      bd.addEventListener("click", () => bd.closest(".modal").classList.add("hidden"));
    });

    // Initial load
    loadPublicInventory();
    checkStaffSession();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
