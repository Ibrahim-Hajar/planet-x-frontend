document.addEventListener("DOMContentLoaded", async () => {
"use strict";

const $ = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => [...p.querySelectorAll(s)];

if (!PlanetX.requireAuth()) return;

let me = PlanetX.getUser(); // نسخة مبدئية سريعة من التخزين المحلي حتى يجهز الطلب من السيرفر

function applyMeToUI() {
  const name = me.fullName || me.username || "مستخدم";
  const avatar = me.avatar || "https://i.pravatar.cc/200?img=12";
  if ($("#welcomeName")) $("#welcomeName").textContent = name;
  if ($("#welcomeAvatar")) $("#welcomeAvatar").src = avatar;
  if ($("#createAvatar")) $("#createAvatar").src = avatar;
  if ($("#drawerAvatar")) $("#drawerAvatar").src = avatar;
  if ($("#drawerName")) $("#drawerName").textContent = name;
  if ($("#drawerUsername")) $("#drawerUsername").textContent = me.username ? "@" + me.username : (me.email || "");
}
if (me) applyMeToUI();

// جلب أحدث بياناتي من الخادم (الصورة/الاسم قد تغيّرت من صفحة الإعدادات)
try {
  const data = await PlanetX.apiFetch("/api/me");
  me = data.user;
  PlanetX.setUser(me);
  applyMeToUI();
} catch (err) {
  console.error("تعذر تحميل بيانات المستخدم:", err);
}

/* ===================== المنشورات ===================== */

function postCardHTML(p) {
  const avatar = p.user.avatar || "https://i.pravatar.cc/100?img=12";
  const canDelete = p.user.id === me.id;
  return `
  <article class="post-card" data-id="${p.id}">
   <div class="post-header">
     <div class="post-user">
       <img class="post-avatar" src="${PlanetX.escapeHtml(avatar)}" alt="">
       <div>
         <div class="username">${PlanetX.escapeHtml(p.user.fullName)}</div>
         <div class="post-time"><span>${PlanetX.timeAgo(p.createdAt)}</span><i class="fa-solid fa-earth-americas"></i></div>
       </div>
     </div>
     ${canDelete ? `<button class="more-btn delete-post-btn" aria-label="حذف"><i class="fa-solid fa-trash"></i></button>` : `<span></span>`}
   </div>
   <div class="post-text">${PlanetX.escapeHtml(p.text)}</div>
   <div class="post-stats">
     <div class="reactions"><span>💜</span><b>${p.likes || 0}</b></div>
     <div class="stats-text"><span>${p.comments || 0} تعليق</span></div>
   </div>
   <div class="post-actions">
     <button class="like-btn ${p.liked ? "liked" : ""}"><i class="${p.liked ? "fa-solid" : "fa-regular"} fa-heart"></i><span>إعجاب</span></button>
     <button class="comment-btn"><i class="fa-regular fa-comment"></i><span>تعليق</span></button>
     <button class="share-btn"><i class="fa-solid fa-share"></i><span>مشاركة</span></button>
   </div>
  </article>`;
}

async function loadFeed() {
  const feed = $("#feed");
  try {
    const data = await PlanetX.apiFetch("/api/posts");
    feed.innerHTML = data.posts.length
      ? data.posts.map(postCardHTML).join("")
      : `<div class="empty-feed">لا توجد منشورات بعد. كن أول من ينشر شيئًا 🚀</div>`;
    bindPostEvents();
  } catch (err) {
    feed.innerHTML = `<div class="empty-feed">تعذر تحميل المنشورات: ${PlanetX.escapeHtml(err.message)}</div>`;
  }
}

function bindPostEvents() {
  $$(".like-btn").forEach(btn => btn.onclick = async () => {
    const card = btn.closest(".post-card");
    const id = card.dataset.id;
    try {
      const res = await PlanetX.apiFetch(`/api/posts/${id}/like`, { method: "POST" });
      btn.classList.toggle("liked", res.liked);
      btn.querySelector("i").className = res.liked ? "fa-solid fa-heart" : "fa-regular fa-heart";
      card.querySelector(".reactions b").textContent = res.likes;
    } catch (err) { alert(err.message); }
  });

  $$(".comment-btn").forEach(btn => btn.onclick = async () => {
    const card = btn.closest(".post-card");
    const id = card.dataset.id;
    const text = prompt("💬 اكتب تعليقك:");
    if (!text || !text.trim()) return;
    try {
      const res = await PlanetX.apiFetch(`/api/posts/${id}/comments`, { method: "POST", body: JSON.stringify({ text: text.trim() }) });
      card.querySelector(".stats-text span").textContent = res.comments + " تعليق";
    } catch (err) { alert(err.message); }
  });

  $$(".share-btn").forEach(btn => btn.onclick = async () => {
    const card = btn.closest(".post-card");
    const text = card.querySelector(".post-text").textContent;
    if (navigator.share) { try { await navigator.share({ title: "Planet X", text }); } catch (_) {} }
    else alert("🚀 تم تجهيز المنشور للمشاركة!");
  });

  $$(".delete-post-btn").forEach(btn => btn.onclick = async () => {
    const card = btn.closest(".post-card");
    const id = card.dataset.id;
    if (!confirm("هل تريد حذف هذا المنشور نهائيًا؟")) return;
    try {
      await PlanetX.apiFetch(`/api/posts/${id}`, { method: "DELETE" });
      card.remove();
    } catch (err) { alert(err.message); }
  });
}

async function createPost() {
  const text = prompt("ماذا يحدث في عالمك اليوم؟");
  if (text === null) return;
  if (!text.trim()) return alert("اكتب شيئًا أولاً ✨");
  try {
    await PlanetX.apiFetch("/api/posts", { method: "POST", body: JSON.stringify({ text: text.trim() }) });
    loadFeed();
  } catch (err) { alert(err.message); }
}

$("#createPostButton")?.addEventListener("click", createPost);
$("#postInput")?.addEventListener("click", createPost);
$("#mainCreateButton")?.addEventListener("click", createPost);

/* ===================== الأصدقاء (شريط القصص الحقيقي) ===================== */

async function loadFriendsRow() {
  const row = $("#friendsRow");
  try {
    const data = await PlanetX.apiFetch("/api/friends");
    $$(".story:not(#createStory)", row).forEach(el => el.remove());
    data.friends.forEach(f => {
      const el = document.createElement("div");
      el.className = "story";
      el.innerHTML = `<div class="story-image"><img src="${PlanetX.escapeHtml(f.avatar || "https://i.pravatar.cc/150?img=1")}" alt=""></div><span>${PlanetX.escapeHtml(f.fullName)}</span>`;
      el.addEventListener("click", () => location.href = "chat.html?user=" + f.id);
      row.appendChild(el);
    });
  } catch (err) {
    console.error("تعذر تحميل الأصدقاء:", err);
  }
}

async function loadFriendRequestsBanner() {
  try {
    const data = await PlanetX.apiFetch("/api/friends/requests");
    const banner = $("#friendRequestsBanner");
    if (data.requests.length) {
      banner.hidden = false;
      $("#friendRequestsText").textContent = `لديك ${data.requests.length} طلب صداقة جديد`;
      const badge = $("#navBadge");
      badge.hidden = false; badge.textContent = data.requests.length;
    } else {
      banner.hidden = true;
      $("#navBadge").hidden = true;
    }
  } catch (err) { console.error(err); }
}

async function renderRequestsModal() {
  const box = $("#requestsResults");
  box.innerHTML = `<div class="empty-feed">جارٍ التحميل...</div>`;
  try {
    const data = await PlanetX.apiFetch("/api/friends/requests");
    box.innerHTML = data.requests.length
      ? data.requests.map(r => `
        <div class="search-result-item" data-user-id="${r.id}">
          <img src="${PlanetX.escapeHtml(r.avatar || "https://i.pravatar.cc/100?img=1")}" alt="">
          <div class="sri-info"><b>${PlanetX.escapeHtml(r.fullName)}</b><span>@${PlanetX.escapeHtml(r.username)}</span></div>
          <div class="sri-actions">
            <button class="sri-btn accept-btn">قبول</button>
            <button class="sri-btn reject-btn">رفض</button>
          </div>
        </div>`).join("")
      : `<div class="empty-feed">لا توجد طلبات صداقة حاليًا.</div>`;

    $$(".accept-btn", box).forEach(btn => btn.onclick = async () => {
      const item = btn.closest(".search-result-item");
      const id = item.dataset.userId;
      try {
        await PlanetX.apiFetch(`/api/friends/accept/${id}`, { method: "POST" });
        item.remove();
        loadFriendsRow(); loadFriendRequestsBanner();
      } catch (err) { alert(err.message); }
    });
    $$(".reject-btn", box).forEach(btn => btn.onclick = async () => {
      const item = btn.closest(".search-result-item");
      const id = item.dataset.userId;
      try {
        await PlanetX.apiFetch(`/api/friends/${id}`, { method: "DELETE" });
        item.remove();
        loadFriendRequestsBanner();
      } catch (err) { alert(err.message); }
    });
  } catch (err) {
    box.innerHTML = `<div class="empty-feed">${PlanetX.escapeHtml(err.message)}</div>`;
  }
}

/* ===================== نافذة البحث عن أصدقاء ===================== */

const searchModal = $("#searchModal");
function openSearch() { searchModal.classList.add("active"); $("#searchInput").value = ""; $("#searchResults").innerHTML = ""; $("#searchInput").focus(); }
function closeSearch() { searchModal.classList.remove("active"); }

$("#createStory")?.addEventListener("click", openSearch);
$(".search-btn")?.addEventListener("click", openSearch);
$("#searchClose")?.addEventListener("click", closeSearch);
searchModal?.addEventListener("click", e => { if (e.target === searchModal) closeSearch(); });

/* ===================== الرسائل ===================== */

$(".message-btn")?.addEventListener("click", () => location.href = "messages.html");

async function loadUnreadMessagesBadge() {
  try {
    const data = await PlanetX.apiFetch("/api/messages/unread-count");
    const btn = $(".message-btn");
    let dot = $(".message-btn .notification-dot");
    if (data.count > 0) {
      if (!dot) {
        dot = document.createElement("b");
        dot.className = "notification-dot";
        btn.appendChild(dot);
      }
      dot.textContent = data.count;
    } else if (dot) {
      dot.remove();
    }
  } catch (err) { console.error(err); }
}

function friendActionButton(u) {
  if (u.friendship === "friends") return `<button class="sri-btn message-friend-btn">مراسلة</button>`;
  if (u.friendship === "pending_sent") return `<button class="sri-btn" disabled>تم الإرسال</button>`;
  if (u.friendship === "pending_received") return `<button class="sri-btn accept-inline-btn">قبول الطلب</button>`;
  return `<button class="sri-btn add-friend-btn">إضافة</button>`;
}

let searchTimer;
$("#searchInput")?.addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  const q = e.target.value.trim();
  searchTimer = setTimeout(async () => {
    const box = $("#searchResults");
    if (!q) { box.innerHTML = ""; return; }
    box.innerHTML = `<div class="empty-feed">جارٍ البحث...</div>`;
    try {
      const data = await PlanetX.apiFetch("/api/users/search?q=" + encodeURIComponent(q));
      box.innerHTML = data.users.length
        ? data.users.map(u => `
          <div class="search-result-item" data-user-id="${u.id}">
            <img src="${PlanetX.escapeHtml(u.avatar || "https://i.pravatar.cc/100?img=1")}" alt="">
            <div class="sri-info"><b>${PlanetX.escapeHtml(u.fullName)}</b><span>@${PlanetX.escapeHtml(u.username)}</span></div>
            ${friendActionButton(u)}
          </div>`).join("")
        : `<div class="empty-feed">لا توجد نتائج.</div>`;

      $$(".add-friend-btn", box).forEach(btn => btn.onclick = async () => {
        const id = btn.closest(".search-result-item").dataset.userId;
        try { await PlanetX.apiFetch(`/api/friends/request/${id}`, { method: "POST" }); btn.textContent = "تم الإرسال"; btn.disabled = true; }
        catch (err) { alert(err.message); }
      });
      $$(".accept-inline-btn", box).forEach(btn => btn.onclick = async () => {
        const id = btn.closest(".search-result-item").dataset.userId;
        try { await PlanetX.apiFetch(`/api/friends/accept/${id}`, { method: "POST" }); btn.textContent = "أصدقاء"; btn.disabled = true; loadFriendsRow(); loadFriendRequestsBanner(); }
        catch (err) { alert(err.message); }
      });
      $$(".message-friend-btn", box).forEach(btn => btn.onclick = () => {
        const id = btn.closest(".search-result-item").dataset.userId;
        location.href = "chat.html?user=" + id;
      });
    } catch (err) {
      box.innerHTML = `<div class="empty-feed">${PlanetX.escapeHtml(err.message)}</div>`;
    }
  }, 350);
});

