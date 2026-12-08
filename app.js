const STORE_WHATSAPP = "919036898606";
const STORE_PHONE = "+91 90368 98606";
const STORE_EMAIL = "jai9squad@gmail.com";
const STORE_LOCATION = "Club House Ground Floor";
const APARTMENT_NAME = "Ahad Euphoria";
const ORDER_STATUSES = ["New", "Packed", "Out for Delivery", "Delivered"];
const CATALOG_VERSION = "dusminu-9078-2026-12-08-12cats-v2";

let catalogItems = loadCatalog();
let cart = JSON.parse(localStorage.getItem("dusMinuteCart") || "{}");
let recentOrders = JSON.parse(localStorage.getItem("dusMinuteOrders") || "[]");
let orderHistory = JSON.parse(localStorage.getItem("dusMinuteOrderHistory") || "[]");
let residentRequests = JSON.parse(localStorage.getItem("dusMinuteRequests") || "[]");
let currentUser = getLoggedInUser();
let activeCategory = "all";
let searchQuery = "";
let sortBy = "featured";

function normalizeUnitLabel(unitStr) {
  if (!unitStr) return "";
  return String(unitStr)
    .trim()
    .replace(/(\d+(?:\.\d+)?)\s*(?:grams?|gms?|gm)\b/gi, "$1 g")
    .replace(/(\d+(?:\.\d+)?)\s*(?:kilograms?|kgs?)\b/gi, "$1 kg")
    .replace(/(\d+(?:\.\d+)?)\s*(?:milliliters?|millilitres?|mls?)\b/gi, "$1 ml")
    .replace(/(\d+(?:\.\d+)?)\s*(?:liters?|litres?|ltrs?|ltr)\b/gi, "$1 L")
    .replace(/(\d+(?:\.\d+)?)\s*(?:pieces?|pcs)\b/gi, "$1 pc")
    .replace(/(\d+(?:\.\d+)?)\s*(?:packets?|pkts?)\b/gi, "$1 pack")
    .replace(/\s{2,}/g, " ");
}

function normalizePhoneDigits(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function notifyOrdersUpdated() {
  window.dispatchEvent(new Event("dusMinuteOrdersUpdated"));
}

function formatItemQtyLine(name, qty, extra = "") {
  return `• ${name}   x${qty}${extra}`;
}

function formatSummaryForDisplay(summaryText) {
  if (!summaryText) return "";
  const parts = String(summaryText)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry) => entry.replace(/\s+x(\d+)$/i, "   x$1"));
  return parts.join("<br />");
}

function formatSummaryForWhatsApp(summaryText) {
  if (!summaryText) return "";
  return String(summaryText)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry) => `• ${entry.replace(/\s+x(\d+)$/i, "   x$1")}`)
    .join("\n");
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderStarsText(rating) {
  const r = Math.max(0, Math.min(5, Number(rating) || 0));
  return "★".repeat(r) + "☆".repeat(5 - r);
}

/* Wing: 1–12; Flat: 3-digit (101–904) or 4-digit (1001–1204), flats 01–04 per floor */
function normalizeWingAndFlat(wingInput, flatInput) {
  const wingNum = Number(String(wingInput ?? "").replace(/\D/g, ""));
  if (!Number.isInteger(wingNum) || wingNum < 1 || wingNum > 12) {
    return {
      ok: false,
      error: "Wing must be between 1 and 12 (e.g., Wing 1 or Wing 12)."
    };
  }

  const flatDigits = String(flatInput ?? "").replace(/\D/g, "");
  if (!/^(?:[1-9]|1[0-2])0[1-4]$/.test(flatDigits)) {
    return {
      ok: false,
      error:
        "Flat must be 3 digits for floors 1–9 (101–904) or 4 digits for floors 10–12 (1001–1204), with 4 flats per floor (01–04)."
    };
  }

  const formatted = `Wing ${wingNum}, Flat ${flatDigits}`;
  return { ok: true, wing: wingNum, flat: flatDigits, formatted };
}

/* Parses combined input like "Wing 12, Flat 1201", "W12-1201", "12 / 1201", or "Wing 1 Flat 101" */
function parseCombinedWingFlat(combinedInput) {
  const raw = String(combinedInput ?? "").trim();
  const wingMatch = raw.match(/(?:wing|w)\s*[-:#]?\s*(\d{1,2})/i);
  const flatMatch = raw.match(/(?:flat|fl|f)?\s*[-:#]?\s*\b((?:[1-9]|1[0-2])0[1-4])\b/i);

  if (wingMatch && flatMatch) {
    return normalizeWingAndFlat(wingMatch[1], flatMatch[1]);
  }

  const allNumbers = raw.match(/\d+/g) || [];
  if (allNumbers.length >= 2) {
    return normalizeWingAndFlat(allNumbers[0], allNumbers[1]);
  }

  return {
    ok: false,
    error:
      "Enter Wing (1–12) and Flat (e.g., Wing 1, Flat 101 or Wing 12, Flat 1201; 4 flats per floor)."
  };
}

function getDefaultCatalog() {
  const base = typeof PRODUCTS !== "undefined" ? PRODUCTS : [];
  return base.map((item) => ({
    ...item,
    unit: normalizeUnitLabel(item.unit),
    inStock: item.inStock !== false && (typeof item.stockQty !== "number" || item.stockQty > 0)
  }));
}

function loadCatalog() {
  const initial = getDefaultCatalog();
  const savedVersion = localStorage.getItem("dusMinuteCatalogVersion");
  if (savedVersion !== CATALOG_VERSION) {
    if (initial.length > 0) {
      localStorage.setItem("dusMinuteCatalogVersion", CATALOG_VERSION);
      localStorage.setItem("dusMinuteCatalog", JSON.stringify(initial));
    }
    return initial;
  }

  const saved = localStorage.getItem("dusMinuteCatalog");
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item) => ({
          ...item,
          unit: normalizeUnitLabel(item.unit)
        }));
      }
    } catch (e) {}
  }
  if (initial.length > 0) localStorage.setItem("dusMinuteCatalog", JSON.stringify(initial));
  return initial;
}

function readOrdersFromStorage() {
  try {
    const parsed = JSON.parse(localStorage.getItem("dusMinuteOrders") || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function readOrderHistoryFromStorage() {
  try {
    const parsed = JSON.parse(localStorage.getItem("dusMinuteOrderHistory") || "[]");
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    const active = readOrdersFromStorage();
    if (active.length > 0) {
      localStorage.setItem("dusMinuteOrderHistory", JSON.stringify(active));
      return active;
    }
    return [];
  } catch (e) {
    return [];
  }
}

function syncOrderHistoryRecord(updatedOrder) {
  const existingHistory = readOrderHistoryFromStorage();
  const idx = existingHistory.findIndex((o) => o.id === updatedOrder.id);
  const nextHistory =
    idx >= 0
      ? existingHistory.map((o) => (o.id === updatedOrder.id ? { ...o, ...updatedOrder } : o))
      : [updatedOrder, ...existingHistory];
  orderHistory = nextHistory.slice(0, 100);
  localStorage.setItem("dusMinuteOrderHistory", JSON.stringify(orderHistory));
  notifyOrdersUpdated();
}

function readRequestsFromStorage() {
  try {
    const parsed = JSON.parse(localStorage.getItem("dusMinuteRequests") || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function getStoredUsers() {
  try {
    const parsed = JSON.parse(localStorage.getItem("dusMinuteUsers") || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function getLoggedInUser() {
  try {
    const raw = localStorage.getItem("dusMinuteSession");
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function setLoggedInUser(user) {
  currentUser = user;
  if (user) {
    localStorage.setItem("dusMinuteSession", JSON.stringify(user));
  } else {
    localStorage.removeItem("dusMinuteSession");
  }
  updateAuthUI();
  autofillUserFields();
  renderRecentOrdersIfPresent();
  renderGlobalOrderTracker();
}

function refreshOrdersFromStorage() {
  recentOrders = readOrdersFromStorage();
  orderHistory = readOrderHistoryFromStorage();
  renderRecentOrdersIfPresent();
  renderGlobalOrderTracker();
}

/* Customer Rating & Feedback Handlers */
window.selectOrderStar = function (orderId, stars) {
  const ratingVal = Number(stars);
  document.querySelectorAll(`[data-star-group="${orderId}"]`).forEach((group) => {
    group.dataset.selectedRating = String(ratingVal);
    group.querySelectorAll("button[data-star]").forEach((btn) => {
      const s = Number(btn.dataset.star);
      btn.style.color = s <= ratingVal ? "#f59e0b" : "#94a3b8";
      btn.style.transform = s === ratingVal ? "scale(1.12)" : "scale(1)";
    });
  });
};

window.submitOrderRating = function (orderId, prefix = "modal") {
  const group = document.querySelector(`[data-star-group="${orderId}"][data-prefix="${prefix}"]`);
  const commentEl = document.getElementById(`feedbackInput-${prefix}-${orderId}`);
  const statusEl = document.getElementById(`feedbackStatus-${prefix}-${orderId}`);
  const rating = Number(group?.dataset.selectedRating || 0);
  const comment = (commentEl?.value || "").trim();

  if (rating < 1 || rating > 5) {
    if (statusEl) {
      statusEl.style.color = "#dc2626";
      statusEl.textContent = "Please tap 1 to 5 stars before submitting.";
    }
    return;
  }

  const ratedAt = new Date().toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
  const feedbackPayload = { rating, feedbackComment: comment, ratedAt };

  const updatedActive = readOrdersFromStorage().map((o) =>
    o.id === orderId ? { ...o, ...feedbackPayload } : o
  );
  recentOrders = updatedActive;
  localStorage.setItem("dusMinuteOrders", JSON.stringify(recentOrders));

  const updatedHistory = readOrderHistoryFromStorage().map((o) =>
    o.id === orderId ? { ...o, ...feedbackPayload } : o
  );
  orderHistory = updatedHistory;
  localStorage.setItem("dusMinuteOrderHistory", JSON.stringify(orderHistory));
  notifyOrdersUpdated();

  renderRecentOrdersIfPresent();
  renderGlobalOrderTracker();
};

window.enableEditOrderRating = function (orderId, prefix = "modal") {
  const viewBox = document.getElementById(`ratingSavedView-${prefix}-${orderId}`);
  const formBox = document.getElementById(`ratingFormBox-${prefix}-${orderId}`);
  viewBox?.classList.add("hidden");
  formBox?.classList.remove("hidden");
};

function buildOrderRatingHTML(order, prefix) {
  if ((order.status || "New") !== "Delivered") return "";
  const currentRating = Number(order.rating || 0);
  const hasRating = currentRating >= 1 && currentRating <= 5;
  const savedComment = order.feedbackComment || "";

  const starsRow = [1, 2, 3, 4, 5]
    .map((s) => {
      const activeColor = s <= currentRating ? "#f59e0b" : "#94a3b8";
      return `<button type="button" data-star="${s}" onclick="selectOrderStar('${order.id}', ${s})" aria-label="${s} star" style="background:none;border:none;cursor:pointer;font-size:1.35rem;line-height:1;padding:0 2px;color:${activeColor};">&#9733;</button>`;
    })
    .join("");

  const savedBanner = hasRating
    ? `
      <div id="ratingSavedView-${prefix}-${order.id}" style="margin-top:0.55rem;padding:0.55rem 0.7rem;border-radius:10px;background:rgba(15,118,110,0.08);border:1px solid rgba(15,118,110,0.25);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
          <div>
            <span style="color:#f59e0b;font-size:1rem;letter-spacing:1px;">${renderStarsText(currentRating)}</span>
            <strong class="small" style="margin-left:0.35rem;">${currentRating}/5 Rated</strong>
          </div>
          <button type="button" class="btn btn-outline btn-xs" onclick="enableEditOrderRating('${order.id}', '${prefix}')">Edit</button>
        </div>
        ${savedComment ? `<div class="small" style="margin-top:0.25rem;">&ldquo;${escapeHtml(savedComment)}&rdquo;</div>` : ""}
        ${order.ratedAt ? `<div class="small muted-text" style="margin-top:0.15rem;font-size:0.74rem;">Submitted ${escapeHtml(order.ratedAt)}</div>` : ""}
      </div>
    `
    : "";

  return `
    ${savedBanner}
    <div id="ratingFormBox-${prefix}-${order.id}" class="${hasRating ? "hidden" : ""}" style="margin-top:0.55rem;padding-top:0.55rem;border-top:1px dashed var(--border);">
      <div class="small" style="font-weight:700;margin-bottom:0.25rem;">Rate your Dus Minute experience:</div>
      <div data-star-group="${order.id}" data-prefix="${prefix}" data-selected-rating="${currentRating}" style="display:flex;align-items:center;gap:2px;margin-bottom:0.4rem;">
        ${starsRow}
      </div>
      <div style="display:flex;gap:0.4rem;align-items:center;">
        <input type="text" id="feedbackInput-${prefix}-${order.id}" value="${escapeHtml(savedComment)}" placeholder="Share feedback on delivery speed or freshness (optional)..." style="flex:1;padding:0.45rem 0.65rem;font-size:0.84rem;" />
        <button type="button" class="btn btn-primary btn-xs" onclick="submitOrderRating('${order.id}', '${prefix}')">Submit</button>
      </div>
      <div id="feedbackStatus-${prefix}-${order.id}" class="small" style="margin-top:0.25rem;"></div>
    </div>
  `;
}

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  injectAuthUI();
  injectSharedUI();
  injectGlobalOrderTrackerUI();
  orderHistory = readOrderHistoryFromStorage();
  updateLiveStoreStatus();
  renderFeaturedIfPresent();
  renderCatalogIfPresent();
  renderRecentOrdersIfPresent();
  renderGlobalOrderTracker();
  updateCartUI();
  updateAuthUI();
  autofillUserFields();
  bindEvents();
  bindAuthEvents();
  initChatbot();

  window.addEventListener("storage", (e) => {
    if (e.key === "dusMinuteOrders" || e.key === "dusMinuteOrderHistory") refreshOrdersFromStorage();
    if (e.key === "dusMinuteRequests") residentRequests = readRequestsFromStorage();
    if (e.key === "dusMinuteSession") {
      currentUser = getLoggedInUser();
      updateAuthUI();
      autofillUserFields();
      renderRecentOrdersIfPresent();
      renderGlobalOrderTracker();
    }
    if (e.key === "dusMinuteCatalog") {
      catalogItems = loadCatalog();
      renderFeaturedIfPresent();
      renderCatalogIfPresent();
      updateCartUI();
    }
  });
  window.addEventListener("dusMinuteOrdersUpdated", refreshOrdersFromStorage);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      refreshOrdersFromStorage();
      residentRequests = readRequestsFromStorage();
    }
  });
});

function initTheme() {
  const saved = localStorage.getItem("dusMinuteTheme");
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(saved || (prefersDark ? "dark" : "light"));
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("dusMinuteTheme", theme);
  const icon = document.getElementById("themeIcon");
  const label = document.getElementById("themeLabel");
  if (icon && label) {
    icon.innerHTML = theme === "dark" ? "&#9728;" : "&#9790;";
    label.textContent = theme === "dark" ? "Light" : "Dark";
  }
}

/* Resident Login / Account Button & Modal */
function injectAuthUI() {
  const navActions = document.querySelector(".nav-actions");
  if (navActions && !document.getElementById("openAuthBtn")) {
    navActions.insertAdjacentHTML(
      "afterbegin",
      `<button type="button" class="auth-trigger" id="openAuthBtn" aria-label="Resident Login or Account">Log In</button>`
    );
  }

  document.body.insertAdjacentHTML(
    "beforeend",
    `
    <div id="authModalBackdrop" class="auth-modal-backdrop hidden" role="dialog" aria-modal="true" aria-label="Ahad Euphoria Resident Account">
      <div class="card auth-modal-card">
        <div class="product-top">
          <h2 id="authModalTitle">Ahad Euphoria Account</h2>
          <button type="button" class="icon-btn" id="closeAuthBtn" aria-label="Close Account Modal">&times;</button>
        </div>

        <div id="authGuestView">
          <p class="small muted-text">Sign in with your Gmail or mobile number to save your ${APARTMENT_NAME} Wing &amp; Flat details.</p>
          <div class="auth-tabs">
            <button type="button" class="auth-tab-btn active" id="tabLoginBtn">Log In</button>
            <button type="button" class="auth-tab-btn" id="tabSignupBtn">Create Account</button>
          </div>

          <form id="residentLoginForm" class="form-stack">
            <div>
              <label for="loginGmail">Gmail Address *</label>
              <input type="email" id="loginGmail" placeholder="e.g., priya.sharma@gmail.com" required />
            </div>
            <div>
              <label for="loginPhone">Mobile Number (Optional if using Gmail)</label>
              <input type="tel" id="loginPhone" placeholder="e.g., 9036898606" pattern="[0-9+\\s-]{10,15}" />
            </div>
            <div>
              <label for="loginPassword">Password *</label>
              <input type="password" id="loginPassword" placeholder="Enter password" required />
            </div>
            <button type="submit" class="btn btn-primary full-width">Log In</button>
            <p id="loginFeedback" class="feedback-text error-text"></p>
          </form>

          <form id="residentSignupForm" class="form-stack hidden">
            <div>
              <label for="signupName">Full Name *</label>
              <input type="text" id="signupName" placeholder="e.g., Priya Sharma" required />
            </div>
            <div>
              <label for="signupGmail">Gmail Address *</label>
              <input type="email" id="signupGmail" placeholder="e.g., priya.sharma@gmail.com" required />
            </div>
            <div>
              <label for="signupPhone">Mobile Number *</label>
              <input type="tel" id="signupPhone" placeholder="9036898606" pattern="[0-9+\\s-]{10,15}" required />
            </div>
            <div class="two-col">
              <div>
                <label for="signupWing">Wing (1–12) *</label>
                <input type="number" id="signupWing" min="1" max="12" placeholder="1–12" required />
              </div>
              <div>
                <label for="signupFlat">Flat No. (101–1204) *</label>
                <input type="text" id="signupFlat" placeholder="e.g., 101 or 1201" required />
              </div>
            </div>
            <div>
              <label for="signupPassword">Create Password *</label>
              <input type="password" id="signupPassword" minlength="4" placeholder="At least 4 characters" required />
            </div>
            <button type="submit" class="btn btn-primary full-width">Create Resident Account</button>
            <p id="signupFeedback" class="feedback-text error-text"></p>
          </form>
        </div>

        <div id="authMemberView" class="hidden">
          <p class="small muted-text">Signed in to Dus Minute (${APARTMENT_NAME}).</p>
          <div id="memberSummaryPanel">
            <div class="profile-summary-box" id="memberProfileDetails"></div>
            <div class="form-stack">
              <button type="button" class="btn btn-outline full-width" id="openEditProfileBtn">Edit Profile &amp; Wing/Flat</button>
              <button type="button" class="btn btn-secondary full-width" id="profileTrackOrdersBtn">View My Order History &amp; Rate Orders</button>
              <button type="button" class="btn btn-danger full-width" id="residentLogoutBtn">Log Out</button>
              <button type="button" class="btn btn-outline full-width" id="deleteAccountBtn" style="border-color:#dc2626;color:#dc2626;">Delete Account</button>
            </div>
          </div>

          <form id="editProfileForm" class="form-stack hidden" style="margin-top:0.5rem;">
            <div>
              <label for="editProfileName">Full Name *</label>
              <input type="text" id="editProfileName" placeholder="e.g., Priya Sharma" required />
            </div>
            <div>
              <label for="editProfileGmail">Gmail Address *</label>
              <input type="email" id="editProfileGmail" placeholder="e.g., priya.sharma@gmail.com" required />
            </div>
            <div>
              <label for="editProfilePhone">Mobile Number *</label>
              <input type="tel" id="editProfilePhone" placeholder="9036898606" pattern="[0-9+\\s-]{10,15}" required />
            </div>
            <div class="two-col">
              <div>
                <label for="editProfileWing">Wing (1–12) *</label>
                <input type="number" id="editProfileWing" min="1" max="12" placeholder="1–12" required />
              </div>
              <div>
                <label for="editProfileFlat">Flat No. (101–1204) *</label>
                <input type="text" id="editProfileFlat" placeholder="e.g., 101 or 1201" required />
              </div>
            </div>
            <div>
              <label for="editProfilePassword">New Password (leave blank to keep current)</label>
              <input type="password" id="editProfilePassword" minlength="4" placeholder="Optional new password" />
            </div>
            <div class="two-col">
              <button type="submit" class="btn btn-primary full-width">Save Changes</button>
              <button type="button" class="btn btn-outline full-width" id="cancelEditProfileBtn">Cancel</button>
            </div>
            <p id="editProfileFeedback" class="feedback-text error-text"></p>
          </form>
        </div>
      </div>
    </div>
    `
  );
}

function updateAuthUI() {
  const btn = document.getElementById("openAuthBtn");
  const guestView = document.getElementById("authGuestView");
  const memberView = document.getElementById("authMemberView");
  const profileBox = document.getElementById("memberProfileDetails");
  const titleEl = document.getElementById("authModalTitle");

  if (currentUser) {
    const firstName = currentUser.name.split(" ")[0];
    const shortTag = currentUser.wing && currentUser.flat ? `W${currentUser.wing}-${currentUser.flat}` : currentUser.flat || APARTMENT_NAME;
    if (btn) btn.textContent = `${firstName} • ${shortTag}`;
    if (titleEl) titleEl.textContent = `Hi, ${firstName}`;
    guestView?.classList.add("hidden");
    memberView?.classList.remove("hidden");
    document.getElementById("memberSummaryPanel")?.classList.remove("hidden");
    document.getElementById("editProfileForm")?.classList.add("hidden");
    if (profileBox) {
      const locationText =
        currentUser.wing && currentUser.flat
          ? `Wing ${currentUser.wing}, Flat ${currentUser.flat}`
          : currentUser.flat || "Not provided";
      profileBox.innerHTML = `
        <div class="profile-header-row">
          <div>
            <strong>${currentUser.name}</strong>
          </div>
        </div>
        <div><strong>Apartment:</strong> ${APARTMENT_NAME} (${STORE_LOCATION})</div>
        <div><strong>Wing &amp; Flat:</strong> ${locationText}</div>
        <div><strong>Gmail:</strong> ${currentUser.email || "Not linked"}</div>
        <div><strong>Mobile:</strong> ${currentUser.phone || "Not provided"}</div>
      `;
    }
  } else {
    if (btn) btn.textContent = "Log In";
    if (titleEl) titleEl.textContent = `${APARTMENT_NAME} Account`;
    memberView?.classList.add("hidden");
    guestView?.classList.remove("hidden");
  }
}

function autofillUserFields() {
  if (!currentUser) return;
  const custName = document.getElementById("custName");
  const custPhone = document.getElementById("custPhone");
  const custWing = document.getElementById("custWing");
  const custFlat = document.getElementById("custFlat");
  const reqName = document.getElementById("reqName");

  if (custName) custName.value = currentUser.name || "";
  if (custPhone && currentUser.phone) custPhone.value = currentUser.phone;
  if (custWing && currentUser.wing) custWing.value = currentUser.wing;
  if (custFlat && currentUser.flat) custFlat.value = currentUser.flat;
  if (reqName && currentUser.wing && currentUser.flat) {
    reqName.value = `${currentUser.name}, Wing ${currentUser.wing}, Flat ${currentUser.flat}`;
  }
}

function bindAuthEvents() {
  const backdrop = document.getElementById("authModalBackdrop");
  const loginTab = document.getElementById("tabLoginBtn");
  const signupTab = document.getElementById("tabSignupBtn");
  const loginForm = document.getElementById("residentLoginForm");
  const signupForm = document.getElementById("residentSignupForm");

  const openModal = () => {
    updateAuthUI();
    backdrop?.classList.remove("hidden");
  };
  const closeModal = () => backdrop?.classList.add("hidden");

  document.getElementById("openAuthBtn")?.addEventListener("click", openModal);
  document.getElementById("closeAuthBtn")?.addEventListener("click", closeModal);
  backdrop?.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });

  loginTab?.addEventListener("click", () => {
    loginTab.classList.add("active");
    signupTab?.classList.remove("active");
    loginForm?.classList.remove("hidden");
    signupForm?.classList.add("hidden");
  });

  signupTab?.addEventListener("click", () => {
    signupTab.classList.add("active");
    loginTab?.classList.remove("active");
    signupForm?.classList.remove("hidden");
    loginForm?.classList.add("hidden");
  });

  signupForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("signupName").value.trim();
    const email = document.getElementById("signupGmail").value.trim().toLowerCase();
    const phone = document.getElementById("signupPhone").value.trim().replace(/\s+/g, "");
    const wingRaw = document.getElementById("signupWing").value.trim();
    const flatRaw = document.getElementById("signupFlat").value.trim();
    const password = document.getElementById("signupPassword").value;
    const feedback = document.getElementById("signupFeedback");

    if (!email.endsWith("@gmail.com")) {
      feedback.textContent = "Please enter a valid @gmail.com address.";
      return;
    }

    const loc = normalizeWingAndFlat(wingRaw, flatRaw);
    if (!loc.ok) {
      feedback.textContent = loc.error;
      return;
    }

    const users = getStoredUsers();
    if (users.some((u) => (u.email || "").toLowerCase() === email || u.phone === phone)) {
      feedback.textContent = "An account with this Gmail or mobile number already exists. Please log in.";
      return;
    }

    const newUser = {
      id: "USR-" + Date.now(),
      name,
      email,
      phone,
      wing: loc.wing,
      flat: loc.flat,
      password,
      provider: "local"
    };
    users.push(newUser);
    localStorage.setItem("dusMinuteUsers", JSON.stringify(users));

    const { password: _, ...sessionUser } = newUser;
    setLoggedInUser(sessionUser);
    feedback.textContent = "";
    signupForm.reset();
    closeModal();
  });

  loginForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("loginGmail").value.trim().toLowerCase();
    const phone = document.getElementById("loginPhone").value.trim().replace(/\s+/g, "");
    const password = document.getElementById("loginPassword").value;
    const feedback = document.getElementById("loginFeedback");

    const matched = getStoredUsers().find((u) => {
      const emailMatch = email && (u.email || "").toLowerCase() === email;
      const phoneMatch = phone && u.phone === phone;
      return (emailMatch || phoneMatch) && u.password === password;
    });

    if (!matched) {
      feedback.textContent = "Invalid Gmail/mobile number or password.";
      return;
    }

    const { password: _, ...sessionUser } = matched;
    setLoggedInUser(sessionUser);
    feedback.textContent = "";
    loginForm.reset();
    closeModal();
  });

  document.getElementById("openEditProfileBtn")?.addEventListener("click", () => {
    if (!currentUser) return;
    document.getElementById("editProfileName").value = currentUser.name || "";
    document.getElementById("editProfileGmail").value = currentUser.email || "";
    document.getElementById("editProfilePhone").value = currentUser.phone || "";
    document.getElementById("editProfileWing").value = currentUser.wing || "";
    document.getElementById("editProfileFlat").value = currentUser.flat || "";
    document.getElementById("editProfilePassword").value = "";
    const fb = document.getElementById("editProfileFeedback");
    if (fb) fb.textContent = "";
    document.getElementById("memberSummaryPanel")?.classList.add("hidden");
    document.getElementById("editProfileForm")?.classList.remove("hidden");
  });

  document.getElementById("cancelEditProfileBtn")?.addEventListener("click", () => {
    document.getElementById("editProfileForm")?.classList.add("hidden");
    document.getElementById("memberSummaryPanel")?.classList.remove("hidden");
  });

  document.getElementById("editProfileForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!currentUser) return;

    const name = document.getElementById("editProfileName").value.trim();
    const email = document.getElementById("editProfileGmail").value.trim().toLowerCase();
    const phone = document.getElementById("editProfilePhone").value.trim().replace(/\s+/g, "");
    const wingRaw = document.getElementById("editProfileWing").value.trim();
    const flatRaw = document.getElementById("editProfileFlat").value.trim();
    const newPassword = document.getElementById("editProfilePassword").value;
    const feedback = document.getElementById("editProfileFeedback");

    if (!email.endsWith("@gmail.com")) {
      feedback.textContent = "Please enter a valid @gmail.com address.";
      return;
    }

    const loc = normalizeWingAndFlat(wingRaw, flatRaw);
    if (!loc.ok) {
      feedback.textContent = loc.error;
      return;
    }

    const users = getStoredUsers();
    const duplicate = users.some(
      (u) =>
        u.id !== currentUser.id &&
        ((u.email || "").toLowerCase() === email || u.phone === phone)
    );
    if (duplicate) {
      feedback.textContent = "Another account already uses this Gmail or mobile number.";
      return;
    }

    let updatedRecord = null;
    const nextUsers = users.map((u) => {
      if (u.id !== currentUser.id) return u;
      updatedRecord = {
        ...u,
        name,
        email,
        phone,
        wing: loc.wing,
        flat: loc.flat,
        password: newPassword ? newPassword : u.password
      };
      return updatedRecord;
    });

    if (!updatedRecord) {
      updatedRecord = {
        ...currentUser,
        name,
        email,
        phone,
        wing: loc.wing,
        flat: loc.flat,
        ...(newPassword ? { password: newPassword } : {})
      };
      nextUsers.push(updatedRecord);
    }

    localStorage.setItem("dusMinuteUsers", JSON.stringify(nextUsers));
    const { password: _, ...sessionUser } = updatedRecord;
    setLoggedInUser(sessionUser);
    feedback.textContent = "";
    document.getElementById("editProfileForm")?.classList.add("hidden");
    document.getElementById("memberSummaryPanel")?.classList.remove("hidden");
  });

  document.getElementById("deleteAccountBtn")?.addEventListener("click", () => {
    if (!currentUser) return;
    const confirmed = window.confirm(
      `Delete your ${APARTMENT_NAME} resident account (${currentUser.email || currentUser.name})? This cannot be undone.`
    );
    if (!confirmed) return;

    const remainingUsers = getStoredUsers().filter((u) => u.id !== currentUser.id);
    localStorage.setItem("dusMinuteUsers", JSON.stringify(remainingUsers));
    setLoggedInUser(null);
    closeModal();
  });

  document.getElementById("residentLogoutBtn")?.addEventListener("click", () => {
    setLoggedInUser(null);
    closeModal();
  });

  document.getElementById("profileTrackOrdersBtn")?.addEventListener("click", () => {
    closeModal();
    window.openOrderTrackerModal?.();
  });
}