/* ===================== نافذة طلبات الصداقة ===================== */

const requestsModal = $("#requestsModal");
function openRequests() { requestsModal.classList.add("active"); renderRequestsModal(); }
function closeRequests() { requestsModal.classList.remove("active"); }
$("#requestsClose")?.addEventListener("click", closeRequests);
requestsModal?.addEventListener("click", e => { if (e.target === requestsModal) closeRequests(); });
$("#friendRequestsOpen")?.addEventListener("click", openRequests);
$(".notification-nav")?.addEventListener("click", openRequests);

/* ===================== القائمة الجانبية ===================== */

const drawer = $("#sideDrawer"), overlay = $("#drawerOverlay");
function openDrawer() { drawer.classList.add("active"); overlay.classList.add("active"); document.body.classList.add("drawer-open"); }
function closeDrawer() { drawer.classList.remove("active"); overlay.classList.remove("active"); document.body.classList.remove("drawer-open"); }

$(".menu-btn")?.addEventListener("click", openDrawer);
$("#drawerClose")?.addEventListener("click", closeDrawer);
overlay?.addEventListener("click", closeDrawer);
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeDrawer(); closeSearch(); closeRequests(); } });

$$(".drawer-link[data-drawer]").forEach(btn => btn.addEventListener("click", () => {
  const target = btn.dataset.drawer;
  closeDrawer();
  if (target === "groups") alert("👥 قسم المجموعات قيد البناء.");
  else if (target === "notifications") openRequests();
}));

$("#drawerLogout")?.addEventListener("click", () => {
  closeDrawer();
  if (confirm("هل تريد تسجيل الخروج فعلاً؟")) {
    PlanetX.clearAuth();
    location.href = "login.html";
  }
});

/* ===================== التنقل السفلي ===================== */

$("#mainCreateButton");
$$(".nav-item").forEach(item => item.addEventListener("click", () => {
  const n = item.dataset.nav;
  if (n === "home") { scrollTo({ top: 0, behavior: "smooth" }); return; }
  $$(".nav-item").forEach(x => x.classList.remove("active"));
  if (n === "profile") { location.href = "profile.html"; return; }
  if (n === "groups") { alert("👥 قسم المجموعات قيد البناء."); return; }
  if (n === "notifications") { openRequests(); return; }
}));
$$('.nav-item[data-nav="home"]')[0]?.classList.add("active");

/* ===================== تشغيل أولي ===================== */

loadFeed();
loadFriendsRow();
loadFriendRequestsBanner();
loadUnreadMessagesBadge();

});