function getVisibleOrdersForResident() {
  const source = orderHistory.length > 0 ? orderHistory : recentOrders;
  if (!currentUser) return source;
  const userPhone = normalizePhoneDigits(currentUser.phone);
  const userEmail = (currentUser.email || "").toLowerCase();
  const filtered = source.filter((o) => {
    const orderPhone = normalizePhoneDigits(o.customerPhone);
    const orderEmail = (o.customerEmail || "").toLowerCase();
    return (
      (userPhone && orderPhone === userPhone) ||
      (userEmail && orderEmail === userEmail) ||
      (o.userId && o.userId === currentUser.id)
    );
  });
  return filtered.length > 0 ? filtered : source;
}

function injectSharedUI() {
  document.body.insertAdjacentHTML(
    "beforeend",
    `
    <div class="drawer-backdrop hidden" id="cartBackdrop"></div>
    <aside class="cart-drawer" id="cartDrawer" aria-hidden="true" aria-label="Shopping Cart">
      <div class="drawer-header">
        <h2>Your Basket</h2>
        <button type="button" class="icon-btn" id="closeCartBtn" aria-label="Close Cart">&times;</button>
      </div>
      <div class="drawer-body" id="cartItemsContainer"></div>
      <div class="drawer-footer">
        <div class="bill-summary">
          <div class="bill-row"><span>Subtotal</span><span id="cartSubtotal">&#8377;0</span></div>
          <div class="bill-row"><span>${APARTMENT_NAME} Delivery</span><span id="deliveryFee">FREE</span></div>
          <div class="bill-row total"><span>Total Payable</span><span id="cartTotal">&#8377;0</span></div>
        </div>
        <form id="checkoutForm" class="checkout-form">
          <input type="text" id="custName" placeholder="Your Name *" required />
          <input type="tel" id="custPhone" placeholder="WhatsApp / Mobile (e.g. 9036898606) *" pattern="[0-9+\\s-]{10,15}" required />
          <div class="two-col">
            <input type="number" id="custWing" min="1" max="12" placeholder="Wing (1–12) *" required />
            <input type="text" id="custFlat" placeholder="Flat (e.g. 101 / 1201) *" required />
          </div>
          <div class="two-col">
            <select id="fulfillmentType">
              <option value="Doorstep Drop">Doorstep Drop</option>
              <option value="Store Pickup">Store Pickup (${STORE_LOCATION})</option>
            </select>
            <select id="paymentMethod">
              <option value="UPI on Delivery">Pay via UPI on Delivery</option>
              <option value="Cash on Delivery">Cash on Delivery</option>
            </select>
          </div>
          <button type="submit" class="btn btn-primary full-width">Place Order via WhatsApp</button>
          <button type="button" class="btn btn-outline full-width" id="directConfirmBtn">Confirm Order on Website</button>
        </form>
        <p id="checkoutFeedback" class="feedback-text" role="status" aria-live="polite"></p>
      </div>
    </aside>

    <button type="button" class="chat-fab" id="chatFab" aria-label="Open Dus Minute AI Assistant">
      <span>&#10024;</span>
      <span>Ask Dus Minute AI</span>
    </button>

    <section class="chat-window hidden" id="chatWindow" aria-label="Dus Minute AI Assistant">
      <div class="chat-header">
        <div>
          <h3>Dus Minute AI Assistant</h3>
          <span>${APARTMENT_NAME} • ${STORE_LOCATION}</span>
        </div>
        <button type="button" class="icon-btn" id="closeChatBtn" aria-label="Close AI Chat">&times;</button>
      </div>
      <div class="chat-chips">
        <button type="button" class="chat-chip" data-q="Are you open right now?">Store Hours</button>
        <button type="button" class="chat-chip" data-q="What are the delivery charges?">Delivery Fee</button>
        <button type="button" class="chat-chip" data-q="Show items under ₹50">Under &#8377;50</button>
        <button type="button" class="chat-chip" data-q="Track my order">Track Order</button>
      </div>
      <div class="chat-messages" id="chatMessages"></div>
      <form class="chat-input-bar" id="chatForm">
        <input type="text" id="chatInput" placeholder="Ask about items, prices, delivery, hours..." required />
        <button type="submit" class="btn btn-primary btn-xs">Send</button>
      </form>
    </section>
    `
  );
}

/* Live Order Tracker & Order History Modal on Every Page */
function injectGlobalOrderTrackerUI() {
  document.body.insertAdjacentHTML(
    "beforeend",
    `
    <div id="liveOrderBanner" class="hidden" style="position:fixed;bottom:20px;left:20px;z-index:104;background:var(--card-bg);color:var(--text);border:1px solid var(--primary);padding:0.65rem 0.95rem;border-radius:14px;box-shadow:var(--shadow);max-width:320px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.6rem;">
        <div>
          <div style="font-size:0.72rem;font-weight:700;color:var(--primary);text-transform:uppercase;">Order History &amp; Status</div>
          <div id="liveBannerSummary" style="font-size:0.86rem;font-weight:700;margin-top:0.1rem;"></div>
        </div>
        <button type="button" class="btn btn-primary btn-xs" id="openOrderTrackerBtn">History</button>
      </div>
    </div>

    <div id="orderTrackerBackdrop" class="drawer-backdrop hidden" style="z-index:135;display:flex;align-items:center;justify-content:center;padding:1rem;">
      <div class="card" style="width:100%;max-width:520px;max-height:86vh;overflow-y:auto;">
        <div class="product-top">
          <h2>Order History &amp; Live Status</h2>
          <button type="button" class="icon-btn" id="closeOrderTrackerBtn" aria-label="Close Order History">&times;</button>
        </div>
        <p class="small muted-text" style="margin-bottom:0.85rem;">View order status, rate delivered orders, and share feedback with Dus Minute (${STORE_LOCATION}, ${APARTMENT_NAME}).</p>
        <div id="globalTrackerOrdersList" class="recent-orders"></div>
      </div>
    </div>
    `
  );

  const backdrop = document.getElementById("orderTrackerBackdrop");
  window.openOrderTrackerModal = () => {
    refreshOrdersFromStorage();
    renderGlobalTrackerModalList();
    backdrop.classList.remove("hidden");
  };

  document.getElementById("openOrderTrackerBtn").addEventListener("click", window.openOrderTrackerModal);
  document.getElementById("closeOrderTrackerBtn").addEventListener("click", () => backdrop.classList.add("hidden"));
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) backdrop.classList.add("hidden");
  });
}

function getStatusBadgeStyle(status) {
  switch (status) {
    case "Packed":
      return "background:#fef3c7;color:#92400e;";
    case "Out for Delivery":
      return "background:#dbeafe;color:#1e40af;";
    case "Delivered":
      return "background:#dcfce7;color:#166534;";
    default:
      return "background:#f1f5f9;color:#334155;";
  }
}

function getStatusStepText(status, mode) {
  if (status === "Packed") return `Order packed and ready at ${STORE_LOCATION}, ${APARTMENT_NAME}.`;
  if (status === "Out for Delivery") {
    return mode === "Store Pickup"
      ? `Ready for pickup at ${STORE_LOCATION}.`
      : `On the way to your wing & flat at ${APARTMENT_NAME}!`;
  }
  if (status === "Delivered") {
    return mode === "Store Pickup" ? "Picked up." : `Delivered to your flat at ${APARTMENT_NAME}.`;
  }
  return "Order received by Dus Minute staff.";
}

function renderGlobalOrderTracker() {
  const banner = document.getElementById("liveOrderBanner");
  const summaryEl = document.getElementById("liveBannerSummary");
  if (!banner || !summaryEl) return;

  const ordersToShow = getVisibleOrdersForResident();
  if (ordersToShow.length === 0) {
    banner.classList.add("hidden");
    return;
  }

  const latest = ordersToShow[0];
  const status = latest.status || "New";
  banner.classList.remove("hidden");
  summaryEl.textContent = `${latest.id} (${latest.flat}) • ${status}`;

  const modalBackdrop = document.getElementById("orderTrackerBackdrop");
  if (modalBackdrop && !modalBackdrop.classList.contains("hidden")) {
    renderGlobalTrackerModalList();
  }
}

function renderGlobalTrackerModalList() {
  const container = document.getElementById("globalTrackerOrdersList");
  if (!container) return;

  const ordersToShow = getVisibleOrdersForResident();
  if (ordersToShow.length === 0) {
    container.innerHTML = `<p class="muted-text small">No orders placed from this account or browser yet.</p>`;
    return;
  }

  container.innerHTML = ordersToShow
    .slice(0, 20)
    .map((o) => {
      const status = o.status || "New";
      const badgeStyle = getStatusBadgeStyle(status);
      const stepNote = getStatusStepText(status, o.mode);
      const stepIdx = ORDER_STATUSES.indexOf(status);
      const progressBar = ORDER_STATUSES.map((st, idx) => {
        const done = idx <= (stepIdx === -1 ? 0 : stepIdx);
        return `<span style="flex:1;height:5px;border-radius:999px;background:${done ? "#0f766e" : "var(--border)"};"></span>`;
      }).join("");

      return `
        <div class="order-pill">
          <div class="product-top" style="margin-bottom:0.35rem;">
            <strong>${o.id} &bull; ${o.flat}</strong>
            <span class="cat-pill" style="${badgeStyle}">${status}</span>
          </div>
          <div style="display:flex;gap:4px;margin:0.45rem 0;">${progressBar}</div>
          <div class="small" style="font-weight:600;margin-bottom:0.25rem;">${stepNote}</div>
          <div class="small muted-text">${o.date} &bull; ${o.mode}</div>
          <div style="margin-top:0.3rem;line-height:1.45;">${formatSummaryForDisplay(o.summary)}<br /><strong>Total: &#8377;${o.total}</strong></div>
          ${buildOrderRatingHTML(o, "modal")}
        </div>
      `;
    })
    .join("");
}

function isStoreOpenNow() {
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  return mins >= (6 * 60 + 30) && mins <= (22 * 60);
}

function updateLiveStoreStatus() {
  const badge = document.getElementById("storeStatusBadge");
  if (!badge) return;
  if (isStoreOpenNow()) {
    badge.textContent = `Store Open Now • ${STORE_LOCATION}, ${APARTMENT_NAME}`;
    badge.classList.add("open");
  } else {
    badge.textContent = "Store Closed • Open Daily 6:30 AM – 10:00 PM";
    badge.classList.add("closed");
  }
}

function productCardHTML(item) {
  const inStock = item.inStock !== false;
  const qty = cart[item.id] || 0;
  const qtyNote = inStock && typeof item.stockQty === "number" ? ` (${item.stockQty})` : "";
  const formattedUnit = normalizeUnitLabel(item.unit);
  let actionHtml = "";

  if (!inStock) {
    actionHtml = `<span style="font-size:0.84rem;font-weight:700;color:#dc2626;">Out of Stock</span>`;
  } else if (qty > 0) {
    actionHtml = `<div class="qty-control">
      <button type="button" onclick="changeQty('${item.id}', -1)" aria-label="Decrease quantity">-</button>
      <span>${qty}</span>
      <button type="button" onclick="changeQty('${item.id}', 1)" aria-label="Increase quantity">+</button>
    </div>`;
  } else {
    actionHtml = `<button type="button" class="btn btn-add" onclick="changeQty('${item.id}', 1)">+ Add</button>`;
  }

  return `
    <article class="product-card" style="${inStock ? "" : "opacity:0.72;"}">
      <div>
        <div class="product-top">
          <span class="cat-pill">${escapeHtml(item.categoryLabel)}</span>
          <span class="stock-tag" style="${inStock ? "" : "color:#dc2626;"}">${inStock ? `In Stock${escapeHtml(qtyNote)}` : "Restocking"}</span>
        </div>
        <h3>${escapeHtml(item.name)}</h3>
        <p class="unit-text">${escapeHtml(formattedUnit)}</p>
        <p class="desc-text">${escapeHtml(item.desc)}</p>
      </div>
      <div class="product-bottom">
        <div class="price-wrap">
          <span class="price-now">&#8377;${item.price}</span>
          ${item.mrp > item.price ? `<span class="price-mrp">&#8377;${item.mrp}</span>` : ""}
        </div>
        ${actionHtml}
      </div>
    </article>
  `;
}

function renderFeaturedIfPresent() {
  const featured = document.getElementById("featuredGrid");
  if (!featured) return;
  featured.innerHTML = catalogItems.slice(0, 6).map(productCardHTML).join("");
}

function renderCatalogIfPresent() {
  const grid = document.getElementById("productGrid");
  const emptyMsg = document.getElementById("emptyCatalogMsg");
  if (!grid) return;

  let filtered = catalogItems.filter((p) => {
    const matchesCat = activeCategory === "all" || p.category === activeCategory;
    const matchesQ =
      !searchQuery ||
      p.name.toLowerCase().includes(searchQuery) ||
      p.desc.toLowerCase().includes(searchQuery) ||
      p.categoryLabel.toLowerCase().includes(searchQuery) ||
      (p.brand || "").toLowerCase().includes(searchQuery) ||
      (p.subCategory || "").toLowerCase().includes(searchQuery) ||
      (p.code || "").toLowerCase().includes(searchQuery);
    return matchesCat && matchesQ;
  });

  if (sortBy === "price-asc") filtered.sort((a, b) => a.price - b.price);
  else if (sortBy === "price-desc") filtered.sort((a, b) => b.price - a.price);
  else if (sortBy === "name-asc") filtered.sort((a, b) => a.name.localeCompare(b.name));

  if (filtered.length === 0) {
    grid.innerHTML = "";
    emptyMsg?.classList.remove("hidden");
    return;
  }
  emptyMsg?.classList.add("hidden");
  grid.innerHTML = filtered.map(productCardHTML).join("");
}

window.changeQty = function (productId, delta) {
  const prod = catalogItems.find((p) => p.id === productId);
  if (!prod || prod.inStock === false) return;
  const next = (cart[productId] || 0) + delta;
  if (next <= 0) delete cart[productId];
  else cart[productId] = next;
  localStorage.setItem("dusMinuteCart", JSON.stringify(cart));
  renderFeaturedIfPresent();
  renderCatalogIfPresent();
  updateCartUI();
};

function getCartDetails() {
  let subtotal = 0;
  let totalItems = 0;
  const lines = [];

  for (const [id, qty] of Object.entries(cart)) {
    const prod = catalogItems.find((p) => p.id === id);
    if (!prod || prod.inStock === false) continue;
    const lineTotal = prod.price * qty;
    subtotal += lineTotal;
    totalItems += qty;
    lines.push({ ...prod, unit: normalizeUnitLabel(prod.unit), qty, lineTotal });
  }

  const mode = document.getElementById("fulfillmentType")?.value || "Doorstep Drop";
  const deliveryFee = subtotal === 0 || mode.startsWith("Store Pickup") || subtotal >= 99 ? 0 : 10;
  return { lines, subtotal, totalItems, deliveryFee, total: subtotal + deliveryFee };
}

function updateCartUI() {
  const { lines, subtotal, totalItems, deliveryFee, total } = getCartDetails();
  const countEl = document.getElementById("cartCount");
  if (countEl) countEl.textContent = totalItems;

  const container = document.getElementById("cartItemsContainer");
  if (!container) return;

  if (lines.length === 0) {
    container.innerHTML = `<p class="empty-state">Your basket is empty. Add items from the catalog or ask AI for recommendations.</p>`;
  } else {
    container.innerHTML = lines
      .map(
        (item) => `
        <div class="cart-item">
          <div class="cart-item-info">
            <strong>${escapeHtml(item.name)}</strong>
            <span>${escapeHtml(item.unit)} &bull; &#8377;${item.price} each</span>
          </div>
          <div class="qty-control">
            <button type="button" onclick="changeQty('${item.id}', -1)">-</button>
            <span>${item.qty}</span>
            <button type="button" onclick="changeQty('${item.id}', 1)">+</button>
          </div>
        </div>
      `
      )
      .join("");
  }

  document.getElementById("cartSubtotal").textContent = `₹${subtotal}`;
  document.getElementById("deliveryFee").textContent = deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`;
  document.getElementById("cartTotal").textContent = `₹${total}`;
}

function processOrder(sendToWhatsApp) {
  const { lines, total, deliveryFee } = getCartDetails();
  const feedback = document.getElementById("checkoutFeedback");
  const nameInput = document.getElementById("custName");
  const phoneInput = document.getElementById("custPhone");
  const wingInput = document.getElementById("custWing");
  const flatInput = document.getElementById("custFlat");

  const setCheckoutMessage = (msg) => {
    if (feedback) feedback.textContent = msg;
  };

  if (lines.length === 0) {
    setCheckoutMessage("Add at least one item to your basket before placing an order.");
    return;
  }

  const name = (nameInput?.value || "").trim();
  const phone = (phoneInput?.value || "").trim();
  const phoneDigits = normalizePhoneDigits(phone);
  const wingRaw = (wingInput?.value || "").trim();
  const flatRaw = (flatInput?.value || "").trim();
  const mode = document.getElementById("fulfillmentType")?.value || "Doorstep Drop";
  const payment = document.getElementById("paymentMethod")?.value || "UPI on Delivery";

  if (!name) {
    setCheckoutMessage("Please enter your full name.");
    nameInput?.focus();
    return;
  }

  if (phoneDigits.length < 10) {
    setCheckoutMessage("Please enter a valid 10-digit WhatsApp / mobile number.");
    phoneInput?.focus();
    return;
  }

  const loc = normalizeWingAndFlat(wingRaw, flatRaw);
  if (!loc.ok) {
    setCheckoutMessage(loc.error);
    return;
  }

  const orderRecord = {
    id: "DM-" + Math.floor(1000 + Math.random() * 9000),
    date: new Date().toLocaleString([], { dateStyle: "medium", timeStyle: "short" }),
    userId: currentUser?.id || null,
    customerEmail: currentUser?.email || "",
    customerName: name,
    customerPhone: phone,
    apartment: APARTMENT_NAME,
    location: STORE_LOCATION,
    wing: loc.wing,
    flatNo: loc.flat,
    flat: loc.formatted,
    mode,
    payment,
    status: "New",
    total,
    summary: lines.map((l) => `${l.name} (${l.unit})   x${l.qty}`).join(", ")
  };

  const latestOrders = readOrdersFromStorage();
  latestOrders.unshift(orderRecord);
  recentOrders = latestOrders.slice(0, 30);
  localStorage.setItem("dusMinuteOrders", JSON.stringify(recentOrders));
  syncOrderHistoryRecord(orderRecord);
  renderRecentOrdersIfPresent();
  renderGlobalOrderTracker();

  if (sendToWhatsApp) {
    const itemLines = lines
      .map((l) => formatItemQtyLine(`${l.name} (${l.unit})`, l.qty, ` = ₹${l.lineTotal}`))
      .join("\n");
    const msg =
      `*DUS MINUTE — ${APARTMENT_NAME.toUpperCase()}*\n` +
      `*Order ID:* ${orderRecord.id}\n` +
      `*Location:* ${STORE_LOCATION}\n\n` +
      `*Resident:* ${name} (${loc.formatted})\n` +
      `*Phone:* ${phone}\n` +
      `*Mode:* ${mode}\n` +
      `*Payment:* ${payment}\n\n` +
      `*Items:*\n${itemLines}\n\n` +
      `*Delivery:* ${deliveryFee === 0 ? "FREE" : "₹" + deliveryFee}\n` +
      `*Total Payable: ₹${total}*`;
    window.open(`https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  }

  cart = {};
  localStorage.removeItem("dusMinuteCart");
  renderFeaturedIfPresent();
  renderCatalogIfPresent();
  updateCartUI();
  setCheckoutMessage(`Order ${orderRecord.id} placed (${orderRecord.status}) for ${loc.formatted}, ${APARTMENT_NAME}!`);
}

function renderRecentOrdersIfPresent() {
  const list = document.getElementById("recentOrdersList");
  const ordersToShow = getVisibleOrdersForResident();
  if (!list || !ordersToShow.length) return;
  list.innerHTML = ordersToShow
    .slice(0, 15)
    .map((o) => {
      const status = o.status || "New";
      const badgeStyle = getStatusBadgeStyle(status);
      const stepNote = getStatusStepText(status, o.mode);
      const updatedTag = o.updatedAt ? ` &bull; Updated ${o.updatedAt}` : "";
      return `
        <div class="order-pill">
          <div class="product-top" style="margin-bottom:0.35rem;">
            <strong>${o.id}</strong> &bull; ${o.mode} &rarr; ${o.flat} (${APARTMENT_NAME})
            <span class="cat-pill" style="${badgeStyle}">${status}</span>
          </div>
          <div class="small muted-text">${o.date}${updatedTag}</div>
          <div style="margin-top:0.35rem;line-height:1.45;">${formatSummaryForDisplay(o.summary)}<br /><strong>Total: &#8377;${o.total}</strong></div>
          <div class="small" style="margin-top:0.35rem;font-weight:600;">Status: ${stepNote}</div>
          ${buildOrderRatingHTML(o, "list")}
        </div>
      `;
    })
    .join("");
}

function bindEvents() {
  document.getElementById("themeToggle")?.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });

  const menuToggle = document.getElementById("menuToggle");
  const navLinks = document.getElementById("navLinks");
  menuToggle?.addEventListener("click", () => navLinks.classList.toggle("open"));

  document.querySelectorAll(".filter-btn[data-category]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn[data-category]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeCategory = btn.dataset.category;
      renderCatalogIfPresent();
    });
  });

  document.getElementById("searchInput")?.addEventListener("input", (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    renderCatalogIfPresent();
  });

  document.getElementById("sortSelect")?.addEventListener("change", (e) => {
    sortBy = e.target.value;
    renderCatalogIfPresent();
  });

  const drawer = document.getElementById("cartDrawer");
  const backdrop = document.getElementById("cartBackdrop");
  const openCart = () => {
    autofillUserFields();
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    backdrop.classList.remove("hidden");
    updateCartUI();
  };
  const closeCart = () => {
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    backdrop.classList.add("hidden");
  };

  document.getElementById("openCartBtn")?.addEventListener("click", openCart);
  document.getElementById("closeCartBtn")?.addEventListener("click", closeCart);
  backdrop?.addEventListener("click", closeCart);
  document.getElementById("fulfillmentType")?.addEventListener("change", updateCartUI);

  document.getElementById("checkoutForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    processOrder(true);
  });

  document.getElementById("directConfirmBtn")?.addEventListener("click", () => {
    const form = document.getElementById("checkoutForm");
    if (!form.reportValidity()) return;
    processOrder(false);
  });

  document.getElementById("customRequestForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const who = document.getElementById("reqName").value.trim();
    const item = document.getElementById("reqItem").value.trim();
    const notes = document.getElementById("reqNotes")?.value.trim() || "";
    const feedback = document.getElementById("reqFeedback");

    const parsedLoc = parseCombinedWingFlat(who);
    const flatLabel = parsedLoc.ok
      ? `${parsedLoc.formatted}, ${APARTMENT_NAME}`
      : currentUser?.wing && currentUser?.flat
        ? `Wing ${currentUser.wing}, Flat ${currentUser.flat}, ${APARTMENT_NAME}`
        : APARTMENT_NAME;

    const latestRequests = readRequestsFromStorage();
    latestRequests.unshift({
      id: "REQ-" + Date.now(),
      name: who,
      flat: flatLabel,
      item,
      notes,
      date: new Date().toLocaleString([], { dateStyle: "medium", timeStyle: "short" })
    });
    residentRequests = latestRequests;
    localStorage.setItem("dusMinuteRequests", JSON.stringify(residentRequests));

    feedback.textContent =
      `Got it, ${who}! We've sent your request for "${item}" to the Dus Minute staff inbox at ${APARTMENT_NAME}.`;
    e.target.reset();
    autofillUserFields();
  });
}

function initChatbot() {
  const fab = document.getElementById("chatFab");
  const win = document.getElementById("chatWindow");
  const closeBtn = document.getElementById("closeChatBtn");
  const chatForm = document.getElementById("chatForm");
  const chatInput = document.getElementById("chatInput");
  const messages = document.getElementById("chatMessages");

  const toggleChat = (forceOpen) => {
    const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : win.classList.contains("hidden");
    win.classList.toggle("hidden", !shouldOpen);
    if (shouldOpen && messages.children.length === 0) {
      const greeting = currentUser ? `Hi ${currentUser.name.split(" ")[0]}!` : "Hi!";
      appendBotMessage(
        `${greeting} I'm the Dus Minute AI Assistant for ${APARTMENT_NAME} (${STORE_LOCATION}, Wings 1–12). Ask me about live stock, prices, store hours, delivery charges, payments, or your order history!`
      );
    }
  };

  fab?.addEventListener("click", () => toggleChat());
  closeBtn?.addEventListener("click", () => toggleChat(false));
  document.getElementById("openChatFromContact")?.addEventListener("click", () => toggleChat(true));

  document.querySelectorAll(".chat-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      toggleChat(true);
      handleUserQuery(chip.dataset.q);
    });
  });

  chatForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = chatInput.value.trim();
    if (!q) return;
    chatInput.value = "";
    handleUserQuery(q);
  });

  function appendUserMessage(text) {
    const el = document.createElement("div");
    el.className = "msg msg-user";
    el.textContent = text;
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
  }

  function appendBotMessage(text, suggestedItems = []) {
    const wrapper = document.createElement("div");
    wrapper.className = "msg msg-bot";
    wrapper.textContent = text;

    const available = suggestedItems.filter((i) => i.inStock !== false);
    if (available.length > 0) {
      const box = document.createElement("div");
      box.className = "chat-suggestions";
      available.slice(0, 4).forEach((item) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chat-chip";
        btn.textContent = `+ ${item.name} (₹${item.price})`;
        btn.addEventListener("click", () => {
          window.changeQty(item.id, 1);
          appendBotMessage(`Added ${item.name} (${normalizeUnitLabel(item.unit)}) to your cart!`);
        });
        box.appendChild(btn);
      });
      wrapper.appendChild(box);
    }

    messages.appendChild(wrapper);
    messages.scrollTop = messages.scrollHeight;
  }

  function handleUserQuery(rawQuery) {
    appendUserMessage(rawQuery);
    const q = rawQuery.toLowerCase();

    if (q.includes("contact") || q.includes("phone") || q.includes("call") || q.includes("whatsapp") || q.includes("email") || q.includes("address") || q.includes("location") || q.includes("club house")) {
      appendBotMessage(
        `• Location: ${STORE_LOCATION}, ${APARTMENT_NAME} (Wings 1–12)\n• Phone / WhatsApp: ${STORE_PHONE}\n• Email: ${STORE_EMAIL}\n• Hours: 6:30 AM – 10:00 PM (Daily)`
      );
      return;
    }

    if (q.includes("track") || q.includes("my order") || q.includes("status") || q.includes("history") || q.includes("rate") || q.includes("feedback")) {
      refreshOrdersFromStorage();
      const ordersToShow = getVisibleOrdersForResident();
      if (ordersToShow.length === 0) {
        appendBotMessage(`You don't have any orders in your history at ${APARTMENT_NAME} yet. Add items to your cart to place an order!`);
      } else {
        const latest = ordersToShow[0];
        const st = latest.status || "New";
        appendBotMessage(
          `Latest Order ${latest.id} (${latest.flat}, ${APARTMENT_NAME}): ${st}\n${getStatusStepText(st, latest.mode)}\n${formatSummaryForWhatsApp(latest.summary)}\nTotal: ₹${latest.total}`
        );
        window.openOrderTrackerModal?.();
      }
      return;
    }

    if (q.includes("open") || q.includes("hour") || q.includes("timing") || q.includes("close")) {
      const statusLine = isStoreOpenNow()
        ? `Dus Minute at ${STORE_LOCATION}, ${APARTMENT_NAME} is OPEN right now for ~10-minute delivery!`
        : `Dus Minute at ${STORE_LOCATION}, ${APARTMENT_NAME} is currently CLOSED (open daily 6:30 AM to 10:00 PM).`;
      appendBotMessage(`${statusLine}\nHours: 6:30 AM – 10:00 PM, Monday to Sunday.`);
      return;
    }

    if (q.includes("deliver") || q.includes("fee") || q.includes("charge") || q.includes("pickup") || q.includes("minimum") || q.includes("wing") || q.includes("flat")) {
      appendBotMessage(
        `• Doorstep Drop (${APARTMENT_NAME}, Wings 1–12): FREE on orders ₹99 and above, or ₹10 for orders under ₹99 (typically delivered in 10–15 mins).\n• Flat Format: 3 digits for floors 1–9 (101–904) or 4 digits for floors 10–12 (1001–1204), 4 flats per floor.\n• Store Pickup: Always FREE at ${STORE_LOCATION}.`
      );
      return;
    }

    if (q.includes("pay") || q.includes("upi") || q.includes("cash") || q.includes("return") || q.includes("refund")) {
      appendBotMessage(
        "• Payments: We accept UPI (GPay, PhonePe, Paytm) and Cash on delivery/pickup.\n• Returns & Replacements: If any item is damaged or unsatisfactory, let us know right away for a quick replacement or refund."
      );
      return;
    }

    const budgetMatch = q.match(/(?:under|below|less than|within)\s*(?:₹|rs\.?)?\s*(\d+)/);
    if (budgetMatch) {
      const maxPrice = Number(budgetMatch[1]);
      const matches = catalogItems.filter((p) => p.price <= maxPrice && p.inStock !== false);
      if (matches.length) {
        const lines = matches.slice(0, 15).map((p) => `• ${p.name} (${normalizeUnitLabel(p.unit)}) — ₹${p.price}`).join("\n");
        appendBotMessage(`Items available at or under ₹${maxPrice} at ${APARTMENT_NAME} (${matches.length} total):\n${lines}`, matches);
      } else {
        appendBotMessage(`We don't have in-stock items under ₹${maxPrice} right now.`);
      }
      return;
    }

    const words = q.replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter((w) => w.length > 2);
    const itemMatches = catalogItems.filter((p) =>
      words.some(
        (w) =>
          p.name.toLowerCase().includes(w) ||
          p.desc.toLowerCase().includes(w) ||
          (p.brand || "").toLowerCase().includes(w) ||
          (p.subCategory || "").toLowerCase().includes(w)
      )
    );
    if (itemMatches.length > 0) {
      const lines = itemMatches
        .slice(0, 10)
        .map((p) => `• ${p.name} (${normalizeUnitLabel(p.unit)}) — ₹${p.price} [${p.inStock !== false ? "In Stock" : "Out of Stock"}]\n  ${p.desc}`)
        .join("\n");
      appendBotMessage(`I found ${itemMatches.length} matching items (showing top ${Math.min(itemMatches.length, 10)}):\n${lines}`, itemMatches);
      return;
    }

    appendBotMessage(
      `I can help check live stock, prices, store hours (6:30 AM – 10:00 PM), ${APARTMENT_NAME} (${STORE_LOCATION}) delivery fees, or check your order history & ratings!`
    );
  }
}